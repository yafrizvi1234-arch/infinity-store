import { useState } from 'react';
import { AlertCircle, ArrowRight, Bookmark, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { getEffectiveItemUnitPriceCents, useStore } from '../context/StoreContext.tsx';
import { ProductImage } from './ProductImage.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

export function CartDrawer() {
  const {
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
    updateCartQuantity,
    removeFromCart,
    toggleSaveForLater,
    settings,
    navigate,
    formatMoney,
    t,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const [couponError, setCouponError] = useState(false);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<{
    id: number;
    productId: number;
    variantLabel: string;
    name: string;
  } | null>(null);

  if (!cartOpen) return null;

  const freeThreshold = settings.freeShippingThresholdCents || 25000;
  const discountedSubtotal = Math.max(0, cartSubtotalCents - cartDiscountCents);
  const remainingForFree = Math.max(0, freeThreshold - discountedSubtotal);
  const progressPct = Math.min(100, Math.round((discountedSubtotal / freeThreshold) * 100));

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponMessage('');
    setCouponError(false);
    if (!couponInput.trim()) return;
    setApplyingCoupon(true);
    const res = await applyCouponCode(couponInput);
    setApplyingCoupon(false);
    if (!res.ok) {
      setCouponError(true);
      setCouponMessage(res.error ?? 'Invalid coupon code.');
    } else if (res.coupon) {
      setCouponError(false);
      setCouponMessage(`Applied ${res.coupon.code} (-${formatMoney(res.coupon.discountCents)})`);
      setCouponInput('');
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity"
        onClick={() => setCartOpen(false)}
      />

      <aside className="relative w-full max-w-md bg-white dark:bg-slate-950 h-full shadow-2xl flex flex-col z-10 border-l border-slate-200 dark:border-slate-800">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-slate-950 dark:text-white" />
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              Shopping Bag <span className="font-mono text-sm text-slate-500 tabular-nums">({cartCount})</span>
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/cart');
                }}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Full View
              </button>
            )}
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              aria-label="Close bag"
              className="p-2 text-slate-500 hover:text-slate-950 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Free Shipping Meter */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-700 dark:text-slate-300 mb-2">
            {remainingForFree === 0
              ? 'Complimentary express shipping unlocked.'
              : `Add ${formatMoney(remainingForFree)} more for complimentary express shipping.`}
          </p>
          <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Items + Saved for Later */}
        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-slate-100 dark:divide-slate-800">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-3 stroke-[1.5]" />
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">Your bag is empty</p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                Explore precision audio, horology, lighting, and carry essentials.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/shop');
                }}
                className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 rounded-lg transition-colors"
              >
                Explore Catalog
              </button>
            </div>
          ) : (
            cart.map((item) => {
              const outOfStock = item.stock <= 0;
              const exceedsStock = item.stock > 0 && item.quantity > item.stock;
              const unitCents = getEffectiveItemUnitPriceCents(item);
              return (
                <div key={`${item.id}-${item.productId}-${item.variantLabel}`} className="py-4 flex gap-4">
                  <div className="w-20 shrink-0 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                    <ProductImage src={item.images?.[0]} alt={item.name} aspectClass="aspect-square" />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <a
                          href={`/product/${item.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            setCartOpen(false);
                            navigate(`/product/${item.slug}`);
                          }}
                          className="text-sm font-semibold text-slate-950 dark:text-white hover:text-blue-600 transition-colors line-clamp-1"
                        >
                          {item.name}
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingRemove({
                              id: item.id,
                              productId: item.productId,
                              variantLabel: item.variantLabel,
                              name: item.name,
                            })
                          }
                          aria-label={`Remove ${item.name}`}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{item.variantLabel}</p>
                      {(outOfStock || exceedsStock) && (
                        <p className="text-[11px] font-medium text-red-600 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>
                            {outOfStock
                              ? 'Currently out of stock — remove item to proceed'
                              : `Only ${item.stock} available in stock`}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between mt-3">
                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900">
                          <button
                            type="button"
                            onClick={() => {
                              if (item.quantity <= 1) {
                                setPendingRemove({
                                  id: item.id,
                                  productId: item.productId,
                                  variantLabel: item.variantLabel,
                                  name: item.name,
                                });
                              } else {
                                void updateCartQuantity(
                                  item.id,
                                  item.productId,
                                  item.variantLabel,
                                  item.quantity - 1,
                                );
                              }
                            }}
                            aria-label="Decrease quantity"
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-mono font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={outOfStock || item.quantity >= item.stock}
                            onClick={() =>
                              updateCartQuantity(item.id, item.productId, item.variantLabel, item.quantity + 1)
                            }
                            aria-label="Increase quantity"
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white disabled:opacity-30"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleSaveForLater(item)}
                          title="Save for later"
                          className="text-[11px] text-slate-500 hover:text-blue-600 inline-flex items-center gap-1"
                        >
                          <Bookmark className="w-3 h-3" />
                          <span>Save</span>
                        </button>
                      </div>

                      <span className="font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                        {formatMoney(unitCents * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {savedForLater.length > 0 && (
            <div className="pt-5 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t('savedForLater')} ({savedForLater.length})
              </p>
              {savedForLater.map((item) => (
                <div
                  key={`saved-${item.id}-${item.productId}-${item.variantLabel}`}
                  className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <div className="w-12 shrink-0 rounded overflow-hidden">
                    <ProductImage src={item.images?.[0]} alt={item.name} aspectClass="aspect-square" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-950 dark:text-white truncate">{item.name}</p>
                    <p className="font-mono text-xs text-slate-500">{formatMoney(item.priceCents)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSaveForLater(item)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded hover:border-blue-600"
                  >
                    Move to Bag
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-4">
            <form onSubmit={handleApplyCoupon} className="space-y-1.5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Promo code (e.g. INFINITY10)"
                    className="w-full pl-8 pr-3 py-1.5 text-xs font-mono uppercase bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={applyingCoupon}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 hover:border-slate-950 text-slate-900 dark:text-white rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {applyingCoupon ? '...' : 'Apply'}
                </button>
              </div>
              {couponMessage && (
                <p className={`text-[11px] ${couponError ? 'text-red-600' : 'text-blue-600 font-medium'}`}>
                  {couponMessage}
                </p>
              )}
              {appliedCoupon && (
                <div className="flex items-center justify-between text-[11px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 rounded-md px-2.5 py-1">
                  <span className="font-mono font-semibold">{appliedCoupon.code} applied</span>
                  <button
                    type="button"
                    onClick={() => {
                      removeCouponCode();
                      setCouponMessage('');
                    }}
                    className="text-slate-500 hover:text-slate-950 dark:hover:text-white underline"
                  >
                    Remove
                  </button>
                </div>
              )}
            </form>

            <div className="space-y-1.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>{t('subtotal')}</span>
                <span className="font-mono tabular-nums">{formatMoney(cartSubtotalCents)}</span>
              </div>
              {cartDiscountCents > 0 && (
                <div className="flex items-center justify-between text-blue-600 font-medium">
                  <span>{t('discount')} ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">-{formatMoney(cartDiscountCents)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>{t('shipping')}</span>
                <span className="font-mono tabular-nums">
                  {cartShippingCents === 0 ? t('complimentary') : formatMoney(cartShippingCents)}
                </span>
              </div>
              {cartTaxCents > 0 && (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>{t('tax')}</span>
                  <span className="font-mono tabular-nums">{formatMoney(cartTaxCents)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm font-bold text-slate-950 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
                <span>{t('total')}</span>
                <span className="font-mono text-base tabular-nums">{formatMoney(cartTotalCents)}</span>
              </div>
            </div>

            {hasOutOfStockInCart && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                Adjust or remove out-of-stock items before proceeding to checkout.
              </p>
            )}

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={hasOutOfStockInCart}
                onClick={() => {
                  setCartOpen(false);
                  navigate('/checkout');
                }}
                className="w-full py-3 px-5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>{t('checkout')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="w-full py-2.5 px-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-700 dark:text-slate-200 text-sm font-medium rounded-lg transition-colors"
              >
                {t('continueShopping')}
              </button>
            </div>
          </div>
        )}
      </aside>

      <ConfirmDialog
        open={Boolean(pendingRemove)}
        title="Remove Item from Bag"
        description={
          pendingRemove
            ? `Remove "${pendingRemove.name}" (${pendingRemove.variantLabel}) from your shopping bag?`
            : ''
        }
        confirmLabel="Remove Item"
        onCancel={() => setPendingRemove(null)}
        onConfirm={async () => {
          if (!pendingRemove) return;
          const target = pendingRemove;
          setPendingRemove(null);
          await removeFromCart(target.id, target.productId, target.variantLabel);
        }}
      />
    </div>
  );
}
