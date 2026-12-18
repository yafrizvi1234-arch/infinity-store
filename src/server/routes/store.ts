import { Router } from 'express';
import { and, asc, desc, eq, gt, gte, ilike, inArray, isNotNull, lte, ne, or, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../db/index.ts';
import {
  blogPosts,
  brands,
  categories,
  coupons,
  giftCards,
  orderEvents,
  orderItems,
  orders,
  productQuestions,
  products,
  promotionalBanners,
  quoteRequests,
  reviews,
  shippingZones,
  stockAlerts,
  storeSettings,
  supportTickets,
  vendors,
} from '../../db/schema.ts';
import { DEFAULT_STORE_SETTINGS, ensureSeeded } from '../../db/seed.ts';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.ts';
import { createRateLimiter, logAudit } from '../../middleware/rateLimit.ts';
import { hasLiveCardGatewayConfigured } from '../payments/adapters.ts';
import { executeAtomicOrder } from '../services/checkoutService.ts';

export const storeRouter = Router();

const publicFormLimit = createRateLimiter({ windowMs: 60_000, max: 20, keyPrefix: 'public_form' });
const guestCheckoutLimit = createRateLimiter({ windowMs: 60_000, max: 10, keyPrefix: 'guest_checkout' });

const productSelectFields = {
  id: products.id,
  categoryId: products.categoryId,
  categoryName: categories.name,
  categorySlug: categories.slug,
  brandId: products.brandId,
  brandName: brands.name,
  brandSlug: brands.slug,
  vendorId: products.vendorId,
  vendorName: vendors.storeName,
  vendorSlug: vendors.slug,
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
  attributes: products.attributes,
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
  viewCount: products.viewCount,
  soldCount: products.soldCount,
  isDemo: products.isDemo,
  createdAt: products.createdAt,
};

storeRouter.get('/settings', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(storeSettings).where(eq(storeSettings.key, 'general')).limit(1);
    const settings = { ...DEFAULT_STORE_SETTINGS, ...(rows[0]?.value ?? {}) };
    const hasLiveGateway = hasLiveCardGatewayConfigured();
    res.json({
      settings,
      paymentGatewayMode: hasLiveGateway ? 'live' : 'demo',
    });
  } catch (error) {
    console.error('Failed to load settings:', error);
    res.status(500).json({ error: 'Unable to load store configuration.' });
  }
});

storeRouter.get('/categories', async (_req, res) => {
  try {
    await ensureSeeded();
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
      .leftJoin(products, and(eq(categories.id, products.categoryId), eq(products.status, 'published')))
      .groupBy(categories.id)
      .orderBy(asc(categories.name));

    res.json({ categories: rows });
  } catch (error) {
    console.error('Failed to fetch categories:', error);
    res.status(500).json({ error: 'Unable to load categories.' });
  }
});

storeRouter.get('/brands', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        id: brands.id,
        name: brands.name,
        slug: brands.slug,
        logoUrl: brands.logoUrl,
        description: brands.description,
        country: brands.country,
        isFeatured: brands.isFeatured,
        productCount: sql<number>`cast(count(${products.id}) as int)`,
      })
      .from(brands)
      .leftJoin(products, and(eq(brands.id, products.brandId), eq(products.status, 'published')))
      .groupBy(brands.id)
      .orderBy(desc(brands.isFeatured), asc(brands.name));
    res.json({ brands: rows });
  } catch (error) {
    console.error('Failed to load brands:', error);
    res.status(500).json({ error: 'Unable to load brands.' });
  }
});

storeRouter.get('/brands/:slug', async (req, res) => {
  try {
    await ensureSeeded();
    const slug = req.params['slug'];
    const brandRows = await db.select().from(brands).where(eq(brands.slug, slug)).limit(1);
    if (brandRows.length === 0) {
      res.status(404).json({ error: 'Brand not found.' });
      return;
    }
    const brand = brandRows[0];
    const brandProducts = await db
      .select(productSelectFields)
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .leftJoin(vendors, eq(products.vendorId, vendors.id))
      .where(and(eq(products.brandId, brand.id), eq(products.status, 'published')))
      .orderBy(desc(products.isFeatured), desc(products.createdAt));
    res.json({ brand, products: brandProducts });
  } catch (error) {
    console.error('Failed to load brand store:', error);
    res.status(500).json({ error: 'Unable to load brand store.' });
  }
});

