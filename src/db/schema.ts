import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface ProductVariantGroup {
  name: string;
  options: string[];
}

export interface ProductSpecItem {
  label: string;
  value: string;
}

export interface ProductTierPrice {
  minQty: number;
  unitPriceCents: number;
}

export interface NotificationPrefs {
  orderUpdates: boolean;
  promotions: boolean;
  backInStock: boolean;
  securityAlerts: boolean;
}

// 1. User Profiles (Customers, Vendors, Admins)
export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').default('').notNull(),
    phone: text('phone').default('').notNull(),
    address: text('address').default('').notNull(),
    city: text('city').default('').notNull(),
    postalCode: text('postal_code').default('').notNull(),
    country: text('country').default('').notNull(),
    avatarUrl: text('avatar_url').default('').notNull(),
    role: text('role').default('customer').notNull(),
    loyaltyPoints: integer('loyalty_points').default(0).notNull(),
    storeCreditCents: integer('store_credit_cents').default(0).notNull(),
    referralCode: text('referral_code').default('').notNull(),
    referredByCode: text('referred_by_code').default('').notNull(),
    businessName: text('business_name').default('').notNull(),
    taxId: text('tax_id').default('').notNull(),
    customerGroup: text('customer_group').default('retail').notNull(),
    notificationPrefs: jsonb('notification_prefs')
      .$type<NotificationPrefs>()
      .default({
        orderUpdates: true,
        promotions: true,
        backInStock: true,
        securityAlerts: true,
      })
      .notNull(),
    deletionRequestedAt: timestamp('deletion_requested_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('profiles_role_idx').on(table.role)],
);

// 2. Saved Delivery Addresses
export const savedAddresses = pgTable(
  'saved_addresses',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').default('Home').notNull(),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    city: text('city').notNull(),
    postalCode: text('postal_code').notNull(),
    country: text('country').notNull(),
    isDefault: boolean('is_default').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('saved_addresses_profile_idx').on(table.profileId)],
);

// 3. Categories & Subcategories
export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    parentId: integer('parent_id'),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').default('').notNull(),
    imageUrl: text('image_url').default('').notNull(),
    seoTitle: text('seo_title').default('').notNull(),
    seoDescription: text('seo_description').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('categories_slug_idx').on(table.slug),
    index('categories_parent_idx').on(table.parentId),
  ],
);

// 4. Brands
export const brands = pgTable(
  'brands',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    logoUrl: text('logo_url').default('').notNull(),
    description: text('description').default('').notNull(),
    country: text('country').default('Global').notNull(),
    isFeatured: boolean('is_featured').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('brands_slug_idx').on(table.slug)],
);

// 5. Multi-Vendor Marketplace Sellers
export const vendors = pgTable(
  'vendors',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    storeName: text('store_name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').default('').notNull(),
    logoUrl: text('logo_url').default('').notNull(),
    contactEmail: text('contact_email').notNull(),
    contactPhone: text('contact_phone').default('').notNull(),
    status: text('status').default('pending').notNull(), // 'pending' | 'approved' | 'suspended'
    commissionRatePct: integer('commission_rate_pct').default(12).notNull(),
    totalEarningsCents: integer('total_earnings_cents').default(0).notNull(),
    pendingPayoutCents: integer('pending_payout_cents').default(0).notNull(),
    isVerified: boolean('is_verified').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('vendors_slug_idx').on(table.slug),
    index('vendors_status_idx').on(table.status),
  ],
);

