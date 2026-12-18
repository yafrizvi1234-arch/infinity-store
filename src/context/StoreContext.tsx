import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut } from '../lib/firebase.ts';
import {
  formatCurrencyCents,
  translate,
  type SupportedCurrency,
  type SupportedLanguage,
} from '../lib/i18n.ts';
import type {
  AppliedCoupon,
  Brand,
  CartItem,
  Category,
  PaymentProviderStatus,
  Product,
  Profile,
  PromotionalBanner,
  SavedAddress,
  ShippingZone,
  StoreSettings,
  WishlistItem,
} from '../types/store.ts';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface StoreContextValue {
  route: string;
  navigate: (path: string) => void;
  firebaseUser: User | null;
  authLoading: boolean;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOutUser: () => Promise<void>;
  settings: StoreSettings;
  paymentGatewayMode: 'live' | 'demo';
  refreshSettings: () => Promise<void>;
  categories: Category[];
  refreshCategories: () => Promise<void>;
  brands: Brand[];
  shippingZones: ShippingZone[];
  paymentProviders: PaymentProviderStatus[];
  banners: PromotionalBanner[];
  cart: CartItem[];
  savedForLater: CartItem[];
  cartCount: number;
  cartSubtotalCents: number;
  appliedCoupon: AppliedCoupon | null;
  cartDiscountCents: number;
  cartShippingCents: number;
  cartTaxCents: number;
  cartTotalCents: number;
  hasOutOfStockInCart: boolean;
  applyCouponCode: (code: string) => Promise<{ ok: boolean; error?: string; coupon?: AppliedCoupon }>;
  removeCouponCode: () => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: Product, variantLabel: string, quantity?: number) => Promise<void>;
  updateCartQuantity: (itemId: number, productId: number, variantLabel: string, quantity: number) => Promise<void>;
  removeFromCart: (itemId: number, productId: number, variantLabel: string) => Promise<void>;
  toggleSaveForLater: (item: CartItem) => Promise<void>;
  clearLocalCart: () => void;
  refreshCart: () => Promise<void>;
  wishlist: WishlistItem[];
  isWishlisted: (productId: number) => boolean;
  toggleWishlist: (product: Product, listName?: string) => Promise<void>;
  savedAddresses: SavedAddress[];
  refreshAddresses: () => Promise<void>;
  recentlyViewed: Product[];
  trackProductView: (product: Product) => void;
  compareIds: number[];
  toggleCompare: (productId: number, productName?: string) => void;
  clearCompare: () => void;
  searchHistory: string[];
  recordSearchQuery: (query: string) => void;
  clearSearchHistory: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  currency: SupportedCurrency;
  setCurrency: (currency: SupportedCurrency) => void;
  shoppingMode: 'retail' | 'b2b';
  setShoppingMode: (mode: 'retail' | 'b2b') => void;
  t: (key: string) => string;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'info' | 'success' | 'error') => void;
  formatMoney: (cents: number) => string;
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'INFINITY STORE',
  tagline: 'Precision Objects & Modern Essentials',
  supportEmail: 'concierge@infinitystore.example',
  supportPhone: '+1 (415) 890-4420',
  headquarters: 'Zurich · Tokyo · New York',
  currencyCode: 'USD',
  currencySymbol: '$',
  freeShippingThresholdCents: 25000,
  flatShippingCents: 1800,
  taxRateBps: 0,
  promoBannerEnabled: true,
  promoBannerText: 'Complimentary express courier shipping on orders over $250 · Demo code: INFINITY10',
  codEnabled: true,
  bkashEnabled: true,
  bkashNumber: '01700-000000',
  bkashAccountType: 'Personal',
  nagadEnabled: true,
  nagadNumber: '01800-000000',
  nagadAccountType: 'Personal',
  onlineDemoEnabled: true,
  guestCheckoutEnabled: true,
  maintenanceMode: false,
};

const GUEST_CART_KEY = 'infinity_store_guest_cart_v1';
const APPLIED_COUPON_KEY = 'infinity_store_coupon_v1';
const RECENTLY_VIEWED_KEY = 'infinity_store_recently_viewed_v1';
const COMPARE_KEY = 'infinity_store_compare_v1';
const SEARCH_HISTORY_KEY = 'infinity_store_search_history_v1';
const THEME_KEY = 'infinity_store_theme_v1';
const LANG_KEY = 'infinity_store_lang_v1';
const CURRENCY_KEY = 'infinity_store_currency_v1';