storeRouter.get('/stores/:slug', async (req, res) => {
  try {
    await ensureSeeded();
    const slug = req.params['slug'];
    const vRows = await db
      .select({
        id: vendors.id,
        storeName: vendors.storeName,
        slug: vendors.slug,
        description: vendors.description,
        logoUrl: vendors.logoUrl,
        isVerified: vendors.isVerified,
        status: vendors.status,
        createdAt: vendors.createdAt,
      })
      .from(vendors)
      .where(and(eq(vendors.slug, slug), eq(vendors.status, 'approved')))
      .limit(1);

    if (vRows.length === 0) {
      res.status(404).json({ error: 'Vendor store not found.' });
      return;
    }

    const storeProducts = await db
      .select(productSelectFields)
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .leftJoin(vendors, eq(products.vendorId, vendors.id))
      .where(and(eq(products.vendorId, vRows[0].id), eq(products.status, 'published')))
      .orderBy(desc(products.createdAt));

    res.json({ vendor: vRows[0], products: storeProducts });
  } catch (error) {
    console.error('Failed to load vendor store:', error);
    res.status(500).json({ error: 'Unable to load vendor store.' });
  }
});

storeRouter.get('/products/compare', async (req, res) => {
  try {
    await ensureSeeded();
    const rawIds = typeof req.query['ids'] === 'string' ? req.query['ids'] : '';
    const ids = rawIds
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 4);

    if (ids.length === 0) {
      res.json({ products: [] });
      return;
    }

    const rows = await db
      .select(productSelectFields)
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .leftJoin(vendors, eq(products.vendorId, vendors.id))
      .where(
        and(
          inArray(products.id, ids),
          or(
            eq(products.status, 'published'),
            and(eq(products.status, 'scheduled'), isNotNull(products.publishAt), lte(products.publishAt, new Date())),
          ),
        ),
      );

    res.json({ products: rows });
  } catch (error) {
    console.error('Compare query failed:', error);
    res.status(500).json({ error: 'Unable to compare selected products.' });
  }
});

