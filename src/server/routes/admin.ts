import { Router } from 'express';
import { and, count, desc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  blogPosts,
  brands,
  categories,
  coupons,
  giftCards,
  loyaltyTransactions,
  orderEvents,
  orderItems,
  orders,
  paymentTransactions,
  productQuestions,
  products,
  profiles,
  promotionalBanners,
  quoteRequests,
  refunds,
  reviews,
  shippingZones,
  stockMovements,
  storeSettings,
  supportTickets,
  vendorPayouts,
  vendors,
  warehouses,
} from '../../db/schema.ts';
import { DEFAULT_STORE_SETTINGS } from '../../db/seed.ts';
import { requireAdmin, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { logAudit } from '../../middleware/rateLimit.ts';
import { getObjectStorageStatus, saveUploadedImage } from '../storage/objectStorage.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parsePositiveInt(raw: unknown): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

adminRouter.get('/overview', async (req, res) => {
  try {
    const fromParam = typeof req.query['from'] === 'string' && req.query['from'] ? new Date(req.query['from']) : null;
    const toParam = typeof req.query['to'] === 'string' && req.query['to'] ? new Date(req.query['to']) : null;

    const orderDateFilters = [];
    if (fromParam && !Number.isNaN(fromParam.getTime())) orderDateFilters.push(gte(orders.createdAt, fromParam));
    if (toParam && !Number.isNaN(toParam.getTime())) orderDateFilters.push(lte(orders.createdAt, toParam));

    const [orderStats] = await db
      .select({
        totalOrders: sql<number>`cast(count(case when ${orders.paymentStatus} != 'demo_authorized' then 1 end) as int)`,
        demoOrders: sql<number>`cast(count(case when ${orders.paymentStatus} = 'demo_authorized' then 1 end) as int)`,
        totalRevenueCents: sql<number>`coalesce(sum(case when ${orders.status} != 'cancelled' and ${orders.paymentStatus} != 'demo_authorized' then ${orders.totalCents} else 0 end), 0)::int`,
        pendingOrders: sql<number>`cast(count(case when ${orders.status} in ('pending', 'placed', 'confirmed', 'processing') and ${orders.paymentStatus} != 'demo_authorized' then 1 end) as int)`,
        avgOrderValueCents: sql<number>`coalesce(avg(case when ${orders.status} != 'cancelled' and ${orders.paymentStatus} != 'demo_authorized' then ${orders.totalCents} end), 0)::int`,
      })
      .from(orders)
      .where(orderDateFilters.length > 0 ? and(...orderDateFilters) : undefined);

    const [customerStats] = await db
      .select({ totalCustomers: sql<number>`cast(count(${profiles.id}) as int)` })
      .from(profiles);

    const [productStats] = await db
      .select({
        totalProducts: sql<number>`cast(count(${products.id}) as int)`,
        lowStockCount: sql<number>`cast(count(case when ${products.stock} <= 10 then 1 end) as int)`,
      })
      .from(products);

    const [openTicketsStat] = await db
      .select({ count: sql<number>`cast(count(${supportTickets.id}) as int)` })
      .from(supportTickets)
      .where(ne(supportTickets.status, 'resolved'));

    const [pendingRefundsStat] = await db
      .select({ count: sql<number>`cast(count(${refunds.id}) as int)` })
      .from(refunds)
      .where(eq(refunds.status, 'requested'));

    const [pendingVendorsStat] = await db
      .select({ count: sql<number>`cast(count(${vendors.id}) as int)` })
      .from(vendors)
      .where(eq(vendors.status, 'pending'));

    const recentOrders = await db
      .select()
      .from(orders)
      .where(orderDateFilters.length > 0 ? and(...orderDateFilters) : undefined)
      .orderBy(desc(orders.createdAt))
      .limit(10);

    const lowStockProducts = await db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        stock: products.stock,
        priceCents: products.priceCents,
      })
      .from(products)
      .where(lte(products.stock, 12))
      .orderBy(products.stock)
      .limit(8);

    const statusBreakdown = await db
      .select({
        status: orders.status,
        count: sql<number>`cast(count(${orders.id}) as int)`,
        revenueCents: sql<number>`coalesce(sum(case when ${orders.paymentStatus} != 'demo_authorized' then ${orders.totalCents} else 0 end), 0)::int`,
      })
      .from(orders)
      .where(orderDateFilters.length > 0 ? and(...orderDateFilters) : undefined)
      .groupBy(orders.status);

    const categorySales = await db
      .select({
        categoryName: sql<string>`coalesce(${categories.name}, 'Uncategorized')`,
        unitsSold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
        revenueCents: sql<number>`coalesce(sum(${orderItems.lineTotalCents}), 0)::int`,
      })
      .from(orderItems)
      .leftJoin(products, eq(orderItems.productId, products.id))
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .groupBy(categories.name);

    res.json({
      metrics: {
        totalOrders: orderStats?.totalOrders ?? 0,
        demoOrders: orderStats?.demoOrders ?? 0,
        totalRevenueCents: orderStats?.totalRevenueCents ?? 0,
        pendingOrders: orderStats?.pendingOrders ?? 0,
        avgOrderValueCents: orderStats?.avgOrderValueCents ?? 0,
        totalCustomers: customerStats?.totalCustomers ?? 0,
        totalProducts: productStats?.totalProducts ?? 0,
        lowStockCount: productStats?.lowStockCount ?? 0,
        openTickets: openTicketsStat?.count ?? 0,
        pendingRefunds: pendingRefundsStat?.count ?? 0,
        pendingVendors: pendingVendorsStat?.count ?? 0,
      },
      storage: getObjectStorageStatus(),
      recentOrders,
      lowStockProducts,
      statusBreakdown,
      categorySales,
    });
  } catch (error) {
    console.error('Failed to load admin overview:', error);
    res.status(500).json({ error: 'Unable to load dashboard analytics.' });
  }
});

