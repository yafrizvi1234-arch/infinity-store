import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../db/index.ts';
import { orderItems, orders, products, vendorPayouts, vendors } from '../../db/schema.ts';
import { requireAuth, requireVendor, type AuthRequest } from '../../middleware/auth.ts';
import { logAudit } from '../../middleware/rateLimit.ts';

export const vendorRouter = Router();

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Authenticated user can apply to become a marketplace vendor or inspect application status
vendorRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(vendors)
      .where(eq(vendors.profileId, req.profile!.id))
      .limit(1);
    if (rows.length === 0) {
      res.json({ vendor: null });
      return;
    }
    const payouts = await db
      .select()
      .from(vendorPayouts)
      .where(eq(vendorPayouts.vendorId, rows[0].id))
      .orderBy(desc(vendorPayouts.createdAt));

    res.json({ vendor: rows[0], payouts });
  } catch (error) {
    console.error('Failed to load vendor status:', error);
    res.status(500).json({ error: 'Unable to load vendor store status.' });
  }
});

vendorRouter.post('/apply', requireAuth, async (req: AuthRequest, res) => {
  try {
    const storeName = typeof req.body?.storeName === 'string' ? req.body.storeName.trim().slice(0, 100) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : '';
    const contactEmail =
      typeof req.body?.contactEmail === 'string' && req.body.contactEmail.trim()
        ? req.body.contactEmail.trim().toLowerCase()
        : req.profile!.email;
    const contactPhone =
      typeof req.body?.contactPhone === 'string' ? req.body.contactPhone.trim().slice(0, 40) : '';

    if (!storeName || !contactEmail) {
      res.status(400).json({ error: 'Store name and contact email are required.' });
      return;
    }

    const existing = await db
      .select()
      .from(vendors)
      .where(eq(vendors.profileId, req.profile!.id))
      .limit(1);
    if (existing.length > 0) {
      res.json({ vendor: existing[0] });
      return;
    }

    const slug = `${slugify(storeName) || 'vendor'}-${crypto.randomInt(100, 999)}`;
    const autoApprove = req.profile!.role === 'admin';

    const created = await db
      .insert(vendors)
      .values({
        profileId: req.profile!.id,
        storeName,
        slug,
        description,
        contactEmail,
        contactPhone,
        status: autoApprove ? 'approved' : 'pending',
        isVerified: autoApprove,
      })
      .returning();

    await logAudit({
      actorEmail: req.profile!.email,
      actorRole: req.profile!.role,
      action: 'VENDOR_APPLIED',
      entityType: 'vendor',
      entityId: created[0].id,
      details: { storeName, status: created[0].status },
    });

    res.status(201).json({ vendor: created[0] });
  } catch (error) {
    console.error('Vendor registration failed:', error);
    res.status(500).json({ error: 'Unable to submit vendor registration.' });
  }
});

vendorRouter.put('/me', requireAuth, requireVendor, async (req: AuthRequest, res) => {
  try {
    const v = req.vendor!;
    const storeName = typeof req.body?.storeName === 'string' && req.body.storeName.trim() ? req.body.storeName.trim() : v.storeName;
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : v.description;
    const contactPhone = typeof req.body?.contactPhone === 'string' ? req.body.contactPhone.trim() : v.contactPhone;
    const logoUrl = typeof req.body?.logoUrl === 'string' ? req.body.logoUrl.trim() : v.logoUrl;

    const updated = await db
      .update(vendors)
      .set({ storeName, description, contactPhone, logoUrl, updatedAt: new Date() })
      .where(eq(vendors.id, v.id))
      .returning();

    res.json({ vendor: updated[0] });
  } catch (error) {
    console.error('Vendor profile update error:', error);
    res.status(500).json({ error: 'Unable to update storefront profile.' });
  }
});

vendorRouter.get('/products', requireAuth, requireVendor, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(products)
      .where(eq(products.vendorId, req.vendor!.id))
      .orderBy(desc(products.createdAt));
    res.json({ products: rows });
  } catch (error) {
    console.error('Vendor products fetch error:', error);
    res.status(500).json({ error: 'Unable to load your products.' });
  }
});

