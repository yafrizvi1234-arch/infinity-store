import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowLeftRight, Plus, Star, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../types/store.ts';
import { ProductImage } from '../components/ProductImage.tsx';

export function ComparePage() {
  const { compareIds, toggleCompare, clearCompare, addToCart, navigate, formatMoney } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (compareIds.length === 0) {
      setProducts([]);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(`/api/products/compare?ids=${compareIds.join(',')}`)
      .then((res) => (res.ok ? res.json() : { products: [] }))
      .then((data) => {
        if (active) setProducts(data.products ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [compareIds]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-950 dark:hover:text-white mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Catalog</span>
          </button>
          <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
            Technical Comparison
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Compare specifications, materials, availability, and volume pricing across up to 4 objects.
          </p>
        </div>

        {compareIds.length > 0 && (
          <button
            type="button"
            onClick={clearCompare}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Comparison</span>
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading comparison matrix...</p>
      ) : products.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center bg-slate-50 dark:bg-slate-900 space-y-4">
          <ArrowLeftRight className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            No products selected for comparison
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Click the Compare icon on any catalog card or product detail page to compare technical specs side by side.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-5 py-2.5 text-sm font-medium text-white bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 rounded-lg"
          >
            Browse Catalog
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="p-5 text-xs font-semibold uppercase tracking-wider text-slate-500 w-44 align-top">
                  Specification
                </th>
                {products.map((p) => (
                  <th key={p.id} className="p-5 min-w-[220px] align-top border-l border-slate-100 dark:border-slate-800">
                    <div className="space-y-3">
                      <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                        <ProductImage src={p.images?.[0]} alt={p.name} aspectClass="aspect-[4/3]" />
                      </div>
                      <div>
                        <p className="text-[11px] font-mono text-slate-400">{p.brandName || p.categoryName}</p>
                        <button
                          type="button"
                          onClick={() => navigate(`/product/${p.slug}`)}
                          className="font-display text-sm font-semibold text-slate-950 dark:text-white hover:text-blue-600 text-left mt-0.5"
                        >
                          {p.name}
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-slate-950 dark:text-white">
                          {formatMoney(p.priceCents)}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleCompare(p.id, p.name)}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <tr>
                <td className="p-4 font-medium text-slate-500">SKU</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4 font-mono border-l border-slate-100 dark:border-slate-800">
                    {p.sku}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-500">Rating</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4 border-l border-slate-100 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Star className="w-3.5 h-3.5 fill-slate-950 dark:fill-white" />
                      {Number(p.ratingAvg).toFixed(1)} ({p.reviewCount})
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-500">Stock & MOQ</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4 border-l border-slate-100 dark:border-slate-800">
                    {p.stock > 0 ? `${p.stock} units ready` : 'Out of Stock'} · MOQ {p.moq || 1}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-500">Weight</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4 font-mono border-l border-slate-100 dark:border-slate-800">
                    {p.weightGrams || 500} g
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-500">Key Specs</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4 border-l border-slate-100 dark:border-slate-800 space-y-1">
                    {(p.specs ?? []).map((s) => (
                      <div key={s.label}>
                        <span className="text-slate-400">{s.label}:</span>{' '}
                        <span className="text-slate-900 dark:text-slate-100 font-medium">{s.value}</span>
                      </div>
                    ))}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-500">Action</td>
                {products.map((p) => {
                  const defVariant =
                    p.variants?.length > 0 && p.variants[0].options?.length > 0
                      ? p.variants.map((v) => v.options[0]).join(' / ')
                      : 'Standard';
                  return (
                    <td key={p.id} className="p-4 border-l border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => addToCart(p, defVariant, p.moq ?? 1)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white rounded-lg disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{p.stock > 0 ? 'Add to Bag' : 'Sold Out'}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