adminRouter.post('/upload', async (req, res) => {
  try {
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';

    const saved = await saveUploadedImage({
      mimeType,
      dataBase64,
      maxBytes: 4 * 1024 * 1024,
      folder: 'products',
    });

    res.status(201).json({
      url: saved.url,
      storageDriver: saved.driver,
      persistent: saved.persistent,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'UNSUPPORTED_IMAGE_TYPE' || error.message === 'INVALID_IMAGE_BYTES') {
        res.status(400).json({ error: 'Only valid JPEG, PNG, and WebP images are supported.' });
        return;
      }
      if (error.message === 'IMAGE_TOO_LARGE') {
        res.status(400).json({ error: 'Image must be smaller than 4 MB.' });
        return;
      }
    }
    console.error('Failed to upload product image:', error);
    res.status(500).json({ error: 'Image upload failed.' });
  }
});

// Products Management + Bulk Actions + CSV Import
adminRouter.get('/products', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        brandId: products.brandId,
        brandName: brands.name,
        vendorId: products.vendorId,
        name: products.name,
        slug: products.slug,
        sku: products.sku,
        barcode: products.barcode,
        productType: products.productType,
        status: products.status,
        shortDescription: products.shortDescription,
        description: products.description,
        priceCents: products.priceCents,
        compareAtPriceCents: products.compareAtPriceCents,
        flashSalePriceCents: products.flashSalePriceCents,
        flashSaleEndsAt: products.flashSaleEndsAt,
        stock: products.stock,
        moq: products.moq,
        weightGrams: products.weightGrams,
        tierPricing: products.tierPricing,
        images: products.images,
        videoUrl: products.videoUrl,
        variants: products.variants,
        specs: products.specs,
        isFeatured: products.isFeatured,
        isNewArrival: products.isNewArrival,
        isBestSeller: products.isBestSeller,
        isTrending: products.isTrending,
        ratingAvg: products.ratingAvg,
        reviewCount: products.reviewCount,
        soldCount: products.soldCount,
        isDemo: products.isDemo,
        createdAt: products.createdAt,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .orderBy(desc(products.createdAt));
    res.json({ products: rows });
  } catch (error) {
    console.error('Failed to fetch admin products:', error);
    res.status(500).json({ error: 'Unable to load products.' });
  }
});

adminRouter.post('/products', async (req: AuthRequest, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const sku = typeof req.body?.sku === 'string' ? req.body.sku.trim().toUpperCase() : '';
    const shortDescription =
      typeof req.body?.shortDescription === 'string' ? req.body.shortDescription.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const priceCents = Math.round(Number(req.body?.priceCents));
    const compareAtPriceCents =
      req.body?.compareAtPriceCents !== null && req.body?.compareAtPriceCents !== undefined && req.body?.compareAtPriceCents !== ''
        ? Math.round(Number(req.body.compareAtPriceCents))
        : null;
    const flashSalePriceCents =
      req.body?.flashSalePriceCents ? Math.round(Number(req.body.flashSalePriceCents)) : null;
    const stock = Math.max(0, Math.floor(Number(req.body?.stock ?? 0)));
    const categoryId = req.body?.categoryId ? Number(req.body.categoryId) : null;
    const brandId = req.body?.brandId ? Number(req.body.brandId) : null;
    const images = Array.isArray(req.body?.images)
      ? req.body.images.filter((u: unknown) => typeof u === 'string' && u.trim())
      : [];
    const variants = Array.isArray(req.body?.variants) ? req.body.variants : [];
    const specs = Array.isArray(req.body?.specs) ? req.body.specs : [];
    const tierPricing = Array.isArray(req.body?.tierPricing) ? req.body.tierPricing : [];

    if (!name || !sku || !shortDescription || Number.isNaN(priceCents) || priceCents <= 0) {
      res.status(400).json({ error: 'Product name, SKU, summary, and valid price are required.' });
      return;
    }

    const baseSlug = slugify(typeof req.body?.slug === 'string' && req.body.slug ? req.body.slug : name);
    const slug = `${baseSlug}-${crypto.randomInt(100, 999)}`;

    const created = await db
      .insert(products)
      .values({
        categoryId,
        brandId,
        name,
        slug,
        sku,
        barcode: typeof req.body?.barcode === 'string' ? req.body.barcode.trim() : '',
        productType: typeof req.body?.productType === 'string' ? req.body.productType : 'physical',
        status: typeof req.body?.status === 'string' ? req.body.status : 'published',
        shortDescription,
        description: description || shortDescription,
        priceCents,
        compareAtPriceCents,
        flashSalePriceCents,
        stock,
        moq: Math.max(1, Math.floor(Number(req.body?.moq ?? 1))),
        weightGrams: Math.max(10, Math.floor(Number(req.body?.weightGrams ?? 500))),
        tierPricing,
        images,
        videoUrl: typeof req.body?.videoUrl === 'string' ? req.body.videoUrl.trim() : '',
        variants,
        specs,
        isFeatured: Boolean(req.body?.isFeatured),
        isNewArrival: Boolean(req.body?.isNewArrival),
        isBestSeller: Boolean(req.body?.isBestSeller),
        isTrending: Boolean(req.body?.isTrending),
        isDemo: false,
      })
      .returning();

    await logAudit({
      actorEmail: req.profile?.email,
      actorRole: 'admin',
      action: 'PRODUCT_CREATED',
      entityType: 'product',
      entityId: created[0].id,
      details: { sku, name },
    });

    res.status(201).json({ product: created[0] });
  } catch (error) {
    console.error('Failed to create product:', error);
    res.status(500).json({ error: 'Unable to create product. Ensure SKU is unique.' });
  }
});

