import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../db/index.ts';
import {
  cartItems,
  carts,
  loyaltyTransactions,
  orderEvents,
  orderItems,
  orders,
  products,
  profiles,
  refunds,
  reviews,
  savedAddresses,
  stockMovements,
  supportTickets,
  wishlists,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { logAudit } from '../../middleware/rateLimit.ts';
import { executeAtomicOrder } from '../services/checkoutService.ts';
import { saveUploadedImage } from '../storage/objectStorage.ts';

export const accountRouter = Router();

async function getOrCreateCartId(profileId: number): Promise<number> {
  const existing = await db.select().from(carts).where(eq(carts.profileId, profileId)).limit(1);
  if (existing.length > 0) return existing[0].id;
  const created = await db
    .insert(carts)
    .values({ profileId })
    .onConflictDoUpdate({ target: carts.profileId, set: { updatedAt: new Date() } })
    .returning();
  return created[0].id;
}

async function fetchHydratedCart(cartId: number) {
  return db
    .select({
      id: cartItems.id,
      productId: cartItems.productId,
      variantLabel: cartItems.variantLabel,
      quantity: cartItems.quantity,
      savedForLater: cartItems.savedForLater,
      name: products.name,
      slug: products.slug,
      priceCents: products.priceCents,
      flashSalePriceCents: products.flashSalePriceCents,
      flashSaleEndsAt: products.flashSaleEndsAt,
      moq: products.moq,
      tierPricing: products.tierPricing,
      stock: products.stock,
      images: products.images,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(desc(cartItems.createdAt));
}

accountRouter.get('/profile', requireAuth, async (req: AuthRequest, res) => {
  res.json({ profile: req.profile });
});

accountRouter.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : profile.fullName;
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : profile.phone;
    const address = typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 240) : profile.address;
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 100) : profile.city;
    const postalCode =
      typeof req.body?.postalCode === 'string' ? req.body.postalCode.trim().slice(0, 30) : profile.postalCode;
    const country = typeof req.body?.country === 'string' ? req.body.country.trim().slice(0, 80) : profile.country;
    const businessName =
      typeof req.body?.businessName === 'string' ? req.body.businessName.trim().slice(0, 120) : profile.businessName;
    const taxId = typeof req.body?.taxId === 'string' ? req.body.taxId.trim().slice(0, 60) : profile.taxId;
    const notificationPrefs =
      typeof req.body?.notificationPrefs === 'object' && req.body.notificationPrefs !== null
        ? {
            orderUpdates: Boolean(req.body.notificationPrefs.orderUpdates),
            promotions: Boolean(req.body.notificationPrefs.promotions),
            backInStock: Boolean(req.body.notificationPrefs.backInStock),
            securityAlerts: Boolean(req.body.notificationPrefs.securityAlerts),
          }
        : profile.notificationPrefs;

    const updated = await db
      .update(profiles)
      .set({
        fullName,
        phone,
        address,
        city,
        postalCode,
        country,
        businessName,
        taxId,
        notificationPrefs,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, profile.id))
      .returning();

    res.json({ profile: updated[0] });
  } catch (error) {
    console.error('Failed to update profile:', error);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

accountRouter.put('/profile/avatar', requireAuth, async (req: AuthRequest, res) => {
  try {
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';

    const saved = await saveUploadedImage({
      mimeType,
      dataBase64,
      maxBytes: 2 * 1024 * 1024,
      folder: 'avatars',
      prefix: 'avatar',
    });

    const updated = await db
      .update(profiles)
      .set({ avatarUrl: saved.url, updatedAt: new Date() })
      .where(eq(profiles.id, req.profile!.id))
      .returning();

    res.json({ profile: updated[0], storageDriver: saved.driver, persistent: saved.persistent });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'UNSUPPORTED_IMAGE_TYPE' || error.message === 'INVALID_IMAGE_BYTES') {
        res.status(400).json({ error: 'Only valid JPEG, PNG, and WebP profile images are supported.' });
        return;
      }
      if (error.message === 'IMAGE_TOO_LARGE') {
        res.status(400).json({ error: 'Profile image must be smaller than 2 MB.' });
        return;
      }
    }
    console.error('Failed to upload avatar:', error);
    res.status(500).json({ error: 'Unable to upload profile image.' });
  }
});

