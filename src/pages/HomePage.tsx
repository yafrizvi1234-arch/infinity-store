import { useEffect, useState } from 'react';
import { ArrowRight, Award, RefreshCw, ShieldCheck, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../types/store.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductImage } from '../components/ProductImage.tsx';

export function HomePage() {
  const { navigate, categories, brands, banners, settings, t } = useStore();
  const [collectionTab, setCollectionTab] = useState<'featured' | 'new' | 'bestsellers' | 'flash'>('featured');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const heroBanner = banners.find((b) => b.placement === 'hero');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const param =
          collectionTab === 'new'
            ? 'newArrival=true'
            : collectionTab === 'bestsellers'
              ? 'bestSeller=true'
              : collectionTab === 'flash'
                ? 'flashSale=true'
                : 'featured=true';
        const res = await fetch(`/api/products?${param}`);
        if (!res.ok) throw new Error('Failed to load catalog');
        const data = await res.json();
        if (active) setProducts((data.products ?? []).slice(0, 6));
      } catch {
        if (active) setError('Unable to load featured products right now.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [collectionTab]);

  return (
    <div className="bg-white dark:bg-slate-950 transition-colors">
      {/* Section 1: Architectural Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:pt-12 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-4 lg:py-8">
            <div className="space-y-6">
              <p className="text-xs font-medium tracking-wide text-blue-600 dark:text-blue-400">
                Collection 2026 · Precision Objects
              </p>
              <h1
                className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                {heroBanner?.title || 'Engineered essentials for focused living.'}
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                {heroBanner?.subtitle ||
                  `${settings.storeName} curates reference-grade audio hardware, Grade-5 titanium horology, architectural desk lighting, and full-grain carry goods.`}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => navigate(heroBanner?.ctaPath || '/shop')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-medium text-white bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{heroBanner?.ctaLabel || t('exploreCollection')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/shop?filter=new')}
                  className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t('newArrivals')}</span>
                </button>
              </div>
            </div>

            <div className="pt-8 mt-8 border-t border-slate-200 dark:border-slate-800 flex items-center gap-8 text-xs text-slate-500 dark:text-slate-400">
              <div>
                <p className="font-mono font-semibold text-slate-950 dark:text-white text-sm tabular-nums">3-Year</p>
                <p>Hardware Warranty</p>
              </div>
              <div>
                <p className="font-mono font-semibold text-slate-950 dark:text-white text-sm tabular-nums">48 Hours</p>
                <p>Global Air Dispatch</p>
              </div>
              <div>
                <p className="font-mono font-semibold text-slate-950 dark:text-white text-sm tabular-nums">COD + Online</p>
                <p>Flexible Checkout</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full min-h-[320px] lg:min-h-[480px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              <img
                src={heroBanner?.imageUrl || '/src/assets/images/hero_infinity_flagship_1797563183607.jpg'}
                alt="INFINITY STORE flagship collection featuring anodized headphones, titanium watch, and ceramic vessel"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column Guarantee Strip */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-b border-slate-200 dark:border-slate-800 py-6">
          <div className="flex items-start gap-3">
            <Truck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-950 dark:text-white">Complimentary Express Shipping</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Free global courier on orders over $250.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-950 dark:text-white">Verified Authenticity</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Serialized hardware with multi-point inspection.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <RefreshCw className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-950 dark:text-white">30-Day Trial & Returns</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Unconditional return pickup within 30 days.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Award className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-950 dark:text-white">3-Year Studio Warranty</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Direct engineering replacement & support.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Categories Showcase & Featured Makers Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        <div>
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
                {t('departments')}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Curated disciplines built around enduring materials.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="text-sm font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>View Full Catalog</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/category/${cat.slug}`)}
                className="group text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm transition-all"
              >
                <ProductImage src={cat.imageUrl} alt={cat.name} aspectClass="aspect-[4/3]" />
                <div className="p-4">
                  <p className="font-display text-sm font-semibold text-slate-950 dark:text-white group-hover:text-blue-600 transition-colors">
                    {cat.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    {cat.productCount ?? 0} Objects
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {brands.length > 0 && (
          <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t('featuredBrands')}
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {brands.map((brand) => (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => navigate(`/brand/${brand.slug}`)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-600 hover:text-blue-600 rounded-lg transition-colors"
                >
                  {brand.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Curated Releases */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
              {t('curatedReleases')}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Sample catalog entries are transparently marked Demo Catalog alongside live store additions.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg self-start sm:self-auto">
            {[
              { id: 'featured' as const, label: 'Featured' },
              { id: 'new' as const, label: t('newArrivals') },
              { id: 'bestsellers' as const, label: t('bestSellers') },
              { id: 'flash' as const, label: 'Limited Offers' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCollectionTab(tab.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  collectionTab === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-4 border border-red-200 bg-red-50 rounded-xl text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900" />
                <div className="p-5 space-y-3">
                  <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/3" />
                  <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Section 4: Craftsmanship & Editorial Journal Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-20">
        <div className="bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white rounded-2xl p-8 sm:p-12 lg:p-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-medium text-blue-400">Material Discipline & Marketplace</p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Built from Grade-5 titanium, anodized aluminum, and vegetable-tanned leather.
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Every object in the INFINITY STORE catalog is selected for repairability, optical or acoustic accuracy, and enduring restraint—backed by verified independent makers.
            </p>
          </div>
          <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate('/blog')}
              className="px-6 py-3 text-sm font-medium bg-white text-slate-950 hover:bg-blue-600 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Read Design Journal
            </button>
            <button
              type="button"
              onClick={() => navigate('/vendor/register')}
              className="px-6 py-3 text-sm font-medium border border-slate-700 text-white hover:border-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sell on INFINITY
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