adminRouter.put('/products/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const existing = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const current = existing[0];
    const nextPriceCents =
      req.body?.priceCents !== undefined ? Math.round(Number(req.body.priceCents)) : current.priceCents;
    if (Number.isNaN(nextPriceCents) || nextPriceCents <= 0) {
      res.status(400).json({ error: 'Product price must be greater than zero.' });
      return;
    }

    const nextStock =
      req.body?.stock !== undefined ? Math.max(0, Math.floor(Number(req.body.stock))) : current.stock;

    const updated = await db
      .update(products)
      .set({
        categoryId:
          req.body?.categoryId !== undefined ? (req.body.categoryId ? Number(req.body.categoryId) : null) : current.categoryId,
        brandId:
          req.body?.brandId !== undefined ? (req.body.brandId ? Number(req.body.brandId) : null) : current.brandId,
        name: typeof req.body?.name === 'string' ? req.body.name.trim() : current.name,
        sku: typeof req.body?.sku === 'string' ? req.body.sku.trim().toUpperCase() : current.sku,
        productType:
          typeof req.body?.productType === 'string' ? req.body.productType : current.productType,
        status: typeof req.body?.status === 'string' ? req.body.status : current.status,
        shortDescription:
          typeof req.body?.shortDescription === 'string'
            ? req.body.shortDescription.trim()
            : current.shortDescription,
        description:
          typeof req.body?.description === 'string' ? req.body.description.trim() : current.description,
        priceCents: nextPriceCents,
        compareAtPriceCents:
          req.body?.compareAtPriceCents !== undefined
            ? req.body.compareAtPriceCents
              ? Math.round(Number(req.body.compareAtPriceCents))
              : null
            : current.compareAtPriceCents,
        flashSalePriceCents:
          req.body?.flashSalePriceCents !== undefined
            ? req.body.flashSalePriceCents
              ? Math.round(Number(req.body.flashSalePriceCents))
              : null
            : current.flashSalePriceCents,
        stock: nextStock,
        moq: req.body?.moq !== undefined ? Math.max(1, Math.floor(Number(req.body.moq))) : current.moq,
        images: Array.isArray(req.body?.images) ? req.body.images : current.images,
        videoUrl: typeof req.body?.videoUrl === 'string' ? req.body.videoUrl.trim() : current.videoUrl,
        variants: Array.isArray(req.body?.variants) ? req.body.variants : current.variants,
        specs: Array.isArray(req.body?.specs) ? req.body.specs : current.specs,
        isFeatured: req.body?.isFeatured !== undefined ? Boolean(req.body.isFeatured) : current.isFeatured,
        isNewArrival:
          req.body?.isNewArrival !== undefined ? Boolean(req.body.isNewArrival) : current.isNewArrival,
        isBestSeller:
          req.body?.isBestSeller !== undefined ? Boolean(req.body.isBestSeller) : current.isBestSeller,
        isTrending: req.body?.isTrending !== undefined ? Boolean(req.body.isTrending) : current.isTrending,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (nextStock !== current.stock) {
      await db.insert(stockMovements).values({
        productId: id,
        delta: nextStock - current.stock,
        reason: 'Admin Manual Adjustment',
        actorEmail: req.profile?.email ?? 'admin',
      });
    }

    res.json({ product: updated[0] });
  } catch (error) {
    console.error('Failed to update product:', error);
    res.status(500).json({ error: 'Unable to update product.' });
  }
});

adminRouter.post('/products/bulk', async (req: AuthRequest, res) => {
  try {
    const ids: number[] = Array.isArray(req.body?.ids)
      ? req.body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one product.' });
      return;
    }

    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    if (action === 'publish' || action === 'draft' || action === 'archive') {
      const nextStatus = action === 'publish' ? 'published' : action === 'draft' ? 'draft' : 'archived';
      await db
        .update(products)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(inArray(products.id, ids));
    } else if (action === 'restock_10') {
      await db
        .update(products)
        .set({ stock: sql`${products.stock} + 10`, updatedAt: new Date() })
        .where(inArray(products.id, ids));
    }

    await logAudit({
      actorEmail: req.profile?.email,
      actorRole: 'admin',
      action: 'PRODUCT_BULK_UPDATE',
      entityType: 'product',
      entityId: ids.join(','),
      details: { action },
    });

    res.json({ updatedCount: ids.length });
  } catch (error) {
    console.error('Bulk product update failed:', error);
    res.status(500).json({ error: 'Unable to apply bulk product update.' });
  }
});

adminRouter.post('/products/import', async (req: AuthRequest, res) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) {
      res.status(400).json({ error: 'No CSV rows supplied for import.' });
      return;
    }

    let imported = 0;
    for (const row of rows.slice(0, 100)) {
      const name = typeof row?.name === 'string' ? row.name.trim() : '';
      const sku = typeof row?.sku === 'string' ? row.sku.trim().toUpperCase() : '';
      const priceCents = Math.round(Number(row?.priceDollars ?? row?.price ?? 0) * 100);
      const stock = Math.max(0, Math.floor(Number(row?.stock ?? 10)));
      const shortDescription =
        typeof row?.shortDescription === 'string' && row.shortDescription.trim()
          ? row.shortDescription.trim()
          : name;
      if (!name || !sku || Number.isNaN(priceCents) || priceCents <= 0) continue;

      const slug = `${slugify(name)}-${crypto.randomInt(100, 999)}`;
      await db
        .insert(products)
        .values({
          name,
          slug,
          sku,
          shortDescription,
          description: shortDescription,
          priceCents,
          stock,
          status: 'published',
          images: ['/src/assets/images/hero_infinity_flagship_1797563183607.jpg'],
        })
        .onConflictDoNothing();
      imported += 1;
    }

    res.status(201).json({ imported });
  } catch (error) {
    console.error('CSV import failed:', error);
    res.status(500).json({ error: 'Unable to import products.' });
  }
});

adminRouter.delete('/products/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    await db.delete(products).where(eq(products.id, id));
    await logAudit({
      actorEmail: req.profile?.email,
      actorRole: 'admin',
      action: 'PRODUCT_DELETED',
      entityType: 'product',
      entityId: id,
    });
    res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete product:', error);
    res.status(500).json({ error: 'Unable to delete product.' });
  }
});

// Categories & Brands
adminRouter.get('/categories', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: categories.id,
        parentId: categories.parentId,
        name: categories.name,
        slug: categories.slug,
        description: categories.description,
        imageUrl: categories.imageUrl,
        seoTitle: categories.seoTitle,
        seoDescription: categories.seoDescription,
        productCount: sql<number>`cast(count(${products.id}) as int)`,
      })
      .from(categories)
      .leftJoin(products, eq(categories.id, products.categoryId))
      .groupBy(categories.id)
      .orderBy(categories.name);
    res.json({ categories: rows });
  } catch (error) {
    console.error('Failed to load admin categories:', error);
    res.status(500).json({ error: 'Unable to load categories.' });
  }
});

