import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../types/store.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductImage } from '../components/ProductImage.tsx';

export function ShopPage({
  initialCategorySlug,
  initialBrandSlug,
}: {
  initialCategorySlug?: string;
  initialBrandSlug?: string;
}) {
  const {
    route,
    categories,
    brands,
    compareIds,
    navigate,
    formatMoney,
    searchHistory,
    recordSearchQuery,
  } = useStore();

  const initialParams = useMemo(() => {
    const queryStr = route.includes('?') ? route.split('?')[1] : '';
    return new URLSearchParams(queryStr);
  }, [route]);

  const [searchText, setSearchText] = useState(initialParams.get('q') ?? '');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(
    initialCategorySlug ?? initialParams.get('category') ?? 'all',
  );
  const [selectedBrand, setSelectedBrand] = useState(
    initialBrandSlug ?? initialParams.get('brand') ?? 'all',
  );
  const [productType, setProductType] = useState('all');
  const [collectionFilter, setCollectionFilter] = useState<'all' | 'new' | 'bestsellers' | 'flash'>(
    initialParams.get('filter') === 'new'
      ? 'new'
      : initialParams.get('filter') === 'bestsellers'
        ? 'bestsellers'
        : initialParams.get('filter') === 'flash'
          ? 'flash'
          : 'all',
  );
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [minRating, setMinRating] = useState<string>('');
  const [availability, setAvailability] = useState<'all' | 'in_stock' | 'out_of_stock'>('all');
  const [sortBy, setSortBy] = useState<string>('featured');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [recommendedFallback, setRecommendedFallback] = useState<Product[]>([]);
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const qParam = initialParams.get('q') ?? '';
    const catParam = initialCategorySlug ?? initialParams.get('category') ?? 'all';
    const brandParam = initialBrandSlug ?? initialParams.get('brand') ?? 'all';
    const filterParam = initialParams.get('filter');
    setSearchText(qParam);
    setSelectedCategory(catParam);
    setSelectedBrand(brandParam);
    setCollectionFilter(
      filterParam === 'new'
        ? 'new'
        : filterParam === 'bestsellers'
          ? 'bestsellers'
          : filterParam === 'flash'
            ? 'flash'
            : 'all',
    );
    setPage(1);
  }, [initialParams, initialCategorySlug, initialBrandSlug]);

  useEffect(() => {
    const trimmed = searchText.trim();
    if (!searchFocused || trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products?q=${encodeURIComponent(trimmed)}&limit=5`, {
          signal: controller.signal,
        });
        if (res.ok && active) {
          const data = await res.json();
          setSuggestions(data.products ?? []);
        }
      } catch {
        // Ignore abort
      }
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchText, searchFocused]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const loadProducts = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (searchText.trim()) params.set('q', searchText.trim());
        if (selectedCategory !== 'all') params.set('category', selectedCategory);
        if (selectedBrand !== 'all') params.set('brand', selectedBrand);
        if (productType !== 'all') params.set('productType', productType);
        if (collectionFilter === 'new') params.set('newArrival', 'true');
        if (collectionFilter === 'bestsellers') params.set('bestSeller', 'true');
        if (collectionFilter === 'flash') params.set('flashSale', 'true');
        if (minPrice) params.set('minPrice', minPrice);
        if (maxPrice) params.set('maxPrice', maxPrice);
        if (minRating) params.set('minRating', minRating);
        if (availability !== 'all') params.set('inStock', availability);
        if (sortBy) params.set('sort', sortBy);
        params.set('page', String(page));
        params.set('limit', '12');

        const res = await fetch(`/api/products?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Failed to load products');
        const data = await res.json();
        if (active) {
          const loaded = data.products ?? [];
          setProducts(loaded);
          setTotal(data.total ?? loaded.length);
          setTotalPages(data.totalPages ?? 1);
          if (loaded.length === 0) {
            const recRes = await fetch('/api/products?featured=true&limit=3');
            if (recRes.ok && active) {
              const recData = await recRes.json();
              setRecommendedFallback(recData.products ?? []);
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError' && active) {
          setError('Unable to load catalog items right now.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    const timer = setTimeout(() => void loadProducts(), 180);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    searchText,
    selectedCategory,
    selectedBrand,
    productType,
    collectionFilter,
    minPrice,
    maxPrice,
    minRating,
    availability,
    sortBy,
    page,
  ]);

  const resetFilters = () => {
    setSearchText('');
    setSelectedCategory('all');
    setSelectedBrand('all');
    setProductType('all');
    setCollectionFilter('all');
    setMinPrice('');
    setMaxPrice('');
    setMinRating('');
    setAvailability('all');
    setSortBy('featured');
    setPage(1);
  };

  const activeBrand = brands.find((b) => b.slug === selectedBrand);
  const activeCategory = categories.find((c) => c.slug === selectedCategory);

  const filterPanel = (
    <div className="space-y-7">
      <div>
        <h3 className="text-xs font-semibold text-slate-950 dark:text-white uppercase tracking-wider mb-3">
          Collection
        </h3>
        <div className="space-y-1">
          {[
            { id: 'all' as const, label: 'All Objects' },
            { id: 'new' as const, label: 'New Arrivals' },
            { id: 'bestsellers' as const, label: 'Best Sellers' },
            { id: 'flash' as const, label: 'Limited Offers' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setCollectionFilter(opt.id);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                collectionFilter === opt.id
                  ? 'bg-slate-950 dark:bg-blue-600 text-white font-medium'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-950 dark:text-white uppercase tracking-wider mb-3">
          Categories
        </h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setPage(1);
            }}
            className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
              selectedCategory === 'all'
                ? 'bg-slate-950 dark:bg-blue-600 text-white font-medium'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.slug);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors flex items-center justify-between ${
                selectedCategory === cat.slug
                  ? 'bg-slate-950 dark:bg-blue-600 text-white font-medium'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>{cat.name}</span>
              <span className="font-mono text-xs opacity-70 tabular-nums">{cat.productCount ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {brands.length > 0 && (
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-xs font-semibold text-slate-950 dark:text-white uppercase tracking-wider mb-3">
            Brands
          </h3>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setSelectedBrand('all');
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                selectedBrand === 'all'
                  ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All Brands
            </button>
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setSelectedBrand(b.slug);
                  setPage(1);
                }}
                className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors flex items-center justify-between ${
                  selectedBrand === b.slug
                    ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{b.name}</span>
                <span className="font-mono text-xs opacity-70 tabular-nums">{b.productCount ?? 0}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-950 dark:text-white uppercase tracking-wider mb-3">
          Format
        </h3>
        <div className="space-y-1">
          {[
            { id: 'all', label: 'All Formats' },
            { id: 'physical', label: 'Physical Hardware' },
            { id: 'bundle', label: 'Curated Bundles' },
            { id: 'digital', label: 'Digital Editions' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setProductType(opt.id);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                productType === opt.id
                  ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-950 dark:text-white uppercase tracking-wider mb-3">
          Price Range ($)
        </h3>
        <div className="grid grid-cols-2 gap-2 mb-3">
          <input
            type="number"
            min="0"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
            placeholder="Min $"
            aria-label="Minimum price"
            className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <input
            type="number"
            min="0"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            placeholder="Max $"
            aria-label="Maximum price"
            className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="space-y-1">
          {[
            { value: '', label: 'Any Price' },
            { value: '250', label: 'Under $250' },
            { value: '500', label: 'Under $500' },
            { value: '750', label: 'Under $750' },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => {
                setMinPrice('');
                setMaxPrice(opt.value);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                maxPrice === opt.value && !minPrice
                  ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-950 dark:text-white uppercase tracking-wider mb-3">
          Availability
        </h3>
        <div className="space-y-1">
          {[
            { id: 'all' as const, label: 'All Stock Statuses' },
            { id: 'in_stock' as const, label: 'In Stock Only' },
            { id: 'out_of_stock' as const, label: 'Out of Stock' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setAvailability(opt.id);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                availability === opt.id
                  ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-950 dark:text-white uppercase tracking-wider mb-3">
          Minimum Rating
        </h3>
        <div className="space-y-1">
          {[
            { value: '', label: 'All Ratings' },
            { value: '4.5', label: '4.5 Stars & Above' },
            { value: '4.8', label: '4.8 Stars & Above' },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => {
                setMinRating(opt.value);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                minRating === opt.value
                  ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={resetFilters}
        className="w-full py-2.5 px-4 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
      >
        Reset All Filters
      </button>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6 mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
            {activeBrand ? activeBrand.name : activeCategory ? activeCategory.name : 'Catalog'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {activeBrand?.description ||
              activeCategory?.description ||
              'Browse all precision objects. Demo items are labeled Demo Catalog.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchText}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchText.trim()) recordSearchQuery(searchText);
              }}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, brand, category, or SKU..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {searchFocused && searchText.trim().length < 2 && searchHistory.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-3 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-400">Recent searches</p>
                <div className="flex flex-wrap gap-1.5">
                  {searchHistory.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearchText(h);
                        setSearchFocused(false);
                      }}
                      className="px-2 py-1 text-xs bg-slate-100 dark:bg-slate-800 rounded hover:text-blue-600"
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {searchFocused && searchText.trim().length >= 2 && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      recordSearchQuery(item.name);
                      navigate(`/product/${item.slug}`);
                    }}
                    className="w-full px-3 py-2 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <div className="w-9 shrink-0 rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <ProductImage src={item.images?.[0]} alt={item.name} aspectClass="aspect-square" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-950 dark:text-white truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.brandName || item.categoryName}</p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {formatMoney(item.priceCents)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            aria-label="Sort products"
            className="px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="featured">Sort: Featured</option>
            <option value="popular">Sort: Most Popular</option>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
          </select>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-50"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters</span>
          </button>
        </div>
      </div>

      {compareIds.length > 0 && (
        <div className="mb-6 p-3.5 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-900 dark:text-blue-200">
            <ArrowLeftRight className="w-4 h-4 text-blue-600" />
            <span>{compareIds.length} object(s) queued for side-by-side specification comparison</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/compare')}
            className="px-3.5 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Open Compare Matrix
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <aside className="hidden lg:block lg:col-span-3">{filterPanel}</aside>

        <div className="lg:col-span-9">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-5">
            <span className="font-mono tabular-nums">
              {loading ? 'Loading...' : `${total} products found · Page ${page} of ${totalPages}`}
            </span>
          </div>

          {error && (
            <div className="p-4 border border-red-200 bg-red-50 rounded-xl text-sm text-red-700 mb-6">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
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
          ) : products.length === 0 ? (
            <div className="space-y-8">
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center bg-slate-50 dark:bg-slate-900">
                <p className="font-display text-lg font-semibold text-slate-950 dark:text-white">No matching products</p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Try clearing your search query or adjusting brand, price, availability, and rating filters.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 rounded-lg transition-colors"
                >
                  Clear All Filters
                </button>
              </div>

              {recommendedFallback.length > 0 && (
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white mb-4">
                    Recommended Studio Objects
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    {recommendedFallback.map((p) => (
                      <ProductCard key={p.id} product={p} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous</span>
                  </button>
                  <span className="font-mono text-xs text-slate-500">
                    Page {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-start">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setMobileFiltersOpen(false)} />
          <div className="relative z-10 w-80 max-w-full bg-white dark:bg-slate-950 h-full overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      )}
    </div>
  );
}
