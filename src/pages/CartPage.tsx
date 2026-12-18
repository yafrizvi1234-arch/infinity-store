import { useMemo, useState } from 'react';
import { Bookmark, Heart, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { getEffectiveItemUnitPriceCents, useStore } from '../context/StoreContext.tsx';
import { ProductImage } from '../components/ProductImage.tsx';

export function CartPage({ mode = 'cart' }: { mode?: 'cart' | 'wishlist' }) {
  const {
    cart,
    savedForLater,
    wishlist,
    toggleWishlist,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    toggleSaveForLater,
    cartSubtotalCents,
    cartDiscountCents,
    cartShippingCents,
    cartTotalCents,
    appliedCoupon,
    applyCouponCode,
    removeCouponCode,
    hasOutOfStockInCart,
    navigate,
    formatMoney,
    t,
  } = useStore();

  const [couponCode, setCouponCode] = useState('');
  const [couponFeedback, setCouponFeedback] = useState('');
  const [activeList, setActiveList] = useState<string>('All');

  const wishlistGroups = useMemo(() => {
    const names = Array.from(new Set(wishlist.map((w) => w.listName || 'Saved Items')));
    return ['All', ...names];
  }, [wishlist]);

  const filteredWishlist =
    activeList === 'All'
      ? wishlist
      : wishlist.filter((w) => (w.listName || 'Saved Items') === activeList);

  if (mode === 'wishlist') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
              Saved Wishlist ({wishlist.length})
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Organize curated hardware, gifts, and future studio upgrades.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {wishlistGroups.map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setActiveList(group)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border ${
                  activeList === group
                    ? 'bg-slate-950 text-white border-slate-950 dark:bg-blue-600 dark:border-blue-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {group}
              </button>
            ))}
          </div>
        </div>

        {filteredWishlist.length === 0 ? (
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center bg-slate-50 dark:bg-slate-900">
            <Heart className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="font-display text-base font-semibold text-slate-950 dark:text-white">
              No saved wishlist items yet
            </p>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="mt-5 px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
            >
              Browse Catalog
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredWishlist.map((item) => (
              <div
                key={item.id}
                className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 flex flex-col"
              >
                <a
                  href={`/product/${item.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/product/${item.slug}`);
                  }}
                >
                  <ProductImage src={item.images?.[0]} alt={item.name} aspectClass="aspect-[4/3]" />
                </a>
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-mono text-blue-600">{item.listName || 'Saved Items'}</p>
                    <p className="font-display text-sm font-semibold text-slate-950 dark:text-white mt-0.5">
                      {item.name}
                    </p>
                    <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-200 mt-1 tabular-nums">
                      {formatMoney(item.priceCents)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={item.stock <= 0}
                      onClick={() =>
                        addToCart(
                          {
                            id: item.productId,
                            categoryId: null,
                            name: item.name,
                            slug: item.slug,
                            sku: '',
                            shortDescription: item.shortDescription,
                            description: '',
                            priceCents: item.priceCents,
                            compareAtPriceCents: null,
                            stock: item.stock,
                            images: item.images,
                            variants: [],
                            specs: [],
                            isFeatured: false,
                            isNewArrival: false,
                            isBestSeller: false,
                            ratingAvg: '0',
                            reviewCount: 0,
                            isDemo: false,
                          },
                          'Standard',
                          1,
                        )
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-600 disabled:opacity-40"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>{item.stock > 0 ? 'Add to Bag' : 'Out of Stock'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        toggleWishlist({ id: item.productId, name: item.name } as never)
                      }
                      className="py-2 px-3 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:text-red-600 rounded-lg"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
            Shopping Bag ({cart.reduce((s, i) => s + i.quantity, 0)})
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Review items, apply promo codes, or save objects for later.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="text-xs font-medium text-blue-600 hover:underline"
        >
          Continue Shopping
        </button>
      </div>

      {cart.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center bg-slate-50 dark:bg-slate-900">
          <ShoppingBag className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="font-display text-base font-semibold text-slate-950 dark:text-white">
            Your shopping bag is currently empty
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-5 px-6 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
          >
            {t('exploreCollection')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 px-6">
            {cart.map((item) => {
              const unitCents = getEffectiveItemUnitPriceCents(item);
              return (
                <div
                  key={`${item.id}-${item.productId}-${item.variantLabel}`}
                  className="py-5 flex flex-col sm:flex-row sm:items-center gap-4"
                >
                  <div className="w-24 shrink-0 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    <ProductImage src={item.images?.[0]} alt={item.name} aspectClass="aspect-[4/3]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <a
                      href={`/product/${item.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(`/product/${item.slug}`);
                      }}
                      className="text-sm font-semibold text-slate-950 dark:text-white hover:text-blue-600"
                    >
                      {item.name}
                    </a>
                    <p className="text-xs text-slate-500 mt-0.5">{item.variantLabel}</p>
                    <p className="font-mono text-xs text-slate-700 dark:text-slate-300 mt-1">
                      {formatMoney(unitCents)} each
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg">
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.id, item.productId, item.variantLabel, item.quantity - 1)
                        }
                        className="p-2 text-slate-600 dark:text-slate-300"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-mono font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.stock}
                        onClick={() =>
                          updateCartQuantity(item.id, item.productId, item.variantLabel, item.quantity + 1)
                        }
                        className="p-2 text-slate-600 dark:text-slate-300 disabled:opacity-30"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-950 dark:text-white w-24 text-right">
                      {formatMoney(unitCents * item.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSaveForLater(item)}
                      title="Save for later"
                      className="p-2 text-slate-400 hover:text-blue-600"
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id, item.productId, item.variantLabel)}
                      title="Remove item"
                      className="p-2 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-4">
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-900 p-6 space-y-5 sticky top-24">
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">Summary</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Promo code"
                  className="flex-1 px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await applyCouponCode(couponCode);
                    setCouponFeedback(
                      res.ok
                        ? `Applied ${res.coupon?.code}`
                        : res.error ?? 'Invalid coupon.',
                    );
                    if (res.ok) setCouponCode('');
                  }}
                  className="px-4 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  Apply
                </button>
              </div>
              {couponFeedback && <p className="text-xs text-blue-600">{couponFeedback}</p>}
              {appliedCoupon && (
                <div className="flex items-center justify-between text-xs text-blue-600">
                  <span className="font-mono">{appliedCoupon.code}</span>
                  <button type="button" onClick={removeCouponCode} className="underline">
                    Remove
                  </button>
                </div>
              )}

              <div className="space-y-2 text-sm pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>{t('subtotal')}</span>
                  <span className="font-mono">{formatMoney(cartSubtotalCents)}</span>
                </div>
                {cartDiscountCents > 0 && (
                  <div className="flex justify-between text-blue-600">
                    <span>{t('discount')}</span>
                    <span className="font-mono">-{formatMoney(cartDiscountCents)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>{t('shipping')}</span>
                  <span className="font-mono">
                    {cartShippingCents === 0 ? t('complimentary') : formatMoney(cartShippingCents)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-slate-950 dark:text-white pt-3 border-t border-slate-200 dark:border-slate-800">
                  <span>{t('total')}</span>
                  <span className="font-mono">{formatMoney(cartTotalCents)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={hasOutOfStockInCart}
                onClick={() => navigate('/checkout')}
                className="w-full py-3.5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg disabled:opacity-40"
              >
                {t('checkout')}
              </button>
            </div>
          </div>
        </div>
      )}

      {savedForLater.length > 0 && (
        <section className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            {t('savedForLater')} ({savedForLater.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {savedForLater.map((item) => (
              <div
                key={`saved-${item.id}-${item.productId}-${item.variantLabel}`}
                className="p-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-950 dark:text-white truncate">{item.name}</p>
                  <p className="text-[11px] font-mono text-slate-500">{formatMoney(item.priceCents)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSaveForLater(item)}
                  className="px-3 py-1.5 bg-slate-950 dark:bg-blue-600 text-white text-[11px] font-medium rounded-md shrink-0"
                >
                  Move to Bag
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