const StoreContext = createContext<StoreContextValue | null>(null);

export function getEffectiveItemUnitPriceCents(item: {
  priceCents: number;
  flashSalePriceCents?: number | null;
  flashSaleEndsAt?: string | null;
  tierPricing?: Array<{ minQty: number; unitPriceCents: number }>;
  quantity?: number;
}): number {
  const flashActive =
    item.flashSalePriceCents &&
    item.flashSalePriceCents > 0 &&
    (!item.flashSaleEndsAt || new Date(item.flashSaleEndsAt).getTime() > Date.now());
  let price = flashActive ? item.flashSalePriceCents! : item.priceCents;
  const qty = item.quantity ?? 1;
  if (Array.isArray(item.tierPricing) && item.tierPricing.length > 0) {
    const sorted = [...item.tierPricing].sort((a, b) => b.minQty - a.minQty);
    const matched = sorted.find((tier) => qty >= tier.minQty);
    if (matched && matched.unitPriceCents > 0) {
      price = Math.min(price, matched.unitPriceCents);
    }
  }
  return price;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [paymentGatewayMode, setPaymentGatewayMode] = useState<'live' | 'demo'>('demo');
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>([]);
  const [paymentProviders, setPaymentProviders] = useState<PaymentProviderStatus[]>([]);
  const [banners, setBanners] = useState<PromotionalBanner[]>([]);

  const [allCartRows, setAllCartRows] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(() => {
    try {
      const saved = localStorage.getItem(APPLIED_COUPON_KEY);
      return saved ? (JSON.parse(saved) as AppliedCoupon) : null;
    } catch {
      return null;
    }
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem(RECENTLY_VIEWED_KEY);
      return saved ? (JSON.parse(saved) as Product[]) : [];
    } catch {
      return [];
    }
  });

  const [compareIds, setCompareIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(COMPARE_KEY);
      return saved ? (JSON.parse(saved) as number[]) : [];
    } catch {
      return [];
    }
  });

  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(SEARCH_HISTORY_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    try {
      return localStorage.getItem(LANG_KEY) === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  const [currency, setCurrencyState] = useState<SupportedCurrency>(() => {
    try {
      const saved = localStorage.getItem(CURRENCY_KEY);
      return saved === 'BDT' || saved === 'EUR' || saved === 'GBP' ? saved : 'USD';
    } catch {
      return 'USD';
    }
  });

  const [shoppingMode, setShoppingMode] = useState<'retail' | 'b2b'>('retail');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore
    }
  }, []);

  const setCurrency = useCallback((cur: SupportedCurrency) => {
    setCurrencyState(cur);
    try {
      localStorage.setItem(CURRENCY_KEY, cur);
    } catch {
      // Ignore
    }
  }, []);

  const t = useCallback((key: string) => translate(language, key), [language]);

  const notify = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePop = () => {
      setRoute(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
        if (data.paymentGatewayMode) setPaymentGatewayMode(data.paymentGatewayMode);
      }
    } catch (error) {
      console.error('Settings load error:', error);
    }
  }, []);

  const refreshCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/categories');
      if (res.ok) {
        const data = await res.json();
        setCategories(data.categories ?? []);
      }
    } catch (error) {
      console.error('Categories load error:', error);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
    void refreshCategories();
    void (async () => {
      try {
        const [bRes, zRes, pRes, bnRes] = await Promise.all([
          fetch('/api/brands'),
          fetch('/api/shipping-zones'),
          fetch('/api/payments/providers'),
          fetch('/api/banners'),
        ]);
        if (bRes.ok) {
          const d = await bRes.json();
          setBrands(d.brands ?? []);
        }
        if (zRes.ok) {
          const d = await zRes.json();
          setShippingZones(d.zones ?? []);
        }
        if (pRes.ok) {
          const d = await pRes.json();
          setPaymentProviders(d.providers ?? []);
        }
        if (bnRes.ok) {
          const d = await bnRes.json();
          setBanners(d.banners ?? []);
        }
      } catch {
        // Non-critical storefront metadata
      }
    })();
  }, [refreshSettings, refreshCategories]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) {
      setProfile(null);
      return;
    }
    const res = await authFetch('/api/profile');
    if (res.ok) {
      const data = await res.json();
      setProfile(data.profile ?? null);
    }
  }, []);

  const refreshCart = useCallback(async () => {
    if (!auth.currentUser) return;
    const res = await authFetch('/api/cart');
    if (res.ok) {
      const data = await res.json();
      setAllCartRows(data.items ?? []);
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!auth.currentUser) {
      setWishlist([]);
      return;
    }
    const res = await authFetch('/api/wishlist');
    if (res.ok) {
      const data = await res.json();
      setWishlist(data.wishlist ?? []);
    }
  }, []);

  const refreshAddresses = useCallback(async () => {
    if (!auth.currentUser) {
      setSavedAddresses([]);
      return;
    }
    const res = await authFetch('/api/addresses');
    if (res.ok) {
      const data = await res.json();
      setSavedAddresses(data.addresses ?? []);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await refreshProfile();
          let guestItems: CartItem[] = [];
          try {
            const raw = localStorage.getItem(GUEST_CART_KEY);
            guestItems = raw ? (JSON.parse(raw) as CartItem[]) : [];
          } catch {
            guestItems = [];
          }

          if (guestItems.length > 0) {
            const syncRes = await authFetch('/api/cart/sync', {
              method: 'POST',
              body: JSON.stringify({
                items: guestItems.map((i) => ({
                  productId: i.productId,
                  variantLabel: i.variantLabel,
                  quantity: i.quantity,
                  savedForLater: Boolean(i.savedForLater),
                })),
              }),
            });
            if (syncRes.ok) {
              const data = await syncRes.json();
              setAllCartRows(data.items ?? []);
              localStorage.removeItem(GUEST_CART_KEY);
            }
          } else {
            await refreshCart();
          }

          await Promise.all([refreshWishlist(), refreshAddresses()]);
        } catch (error) {
          console.error('Auth state sync error:', error);
        }
      } else {
        setProfile(null);
        setWishlist([]);
        setSavedAddresses([]);
        try {
          const saved = localStorage.getItem(GUEST_CART_KEY);
          setAllCartRows(saved ? (JSON.parse(saved) as CartItem[]) : []);
        } catch {
          setAllCartRows([]);
        }
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, [refreshProfile, refreshCart, refreshWishlist, refreshAddresses]);

  const cart = allCartRows.filter((i) => !i.savedForLater);
  const savedForLater = allCartRows.filter((i) => Boolean(i.savedForLater));

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotalCents = cart.reduce(
    (acc, item) => acc + getEffectiveItemUnitPriceCents(item) * item.quantity,
    0,
  );

  useEffect(() => {
    if (!appliedCoupon) return;
    if (cartSubtotalCents <= 0) {
      setAppliedCoupon(null);
      localStorage.removeItem(APPLIED_COUPON_KEY);
      return;
    }

    let active = true;
    const revalidate = async () => {
      try {
        const res = await fetch('/api/coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: appliedCoupon.code, subtotalCents: cartSubtotalCents }),
        });
        if (!active) return;
        if (!res.ok) {
          setAppliedCoupon(null);
          localStorage.removeItem(APPLIED_COUPON_KEY);
        } else {
          const data = await res.json();
          const next = data.coupon as AppliedCoupon;
          setAppliedCoupon(next);
          localStorage.setItem(APPLIED_COUPON_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore transient network failures
      }
    };
    void revalidate();
    return () => {
      active = false;
    };
  }, [cartSubtotalCents, appliedCoupon?.code]);

  const applyCouponCode = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return { ok: false, error: 'Enter a promotional code.' };
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean, subtotalCents: cartSubtotalCents }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? 'Invalid coupon code.' };
      const nextCoupon = data.coupon as AppliedCoupon;
      setAppliedCoupon(nextCoupon);
      try {
        localStorage.setItem(APPLIED_COUPON_KEY, JSON.stringify(nextCoupon));
      } catch {
        // Ignore
      }
      return { ok: true, coupon: nextCoupon };
    } catch {
      return { ok: false, error: 'Unable to validate coupon.' };
    }
  };

  const removeCouponCode = () => {
    setAppliedCoupon(null);
    localStorage.removeItem(APPLIED_COUPON_KEY);
  };

  const persistGuestCart = (next: CartItem[]) => {
    setAllCartRows(next);
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const addToCart = async (product: Product, variantLabel: string, quantity = 1) => {
    if (product.stock <= 0) {
      notify('This item is currently out of stock.', 'error');
      return;
    }

    const minQty = Math.max(1, product.moq ?? 1);
    const effectiveQty = Math.max(quantity, minQty);

    const existing = cart.find(
      (item) => item.productId === product.id && item.variantLabel === variantLabel,
    );
    if (existing && existing.quantity >= product.stock) {
      notify(`Maximum available stock (${product.stock}) already in your bag.`, 'info');
      setCartOpen(true);
      return;
    }

    if (auth.currentUser) {
      try {
        const res = await authFetch('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId: product.id, variantLabel, quantity: effectiveQty }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error ?? 'Could not add item to bag.', 'error');
          return;
        }
        setAllCartRows(data.items ?? []);
        setCartOpen(true);
        notify(`Added ${product.name} to bag.`, 'success');
      } catch {
        notify('Unable to update bag right now.', 'error');
      }
      return;
    }

    let nextCart: CartItem[];
    if (existing) {
      nextCart = allCartRows.map((item) =>
        item.productId === product.id && item.variantLabel === variantLabel
          ? { ...item, savedForLater: false, quantity: Math.min(product.stock, item.quantity + effectiveQty) }
          : item,
      );
    } else {
      nextCart = [
        ...allCartRows,
        {
          id: Date.now(),
          productId: product.id,
          variantLabel,
          quantity: Math.min(product.stock, effectiveQty),
          savedForLater: false,
          name: product.name,
          slug: product.slug,
          priceCents: product.priceCents,
          flashSalePriceCents: product.flashSalePriceCents,
          flashSaleEndsAt: product.flashSaleEndsAt,
          moq: product.moq,
          tierPricing: product.tierPricing,
          stock: product.stock,
          images: product.images,
        },
      ];
    }
    persistGuestCart(nextCart);
    setCartOpen(true);
    notify(`Added ${product.name} to bag.`, 'success');
  };

  const updateCartQuantity = async (
    itemId: number,
    productId: number,
    variantLabel: string,
    quantity: number,
  ) => {
    if (auth.currentUser) {
      const res = await authFetch(`/api/cart/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      });
      const data = await res.json();
      if (res.ok) {
        setAllCartRows(data.items ?? []);
      } else {
        notify(data.error ?? 'Could not update quantity.', 'error');
      }
      return;
    }

    const next =
      quantity <= 0
        ? allCartRows.filter((i) => !(i.productId === productId && i.variantLabel === variantLabel))
        : allCartRows.map((i) =>
            i.productId === productId && i.variantLabel === variantLabel
              ? { ...i, quantity: Math.min(i.stock, quantity) }
              : i,
          );
    persistGuestCart(next);
  };

  const removeFromCart = async (itemId: number, productId: number, variantLabel: string) => {
    if (auth.currentUser) {
      const res = await authFetch(`/api/cart/items/${itemId}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        setAllCartRows(data.items ?? []);
        notify('Item removed from bag.', 'info');
      }
      return;
    }

    const next = allCartRows.filter(
      (i) => !(i.productId === productId && i.variantLabel === variantLabel),
    );
    persistGuestCart(next);
    notify('Item removed from bag.', 'info');
  };

  const toggleSaveForLater = async (item: CartItem) => {
    const nextSaved = !item.savedForLater;
    if (auth.currentUser) {
      const res = await authFetch(`/api/cart/items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ savedForLater: nextSaved }),
      });
      if (res.ok) {
        const data = await res.json();
        setAllCartRows(data.items ?? []);
        notify(nextSaved ? 'Moved to Saved for Later.' : 'Moved back to Shopping Bag.', 'info');
      }
      return;
    }
    const next = allCartRows.map((row) =>
      row.productId === item.productId && row.variantLabel === item.variantLabel
        ? { ...row, savedForLater: nextSaved }
        : row,
    );
    persistGuestCart(next);
    notify(nextSaved ? 'Moved to Saved for Later.' : 'Moved back to Shopping Bag.', 'info');
  };

  const clearLocalCart = () => {
    setAllCartRows((prev) => prev.filter((i) => i.savedForLater));
    setAppliedCoupon(null);
    localStorage.removeItem(GUEST_CART_KEY);
    localStorage.removeItem(APPLIED_COUPON_KEY);
  };

  const isWishlisted = (productId: number) => wishlist.some((w) => w.productId === productId);

  const toggleWishlist = async (product: Product, listName?: string) => {
    if (!auth.currentUser) {
      setAuthModalOpen(true);
      notify('Sign in to save items to your wishlist.', 'info');
      return;
    }
    try {
      const res = await authFetch('/api/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, listName }),
      });
      const data = await res.json();
      if (res.ok) {
        setWishlist(data.wishlist ?? []);
        notify(
          data.saved ? `Saved ${product.name} to wishlist.` : `Removed ${product.name} from wishlist.`,
          'success',
        );
      }
    } catch {
      notify('Unable to update wishlist.', 'error');
    }
  };

  const trackProductView = useCallback((product: Product) => {
    setRecentlyViewed((prev) => {
      const next = [product, ...prev.filter((p) => p.id !== product.id)].slice(0, 8);
      try {
        localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const toggleCompare = useCallback(
    (productId: number, productName?: string) => {
      setCompareIds((prev) => {
        let next: number[];
        if (prev.includes(productId)) {
          next = prev.filter((id) => id !== productId);
          notify(productName ? `Removed ${productName} from compare.` : 'Removed from compare.', 'info');
        } else {
          if (prev.length >= 4) {
            notify('You can compare up to 4 products side by side.', 'info');
            return prev;
          }
          next = [...prev, productId];
          notify(productName ? `Added ${productName} to compare (${next.length}/4).` : 'Added to compare.', 'success');
        }
        try {
          localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
    },
    [notify],
  );

  const clearCompare = useCallback(() => {
    setCompareIds([]);
    localStorage.removeItem(COMPARE_KEY);
  }, []);

  const recordSearchQuery = useCallback((query: string) => {
    const clean = query.trim();
    if (clean.length < 2) return;
    setSearchHistory((prev) => {
      const next = [clean, ...prev.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const clearSearchHistory = useCallback(() => {
    setSearchHistory([]);
    localStorage.removeItem(SEARCH_HISTORY_KEY);
  }, []);

  const signOutUser = async () => {
    await logOut();
    setProfile(null);
    setWishlist([]);
    setSavedAddresses([]);
    setAllCartRows([]);
    notify('Signed out of your account.', 'info');
    if (route.startsWith('/admin') || route.startsWith('/account') || route.startsWith('/vendor')) {
      navigate('/');
    }
  };

  const cartDiscountCents = appliedCoupon?.discountCents ?? 0;
  const discountedSubtotal = Math.max(0, cartSubtotalCents - cartDiscountCents);
  const freeThreshold = settings.freeShippingThresholdCents || 25000;
  const cartShippingCents =
    cart.length === 0 ? 0 : discountedSubtotal >= freeThreshold ? 0 : settings.flatShippingCents || 1800;
  const taxRateBps = settings.taxRateBps ?? 0;
  const cartTaxCents = taxRateBps > 0 ? Math.round((discountedSubtotal * taxRateBps) / 10000) : 0;
  const cartTotalCents = discountedSubtotal + cartShippingCents + cartTaxCents;
  const hasOutOfStockInCart = cart.some((item) => item.stock <= 0 || item.quantity > item.stock);

  const formatMoney = useCallback(
    (cents: number) => formatCurrencyCents(cents, currency, settings.currencySymbol || '$'),
    [currency, settings.currencySymbol],
  );

  return (
    <StoreContext.Provider
      value={{
        route,
        navigate,
        firebaseUser,
        authLoading,
        profile,
        refreshProfile,
        signOutUser,
        settings,
        paymentGatewayMode,
        refreshSettings,
        categories,
        refreshCategories,
        brands,
        shippingZones,
        paymentProviders,
        banners,
        cart,
        savedForLater,
        cartCount,
        cartSubtotalCents,
        appliedCoupon,
        cartDiscountCents,
        cartShippingCents,
        cartTaxCents,
        cartTotalCents,
        hasOutOfStockInCart,
        applyCouponCode,
        removeCouponCode,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        toggleSaveForLater,
        clearLocalCart,
        refreshCart,
        wishlist,
        isWishlisted,
        toggleWishlist,
        savedAddresses,
        refreshAddresses,
        recentlyViewed,
        trackProductView,
        compareIds,
        toggleCompare,
        clearCompare,
        searchHistory,
        recordSearchQuery,
        clearSearchHistory,
        theme,
        toggleTheme,
        language,
        setLanguage,
        currency,
        setCurrency,
        shoppingMode,
        setShoppingMode,
        t,
        authModalOpen,
        setAuthModalOpen,
        toasts,
        notify,
        formatMoney,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