storeRouter.get('/products', async (req, res) => {
  try {
    await ensureSeeded();
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const categorySlug = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const brandSlug = typeof req.query['brand'] === 'string' ? req.query['brand'].trim() : '';
    const productType = typeof req.query['productType'] === 'string' ? req.query['productType'].trim() : '';
    const minPrice = Number(req.query['minPrice']);
    const maxPrice = Number(req.query['maxPrice']);
    const minRating = Number(req.query['minRating']);
    const inStock = typeof req.query['inStock'] === 'string' ? req.query['inStock'] : '';
    const sort = typeof req.query['sort'] === 'string' ? req.query['sort'] : 'featured';
    const featured = req.query['featured'] === 'true';
    const newArrival = req.query['newArrival'] === 'true';
    const bestSeller = req.query['bestSeller'] === 'true';
    const trending = req.query['trending'] === 'true';
    const flashSale = req.query['flashSale'] === 'true';
    const page = Math.max(1, Math.floor(Number(req.query['page']) || 1));
    const limitParam = Number(req.query['limit']);
    const pageSize = !Number.isNaN(limitParam) && limitParam > 0 ? Math.min(100, Math.floor(limitParam)) : 48;

    const conditions = [
      or(
        eq(products.status, 'published'),
        and(eq(products.status, 'scheduled'), isNotNull(products.publishAt), lte(products.publishAt, new Date())),
      ),
    ];

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.shortDescription, pattern),
          ilike(products.sku, pattern),
          ilike(categories.name, pattern),
          ilike(brands.name, pattern),
        ),
      );
    }

    if (categorySlug && categorySlug !== 'all') {
      const cat = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, categorySlug))
        .limit(1);
      if (cat.length === 0) {
        res.json({ products: [], total: 0, page, totalPages: 1 });
        return;
      }
      conditions.push(eq(products.categoryId, cat[0].id));
    }

    if (brandSlug && brandSlug !== 'all') {
      const brandRows = await db
        .select({ id: brands.id })
        .from(brands)
        .where(eq(brands.slug, brandSlug))
        .limit(1);
      if (brandRows.length === 0) {
        res.json({ products: [], total: 0, page, totalPages: 1 });
        return;
      }
      conditions.push(eq(products.brandId, brandRows[0].id));
    }

    if (productType && productType !== 'all') {
      conditions.push(eq(products.productType, productType));
    }

    if (!Number.isNaN(minPrice) && minPrice > 0) {
      conditions.push(gte(products.priceCents, Math.round(minPrice * 100)));
    }
    if (!Number.isNaN(maxPrice) && maxPrice > 0) {
      conditions.push(lte(products.priceCents, Math.round(maxPrice * 100)));
    }
    if (!Number.isNaN(minRating) && minRating > 0) {
      conditions.push(gte(products.ratingAvg, minRating.toFixed(2)));
    }
    if (inStock === 'in_stock' || inStock === 'true') {
      conditions.push(gt(products.stock, 0));
    } else if (inStock === 'out_of_stock') {
      conditions.push(eq(products.stock, 0));
    }
    if (featured) conditions.push(eq(products.isFeatured, true));
    if (newArrival) conditions.push(eq(products.isNewArrival, true));
    if (bestSeller) conditions.push(eq(products.isBestSeller, true));
    if (trending) conditions.push(eq(products.isTrending, true));
    if (flashSale) {
      conditions.push(isNotNull(products.flashSalePriceCents));
    }

    let orderClause = [desc(products.isFeatured), desc(products.createdAt)];
    if (sort === 'newest') orderClause = [desc(products.createdAt)];
    if (sort === 'price_asc') orderClause = [asc(products.priceCents)];
    if (sort === 'price_desc') orderClause = [desc(products.priceCents)];
    if (sort === 'rating') orderClause = [desc(products.ratingAvg), desc(products.reviewCount)];
    if (sort === 'popular') orderClause = [desc(products.soldCount), desc(products.isBestSeller), desc(products.reviewCount)];

    const whereClause = and(...conditions);

    const [{ totalCount }] = await db
      .select({ totalCount: sql<number>`cast(count(${products.id}) as int)` })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(whereClause);

    const total = Number(totalCount ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const offset = (page - 1) * pageSize;

    const rows = await db
      .select(productSelectFields)
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .leftJoin(vendors, eq(products.vendorId, vendors.id))
      .where(whereClause)
      .orderBy(...orderClause)
      .limit(pageSize)
      .offset(offset);

    res.json({ products: rows, total, page, totalPages });
  } catch (error) {
    console.error('Failed to fetch products:', error);
    res.status(500).json({ error: 'Unable to load products.' });
  }
});

