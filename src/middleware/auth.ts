import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { profiles, vendors } from '../db/schema.ts';
import { logAudit } from './rateLimit.ts';

export type ProfileRow = typeof profiles.$inferSelect;
export type VendorRow = typeof vendors.$inferSelect;

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  profile?: ProfileRow;
  vendor?: VendorRow;
}

function getAdminAllowlist(): Set<string> {
  const raw = process.env['ADMIN_EMAIL'] ?? '';
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function syncProfileFromToken(decoded: DecodedIdToken): Promise<ProfileRow> {
  const uid = decoded.uid;
  const email = decoded.email ?? '';
  const normalizedEmail = email.trim().toLowerCase();
  const isVerifiedEmail = decoded.email_verified === true;
  const allowlist = getAdminAllowlist();
  const isAllowlistedAdmin = Boolean(isVerifiedEmail && normalizedEmail && allowlist.has(normalizedEmail));

  const displayName =
    typeof decoded.name === 'string' && decoded.name.trim() ? decoded.name.trim() : '';

  const existing = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
  if (existing.length > 0) {
    const current = existing[0];
    const shouldPromoteByEnv = isAllowlistedAdmin && current.role !== 'admin';
    const needsReferralCode = !current.referralCode;

    if (shouldPromoteByEnv || (email && current.email !== email) || needsReferralCode) {
      const updated = await db
        .update(profiles)
        .set({
          email: email || current.email,
          role: shouldPromoteByEnv ? 'admin' : current.role,
          referralCode: current.referralCode || `INF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, current.id))
        .returning();

      if (shouldPromoteByEnv) {
        await logAudit({
          actorEmail: email,
          actorRole: 'admin',
          action: 'ADMIN_ROLE_GRANTED_ALLOWLIST',
          entityType: 'profile',
          entityId: current.id,
        });
      }

      return updated[0];
    }
    return current;
  }

  // Only verified emails explicitly listed in ADMIN_EMAIL may bootstrap as administrator.
  // Never auto-promote an arbitrary first user.
  const initialRole = isAllowlistedAdmin ? 'admin' : 'customer';

  const inserted = await db
    .insert(profiles)
    .values({
      uid,
      email,
      fullName: displayName,
      role: initialRole,
      referralCode: `INF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    })
    .onConflictDoUpdate({
      target: profiles.uid,
      set: {
        email,
        updatedAt: new Date(),
      },
    })
    .returning();

  if (initialRole === 'admin') {
    await logAudit({
      actorEmail: email,
      actorRole: 'admin',
      action: 'ADMIN_ACCOUNT_CREATED_ALLOWLIST',
      entityType: 'profile',
      entityId: inserted[0].id,
    });
  }

  return inserted[0];
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.profile = await syncProfileFromToken(decoded);
    next();
  } catch (error) {
    console.error('Auth token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.profile = await syncProfileFromToken(decoded);
  } catch {
    // Ignore invalid optional token for public endpoints
  }
  next();
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.profile) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.profile.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
};

export const requireVendor = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  if (!req.profile) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const vendorRows = await db
    .select()
    .from(vendors)
    .where(eq(vendors.profileId, req.profile.id))
    .limit(1);

  if (vendorRows.length === 0) {
    res.status(403).json({ error: 'Vendor store registration required.' });
    return;
  }

  const vendor = vendorRows[0];
  if (vendor.status === 'suspended') {
    res.status(403).json({ error: 'Vendor storefront is suspended. Contact marketplace concierge.' });
    return;
  }

  if (vendor.status !== 'approved' && req.profile.role !== 'admin') {
    res.status(403).json({ error: 'Your vendor application is pending administrator approval.' });
    return;
  }

  req.vendor = vendor;
  next();
};