adminRouter.post('/categories', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    const parentId = req.body?.parentId ? Number(req.body.parentId) : null;
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = slugify(typeof req.body?.slug === 'string' && req.body.slug ? req.body.slug : name);
    const created = await db
      .insert(categories)
      .values({ name, slug, description, imageUrl, parentId })
      .returning();
    res.status(201).json({ category: created[0] });
  } catch (error) {
    console.error('Failed to create category:', error);
    res.status(500).json({ error: 'Unable to create category. Ensure slug is unique.' });
  }
});

adminRouter.delete('/categories/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }
    await db.delete(categories).where(eq(categories.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete category:', error);
    res.status(500).json({ error: 'Unable to delete category.' });
  }
});

adminRouter.get('/brands', async (_req, res) => {
  try {
    const rows = await db.select().from(brands).orderBy(brands.name);
    res.json({ brands: rows });
  } catch (error) {
    console.error('Brands fetch failed:', error);
    res.status(500).json({ error: 'Unable to load brands.' });
  }
});

adminRouter.post('/brands', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const country = typeof req.body?.country === 'string' ? req.body.country.trim() : 'Global';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const logoUrl = typeof req.body?.logoUrl === 'string' ? req.body.logoUrl.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'Brand name is required.' });
      return;
    }
    const slug = slugify(typeof req.body?.slug === 'string' && req.body.slug ? req.body.slug : name);
    const created = await db
      .insert(brands)
      .values({ name, slug, country, description, logoUrl, isFeatured: Boolean(req.body?.isFeatured) })
      .returning();
    res.status(201).json({ brand: created[0] });
  } catch (error) {
    console.error('Brand create failed:', error);
    res.status(500).json({ error: 'Unable to create brand. Ensure slug is unique.' });
  }
});

adminRouter.delete('/brands/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid brand ID.' });
      return;
    }
    await db.delete(brands).where(eq(brands.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Brand delete failed:', error);
    res.status(500).json({ error: 'Unable to delete brand.' });
  }
});

// Orders + Bulk + Courier + Events + Payments + Refunds
adminRouter.get('/orders', async (_req, res) => {
  try {
    const rows = await db.select().from(orders).orderBy(desc(orders.createdAt));
    const enriched = await Promise.all(
      rows.map(async (order) => {
        const [items, events] = await Promise.all([
          db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
          db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(desc(orderEvents.createdAt)),
        ]);
        return { ...order, items, events };
      }),
    );
    res.json({ orders: enriched });
  } catch (error) {
    console.error('Failed to load admin orders:', error);
    res.status(500).json({ error: 'Unable to load orders.' });
  }
});

adminRouter.patch('/orders/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }
    const allowedStatuses = new Set(['pending', 'placed', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']);
    const allowedPaymentStatuses = new Set([
      'pending_cod',
      'pending_verification',
      'awaiting_gateway',
      'demo_authorized',
      'paid',
      'failed',
      'refunded',
    ]);

    const existing = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const nextStatus =
      typeof req.body?.status === 'string' && allowedStatuses.has(req.body.status)
        ? req.body.status
        : existing[0].status;
    const nextPaymentStatus =
      typeof req.body?.paymentStatus === 'string' && allowedPaymentStatuses.has(req.body.paymentStatus)
        ? req.body.paymentStatus
        : existing[0].paymentStatus;

    if (existing[0].paymentMethod === 'online_demo' && nextPaymentStatus === 'paid') {
      res.status(400).json({ error: 'Demo-mode test orders cannot be marked as real paid transactions.' });
      return;
    }
    if (existing[0].status === 'cancelled' && nextStatus !== 'cancelled') {
      res.status(400).json({ error: 'Cancelled orders cannot be reopened after inventory has been restored.' });
      return;
    }

    const nextTrackingNote =
      typeof req.body?.trackingNote === 'string' ? req.body.trackingNote.trim() : existing[0].trackingNote;
    const courierName =
      typeof req.body?.courierName === 'string' ? req.body.courierName.trim() : existing[0].courierName;
    const courierTrackingCode =
      typeof req.body?.courierTrackingCode === 'string'
        ? req.body.courierTrackingCode.trim()
        : existing[0].courierTrackingCode;

    const updatedOrder = await db.transaction(async (tx) => {
      const updated = await tx
        .update(orders)
        .set({
          status: nextStatus,
          paymentStatus: nextPaymentStatus,
          trackingNote: nextTrackingNote,
          courierName,
          courierTrackingCode,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();

      if (existing[0].status !== 'cancelled' && nextStatus === 'cancelled') {
        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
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
              reason: `Admin Cancelled (${existing[0].orderNumber})`,
              actorEmail: req.profile?.email ?? 'admin',
            });
          }
        }
      }

      await tx.insert(orderEvents).values({
        orderId: id,
        actorRole: 'admin',
        status: nextStatus,
        note: nextTrackingNote,
      });

      return updated[0];
    });

    await logAudit({
      actorEmail: req.profile?.email,
      actorRole: 'admin',
      action: 'ORDER_UPDATED',
      entityType: 'order',
      entityId: updatedOrder.orderNumber,
      details: { status: nextStatus, paymentStatus: nextPaymentStatus },
    });

    res.json({ order: updatedOrder });
  } catch (error) {
    console.error('Failed to update order:', error);
    res.status(500).json({ error: 'Unable to update order status.' });
  }
});

adminRouter.post('/orders/bulk', async (req: AuthRequest, res) => {
  try {
    const ids: number[] = Array.isArray(req.body?.ids)
      ? req.body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    const allowed = new Set(['confirmed', 'processing', 'shipped', 'delivered']);
    if (ids.length === 0 || !allowed.has(status)) {
      res.status(400).json({ error: 'Select orders and a valid bulk status.' });
      return;
    }

    await db
      .update(orders)
      .set({ status, updatedAt: new Date() })
      .where(inArray(orders.id, ids));

    res.json({ updatedCount: ids.length });
  } catch (error) {
    console.error('Bulk order update error:', error);
    res.status(500).json({ error: 'Unable to bulk update orders.' });
  }
});