storeRouter.get('/products/:slug', async (req, res) => {
  try {
    await ensureSeeded();
    const slug = req.params['slug'];
    const rows = await db
      .select(productSelectFields)
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .leftJoin(vendors, eq(products.vendorId, vendors.id))
      .where(
        and(
          eq(products.slug, slug),
          or(
            eq(products.status, 'published'),
            and(eq(products.status, 'scheduled'), isNotNull(products.publishAt), lte(products.publishAt, new Date())),
          ),
        ),
      )
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const product = rows[0];
    // Increment lightweight view count asynchronously
    void db
      .update(products)
      .set({ viewCount: sql`${products.viewCount} + 1` })
      .where(eq(products.id, product.id))
      .catch(() => {});

    const productReviews = await db
      .select({
        id: reviews.id,
        authorName: reviews.authorName,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .where(and(eq(reviews.productId, product.id), eq(reviews.isPublished, true)))
      .orderBy(desc(reviews.createdAt));

    const questions = await db
      .select({
        id: productQuestions.id,
        authorName: productQuestions.authorName,
        question: productQuestions.question,
        answer: productQuestions.answer,
        answeredBy: productQuestions.answeredBy,
        createdAt: productQuestions.createdAt,
      })
      .from(productQuestions)
      .where(and(eq(productQuestions.productId, product.id), eq(productQuestions.isPublished, true)))
      .orderBy(desc(productQuestions.createdAt));

    let relatedProducts = product.categoryId
      ? await db
          .select(productSelectFields)
          .from(products)
          .leftJoin(categories, eq(products.categoryId, categories.id))
          .leftJoin(brands, eq(products.brandId, brands.id))
          .leftJoin(vendors, eq(products.vendorId, vendors.id))
          .where(
            and(
              eq(products.categoryId, product.categoryId),
              ne(products.id, product.id),
              eq(products.status, 'published'),
            ),
          )
          .orderBy(desc(products.isFeatured), desc(products.ratingAvg))
          .limit(4)
      : [];

    if (relatedProducts.length < 4) {
      const existingIds = new Set([product.id, ...relatedProducts.map((p) => p.id)]);
      const extras = await db
        .select(productSelectFields)
        .from(products)
        .leftJoin(categories, eq(products.categoryId, categories.id))
        .leftJoin(brands, eq(products.brandId, brands.id))
        .leftJoin(vendors, eq(products.vendorId, vendors.id))
        .where(and(ne(products.id, product.id), eq(products.status, 'published')))
        .orderBy(desc(products.isFeatured), desc(products.ratingAvg))
        .limit(8);
      for (const candidate of extras) {
        if (!existingIds.has(candidate.id) && relatedProducts.length < 4) {
          existingIds.add(candidate.id);
          relatedProducts.push(candidate);
        }
      }
    }

    res.json({
      product,
      reviews: productReviews,
      questions,
      relatedProducts,
      frequentlyBoughtTogether: relatedProducts.slice(0, 2),
    });
  } catch (error) {
    console.error('Failed to fetch product detail:', error);
    res.status(500).json({ error: 'Unable to load product details.' });
  }
});

storeRouter.post('/products/:id/questions', publicFormLimit, optionalAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params['id']);
    const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '';
    const authorName =
      typeof req.body?.authorName === 'string' && req.body.authorName.trim()
        ? req.body.authorName.trim().slice(0, 80)
        : req.profile?.fullName?.trim() || 'Shopper';

    if (!Number.isInteger(productId) || productId <= 0 || question.length < 5) {
      res.status(400).json({ error: 'Please enter a clear product question.' });
      return;
    }

    const exists = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
    if (exists.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const inserted = await db
      .insert(productQuestions)
      .values({
        productId,
        profileId: req.profile?.id ?? null,
        authorName,
        question,
      })
      .returning();

    res.status(201).json({ question: inserted[0] });
  } catch (error) {
    console.error('Product question failed:', error);
    res.status(500).json({ error: 'Unable to submit question.' });
  }
});

storeRouter.post('/stock-alerts', publicFormLimit, async (req, res) => {
  try {
    const productId = Number(req.body?.productId);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!Number.isInteger(productId) || productId <= 0 || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address for stock notifications.' });
      return;
    }

    const exists = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
    if (exists.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    await db.insert(stockAlerts).values({ productId, email });
    res.status(201).json({ subscribed: true });
  } catch (error) {
    console.error('Stock alert error:', error);
    res.status(500).json({ error: 'Unable to subscribe to back-in-stock alerts.' });
  }
});

storeRouter.post('/coupons/validate', publicFormLimit, async (req, res) => {
  try {
    await ensureSeeded();
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const subtotalCents = Number(req.body?.subtotalCents ?? 0);

    if (!code) {
      res.status(400).json({ error: 'Enter a coupon code.' });
      return;
    }

    const rows = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Coupon code not found.' });
      return;
    }

    const coupon = rows[0];
    if (!coupon.isActive) {
      res.status(400).json({ error: 'This coupon is no longer active.' });
      return;
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: 'This coupon has expired.' });
      return;
    }
    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      res.status(400).json({ error: 'This coupon has reached its redemption limit.' });
      return;
    }
    if (subtotalCents < coupon.minOrderCents) {
      res.status(400).json({
        error: `Minimum order of $${(coupon.minOrderCents / 100).toFixed(2)} required for ${coupon.code}.`,
      });
      return;
    }

    const discountCents =
      coupon.discountType === 'percentage'
        ? Math.round((subtotalCents * coupon.discountValue) / 100)
        : Math.min(subtotalCents, coupon.discountValue);

    res.json({
      valid: true,
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        discountCents,
        minOrderCents: coupon.minOrderCents,
        expiresAt: coupon.expiresAt,
        remainingUses: coupon.maxUses !== null ? Math.max(0, coupon.maxUses - coupon.usedCount) : null,
      },
    });
  } catch (error) {
    console.error('Failed to validate coupon:', error);
    res.status(500).json({ error: 'Unable to validate coupon right now.' });
  }
});