// 6. Vendor Payouts
export const vendorPayouts = pgTable(
  'vendor_payouts',
  {
    id: serial('id').primaryKey(),
    vendorId: integer('vendor_id')
      .references(() => vendors.id, { onDelete: 'cascade' })
      .notNull(),
    amountCents: integer('amount_cents').notNull(),
    method: text('method').default('Bank Transfer').notNull(),
    referenceNote: text('reference_note').default('').notNull(),
    status: text('status').default('completed').notNull(), // 'pending' | 'completed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('vendor_payouts_vendor_idx').on(table.vendorId)],
);

// 7. Products (Physical, Digital, Subscription, Wholesale B2B)
export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    brandId: integer('brand_id').references(() => brands.id, { onDelete: 'set null' }),
    vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    sku: text('sku').notNull().unique(),
    barcode: text('barcode').default('').notNull(),
    productType: text('product_type').default('physical').notNull(), // 'physical' | 'digital' | 'subscription' | 'bundle'
    status: text('status').default('published').notNull(), // 'published' | 'draft' | 'archived' | 'scheduled'
    publishAt: timestamp('publish_at'),
    shortDescription: text('short_description').notNull(),
    description: text('description').notNull(),
    priceCents: integer('price_cents').notNull(),
    compareAtPriceCents: integer('compare_at_price_cents'),
    flashSalePriceCents: integer('flash_sale_price_cents'),
    flashSaleEndsAt: timestamp('flash_sale_ends_at'),
    stock: integer('stock').default(0).notNull(),
    moq: integer('moq').default(1).notNull(),
    weightGrams: integer('weight_grams').default(500).notNull(),
    tierPricing: jsonb('tier_pricing').$type<ProductTierPrice[]>().default([]).notNull(),
    attributes: jsonb('attributes').$type<Record<string, string>>().default({}).notNull(),
    images: jsonb('images').$type<string[]>().default([]).notNull(),
    videoUrl: text('video_url').default('').notNull(),
    digitalDownloadUrl: text('digital_download_url').default('').notNull(),
    variants: jsonb('variants').$type<ProductVariantGroup[]>().default([]).notNull(),
    specs: jsonb('specs').$type<ProductSpecItem[]>().default([]).notNull(),
    isFeatured: boolean('is_featured').default(false).notNull(),
    isNewArrival: boolean('is_new_arrival').default(false).notNull(),
    isBestSeller: boolean('is_best_seller').default(false).notNull(),
    isTrending: boolean('is_trending').default(false).notNull(),
    ratingAvg: numeric('rating_avg', { precision: 3, scale: 2 }).default('0.00').notNull(),
    reviewCount: integer('review_count').default(0).notNull(),
    viewCount: integer('view_count').default(0).notNull(),
    soldCount: integer('sold_count').default(0).notNull(),
    isDemo: boolean('is_demo').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('products_category_idx').on(table.categoryId),
    index('products_brand_idx').on(table.brandId),
    index('products_vendor_idx').on(table.vendorId),
    index('products_featured_idx').on(table.isFeatured),
    index('products_status_idx').on(table.status),
    uniqueIndex('products_slug_idx').on(table.slug),
  ],
);

// 8. Persistent Carts & Items (with Save for Later)
export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  recoveryNotifiedAt: timestamp('recovery_notified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantLabel: text('variant_label').default('Standard').notNull(),
    quantity: integer('quantity').default(1).notNull(),
    savedForLater: boolean('saved_for_later').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('cart_items_cart_idx').on(table.cartId),
    uniqueIndex('cart_items_unique_idx').on(table.cartId, table.productId, table.variantLabel),
  ],
);

// 9. Wishlists (with Custom List Folders)
export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    listName: text('list_name').default('Saved Items').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('wishlists_profile_idx').on(table.profileId),
    uniqueIndex('wishlists_unique_idx').on(table.profileId, table.productId),
  ],
);

// 10. Coupons
export const coupons = pgTable(
  'coupons',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    discountType: text('discount_type').notNull(), // 'percentage' | 'fixed'
    discountValue: integer('discount_value').notNull(),
    minOrderCents: integer('min_order_cents').default(0).notNull(),
    maxUses: integer('max_uses'),
    usedCount: integer('used_count').default(0).notNull(),
    expiresAt: timestamp('expires_at'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('coupons_code_idx').on(table.code)],
);

// 11. Orders (Authenticated + Guest + Multi-Vendor + Tax/Credit/Shipping Methods)
export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    profileId: integer('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
    isGuest: boolean('is_guest').default(false).notNull(),
    customerEmail: text('customer_email').notNull(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    shippingAddress: text('shipping_address').notNull(),
    shippingCity: text('shipping_city').notNull(),
    shippingPostalCode: text('shipping_postal_code').notNull(),
    shippingCountry: text('shipping_country').notNull(),
    shippingZone: text('shipping_zone').default('International Express').notNull(),
    shippingMethod: text('shipping_method').default('Express Courier').notNull(),
    courierName: text('courier_name').default('').notNull(),
    courierTrackingCode: text('courier_tracking_code').default('').notNull(),
    estimatedDeliveryDate: timestamp('estimated_delivery_date'),
    subtotalCents: integer('subtotal_cents').notNull(),
    discountCents: integer('discount_cents').default(0).notNull(),
    taxCents: integer('tax_cents').default(0).notNull(),
    storeCreditUsedCents: integer('store_credit_used_cents').default(0).notNull(),
    shippingCents: integer('shipping_cents').default(0).notNull(),
    totalCents: integer('total_cents').notNull(),
    couponCode: text('coupon_code'),
    giftCardCode: text('gift_card_code'),
    paymentMethod: text('payment_method').notNull(),
    paymentStatus: text('payment_status').notNull(),
    paymentSenderNumber: text('payment_sender_number'),
    paymentTrxId: text('payment_trx_id'),
    status: text('status').default('placed').notNull(),
    trackingNote: text('tracking_note').default('Order received and queued for inspection.').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('orders_profile_idx').on(table.profileId),
    index('orders_vendor_idx').on(table.vendorId),
    index('orders_status_idx').on(table.status),
    uniqueIndex('orders_number_idx').on(table.orderNumber),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
    productName: text('product_name').notNull(),
    productImage: text('product_image').notNull(),
    variantLabel: text('variant_label').notNull(),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    lineTotalCents: integer('line_total_cents').notNull(),
  },
  (table) => [index('order_items_order_idx').on(table.orderId)],
);