accountRouter.post('/account/delete-request', requireAuth, async (req: AuthRequest, res) => {
  try {
    const updated = await db
      .update(profiles)
      .set({ deletionRequestedAt: new Date(), updatedAt: new Date() })
      .where(eq(profiles.id, req.profile!.id))
      .returning();

    await logAudit({
      actorEmail: req.profile!.email,
      actorRole: req.profile!.role,
      action: 'ACCOUNT_DELETION_REQUESTED',
      entityType: 'profile',
      entityId: req.profile!.id,
    });

    res.json({ profile: updated[0], requested: true });
  } catch (error) {
    console.error('Account deletion request failed:', error);
    res.status(500).json({ error: 'Unable to record account deletion request.' });
  }
});

accountRouter.get('/loyalty', requireAuth, async (req: AuthRequest, res) => {
  try {
    const transactions = await db
      .select()
      .from(loyaltyTransactions)
      .where(eq(loyaltyTransactions.profileId, req.profile!.id))
      .orderBy(desc(loyaltyTransactions.createdAt))
      .limit(25);

    res.json({
      loyaltyPoints: req.profile!.loyaltyPoints,
      storeCreditCents: req.profile!.storeCreditCents,
      referralCode: req.profile!.referralCode,
      transactions,
    });
  } catch (error) {
    console.error('Loyalty load failed:', error);
    res.status(500).json({ error: 'Unable to load rewards ledger.' });
  }
});

accountRouter.post('/loyalty/redeem-points', requireAuth, async (req: AuthRequest, res) => {
  try {
    const pointsToRedeem = Math.floor(Number(req.body?.points ?? 0));
    if (pointsToRedeem < 100) {
      res.status(400).json({ error: 'Minimum 100 loyalty points required for conversion ($5 store credit).' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const fresh = await tx.select().from(profiles).where(eq(profiles.id, req.profile!.id)).limit(1);
      if (!fresh[0] || fresh[0].loyaltyPoints < pointsToRedeem) {
        return { ok: false as const };
      }
      // 100 points = $5.00 (500 cents) store credit
      const creditCents = Math.floor((pointsToRedeem / 100) * 500);
      const updated = await tx
        .update(profiles)
        .set({
          loyaltyPoints: sql`${profiles.loyaltyPoints} - ${pointsToRedeem}`,
          storeCreditCents: sql`${profiles.storeCreditCents} + ${creditCents}`,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, req.profile!.id))
        .returning();

      await tx.insert(loyaltyTransactions).values({
        profileId: req.profile!.id,
        pointsDelta: -pointsToRedeem,
        storeCreditDeltaCents: creditCents,
        reason: `Converted ${pointsToRedeem} loyalty points to store credit`,
      });

      return { ok: true as const, profile: updated[0], creditCents };
    });

    if (!result.ok) {
      res.status(400).json({ error: 'Insufficient loyalty points balance.' });
      return;
    }

    res.json({ profile: result.profile, creditCents: result.creditCents });
  } catch (error) {
    console.error('Redeem points error:', error);
    res.status(500).json({ error: 'Unable to convert loyalty points.' });
  }
});

accountRouter.get('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(savedAddresses)
      .where(eq(savedAddresses.profileId, req.profile!.id))
      .orderBy(desc(savedAddresses.isDefault), desc(savedAddresses.createdAt));
    res.json({ addresses: rows });
  } catch (error) {
    console.error('Failed to load addresses:', error);
    res.status(500).json({ error: 'Unable to load saved addresses.' });
  }
});

accountRouter.post('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profileId = req.profile!.id;
    const label = typeof req.body?.label === 'string' && req.body.label.trim() ? req.body.label.trim().slice(0, 40) : 'Home';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : '';
    const address = typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 240) : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 100) : '';
    const postalCode = typeof req.body?.postalCode === 'string' ? req.body.postalCode.trim().slice(0, 30) : '';
    const country = typeof req.body?.country === 'string' ? req.body.country.trim().slice(0, 80) : '';
    const wantDefault = Boolean(req.body?.isDefault);

    if (!fullName || !phone || !address || !city || !postalCode || !country) {
      res.status(400).json({ error: 'All delivery address fields are required.' });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: savedAddresses.id })
        .from(savedAddresses)
        .where(eq(savedAddresses.profileId, profileId));

      const isDefault = wantDefault || existing.length === 0;
      if (isDefault) {
        await tx
          .update(savedAddresses)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(eq(savedAddresses.profileId, profileId));
      }

      const inserted = await tx
        .insert(savedAddresses)
        .values({
          profileId,
          label,
          fullName,
          phone,
          address,
          city,
          postalCode,
          country,
          isDefault,
        })
        .returning();

      return inserted[0];
    });

    res.status(201).json({ address: created });
  } catch (error) {
    console.error('Failed to save address:', error);
    res.status(500).json({ error: 'Unable to save delivery address.' });
  }
});

