import { useEffect, useState } from 'react';
import { CheckCircle2, Package, Plus, Store, Upload } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { Product, Vendor } from '../types/store.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductImage } from '../components/ProductImage.tsx';

export function VendorStorefrontPage({ slug }: { slug: string }) {
  const { navigate } = useStore();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    fetch(`/api/stores/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Vendor store not found.');
        const data = await res.json();
        setVendor(data.vendor);
        setProducts(data.products ?? []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load storefront.'))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-16 text-sm text-slate-500">Loading storefront...</div>;
  }
  if (error || !vendor) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <Store className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          {error || 'Vendor store not found'}
        </h1>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-10">
      <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-900 p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-600">
            <Store className="w-4 h-4" />
            <span>{vendor.isVerified ? 'Verified Marketplace Maker' : 'Partner Storefront'}</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white">
            {vendor.storeName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            {vendor.description || 'Curated independent studio hardware and essentials.'}
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500">{products.length} Active Listings</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  );
}

interface VendorOrderRow {
  orderItemId: number;
  orderNumber: string;
  customerName: string;
  shippingCity: string;
  shippingCountry: string;
  orderStatus: string;
  paymentStatus: string;
  productName: string;
  variantLabel: string;
  quantity: number;
  lineTotalCents: number;
  createdAt: string;
}

export function VendorPortalPage() {
  const { firebaseUser, profile, categories, setAuthModalOpen, navigate, notify, formatMoney } = useStore();
  const [loading, setLoading] = useState(true);
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [payouts, setPayouts] = useState<
    Array<{ id: number; amountCents: number; method: string; referenceNote: string; status: string; createdAt: string }>
  >([]);

  // Application form
  const [storeName, setStoreName] = useState('');
  const [description, setDescription] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [applying, setApplying] = useState(false);

  // Dashboard tabs
  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'payouts' | 'settings'>('overview');
  const [vendorProducts, setVendorProducts] = useState<Product[]>([]);
  const [vendorOrders, setVendorOrders] = useState<VendorOrderRow[]>([]);
  const [analytics, setAnalytics] = useState({
    totalUnitsSold: 0,
    grossRevenueCents: 0,
    totalEarningsCents: 0,
    pendingPayoutCents: 0,
    commissionRatePct: 12,
  });

  // Add Product form
  const [newProdName, setNewProdName] = useState('');
  const [newProdSku, setNewProdSku] = useState(`VND-${Math.floor(1000 + Math.random() * 9000)}`);
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('15');
  const [newProdCatId, setNewProdCatId] = useState('');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdImg, setNewProdImg] = useState('/src/assets/images/hero_infinity_flagship_1797563183607.jpg');

  const loadVendorData = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/vendor/me');
      if (res.ok) {
        const data = await res.json();
        setVendor(data.vendor);
        setPayouts(data.payouts ?? []);
        if (data.vendor) {
          setStoreName(data.vendor.storeName);
          setDescription(data.vendor.description);
          setContactPhone(data.vendor.contactPhone || '');
        }
        if (data.vendor?.status === 'approved') {
          const [pRes, oRes] = await Promise.all([
            authFetch('/api/vendor/products'),
            authFetch('/api/vendor/orders'),
          ]);
          if (pRes.ok) setVendorProducts((await pRes.json()).products ?? []);
          if (oRes.ok) {
            const od = await oRes.json();
            setVendorOrders(od.orders ?? []);
            if (od.analytics) setAnalytics(od.analytics);
          }
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.email && !contactEmail) setContactEmail(profile.email);
  }, [profile, contactEmail]);

  useEffect(() => {
    void loadVendorData();
  }, [firebaseUser]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    try {
      const res = await authFetch('/api/vendor/apply', {
        method: 'POST',
        body: JSON.stringify({ storeName, description, contactEmail, contactPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Application failed.', 'error');
      } else {
        setVendor(data.vendor);
        notify('Vendor application submitted.', 'success');
        await loadVendorData();
      }
    } finally {
      setApplying(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceCents = Math.round(Number(newProdPrice) * 100);
    if (!newProdName.trim() || !newProdSku.trim() || Number.isNaN(priceCents) || priceCents <= 0) {
      notify('Enter valid product title, SKU, and price.', 'error');
      return;
    }
    const res = await authFetch('/api/vendor/products', {
      method: 'POST',
      body: JSON.stringify({
        name: newProdName.trim(),
        sku: newProdSku.trim(),
        priceCents,
        stock: Number(newProdStock) || 10,
        categoryId: newProdCatId ? Number(newProdCatId) : null,
        shortDescription: newProdDesc.trim() || newProdName.trim(),
        description: newProdDesc.trim() || newProdName.trim(),
        images: newProdImg ? [newProdImg.trim()] : [],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error ?? 'Unable to publish product.', 'error');
    } else {
      setNewProdName('');
      setNewProdPrice('');
      setNewProdDesc('');
      notify('Listing published to INFINITY marketplace.', 'success');
      await loadVendorData();
    }
  };

  const handleSaveVendorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/vendor/me', {
      method: 'PUT',
      body: JSON.stringify({ storeName, description, contactPhone }),
    });
    if (res.ok) {
      const data = await res.json();
      setVendor(data.vendor);
      notify('Vendor storefront settings saved.', 'success');
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Store className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Seller & Vendor Portal
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sign in to apply as an INFINITY STORE partner vendor or manage your storefront listings and payouts.
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-6 py-3 bg-slate-950 dark:bg-blue-600 text-white text-sm font-medium rounded-lg"
        >
          Sign In to Continue
        </button>
      </div>
    );
  }

  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-16 text-sm text-slate-500">Loading vendor portal...</div>;
  }

  if (!vendor) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-blue-600">INFINITY Marketplace Partner Program</p>
          <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white">
            Register Your Independent Storefront
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            List curated precision objects, manage inventory & orders, and receive automated marketplace settlements.
          </p>
        </div>

        <form
          onSubmit={handleApply}
          className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Storefront / Brand Name
            </label>
            <input
              type="text"
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="Nordic Precision Lab"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Business Email
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone</label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Storefront Overview
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the hardware, craftsmanship, and fulfillment regions you serve..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            disabled={applying}
            className="px-6 py-3 bg-slate-950 dark:bg-blue-600 text-white text-sm font-medium rounded-lg"
          >
            {applying ? 'Submitting...' : 'Submit Vendor Application'}
          </button>
        </form>
      </div>
    );
  }

  if (vendor.status !== 'approved') {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Store className="w-10 h-10 text-blue-600 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">{vendor.storeName}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Application Status: <span className="font-mono font-bold uppercase text-blue-600">{vendor.status}</span>
        </p>
        <p className="text-xs text-slate-500">
          Marketplace administrators review new seller onboarding within 24 hours. Once approved, your seller dashboard unlocks here.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-5 py-2.5 bg-slate-950 text-white text-xs font-medium rounded-lg"
        >
          Browse Storefront
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600">
            <CheckCircle2 className="w-4 h-4" />
            <span>Approved Partner Store</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white mt-1">
            {vendor.storeName}
          </h1>
          <p className="text-xs font-mono text-slate-500 mt-0.5">
            Commission Rate: {vendor.commissionRatePct}% · Public Store: /store/{vendor.slug}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/store/${vendor.slug}`)}
          className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:border-blue-600"
        >
          View Public Storefront
        </button>
      </div>

      <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-900 rounded-lg gap-1 overflow-x-auto">
        {(['overview', 'products', 'orders', 'payouts', 'settings'] as const).map((tKey) => (
          <button
            key={tKey}
            type="button"
            onClick={() => setTab(tKey)}
            className={`px-4 py-2 text-xs font-medium rounded-md capitalize ${
              tab === tKey
                ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tKey}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5">
            <p className="text-xs text-slate-500">Gross Sales</p>
            <p className="font-mono text-2xl font-bold mt-2">{formatMoney(analytics.grossRevenueCents)}</p>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5">
            <p className="text-xs text-slate-500">Net Earnings</p>
            <p className="font-mono text-2xl font-bold text-blue-600 mt-2">
              {formatMoney(analytics.totalEarningsCents)}
            </p>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5">
            <p className="text-xs text-slate-500">Pending Payout</p>
            <p className="font-mono text-2xl font-bold mt-2">{formatMoney(analytics.pendingPayoutCents)}</p>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5">
            <p className="text-xs text-slate-500">Units Sold</p>
            <p className="font-mono text-2xl font-bold mt-2">{analytics.totalUnitsSold}</p>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleCreateProduct}
            className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 space-y-3.5 h-fit"
          >
            <h2 className="font-display text-base font-semibold inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-blue-600" />
              <span>Publish Vendor Listing</span>
            </h2>
            <input
              type="text"
              required
              value={newProdName}
              onChange={(e) => setNewProdName(e.target.value)}
              placeholder="Product Name"
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newProdSku}
                onChange={(e) => setNewProdSku(e.target.value)}
                placeholder="Unique SKU"
                className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <select
                value={newProdCatId}
                onChange={(e) => setNewProdCatId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="0.01"
                required
                value={newProdPrice}
                onChange={(e) => setNewProdPrice(e.target.value)}
                placeholder="Price ($)"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <input
                type="number"
                required
                value={newProdStock}
                onChange={(e) => setNewProdStock(e.target.value)}
                placeholder="Stock"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>
            <input
              type="text"
              value={newProdImg}
              onChange={(e) => setNewProdImg(e.target.value)}
              placeholder="Image URL"
              className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
            <textarea
              rows={3}
              required
              value={newProdDesc}
              onChange={(e) => setNewProdDesc(e.target.value)}
              placeholder="Product summary & technical details..."
              className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              className="w-full py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
            >
              Publish Product
            </button>
          </form>

          <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {vendorProducts.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                <Package className="w-7 h-7 mx-auto mb-2 text-slate-400" />
                No listings published yet.
              </div>
            ) : (
              vendorProducts.map((p) => (
                <div key={p.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                      <ProductImage src={p.images?.[0]} alt={p.name} aspectClass="aspect-square" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-950 dark:text-white truncate">{p.name}</p>
                      <p className="font-mono text-slate-500">
                        {p.sku} · Stock: {p.stock}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-semibold">{formatMoney(p.priceCents)}</span>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${p.slug}`)}
                      className="text-blue-600 hover:underline"
                    >
                      View
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-3 px-4">Order</th>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Destination</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {vendorOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No customer orders recorded for your listings yet.
                  </td>
                </tr>
              ) : (
                vendorOrders.map((row) => (
                  <tr key={row.orderItemId}>
                    <td className="py-3 px-4 font-mono font-semibold">{row.orderNumber}</td>
                    <td className="py-3 px-4">
                      {row.productName} × {row.quantity}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {row.shippingCity}, {row.shippingCountry}
                    </td>
                    <td className="py-3 px-4 capitalize">{row.orderStatus}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold">
                      {formatMoney(row.lineTotalCents)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'payouts' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {payouts.length === 0 ? (
            <p className="p-8 text-xs text-slate-500 text-center">No settled payouts recorded yet.</p>
          ) : (
            payouts.map((pay) => (
              <div key={pay.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-slate-950 dark:text-white">{pay.method}</p>
                  <p className="text-slate-500">
                    {pay.referenceNote} · {new Date(pay.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <span className="font-mono font-bold text-blue-600">{formatMoney(pay.amountCents)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'settings' && (
        <form
          onSubmit={handleSaveVendorProfile}
          className="max-w-xl border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold">Storefront Profile</h2>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Store Name</label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Contact Phone</label>
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
          >
            Save Storefront Settings
          </button>
        </form>
      )}
    </div>
  );
}