adminRouter.get('/payments', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(paymentTransactions)
      .orderBy(desc(paymentTransactions.createdAt))
      .limit(100);
    res.json({ transactions: rows });
  } catch (error) {
    console.error('Payment ledger error:', error);
    res.status(500).json({ error: 'Unable to load payment transactions.' });
  }
});

adminRouter.get('/refunds', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: refunds.id,
        orderId: refunds.orderId,
        orderNumber: orders.orderNumber,
        customerEmail: orders.customerEmail,
        profileId: refunds.profileId,
        type: refunds.type,
        reason: refunds.reason,
        amountCents: refunds.amountCents,
        refundTo: refunds.refundTo,
        status: refunds.status,
        adminNote: refunds.adminNote,
        createdAt: refunds.createdAt,
      })
      .from(refunds)
      .innerJoin(orders, eq(refunds.orderId, orders.id))
      .orderBy(desc(refunds.createdAt));

    res.json({ refunds: rows });
  } catch (error) {
    console.error('Refunds list error:', error);
    res.status(500).json({ error: 'Unable to load refunds queue.' });
  }
});

adminRouter.patch('/refunds/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid refund ID.' });
      return;
    }
    const nextStatus =
      typeof req.body?.status === 'string' && ['requested', 'approved', 'processed', 'rejected'].includes(req.body.status)
        ? req.body.status
        : '';
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';

    if (!nextStatus) {
      res.status(400).json({ error: 'Invalid refund status.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const existing = await tx.select().from(refunds).where(eq(refunds.id, id)).limit(1);
      if (existing.length === 0) return { status: 'not_found' as const };
      const current = existing[0];

      const parentOrders = await tx.select().from(orders).where(eq(orders.id, current.orderId)).limit(1);
      const parentOrder = parentOrders[0];
      if (
        parentOrder &&
        (parentOrder.paymentStatus === 'demo_authorized' || parentOrder.paymentMethod === 'online_demo') &&
        (nextStatus === 'approved' || nextStatus === 'processed')
      ) {
        return { status: 'demo_blocked' as const };
      }

      const updated = await tx
        .update(refunds)
        .set({
          status: nextStatus,
          adminNote: adminNote || current.adminNote,
          updatedAt: new Date(),
        })
        .where(eq(refunds.id, id))
        .returning();

      // Credit Store Credit when transitioning to processed for the first time
      if (
        nextStatus === 'processed' &&
        current.status !== 'processed' &&
        current.refundTo === 'store_credit' &&
        current.profileId
      ) {
        await tx
          .update(profiles)
          .set({
            storeCreditCents: sql`${profiles.storeCreditCents} + ${current.amountCents}`,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, current.profileId));

        await tx.insert(loyaltyTransactions).values({
          profileId: current.profileId,
          pointsDelta: 0,
          storeCreditDeltaCents: current.amountCents,
          reason: `Refund RMA #${current.id} credited to Store Credit`,
        });
      }

      if (nextStatus === 'processed') {
        await tx
          .update(orders)
          .set({ paymentStatus: 'refunded', updatedAt: new Date() })
          .where(eq(orders.id, current.orderId));
      }

      return { status: 'ok' as const, refund: updated[0] };
    });

    if (result.status === 'not_found') {
      res.status(404).json({ error: 'Refund record not found.' });
      return;
    }
    if (result.status === 'demo_blocked') {
      res.status(400).json({ error: 'Demo-mode test orders cannot be approved or processed for monetary refunds.' });
      return;
    }

    await logAudit({
      actorEmail: req.profile?.email,
      actorRole: 'admin',
      action: 'REFUND_UPDATED',
      entityType: 'refund',
      entityId: id,
      details: { status: nextStatus },
    });

    res.json({ refund: result.refund });
  } catch (error) {
    console.error('Refund update failed:', error);
    res.status(500).json({ error: 'Unable to update refund.' });
  }
});

// Customers & RBAC
adminRouter.get('/customers', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        fullName: profiles.fullName,
        phone: profiles.phone,
        city: profiles.city,
        country: profiles.country,
        role: profiles.role,
        customerGroup: profiles.customerGroup,
        loyaltyPoints: profiles.loyaltyPoints,
        storeCreditCents: profiles.storeCreditCents,
        deletionRequestedAt: profiles.deletionRequestedAt,
        createdAt: profiles.createdAt,
        orderCount: sql<number>`cast(count(${orders.id}) as int)`,
        totalSpentCents: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
      })
      .from(profiles)
      .leftJoin(orders, eq(profiles.id, orders.profileId))
      .groupBy(profiles.id)
      .orderBy(desc(profiles.createdAt));

    res.json({ customers: rows });
  } catch (error) {
    console.error('Failed to load customers:', error);
    res.status(500).json({ error: 'Unable to load customers.' });
  }
});

adminRouter.patch('/customers/:id/role', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const role = req.body?.role === 'admin' ? 'admin' : 'customer';
    const customerGroup =
      typeof req.body?.customerGroup === 'string' && ['retail', 'b2b', 'vip'].includes(req.body.customerGroup)
        ? req.body.customerGroup
        : undefined;

    if (role === 'customer' && req.body?.role !== undefined) {
      const otherAdmins = await db
        .select({ value: count() })
        .from(profiles)
        .where(and(eq(profiles.role, 'admin'), ne(profiles.id, id)));
      if (Number(otherAdmins[0]?.value ?? 0) === 0) {
        res.status(400).json({ error: 'Cannot remove the last remaining administrator.' });
        return;
      }
    }

    const updated = await db
      .update(profiles)
      .set({
        ...(req.body?.role !== undefined ? { role } : {}),
        ...(customerGroup ? { customerGroup } : {}),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, id))
      .returning();

    if (updated.length === 0) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    await logAudit({
      actorEmail: req.profile?.email,
      actorRole: 'admin',
      action: 'CUSTOMER_ROLE_UPDATED',
      entityType: 'profile',
      entityId: id,
      details: { role: updated[0].role, customerGroup: updated[0].customerGroup },
    });

    res.json({ customer: updated[0] });
  } catch (error) {
    console.error('Failed to update customer role:', error);
    res.status(500).json({ error: 'Unable to update role.' });
  }
});