// 12. Order Timeline Events
export const orderEvents = pgTable(
  'order_events',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    actorRole: text('actor_role').default('system').notNull(),
    status: text('status').notNull(),
    note: text('note').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('order_events_order_idx').on(table.orderId)],
);

// 13. Payment Transactions & Idempotency Ledger
export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    orderNumber: text('order_number').default('').notNull(),
    provider: text('provider').notNull(), // 'cod' | 'bkash' | 'nagad' | 'stripe' | 'paypal' | 'sslcommerz' | 'store_credit' | 'online_demo'
    externalRef: text('external_ref').default('').notNull(),
    idempotencyKey: text('idempotency_key').default('').notNull(),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').default('USD').notNull(),
    status: text('status').notNull(),
    rawMeta: jsonb('raw_meta').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('payment_tx_order_idx').on(table.orderId),
    index('payment_tx_idempotency_idx').on(table.idempotencyKey),
  ],
);

// 14. Returns & Refunds (RMA)
export const refunds = pgTable(
  'refunds',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: integer('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    type: text('type').default('refund').notNull(), // 'refund' | 'return' | 'replacement'
    reason: text('reason').notNull(),
    amountCents: integer('amount_cents').notNull(),
    refundTo: text('refund_to').default('store_credit').notNull(), // 'store_credit' | 'original_method'
    status: text('status').default('requested').notNull(), // 'requested' | 'approved' | 'processed' | 'rejected'
    adminNote: text('admin_note').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('refunds_order_idx').on(table.orderId)],
);

// 15. Product Reviews (with Moderation Status)
export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    authorName: text('author_name').notNull(),
    rating: integer('rating').notNull(),
    title: text('title').notNull(),
    comment: text('comment').notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('reviews_product_idx').on(table.productId),
    index('reviews_profile_idx').on(table.profileId),
  ],
);

// 16. Product Questions & Answers
export const productQuestions = pgTable(
  'product_questions',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: integer('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    authorName: text('author_name').notNull(),
    question: text('question').notNull(),
    answer: text('answer').default('').notNull(),
    answeredBy: text('answered_by').default('').notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('product_questions_product_idx').on(table.productId)],
);

// 17. Customer Support Tickets & Contact Messages
export const supportTickets = pgTable(
  'support_tickets',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    ticketNumber: text('ticket_number').notNull().unique(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    topic: text('topic').default('General Concierge').notNull(),
    orderNumber: text('order_number').default('').notNull(),
    message: text('message').notNull(),
    status: text('status').default('open').notNull(), // 'open' | 'in_progress' | 'resolved'
    adminReply: text('admin_reply').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('support_tickets_status_idx').on(table.status)],
);

// 18. Gift Cards
export const giftCards = pgTable(
  'gift_cards',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    initialAmountCents: integer('initial_amount_cents').notNull(),
    balanceCents: integer('balance_cents').notNull(),
    purchaserEmail: text('purchaser_email').default('').notNull(),
    recipientEmail: text('recipient_email').default('').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('gift_cards_code_idx').on(table.code)],
);

// 19. Loyalty & Store Credit Ledger
export const loyaltyTransactions = pgTable(
  'loyalty_transactions',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    pointsDelta: integer('points_delta').default(0).notNull(),
    storeCreditDeltaCents: integer('store_credit_delta_cents').default(0).notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('loyalty_tx_profile_idx').on(table.profileId)],
);

// 20. Shipping Zones & Tax Rules
export const shippingZones = pgTable('shipping_zones', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  countries: jsonb('countries').$type<string[]>().default([]).notNull(),
  flatRateCents: integer('flat_rate_cents').default(1800).notNull(),
  freeThresholdCents: integer('free_threshold_cents').default(25000).notNull(),
  perKgCents: integer('per_kg_cents').default(400).notNull(),
  estimatedDays: text('estimated_days').default('3–5 Business Days').notNull(),
  taxRateBps: integer('tax_rate_bps').default(0).notNull(), // basis points e.g. 500 = 5%
  isActive: boolean('is_active').default(true).notNull(),
});