accountRouter.put('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid address ID.' });
      return;
    }
    const profileId = req.profile!.id;
    const existingRows = await db
      .select()
      .from(savedAddresses)
      .where(and(eq(savedAddresses.id, id), eq(savedAddresses.profileId, profileId)))
      .limit(1);

    if (existingRows.length === 0) {
      res.status(404).json({ error: 'Saved address not found.' });
      return;
    }

    const current = existingRows[0];
    const label = typeof req.body?.label === 'string' && req.body.label.trim() ? req.body.label.trim().slice(0, 40) : current.label;
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : current.fullName;
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : current.phone;
    const address = typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 240) : current.address;
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 100) : current.city;
    const postalCode = typeof req.body?.postalCode === 'string' ? req.body.postalCode.trim().slice(0, 30) : current.postalCode;
    const country = typeof req.body?.country === 'string' ? req.body.country.trim().slice(0, 80) : current.country;
    const isDefault = req.body?.isDefault !== undefined ? Boolean(req.body.isDefault) : current.isDefault;

    if (!fullName || !phone || !address || !city || !postalCode || !country) {
      res.status(400).json({ error: 'All delivery address fields are required.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      if (isDefault) {
        await tx
          .update(savedAddresses)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(eq(savedAddresses.profileId, profileId));
      }

      const rows = await tx
        .update(savedAddresses)
        .set({
          label,
          fullName,
          phone,
          address,
          city,
          postalCode,
          country,
          isDefault,
          updatedAt: new Date(),
        })
        .where(and(eq(savedAddresses.id, id), eq(savedAddresses.profileId, profileId)))
        .returning();

      return rows[0];
    });

    res.json({ address: updated });
  } catch (error) {
    console.error('Failed to update address:', error);
    res.status(500).json({ error: 'Unable to update address.' });
  }
});

accountRouter.delete('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid address ID.' });
      return;
    }
    await db
      .delete(savedAddresses)
      .where(and(eq(savedAddresses.id, id), eq(savedAddresses.profileId, req.profile!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete address:', error);
    res.status(500).json({ error: 'Unable to delete address.' });
  }
});

accountRouter.get('/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cartId = await getOrCreateCartId(req.profile!.id);
    const items = await fetchHydratedCart(cartId);
    res.json({ items });
  } catch (error) {
    console.error('Failed to fetch cart:', error);
    res.status(500).json({ error: 'Unable to load shopping bag.' });
  }
});

accountRouter.post('/cart/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    const quantity = Math.max(1, Math.min(200, Math.floor(Number(req.body?.quantity ?? 1))));
    const variantLabel =
      typeof req.body?.variantLabel === 'string' && req.body.variantLabel.trim()
        ? req.body.variantLabel.trim().slice(0, 120)
        : 'Standard';

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product.' });
      return;
    }

    const productRows = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (productRows.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (productRows[0].stock < quantity) {
      res.status(400).json({ error: 'Requested quantity exceeds available stock.' });
      return;
    }

    const cartId = await getOrCreateCartId(req.profile!.id);
    const existing = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.cartId, cartId),
          eq(cartItems.productId, productId),
          eq(cartItems.variantLabel, variantLabel),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      const nextQty = Math.min(productRows[0].stock, existing[0].quantity + quantity);
      await db
        .update(cartItems)
        .set({ quantity: nextQty, savedForLater: false })
        .where(eq(cartItems.id, existing[0].id));
    } else {
      await db.insert(cartItems).values({ cartId, productId, variantLabel, quantity, savedForLater: false });
    }

    await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
    const items = await fetchHydratedCart(cartId);
    res.json({ items });
  } catch (error) {
    console.error('Failed to add cart item:', error);
    res.status(500).json({ error: 'Unable to add item to bag.' });
  }
});