// Vendors & Payouts
adminRouter.get('/vendors', async (_req, res) => {
  try {
    const rows = await db.select().from(vendors).orderBy(desc(vendors.createdAt));
    res.json({ vendors: rows });
  } catch (error) {
    console.error('Admin vendors error:', error);
    res.status(500).json({ error: 'Unable to load marketplace vendors.' });
  }
});

adminRouter.patch('/vendors/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid vendor ID.' });
      return;
    }
    const existing = await db.select().from(vendors).where(eq(vendors.id, id)).limit(1);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    const current = existing[0];
    const status =
      typeof req.body?.status === 'string' && ['pending', 'approved', 'suspended'].includes(req.body.status)
        ? req.body.status
        : current.status;
    const commissionRatePct =
      req.body?.commissionRatePct !== undefined
        ? Math.max(0, Math.min(50, Math.round(Number(req.body.commissionRatePct))))
        : current.commissionRatePct;
    const isVerified =
      req.body?.isVerified !== undefined ? Boolean(req.body.isVerified) : status === 'approved' ? true : current.isVerified;

    const updated = await db
      .update(vendors)
      .set({ status, commissionRatePct, isVerified, updatedAt: new Date() })
      .where(eq(vendors.id, id))
      .returning();

    await logAudit({
      actorEmail: req.profile?.email,
      actorRole: 'admin',
      action: 'VENDOR_STATUS_UPDATED',
      entityType: 'vendor',
      entityId: id,
      details: { status, commissionRatePct },
    });

    res.json({ vendor: updated[0] });
  } catch (error) {
    console.error('Vendor update failed:', error);
    res.status(500).json({ error: 'Unable to update vendor.' });
  }
});

adminRouter.post('/vendors/:id/payout', async (req: AuthRequest, res) => {
  try {
    const vendorId = parsePositiveInt(req.params['id']);
    if (!vendorId) {
      res.status(400).json({ error: 'Invalid vendor ID.' });
      return;
    }
    const vRows = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    if (vRows.length === 0) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    const vendor = vRows[0];
    const amountCents =
      req.body?.amountCents !== undefined
        ? Math.min(vendor.pendingPayoutCents, Math.max(0, Math.round(Number(req.body.amountCents))))
        : vendor.pendingPayoutCents;

    if (amountCents <= 0) {
      res.status(400).json({ error: 'Vendor has zero pending payout balance.' });
      return;
    }

    const payout = await db.transaction(async (tx) => {
      await tx
        .update(vendors)
        .set({
          pendingPayoutCents: sql`${vendors.pendingPayoutCents} - ${amountCents}`,
          updatedAt: new Date(),
        })
        .where(eq(vendors.id, vendorId));

      const inserted = await tx
        .insert(vendorPayouts)
        .values({
          vendorId,
          amountCents,
          method: typeof req.body?.method === 'string' ? req.body.method : 'Bank Transfer',
          referenceNote: typeof req.body?.referenceNote === 'string' ? req.body.referenceNote : 'Manual Settlement',
          status: 'completed',
        })
        .returning();
      return inserted[0];
    });

    res.status(201).json({ payout });
  } catch (error) {
    console.error('Vendor payout error:', error);
    res.status(500).json({ error: 'Unable to record vendor payout.' });
  }
});

// Reviews, Q&A, Support Tickets, B2B Quotes Moderation
adminRouter.get('/reviews', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: reviews.id,
        productId: reviews.productId,
        productName: products.name,
        authorName: reviews.authorName,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        isPublished: reviews.isPublished,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .leftJoin(products, eq(reviews.productId, products.id))
      .orderBy(desc(reviews.createdAt));
    res.json({ reviews: rows });
  } catch (error) {
    console.error('Admin reviews fetch failed:', error);
    res.status(500).json({ error: 'Unable to load reviews.' });
  }
});

adminRouter.patch('/reviews/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid review ID.' });
      return;
    }
    const isPublished = Boolean(req.body?.isPublished);
    const updated = await db
      .update(reviews)
      .set({ isPublished })
      .where(eq(reviews.id, id))
      .returning();
    res.json({ review: updated[0] });
  } catch (error) {
    console.error('Review moderation error:', error);
    res.status(500).json({ error: 'Unable to update review visibility.' });
  }
});

adminRouter.get('/questions', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: productQuestions.id,
        productId: productQuestions.productId,
        productName: products.name,
        authorName: productQuestions.authorName,
        question: productQuestions.question,
        answer: productQuestions.answer,
        answeredBy: productQuestions.answeredBy,
        isPublished: productQuestions.isPublished,
        createdAt: productQuestions.createdAt,
      })
      .from(productQuestions)
      .leftJoin(products, eq(productQuestions.productId, products.id))
      .orderBy(desc(productQuestions.createdAt));
    res.json({ questions: rows });
  } catch (error) {
    console.error('Admin questions error:', error);
    res.status(500).json({ error: 'Unable to load Q&A entries.' });
  }
});

adminRouter.patch('/questions/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid question ID.' });
      return;
    }
    const answer = typeof req.body?.answer === 'string' ? req.body.answer.trim() : '';
    const isPublished = req.body?.isPublished !== undefined ? Boolean(req.body.isPublished) : true;
    const updated = await db
      .update(productQuestions)
      .set({
        answer,
        answeredBy: req.profile?.fullName || 'INFINITY Concierge',
        isPublished,
      })
      .where(eq(productQuestions.id, id))
      .returning();
    res.json({ question: updated[0] });
  } catch (error) {
    console.error('Question answer error:', error);
    res.status(500).json({ error: 'Unable to answer question.' });
  }
});

adminRouter.get('/tickets', async (_req, res) => {
  try {
    const rows = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  } catch (error) {
    console.error('Tickets fetch failed:', error);
    res.status(500).json({ error: 'Unable to load support tickets.' });
  }
});

