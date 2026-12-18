import { useStore } from '../context/StoreContext.tsx';
import { CURRENCY_META, type SupportedCurrency } from '../lib/i18n.ts';

export function Footer() {
  const { navigate, settings, categories, profile, currency, setCurrency, language, setLanguage, theme, toggleTheme } =
    useStore();

  return (
    <footer className="no-print bg-slate-950 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3">
            <p className="font-display text-lg font-bold text-white tracking-tight">
              {settings.storeName || 'INFINITY STORE'}
            </p>
            <p className="text-sm text-slate-400 leading-relaxed max-w-xs">
              {settings.tagline}. Engineered hardware, horology, lighting, and travel essentials built for longevity.
            </p>
            <p className="text-xs text-slate-500">{settings.headquarters}</p>
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <select
                aria-label="Footer currency selector"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="px-2.5 py-1 text-xs font-mono bg-slate-900 border border-slate-800 rounded text-slate-200"
              >
                {(Object.keys(CURRENCY_META) as SupportedCurrency[]).map((c) => (
                  <option key={c} value={c}>
                    {CURRENCY_META[c].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
                className="px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 rounded text-slate-200 hover:border-slate-600"
              >
                {language === 'en' ? 'EN / বাংলা' : 'বাংলা / EN'}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 rounded text-slate-200 hover:border-slate-600"
              >
                {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Collections</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/shop');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  All Products
                </a>
              </li>
              {categories.slice(0, 5).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/category/${cat.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/category/${cat.slug}`);
                    }}
                    className="text-slate-400 hover:text-white transition-colors"
                  >
                    {cat.name}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="/compare"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/compare');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Compare Specifications
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Client Services</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="/track"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/track');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Track Your Order
                </a>
              </li>
              <li>
                <a
                  href="/account"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/account');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Account & Order History
                </a>
              </li>
              <li>
                <a
                  href="/returns"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/returns');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Returns & Refunds (RMA)
                </a>
              </li>
              <li>
                <a
                  href="/shipping-policy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/shipping-policy');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Shipping Policy
                </a>
              </li>
              <li>
                <a
                  href="/return-policy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/return-policy');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Return & Warranty Policy
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/faq');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Frequently Asked Questions
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/contact');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Contact Concierge
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Company & Governance</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/about');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  About INFINITY STORE
                </a>
              </li>
              <li>
                <a
                  href="/blog"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/blog');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Design Journal
                </a>
              </li>
              <li>
                <a
                  href="/vendor/register"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/vendor/register');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Become a Marketplace Vendor
                </a>
              </li>
              <li>
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/privacy');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/terms');
                  }}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Terms of Service
                </a>
              </li>
              <li>
                <a
                  href="/admin"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/admin');
                  }}
                  className="text-blue-400 hover:text-blue-300 transition-colors"
                >
                  {profile?.role === 'admin' ? 'Admin Dashboard' : 'Staff Admin Portal'}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} {settings.storeName || 'INFINITY STORE'}. All rights reserved.</p>
          <p>
            Seeded catalog entries labeled Demo Catalog are sample merchandise for demonstration. Support: {settings.supportEmail}
          </p>
        </div>
      </div>
    </footer>
  );
}