vendorRouter.post('/products', requireAuth, requireVendor, async (req: AuthRequest, res) => {
  try {
    const v = req.vendor!;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const sku = typeof req.body?.sku === 'string' ? req.body.sku.trim().toUpperCase() : '';
    const shortDescription = typeof req.body?.shortDescription === 'string' ? req.body.shortDescription.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const priceCents = Math.round(Number(req.body?.priceCents));
    const stock = Math.max(0, Math.floor(Number(req.body?.stock ?? 0)));
    const categoryId = req.body?.categoryId ? Number(req.body.categoryId) : null;
    const brandId = req.body?.brandId ? Number(req.body.brandId) : null;
    const images = Array.isArray(req.body?.images)
      ? req.body.images.filter((u: unknown) => typeof u === 'string' && u.trim())
      : [];

    if (!name || !sku || !shortDescription || Number.isNaN(priceCents) || priceCents <= 0) {
      res.status(400).json({ error: 'Product name, unique SKU, summary, and valid price are required.' });
      return;
    }

    const slug = `${slugify(name) || 'item'}-${crypto.randomInt(100, 999)}`;
    const created = await db
      .insert(products)
      .values({
        vendorId: v.id,
        categoryId,
        brandId,
        name,
        slug,
        sku,
        shortDescription,
        description: description || shortDescription,
        priceCents,
        stock,
        images,
        productType: typeof req.body?.productType === 'string' ? req.body.productType : 'physical',
        status: req.body?.status === 'draft' ? 'draft' : 'published',
        moq: Math.max(1, Math.floor(Number(req.body?.moq ?? 1))),
        isDemo: false,
      })
      .returning();

    res.status(201).json({ product: created[0] });
  } catch (error) {
    console.error('Vendor product creation failed:', error);
    res.status(500).json({ error: 'Unable to publish product. Ensure SKU is unique.' });
  }
});

vendorRouter.put('/products/:id', requireAuth, requireVendor, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const existing = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.vendorId, req.vendor!.id)))
      .limit(1);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Vendor product not found.' });
      return;
    }

    const current = existing[0];
    const nextPriceCents =
      req.body?.priceCents !== undefined ? Math.round(Number(req.body.priceCents)) : current.priceCents;
    if (Number.isNaN(nextPriceCents) || nextPriceCents <= 0) {
      res.status(400).json({ error: 'Product price must be greater than zero.' });
      return;
    }

    const updated = await db
      .update(products)
      .set({
        name: typeof req.body?.name === 'string' ? req.body.name.trim() : current.name,
        shortDescription:
          typeof req.body?.shortDescription === 'string'
            ? req.body.shortDescription.trim()
            : current.shortDescription,
        description:
          typeof req.body?.description === 'string' ? req.body.description.trim() : current.description,
        priceCents: nextPriceCents,
        stock: req.body?.stock !== undefined ? Math.max(0, Math.floor(Number(req.body.stock))) : current.stock,
        status:
          typeof req.body?.status === 'string' && ['published', 'draft', 'archived'].includes(req.body.status)
            ? req.body.status
            : current.status,
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, id), eq(products.vendorId, req.vendor!.id)))
      .returning();

    res.json({ product: updated[0] });
  } catch (error) {
    console.error('Vendor product update failed:', error);
    res.status(500).json({ error: 'Unable to update vendor product.' });
  }
});

vendorRouter.get('/orders', requireAuth, requireVendor, async (req: AuthRequest, res) => {
  try {
    const vendorItems = await db
      .select({
        orderItemId: orderItems.id,
        orderId: orders.id,
        orderNumber: orders.orderNumber,
        customerName: orders.customerName,
        shippingCity: orders.shippingCity,
        shippingCountry: orders.shippingCountry,
        orderStatus: orders.status,
        paymentStatus: orders.paymentStatus,
        productName: orderItems.productName,
        variantLabel: orderItems.variantLabel,
        quantity: orderItems.quantity,
        lineTotalCents: orderItems.lineTotalCents,
        createdAt: orders.createdAt,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(eq(orderItems.vendorId, req.vendor!.id))
      .orderBy(desc(orders.createdAt));

    const [stats] = await db
      .select({
        totalUnitsSold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
        grossRevenueCents: sql<number>`coalesce(sum(${orderItems.lineTotalCents}), 0)::int`,
      })
      .from(orderItems)
      .where(eq(orderItems.vendorId, req.vendor!.id));

    res.json({
      orders: vendorItems,
      analytics: {
        totalUnitsSold: stats?.totalUnitsSold ?? 0,
        grossRevenueCents: stats?.grossRevenueCents ?? 0,
        totalEarningsCents: req.vendor!.totalEarningsCents,
        pendingPayoutCents: req.vendor!.pendingPayoutCents,
        commissionRatePct: req.vendor!.commissionRatePct,
      },
    });
  } catch (error) {
    console.error('Vendor orders load failed:', error);
    res.status(500).json({ error: 'Unable to load vendor orders.' });
  }
});