adminRouter.patch('/tickets/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid ticket ID.' });
      return;
    }
    const status =
      typeof req.body?.status === 'string' && ['open', 'in_progress', 'resolved'].includes(req.body.status)
        ? req.body.status
        : 'in_progress';
    const adminReply = typeof req.body?.adminReply === 'string' ? req.body.adminReply.trim() : '';

    const updated = await db
      .update(supportTickets)
      .set({ status, adminReply, updatedAt: new Date() })
      .where(eq(supportTickets.id, id))
      .returning();
    res.json({ ticket: updated[0] });
  } catch (error) {
    console.error('Ticket update failed:', error);
    res.status(500).json({ error: 'Unable to update support ticket.' });
  }
});

adminRouter.get('/quotes', async (_req, res) => {
  try {
    const rows = await db.select().from(quoteRequests).orderBy(desc(quoteRequests.createdAt));
    res.json({ quotes: rows });
  } catch (error) {
    console.error('Quotes fetch failed:', error);
    res.status(500).json({ error: 'Unable to load B2B quote requests.' });
  }
});

adminRouter.patch('/quotes/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid quote ID.' });
      return;
    }
    const status =
      typeof req.body?.status === 'string' && ['pending', 'quoted', 'accepted', 'closed'].includes(req.body.status)
        ? req.body.status
        : 'quoted';
    const quotedPriceCents = req.body?.quotedPriceCents ? Math.round(Number(req.body.quotedPriceCents)) : null;

    const updated = await db
      .update(quoteRequests)
      .set({ status, quotedPriceCents })
      .where(eq(quoteRequests.id, id))
      .returning();
    res.json({ quote: updated[0] });
  } catch (error) {
    console.error('Quote update failed:', error);
    res.status(500).json({ error: 'Unable to update quote.' });
  }
});

// Coupons CRUD
adminRouter.get('/coupons', async (_req, res) => {
  try {
    const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
    res.json({ coupons: rows });
  } catch (error) {
    console.error('Failed to fetch coupons:', error);
    res.status(500).json({ error: 'Unable to load coupons.' });
  }
});

adminRouter.post('/coupons', async (req, res) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const discountType = req.body?.discountType === 'fixed' ? 'fixed' : 'percentage';
    const discountValue = Math.max(1, Math.round(Number(req.body?.discountValue)));
    const minOrderCents = Math.max(0, Math.round(Number(req.body?.minOrderCents ?? 0)));
    const maxUses = req.body?.maxUses ? Math.max(1, Math.floor(Number(req.body.maxUses))) : null;
    const rawExpires = typeof req.body?.expiresAt === 'string' && req.body.expiresAt.trim() ? new Date(req.body.expiresAt) : null;
    const expiresAt = rawExpires && !Number.isNaN(rawExpires.getTime()) ? rawExpires : null;

    if (!code || Number.isNaN(discountValue)) {
      res.status(400).json({ error: 'Valid coupon code and discount value are required.' });
      return;
    }
    if (discountType === 'percentage' && discountValue > 90) {
      res.status(400).json({ error: 'Percentage discount cannot exceed 90%.' });
      return;
    }

    const created = await db
      .insert(coupons)
      .values({
        code,
        discountType,
        discountValue,
        minOrderCents,
        maxUses,
        expiresAt,
        isActive: true,
      })
      .returning();

    res.status(201).json({ coupon: created[0] });
  } catch (error) {
    console.error('Failed to create coupon:', error);
    res.status(500).json({ error: 'Unable to create coupon. Ensure code is unique.' });
  }
});

adminRouter.patch('/coupons/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid coupon ID.' });
      return;
    }
    const existing = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    const current = existing[0];

    const isActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : current.isActive;
    const discountType =
      req.body?.discountType === 'fixed' || req.body?.discountType === 'percentage'
        ? req.body.discountType
        : current.discountType;
    const discountValue =
      req.body?.discountValue !== undefined
        ? Math.max(1, Math.round(Number(req.body.discountValue)))
        : current.discountValue;
    if (discountType === 'percentage' && discountValue > 90) {
      res.status(400).json({ error: 'Percentage discount cannot exceed 90%.' });
      return;
    }
    const minOrderCents =
      req.body?.minOrderCents !== undefined
        ? Math.max(0, Math.round(Number(req.body.minOrderCents)))
        : current.minOrderCents;
    const maxUses =
      req.body?.maxUses !== undefined
        ? req.body.maxUses
          ? Math.max(1, Math.floor(Number(req.body.maxUses)))
          : null
        : current.maxUses;
    let expiresAt = current.expiresAt;
    if (req.body?.expiresAt !== undefined) {
      if (!req.body.expiresAt) {
        expiresAt = null;
      } else {
        const parsed = new Date(req.body.expiresAt);
        if (!Number.isNaN(parsed.getTime())) expiresAt = parsed;
      }
    }

    const updated = await db
      .update(coupons)
      .set({ isActive, discountType, discountValue, minOrderCents, maxUses, expiresAt })
      .where(eq(coupons.id, id))
      .returning();
    res.json({ coupon: updated[0] });
  } catch (error) {
    console.error('Failed to update coupon:', error);
    res.status(500).json({ error: 'Unable to update coupon.' });
  }
});

adminRouter.delete('/coupons/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid coupon ID.' });
      return;
    }
    await db.delete(coupons).where(eq(coupons.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete coupon:', error);
    res.status(500).json({ error: 'Unable to delete coupon.' });
  }
});

// Gift Cards, Promotional Banners, Shipping Zones, Warehouses, Blog & Audit Logs
adminRouter.get('/gift-cards', async (_req, res) => {
  const rows = await db.select().from(giftCards).orderBy(desc(giftCards.createdAt));
  res.json({ giftCards: rows });
});

adminRouter.post('/gift-cards', async (req, res) => {
  try {
    const code =
      typeof req.body?.code === 'string' && req.body.code.trim()
        ? req.body.code.trim().toUpperCase()
        : `INF-GIFT-${crypto.randomInt(1000, 9999)}`;
    const amountCents = Math.max(500, Math.round(Number(req.body?.amountCents ?? 5000)));
    const created = await db
      .insert(giftCards)
      .values({
        code,
        initialAmountCents: amountCents,
        balanceCents: amountCents,
        recipientEmail: typeof req.body?.recipientEmail === 'string' ? req.body.recipientEmail.trim() : '',
        isActive: true,
      })
      .returning();
    res.status(201).json({ giftCard: created[0] });
  } catch (error) {
    console.error('Gift card create failed:', error);
    res.status(500).json({ error: 'Unable to issue gift card. Ensure code is unique.' });
  }
});