accountRouter.post('/cart/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
    const cartId = await getOrCreateCartId(req.profile!.id);

    for (const rawItem of incoming.slice(0, 30)) {
      const productId = Number(rawItem?.productId);
      const quantity = Math.max(1, Math.min(200, Math.floor(Number(rawItem?.quantity ?? 1))));
      const variantLabel =
        typeof rawItem?.variantLabel === 'string' && rawItem.variantLabel.trim()
          ? rawItem.variantLabel.trim().slice(0, 120)
          : 'Standard';

      if (!Number.isInteger(productId) || productId <= 0) continue;
      const productRows = await db.select().from(products).where(eq(products.id, productId)).limit(1);
      if (productRows.length === 0 || productRows[0].stock <= 0) continue;

      const existing = await db
        .select()
        .from(cartItems)
        .where(
          and(
            eq(cartItems.cartId, cartId),
            eq(cartItems.productId, productId),
            eq(cartItems.variantLabel, variantLabel),
          ),
        )
        .limit(1);

      if (existing.length > 0) {
        const nextQty = Math.min(productRows[0].stock, Math.max(existing[0].quantity, quantity));
        await db.update(cartItems).set({ quantity: nextQty }).where(eq(cartItems.id, existing[0].id));
      } else {
        await db
          .insert(cartItems)
          .values({
            cartId,
            productId,
            variantLabel,
            quantity: Math.min(productRows[0].stock, quantity),
            savedForLater: Boolean(rawItem?.savedForLater),
          });
      }
    }

    const items = await fetchHydratedCart(cartId);
    res.json({ items });
  } catch (error) {
    console.error('Failed to sync cart:', error);
    res.status(500).json({ error: 'Unable to sync shopping bag.' });
  }
});

accountRouter.patch('/cart/items/:itemId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params['itemId']);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      res.status(400).json({ error: 'Invalid cart item ID.' });
      return;
    }
    const cartId = await getOrCreateCartId(req.profile!.id);

    const existing = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)))
      .limit(1);

    if (existing.length === 0) {
      res.status(404).json({ error: 'Cart item not found.' });
      return;
    }

    if (req.body?.savedForLater !== undefined && req.body?.quantity === undefined) {
      await db
        .update(cartItems)
        .set({ savedForLater: Boolean(req.body.savedForLater) })
        .where(eq(cartItems.id, itemId));
    } else {
      const quantity = Math.floor(Number(req.body?.quantity));
      if (quantity <= 0) {
        await db.delete(cartItems).where(eq(cartItems.id, itemId));
      } else {
        const productRows = await db
          .select({ stock: products.stock })
          .from(products)
          .where(eq(products.id, existing[0].productId))
          .limit(1);
        const maxStock = productRows[0]?.stock ?? 1;
        await db
          .update(cartItems)
          .set({
            quantity: Math.min(maxStock, quantity),
            savedForLater:
              req.body?.savedForLater !== undefined ? Boolean(req.body.savedForLater) : existing[0].savedForLater,
          })
          .where(eq(cartItems.id, itemId));
      }
    }

    await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
    const items = await fetchHydratedCart(cartId);
    res.json({ items });
  } catch (error) {
    console.error('Failed to update cart item:', error);
    res.status(500).json({ error: 'Unable to update item quantity.' });
  }
});

accountRouter.delete('/cart/items/:itemId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params['itemId']);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      res.status(400).json({ error: 'Invalid cart item ID.' });
      return;
    }
    const cartId = await getOrCreateCartId(req.profile!.id);
    await db.delete(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)));
    const items = await fetchHydratedCart(cartId);
    res.json({ items });
  } catch (error) {
    console.error('Failed to delete cart item:', error);
    res.status(500).json({ error: 'Unable to remove item from bag.' });
  }
});

accountRouter.get('/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: wishlists.id,
        productId: products.id,
        listName: wishlists.listName,
        name: products.name,
        slug: products.slug,
        priceCents: products.priceCents,
        stock: products.stock,
        images: products.images,
        shortDescription: products.shortDescription,
      })
      .from(wishlists)
      .innerJoin(products, eq(wishlists.productId, products.id))
      .where(eq(wishlists.profileId, req.profile!.id))
      .orderBy(desc(wishlists.createdAt));

    res.json({ wishlist: rows });
  } catch (error) {
    console.error('Failed to fetch wishlist:', error);
    res.status(500).json({ error: 'Unable to load wishlist.' });
  }
});

