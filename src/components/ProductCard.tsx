import { ArrowLeftRight, Heart, Plus, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../types/store.ts';
import { ProductImage } from './ProductImage.tsx';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const {
    navigate,
    addToCart,
    toggleWishlist,
    isWishlisted,
    compareIds,
    toggleCompare,
    shoppingMode,
    formatMoney,
    t,
  } = useStore();
  const saved = isWishlisted(product.id);
  const compared = compareIds.includes(product.id);

  const defaultVariant =
    product.variants?.length > 0 && product.variants[0].options?.length > 0
      ? product.variants.map((v) => v.options[0]).join(' / ')
      : 'Standard';

  const flashActive =
    product.flashSalePriceCents &&
    product.flashSalePriceCents > 0 &&
    (!product.flashSaleEndsAt || new Date(product.flashSaleEndsAt).getTime() > Date.now());

  const activePriceCents = flashActive ? product.flashSalePriceCents! : product.priceCents;

  const statusText =
    product.stock <= 0
      ? t('outOfStock')
      : flashActive
        ? 'Limited Offer'
        : product.isNewArrival
          ? 'New Arrival'
          : product.isDemo
            ? 'Demo Catalog'
            : t('inStock');

  return (
    <article className="group flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative">
        <a
          href={`/product/${product.slug}`}
          onClick={(e) => {
            e.preventDefault();
            navigate(`/product/${product.slug}`);
          }}
          className="block"
        >
          <ProductImage src={product.images?.[0]} alt={product.name} aspectClass="aspect-[4/3]" />
        </a>
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => toggleCompare(product.id, product.name)}
            aria-label={compared ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
            title="Compare specs"
            className={`p-2 rounded-lg border transition-colors ${
              compared
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white/90 dark:bg-slate-950/90 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => toggleWishlist(product)}
            aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            className={`p-2 rounded-lg border transition-colors ${
              saved
                ? 'bg-slate-950 dark:bg-blue-600 text-white border-slate-950 dark:border-blue-600'
                : 'bg-white/90 dark:bg-slate-950/90 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="truncate">
              {product.brandName || product.categoryName || 'Objects'} ·{' '}
              <span className={`font-mono ${flashActive ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''}`}>
                {statusText}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium tabular-nums shrink-0">
              <Star className="w-3.5 h-3.5 fill-slate-950 dark:fill-white text-slate-950 dark:text-white" />
              {Number(product.ratingAvg).toFixed(1)}
            </span>
          </div>

          <a
            href={`/product/${product.slug}`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/product/${product.slug}`);
            }}
            className="block font-display text-base font-semibold text-slate-950 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-1"
          >
            {product.name}
          </a>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {product.shortDescription}
          </p>

          {shoppingMode === 'b2b' && (product.moq && product.moq > 1 || (product.tierPricing?.length ?? 0) > 0) && (
            <p className="mt-2 text-[11px] font-mono text-blue-600 dark:text-blue-400">
              MOQ {product.moq || 1} · Wholesale tiers available
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
              {formatMoney(activePriceCents)}
            </span>
            {(flashActive || (product.compareAtPriceCents && product.compareAtPriceCents > activePriceCents)) && (
              <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                {formatMoney(flashActive ? product.priceCents : product.compareAtPriceCents!)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => addToCart(product, defaultVariant, product.moq ?? 1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-950 dark:border-slate-600 text-slate-950 dark:text-white hover:bg-slate-950 hover:text-white dark:hover:bg-blue-600 dark:hover:border-blue-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{product.stock > 0 ? t('addToBag') : t('soldOut')}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