adminRouter.get('/banners', async (_req, res) => {
  const rows = await db.select().from(promotionalBanners).orderBy(desc(promotionalBanners.id));
  res.json({ banners: rows });
});

adminRouter.post('/banners', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Banner title is required.' });
      return;
    }
    const created = await db
      .insert(promotionalBanners)
      .values({
        title,
        subtitle: typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : '',
        ctaLabel: typeof req.body?.ctaLabel === 'string' && req.body.ctaLabel.trim() ? req.body.ctaLabel.trim() : 'Explore',
        ctaPath: typeof req.body?.ctaPath === 'string' && req.body.ctaPath.trim() ? req.body.ctaPath.trim() : '/shop',
        imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '',
        placement: typeof req.body?.placement === 'string' ? req.body.placement : 'deal',
        isActive: true,
      })
      .returning();
    res.status(201).json({ banner: created[0] });
  } catch (error) {
    console.error('Banner create failed:', error);
    res.status(500).json({ error: 'Unable to create banner.' });
  }
});

adminRouter.delete('/banners/:id', async (req, res) => {
  const id = parsePositiveInt(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid banner ID.' });
    return;
  }
  await db.delete(promotionalBanners).where(eq(promotionalBanners.id, id));
  res.json({ deleted: true });
});

adminRouter.get('/shipping-zones', async (_req, res) => {
  const rows = await db.select().from(shippingZones).orderBy(shippingZones.id);
  res.json({ zones: rows });
});

adminRouter.post('/shipping-zones', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const countries = Array.isArray(req.body?.countries) ? req.body.countries : [];
    const flatRateCents = Math.max(0, Math.round(Number(req.body?.flatRateCents ?? 1500)));
    const freeThresholdCents = Math.max(0, Math.round(Number(req.body?.freeThresholdCents ?? 25000)));
    const taxRateBps = Math.max(0, Math.min(3500, Math.round(Number(req.body?.taxRateBps ?? 0))));
    const estimatedDays = typeof req.body?.estimatedDays === 'string' ? req.body.estimatedDays.trim() : '3–5 Days';
    if (!name) {
      res.status(400).json({ error: 'Zone name is required.' });
      return;
    }
    const created = await db
      .insert(shippingZones)
      .values({ name, countries, flatRateCents, freeThresholdCents, taxRateBps, estimatedDays, isActive: true })
      .returning();
    res.status(201).json({ zone: created[0] });
  } catch (error) {
    console.error('Shipping zone error:', error);
    res.status(500).json({ error: 'Unable to create shipping zone.' });
  }
});

adminRouter.delete('/shipping-zones/:id', async (req, res) => {
  const id = parsePositiveInt(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid shipping zone ID.' });
    return;
  }
  await db.delete(shippingZones).where(eq(shippingZones.id, id));
  res.json({ deleted: true });
});

adminRouter.get('/warehouses', async (_req, res) => {
  const [whRows, movements] = await Promise.all([
    db.select().from(warehouses).orderBy(warehouses.id),
    db
      .select({
        id: stockMovements.id,
        productId: stockMovements.productId,
        productName: products.name,
        delta: stockMovements.delta,
        reason: stockMovements.reason,
        actorEmail: stockMovements.actorEmail,
        createdAt: stockMovements.createdAt,
      })
      .from(stockMovements)
      .leftJoin(products, eq(stockMovements.productId, products.id))
      .orderBy(desc(stockMovements.createdAt))
      .limit(50),
  ]);
  res.json({ warehouses: whRows, stockMovements: movements });
});

adminRouter.post('/warehouses', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
    const country = typeof req.body?.country === 'string' ? req.body.country.trim() : '';
    if (!name || !code || !city || !country) {
      res.status(400).json({ error: 'Name, code, city, and country are required.' });
      return;
    }
    const created = await db.insert(warehouses).values({ name, code, city, country }).returning();
    res.status(201).json({ warehouse: created[0] });
  } catch (error) {
    console.error('Warehouse error:', error);
    res.status(500).json({ error: 'Unable to create warehouse.' });
  }
});

adminRouter.get('/blog', async (_req, res) => {
  const rows = await db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt));
  res.json({ posts: rows });
});

adminRouter.post('/blog', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Design Journal';
    const excerpt = typeof req.body?.excerpt === 'string' ? req.body.excerpt.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const coverImage = typeof req.body?.coverImage === 'string' ? req.body.coverImage.trim() : '';
    if (!title || !excerpt || !content) {
      res.status(400).json({ error: 'Title, excerpt, and article body are required.' });
      return;
    }
    const slug = `${slugify(title)}-${crypto.randomInt(100, 999)}`;
    const created = await db
      .insert(blogPosts)
      .values({ title, slug, category, excerpt, content, coverImage, isPublished: true })
      .returning();
    res.status(201).json({ post: created[0] });
  } catch (error) {
    console.error('Blog create error:', error);
    res.status(500).json({ error: 'Unable to publish journal article.' });
  }
});

adminRouter.get('/audit-logs', async (_req, res) => {
  try {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(80);
    res.json({ logs: rows });
  } catch (error) {
    console.error('Audit logs error:', error);
    res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

adminRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const nextValue = {
      ...DEFAULT_STORE_SETTINGS,
      ...(typeof req.body?.settings === 'object' && req.body.settings !== null ? req.body.settings : {}),
    };

    const updated = await db
      .insert(storeSettings)
      .values({ key: 'general', value: nextValue, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: storeSettings.key,
        set: { value: nextValue, updatedAt: new Date() },
      })
      .returning();

    await logAudit({
      actorEmail: req.profile?.email,
      actorRole: 'admin',
      action: 'SETTINGS_UPDATED',
      entityType: 'store_settings',
      entityId: 'general',
    });

    res.json({ settings: updated[0].value });
  } catch (error) {
    console.error('Failed to save settings:', error);
    res.status(500).json({ error: 'Unable to save website settings.' });
  }
});