accountRouter.post('/wishlist/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    const listName =
      typeof req.body?.listName === 'string' && req.body.listName.trim()
        ? req.body.listName.trim().slice(0, 60)
        : 'Saved Items';

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product.' });
      return;
    }

    const existing = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.profileId, req.profile!.id), eq(wishlists.productId, productId)))
      .limit(1);

    let saved = false;
    if (existing.length > 0) {
      if (req.body?.listName && existing[0].listName !== listName) {
        await db.update(wishlists).set({ listName }).where(eq(wishlists.id, existing[0].id));
        saved = true;
      } else {
        await db.delete(wishlists).where(eq(wishlists.id, existing[0].id));
        saved = false;
      }
    } else {
      await db.insert(wishlists).values({ profileId: req.profile!.id, productId, listName });
      saved = true;
    }

    const rows = await db
      .select({
        id: wishlists.id,
        productId: products.id,
        listName: wishlists.listName,
        name: products.name,
        slug: products.slug,
        priceCents: products.priceCents,
        stock: products.stock,
        images: products.images,
        shortDescription: products.shortDescription,
      })
      .from(wishlists)
      .innerJoin(products, eq(wishlists.productId, products.id))
      .where(eq(wishlists.profileId, req.profile!.id))
      .orderBy(desc(wishlists.createdAt));

    res.json({ saved, wishlist: rows });
  } catch (error) {
    console.error('Failed to toggle wishlist:', error);
    res.status(500).json({ error: 'Unable to update wishlist.' });
  }
});

accountRouter.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.profileId, req.profile!.id))
      .orderBy(desc(orders.createdAt));

    const enriched = await Promise.all(
      userOrders.map(async (order) => {
        const [items, events] = await Promise.all([
          db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
          db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(desc(orderEvents.createdAt)),
        ]);
        return { ...order, items, events };
      }),
    );

    res.json({ orders: enriched });
  } catch (error) {
    console.error('Failed to fetch order history:', error);
    res.status(500).json({ error: 'Unable to load order history.' });
  }
});

accountRouter.post('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const customerName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : '';
    const customerEmail =
      typeof req.body?.customerEmail === 'string' && req.body.customerEmail.trim()
        ? req.body.customerEmail.trim().toLowerCase()
        : profile.email;
    const customerPhone = typeof req.body?.customerPhone === 'string' ? req.body.customerPhone.trim() : '';
    const shippingAddress = typeof req.body?.shippingAddress === 'string' ? req.body.shippingAddress.trim() : '';
    const shippingCity = typeof req.body?.shippingCity === 'string' ? req.body.shippingCity.trim() : '';
    const shippingPostalCode =
      typeof req.body?.shippingPostalCode === 'string' ? req.body.shippingPostalCode.trim() : '';
    const shippingCountry = typeof req.body?.shippingCountry === 'string' ? req.body.shippingCountry.trim() : '';

    if (
      !customerName ||
      !customerEmail ||
      !customerPhone ||
      !shippingAddress ||
      !shippingCity ||
      !shippingPostalCode ||
      !shippingCountry
    ) {
      res.status(400).json({ error: 'Please complete all required delivery details.' });
      return;
    }

    const order = await executeAtomicOrder({
      profile,
      isGuest: false,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      shippingCity,
      shippingPostalCode,
      shippingCountry,
      shippingZoneId: req.body?.shippingZoneId ? Number(req.body.shippingZoneId) : null,
      shippingMethod: typeof req.body?.shippingMethod === 'string' ? req.body.shippingMethod : undefined,
      paymentMethod: typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod : 'cod',
      paymentSenderNumber: req.body?.paymentSenderNumber,
      paymentTrxId: req.body?.paymentTrxId,
      couponCode: req.body?.couponCode,
      giftCardCode: req.body?.giftCardCode,
      useStoreCredit: Boolean(req.body?.useStoreCredit),
      idempotencyKey: typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined,
      items: Array.isArray(req.body?.items) ? req.body.items : [],
    });

    res.status(201).json({ order });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'DEMO_PAYMENT_DISABLED') {
        res.status(403).json({
          error: 'Demo payment mode is disabled while live payment gateways are active.',
        });
        return;
      }
      const missingEnv = (error as Error & { missingEnvVars?: string[] }).missingEnvVars;
      if (error.message.startsWith('GATEWAY_UNCONFIGURED:')) {
        res.status(501).json({
          error: `${error.message.split(':')[1]} requires server credentials in environment secrets before live charges can be processed.`,
          code: 'CONFIGURATION_REQUIRED',
          missingEnvVars: missingEnv ?? [],
        });
        return;
      }
      if (error.message.startsWith('MFS_FIELDS_REQUIRED:')) {
        const label = error.message.split(':')[1];
        res.status(400).json({
          error: `Provide your ${label} sender phone number and valid Transaction ID (TrxID).`,
        });
        return;
      }
      if (error.message === 'STORE_CREDIT_REQUIRES_AUTH') {
        res.status(401).json({ error: 'Sign in to pay with Store Credit.' });
        return;
      }
      if (error.message === 'DUPLICATE_IDEMPOTENCY_KEY') {
        res.status(409).json({ error: 'Duplicate checkout idempotency key conflict. Please retry.' });
        return;
      }
      if (error.message === 'EMPTY_BAG') {
        res.status(400).json({ error: 'Your bag is empty.' });
        return;
      }
      if (error.message.startsWith('INSUFFICIENT_STORE_CREDIT:')) {
        res.status(400).json({ error: 'Insufficient Store Credit balance for full order settlement.' });
        return;
      }
      if (error.message.startsWith('MOQ_REQUIRED:')) {
        const [, pName, moq] = error.message.split(':');
        res.status(400).json({ error: `Minimum order quantity for ${pName} is ${moq} units.` });
        return;
      }
      if (error.message.startsWith('OUT_OF_STOCK')) {
        const detail = error.message.includes(':') ? error.message.split(':')[1] : '';
        res.status(409).json({
          error: detail
            ? `Insufficient stock for ${detail}. Please adjust your bag quantity.`
            : 'One or more items in your bag are out of stock.',
        });
        return;
      }
      if (error.message === 'INVALID_ITEM') {
        res.status(400).json({ error: 'Invalid item in order request.' });
        return;
      }
    }
    console.error('Failed to place order:', error);
    res.status(500).json({ error: 'Unable to complete order right now.' });
  }
});

