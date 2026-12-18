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

export interface Category {
  id: number;
  parentId?: number | null;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  seoTitle?: string;
  seoDescription?: string;
  productCount?: number;
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  logoUrl: string;
  description: string;
  country: string;
  isFeatured: boolean;
  productCount?: number;
}

export interface Vendor {
  id: number;
  profileId?: number;
  storeName: string;
  slug: string;
  description: string;
  logoUrl: string;
  contactEmail?: string;
  contactPhone?: string;
  status: 'pending' | 'approved' | 'suspended';
  commissionRatePct: number;
  totalEarningsCents: number;
  pendingPayoutCents: number;
  isVerified: boolean;
  createdAt?: string;
}

export interface Product {
  id: number;
  categoryId: number | null;
  categoryName?: string | null;
  categorySlug?: string | null;
  brandId?: number | null;
  brandName?: string | null;
  brandSlug?: string | null;
  vendorId?: number | null;
  vendorName?: string | null;
  vendorSlug?: string | null;
  name: string;
  slug: string;
  sku: string;
  barcode?: string;
  productType?: 'physical' | 'digital' | 'subscription' | 'bundle' | string;
  status?: 'published' | 'draft' | 'archived' | 'scheduled' | string;
  shortDescription: string;
  description: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  flashSalePriceCents?: number | null;
  flashSaleEndsAt?: string | null;
  stock: number;
  moq?: number;
  weightGrams?: number;
  tierPricing?: ProductTierPrice[];
  attributes?: Record<string, string>;
  images: string[];
  videoUrl?: string;
  variants: ProductVariantGroup[];
  specs: ProductSpecItem[];
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending?: boolean;
  ratingAvg: string;
  reviewCount: number;
  viewCount?: number;
  soldCount?: number;
  isDemo: boolean;
  createdAt?: string;
}

export interface Review {
  id: number;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  isPublished?: boolean;
  productName?: string;
  productSlug?: string;
  createdAt: string;
}

export interface ProductQuestion {
  id: number;
  productId?: number;
  productName?: string;
  authorName: string;
  question: string;
  answer: string;
  answeredBy: string;
  isPublished?: boolean;
  createdAt: string;
}

export interface Profile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  avatarUrl?: string;
  role: 'customer' | 'admin';
  loyaltyPoints?: number;
  storeCreditCents?: number;
  referralCode?: string;
  businessName?: string;
  taxId?: string;
  customerGroup?: 'retail' | 'b2b' | 'vip';
  notificationPrefs?: NotificationPrefs;
  deletionRequestedAt?: string | null;
  createdAt?: string;
}

export interface SavedAddress {
  id: number;
  profileId: number;
  label: string;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt?: string;
}

export interface AppliedCoupon {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  discountCents: number;
  minOrderCents?: number;
  expiresAt?: string | null;
}

export interface CartItem {
  id: number;
  productId: number;
  variantLabel: string;
  quantity: number;
  savedForLater?: boolean;
  name: string;
  slug: string;
  priceCents: number;
  flashSalePriceCents?: number | null;
  flashSaleEndsAt?: string | null;
  moq?: number;
  tierPricing?: ProductTierPrice[];
  stock: number;
  images: string[];
}

export interface WishlistItem {
  id: number;
  productId: number;
  listName?: string;
  name: string;
  slug: string;
  priceCents: number;
  stock: number;
  images: string[];
  shortDescription: string;
}

export interface OrderItem {
  id?: number;
  productId: number | null;
  productName: string;
  productImage: string;
  variantLabel: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface OrderEvent {
  id: number;
  actorRole: string;
  status: string;
  note: string;
  createdAt: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  profileId?: number | null;
  isGuest?: boolean;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  shippingCountry: string;
  shippingZone?: string;
  shippingMethod?: string;
  courierName?: string;
  courierTrackingCode?: string;
  estimatedDeliveryDate?: string | null;
  subtotalCents: number;
  discountCents: number;
  taxCents?: number;
  storeCreditUsedCents?: number;
  shippingCents: number;
  totalCents: number;
  couponCode: string | null;
  giftCardCode?: string | null;
  paymentMethod:
    | 'cod'
    | 'bkash'
    | 'nagad'
    | 'store_credit'
    | 'stripe'
    | 'paypal'
    | 'sslcommerz'
    | 'online_demo';
  paymentStatus:
    | 'pending_cod'
    | 'pending_verification'
    | 'demo_authorized'
    | 'paid'
    | 'failed'
    | 'refunded';
  paymentSenderNumber?: string | null;
  paymentTrxId?: string | null;
  status: 'pending' | 'placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  trackingNote: string;
  createdAt: string;
  updatedAt?: string;
  items?: OrderItem[];
  events?: OrderEvent[];
}

export interface Coupon {
  id: number;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderCents: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
}

export interface ShippingZone {
  id: number;
  name: string;
  countries: string[];
  flatRateCents: number;
  freeThresholdCents: number;
  perKgCents: number;
  estimatedDays: string;
  taxRateBps: number;
  isActive: boolean;
}

export interface PaymentProviderStatus {
  id: 'cod' | 'bkash' | 'nagad' | 'store_credit' | 'stripe' | 'paypal' | 'sslcommerz' | 'online_demo';
  name: string;
  category: 'cash' | 'mobile_wallet' | 'card_gateway' | 'wallet_credit' | 'demo';
  mode: 'active' | 'manual_verification' | 'live_configured' | 'integration_ready' | 'demo_mode';
  isConfigured: boolean;
  missingEnvVars: string[];
  supportsRefunds: boolean;
  description: string;
}

export interface PromotionalBanner {
  id: number;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaPath: string;
  imageUrl: string;
  placement: 'hero' | 'deal' | 'strip' | string;
  isActive: boolean;
}

export interface BlogPost {
  id: number;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: string;
  coverImage: string;
  authorName: string;
  createdAt: string;
}

export interface RefundRequest {
  id: number;
  orderId: number;
  orderNumber: string;
  customerEmail?: string;
  type: 'refund' | 'return' | 'replacement';
  reason: string;
  amountCents: number;
  refundTo: 'store_credit' | 'original_method';
  status: 'requested' | 'approved' | 'processed' | 'rejected';
  adminNote: string;
  createdAt: string;
}

export interface SupportTicket {
  id: number;
  ticketNumber: string;
  name: string;
  email: string;
  topic: string;
  orderNumber: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  headquarters: string;
  currencyCode: string;
  currencySymbol: string;
  freeShippingThresholdCents: number;
  flatShippingCents: number;
  taxRateBps?: number;
  promoBannerEnabled: boolean;
  promoBannerText: string;
  codEnabled: boolean;
  bkashEnabled: boolean;
  bkashNumber: string;
  bkashAccountType: 'Personal' | 'Merchant';
  nagadEnabled: boolean;
  nagadNumber: string;
  nagadAccountType: 'Personal' | 'Merchant';
  onlineDemoEnabled: boolean;
  guestCheckoutEnabled?: boolean;
  maintenanceMode?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  loyaltyPointsPerDollar?: number;
}
