import { lazy, Suspense, useEffect } from 'react';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { AuthModal } from './components/AuthModal.tsx';

const HomePage = lazy(() => import('./pages/HomePage.tsx').then((m) => ({ default: m.HomePage })));
const ShopPage = lazy(() => import('./pages/ShopPage.tsx').then((m) => ({ default: m.ShopPage })));
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage.tsx').then((m) => ({ default: m.ProductDetailPage })),
);
const ComparePage = lazy(() => import('./pages/ComparePage.tsx').then((m) => ({ default: m.ComparePage })));
const CartPage = lazy(() => import('./pages/CartPage.tsx').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.tsx').then((m) => ({ default: m.CheckoutPage })));
const AccountPage = lazy(() => import('./pages/AccountPage.tsx').then((m) => ({ default: m.AccountPage })));
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage.tsx').then((m) => ({ default: m.TrackOrderPage })),
);
const VendorPortalPage = lazy(() =>
  import('./pages/VendorPage.tsx').then((m) => ({ default: m.VendorPortalPage })),
);
const VendorStorefrontPage = lazy(() =>
  import('./pages/VendorPage.tsx').then((m) => ({ default: m.VendorStorefrontPage })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage.tsx').then((m) => ({ default: m.AdminDashboardPage })),
);
const AboutPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.AboutPage })));
const BlogPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.BlogPage })));
const ContactPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.ContactPage })));
const FaqPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.FaqPage })));
const MaintenancePage = lazy(() =>
  import('./pages/InfoPages.tsx').then((m) => ({ default: m.MaintenancePage })),
);
const NotFoundPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.NotFoundPage })));
const PrivacyPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.PrivacyPage })));
const ReturnPolicyPage = lazy(() =>
  import('./pages/InfoPages.tsx').then((m) => ({ default: m.ReturnPolicyPage })),
);
const ShippingPolicyPage = lazy(() =>
  import('./pages/InfoPages.tsx').then((m) => ({ default: m.ShippingPolicyPage })),
);
const TermsPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.TermsPage })));

function RouteFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 animate-pulse space-y-6">
      <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded w-1/3" />
      <div className="h-64 bg-slate-100 dark:bg-slate-800 rounded-2xl w-full" />
    </div>
  );
}

function ToastShelf() {
  const { toasts } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-4 py-3 rounded-xl text-xs font-medium shadow-lg border ${
            t.tone === 'error'
              ? 'bg-red-950 text-white border-red-800'
              : t.tone === 'success'
                ? 'bg-slate-950 text-white border-slate-800'
                : 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white border-slate-200 dark:border-slate-800'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

function StoreShell() {
  const { route, settings, profile } = useStore();
  const path = route.split('?')[0] || '/';

  useEffect(() => {
    const baseTitle = settings.seoTitle || `${settings.storeName} — ${settings.tagline}`;
    let pageTitle = baseTitle;
    if (path === '/shop') pageTitle = `Shop Catalog · ${settings.storeName}`;
    else if (path.startsWith('/category/')) pageTitle = `Category · ${settings.storeName}`;
    else if (path.startsWith('/brand/')) pageTitle = `Brand Showcase · ${settings.storeName}`;
    else if (path.startsWith('/product/')) pageTitle = `Product Specification · ${settings.storeName}`;
    else if (path === '/checkout') pageTitle = `Secure Checkout · ${settings.storeName}`;
    else if (path === '/track') pageTitle = `Track Shipment · ${settings.storeName}`;
    else if (path.startsWith('/vendor')) pageTitle = `Seller Center · ${settings.storeName}`;
    else if (path === '/admin') pageTitle = `Admin Workspace · ${settings.storeName}`;

    document.title = pageTitle;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl && settings.seoDescription) {
      descEl.setAttribute('content', settings.seoDescription);
    }
  }, [path, settings.storeName, settings.tagline, settings.seoTitle, settings.seoDescription]);

  if (path === '/admin') {
    return (
      <>
        <Suspense fallback={<RouteFallback />}>
          <AdminDashboardPage />
        </Suspense>
        <AuthModal />
        <ToastShelf />
      </>
    );
  }

  const maintenanceActive =
    Boolean(settings.maintenanceMode) &&
    profile?.role !== 'admin' &&
    path !== '/login' &&
    path !== '/maintenance';

  let pageView: React.ReactNode = <NotFoundPage />;

  if (maintenanceActive || path === '/maintenance') {
    pageView = <MaintenancePage />;
  } else if (path === '/' || path === '') {
    pageView = <HomePage />;
  } else if (path === '/shop') {
    pageView = <ShopPage />;
  } else if (path.startsWith('/category/')) {
    const slug = decodeURIComponent(path.replace('/category/', ''));
    pageView = <ShopPage key={`cat-${slug}`} initialCategorySlug={slug} />;
  } else if (path.startsWith('/brand/')) {
    const slug = decodeURIComponent(path.replace('/brand/', ''));
    pageView = <ShopPage key={`brand-${slug}`} initialBrandSlug={slug} />;
  } else if (path.startsWith('/store/')) {
    const slug = decodeURIComponent(path.replace('/store/', ''));
    pageView = <VendorStorefrontPage slug={slug} />;
  } else if (path.startsWith('/product/')) {
    const slug = decodeURIComponent(path.replace('/product/', ''));
    pageView = <ProductDetailPage slug={slug} />;
  } else if (path === '/compare') {
    pageView = <ComparePage />;
  } else if (path === '/cart') {
    pageView = <CartPage mode="cart" />;
  } else if (path === '/wishlist') {
    pageView = <CartPage mode="wishlist" />;
  } else if (path === '/checkout') {
    pageView = <CheckoutPage />;
  } else if (path === '/track') {
    pageView = <TrackOrderPage />;
  } else if (path === '/login' || path === '/register' || path === '/forgot-password') {
    pageView = <HomePage />;
  } else if (path === '/account') {
    pageView = <AccountPage initialTab="orders" />;
  } else if (path === '/account/orders') {
    pageView = <AccountPage initialTab="orders" />;
  } else if (path === '/account/addresses') {
    pageView = <AccountPage initialTab="addresses" />;
  } else if (path === '/account/reviews') {
    pageView = <AccountPage initialTab="reviews" />;
  } else if (path === '/returns' || path === '/refunds') {
    pageView = <AccountPage initialTab="returns" />;
  } else if (path === '/vendor' || path === '/vendor/register') {
    pageView = <VendorPortalPage />;
  } else if (path === '/about') {
    pageView = <AboutPage />;
  } else if (path === '/contact') {
    pageView = <ContactPage />;
  } else if (path === '/faq') {
    pageView = <FaqPage />;
  } else if (path === '/blog') {
    pageView = <BlogPage />;
  } else if (path.startsWith('/blog/')) {
    const slug = decodeURIComponent(path.replace('/blog/', ''));
    pageView = <BlogPage slug={slug} />;
  } else if (path === '/privacy') {
    pageView = <PrivacyPage />;
  } else if (path === '/terms') {
    pageView = <TermsPage />;
  } else if (path === '/shipping-policy') {
    pageView = <ShippingPolicyPage />;
  } else if (path === '/return-policy') {
    pageView = <ReturnPolicyPage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#090d16] text-slate-950 dark:text-slate-100 transition-colors">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<RouteFallback />}>{pageView}</Suspense>
      </main>
      <Footer />
      <CartDrawer />
      <AuthModal />
      <ToastShelf />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <StoreShell />
    </StoreProvider>
  );
}
