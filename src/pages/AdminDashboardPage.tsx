import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CreditCard,
  Download,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  Lock,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  Plus,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Truck,
  Users,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type {
  BlogPost,
  Brand,
  Category,
  Coupon,
  Order,
  Product,
  ProductQuestion,
  PromotionalBanner,
  RefundRequest,
  Review,
  ShippingZone,
  StoreSettings,
  SupportTicket,
  Vendor,
} from '../types/store.ts';
import { ProductImage } from '../components/ProductImage.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { InvoiceModal } from '../components/InvoiceModal.tsx';

type AdminSection =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'refunds'
  | 'vendors'
  | 'engagement'
  | 'campaigns'
  | 'logistics'
  | 'customers'
  | 'coupons'
  | 'settings'
  | 'security';

interface OverviewResponse {
  metrics: {
    totalOrders: number;
    totalRevenueCents: number;
    pendingOrders: number;
    avgOrderValueCents?: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockCount: number;
    openTickets?: number;
    pendingRefunds?: number;
    pendingVendors?: number;
  };
  storage?: {
    provider: 'local' | 's3_compatible' | 'gcs';
    persistent: boolean;
    ephemeralWarning: string | null;
    missingEnvVars: string[];
  };
  recentOrders: Order[];
  lowStockProducts: Array<{ id: number; name: string; sku: string; stock: number; priceCents: number }>;
  statusBreakdown: Array<{ status: string; count: number; revenueCents: number }>;
  categorySales: Array<{ categoryName: string; unitsSold: number; revenueCents: number }>;
}

interface AdminCustomerRow {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  city: string;
  country: string;
  role: 'customer' | 'admin';
  customerGroup?: 'retail' | 'b2b' | 'vip';
  loyaltyPoints?: number;
  storeCreditCents?: number;
  deletionRequestedAt?: string | null;
  createdAt: string;
  orderCount: number;
  totalSpentCents: number;
}

interface PaymentTxRow {
  id: number;
  orderId: number;
  provider: string;
  transactionRef: string;
  amountCents: number;
  status: string;
  createdAt: string;
}

interface GiftCardRow {
  id: number;
  code: string;
  initialAmountCents: number;
  balanceCents: number;
  recipientEmail: string;
  isActive: boolean;
  createdAt: string;
}

interface QuoteRow {
  id: number;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  productId: number | null;
  quantity: number;
  quotedPriceCents: number | null;
  notes: string;
  status: 'pending' | 'quoted' | 'accepted' | 'closed';
  createdAt: string;
}

interface WarehouseRow {
  id: number;
  name: string;
  code: string;
  city: string;
  country: string;
}

interface StockMovementRow {
  id: number;
  productId: number;
  productName: string | null;
  delta: number;
  reason: string;
  actorEmail: string;
  createdAt: string;
}

interface AuditLogRow {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function AdminDashboardPage() {
  const {
    firebaseUser,
    authLoading,
    profile,
    settings,
    refreshSettings,
    refreshCategories,
    setAuthModalOpen,
    navigate,
    notify,
    formatMoney,
  } = useStore();

  const [section, setSection] = useState<AdminSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'name,sku,priceDollars,stock,shortDescription\n"INFINITY Dock Hub",INF-DOCK-10,149.00,25,"Anodized USB-C workstation hub"',
  );

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const [paymentTxs, setPaymentTxs] = useState<PaymentTxRow[]>([]);
  const [refundList, setRefundList] = useState<RefundRequest[]>([]);
  const [vendorsList, setVendorsList] = useState<Vendor[]>([]);
  const [reviewsList, setReviewsList] = useState<Review[]>([]);
  const [questionsList, setQuestionsList] = useState<ProductQuestion[]>([]);
  const [ticketsList, setTicketsList] = useState<SupportTicket[]>([]);
  const [quotesList, setQuotesList] = useState<QuoteRow[]>([]);
  const [engagementTab, setEngagementTab] = useState<'tickets' | 'reviews' | 'questions' | 'quotes'>('tickets');