accountRouter.post('/orders/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params['id']);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'Invalid order identifier.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.profileId, req.profile!.id)))
        .limit(1);

      if (existing.length === 0) {
        return { ok: false as const, errorStatus: 404, errorMsg: 'Order not found.' };
      }

      const order = existing[0];
      const cancellableStatuses = new Set(['pending', 'placed', 'confirmed']);
      if (!cancellableStatuses.has(order.status)) {
        return {
          ok: false as const,
          errorStatus: 400,
          errorMsg: 'Orders can only be cancelled while Pending or Confirmed, before processing begins.',
        };
      }

      const updated = await tx
        .update(orders)
        .set({
          status: 'cancelled',
          trackingNote: 'Cancelled by customer before dispatch. Inventory restored.',
          updatedAt: new Date(),
        })
        .where(and(eq(orders.id, order.id), eq(orders.profileId, req.profile!.id)))
        .returning();

      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      for (const item of items) {
        if (item.productId !== null) {
          await tx
            .update(products)
            .set({
              stock: sql`${products.stock} + ${item.quantity}`,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId));

          await tx.insert(stockMovements).values({
            productId: item.productId,
            delta: item.quantity,
            reason: `Order Cancelled (${order.orderNumber})`,
            actorEmail: req.profile!.email,
          });
        }
      }

      await tx.insert(orderEvents).values({
        orderId: order.id,
        actorRole: 'customer',
        status: 'cancelled',
        note: 'Cancelled by customer. Inventory restored.',
      });

      return { ok: true as const, order: { ...updated[0], items } };
    });

    if (!result.ok) {
      res.status(result.errorStatus).json({ error: result.errorMsg });
      return;
    }

    res.json({ order: result.order });
  } catch (error) {
    console.error('Failed to cancel order:', error);
    res.status(500).json({ error: 'Unable to cancel order right now.' });
  }
});

