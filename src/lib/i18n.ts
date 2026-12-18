export type SupportedLanguage = 'en' | 'bn';
export type SupportedCurrency = 'USD' | 'BDT' | 'EUR' | 'GBP';

export const CURRENCY_META: Record<
  SupportedCurrency,
  { code: SupportedCurrency; symbol: string; rateFromUsd: number; label: string }
> = {
  USD: { code: 'USD', symbol: '$', rateFromUsd: 1, label: 'USD ($)' },
  BDT: { code: 'BDT', symbol: '৳', rateFromUsd: 120, label: 'BDT (৳)' },
  EUR: { code: 'EUR', symbol: '€', rateFromUsd: 0.92, label: 'EUR (€)' },
  GBP: { code: 'GBP', symbol: '£', rateFromUsd: 0.79, label: 'GBP (£)' },
};

const DICTIONARY: Record<SupportedLanguage, Record<string, string>> = {
  en: {
    shop: 'Shop',
    newArrivals: 'New Arrivals',
    bestSellers: 'Best Sellers',
    trackOrder: 'Track Order',
    about: 'About',
    compare: 'Compare',
    bag: 'Bag',
    signIn: 'Sign In',
    account: 'Account',
    admin: 'Admin',
    exploreCollection: 'Explore Collection',
    addToBag: 'Add to Bag',
    soldOut: 'Sold Out',
    inStock: 'In Stock',
    outOfStock: 'Out of Stock',
    checkout: 'Proceed to Checkout',
    continueShopping: 'Continue Shopping',
    savedForLater: 'Saved for Later',
    subtotal: 'Subtotal',
    discount: 'Discount',
    shipping: 'Delivery Charge',
    tax: 'Estimated Tax',
    total: 'Estimated Payable',
    complimentary: 'Complimentary',
    departments: 'Departments',
    curatedReleases: 'Curated Releases',
    featuredBrands: 'Featured Makers & Brands',
    flashDeals: 'Limited Editions & Deals',
    editorialJournal: 'Design Journal',
    vendorPortal: 'Vendor Portal',
    b2bMode: 'Wholesale B2B',
    retailMode: 'Retail',
  },
  bn: {
    shop: 'শপ',
    newArrivals: 'নতুন পণ্য',
    bestSellers: 'বেস্ট সেলার',
    trackOrder: 'অর্ডার ট্র্যাক',
    about: 'আমাদের সম্পর্কে',
    compare: 'তুলনা করুন',
    bag: 'ব্যাগ',
    signIn: 'সাইন ইন',
    account: 'অ্যাকাউন্ট',
    admin: 'অ্যাডমিন',
    exploreCollection: 'কালেকশন দেখুন',
    addToBag: 'ব্যাগে যোগ করুন',
    soldOut: 'স্টক শেষ',
    inStock: 'স্টকে আছে',
    outOfStock: 'স্টক আউট',
    checkout: 'চেকআউটে যান',
    continueShopping: 'শপিং চালিয়ে যান',
    savedForLater: 'পরবর্তীতে কেনার জন্য সেভ করা',
    subtotal: 'সাবটোটাল',
    discount: 'ডিসকাউন্ট',
    shipping: 'ডেলিভারি চার্জ',
    tax: 'আনুমানিক ভ্যাট/ট্যাক্স',
    total: 'সর্বমোট মূল্য',
    complimentary: 'ফ্রি',
    departments: 'ক্যাটাগরি সমূহ',
    curatedReleases: 'নির্বাচিত কালেকশন',
    featuredBrands: 'জনপ্রিয় ব্র্যান্ডসমূহ',
    flashDeals: 'বিশেষ অফার ও ফ্ল্যাশ ডিল',
    editorialJournal: 'ডিজাইন জার্নাল',
    vendorPortal: 'ভেন্ডর পোর্টাল',
    b2bMode: 'হোলসেল B2B',
    retailMode: 'রিটেইল',
  },
};

export function translate(lang: SupportedLanguage, key: string): string {
  return DICTIONARY[lang]?.[key] ?? DICTIONARY.en[key] ?? key;
}

export function formatCurrencyCents(
  centsUsd: number,
  currency: SupportedCurrency,
  fallbackSymbol = '$',
): string {
  const meta = CURRENCY_META[currency];
  if (!meta) {
    return `${fallbackSymbol}${(centsUsd / 100).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  const converted = (centsUsd / 100) * meta.rateFromUsd;
  if (currency === 'BDT') {
    return `${meta.symbol}${Math.round(converted).toLocaleString('en-US')}`;
  }
  return `${meta.symbol}${converted.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
