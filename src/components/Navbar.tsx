import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  Globe,
  Menu,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { CURRENCY_META, type SupportedCurrency } from '../lib/i18n.ts';
import type { Product } from '../types/store.ts';
import { ProductImage } from './ProductImage.tsx';

export function Navbar() {
  const {
    route,
    navigate,
    settings,
    categories,
    brands,
    cartCount,
    setCartOpen,
    compareIds,
    firebaseUser,
    profile,
    setAuthModalOpen,
    formatMoney,
    theme,
    toggleTheme,
    language,
    setLanguage,
    currency,
    setCurrency,
    shoppingMode,
    setShoppingMode,
    searchHistory,
    recordSearchQuery,
    clearSearchHistory,
    t,
  } = useStore();

  const [promoDismissed, setPromoDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  const currentPath = route.split('?')[0];

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!searchOpen || trimmed.length < 2) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    setLoadingSuggestions(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products?q=${encodeURIComponent(trimmed)}&limit=5`, {
          signal: controller.signal,
        });
        if (res.ok && active) {
          const data = await res.json();
          setSuggestions(data.products ?? []);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError' && active) {
          setSuggestions([]);
        }
      } finally {
        if (active) setLoadingSuggestions(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchOpen, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) recordSearchQuery(trimmed);
    setSearchOpen(false);
    setMobileMenuOpen(false);
    setSuggestions([]);
    navigate(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : '/shop');
  };

  const handleSuggestionClick = (slug: string, name?: string) => {
    if (name) recordSearchQuery(name);
    setSearchOpen(false);
    setMobileMenuOpen(false);
    setSuggestions([]);
    navigate(`/product/${slug}`);
  };

  const navLinks = [
    { label: t('shop'), path: '/shop', hasMega: true },
    { label: t('newArrivals'), path: '/shop?filter=new' },
    { label: t('bestSellers'), path: '/shop?filter=bestsellers' },
    { label: t('trackOrder'), path: '/track' },
    { label: t('about'), path: '/about' },
  ];

  const handleNavClick = (path: string) => {
    setMobileMenuOpen(false);
    setMegaMenuOpen(false);
    navigate(path);
  };

  return (
    <div
      className="no-print sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 transition-colors"
      onMouseLeave={() => setMegaMenuOpen(false)}
    >
      {/* Slim Dismissible Announcement Bar + Compact Global Utility Controls */}
      {settings.promoBannerEnabled && !promoDismissed && (
        <div className="bg-slate-950 dark:bg-slate-900 text-white text-[11px] py-1.5 px-4 border-b border-slate-800">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <p className="truncate font-medium tracking-wide text-slate-200">
              {settings.promoBannerText}
            </p>
            <div className="hidden md:flex items-center gap-3 shrink-0 text-slate-300">
              <button
                type="button"
                onClick={() => setShoppingMode(shoppingMode === 'retail' ? 'b2b' : 'retail')}
                className={`px-2 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                  shoppingMode === 'b2b'
                    ? 'border-blue-500 bg-blue-600/20 text-blue-300'
                    : 'border-slate-700 hover:border-slate-500'
                }`}
                title="Switch between Retail and Wholesale B2B Tier Pricing"
              >
                {shoppingMode === 'b2b' ? t('b2bMode') : t('retailMode')}
              </button>

              <select
                aria-label="Currency selector"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="bg-transparent text-[11px] font-mono text-slate-200 focus:outline-none cursor-pointer"
              >
                {(Object.keys(CURRENCY_META) as SupportedCurrency[]).map((code) => (
                  <option key={code} value={code} className="bg-slate-950 text-white">
                    {CURRENCY_META[code].label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
                className="inline-flex items-center gap-1 hover:text-white transition-colors"
                aria-label="Switch language"
              >
                <Globe className="w-3 h-3" />
                <span>{language === 'en' ? 'EN' : 'বাংলা'}</span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1 hover:text-white transition-colors"
                aria-label="Toggle dark mode"
              >
                {theme === 'dark' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
              </button>

              <button
                type="button"
                onClick={() => setPromoDismissed(true)}
                aria-label="Dismiss announcement"
                className="p-0.5 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 -ml-2 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('/');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0"
          >
            {settings.storeName || 'INFINITY STORE'}
          </a>
        </div>

        {/* Zone 2: 5 concise single-line navigation links + Mega Menu trigger */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          {navLinks.map((item) => {
            const isActive =
              route === item.path ||
              (item.path === '/shop' && currentPath === '/shop' && !route.includes('filter='));
            return (
              <div
                key={item.path}
                className="relative flex items-center"
                onMouseEnter={() => {
                  if (item.hasMega) setMegaMenuOpen(true);
                }}
              >
                <a
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.path);
                  }}
                  className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    isActive
                      ? 'text-slate-950 dark:text-white border-blue-600'
                      : 'border-transparent hover:text-slate-950 dark:hover:text-white hover:border-slate-300'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.hasMega && <ChevronDown className="w-3.5 h-3.5 opacity-60" />}
                </a>
              </div>
            );
          })}
          {profile?.role === 'admin' && (
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('/admin');
              }}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                currentPath === '/admin'
                  ? 'text-blue-600 border-blue-600'
                  : 'text-blue-600 dark:text-blue-400 border-transparent hover:border-blue-600'
              }`}
            >
              {t('admin')}
            </a>
          )}
        </nav>

        {/* Zone 3: Compact Action Cluster */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label="Search catalog"
            className="p-2 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Search className="w-4 h-4" />
          </button>

          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => handleNavClick('/compare')}
              aria-label="Compare selected products"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-blue-600" />
              <span className="font-mono tabular-nums">({compareIds.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => (firebaseUser ? handleNavClick('/account') : setAuthModalOpen(true))}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.fullName || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <User className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {firebaseUser ? profile?.fullName?.split(' ')[0] || t('account') : t('signIn')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label="Open shopping bag"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{t('bag')}</span>
            <span className="font-mono tabular-nums text-xs opacity-90">({cartCount})</span>
          </button>
        </div>
      </header>

      {/* Desktop Mega Menu Dropdown */}
      {megaMenuOpen && (
        <div className="hidden md:block border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xl">
          <div className="max-w-7xl mx-auto px-6 lg:px-8 py-8 grid grid-cols-12 gap-8">
            <div className="col-span-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t('departments')}
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleNavClick(`/category/${cat.slug}`)}
                    className="flex items-center justify-between px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 hover:text-blue-600 rounded-lg text-left transition-colors"
                  >
                    <span>{cat.name}</span>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {cat.productCount ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-4 space-y-3 border-l border-slate-100 dark:border-slate-800 pl-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t('featuredBrands')}
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {brands.slice(0, 6).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleNavClick(`/brand/${b.slug}`)}
                    className="flex items-center justify-between px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 hover:text-blue-600 rounded-lg text-left transition-colors"
                  >
                    <span>{b.name}</span>
                    <span className="text-xs text-slate-400">{b.country}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-4 space-y-3 border-l border-slate-100 dark:border-slate-800 pl-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Curated Pathways
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleNavClick('/shop?filter=flash')}
                  className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600 transition-colors"
                >
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">
                    {t('flashDeals')}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Time-limited studio editions & bundle pricing
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('/compare')}
                  className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600 transition-colors"
                >
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">
                    Side-by-Side Spec Comparison ({compareIds.length}/4)
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Compare hardware tolerances, weight & pricing
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('/vendor')}
                  className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600 transition-colors"
                >
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">
                    {t('vendorPortal')}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Apply as an independent maker or manage orders
                  </p>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Expandable Search Bar with Search History + Live Suggestions */}
      {searchOpen && (
        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 sm:px-6 lg:px-8 py-3">
          <div className="max-w-3xl mx-auto relative">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search headphones, titanium watches, brands, or SKU..."
                autoFocus
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </form>

            {searchQuery.trim().length < 2 && searchHistory.length > 0 && (
              <div className="mt-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-400">Recent searches:</span>
                  {searchHistory.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigate(`/shop?q=${encodeURIComponent(term)}`);
                      }}
                      className="px-2.5 py-1 text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-blue-600 rounded-md"
                    >
                      {term}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={clearSearchHistory}
                  className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  Clear
                </button>
              </div>
            )}

            {searchQuery.trim().length >= 2 && (
              <div className="mt-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                {loadingSuggestions ? (
                  <p className="px-4 py-3 text-xs text-slate-500">Searching catalog...</p>
                ) : suggestions.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-500">
                    No instant matches for "{searchQuery.trim()}". Press Search to explore full catalog.
                  </p>
                ) : (
                  <>
                    {suggestions.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSuggestionClick(p.slug, p.name)}
                        className="w-full px-4 py-2.5 flex items-center gap-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors"
                      >
                        <div className="w-11 shrink-0 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700">
                          <ProductImage src={p.images?.[0]} alt={p.name} aspectClass="aspect-square" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-950 dark:text-white truncate">{p.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {p.brandName || p.categoryName || 'Precision Objects'} ·{' '}
                            <span className={p.stock > 0 ? 'text-slate-600 dark:text-slate-400' : 'text-red-600'}>
                              {p.stock > 0 ? t('inStock') : t('outOfStock')}
                            </span>
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-950 dark:text-white tabular-nums shrink-0">
                          {formatMoney(p.priceCents)}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const q = searchQuery.trim();
                        recordSearchQuery(q);
                        setSearchOpen(false);
                        navigate(`/shop?q=${encodeURIComponent(q)}`);
                      }}
                      className="w-full px-4 py-2.5 text-xs font-medium text-blue-600 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-center"
                    >
                      View all results for "{searchQuery.trim()}"
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-2">
          {navLinks.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => handleNavClick(item.path)}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-lg transition-colors block"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNavClick('/compare')}
            className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-lg transition-colors block"
          >
            {t('compare')} ({compareIds.length}/4)
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('/vendor')}
            className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-lg transition-colors block"
          >
            {t('vendorPortal')}
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('/contact')}
            className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-lg transition-colors block"
          >
            Contact Concierge
          </button>
          {profile?.role === 'admin' && (
            <button
              type="button"
              onClick={() => handleNavClick('/admin')}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-900 rounded-lg transition-colors block"
            >
              Admin Dashboard
            </button>
          )}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 px-2">
            <select
              aria-label="Mobile currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              {(Object.keys(CURRENCY_META) as SupportedCurrency[]).map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_META[code].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {language === 'en' ? 'বাংলা' : 'English'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 border border-slate-200 dark:border-slate-700 rounded-lg"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
