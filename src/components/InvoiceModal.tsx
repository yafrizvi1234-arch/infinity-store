import { Printer, X } from 'lucide-react';
import type { Order } from '../types/store.ts';
import { useStore } from '../context/StoreContext.tsx';

export function InvoiceModal({ order, onClose }: { order: Order; onClose: () => void }) {
  const { settings, formatMoney } = useStore();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto">
      <div className="bg-white text-slate-950 w-full max-w-2xl rounded-2xl border border-slate-200 shadow-2xl p-8 space-y-6 my-8">
        <div className="no-print flex items-center justify-between border-b border-slate-200 pb-4">
          <p className="text-xs font-mono text-slate-500">Tax Invoice · {order.orderNumber}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-950 text-white rounded-lg hover:bg-blue-600"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-2 text-slate-500 hover:text-slate-950 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">{settings.storeName}</h2>
            <p className="text-xs text-slate-500 mt-1">{settings.headquarters}</p>
            <p className="text-xs text-slate-500">{settings.supportEmail} · {settings.supportPhone}</p>
          </div>
          <div className="text-right text-xs space-y-1">
            <p className="font-mono font-bold text-sm">{order.orderNumber}</p>
            <p className="text-slate-500">Issued: {new Date(order.createdAt).toLocaleDateString()}</p>
            <p className="font-mono uppercase text-blue-700">Status: {order.status}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs">
          <div>
            <p className="font-semibold text-slate-500 uppercase mb-1">Billed & Shipped To</p>
            <p className="font-semibold text-slate-950">{order.customerName}</p>
            <p className="text-slate-600">{order.customerEmail} · {order.customerPhone}</p>
            <p className="text-slate-600 mt-1">
              {order.shippingAddress}, {order.shippingCity} {order.shippingPostalCode}, {order.shippingCountry}
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-500 uppercase mb-1">Settlement & Courier</p>
            <p className="font-mono">Method: {order.paymentMethod.toUpperCase()}</p>
            <p className="font-mono">Payment: {order.paymentStatus}</p>
            {order.paymentTrxId && <p className="font-mono">TrxID: {order.paymentTrxId}</p>}
            {order.courierName && (
              <p className="font-mono mt-1">
                Courier: {order.courierName} {order.courierTrackingCode ? `(${order.courierTrackingCode})` : ''}
              </p>
            )}
          </div>
        </div>

        <table className="w-full text-xs border-t border-b border-slate-200">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 text-left">Item</th>
              <th className="py-2.5 text-right">Qty</th>
              <th className="py-2.5 text-right">Unit</th>
              <th className="py-2.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(order.items ?? []).map((item, idx) => (
              <tr key={idx}>
                <td className="py-2.5">
                  <p className="font-medium text-slate-950">{item.productName}</p>
                  <p className="text-slate-500">{item.variantLabel}</p>
                </td>
                <td className="py-2.5 text-right font-mono">{item.quantity}</td>
                <td className="py-2.5 text-right font-mono">{formatMoney(item.unitPriceCents)}</td>
                <td className="py-2.5 text-right font-mono font-semibold">{formatMoney(item.lineTotalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto max-w-xs space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono">{formatMoney(order.subtotalCents)}</span>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-blue-600">
              <span>Discount</span>
              <span className="font-mono">-{formatMoney(order.discountCents)}</span>
            </div>
          )}
          {(order.taxCents ?? 0) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Tax</span>
              <span className="font-mono">{formatMoney(order.taxCents ?? 0)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Shipping ({order.shippingZone || 'Express'})</span>
            <span className="font-mono">
              {order.shippingCents === 0 ? 'Free' : formatMoney(order.shippingCents)}
            </span>
          </div>
          {(order.storeCreditUsedCents ?? 0) > 0 && (
            <div className="flex justify-between text-blue-600">
              <span>Store Credit</span>
              <span className="font-mono">-{formatMoney(order.storeCreditUsedCents ?? 0)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-200">
            <span>Total Paid / Due</span>
            <span className="font-mono">{formatMoney(order.totalCents)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
