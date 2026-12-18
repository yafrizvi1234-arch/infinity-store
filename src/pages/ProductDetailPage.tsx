import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bell,
  Briefcase,
  Check,
  Heart,
  HelpCircle,
  Minus,
  PackagePlus,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  Store,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { getEffectiveItemUnitPriceCents, useStore } from '../context/StoreContext.tsx';
import { authFetch, optionalAuthFetch } from '../lib/firebase.ts';
import { safeHttpUrl } from '../lib/url.ts';
import type { Product, ProductQuestion, Review } from '../types/store.ts';
import { ProductImage } from '../components/ProductImage.tsx';
import { ProductCard } from '../components/ProductCard.tsx';

export function ProductDetailPage({ slug }: { slug: string }) {
  const {
    navigate,
    addToCart,
    toggleWishlist,
    isWishlisted,
    recentlyViewed,
    trackProductView,
    compareIds,
    toggleCompare,
    firebaseUser,
    profile,
    shoppingMode,
    setAuthModalOpen,
    notify,
    formatMoney,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [frequentlyBought, setFrequentlyBought] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);

  const [activeTab, setActiveTab] = useState<'reviews' | 'qa'>('reviews');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Q&A state
  const [questionText, setQuestionText] = useState('');
  const [questionAuthor, setQuestionAuthor] = useState('');
  const [submittingQuestion, setSubmittingQuestion] = useState(false);

  // Stock alert state
  const [alertEmail, setAlertEmail] = useState('');
  const [submittingAlert, setSubmittingAlert] = useState(false);
  const [alertSaved, setAlertSaved] = useState(false);

  // B2B Wholesale Quote Modal
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteCompany, setQuoteCompany] = useState('');
  const [quoteContact, setQuoteContact] = useState('');
  const [quoteEmail, setQuoteEmail] = useState('');
  const [quotePhone, setQuotePhone] = useState('');
  const [quoteQty, setQuoteQty] = useState('25');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  const loadProduct = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(slug)}`);
      if (!res.ok) {
        setError('Product not found.');
        setLoading(false);
        return;
      }
      const data = await res.json();
      const loadedProduct: Product = data.product;
      setProduct(loadedProduct);
      setReviews(data.reviews ?? []);
      setQuestions(data.questions ?? []);
      setRelatedProducts(data.relatedProducts ?? []);
      setFrequentlyBought(data.frequentlyBoughtTogether ?? []);
      setActiveImageIdx(0);
      setQuantity(Math.max(1, loadedProduct.moq ?? 1));
      trackProductView(loadedProduct);

      const defaults: Record<string, string> = {};
      for (const group of loadedProduct.variants ?? []) {
        if (group.options?.length > 0) defaults[group.name] = group.options[0];
      }
      setSelectedVariants(defaults);
    } catch {
      setError('Unable to load product details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProduct();
  }, [slug]);

  useEffect(() => {
    if (profile) {
      setAlertEmail((prev) => prev || profile.email);
      setQuestionAuthor((prev) => prev || profile.fullName);
      setQuoteCompany((prev) => prev || profile.businessName || '');
      setQuoteContact((prev) => prev || profile.fullName || '');
      setQuoteEmail((prev) => prev || profile.email || '');
      setQuotePhone((prev) => prev || profile.phone || '');
    }
  }, [profile]);

  // Inject Schema.org Product JSON-LD cleanly
  useEffect(() => {
    if (!product) return;
    const scriptId = 'infinity-product-jsonld';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    const unitCents = getEffectiveItemUnitPriceCents({
      priceCents: product.priceCents,
      flashSalePriceCents: product.flashSalePriceCents,
      flashSaleEndsAt: product.flashSaleEndsAt,
      tierPricing: product.tierPricing,
      quantity,
    });
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku: product.sku,
      description: product.shortDescription || product.description,
      image: product.images ?? [],
      brand: product.brandName ? { '@type': 'Brand', name: product.brandName } : undefined,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'USD',
        price: (unitCents / 100).toFixed(2),
        availability:
          product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
      aggregateRating:
        product.reviewCount > 0
          ? {
              '@type': 'AggregateRating',
              ratingValue: Number(product.ratingAvg).toFixed(1),
              reviewCount: product.reviewCount,
            }
          : undefined,
    });
    return () => {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [product, quantity]);

  const handleShare = async () => {
    if (!product) return;
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${product.name} — INFINITY STORE`,
          text: product.shortDescription,
          url,
        });
        return;
      }
    } catch {
      // User dismissed or share unavailable
    }
    try {
      await navigator.clipboard.writeText(url);
      notify('Product link copied to clipboard.', 'success');
    } catch {
      notify('Copy link from your address bar to share.', 'info');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!reviewTitle.trim() || !reviewComment.trim()) {
      notify('Please enter a review headline and comment.', 'error');
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await authFetch(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: reviewRating,
          title: reviewTitle.trim(),
          comment: reviewComment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Could not submit review.', 'error');
      } else {
        setReviewTitle('');
        setReviewComment('');
        notify('Review published.', 'success');
        await loadProduct();
      }
    } catch {
      notify('Unable to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (questionText.trim().length < 5) {
      notify('Please enter a clear product question.', 'error');
      return;
    }
    setSubmittingQuestion(true);
    try {
      const res = await optionalAuthFetch(`/api/products/${product.id}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          question: questionText.trim(),
          authorName: questionAuthor.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Could not submit question.', 'error');
      } else {
        setQuestionText('');
        notify('Question submitted to product specialists.', 'success');
        await loadProduct();
      }
    } catch {
      notify('Unable to submit question.', 'error');
    } finally {
      setSubmittingQuestion(false);
    }
  };

  const handleStockAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !alertEmail.includes('@')) {
      notify('Enter a valid email for restock notifications.', 'error');
      return;
    }
    setSubmittingAlert(true);
    try {
      const res = await fetch('/api/stock-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id, email: alertEmail.trim() }),
      });
      if (res.ok) {
        setAlertSaved(true);
        notify('We will notify you when this item returns to stock.', 'success');
      } else {
        notify('Could not register alert.', 'error');
      }
    } catch {
      notify('Unable to register restock alert.', 'error');
    } finally {
      setSubmittingAlert(false);
    }
  };

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSubmittingQuote(true);
    try {
      const res = await optionalAuthFetch('/api/quotes', {
        method: 'POST',
        body: JSON.stringify({
          companyName: quoteCompany.trim(),
          contactName: quoteContact.trim(),
          email: quoteEmail.trim(),
          phone: quotePhone.trim(),
          productId: product.id,
          quantity: Math.max(1, Number(quoteQty) || 10),
          notes: quoteNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Unable to submit quote request.', 'error');
      } else {
        setQuoteOpen(false);
        setQuoteNotes('');
        notify(`Wholesale quote #${data.quote.id} submitted to B2B desk.`, 'success');
      }
    } catch {
      notify('Unable to submit quote request right now.', 'error');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleBundleAdd = async () => {
    if (!product) return;
    const variantStr =
      Object.values(selectedVariants).length > 0 ? Object.values(selectedVariants).join(' / ') : 'Standard';
    if (product.stock > 0) {
      await addToCart(product, variantStr, quantity);
    }
    for (const item of frequentlyBought) {
      if (item.stock > 0) {
        await addToCart(item, 'Standard', Math.max(1, item.moq ?? 1));
      }
    }
    notify('Added bundle items to your shopping bag.', 'success');
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 aspect-[4/3] bg-slate-100 dark:bg-slate-800 rounded-2xl" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-1/3" />
            <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded w-3/4" />
            <div className="h-6 bg-slate-100 dark:bg-slate-800 rounded w-1/4" />
            <div className="h-24 bg-slate-100 dark:bg-slate-800 rounded w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          {error || 'Product not found'}
        </h1>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-5 py-2.5 text-sm font-medium text-white bg-slate-950 hover:bg-blue-600 rounded-lg"
        >
          Return to Catalog
        </button>
      </div>
    );
  }

  const saved = isWishlisted(product.id);
  const compared = compareIds.includes(product.id);
  const variantString =
    Object.values(selectedVariants).length > 0 ? Object.values(selectedVariants).join(' / ') : 'Standard';
  const recentFiltered = recentlyViewed.filter((p) => p.id !== product.id).slice(0, 4);
  const minQty = Math.max(1, product.moq ?? 1);
  const effectivePriceCents = getEffectiveItemUnitPriceCents({
    priceCents: product.priceCents,
    flashSalePriceCents: product.flashSalePriceCents,
    flashSaleEndsAt: product.flashSaleEndsAt,
    tierPricing: product.tierPricing,
    quantity,
  });
  const hasDiscountedPrice = effectivePriceCents < product.priceCents;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Catalog</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {product.categorySlug && (
            <button
              type="button"
              onClick={() => navigate(`/category/${product.categorySlug}`)}
              className="hover:text-blue-600"
            >
              {product.categoryName}
            </button>
          )}
          {product.brandSlug && (
            <>
              <span>/</span>
              <button
                type="button"
                onClick={() => navigate(`/brand/${product.brandSlug}`)}
                className="hover:text-blue-600 font-medium"
              >
                {product.brandName}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left: Sticky Gallery */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
            <ProductImage
              src={product.images?.[activeImageIdx]}
              alt={product.name}
              aspectClass="aspect-[4/3]"
              priority
            />
          </div>

          {product.images && product.images.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`rounded-lg overflow-hidden border-2 transition-all ${
                    activeImageIdx === idx
                      ? 'border-blue-600 ring-2 ring-blue-100 dark:ring-blue-900/50'
                      : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                  }`}
                >
                  <ProductImage src={img} alt={`${product.name} view ${idx + 1}`} aspectClass="aspect-[4/3]" />
                </button>
              ))}
            </div>
          )}

          {safeHttpUrl(product.videoUrl) && (
            <a
              href={safeHttpUrl(product.videoUrl)!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-slate-200 dark:border-slate-800 rounded-xl hover:border-blue-600 text-slate-700 dark:text-slate-200"
            >
              <Video className="w-4 h-4 text-blue-600" />
              <span>Watch Product Demonstration Video</span>
            </a>
          )}
        </div>

        {/* Right: Purchase & Specification Module */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span>{product.categoryName || 'Precision Objects'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
              {product.productType && product.productType !== 'physical' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="uppercase font-medium text-blue-600">{product.productType}</span>
                </>
              )}
              {product.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-600 font-medium">Demo Catalog</span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
              {product.name}
            </h1>

            {product.vendorSlug && product.vendorName && (
              <button
                type="button"
                onClick={() => navigate(`/store/${product.vendorSlug}`)}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Sold by {product.vendorName}</span>
              </button>
            )}

            <div className="mt-3 flex items-center justify-between gap-4">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                  {formatMoney(effectivePriceCents)}
                </span>
                {(hasDiscountedPrice ||
                  (product.compareAtPriceCents && product.compareAtPriceCents > effectivePriceCents)) && (
                  <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                    {formatMoney(
                      product.compareAtPriceCents && product.compareAtPriceCents > product.priceCents
                        ? product.compareAtPriceCents
                        : product.priceCents,
                    )}
                  </span>
                )}
              </div>

              <div className="inline-flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300">
                <Star className="w-4 h-4 fill-slate-950 text-slate-950 dark:fill-white dark:text-white" />
                <span className="font-semibold tabular-nums">{Number(product.ratingAvg).toFixed(1)}</span>
                <span className="text-slate-400 text-xs tabular-nums">({product.reviewCount} reviews)</span>
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{product.description}</p>

          {/* B2B Tiered Pricing & MOQ */}
          {((product.tierPricing && product.tierPricing.length > 0) || minQty > 1 || shoppingMode === 'b2b') && (
            <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-blue-600" />
                  <span>Wholesale & Volume Pricing</span>
                </span>
                {minQty > 1 && <span className="font-mono text-slate-500">MOQ: {minQty} units</span>}
              </div>
              {product.tierPricing && product.tierPricing.length > 0 && (
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {product.tierPricing.map((tier) => (
                    <button
                      key={tier.minQty}
                      type="button"
                      onClick={() => setQuantity(Math.min(product.stock || tier.minQty, tier.minQty))}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        quantity >= tier.minQty
                          ? 'border-blue-600 bg-white dark:bg-slate-950'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <p className="font-mono text-[11px] text-slate-500">{tier.minQty}+ units</p>
                      <p className="font-mono font-semibold text-slate-950 dark:text-white">
                        {formatMoney(tier.unitPriceCents)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setQuoteOpen(true)}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Request Custom Bulk RFQ Quote
              </button>
            </div>
          )}

          {/* Variant Selectors */}
          {product.variants && product.variants.length > 0 && (
            <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              {product.variants.map((group) => (
                <div key={group.name}>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-200 mb-2">
                    {group.name}: <span className="font-normal text-slate-600 dark:text-slate-400">{selectedVariants[group.name]}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((opt) => {
                      const active = selectedVariants[group.name] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setSelectedVariants((prev) => ({ ...prev, [group.name]: opt }))
                          }
                          className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                            active
                              ? 'border-slate-950 bg-slate-950 text-white dark:border-blue-600 dark:bg-blue-600'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Stock & Quantity */}
          <div className="pt-2 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Availability</span>
              <span
                className={`font-medium ${
                  product.stock > 5
                    ? 'text-slate-900 dark:text-white'
                    : product.stock > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-600 dark:text-red-400'
                }`}
              >
                {product.stock > 5
                  ? `In Stock (${product.stock} units ready)`
                  : product.stock > 0
                    ? `Low Stock (${product.stock} left)`
                    : 'Currently Out of Stock'}
              </span>
            </div>

            {product.stock > 0 ? (
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 h-12">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(minQty, q - 1))}
                    aria-label="Decrease quantity"
                    className="px-3.5 h-full text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 font-mono text-sm font-semibold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    disabled={quantity >= product.stock}
                    onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                    aria-label="Increase quantity"
                    className="px-3.5 h-full text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white disabled:opacity-30"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.stock < minQty}
                  onClick={() => addToCart(product, variantString, quantity)}
                  className="flex-1 h-12 px-5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-40"
                >
                  Add to Bag
                </button>

                <button
                  type="button"
                  onClick={() => toggleWishlist(product)}
                  aria-label="Toggle wishlist"
                  className={`h-12 px-3 rounded-lg border transition-colors ${
                    saved
                      ? 'border-slate-950 bg-slate-950 text-white dark:border-blue-600 dark:bg-blue-600'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-950'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => toggleCompare(product.id, product.name)}
                  aria-label="Compare product"
                  title="Compare product"
                  className={`h-12 px-3 rounded-lg border transition-colors ${
                    compared
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-950'
                  }`}
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share product link"
                  title="Share product"
                  className="h-12 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-950 transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-950 dark:text-white inline-flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-blue-600" />
                    <span>Back-in-Stock Alert</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => toggleWishlist(product)}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    {saved ? 'Saved in Wishlist' : 'Save to Wishlist'}
                  </button>
                </div>
                {alertSaved ? (
                  <p className="text-xs text-blue-600 font-medium">
                    Restock alert registered for {alertEmail}.
                  </p>
                ) : (
                  <form onSubmit={handleStockAlert} className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={alertEmail}
                      onChange={(e) => setAlertEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="flex-1 px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={submittingAlert}
                      className="px-4 py-2 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
                    >
                      {submittingAlert ? '...' : 'Notify Me'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Fulfillment Promises */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2.5">
              <Truck className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Dispatched within 48 hours · Free express shipping above $250</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
              <span>3-year international hardware warranty & 30-day returns</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Check className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Cash on Delivery, bKash, Nagad, Store Credit & Modular Gateways</span>
            </div>
          </div>

          {/* Technical Specifications */}
          {product.specs && product.specs.length > 0 && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white mb-3">
                Technical Specifications
              </h2>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
                {product.specs.map((spec) => (
                  <div key={spec.label} className="px-4 py-3 flex items-center justify-between gap-4 text-xs">
                    <dt className="text-slate-500 dark:text-slate-400">{spec.label}</dt>
                    <dd className="font-medium text-slate-950 dark:text-white text-right">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Frequently Bought Together */}
      {frequentlyBought.length > 0 && (
        <section className="mt-16 p-6 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-blue-600 inline-flex items-center gap-1.5">
              <PackagePlus className="w-4 h-4" />
              <span>Frequently Bought Together</span>
            </p>
            <div className="flex flex-wrap items-center gap-3 text-sm font-medium text-slate-950 dark:text-white">
              <span>{product.name}</span>
              {frequentlyBought.map((item) => (
                <span key={item.id} className="inline-flex items-center gap-2">
                  <span className="text-slate-400">+</span>
                  <button
                    type="button"
                    onClick={() => navigate(`/product/${item.slug}`)}
                    className="hover:text-blue-600 underline decoration-slate-300"
                  >
                    {item.name} ({formatMoney(item.priceCents)})
                  </button>
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleBundleAdd}
            className="px-5 py-3 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0"
          >
            Add Complete Setup to Bag
          </button>
        </section>
      )}

      {/* Customer Reviews & Product Q&A Tabs */}
      <section className="mt-16 pt-12 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 mb-8">
          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            className={`px-4 py-2 text-xs font-medium rounded-lg border transition-colors ${
              activeTab === 'reviews'
                ? 'bg-slate-950 text-white border-slate-950 dark:bg-blue-600 dark:border-blue-600'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Customer Reviews ({reviews.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('qa')}
            className={`px-4 py-2 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
              activeTab === 'qa'
                ? 'bg-slate-950 text-white border-slate-950 dark:bg-blue-600 dark:border-blue-600'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Questions & Answers ({questions.length})</span>
          </button>
        </div>

        {activeTab === 'reviews' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">Verified Reviews</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Share your experience with {product.name}.
                </p>
              </div>

              <form
                onSubmit={handleReviewSubmit}
                className="p-6 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900 space-y-4"
              >
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Write a Review</h3>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Rating
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setReviewRating(num)}
                        className={`px-3 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors ${
                          reviewRating === num
                            ? 'bg-slate-950 text-white border-slate-950 dark:bg-blue-600 dark:border-blue-600'
                            : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {num} ★
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Headline
                  </label>
                  <input
                    type="text"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Exceptional build tolerances"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Review
                  </label>
                  <textarea
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Describe material finish, performance, and daily utility..."
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full py-2.5 px-4 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-xs font-medium rounded-lg transition-colors disabled:opacity-50"
                >
                  {firebaseUser ? (submittingReview ? 'Submitting...' : 'Submit Review') : 'Sign In to Review'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-4">
              {reviews.length === 0 ? (
                <div className="p-8 border border-slate-200 dark:border-slate-800 rounded-xl text-center text-sm text-slate-500">
                  No customer reviews yet. Be the first to review this object.
                </div>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-6 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-950 dark:text-white">
                          {rev.rating}.0 ★
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-sm font-semibold text-slate-950 dark:text-white">{rev.title}</span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {new Date(rev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{rev.comment}</p>
                    <p className="text-xs font-medium text-slate-500 pt-1">{rev.authorName}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5">
              <form
                onSubmit={handleQuestionSubmit}
                className="p-6 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900 space-y-4"
              >
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Ask About This Product</h3>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={questionAuthor}
                    onChange={(e) => setQuestionAuthor(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Question
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder="Ask about compatibility, materials, warranty, or bulk dimensions..."
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingQuestion}
                  className="w-full py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
                >
                  {submittingQuestion ? 'Posting...' : 'Post Question'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-4">
              {questions.length === 0 ? (
                <div className="p-8 border border-slate-200 dark:border-slate-800 rounded-xl text-center text-sm text-slate-500">
                  No questions posted yet. Ask our specialists anything about specifications or compatibility.
                </div>
              ) : (
                questions.map((q) => (
                  <div
                    key={q.id}
                    className="p-5 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 space-y-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-950 dark:text-white">Q: {q.question}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Asked by {q.authorName} · {new Date(q.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    {q.answer ? (
                      <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-100 dark:border-slate-800">
                        <p className="text-xs text-slate-700 dark:text-slate-300">{q.answer}</p>
                        <p className="text-[11px] font-medium text-blue-600 mt-1">
                          Answered by {q.answeredBy || 'INFINITY Concierge'}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Awaiting specialist response.</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-20 pt-12 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-end justify-between mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">Related Objects</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Complementary designs curated for your setup.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              View Full Catalog
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed Products */}
      {recentFiltered.length > 0 && (
        <section className="mt-16 pt-12 border-t border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white mb-6">Recently Viewed</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentFiltered.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Wholesale Quote Modal */}
      {quoteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Request Wholesale Quote (RFQ)
              </h3>
              <button type="button" onClick={() => setQuoteOpen(false)} className="text-slate-400 hover:text-slate-950">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleQuoteSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={quoteCompany}
                onChange={(e) => setQuoteCompany(e.target.value)}
                placeholder="Company / Studio Name"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={quoteContact}
                  onChange={(e) => setQuoteContact(e.target.value)}
                  placeholder="Contact Person"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  min="1"
                  required
                  value={quoteQty}
                  onChange={(e) => setQuoteQty(e.target.value)}
                  placeholder="Qty"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="email"
                  required
                  value={quoteEmail}
                  onChange={(e) => setQuoteEmail(e.target.value)}
                  placeholder="Business Email"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
                <input
                  type="tel"
                  value={quotePhone}
                  onChange={(e) => setQuotePhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <textarea
                rows={3}
                value={quoteNotes}
                onChange={(e) => setQuoteNotes(e.target.value)}
                placeholder="Delivery timeline, customization, or tax exemption details..."
                className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={submittingQuote}
                className="w-full py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
              >
                {submittingQuote ? 'Submitting...' : `Submit RFQ for ${product.name}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
