import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Gift,
  Globe,
  Lock,
  MapPin,
  Printer,
  ShieldCheck,
  Smartphone,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';
import { getEffectiveItemUnitPriceCents, useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { Order, PaymentProviderStatus, SavedAddress } from '../types/store.ts';
import { ProductImage } from '../components/ProductImage.tsx';
import { InvoiceModal } from '../components/InvoiceModal.tsx';

type PaymentChoice = PaymentProviderStatus['id'];

export function CheckoutPage() {
  const {
    cart,
    cartSubtotalCents,
    appliedCoupon,
    cartDiscountCents,
    hasOutOfStockInCart,
    applyCouponCode,
    removeCouponCode,
    clearLocalCart,
    refreshCart,
    savedAddresses,
    refreshAddresses,
    shippingZones,
    paymentProviders,
    firebaseUser,
    profile,
    refreshProfile,
    settings,
    paymentGatewayMode,
    setAuthModalOpen,
    navigate,
    notify,
    formatMoney,
  } = useStore();

  const [checkoutLayout, setCheckoutLayout] = useState<'one_page' | 'multi_step'>('one_page');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [checkoutAsGuest, setCheckoutAsGuest] = useState(false);

  const [selectedAddressId, setSelectedAddressId] = useState<number | 'custom'>('custom');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');
  const [shippingCountry, setShippingCountry] = useState('United States');
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [saveAddressBook, setSaveAddressBook] = useState(false);
  const [addressLabel, setAddressLabel] = useState('Home');

  const [paymentMethod, setPaymentMethod] = useState<PaymentChoice>('cod');
  const [paymentSenderNumber, setPaymentSenderNumber] = useState('');
  const [paymentTrxId, setPaymentTrxId] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState('');
  const [couponError, setCouponError] = useState(false);

  const [giftCardInput, setGiftCardInput] = useState('');
  const [appliedGiftCard, setAppliedGiftCard] = useState<{ code: string; balanceCents: number } | null>(null);
  const [giftCardMsg, setGiftCardMsg] = useState('');
  const [useStoreCredit, setUseStoreCredit] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  const createIdempotencyKey = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `ord_${crypto.randomUUID()}`
      : `ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const [idempotencyKey, setIdempotencyKey] = useState<string>(createIdempotencyKey);

  const checkoutFingerprint = JSON.stringify({
    items: cart.map((c) => [c.productId, c.variantLabel, c.quantity]),
    coupon: appliedCoupon?.code ?? '',
    giftCard: appliedGiftCard?.code ?? '',
    useStoreCredit,
    zone: selectedZoneId,
    paymentMethod,
  });

  useEffect(() => {
    setIdempotencyKey(createIdempotencyKey());
  }, [checkoutFingerprint]);

  const guestAllowed = settings.guestCheckoutEnabled !== false;

  const applySavedAddress = (addr: SavedAddress) => {
    setSelectedAddressId(addr.id);
    setCustomerName(addr.fullName);
    setCustomerPhone(addr.phone);
    setShippingAddress(addr.address);
    setShippingCity(addr.city);
    setShippingPostalCode(addr.postalCode);
    setShippingCountry(addr.country);
  };

  useEffect(() => {
    if (shippingZones.length > 0 && selectedZoneId === null) {
      setSelectedZoneId(shippingZones[0].id);
    }
  }, [shippingZones, selectedZoneId]);

  useEffect(() => {
    if (firebaseUser) {
      setCheckoutAsGuest(false);
    }
    if (profile) {
      setCustomerEmail((prev) => prev || profile.email || '');
    }
    if (savedAddresses.length > 0 && !shippingAddress) {
      const def = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
      applySavedAddress(def);
    } else if (profile && !shippingAddress) {
      setCustomerName((prev) => prev || profile.fullName || '');
      setCustomerPhone((prev) => prev || profile.phone || '');
      setShippingAddress((prev) => prev || profile.address || '');
      setShippingCity((prev) => prev || profile.city || '');
      setShippingPostalCode((prev) => prev || profile.postalCode || '');
      setShippingCountry((prev) => prev || profile.country || 'United States');
    }
  }, [firebaseUser, profile, savedAddresses]);

  const activeZone = shippingZones.find((z) => z.id === selectedZoneId) ?? null;
  const taxableBase = Math.max(0, cartSubtotalCents - cartDiscountCents);
  const computedShippingCents = (() => {
    if (cartSubtotalCents === 0) return 0;
    if (activeZone) {
      return taxableBase >= activeZone.freeThresholdCents ? 0 : activeZone.flatRateCents;
    }
    return taxableBase >= settings.freeShippingThresholdCents ? 0 : settings.flatShippingCents;
  })();

  const taxBps = activeZone?.taxRateBps || settings.taxRateBps || 0;
  const computedTaxCents = taxBps > 0 ? Math.round((taxableBase * taxBps) / 10000) : 0;

  const grossAfterCredits = Math.max(
    0,
    cartSubtotalCents - cartDiscountCents + computedTaxCents + computedShippingCents,
  );
  const giftCardAppliedCents = appliedGiftCard
    ? Math.min(appliedGiftCard.balanceCents, grossAfterCredits)
    : 0;
  const remainingAfterGift = Math.max(0, grossAfterCredits - giftCardAppliedCents);
  const storeCreditAppliedCents =
    useStoreCredit && profile?.storeCreditCents
      ? Math.min(profile.storeCreditCents, remainingAfterGift)
      : 0;
  const finalTotalCents = Math.max(0, remainingAfterGift - storeCreditAppliedCents);

  const selectedExternalGateway = paymentProviders.find(
    (p) => p.id === paymentMethod && p.category === 'card_gateway',
  );

  const handleApplyCoupon = async () => {
    setCouponMsg('');
    setCouponError(false);
    if (!couponInput.trim()) return;
    const res = await applyCouponCode(couponInput);
    if (!res.ok) {
      setCouponError(true);
      setCouponMsg(res.error ?? 'Invalid coupon code.');
    } else if (res.coupon) {
      setCouponError(false);
      setCouponMsg(`Applied ${res.coupon.code} (-${formatMoney(res.coupon.discountCents)})`);
      setCouponInput('');
    }
  };

  const handleApplyGiftCard = async () => {
    setGiftCardMsg('');
    if (!giftCardInput.trim()) return;
    try {
      const res = await fetch('/api/gift-cards/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: giftCardInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGiftCardMsg(data.error ?? 'Invalid gift card.');
      } else {
        setAppliedGiftCard(data.giftCard);
        setGiftCardMsg(`Gift card active: ${formatMoney(data.giftCard.balanceCents)} balance`);
        setGiftCardInput('');
      }
    } catch {
      setGiftCardMsg('Unable to validate gift card right now.');
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const usingGuestFlow = !firebaseUser;
    if (usingGuestFlow && (!guestAllowed || !checkoutAsGuest)) {
      setAuthModalOpen(true);
      notify('Sign in or switch to Guest Checkout to continue.', 'info');
      return;
    }

    if (hasOutOfStockInCart) {
      setErrorMsg('One or more items in your bag exceed available stock. Adjust your bag before ordering.');
      return;
    }

    if (
      !customerName.trim() ||
      !customerEmail.trim() ||
      !customerPhone.trim() ||
      !shippingAddress.trim() ||
      !shippingCity.trim() ||
      !shippingPostalCode.trim() ||
      !shippingCountry.trim()
    ) {
      setErrorMsg('Please complete all required delivery fields.');
      return;
    }

    if (selectedExternalGateway && !selectedExternalGateway.isConfigured) {
      setErrorMsg(
        `${selectedExternalGateway.name} requires server environment credentials (${selectedExternalGateway.missingEnvVars.join(', ')}) before live card charges can proceed. Select COD, bKash, Nagad, Store Credit, or Demo Card Checkout.`,
      );
      return;
    }

    if (
      (paymentMethod === 'bkash' || paymentMethod === 'nagad') &&
      (!paymentSenderNumber.trim() || paymentTrxId.trim().length < 5)
    ) {
      setErrorMsg(
        `Enter your ${paymentMethod === 'bkash' ? 'bKash' : 'Nagad'} sender number and valid Transaction ID (TrxID).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      if (firebaseUser && saveAddressBook && selectedAddressId === 'custom') {
        try {
          await authFetch('/api/addresses', {
            method: 'POST',
            body: JSON.stringify({
              label: addressLabel.trim() || 'Home',
              fullName: customerName.trim(),
              phone: customerPhone.trim(),
              address: shippingAddress.trim(),
              city: shippingCity.trim(),
              postalCode: shippingPostalCode.trim(),
              country: shippingCountry.trim(),
              isDefault: savedAddresses.length === 0,
            }),
          });
          await refreshAddresses();
        } catch {
          // Non-blocking
        }
      }

      const payload = {
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        shippingCity: shippingCity.trim(),
        shippingPostalCode: shippingPostalCode.trim(),
        shippingCountry: shippingCountry.trim(),
        shippingZoneId: activeZone?.id ?? null,
        shippingMethod: activeZone ? `${activeZone.name} (${activeZone.estimatedDays})` : 'Express Courier',
        paymentMethod,
        paymentSenderNumber: paymentSenderNumber.trim(),
        paymentTrxId: paymentTrxId.trim().toUpperCase(),
        couponCode: appliedCoupon?.code ?? '',
        giftCardCode: appliedGiftCard?.code ?? '',
        useStoreCredit: Boolean(firebaseUser && useStoreCredit),
        idempotencyKey,
        items: cart.map((item) => ({
          productId: item.productId,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
        })),
      };

      const res = firebaseUser
        ? await authFetch('/api/orders', { method: 'POST', body: JSON.stringify(payload) })
        : await fetch('/api/orders/guest', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Order submission failed.');
        return;
      }
      setConfirmedOrder(data.order);
      setIdempotencyKey(createIdempotencyKey());
      clearLocalCart();
      if (firebaseUser) {
        await Promise.all([refreshCart(), refreshProfile()]);
      }
      notify(`Order ${data.order.orderNumber} confirmed.`, 'success');
    } catch {
      setErrorMsg('Network error while placing your order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-8 sm:p-10 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <CheckCircle2 className="w-8 h-8 text-blue-600 shrink-0" />
              <div>
                <p className="text-xs font-mono text-blue-600 font-semibold">{confirmedOrder.orderNumber}</p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white mt-1">
                  Order Confirmed —{' '}
                  {confirmedOrder.status === 'confirmed' ? 'Payment Verified' : 'Pending Fulfillment'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {confirmedOrder.trackingNote}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setInvoiceOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium hover:border-slate-950 dark:hover:border-white shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Invoice</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
            <div>
              <p className="text-slate-500">Deliver To</p>
              <p className="font-semibold text-slate-950 dark:text-white mt-0.5">{confirmedOrder.customerName}</p>
              <p className="text-slate-600 dark:text-slate-300">
                {confirmedOrder.shippingAddress}, {confirmedOrder.shippingCity}{' '}
                {confirmedOrder.shippingPostalCode}, {confirmedOrder.shippingCountry}
              </p>
              {confirmedOrder.shippingMethod && (
                <p className="text-blue-600 mt-1">{confirmedOrder.shippingMethod}</p>
              )}
            </div>
            <div>
              <p className="text-slate-500">Payment Method & Status</p>
              <p className="font-semibold text-slate-950 dark:text-white mt-0.5 uppercase">
                {confirmedOrder.paymentMethod.replace('_', ' ')}
              </p>
              <p className="font-mono text-slate-600 dark:text-slate-300 mt-0.5">
                {confirmedOrder.paymentStatus}
                {confirmedOrder.paymentTrxId ? ` · TrxID: ${confirmedOrder.paymentTrxId}` : ''}
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
            {(confirmedOrder.items ?? []).map((item, idx) => (
              <div key={idx} className="py-3.5 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-medium text-slate-950 dark:text-white">{item.productName}</p>
                  <p className="text-xs text-slate-500">
                    {item.variantLabel} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-mono font-medium text-slate-950 dark:text-white tabular-nums">
                  {formatMoney(item.lineTotalCents)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(confirmedOrder.subtotalCents)}</span>
            </div>
            {confirmedOrder.discountCents > 0 && (
              <div className="flex justify-between text-blue-600">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatMoney(confirmedOrder.discountCents)}</span>
              </div>
            )}
            {(confirmedOrder.taxCents ?? 0) > 0 && (
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Tax</span>
                <span className="font-mono tabular-nums">{formatMoney(confirmedOrder.taxCents ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Shipping</span>
              <span className="font-mono tabular-nums">
                {confirmedOrder.shippingCents === 0 ? 'Free' : formatMoney(confirmedOrder.shippingCents)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-slate-950 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatMoney(confirmedOrder.totalCents)}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(`/track?order=${confirmedOrder.orderNumber}`)}
              className="px-5 py-2.5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors"
            >
              Track Order Status
            </button>
            {firebaseUser && (
              <button
                type="button"
                onClick={() => navigate('/account')}
                className="px-5 py-2.5 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-slate-950 text-sm font-medium rounded-lg transition-colors"
              >
                View Order History
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white text-sm font-medium"
            >
              Continue Shopping
            </button>
          </div>
        </div>

        {invoiceOpen && <InvoiceModal order={confirmedOrder} onClose={() => setInvoiceOpen(false)} />}
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Your checkout bag is empty
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
          Add precision objects to your bag before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-6 py-3 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors"
        >
          Browse Catalog
        </button>
      </div>
    );
  }

  const showStep1 = checkoutLayout === 'one_page' || step === 1;
  const showStep2 = checkoutLayout === 'one_page' || step === 2;
  const showStep3 = checkoutLayout === 'one_page' || step === 3;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="mb-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
            Checkout
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Server-verified pricing, atomic inventory lock, shipping zones, and encrypted tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-900 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setCheckoutLayout('one_page')}
              className={`px-3 py-1.5 rounded-md font-medium ${
                checkoutLayout === 'one_page'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              One-Page
            </button>
            <button
              type="button"
              onClick={() => {
                setCheckoutLayout('multi_step');
                setStep(1);
              }}
              className={`px-3 py-1.5 rounded-md font-medium ${
                checkoutLayout === 'multi_step'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Step-by-Step
            </button>
          </div>

          {!firebaseUser && (
            <div className="flex items-center gap-2">
              {guestAllowed && (
                <button
                  type="button"
                  onClick={() => setCheckoutAsGuest((prev) => !prev)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg border ${
                    checkoutAsGuest
                      ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {checkoutAsGuest ? 'Guest Checkout Active' : 'Continue as Guest'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            </div>
          )}
        </div>
      </div>

      {checkoutLayout === 'multi_step' && (
        <div className="mb-8 grid grid-cols-3 gap-3 max-w-2xl">
          {[
            { num: 1 as const, label: '1. Delivery & Region' },
            { num: 2 as const, label: '2. Payment Method' },
            { num: 3 as const, label: '3. Review & Confirm' },
          ].map((st) => (
            <button
              key={st.num}
              type="button"
              onClick={() => setStep(st.num)}
              className={`py-2.5 px-3 rounded-xl text-xs font-medium border text-left transition-colors ${
                step === st.num
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Delivery & Payment */}
        <div className="lg:col-span-7 space-y-8">
          {showStep1 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 bg-white dark:bg-slate-900 space-y-5">
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                1. Delivery Information & Shipping Zone
              </h2>

              {firebaseUser && savedAddresses.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Select Saved Delivery Address
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => applySavedAddress(addr)}
                        className={`text-left p-3 rounded-xl border transition-colors ${
                          selectedAddressId === addr.id
                            ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-950 dark:text-white">
                            <MapPin className="w-3.5 h-3.5 text-blue-600" />
                            <span>{addr.label}</span>
                          </span>
                          {addr.isDefault && (
                            <span className="text-[10px] font-medium text-blue-700 dark:text-blue-400">Default</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 truncate">{addr.fullName}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {addr.address}, {addr.city}
                        </p>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAddressId('custom');
                        setShippingAddress('');
                        setShippingCity('');
                        setShippingPostalCode('');
                      }}
                      className={`text-left p-3 rounded-xl border transition-colors flex items-center justify-center text-xs font-medium ${
                        selectedAddressId === 'custom'
                          ? 'border-slate-950 dark:border-blue-600 bg-slate-50 dark:bg-slate-800 text-slate-950 dark:text-white'
                          : 'border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      + Enter a Different Address
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+1 415 555 0194"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="742 Evergreen Terrace, Suite 4B"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={shippingCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    placeholder="San Francisco"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Postal Code
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingPostalCode}
                    onChange={(e) => setShippingPostalCode(e.target.value)}
                    placeholder="94107"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Country</label>
                  <input
                    type="text"
                    required
                    value={shippingCountry}
                    onChange={(e) => setShippingCountry(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>

                {shippingZones.length > 0 && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Shipping Zone & Tax Region
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {shippingZones.map((zone) => {
                        const isFree = taxableBase >= zone.freeThresholdCents;
                        return (
                          <button
                            key={zone.id}
                            type="button"
                            onClick={() => setSelectedZoneId(zone.id)}
                            className={`text-left p-3 rounded-xl border transition-colors ${
                              selectedZoneId === zone.id
                                ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
                                : 'border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-950 dark:text-white">
                              <span>{zone.name}</span>
                              <span className="font-mono">
                                {isFree ? 'Free' : formatMoney(zone.flatRateCents)}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              ETA: {zone.estimatedDays}
                              {zone.taxRateBps > 0 ? ` · ${(zone.taxRateBps / 100).toFixed(1)}% regional tax` : ''}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {firebaseUser && selectedAddressId === 'custom' && (
                  <div className="sm:col-span-2 pt-2 flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={saveAddressBook}
                        onChange={(e) => setSaveAddressBook(e.target.checked)}
                        className="accent-blue-600"
                      />
                      <span>Save this address to my address book</span>
                    </label>
                    {saveAddressBook && (
                      <input
                        type="text"
                        value={addressLabel}
                        onChange={(e) => setAddressLabel(e.target.value)}
                        placeholder="Label (Home, Office)"
                        className="px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded-md w-36 bg-white dark:bg-slate-950"
                      />
                    )}
                  </div>
                )}
              </div>

              {checkoutLayout === 'multi_step' && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
                  >
                    Continue to Payment
                  </button>
                </div>
              )}
            </div>
          )}

          {showStep2 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 bg-white dark:bg-slate-900 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  2. Payment Method
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Server-Verified Checkout</span>
                </span>
              </div>

              <div className="space-y-3">
                {settings.codEnabled && (
                  <label
                    className={`flex items-start gap-3.5 p-4 border rounded-xl cursor-pointer transition-colors ${
                      paymentMethod === 'cod'
                        ? 'border-slate-950 dark:border-blue-600 bg-slate-50 dark:bg-slate-950'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'cod'}
                      onChange={() => setPaymentMethod('cod')}
                      className="mt-1 accent-blue-600"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-950 dark:text-white">
                          Cash on Delivery (COD)
                        </span>
                        <Truck className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Pay {formatMoney(finalTotalCents)} directly upon courier arrival.
                      </p>
                    </div>
                  </label>
                )}

                {settings.bkashEnabled && (
                  <div
                    className={`border rounded-xl transition-colors ${
                      paymentMethod === 'bkash'
                        ? 'border-slate-950 dark:border-blue-600 bg-slate-50 dark:bg-slate-950'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <label className="flex items-start gap-3.5 p-4 cursor-pointer">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'bkash'}
                        onChange={() => setPaymentMethod('bkash')}
                        className="mt-1 accent-blue-600"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-950 dark:text-white">bKash</span>
                          <Smartphone className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Send {formatMoney(finalTotalCents)} to our bKash {settings.bkashAccountType} number and submit TrxID for verification.
                        </p>
                      </div>
                    </label>

                    {paymentMethod === 'bkash' && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
                        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs space-y-1">
                          <p className="text-slate-500">
                            bKash {settings.bkashAccountType} Number ({settings.bkashAccountType === 'Merchant' ? 'Payment' : 'Send Money'}):
                          </p>
                          <p className="font-mono text-sm font-bold text-slate-950 dark:text-white">
                            {settings.bkashNumber}
                          </p>
                          <p className="text-slate-500">
                            Amount to send:{' '}
                            <span className="font-mono font-semibold text-slate-950 dark:text-white">
                              {formatMoney(finalTotalCents)}
                            </span>
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                              Your bKash Number
                            </label>
                            <input
                              type="tel"
                              value={paymentSenderNumber}
                              onChange={(e) => setPaymentSenderNumber(e.target.value)}
                              placeholder="017XXXXXXXX"
                              className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                              bKash Transaction ID (TrxID)
                            </label>
                            <input
                              type="text"
                              value={paymentTrxId}
                              onChange={(e) => setPaymentTrxId(e.target.value)}
                              placeholder="BKS8X49K2L"
                              className="w-full px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {settings.nagadEnabled && (
                  <div
                    className={`border rounded-xl transition-colors ${
                      paymentMethod === 'nagad'
                        ? 'border-slate-950 dark:border-blue-600 bg-slate-50 dark:bg-slate-950'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <label className="flex items-start gap-3.5 p-4 cursor-pointer">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'nagad'}
                        onChange={() => setPaymentMethod('nagad')}
                        className="mt-1 accent-blue-600"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-950 dark:text-white">Nagad</span>
                          <Smartphone className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Send {formatMoney(finalTotalCents)} to our Nagad {settings.nagadAccountType} number and submit TrxID for verification.
                        </p>
                      </div>
                    </label>

                    {paymentMethod === 'nagad' && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
                        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs space-y-1">
                          <p className="text-slate-500">
                            Nagad {settings.nagadAccountType} Number ({settings.nagadAccountType === 'Merchant' ? 'Payment' : 'Send Money'}):
                          </p>
                          <p className="font-mono text-sm font-bold text-slate-950 dark:text-white">
                            {settings.nagadNumber}
                          </p>
                          <p className="text-slate-500">
                            Amount to send:{' '}
                            <span className="font-mono font-semibold text-slate-950 dark:text-white">
                              {formatMoney(finalTotalCents)}
                            </span>
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                              Your Nagad Number
                            </label>
                            <input
                              type="tel"
                              value={paymentSenderNumber}
                              onChange={(e) => setPaymentSenderNumber(e.target.value)}
                              placeholder="018XXXXXXXX"
                              className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                              Nagad Transaction ID (TrxID)
                            </label>
                            <input
                              type="text"
                              value={paymentTrxId}
                              onChange={(e) => setPaymentTrxId(e.target.value)}
                              placeholder="NGD72M91PA"
                              className="w-full px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Modular Gateways: Stripe, PayPal, SSLCommerz */}
                {paymentProviders
                  .filter((p) => p.category === 'card_gateway')
                  .map((gw) => (
                    <label
                      key={gw.id}
                      className={`flex items-start gap-3.5 p-4 border rounded-xl cursor-pointer transition-colors ${
                        paymentMethod === gw.id
                          ? 'border-slate-950 dark:border-blue-600 bg-slate-50 dark:bg-slate-950'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === gw.id}
                        onChange={() => setPaymentMethod(gw.id)}
                        className="mt-1 accent-blue-600"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-950 dark:text-white">
                            {gw.name}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
                            <Globe className="w-3.5 h-3.5" />
                            <span>{gw.isConfigured ? 'Live Ready' : 'Credentials Required'}</span>
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{gw.description}</p>
                        {!gw.isConfigured && paymentMethod === gw.id && (
                          <p className="mt-2 text-[11px] font-mono text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 rounded">
                            Missing server env vars: {gw.missingEnvVars.join(', ')}
                          </p>
                        )}
                      </div>
                    </label>
                  ))}

                {settings.onlineDemoEnabled && paymentGatewayMode === 'demo' && (
                  <label
                    className={`flex items-start gap-3.5 p-4 border rounded-xl cursor-pointer transition-colors ${
                      paymentMethod === 'online_demo'
                        ? 'border-slate-950 dark:border-blue-600 bg-slate-50 dark:bg-slate-950'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'online_demo'}
                      onChange={() => setPaymentMethod('online_demo')}
                      className="mt-1 accent-blue-600"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-950 dark:text-white">
                          Online Card Payment (Test / Demo Mode)
                        </span>
                        <CreditCard className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Records an end-to-end order under Server Demo Authorization without charging a real card.
                      </p>
                    </div>
                  </label>
                )}
              </div>

              {paymentMethod === 'online_demo' && paymentGatewayMode === 'demo' && (
                <div className="p-3.5 border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 rounded-xl flex items-start gap-3 text-xs text-blue-900 dark:text-blue-200">
                  <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Payment Gateway Demo Mode Active</p>
                    <p className="mt-0.5">
                      No real card is collected or charged. Orders record status{' '}
                      <span className="font-mono">demo_authorized</span> for full workflow verification.
                    </p>
                  </div>
                </div>
              )}

              {checkoutLayout === 'multi_step' && (
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-xs font-medium rounded-lg"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
                  >
                    Review Order
                  </button>
                </div>
              )}
            </div>
          )}

          {checkoutLayout === 'multi_step' && showStep3 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 bg-white dark:bg-slate-900 space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                3. Confirm Recipient & Settlement
              </h2>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p>
                  <span className="font-semibold">Deliver to:</span> {customerName} · {shippingAddress},{' '}
                  {shippingCity} {shippingPostalCode}, {shippingCountry}
                </p>
                <p>
                  <span className="font-semibold">Payment:</span> {paymentMethod.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-xs font-medium rounded-lg"
              >
                Edit Payment
              </button>
            </div>
          )}
        </div>

        {/* Right: Order Summary */}
        <div className="lg:col-span-5">
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 bg-slate-50 dark:bg-slate-900 sticky top-24 space-y-5">
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">Order Summary</h2>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-64 overflow-y-auto pr-1">
              {cart.map((item) => {
                const unitCents = getEffectiveItemUnitPriceCents(item);
                return (
                  <div key={`${item.id}-${item.productId}-${item.variantLabel}`} className="py-3 flex gap-3">
                    <div className="w-14 shrink-0 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white">
                      <ProductImage src={item.images?.[0]} alt={item.name} aspectClass="aspect-square" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-950 dark:text-white truncate">{item.name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {item.variantLabel} · Qty {item.quantity}
                      </p>
                      {(item.stock <= 0 || item.quantity > item.stock) && (
                        <p className="text-[11px] text-red-600 font-medium mt-0.5">
                          {item.stock <= 0 ? 'Out of stock' : `Only ${item.stock} available`}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-sm font-medium text-slate-950 dark:text-white tabular-nums shrink-0">
                      {formatMoney(unitCents * item.quantity)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Coupon & Gift Card */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Promotional Code
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="INFINITY10"
                      className="w-full pl-9 pr-3 py-2 text-xs font-mono uppercase bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-4 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    Apply
                  </button>
                </div>
                {couponMsg && (
                  <p className={`text-xs mt-1 ${couponError ? 'text-red-600' : 'text-blue-600 font-medium'}`}>
                    {couponMsg}
                  </p>
                )}
                {appliedCoupon && (
                  <div className="mt-1.5 flex items-center justify-between text-xs text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-lg px-3 py-1.5">
                    <span className="font-mono font-semibold">{appliedCoupon.code} active</span>
                    <button
                      type="button"
                      onClick={() => {
                        removeCouponCode();
                        setCouponMsg('');
                      }}
                      className="underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Gift Card Code
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Gift className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={giftCardInput}
                      onChange={(e) => setGiftCardInput(e.target.value)}
                      placeholder="INF-GIFT-50"
                      className="w-full pl-9 pr-3 py-2 text-xs font-mono uppercase bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyGiftCard}
                    className="px-4 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    Redeem
                  </button>
                </div>
                {giftCardMsg && <p className="text-xs text-blue-600 mt-1">{giftCardMsg}</p>}
              </div>

              {firebaseUser && (profile?.storeCreditCents ?? 0) > 0 && (
                <label className="flex items-center justify-between p-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs cursor-pointer">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-900 dark:text-white">
                    <Wallet className="w-3.5 h-3.5 text-blue-600" />
                    <span>Apply Store Credit ({formatMoney(profile?.storeCreditCents ?? 0)})</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={useStoreCredit}
                    onChange={(e) => setUseStoreCredit(e.target.checked)}
                    className="accent-blue-600"
                  />
                </label>
              )}
            </div>

            {/* Totals */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatMoney(cartSubtotalCents)}</span>
              </div>
              {cartDiscountCents > 0 && (
                <div className="flex justify-between text-blue-600">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">-{formatMoney(cartDiscountCents)}</span>
                </div>
              )}
              {computedTaxCents > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Estimated Tax</span>
                  <span className="font-mono tabular-nums">{formatMoney(computedTaxCents)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Shipping ({activeZone?.name || 'Express'})</span>
                <span className="font-mono tabular-nums">
                  {computedShippingCents === 0 ? 'Complimentary' : formatMoney(computedShippingCents)}
                </span>
              </div>
              {giftCardAppliedCents > 0 && (
                <div className="flex justify-between text-blue-600">
                  <span>Gift Card ({appliedGiftCard?.code})</span>
                  <span className="font-mono tabular-nums">-{formatMoney(giftCardAppliedCents)}</span>
                </div>
              )}
              {storeCreditAppliedCents > 0 && (
                <div className="flex justify-between text-blue-600">
                  <span>Store Credit Applied</span>
                  <span className="font-mono tabular-nums">-{formatMoney(storeCreditAppliedCents)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-950 dark:text-white pt-3 border-t border-slate-200 dark:border-slate-800">
                <span>Total Due</span>
                <span className="font-mono tabular-nums">{formatMoney(finalTotalCents)}</span>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || hasOutOfStockInCart}
              className="w-full py-3.5 px-6 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              {submitting
                ? 'Confirming Order...'
                : firebaseUser || checkoutAsGuest
                  ? `Place Order · ${formatMoney(finalTotalCents)}`
                  : 'Sign In & Place Order'}
            </button>

            <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-slate-400" />
              <span>Atomic inventory lock & encrypted checkout</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