// Returns & Refunds Requests (RMA)
accountRouter.get('/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: refunds.id,
        orderId: refunds.orderId,
        orderNumber: orders.orderNumber,
        type: refunds.type,
        reason: refunds.reason,
        amountCents: refunds.amountCents,
        refundTo: refunds.refundTo,
        status: refunds.status,
        adminNote: refunds.adminNote,
        createdAt: refunds.createdAt,
        updatedAt: refunds.updatedAt,
      })
      .from(refunds)
      .innerJoin(orders, eq(refunds.orderId, orders.id))
      .where(eq(refunds.profileId, req.profile!.id))
      .orderBy(desc(refunds.createdAt));

    res.json({ returns: rows });
  } catch (error) {
    console.error('Returns fetch error:', error);
    res.status(500).json({ error: 'Unable to load return requests.' });
  }
});

accountRouter.post('/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().toUpperCase() : '';
    const type =
      req.body?.type === 'replacement' ? 'replacement' : req.body?.type === 'return' ? 'return' : 'refund';
    const refundTo = req.body?.refundTo === 'original_method' ? 'original_method' : 'store_credit';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 800) : '';

    if (!orderNumber || reason.length < 5) {
      res.status(400).json({ error: 'Select a valid order and explain the reason for return or refund.' });
      return;
    }

    const matched = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, orderNumber), eq(orders.profileId, req.profile!.id)))
      .limit(1);
    if (matched.length === 0) {
      res.status(404).json({ error: 'Order not found on your account.' });
      return;
    }

    const order = matched[0];
    if (order.paymentStatus === 'demo_authorized' || order.paymentMethod === 'online_demo') {
      res.status(400).json({ error: 'Demo test-mode orders are not eligible for monetary refunds or store credit.' });
      return;
    }
    if (['awaiting_gateway', 'failed', 'refunded'].includes(order.paymentStatus)) {
      res.status(400).json({ error: 'Refund requests are only available for completed or cash-confirmed orders.' });
      return;
    }
    const requestedAmount =
      req.body?.amountCents !== undefined
        ? Math.min(order.totalCents, Math.max(100, Math.round(Number(req.body.amountCents))))
        : order.totalCents;

    const inserted = await db
      .insert(refunds)
      .values({
        orderId: order.id,
        profileId: req.profile!.id,
        type,
        reason,
        amountCents: requestedAmount,
        refundTo,
        status: 'requested',
      })
      .returning();

    res.status(201).json({ returnRequest: inserted[0] });
  } catch (error) {
    console.error('Return request error:', error);
    res.status(500).json({ error: 'Unable to submit return/refund request.' });
  }
});

// My Reviews & Support Tickets
accountRouter.get('/account/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: reviews.id,
        productId: reviews.productId,
        productName: products.name,
        productSlug: products.slug,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        isPublished: reviews.isPublished,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .innerJoin(products, eq(reviews.productId, products.id))
      .where(eq(reviews.profileId, req.profile!.id))
      .orderBy(desc(reviews.createdAt));

    res.json({ reviews: rows });
  } catch (error) {
    console.error('User reviews error:', error);
    res.status(500).json({ error: 'Unable to load your reviews.' });
  }
});

accountRouter.get('/account/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.profileId, req.profile!.id))
      .orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  } catch (error) {
    console.error('User tickets error:', error);
    res.status(500).json({ error: 'Unable to load your support tickets.' });
  }
});

accountRouter.post('/products/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params['id']);
    const rating = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating))));
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 1200) : '';

    if (!Number.isInteger(productId) || productId <= 0 || !title || !comment) {
      res.status(400).json({ error: 'Provide a rating, headline, and review text.' });
      return;
    }

    const prodRows = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (prodRows.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const authorName =
      req.profile!.fullName.trim() || req.profile!.email.split('@')[0] || 'Verified Customer';

    const inserted = await db
      .insert(reviews)
      .values({
        productId,
        profileId: req.profile!.id,
        authorName,
        rating,
        title,
        comment,
        isPublished: true,
      })
      .returning();

    const stats = await db
      .select({
        avg: sql<string>`coalesce(round(avg(${reviews.rating})::numeric, 2), 0)`,
        total: sql<number>`cast(count(${reviews.id}) as int)`,
      })
      .from(reviews)
      .where(and(eq(reviews.productId, productId), eq(reviews.isPublished, true)));

    await db
      .update(products)
      .set({
        ratingAvg: stats[0]?.avg ?? '0.00',
        reviewCount: stats[0]?.total ?? 0,
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId));

    res.status(201).json({ review: inserted[0] });
  } catch (error) {
    console.error('Failed to submit review:', error);
    res.status(500).json({ error: 'Unable to submit review.' });
  }
});