storeRouter.post('/gift-cards/validate', publicFormLimit, async (req, res) => {
  try {
    await ensureSeeded();
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    if (!code) {
      res.status(400).json({ error: 'Enter a gift card code.' });
      return;
    }
    const rows = await db.select().from(giftCards).where(eq(giftCards.code, code)).limit(1);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Gift card not found.' });
      return;
    }
    const gc = rows[0];
    if (!gc.isActive || gc.balanceCents <= 0) {
      res.status(400).json({ error: 'This gift card has zero remaining balance or is inactive.' });
      return;
    }
    if (gc.expiresAt && new Date(gc.expiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: 'This gift card has expired.' });
      return;
    }
    res.json({
      valid: true,
      giftCard: {
        code: gc.code,
        balanceCents: gc.balanceCents,
      },
    });
  } catch (error) {
    console.error('Gift card validation error:', error);
    res.status(500).json({ error: 'Unable to validate gift card.' });
  }
});

storeRouter.get('/shipping-zones', async (_req, res) => {
  try {
    await ensureSeeded();
    const zones = await db
      .select()
      .from(shippingZones)
      .where(eq(shippingZones.isActive, true))
      .orderBy(asc(shippingZones.flatRateCents));
    res.json({ zones });
  } catch (error) {
    console.error('Shipping zones error:', error);
    res.status(500).json({ error: 'Unable to load shipping zones.' });
  }
});

storeRouter.get('/banners', async (_req, res) => {
  try {
    await ensureSeeded();
    const banners = await db
      .select()
      .from(promotionalBanners)
      .where(eq(promotionalBanners.isActive, true));
    res.json({ banners });
  } catch (error) {
    console.error('Banners error:', error);
    res.status(500).json({ error: 'Unable to load promotional banners.' });
  }
});

storeRouter.get('/blog', async (_req, res) => {
  try {
    await ensureSeeded();
    const posts = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.isPublished, true))
      .orderBy(desc(blogPosts.createdAt));
    res.json({ posts });
  } catch (error) {
    console.error('Blog load error:', error);
    res.status(500).json({ error: 'Unable to load journal posts.' });
  }
});

storeRouter.get('/blog/:slug', async (req, res) => {
  try {
    await ensureSeeded();
    const posts = await db
      .select()
      .from(blogPosts)
      .where(and(eq(blogPosts.slug, req.params['slug']), eq(blogPosts.isPublished, true)))
      .limit(1);
    if (posts.length === 0) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    res.json({ post: posts[0] });
  } catch (error) {
    console.error('Blog article error:', error);
    res.status(500).json({ error: 'Unable to load article.' });
  }
});

storeRouter.post('/support-tickets', publicFormLimit, optionalAuth, async (req: AuthRequest, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const topic =
      typeof req.body?.topic === 'string' && req.body.topic.trim()
        ? req.body.topic.trim().slice(0, 80)
        : 'General Concierge';
    const orderNumber =
      typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().toUpperCase().slice(0, 30) : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';

    if (!name || !email.includes('@') || message.length < 5) {
      res.status(400).json({ error: 'Name, valid email address, and message are required.' });
      return;
    }

    const ticketNumber = `TCK-${crypto.randomInt(100000, 999999)}`;
    const inserted = await db
      .insert(supportTickets)
      .values({
        profileId: req.profile?.id ?? null,
        ticketNumber,
        name,
        email,
        topic,
        orderNumber,
        message,
        status: 'open',
      })
      .returning();

    res.status(201).json({ ticket: inserted[0] });
  } catch (error) {
    console.error('Support ticket error:', error);
    res.status(500).json({ error: 'Unable to open support ticket right now.' });
  }
});