// 21. Multi-Warehouse & Stock Ledger
export const warehouses = pgTable('warehouses', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  city: text('city').notNull(),
  country: text('country').notNull(),
  isPrimary: boolean('is_primary').default(false).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
});

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    warehouseId: integer('warehouse_id').references(() => warehouses.id, { onDelete: 'set null' }),
    delta: integer('delta').notNull(),
    reason: text('reason').notNull(),
    actorEmail: text('actor_email').default('system').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('stock_movements_product_idx').on(table.productId)],
);

// 22. Back-In-Stock Subscriptions
export const stockAlerts = pgTable(
  'stock_alerts',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    email: text('email').notNull(),
    notified: boolean('notified').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('stock_alerts_product_idx').on(table.productId)],
);

// 23. B2B / Wholesale Quote Requests
export const quoteRequests = pgTable(
  'quote_requests',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    companyName: text('company_name').notNull(),
    contactName: text('contact_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').default('').notNull(),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    quantity: integer('quantity').default(10).notNull(),
    notes: text('notes').default('').notNull(),
    status: text('status').default('pending').notNull(), // 'pending' | 'quoted' | 'accepted' | 'closed'
    quotedPriceCents: integer('quoted_price_cents'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('quote_requests_status_idx').on(table.status)],
);

// 24. Blog / Editorial Journal
export const blogPosts = pgTable(
  'blog_posts',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    category: text('category').default('Design Journal').notNull(),
    excerpt: text('excerpt').notNull(),
    content: text('content').notNull(),
    coverImage: text('cover_image').default('').notNull(),
    authorName: text('author_name').default('INFINITY Editorial').notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('blog_posts_slug_idx').on(table.slug)],
);

// 25. Promotional Banners & Flash Campaigns
export const promotionalBanners = pgTable('promotional_banners', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').default('').notNull(),
  ctaLabel: text('cta_label').default('Explore Collection').notNull(),
  ctaPath: text('cta_path').default('/shop').notNull(),
  imageUrl: text('image_url').default('').notNull(),
  placement: text('placement').default('hero').notNull(), // 'hero' | 'deal' | 'strip'
  isActive: boolean('is_active').default(true).notNull(),
  startsAt: timestamp('starts_at'),
  endsAt: timestamp('ends_at'),
});

// 26. Security & Compliance Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorEmail: text('actor_email').default('system').notNull(),
    actorRole: text('actor_role').default('system').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').default('').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_action_idx').on(table.action)],
);

// 27. Store Settings
export const storeSettings = pgTable('store_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const profilesRelations = relations(profiles, ({ one, many }) => ({
  cart: one(carts, {
    fields: [profiles.id],
    references: [carts.profileId],
  }),
  vendor: one(vendors, {
    fields: [profiles.id],
    references: [vendors.profileId],
  }),
  savedAddresses: many(savedAddresses),
  wishlists: many(wishlists),
  orders: many(orders),
  reviews: many(reviews),
  loyaltyTransactions: many(loyaltyTransactions),
}));

export const savedAddressesRelations = relations(savedAddresses, ({ one }) => ({
  profile: one(profiles, {
    fields: [savedAddresses.profileId],
    references: [profiles.id],
  }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const brandsRelations = relations(brands, ({ many }) => ({
  products: many(products),
}));

export const vendorsRelations = relations(vendors, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [vendors.profileId],
    references: [profiles.id],
  }),
  products: many(products),
  payouts: many(vendorPayouts),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  brand: one(brands, {
    fields: [products.brandId],
    references: [brands.id],
  }),
  vendor: one(vendors, {
    fields: [products.vendorId],
    references: [vendors.id],
  }),
  reviews: many(reviews),
  questions: many(productQuestions),
  cartItems: many(cartItems),
  wishlists: many(wishlists),
}));

export const cartsRelations = relations(carts, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [carts.profileId],
    references: [profiles.id],
  }),
  items: many(cartItems),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cart: one(carts, {
    fields: [cartItems.cartId],
    references: [carts.id],
  }),
  product: one(products, {
    fields: [cartItems.productId],
    references: [products.id],
  }),
}));

export const wishlistsRelations = relations(wishlists, ({ one }) => ({
  profile: one(profiles, {
    fields: [wishlists.profileId],
    references: [profiles.id],
  }),
  product: one(products, {
    fields: [wishlists.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [orders.profileId],
    references: [profiles.id],
  }),
  items: many(orderItems),
  events: many(orderEvents),
  refunds: many(refunds),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  product: one(products, {
    fields: [reviews.productId],
    references: [products.id],
  }),
  profile: one(profiles, {
    fields: [reviews.profileId],
    references: [profiles.id],
  }),
}));