  const [giftCardsList, setGiftCardsList] = useState<GiftCardRow[]>([]);
  const [bannersList, setBannersList] = useState<PromotionalBanner[]>([]);
  const [blogList, setBlogList] = useState<BlogPost[]>([]);
  const [shippingZonesList, setShippingZonesList] = useState<ShippingZone[]>([]);
  const [warehousesList, setWarehousesList] = useState<WarehouseRow[]>([]);
  const [stockMovementsList, setStockMovementsList] = useState<StockMovementRow[]>([]);
  const [auditLogsList, setAuditLogsList] = useState<AuditLogRow[]>([]);

  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(settings);
  const [loadingData, setLoadingData] = useState(false);

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState<string>('');
  const [prodBrandId, setProdBrandId] = useState<string>('');
  const [prodType, setProdType] = useState('physical');
  const [prodStatus, setProdStatus] = useState('published');
  const [prodPriceDollars, setProdPriceDollars] = useState('');
  const [prodCompareDollars, setProdCompareDollars] = useState('');
  const [prodFlashDollars, setProdFlashDollars] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodMoq, setProdMoq] = useState('1');
  const [prodVideoUrl, setProdVideoUrl] = useState('');
  const [prodShortDesc, setProdShortDesc] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodImages, setProdImages] = useState<string[]>([]);
  const [prodImageUrlInput, setProdImageUrlInput] = useState('');
  const [prodFeatured, setProdFeatured] = useState(true);
  const [prodNewArrival, setProdNewArrival] = useState(true);
  const [prodBestSeller, setProdBestSeller] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // Category & Brand form state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catImg, setCatImg] = useState('');
  const [brandName, setBrandName] = useState('');
  const [brandCountry, setBrandCountry] = useState('Switzerland');
  const [brandDesc, setBrandDesc] = useState('');

  // Coupon form state
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percentage' | 'fixed'>('percentage');
  const [couponValue, setCouponValue] = useState('15');
  const [couponMinOrder, setCouponMinOrder] = useState('100');
  const [couponMaxUses, setCouponMaxUses] = useState('100');
  const [couponExpiresAt, setCouponExpiresAt] = useState('');

  // Campaigns forms
  const [gcCode, setGcCode] = useState('');
  const [gcAmountDollars, setGcAmountDollars] = useState('50');
  const [gcRecipientEmail, setGcRecipientEmail] = useState('');

  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerCtaPath, setBannerCtaPath] = useState('/shop');

  const [blogTitle, setBlogTitle] = useState('');
  const [blogCategory, setBlogCategory] = useState('Design Journal');
  const [blogExcerpt, setBlogExcerpt] = useState('');
  const [blogContent, setBlogContent] = useState('');

  // Logistics forms
  const [zoneName, setZoneName] = useState('');
  const [zoneCountries, setZoneCountries] = useState('Bangladesh, Singapore');
  const [zoneFlatDollars, setZoneFlatDollars] = useState('12');
  const [zoneFreeDollars, setZoneFreeDollars] = useState('200');
  const [zoneTaxPct, setZoneTaxPct] = useState('5');
  const [zoneDays, setZoneDays] = useState('2-4 Days');

  const [whName, setWhName] = useState('');
  const [whCode, setWhCode] = useState('');
  const [whCity, setWhCity] = useState('');
  const [whCountry, setWhCountry] = useState('');

  // Order status filter
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');

  // Confirmation modal state
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    action: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  const loadSectionData = useCallback(async () => {
    if (!firebaseUser || profile?.role !== 'admin') return;
    setLoadingData(true);
    try {
      if (section === 'overview') {
        const params = new URLSearchParams();
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);
        const res = await authFetch(`/api/admin/overview?${params.toString()}`);
        if (res.ok) setOverview(await res.json());
      } else if (section === 'products') {
        const [pRes, cRes, bRes] = await Promise.all([
          authFetch('/api/admin/products'),
          authFetch('/api/admin/categories'),
          authFetch('/api/admin/brands'),
        ]);
        if (pRes.ok) setProducts((await pRes.json()).products ?? []);
        if (cRes.ok) setCategories((await cRes.json()).categories ?? []);
        if (bRes.ok) setBrands((await bRes.json()).brands ?? []);
      } else if (section === 'categories') {
        const [cRes, bRes] = await Promise.all([
          authFetch('/api/admin/categories'),
          authFetch('/api/admin/brands'),
        ]);
        if (cRes.ok) setCategories((await cRes.json()).categories ?? []);
        if (bRes.ok) setBrands((await bRes.json()).brands ?? []);
      } else if (section === 'orders') {
        const res = await authFetch('/api/admin/orders');
        if (res.ok) setOrders((await res.json()).orders ?? []);
      } else if (section === 'refunds') {
        const [txRes, refRes] = await Promise.all([
          authFetch('/api/admin/payments'),
          authFetch('/api/admin/refunds'),
        ]);
        if (txRes.ok) setPaymentTxs((await txRes.json()).transactions ?? []);
        if (refRes.ok) setRefundList((await refRes.json()).refunds ?? []);
      } else if (section === 'vendors') {
        const res = await authFetch('/api/admin/vendors');
        if (res.ok) setVendorsList((await res.json()).vendors ?? []);
      } else if (section === 'engagement') {
        const [tRes, rRes, qRes, qtRes] = await Promise.all([
          authFetch('/api/admin/tickets'),
          authFetch('/api/admin/reviews'),
          authFetch('/api/admin/questions'),
          authFetch('/api/admin/quotes'),
        ]);
        if (tRes.ok) setTicketsList((await tRes.json()).tickets ?? []);
        if (rRes.ok) setReviewsList((await rRes.json()).reviews ?? []);
        if (qRes.ok) setQuestionsList((await qRes.json()).questions ?? []);
        if (qtRes.ok) setQuotesList((await qtRes.json()).quotes ?? []);
      } else if (section === 'campaigns') {
        const [gcRes, banRes, blRes] = await Promise.all([
          authFetch('/api/admin/gift-cards'),
          authFetch('/api/admin/banners'),
          authFetch('/api/admin/blog'),
        ]);
        if (gcRes.ok) setGiftCardsList((await gcRes.json()).giftCards ?? []);
        if (banRes.ok) setBannersList((await banRes.json()).banners ?? []);
        if (blRes.ok) setBlogList((await blRes.json()).posts ?? []);
      } else if (section === 'logistics') {
        const [zRes, wRes] = await Promise.all([
          authFetch('/api/admin/shipping-zones'),
          authFetch('/api/admin/warehouses'),
        ]);
        if (zRes.ok) setShippingZonesList((await zRes.json()).zones ?? []);
        if (wRes.ok) {
          const wData = await wRes.json();
          setWarehousesList(wData.warehouses ?? []);
          setStockMovementsList(wData.stockMovements ?? []);
        }
      } else if (section === 'customers') {
        const res = await authFetch('/api/admin/customers');
        if (res.ok) setCustomers((await res.json()).customers ?? []);
      } else if (section === 'coupons') {
        const res = await authFetch('/api/admin/coupons');
        if (res.ok) setCoupons((await res.json()).coupons ?? []);
      } else if (section === 'security') {
        const res = await authFetch('/api/admin/audit-logs');
        if (res.ok) setAuditLogsList((await res.json()).logs ?? []);
      }
    } catch {
      notify('Unable to load admin data.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, profile?.role, section, fromDate, toDate, notify]);

  useEffect(() => {
    void loadSectionData();
  }, [loadSectionData]);

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProdName('');
    setProdSku(`INF-${Math.floor(1000 + Math.random() * 9000)}`);
    setProdCategoryId(categories[0]?.id ? String(categories[0].id) : '');
    setProdBrandId(brands[0]?.id ? String(brands[0].id) : '');
    setProdType('physical');
    setProdStatus('published');
    setProdPriceDollars('');
    setProdCompareDollars('');
    setProdFlashDollars('');
    setProdStock('15');
    setProdMoq('1');
    setProdVideoUrl('');
    setProdShortDesc('');
    setProdDesc('');
    setProdImages([]);
    setProdFeatured(true);
    setProdNewArrival(true);
    setProdBestSeller(false);
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setProdName(p.name);
    setProdSku(p.sku);
    setProdCategoryId(p.categoryId ? String(p.categoryId) : '');
    setProdBrandId(p.brandId ? String(p.brandId) : '');
    setProdType(p.productType || 'physical');
    setProdStatus(p.status || 'published');
    setProdPriceDollars((p.priceCents / 100).toFixed(2));
    setProdCompareDollars(p.compareAtPriceCents ? (p.compareAtPriceCents / 100).toFixed(2) : '');
    setProdFlashDollars(p.flashSalePriceCents ? (p.flashSalePriceCents / 100).toFixed(2) : '');
    setProdStock(String(p.stock));
    setProdMoq(String(p.moq ?? 1));
    setProdVideoUrl(p.videoUrl ?? '');
    setProdShortDesc(p.shortDescription);
    setProdDesc(p.description);
    setProdImages(p.images ?? []);
    setProdFeatured(p.isFeatured);
    setProdNewArrival(p.isNewArrival);
    setProdBestSeller(p.isBestSeller);
    setProductModalOpen(true);
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      notify('Select a JPEG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      notify('Image must be smaller than 4 MB.', 'error');
      return;
    }

    setUploadingImage(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await authFetch('/api/admin/upload', {
          method: 'POST',
          body: JSON.stringify({
            mimeType: file.type,
            dataBase64: reader.result,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error ?? 'Upload failed.', 'error');
        } else {
          setProdImages((prev) => [...prev, data.url]);
          notify(
            data.persistent
              ? 'Image uploaded to persistent object storage.'
              : 'Image saved to local /uploads (ephemeral — configure OBJECT_STORAGE_* for persistence).',
            data.persistent ? 'success' : 'info',
          );
        }
      } catch {
        notify('Upload request failed.', 'error');
      } finally {
        setUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceCents = Math.round(Number(prodPriceDollars) * 100);
    if (!prodName.trim() || !prodSku.trim() || Number.isNaN(priceCents) || priceCents <= 0) {
      notify('Provide valid product name, SKU, and price.', 'error');
      return;
    }

    setSavingProduct(true);
    try {
      const payload = {
        name: prodName.trim(),
        sku: prodSku.trim().toUpperCase(),
        categoryId: prodCategoryId ? Number(prodCategoryId) : null,
        brandId: prodBrandId ? Number(prodBrandId) : null,
        productType: prodType,
        status: prodStatus,
        priceCents,
        compareAtPriceCents: prodCompareDollars ? Math.round(Number(prodCompareDollars) * 100) : null,
        flashSalePriceCents: prodFlashDollars ? Math.round(Number(prodFlashDollars) * 100) : null,
        stock: Math.max(0, Math.floor(Number(prodStock))),
        moq: Math.max(1, Math.floor(Number(prodMoq) || 1)),
        videoUrl: prodVideoUrl.trim(),
        shortDescription: prodShortDesc.trim(),
        description: prodDesc.trim() || prodShortDesc.trim(),
        images: prodImages,
        variants: editingProduct?.variants ?? [{ name: 'Edition', options: ['Standard'] }],
        specs: editingProduct?.specs ?? [],
        isFeatured: prodFeatured,
        isNewArrival: prodNewArrival,
        isBestSeller: prodBestSeller,
      };

      const url = editingProduct ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products';
      const method = editingProduct ? 'PUT' : 'POST';
      const res = await authFetch(url, { method, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Unable to save product.', 'error');
        return;
      }

      setProductModalOpen(false);
      notify(editingProduct ? 'Product updated.' : 'Product created.', 'success');
      await loadSectionData();
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = (p: Product) => {
    setConfirmState({
      title: 'Delete Product',
      description: `Permanently delete "${p.name}" (${p.sku}) from the store catalog?`,
      action: async () => {
        const res = await authFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
        if (res.ok) {
          notify('Product removed.', 'info');
          await loadSectionData();
        }
      },
    });
  };

  const handleBulkProducts = async (action: 'publish' | 'draft' | 'restock_10') => {
    if (selectedProductIds.length === 0) return;
    const res = await authFetch('/api/admin/products/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids: selectedProductIds, action }),
    });
    if (res.ok) {
      notify(`Updated ${selectedProductIds.length} products.`, 'success');
      setSelectedProductIds([]);
      await loadSectionData();
    }
  };

  const handleCsvImport = async () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      notify('Include a header row and at least one product line.', 'error');
      return;
    }
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      return {
        name: cols[0] ?? '',
        sku: cols[1] ?? '',
        priceDollars: Number(cols[2] ?? 0),
        stock: Number(cols[3] ?? 10),
        shortDescription: cols[4] ?? cols[0] ?? '',
      };
    });
    const res = await authFetch('/api/admin/products/import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Imported ${data.imported} product(s).`, 'success');
      setCsvImportOpen(false);
      await loadSectionData();
    } else {
      notify(data.error ?? 'CSV import failed.', 'error');
    }
  };

  const handleQuickStock = async (p: Product, delta: number) => {
    const nextStock = Math.max(0, p.stock + delta);
    const res = await authFetch(`/api/admin/products/${p.id}`, {
      method: 'PUT',
      body: JSON.stringify({ stock: nextStock }),
    });
    if (res.ok) {
      setProducts((prev) => prev.map((item) => (item.id === p.id ? { ...item, stock: nextStock } : item)));
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const res = await authFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: catName.trim(), description: catDesc.trim(), imageUrl: catImg.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error ?? 'Unable to add category.', 'error');
      return;
    }
    setCatName('');
    setCatDesc('');
    setCatImg('');
    notify('Category created.', 'success');
    await Promise.all([loadSectionData(), refreshCategories()]);
  };

  const handleDeleteCategory = (cat: Category) => {
    setConfirmState({
      title: 'Delete Category',
      description: `Delete category "${cat.name}"? Products inside it will become uncategorized.`,
      action: async () => {
        const res = await authFetch(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
        if (res.ok) {
          notify('Category deleted.', 'info');
          await Promise.all([loadSectionData(), refreshCategories()]);
        }
      },
    });
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    const res = await authFetch('/api/admin/brands', {
      method: 'POST',
      body: JSON.stringify({
        name: brandName.trim(),
        country: brandCountry.trim() || 'Global',
        description: brandDesc.trim(),
        isFeatured: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error ?? 'Unable to create brand.', 'error');
      return;
    }
    setBrandName('');
    setBrandDesc('');
    notify('Brand added.', 'success');
    await loadSectionData();
  };

  const handleDeleteBrand = async (id: number) => {
    const res = await authFetch(`/api/admin/brands/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setBrands((prev) => prev.filter((b) => b.id !== id));
      notify('Brand deleted.', 'info');
    }
  };

  const handleUpdateOrder = async (
    orderId: number,
    updates: {
      status?: string;
      paymentStatus?: string;
      trackingNote?: string;
      courierName?: string;
      courierTrackingCode?: string;
    },
  ) => {
    const res = await authFetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const data = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...data.order } : o)));
      notify('Order updated.', 'success');
    } else {
      notify('Could not update order.', 'error');
    }
  };

  const handleBulkOrders = async (status: 'confirmed' | 'processing' | 'shipped' | 'delivered') => {
    if (selectedOrderIds.length === 0) return;
    const res = await authFetch('/api/admin/orders/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids: selectedOrderIds, status }),
    });
    if (res.ok) {
      notify(`Updated ${selectedOrderIds.length} orders to ${status}.`, 'success');
      setSelectedOrderIds([]);
      await loadSectionData();
    }
  };

  const handleUpdateRefund = async (id: number, status: 'approved' | 'processed' | 'rejected') => {
    const res = await authFetch(`/api/admin/refunds/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(`Refund #${id} marked ${status}.`, 'success');
      await loadSectionData();
    }
  };

  const handleUpdateVendor = async (id: number, updates: { status?: string; commissionRatePct?: number }) => {
    const res = await authFetch(`/api/admin/vendors/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      notify('Vendor updated.', 'success');
      await loadSectionData();
    }
  };

  const handleVendorPayout = async (id: number) => {
    const res = await authFetch(`/api/admin/vendors/${id}/payout`, {
      method: 'POST',
      body: JSON.stringify({ method: 'Bank Transfer', referenceNote: 'Admin Settlement' }),
    });
    const data = await res.json();
    if (res.ok) {
      notify('Vendor payout settled.', 'success');
      await loadSectionData();
    } else {
      notify(data.error ?? 'Payout failed.', 'error');
    }
  };

  const handleToggleRole = async (cust: AdminCustomerRow) => {
    const nextRole = cust.role === 'admin' ? 'customer' : 'admin';
    const res = await authFetch(`/api/admin/customers/${cust.id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: nextRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error ?? 'Could not update role.', 'error');
      return;
    }
    setCustomers((prev) => prev.map((c) => (c.id === cust.id ? { ...c, role: nextRole } : c)));
    notify(`Updated ${cust.email} to ${nextRole}.`, 'success');
  };

  const handleUpdateCustomerGroup = async (cust: AdminCustomerRow, group: 'retail' | 'b2b' | 'vip') => {
    const res = await authFetch(`/api/admin/customers/${cust.id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: cust.role, customerGroup: group }),
    });
    if (res.ok) {
      setCustomers((prev) => prev.map((c) => (c.id === cust.id ? { ...c, customerGroup: group } : c)));
      notify(`Customer group set to ${group.toUpperCase()}.`, 'success');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({
        code: couponCode.trim().toUpperCase(),
        discountType: couponType,
        discountValue:
          couponType === 'percentage'
            ? Number(couponValue)
            : Math.round(Number(couponValue) * 100),
        minOrderCents: Math.round(Number(couponMinOrder || 0) * 100),
        maxUses: couponMaxUses ? Number(couponMaxUses) : null,
        expiresAt: couponExpiresAt ? `${couponExpiresAt}T23:59:59Z` : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error ?? 'Could not create coupon.', 'error');
      return;
    }
    setCouponCode('');
    setCouponExpiresAt('');
    notify('Coupon created.', 'success');
    await loadSectionData();
  };

  const handleToggleCoupon = async (c: Coupon) => {
    const res = await authFetch(`/api/admin/coupons/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !c.isActive }),
    });
    if (res.ok) {
      setCoupons((prev) => prev.map((item) => (item.id === c.id ? { ...item, isActive: !c.isActive } : item)));
    }
  };

  const handleDeleteCoupon = (c: Coupon) => {
    setConfirmState({
      title: 'Delete Coupon',
      description: `Delete coupon code "${c.code}"? Customers will no longer be able to apply it.`,
      action: async () => {
        const res = await authFetch(`/api/admin/coupons/${c.id}`, { method: 'DELETE' });
        if (res.ok) {
          setCoupons((prev) => prev.filter((item) => item.id !== c.id));
          notify('Coupon deleted.', 'info');
        }
      },
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings: settingsForm }),
    });
    if (res.ok) {
      await refreshSettings();
      notify('Website settings saved.', 'success');
    } else {
      notify('Unable to save settings.', 'error');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Verifying administrator access...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-slate-400 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">Admin Portal</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sign in with an administrator account to access inventory, order fulfillment, and store settings.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full py-3 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full py-2.5 text-sm text-slate-600 dark:text-slate-300 hover:text-slate-950"
            >
              Return to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (profile?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">Access Restricted</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Signed in as <span className="font-medium text-slate-900 dark:text-white">{profile?.email}</span>. Administrator role verified in PostgreSQL is required to access this workspace.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-6 py-2.5 bg-slate-950 text-white text-sm font-medium rounded-lg"
          >
            Back to Storefront
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview & Analytics', icon: LayoutDashboard },
    { id: 'products', label: 'Products & Inventory', icon: Package },
    { id: 'categories', label: 'Categories & Brands', icon: FolderTree },
    { id: 'orders', label: 'Orders & Dispatch', icon: ShoppingCart },
    { id: 'refunds', label: 'Payments & Refunds', icon: CreditCard },
    { id: 'vendors', label: 'Marketplace Vendors', icon: Building2 },
    { id: 'engagement', label: 'Tickets, Q&A & B2B', icon: MessageSquare },
    { id: 'campaigns', label: 'Gift Cards & Banners', icon: Megaphone },
    { id: 'logistics', label: 'Shipping & Warehouses', icon: Truck },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'coupons', label: 'Coupons', icon: Tag },
    { id: 'settings', label: 'Website Settings', icon: Settings },
    { id: 'security', label: 'Security Audit Logs', icon: ShieldCheck },
  ];

  const filteredOrders =
    orderStatusFilter === 'all' ? orders : orders.filter((o) => o.status === orderStatusFilter);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] text-slate-950 dark:text-slate-100 flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-950 text-slate-300 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-800">
          <span className="font-display text-base font-bold text-white tracking-tight">
            INFINITY ADMIN
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-lg transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <p className="text-xs text-slate-400 truncate px-2">{profile.email}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Storefront</span>
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-700 dark:text-slate-300"
              aria-label="Open admin sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              {navItems.find((i) => i.id === section)?.label}
            </h1>
          </div>

          {section === 'products' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCsvImportOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 dark:border-slate-700 text-xs font-medium rounded-lg hover:border-slate-950"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>CSV Import</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'infinity-products.csv',
                    ['ID', 'SKU', 'Name', 'Category', 'PriceCents', 'Stock', 'Status'],
                    products.map((p) => [p.id, p.sku, p.name, p.categoryName || '', p.priceCents, p.stock, p.status || 'published']),
                  )
                }
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 dark:border-slate-700 text-xs font-medium rounded-lg hover:border-slate-950"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={openCreateProduct}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            </div>
          )}

          {section === 'orders' && orders.length > 0 && (
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'infinity-orders.csv',
                  ['OrderNumber', 'Customer', 'Email', 'TotalCents', 'PaymentMethod', 'PaymentStatus', 'Status', 'Date'],
                  orders.map((o) => [
                    o.orderNumber,
                    o.customerName,
                    o.customerEmail,
                    o.totalCents,
                    o.paymentMethod,
                    o.paymentStatus,
                    o.status,
                    o.createdAt,
                  ]),
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 dark:border-slate-700 text-xs font-medium rounded-lg hover:border-slate-950"
            >
              <Download className="w-4 h-4" />
              <span>Export Orders CSV</span>
            </button>
          )}
        </header>

        <main className="p-4 sm:p-8 flex-1 max-w-7xl w-full mx-auto space-y-8">
          {loadingData && (
            <div className="text-xs text-slate-500 font-mono">Refreshing workspace data...</div>
          )}

          {/* 1. OVERVIEW & ANALYTICS */}
          {section === 'overview' && overview && (
            <>
              {overview.storage && !overview.storage.persistent && (
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-4 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold">Ephemeral Local Media Storage Active:</span>{' '}
                    {overview.storage.ephemeralWarning ||
                      'Configure OBJECT_STORAGE_* environment variables for persistent Cloudflare R2/S3/GCS media uploads.'}
                  </div>
                  {overview.storage.missingEnvVars?.length > 0 && (
                    <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
                      Missing: {overview.storage.missingEnvVars.join(', ')}
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Analytics Window:</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <span>to</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  {(fromDate || toDate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFromDate('');
                        setToDate('');
                      }}
                      className="text-blue-600 hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-3 text-xs font-mono text-slate-500">
                  <span>Avg Order: {formatMoney(overview.metrics.avgOrderValueCents ?? 0)}</span>
                  <span>· Open Tickets: {overview.metrics.openTickets ?? 0}</span>
                  <span>· Pending Refunds: {overview.metrics.pendingRefunds ?? 0}</span>
                  <span>· Pending Vendors: {overview.metrics.pendingVendors ?? 0}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Total Revenue</p>
                  <p className="font-mono text-2xl font-bold mt-2 tabular-nums">
                    {formatMoney(overview.metrics.totalRevenueCents)}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Non-cancelled orders</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Total Orders</p>
                  <p className="font-mono text-2xl font-bold mt-2 tabular-nums">
                    {overview.metrics.totalOrders}
                  </p>
                  <p className="text-xs text-blue-600 mt-1 tabular-nums">
                    {overview.metrics.pendingOrders} awaiting fulfillment
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Customers</p>
                  <p className="font-mono text-2xl font-bold mt-2 tabular-nums">
                    {overview.metrics.totalCustomers}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Registered accounts</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Catalog & Inventory</p>
                  <p className="font-mono text-2xl font-bold mt-2 tabular-nums">
                    {overview.metrics.totalProducts}
                  </p>
                  <p className="text-xs text-amber-700 mt-1 tabular-nums">
                    {overview.metrics.lowStockCount} low-stock alerts
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold">Revenue by Category</h2>
                    <BarChart3 className="w-4 h-4 text-slate-400" />
                  </div>
                  {overview.categorySales.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">
                      Category sales analytics will populate once orders are placed.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {overview.categorySales.map((row) => {
                        const maxRev = Math.max(...overview.categorySales.map((c) => c.revenueCents), 1);
                        const pct = Math.round((row.revenueCents / maxRev) * 100);
                        return (
                          <div key={row.categoryName} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium">{row.categoryName}</span>
                              <span className="font-mono text-slate-500 tabular-nums">
                                {row.unitsSold} units · {formatMoney(row.revenueCents)}
                              </span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                  <h2 className="font-display text-base font-semibold">Fulfillment Status Breakdown</h2>
                  {overview.statusBreakdown.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">No orders recorded yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {overview.statusBreakdown.map((st) => (
                        <div
                          key={st.status}
                          className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
                        >
                          <span className="capitalize font-medium">{st.status}</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {st.count} orders · {formatMoney(st.revenueCents)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold">Recent Orders</h2>
                    <button
                      type="button"
                      onClick={() => setSection('orders')}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Manage All
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-3 px-4 font-medium">Order</th>
                          <th className="py-3 px-4 font-medium">Customer</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {overview.recentOrders.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-slate-500">
                              No orders placed yet.
                            </td>
                          </tr>
                        ) : (
                          overview.recentOrders.map((o) => (
                            <tr key={o.id}>
                              <td className="py-3 px-4 font-mono font-semibold">{o.orderNumber}</td>
                              <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{o.customerName}</td>
                              <td className="py-3 px-4 capitalize">{o.status}</td>
                              <td className="py-3 px-4 font-mono text-right font-semibold tabular-nums">
                                {formatMoney(o.totalCents)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold">Low Stock Inventory</h2>
                    <button
                      type="button"
                      onClick={() => setSection('products')}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Restock
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {overview.lowStockProducts.map((p) => (
                      <div key={p.id} className="px-6 py-3 flex items-center justify-between text-xs">
                        <div className="min-w-0 pr-3">
                          <p className="font-medium truncate">{p.name}</p>
                          <p className="font-mono text-slate-400">{p.sku}</p>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            p.stock <= 5 ? 'text-red-600' : 'text-amber-700'
                          }`}
                        >
                          {p.stock} left
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* 2. PRODUCTS & INVENTORY */}
          {section === 'products' && (
            <div className="space-y-4">
              {csvImportOpen && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold">Batch CSV Product Importer</p>
                    <button type="button" onClick={() => setCsvImportOpen(false)} className="text-xs text-slate-500">
                      Close
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    className="w-full p-3 text-xs font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleCsvImport}
                    className="px-4 py-2 bg-blue-600 text-white text-xs font-medium rounded-lg"
                  >
                    Import Products
                  </button>
                </div>
              )}

              {selectedProductIds.length > 0 && (
                <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-blue-900 dark:text-blue-200">
                    {selectedProductIds.length} selected
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleBulkProducts('publish')}
                      className="px-3 py-1 bg-white dark:bg-slate-900 border border-blue-300 rounded-md font-medium"
                    >
                      Set Published
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkProducts('draft')}
                      className="px-3 py-1 bg-white dark:bg-slate-900 border border-blue-300 rounded-md font-medium"
                    >
                      Set Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkProducts('restock_10')}
                      className="px-3 py-1 bg-blue-600 text-white rounded-md font-medium"
                    >
                      Restock +10
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-3.5 px-3">
                          <input
                            type="checkbox"
                            checked={products.length > 0 && selectedProductIds.length === products.length}
                            onChange={(e) =>
                              setSelectedProductIds(e.target.checked ? products.map((p) => p.id) : [])
                            }
                          />
                        </th>
                        <th className="py-3.5 px-4 font-medium">Product</th>
                        <th className="py-3.5 px-4 font-medium">SKU</th>
                        <th className="py-3.5 px-4 font-medium">Category</th>
                        <th className="py-3.5 px-4 font-medium">Price</th>
                        <th className="py-3.5 px-4 font-medium">Stock</th>
                        <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              checked={selectedProductIds.includes(p.id)}
                              onChange={(e) =>
                                setSelectedProductIds((prev) =>
                                  e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                                )
                              }
                            />
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-12 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                                <ProductImage src={p.images?.[0]} alt={p.name} aspectClass="aspect-square" />
                              </div>
                              <div>
                                <p className="font-semibold">{p.name}</p>
                                <p className="text-slate-400">
                                  {p.status || 'published'} · {p.isDemo ? 'Demo' : 'Live'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500">{p.sku}</td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{p.categoryName || '—'}</td>
                          <td className="py-3 px-4 font-mono font-semibold tabular-nums">
                            {formatMoney(p.priceCents)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleQuickStock(p, -1)}
                                className="px-2 py-0.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                -
                              </button>
                              <span className="font-mono font-semibold w-8 text-center tabular-nums">
                                {p.stock}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleQuickStock(p, 5)}
                                className="px-2 py-0.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                +5
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md hover:border-slate-950 font-medium"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p)}
                              className="p-1.5 text-slate-400 hover:text-red-600"
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. CATEGORIES & BRANDS */}
          {section === 'categories' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <form
                  onSubmit={handleCreateCategory}
                  className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
                >
                  <h2 className="font-display text-base font-semibold">Add Category</h2>
                  <div>
                    <label className="block text-xs font-medium mb-1">Name</label>
                    <input
                      type="text"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="Workspace Hardware"
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Description</label>
                    <textarea
                      rows={3}
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Image URL (optional)</label>
                    <input
                      type="text"
                      value={catImg}
                      onChange={(e) => setCatImg(e.target.value)}
                      placeholder="/src/assets/images/..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-xs font-medium rounded-lg"
                  >
                    Create Category
                  </button>
                </form>

                <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {categories.map((cat) => (
                    <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold">{cat.name}</p>
                        <p className="text-xs text-slate-500">
                          /{cat.slug} · <span className="font-mono tabular-nums">{cat.productCount ?? 0} products</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        className="p-2 text-slate-400 hover:text-red-600"
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <form
                  onSubmit={handleCreateBrand}
                  className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
                >
                  <h2 className="font-display text-base font-semibold">Add Brand</h2>
                  <input
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="Brand name"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <input
                    type="text"
                    value={brandCountry}
                    onChange={(e) => setBrandCountry(e.target.value)}
                    placeholder="Country (e.g. Switzerland)"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <input
                    type="text"
                    value={brandDesc}
                    onChange={(e) => setBrandDesc(e.target.value)}
                    placeholder="Short description"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-xs font-medium rounded-lg"
                  >
                    Create Brand
                  </button>
                </form>

                <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {brands.map((b) => (
                    <div key={b.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold">{b.name}</p>
                        <p className="text-xs text-slate-500">
                          {b.country} · /{b.slug}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteBrand(b.id)}
                        className="p-2 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. ORDERS */}
          {section === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {['all', 'pending', 'confirmed', 'placed', 'processing', 'shipped', 'delivered', 'cancelled'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg capitalize border transition-colors ${
                      orderStatusFilter === st
                        ? 'bg-slate-950 text-white border-slate-950 dark:bg-blue-600 dark:border-blue-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {selectedOrderIds.length > 0 && (
                <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-blue-900 dark:text-blue-200">
                    {selectedOrderIds.length} order(s) selected
                  </span>
                  <div className="flex gap-2">
                    {(['confirmed', 'processing', 'shipped', 'delivered'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleBulkOrders(st)}
                        className="px-3 py-1 bg-white dark:bg-slate-900 border border-blue-300 rounded-md capitalize font-medium"
                      >
                        Mark {st}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-4">
                {filteredOrders.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
                    No orders match this status filter.
                  </div>
                ) : (
                  filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={selectedOrderIds.includes(order.id)}
                            onChange={(e) =>
                              setSelectedOrderIds((prev) =>
                                e.target.checked ? [...prev, order.id] : prev.filter((id) => id !== order.id),
                              )
                            }
                          />
                          <div>
                            <p className="font-mono text-sm font-bold">{order.orderNumber}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {order.customerName} ({order.customerEmail}) · {order.customerPhone}
                            </p>
                            <p className="text-xs text-slate-500">
                              {order.shippingAddress}, {order.shippingCity}, {order.shippingPostalCode},{' '}
                              {order.shippingCountry}
                            </p>
                          </div>
                        </div>

                        <div className="text-right space-y-1">
                          <p className="font-mono text-base font-bold tabular-nums">
                            {formatMoney(order.totalCents)}
                          </p>
                          <p className="text-xs font-mono text-slate-500">
                            {order.paymentMethod.toUpperCase()} · {order.paymentStatus}
                          </p>
                          {(order.paymentSenderNumber || order.paymentTrxId) && (
                            <p className="text-xs font-mono text-blue-700 bg-blue-50 px-2 py-0.5 rounded inline-block">
                              {order.paymentSenderNumber} · TrxID: {order.paymentTrxId}
                            </p>
                          )}
                          <div>
                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(order)}
                              className="text-xs text-blue-600 hover:underline font-medium"
                            >
                              View Invoice
                            </button>
                          </div>
                        </div>
                      </div>

                      {order.paymentStatus === 'pending_verification' && (
                        <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
                          <span className="text-blue-900 dark:text-blue-200 font-medium">
                            Verify {order.paymentMethod === 'bkash' ? 'bKash' : 'Nagad'} transfer from{' '}
                            <span className="font-mono">{order.paymentSenderNumber}</span> (TrxID:{' '}
                            <span className="font-mono font-bold">{order.paymentTrxId}</span>)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateOrder(order.id, {
                                paymentStatus: 'paid',
                                status:
                                  order.status === 'placed' || order.status === 'pending'
                                    ? 'confirmed'
                                    : order.status,
                                trackingNote: `${order.paymentMethod === 'bkash' ? 'bKash' : 'Nagad'} payment verified (TrxID: ${order.paymentTrxId}). Preparing shipment.`,
                              })
                            }
                            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors"
                          >
                            Verify & Mark Paid
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Fulfillment Status
                          </label>
                          <select
                            value={order.status}
                            onChange={(e) => handleUpdateOrder(order.id, { status: e.target.value })}
                            className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="placed">Placed (Legacy)</option>
                            <option value="processing">Processing</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Payment Status
                          </label>
                          <select
                            value={order.paymentStatus}
                            onChange={(e) =>
                              handleUpdateOrder(order.id, { paymentStatus: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                          >
                            <option value="pending_cod">Pending COD</option>
                            <option value="pending_verification">Pending Verification (bKash/Nagad)</option>
                            <option value="demo_authorized">Demo Authorized</option>
                            <option value="paid">Paid</option>
                            <option value="failed">Failed</option>
                            <option value="refunded">Refunded</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Courier Name
                          </label>
                          <input
                            type="text"
                            defaultValue={order.courierName ?? ''}
                            placeholder="DHL / Steadfast"
                            onBlur={(e) => {
                              if (e.target.value !== (order.courierName ?? '')) {
                                void handleUpdateOrder(order.id, { courierName: e.target.value });
                              }
                            }}
                            className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Courier Tracking
                          </label>
                          <input
                            type="text"
                            defaultValue={order.courierTrackingCode ?? ''}
                            placeholder="TRK-..."
                            onBlur={(e) => {
                              if (e.target.value !== (order.courierTrackingCode ?? '')) {
                                void handleUpdateOrder(order.id, { courierTrackingCode: e.target.value });
                              }
                            }}
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Tracking Note
                          </label>
                          <input
                            type="text"
                            defaultValue={order.trackingNote}
                            onBlur={(e) => {
                              if (e.target.value !== order.trackingNote) {
                                void handleUpdateOrder(order.id, { trackingNote: e.target.value });
                              }
                            }}
                            className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 5. PAYMENTS & REFUNDS */}
          {section === 'refunds' && (
            <div className="space-y-8">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-semibold">Refund & RMA Queue</h2>
                {refundList.length === 0 ? (
                  <p className="text-xs text-slate-500">No return or refund requests.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {refundList.map((r) => (
                      <div key={r.id} className="py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                        <div>
                          <p className="font-semibold">
                            RMA #{r.id} · Order {r.orderNumber} · <span className="uppercase">{r.type}</span>
                          </p>
                          <p className="text-slate-500">{r.customerEmail} · Refund to: {r.refundTo}</p>
                          <p className="mt-1">{r.reason}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold mr-2">{formatMoney(r.amountCents)}</span>
                          <span className="px-2 py-0.5 border border-slate-200 dark:border-slate-700 rounded uppercase">
                            {r.status}
                          </span>
                          {r.status !== 'processed' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUpdateRefund(r.id, 'approved')}
                                className="px-2.5 py-1 border border-slate-300 rounded hover:border-slate-950"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateRefund(r.id, 'processed')}
                                className="px-2.5 py-1 bg-blue-600 text-white rounded"
                              >
                                Process
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateRefund(r.id, 'rejected')}
                                className="px-2.5 py-1 text-red-600 border border-red-200 rounded"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="font-display text-base font-semibold">Payment Transactions Ledger</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-3 px-4">Order ID</th>
                        <th className="py-3 px-4">Provider</th>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paymentTxs.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-3 px-4 font-mono">#{tx.orderId}</td>
                          <td className="py-3 px-4 uppercase font-mono">{tx.provider}</td>
                          <td className="py-3 px-4 font-mono text-slate-500">{tx.transactionRef || '—'}</td>
                          <td className="py-3 px-4">{tx.status}</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold">{formatMoney(tx.amountCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 6. VENDORS */}
          {section === 'vendors' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {vendorsList.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">No marketplace vendor applications yet.</div>
              ) : (
                vendorsList.map((v) => (
                  <div key={v.id} className="p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div>
                      <p className="text-sm font-semibold">{v.storeName}</p>
                      <p className="text-slate-500">
                        /store/{v.slug} · {v.contactEmail} · Status:{' '}
                        <span className="uppercase font-semibold">{v.status}</span>
                      </p>
                      <p className="font-mono text-slate-600 dark:text-slate-300 mt-1">
                        Commission: {v.commissionRatePct}% · Total Earned: {formatMoney(v.totalEarningsCents)} · Pending Payout:{' '}
                        {formatMoney(v.pendingPayoutCents)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {v.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateVendor(v.id, { status: 'approved' })}
                          className="px-3 py-1.5 bg-blue-600 text-white rounded-md font-medium"
                        >
                          Approve
                        </button>
                      )}
                      {v.status !== 'suspended' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateVendor(v.id, { status: 'suspended' })}
                          className="px-3 py-1.5 border border-red-300 text-red-600 rounded-md font-medium"
                        >
                          Suspend
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={v.pendingPayoutCents <= 0}
                        onClick={() => handleVendorPayout(v.id)}
                        className="px-3 py-1.5 bg-slate-950 dark:bg-slate-800 text-white rounded-md font-medium disabled:opacity-40"
                      >
                        Settle Payout
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 7. ENGAGEMENT (TICKETS, REVIEWS, Q&A, QUOTES) */}
          {section === 'engagement' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {(['tickets', 'reviews', 'questions', 'quotes'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEngagementTab(t)}
                    className={`px-4 py-2 text-xs font-medium rounded-lg capitalize border ${
                      engagementTab === t
                        ? 'bg-slate-950 text-white border-slate-950 dark:bg-blue-600 dark:border-blue-600'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {t === 'quotes' ? 'B2B RFQ Quotes' : t === 'questions' ? 'Product Q&A' : t}
                  </button>
                ))}
              </div>

              {engagementTab === 'tickets' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {ticketsList.map((tk) => (
                    <div key={tk.id} className="p-5 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <p className="font-mono font-bold">{tk.ticketNumber} · {tk.topic}</p>
                        <select
                          value={tk.status}
                          onChange={async (e) => {
                            await authFetch(`/api/admin/tickets/${tk.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: e.target.value, adminReply: tk.adminReply }),
                            });
                            await loadSectionData();
                          }}
                          className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                        >
                          <option value="open">open</option>
                          <option value="in_progress">in_progress</option>
                          <option value="resolved">resolved</option>
                        </select>
                      </div>
                      <p className="text-slate-500">{tk.name} ({tk.email})</p>
                      <p>{tk.message}</p>
                      <input
                        type="text"
                        defaultValue={tk.adminReply}
                        placeholder="Type reply & press Tab/blur to save..."
                        onBlur={async (e) => {
                          if (e.target.value !== tk.adminReply) {
                            await authFetch(`/api/admin/tickets/${tk.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: 'in_progress', adminReply: e.target.value }),
                            });
                            notify('Reply saved.', 'success');
                          }
                        }}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              )}

              {engagementTab === 'reviews' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {reviewsList.map((rv) => (
                    <div key={rv.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <p className="font-semibold">
                          {rv.productName} · {rv.rating}/5 by {rv.authorName}
                        </p>
                        <p className="text-slate-500 mt-1">{rv.comment}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/reviews/${rv.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ isPublished: !rv.isPublished }),
                          });
                          await loadSectionData();
                        }}
                        className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md"
                      >
                        {rv.isPublished ? 'Published (Hide)' : 'Hidden (Publish)'}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {engagementTab === 'questions' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {questionsList.map((q) => (
                    <div key={q.id} className="p-4 space-y-2 text-xs">
                      <p className="font-semibold">{q.productName} · Q by {q.authorName}: "{q.question}"</p>
                      <input
                        type="text"
                        defaultValue={q.answer}
                        placeholder="Write official answer & blur to publish..."
                        onBlur={async (e) => {
                          if (e.target.value !== q.answer) {
                            await authFetch(`/api/admin/questions/${q.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ answer: e.target.value, isPublished: true }),
                            });
                            notify('Answer published.', 'success');
                          }
                        }}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              )}

              {engagementTab === 'quotes' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {quotesList.map((qt) => (
                    <div key={qt.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div>
                        <p className="font-semibold">
                          {qt.companyName} · {qt.contactName} ({qt.email})
                        </p>
                        <p className="text-slate-500">
                          {qt.productId ? `Product #${qt.productId}` : 'General Catalog'} · Qty: {qt.quantity} · Status:{' '}
                          {qt.status}
                        </p>
                        {qt.notes && <p className="mt-1">{qt.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/quotes/${qt.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: 'quoted' }),
                          });
                          await loadSectionData();
                        }}
                        className="px-3 py-1.5 bg-blue-600 text-white rounded-md"
                      >
                        Mark Quoted
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 8. CAMPAIGNS (GIFT CARDS, BANNERS, BLOG) */}
          {section === 'campaigns' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h2 className="font-display text-base font-semibold">Gift Cards</h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await authFetch('/api/admin/gift-cards', {
                      method: 'POST',
                      body: JSON.stringify({
                        code: gcCode.trim() || undefined,
                        amountCents: Math.round(Number(gcAmountDollars) * 100),
                        recipientEmail: gcRecipientEmail,
                      }),
                    });
                    if (res.ok) {
                      setGcCode('');
                      setGcRecipientEmail('');
                      notify('Gift card issued.', 'success');
                      await loadSectionData();
                    }
                  }}
                  className="space-y-2 text-xs"
                >
                  <input
                    type="text"
                    value={gcCode}
                    onChange={(e) => setGcCode(e.target.value)}
                    placeholder="Code (optional, auto-generated)"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg font-mono uppercase"
                  />
                  <input
                    type="number"
                    min="5"
                    value={gcAmountDollars}
                    onChange={(e) => setGcAmountDollars(e.target.value)}
                    placeholder="Amount ($)"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg font-mono"
                  />
                  <input
                    type="email"
                    value={gcRecipientEmail}
                    onChange={(e) => setGcRecipientEmail(e.target.value)}
                    placeholder="Recipient email (optional)"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <button type="submit" className="w-full py-2 bg-slate-950 dark:bg-blue-600 text-white rounded-lg font-medium">
                    Issue Gift Card
                  </button>
                </form>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {giftCardsList.map((g) => (
                    <div key={g.id} className="py-2 flex justify-between">
                      <span className="font-mono font-bold">{g.code}</span>
                      <span className="font-mono">{formatMoney(g.balanceCents)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h2 className="font-display text-base font-semibold">Promotional Banners</h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await authFetch('/api/admin/banners', {
                      method: 'POST',
                      body: JSON.stringify({
                        title: bannerTitle,
                        subtitle: bannerSubtitle,
                        ctaPath: bannerCtaPath,
                        placement: 'deal',
                      }),
                    });
                    if (res.ok) {
                      setBannerTitle('');
                      setBannerSubtitle('');
                      notify('Banner created.', 'success');
                      await loadSectionData();
                    }
                  }}
                  className="space-y-2 text-xs"
                >
                  <input
                    type="text"
                    required
                    value={bannerTitle}
                    onChange={(e) => setBannerTitle(e.target.value)}
                    placeholder="Headline"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <input
                    type="text"
                    value={bannerSubtitle}
                    onChange={(e) => setBannerSubtitle(e.target.value)}
                    placeholder="Subtitle"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <input
                    type="text"
                    value={bannerCtaPath}
                    onChange={(e) => setBannerCtaPath(e.target.value)}
                    placeholder="Target path (/shop)"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <button type="submit" className="w-full py-2 bg-slate-950 dark:bg-blue-600 text-white rounded-lg font-medium">
                    Add Banner
                  </button>
                </form>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {bannersList.map((b) => (
                    <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{b.title}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/banners/${b.id}`, { method: 'DELETE' });
                          await loadSectionData();
                        }}
                        className="text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h2 className="font-display text-base font-semibold">Journal & Editorial Posts</h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await authFetch('/api/admin/blog', {
                      method: 'POST',
                      body: JSON.stringify({
                        title: blogTitle,
                        category: blogCategory,
                        excerpt: blogExcerpt,
                        content: blogContent,
                      }),
                    });
                    if (res.ok) {
                      setBlogTitle('');
                      setBlogExcerpt('');
                      setBlogContent('');
                      notify('Article published.', 'success');
                      await loadSectionData();
                    }
                  }}
                  className="space-y-2 text-xs"
                >
                  <input
                    type="text"
                    required
                    value={blogTitle}
                    onChange={(e) => setBlogTitle(e.target.value)}
                    placeholder="Article title"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <input
                    type="text"
                    value={blogCategory}
                    onChange={(e) => setBlogCategory(e.target.value)}
                    placeholder="Category"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={blogExcerpt}
                    onChange={(e) => setBlogExcerpt(e.target.value)}
                    placeholder="Short excerpt"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <textarea
                    rows={3}
                    required
                    value={blogContent}
                    onChange={(e) => setBlogContent(e.target.value)}
                    placeholder="Article content..."
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                  <button type="submit" className="w-full py-2 bg-slate-950 dark:bg-blue-600 text-white rounded-lg font-medium">
                    Publish Article
                  </button>
                </form>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {blogList.map((post) => (
                    <div key={post.id} className="py-2">
                      <p className="font-medium truncate">{post.title}</p>
                      <p className="text-slate-500">{post.category}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 9. LOGISTICS & WAREHOUSES */}
          {section === 'logistics' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                  <h2 className="font-display text-base font-semibold">Shipping Zones & Tax Rules</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await authFetch('/api/admin/shipping-zones', {
                        method: 'POST',
                        body: JSON.stringify({
                          name: zoneName,
                          countries: zoneCountries.split(',').map((c) => c.trim()).filter(Boolean),
                          flatRateCents: Math.round(Number(zoneFlatDollars) * 100),
                          freeThresholdCents: Math.round(Number(zoneFreeDollars) * 100),
                          taxRateBps: Math.round(Number(zoneTaxPct) * 100),
                          estimatedDays: zoneDays,
                        }),
                      });
                      if (res.ok) {
                        setZoneName('');
                        notify('Shipping zone created.', 'success');
                        await loadSectionData();
                      }
                    }}
                    className="grid grid-cols-2 gap-2 text-xs"
                  >
                    <input
                      type="text"
                      required
                      value={zoneName}
                      onChange={(e) => setZoneName(e.target.value)}
                      placeholder="Zone Name"
                      className="col-span-2 px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <input
                      type="text"
                      value={zoneCountries}
                      onChange={(e) => setZoneCountries(e.target.value)}
                      placeholder="Countries (comma separated)"
                      className="col-span-2 px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <input
                      type="number"
                      value={zoneFlatDollars}
                      onChange={(e) => setZoneFlatDollars(e.target.value)}
                      placeholder="Flat ($)"
                      className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <input
                      type="number"
                      value={zoneFreeDollars}
                      onChange={(e) => setZoneFreeDollars(e.target.value)}
                      placeholder="Free over ($)"
                      className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={zoneTaxPct}
                      onChange={(e) => setZoneTaxPct(e.target.value)}
                      placeholder="Tax (%)"
                      className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <input
                      type="text"
                      value={zoneDays}
                      onChange={(e) => setZoneDays(e.target.value)}
                      placeholder="ETA (e.g. 2-4 Days)"
                      className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <button type="submit" className="col-span-2 py-2 bg-slate-950 dark:bg-blue-600 text-white rounded-lg font-medium">
                      Add Shipping Zone
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {shippingZonesList.map((z) => (
                      <div key={z.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold">{z.name}</p>
                          <p className="text-slate-500">
                            Flat {formatMoney(z.flatRateCents)} · Free ≥ {formatMoney(z.freeThresholdCents)} · Tax{' '}
                            {(z.taxRateBps / 100).toFixed(1)}% · {z.estimatedDays}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await authFetch(`/api/admin/shipping-zones/${z.id}`, { method: 'DELETE' });
                            await loadSectionData();
                          }}
                          className="text-red-600"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                  <h2 className="font-display text-base font-semibold">Fulfillment Warehouses</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await authFetch('/api/admin/warehouses', {
                        method: 'POST',
                        body: JSON.stringify({ name: whName, code: whCode, city: whCity, country: whCountry }),
                      });
                      if (res.ok) {
                        setWhName('');
                        setWhCode('');
                        setWhCity('');
                        setWhCountry('');
                        notify('Warehouse registered.', 'success');
                        await loadSectionData();
                      }
                    }}
                    className="grid grid-cols-2 gap-2 text-xs"
                  >
                    <input
                      type="text"
                      required
                      value={whName}
                      onChange={(e) => setWhName(e.target.value)}
                      placeholder="Warehouse Name"
                      className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={whCode}
                      onChange={(e) => setWhCode(e.target.value)}
                      placeholder="Code (e.g. DAC-01)"
                      className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg font-mono uppercase"
                    />
                    <input
                      type="text"
                      required
                      value={whCity}
                      onChange={(e) => setWhCity(e.target.value)}
                      placeholder="City"
                      className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={whCountry}
                      onChange={(e) => setWhCountry(e.target.value)}
                      placeholder="Country"
                      className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <button type="submit" className="col-span-2 py-2 bg-slate-950 dark:bg-blue-600 text-white rounded-lg font-medium">
                      Add Warehouse
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {warehousesList.map((w) => (
                      <div key={w.id} className="py-2 flex justify-between">
                        <span className="font-semibold">{w.name}</span>
                        <span className="font-mono text-slate-500">
                          {w.code} · {w.city}, {w.country}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                <h2 className="font-display text-base font-semibold">Recent Inventory Movements</h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {stockMovementsList.map((m) => (
                    <div key={m.id} className="py-2 flex justify-between">
                      <span>
                        <strong>{m.productName || `Product #${m.productId}`}</strong> · {m.reason} ({m.actorEmail})
                      </span>
                      <span className={`font-mono font-bold ${m.delta >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                        {m.delta >= 0 ? `+${m.delta}` : m.delta}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 10. CUSTOMERS */}
          {section === 'customers' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3.5 px-4 font-medium">Customer</th>
                      <th className="py-3.5 px-4 font-medium">Location</th>
                      <th className="py-3.5 px-4 font-medium">Orders / Spent</th>
                      <th className="py-3.5 px-4 font-medium">Loyalty / Credit</th>
                      <th className="py-3.5 px-4 font-medium">Group</th>
                      <th className="py-3.5 px-4 font-medium">Role</th>
                      <th className="py-3.5 px-4 font-medium text-right">Permission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {customers.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 px-4">
                          <p className="font-semibold">
                            {c.fullName || 'Unnamed'}{' '}
                            {c.deletionRequestedAt && (
                              <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-800 rounded">
                                GDPR Deletion Requested
                              </span>
                            )}
                          </p>
                          <p className="text-slate-500">{c.email}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {c.city ? `${c.city}, ${c.country}` : '—'}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          {c.orderCount} · {formatMoney(c.totalSpentCents)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          {c.loyaltyPoints ?? 0} pts · {formatMoney(c.storeCreditCents ?? 0)}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={c.customerGroup || 'retail'}
                            onChange={(e) =>
                              handleUpdateCustomerGroup(c, e.target.value as 'retail' | 'b2b' | 'vip')
                            }
                            className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 uppercase"
                          >
                            <option value="retail">Retail</option>
                            <option value="b2b">B2B</option>
                            <option value="vip">VIP</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 capitalize font-medium">{c.role}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleRole(c)}
                            className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md hover:border-slate-950"
                          >
                            {c.role === 'admin' ? 'Set Customer' : 'Promote Admin'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 11. COUPONS */}
          {section === 'coupons' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleCreateCoupon}
                className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="font-display text-base font-semibold">Create Coupon</h2>
                <div>
                  <label className="block text-xs font-medium mb-1">Code</label>
                  <input
                    type="text"
                    required
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="SPRING15"
                    className="w-full px-3.5 py-2 text-sm font-mono uppercase border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Type</label>
                    <select
                      value={couponType}
                      onChange={(e) => setCouponType(e.target.value as 'percentage' | 'fixed')}
                      className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed ($)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Value</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={couponValue}
                      onChange={(e) => setCouponValue(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Min Order ($)</label>
                    <input
                      type="number"
                      min="0"
                      value={couponMinOrder}
                      onChange={(e) => setCouponMinOrder(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Max Uses</label>
                    <input
                      type="number"
                      min="1"
                      value={couponMaxUses}
                      onChange={(e) => setCouponMaxUses(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Expiration Date (optional)</label>
                  <input
                    type="date"
                    value={couponExpiresAt}
                    onChange={(e) => setCouponExpiresAt(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-xs font-medium rounded-lg"
                >
                  Create Coupon
                </button>
              </form>

              <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                {coupons.map((c) => {
                  const expired = c.expiresAt ? new Date(c.expiresAt).getTime() < Date.now() : false;
                  return (
                    <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-mono text-sm font-bold">{c.code}</p>
                        <p className="text-xs text-slate-500">
                          {c.discountType === 'percentage'
                            ? `${c.discountValue}% off`
                            : `${formatMoney(c.discountValue)} off`}{' '}
                          · Min {formatMoney(c.minOrderCents)} · Used {c.usedCount}
                          {c.maxUses ? `/${c.maxUses}` : ''}
                          {c.expiresAt
                            ? ` · ${expired ? 'Expired' : `Expires ${new Date(c.expiresAt).toLocaleDateString()}`}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleCoupon(c)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                            c.isActive
                              ? 'border-blue-600 text-blue-600 bg-blue-50 dark:bg-blue-950/30'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          {c.isActive ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c)}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                          aria-label={`Delete coupon ${c.code}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 12. WEBSITE SETTINGS */}
          {section === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-5"
            >
              <h2 className="font-display text-lg font-semibold">Storefront Configuration</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Store Name</label>
                  <input
                    type="text"
                    value={settingsForm.storeName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, storeName: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tagline</label>
                  <input
                    type="text"
                    value={settingsForm.tagline}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Support Email</label>
                  <input
                    type="email"
                    value={settingsForm.supportEmail}
                    onChange={(e) => setSettingsForm({ ...settingsForm, supportEmail: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Support Phone</label>
                  <input
                    type="text"
                    value={settingsForm.supportPhone}
                    onChange={(e) => setSettingsForm({ ...settingsForm, supportPhone: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Free Shipping Threshold ($)</label>
                  <input
                    type="number"
                    value={Math.round(settingsForm.freeShippingThresholdCents / 100)}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        freeShippingThresholdCents: Number(e.target.value) * 100,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Standard Shipping Fee ($)</label>
                  <input
                    type="number"
                    value={Math.round(settingsForm.flatShippingCents / 100)}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        flatShippingCents: Number(e.target.value) * 100,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Default Tax Rate (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={((settingsForm.taxRateBps ?? 0) / 100).toFixed(1)}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        taxRateBps: Math.round(Number(e.target.value) * 100),
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Loyalty Points per $1</label>
                  <input
                    type="number"
                    min="0"
                    value={settingsForm.loyaltyPointsPerDollar ?? 1}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        loyaltyPointsPerDollar: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Top Announcement Banner Copy</label>
                  <input
                    type="text"
                    value={settingsForm.promoBannerText}
                    onChange={(e) => setSettingsForm({ ...settingsForm, promoBannerText: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">SEO Title Override</label>
                  <input
                    type="text"
                    value={settingsForm.seoTitle ?? ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, seoTitle: e.target.value })}
                    placeholder="INFINITY STORE — Precision Goods"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">SEO Meta Description</label>
                  <input
                    type="text"
                    value={settingsForm.seoDescription ?? ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, seoDescription: e.target.value })}
                    placeholder="Global curated technology, furniture, and timepiece storefront."
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <h3 className="font-display text-sm font-semibold">bKash & Nagad Wallet Configuration</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">bKash Number</label>
                    <input
                      type="text"
                      value={settingsForm.bkashNumber}
                      onChange={(e) => setSettingsForm({ ...settingsForm, bkashNumber: e.target.value })}
                      placeholder="017XXXXXXXX"
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">bKash Account Type</label>
                    <select
                      value={settingsForm.bkashAccountType}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          bkashAccountType: e.target.value === 'Merchant' ? 'Merchant' : 'Personal',
                        })
                      }
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                    >
                      <option value="Personal">Personal (Send Money)</option>
                      <option value="Merchant">Merchant (Payment)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Nagad Number</label>
                    <input
                      type="text"
                      value={settingsForm.nagadNumber}
                      onChange={(e) => setSettingsForm({ ...settingsForm, nagadNumber: e.target.value })}
                      placeholder="018XXXXXXXX"
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Nagad Account Type</label>
                    <select
                      value={settingsForm.nagadAccountType}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          nagadAccountType: e.target.value === 'Merchant' ? 'Merchant' : 'Personal',
                        })
                      }
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                    >
                      <option value="Personal">Personal (Send Money)</option>
                      <option value="Merchant">Merchant (Payment)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-2">
                {[
                  { key: 'promoBannerEnabled', label: 'Show Top Announcement Strip' },
                  { key: 'codEnabled', label: 'Enable Cash on Delivery' },
                  { key: 'bkashEnabled', label: 'Enable bKash' },
                  { key: 'nagadEnabled', label: 'Enable Nagad' },
                  { key: 'onlineDemoEnabled', label: 'Enable Online Demo Checkout' },
                  { key: 'guestCheckoutEnabled', label: 'Allow Guest Checkout' },
                  { key: 'maintenanceMode', label: 'Maintenance Mode (Non-Admins)' },
                ].map((opt) => (
                  <label key={opt.key} className="inline-flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm[opt.key as keyof StoreSettings])}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, [opt.key]: e.target.checked })
                      }
                      className="accent-blue-600"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors"
              >
                Save Website Settings
              </button>
            </form>
          )}

          {/* 13. SECURITY AUDIT LOGS */}
          {section === 'security' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">Actor</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Entity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogsList.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-mono text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          {log.actorEmail} ({log.actorRole})
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-blue-600">{log.action}</td>
                        <td className="py-3 px-4 font-mono">
                          {log.entityType} #{log.entityId}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setProductModalOpen(false)} />
          <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-xl font-bold">
                {editingProduct ? `Edit ${editingProduct.name}` : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">SKU</label>
                  <input
                    type="text"
                    required
                    value={prodSku}
                    onChange={(e) => setProdSku(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono uppercase border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Category</label>
                  <select
                    value={prodCategoryId}
                    onChange={(e) => setProdCategoryId(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Brand</label>
                  <select
                    value={prodBrandId}
                    onChange={(e) => setProdBrandId(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  >
                    <option value="">No Brand</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium mb-1">Type</label>
                    <select
                      value={prodType}
                      onChange={(e) => setProdType(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                    >
                      <option value="physical">Physical</option>
                      <option value="digital">Digital</option>
                      <option value="bundle">Bundle</option>
                      <option value="subscription">Subscription</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Status</label>
                    <select
                      value={prodStatus}
                      onChange={(e) => setProdStatus(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Price ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={prodPriceDollars}
                    onChange={(e) => setProdPriceDollars(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Compare-at Price ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={prodCompareDollars}
                    onChange={(e) => setProdCompareDollars(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Flash Sale Price ($ optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={prodFlashDollars}
                    onChange={(e) => setProdFlashDollars(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium mb-1">Stock Units</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">MOQ</label>
                    <input
                      type="number"
                      min="1"
                      value={prodMoq}
                      onChange={(e) => setProdMoq(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Short Summary (1–2 lines)</label>
                  <input
                    type="text"
                    required
                    value={prodShortDesc}
                    onChange={(e) => setProdShortDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Full Description</label>
                  <textarea
                    rows={3}
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Product Video URL (optional)</label>
                  <input
                    type="text"
                    value={prodVideoUrl}
                    onChange={(e) => setProdVideoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="block text-xs font-medium">Product Gallery</label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-medium rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'Uploading...' : 'Upload Image File'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageFileUpload}
                      className="hidden"
                    />
                  </label>

                  <div className="flex-1 flex gap-2">
                    <input
                      type="text"
                      value={prodImageUrlInput}
                      onChange={(e) => setProdImageUrlInput(e.target.value)}
                      placeholder="Or paste image URL..."
                      className="flex-1 px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (prodImageUrlInput.trim()) {
                          setProdImages((prev) => [...prev, prodImageUrlInput.trim()]);
                          setProdImageUrlInput('');
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {prodImages.length > 0 && (
                  <div className="grid grid-cols-4 gap-3">
                    {prodImages.map((img, idx) => (
                      <div key={`${img}-${idx}`} className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                        <ProductImage src={img} alt="Preview" aspectClass="aspect-square" />
                        <button
                          type="button"
                          onClick={() => setProdImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 p-1 bg-white/90 text-red-600 rounded"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-5 pt-2">
                <label className="inline-flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={prodFeatured}
                    onChange={(e) => setProdFeatured(e.target.checked)}
                    className="accent-blue-600"
                  />
                  <span>Featured</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={prodNewArrival}
                    onChange={(e) => setProdNewArrival(e.target.checked)}
                    className="accent-blue-600"
                  />
                  <span>New Arrival</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={prodBestSeller}
                    onChange={(e) => setProdBestSeller(e.target.checked)}
                    className="accent-blue-600"
                  />
                  <span>Best Seller</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-6 py-2.5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-xs font-medium rounded-lg disabled:opacity-50"
                >
                  {savingProduct ? 'Saving...' : editingProduct ? 'Save Changes' : 'Publish Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel="Delete"
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          const run = confirmState.action;
          setConfirmState(null);
          await run();
        }}
      />
    </div>
  );
}