storeRouter.post('/quotes', publicFormLimit, optionalAuth, async (req: AuthRequest, res) => {
  try {
    const companyName = typeof req.body?.companyName === 'string' ? req.body.companyName.trim().slice(0, 120) : '';
    const contactName = typeof req.body?.contactName === 'string' ? req.body.contactName.trim().slice(0, 120) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : '';
    const productId = req.body?.productId ? Number(req.body.productId) : null;
    const quantity = Math.max(1, Math.floor(Number(req.body?.quantity ?? 10)));
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1500) : '';

    if (!companyName || !contactName || !email.includes('@')) {
      res.status(400).json({ error: 'Company name, contact name, and valid business email are required.' });
      return;
    }

    const inserted = await db
      .insert(quoteRequests)
      .values({
        profileId: req.profile?.id ?? null,
        companyName,
        contactName,
        email,
        phone,
        productId,
        quantity,
        notes,
        status: 'pending',
      })
      .returning();

    res.status(201).json({ quote: inserted[0] });
  } catch (error) {
    console.error('B2B quote error:', error);
    res.status(500).json({ error: 'Unable to submit wholesale quote request.' });
  }
});

// Guest Checkout Endpoint
storeRouter.post('/orders/guest', guestCheckoutLimit, async (req, res) => {
  try {
    const customerName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : '';
    const customerEmail =
      typeof req.body?.customerEmail === 'string' ? req.body.customerEmail.trim().toLowerCase() : '';
    const customerPhone = typeof req.body?.customerPhone === 'string' ? req.body.customerPhone.trim() : '';
    const shippingAddress = typeof req.body?.shippingAddress === 'string' ? req.body.shippingAddress.trim() : '';
    const shippingCity = typeof req.body?.shippingCity === 'string' ? req.body.shippingCity.trim() : '';
    const shippingPostalCode =
      typeof req.body?.shippingPostalCode === 'string' ? req.body.shippingPostalCode.trim() : '';
    const shippingCountry = typeof req.body?.shippingCountry === 'string' ? req.body.shippingCountry.trim() : '';

    if (
      !customerName ||
      !customerEmail.includes('@') ||
      !customerPhone ||
      !shippingAddress ||
      !shippingCity ||
      !shippingPostalCode ||
      !shippingCountry
    ) {
      res.status(400).json({ error: 'Please complete all required guest delivery details.' });
      return;
    }

    const settingsRows = await db.select().from(storeSettings).where(eq(storeSettings.key, 'general')).limit(1);
    const guestEnabled = settingsRows[0]?.value?.['guestCheckoutEnabled'] !== false;
    if (!guestEnabled) {
      res.status(403).json({ error: 'Guest checkout is currently disabled. Please sign in to order.' });
      return;
    }

    const order = await executeAtomicOrder({
      profile: null,
      isGuest: true,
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
      useStoreCredit: false,
      idempotencyKey: typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined,
      items: Array.isArray(req.body?.items) ? req.body.items : [],
    });

    await logAudit({
      actorEmail: customerEmail,
      actorRole: 'guest',
      action: 'ORDER_CREATED_GUEST',
      entityType: 'order',
      entityId: order.orderNumber,
      details: { totalCents: order.totalCents, paymentMethod: order.paymentMethod },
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
          error: `${error.message.split(':')[1]} requires API credentials in server environment variables before live card checkout can run.`,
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
    console.error('Guest checkout error:', error);
    res.status(500).json({ error: 'Unable to complete guest checkout right now.' });
  }
});

storeRouter.get('/orders/track', publicFormLimit, async (req, res) => {
  try {
    const orderNumber =
      typeof req.query['orderNumber'] === 'string' ? req.query['orderNumber'].trim().toUpperCase() : '';
    const email =
      typeof req.query['email'] === 'string' ? req.query['email'].trim().toLowerCase() : '';

    if (!orderNumber || !email) {
      res.status(400).json({ error: 'Provide both Order Number and Email Address.' });
      return;
    }

    const matched = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber))
      .limit(1);

    if (matched.length === 0 || matched[0].customerEmail.toLowerCase() !== email) {
      res.status(404).json({ error: 'No matching order found for that order number and email.' });
      return;
    }

    const order = matched[0];
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const events = await db
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, order.id))
      .orderBy(desc(orderEvents.createdAt));

    res.json({
      order: {
        ...order,
        items,
        events,
      },
    });
  } catch (error) {
    console.error('Failed to track order:', error);
    res.status(500).json({ error: 'Unable to look up order status.' });
  }
});
