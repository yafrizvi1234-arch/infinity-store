import { useEffect, useMemo, useState } from 'react';
import { Check, Printer, Search } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { Order } from '../types/store.ts';
import { InvoiceModal } from '../components/InvoiceModal.tsx';

const STATUS_STEPS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];

export function TrackOrderPage() {
  const { route, profile, formatMoney } = useStore();
  const initialOrder = useMemo(() => {
    const q = route.includes('?') ? route.split('?')[1] : '';
    return new URLSearchParams(q).get('order') ?? '';
  }, [route]);

  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [email, setEmail] = useState(profile?.email ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Order | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  useEffect(() => {
    if (profile?.email && !email) setEmail(profile.email);
  }, [profile, email]);

  const handleLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setResult(null);
    if (!orderNumber.trim() || !email.trim()) {
      setError('Enter both your Order Number and Email Address.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `/api/orders/track?orderNumber=${encodeURIComponent(orderNumber.trim())}&email=${encodeURIComponent(
          email.trim(),
        )}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Order not found.');
      } else {
        setResult(data.order);
      }
    } catch {
      setError('Unable to reach order tracking service.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrder && profile?.email) {
      void handleLookup();
    }
  }, [initialOrder, profile?.email]);

  const normalizedStatus = result?.status === 'placed' ? 'pending' : result?.status;
  const currentIdx = normalizedStatus ? STATUS_STEPS.indexOf(normalizedStatus) : -1;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
          Track Your Order
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Verify real-time fulfillment, courier dispatch, and payment status using your Order Number and email address.
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-12 gap-4"
      >
        <div className="sm:col-span-5">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Order Number
          </label>
          <input
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="INF-104201"
            className="w-full px-3.5 py-2.5 text-sm font-mono uppercase border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="sm:col-span-5">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Email Address
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="sm:col-span-2 flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? '...' : 'Track'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-6 p-4 border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-900 rounded-xl text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-8 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <p className="font-mono text-sm font-semibold text-blue-600">{result.orderNumber}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Destination: {result.shippingCity}, {result.shippingCountry} ·{' '}
                <span className="font-mono">
                  {result.paymentMethod.toUpperCase()} ({result.paymentStatus})
                </span>
                {result.paymentTrxId ? ` · TrxID: ${result.paymentTrxId}` : ''}
              </p>
              {result.courierName && (
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1">
                  Courier: {result.courierName}{' '}
                  {result.courierTrackingCode ? `· Tracking: ${result.courierTrackingCode}` : ''}
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                {formatMoney(result.totalCents)}
              </span>
              <button
                type="button"
                onClick={() => setInvoiceOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Invoice</span>
              </button>
            </div>
          </div>

          {result.status === 'cancelled' ? (
            <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl text-sm text-red-700 dark:text-red-300 font-medium">
              Order Cancelled — {result.trackingNote}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
              {STATUS_STEPS.map((step, idx) => {
                const done = idx <= currentIdx;
                return (
                  <div key={step} className="space-y-2">
                    <div
                      className={`h-1.5 rounded-full ${done ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-800'}`}
                    />
                    <div className="flex items-center gap-1.5">
                      {done && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      <span
                        className={`text-xs capitalize ${
                          done ? 'font-semibold text-slate-950 dark:text-white' : 'text-slate-400'
                        }`}
                      >
                        {step}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-950 dark:text-white">Latest Update:</span> {result.trackingNote}
          </div>

          {result.events && result.events.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Event History</p>
              {result.events.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>
                    <span className="capitalize font-medium text-slate-900 dark:text-white">{ev.status}</span> —{' '}
                    {ev.note}
                  </span>
                  <span className="font-mono text-[11px] shrink-0">
                    {new Date(ev.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
            {(result.items ?? []).map((item, idx) => (
              <div key={idx} className="py-3 flex items-center justify-between text-sm">
                <span>
                  {item.productName}{' '}
                  <span className="text-xs text-slate-500">
                    ({item.variantLabel}) × {item.quantity}
                  </span>
                </span>
                <span className="font-mono font-medium tabular-nums">
                  {formatMoney(item.lineTotalCents)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {invoiceOpen && result && <InvoiceModal order={result} onClose={() => setInvoiceOpen(false)} />}
    </div>
  );
}
