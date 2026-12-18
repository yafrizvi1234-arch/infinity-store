import { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Heart,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Shield,
  ShoppingBag,
  Trash2,
  Upload,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch, resetPassword, sendVerificationEmail } from '../lib/firebase.ts';
import type {
  NotificationPrefs,
  Order,
  RefundRequest,
  Review,
  SavedAddress,
  SupportTicket,
} from '../types/store.ts';
import { ProductImage } from '../components/ProductImage.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { InvoiceModal } from '../components/InvoiceModal.tsx';

export type AccountTab =
  | 'orders'
  | 'wishlist'
  | 'addresses'
  | 'returns'
  | 'rewards'
  | 'reviews'
  | 'profile'
  | 'security';

export function AccountPage({ initialTab = 'orders' }: { initialTab?: AccountTab }) {
  const {
    firebaseUser,
    authLoading,
    profile,
    refreshProfile,
    signOutUser,
    wishlist,
    toggleWishlist,
    addToCart,
    savedAddresses,
    refreshAddresses,
    setAuthModalOpen,
    navigate,
    notify,
    formatMoney,
  } = useStore();

  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [cancelTargetOrder, setCancelTargetOrder] = useState<Order | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState(false);

  // Returns & RMA
  const [returns, setReturns] = useState<RefundRequest[]>([]);
  const [rmaOrderNumber, setRmaOrderNumber] = useState('');
  const [rmaType, setRmaType] = useState<'refund' | 'return' | 'replacement'>('refund');
  const [rmaRefundTo, setRmaRefundTo] = useState<'store_credit' | 'original_method'>('store_credit');
  const [rmaReason, setRmaReason] = useState('');
  const [submittingRma, setSubmittingRma] = useState(false);

  // Loyalty & Store Credit
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [storeCreditCents, setStoreCreditCents] = useState(0);
  const [referralCode, setReferralCode] = useState('');
  const [loyaltyLedger, setLoyaltyLedger] = useState<
    Array<{ id: number; pointsDelta: number; storeCreditDeltaCents: number; reason: string; createdAt: string }>
  >([]);
  const [redeemingPoints, setRedeemingPoints] = useState(false);

  // My Reviews & Support Tickets
  const [myReviews, setMyReviews] = useState<Review[]>([]);
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);

  // Profile form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>({
    orderUpdates: true,
    promotions: true,
    backInStock: true,
    securityAlerts: true,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Saved addresses form state
  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);
  const [addrFormOpen, setAddrFormOpen] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrFullName, setAddrFullName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrPostal, setAddrPostal] = useState('');
  const [addrCountry, setAddrCountry] = useState('United States');
  const [addrIsDefault, setAddrIsDefault] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [deleteAddrTarget, setDeleteAddrTarget] = useState<SavedAddress | null>(null);

  // Security state
  const [emailVerified, setEmailVerified] = useState<boolean>(Boolean(firebaseUser?.emailVerified));
  const [sendingVerification, setSendingVerification] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [requestingDelete, setRequestingDelete] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setEmailVerified(Boolean(firebaseUser?.emailVerified));
  }, [firebaseUser]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setPhone(profile.phone || '');
      setAddress(profile.address || '');
      setCity(profile.city || '');
      setPostalCode(profile.postalCode || '');
      setCountry(profile.country || '');
      setBusinessName(profile.businessName || '');
      setTaxId(profile.taxId || '');
      if (profile.notificationPrefs) setNotifPrefs(profile.notificationPrefs);
      setLoyaltyPoints(profile.loyaltyPoints ?? 0);
      setStoreCreditCents(profile.storeCreditCents ?? 0);
      setReferralCode(profile.referralCode ?? '');
    }
  }, [profile]);

  const loadAccountModules = async () => {
    if (!firebaseUser) return;
    setLoadingOrders(true);
    try {
      const [ordRes, rmaRes, loyRes, revRes, tckRes] = await Promise.all([
        authFetch('/api/orders'),
        authFetch('/api/returns'),
        authFetch('/api/loyalty'),
        authFetch('/api/account/reviews'),
        authFetch('/api/account/tickets'),
      ]);
      if (ordRes.ok) {
        const d = await ordRes.json();
        const loadedOrders: Order[] = d.orders ?? [];
        setOrders(loadedOrders);
        if (loadedOrders.length > 0 && !rmaOrderNumber) {
          setRmaOrderNumber(loadedOrders[0].orderNumber);
        }
      }
      if (rmaRes.ok) setReturns((await rmaRes.json()).returns ?? []);
      if (loyRes.ok) {
        const ld = await loyRes.json();
        setLoyaltyPoints(ld.loyaltyPoints ?? 0);
        setStoreCreditCents(ld.storeCreditCents ?? 0);
        setReferralCode(ld.referralCode ?? '');
        setLoyaltyLedger(ld.transactions ?? []);
      }
      if (revRes.ok) setMyReviews((await revRes.json()).reviews ?? []);
      if (tckRes.ok) setMyTickets((await tckRes.json()).tickets ?? []);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (!firebaseUser) return;
    void loadAccountModules();
  }, [firebaseUser]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      notify('Select a JPEG, PNG, or WebP profile image.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      notify('Profile image must be smaller than 2 MB.', 'error');
      return;
    }

    setUploadingAvatar(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await authFetch('/api/profile/avatar', {
          method: 'PUT',
          body: JSON.stringify({ mimeType: file.type, dataBase64: reader.result }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error ?? 'Could not upload profile image.', 'error');
        } else {
          await refreshProfile();
          notify('Profile photo updated.', 'success');
        }
      } catch {
        notify('Upload request failed.', 'error');
      } finally {
        setUploadingAvatar(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          phone,
          address,
          city,
          postalCode,
          country,
          businessName,
          taxId,
          notificationPrefs: notifPrefs,
        }),
      });
      if (res.ok) {
        await refreshProfile();
        notify('Profile & preferences saved.', 'success');
      } else {
        notify('Unable to save profile.', 'error');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConvertPoints = async () => {
    setRedeemingPoints(true);
    try {
      const res = await authFetch('/api/loyalty/redeem-points', {
        method: 'POST',
        body: JSON.stringify({ points: 100 }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Unable to convert points.', 'error');
      } else {
        notify('Converted 100 points to $5.00 Store Credit.', 'success');
        await Promise.all([refreshProfile(), loadAccountModules()]);
      }
    } finally {
      setRedeemingPoints(false);
    }
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rmaOrderNumber.trim() || rmaReason.trim().length < 5) {
      notify('Select an order and describe your return or refund reason.', 'error');
      return;
    }
    setSubmittingRma(true);
    try {
      const res = await authFetch('/api/returns', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber: rmaOrderNumber,
          type: rmaType,
          refundTo: rmaRefundTo,
          reason: rmaReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Unable to open return request.', 'error');
      } else {
        setRmaReason('');
        notify('Return/Refund RMA request submitted.', 'success');
        await loadAccountModules();
      }
    } finally {
      setSubmittingRma(false);
    }
  };

  const openNewAddressForm = () => {
    setEditingAddress(null);
    setAddrLabel('Home');
    setAddrFullName(profile?.fullName || '');
    setAddrPhone(profile?.phone || '');
    setAddrStreet('');
    setAddrCity('');
    setAddrPostal('');
    setAddrCountry(profile?.country || 'United States');
    setAddrIsDefault(savedAddresses.length === 0);
    setAddrFormOpen(true);
  };

  const openEditAddressForm = (addr: SavedAddress) => {
    setEditingAddress(addr);
    setAddrLabel(addr.label);
    setAddrFullName(addr.fullName);
    setAddrPhone(addr.phone);
    setAddrStreet(addr.address);
    setAddrCity(addr.city);
    setAddrPostal(addr.postalCode);
    setAddrCountry(addr.country);
    setAddrIsDefault(addr.isDefault);
    setAddrFormOpen(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddress(true);
    try {
      const url = editingAddress ? `/api/addresses/${editingAddress.id}` : '/api/addresses';
      const method = editingAddress ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          label: addrLabel.trim() || 'Home',
          fullName: addrFullName.trim(),
          phone: addrPhone.trim(),
          address: addrStreet.trim(),
          city: addrCity.trim(),
          postalCode: addrPostal.trim(),
          country: addrCountry.trim(),
          isDefault: addrIsDefault,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Could not save address.', 'error');
      } else {
        await refreshAddresses();
        setAddrFormOpen(false);
        notify(editingAddress ? 'Address updated.' : 'Address added to book.', 'success');
      }
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSetDefaultAddress = async (addr: SavedAddress) => {
    const res = await authFetch(`/api/addresses/${addr.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isDefault: true }),
    });
    if (res.ok) {
      await refreshAddresses();
      notify(`${addr.label} set as default delivery address.`, 'success');
    }
  };

  const handleDeleteAddress = async () => {
    if (!deleteAddrTarget) return;
    const target = deleteAddrTarget;
    setDeleteAddrTarget(null);
    const res = await authFetch(`/api/addresses/${target.id}`, { method: 'DELETE' });
    if (res.ok) {
      await refreshAddresses();
      notify('Saved address removed.', 'info');
    } else {
      notify('Could not delete address.', 'error');
    }
  };

  const handleCancelOrder = async () => {
    if (!cancelTargetOrder) return;
    setCancellingOrder(true);
    try {
      const res = await authFetch(`/api/orders/${cancelTargetOrder.id}/cancel`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Unable to cancel order.', 'error');
      } else {
        setOrders((prev) => prev.map((o) => (o.id === cancelTargetOrder.id ? data.order : o)));
        if (selectedOrder?.id === cancelTargetOrder.id) setSelectedOrder(data.order);
        notify(`Order ${cancelTargetOrder.orderNumber} cancelled and stock restored.`, 'success');
      }
    } finally {
      setCancellingOrder(false);
      setCancelTargetOrder(null);
    }
  };

  const handleSendVerification = async () => {
    setSendingVerification(true);
    try {
      await sendVerificationEmail();
      notify('Verification email sent. Check your inbox.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to send verification email.', 'error');
    } finally {
      setSendingVerification(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!firebaseUser) return;
    await firebaseUser.reload();
    setEmailVerified(Boolean(firebaseUser.emailVerified));
    notify(
      firebaseUser.emailVerified ? 'Email verification confirmed.' : 'Email is still pending verification.',
      firebaseUser.emailVerified ? 'success' : 'info',
    );
  };

  const handleSendPasswordReset = async () => {
    if (!firebaseUser?.email) return;
    setSendingReset(true);
    try {
      await resetPassword(firebaseUser.email);
      notify(`Password reset instructions sent to ${firebaseUser.email}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send reset email.', 'error');
    } finally {
      setSendingReset(false);
    }
  };

  const handleDeletionRequest = async () => {
    setRequestingDelete(true);
    try {
      const res = await authFetch('/api/account/delete-request', { method: 'POST' });
      if (res.ok) {
        await refreshProfile();
        notify('Account deletion request logged for compliance review.', 'info');
      }
    } finally {
      setRequestingDelete(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-slate-500">
        Loading account...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <User className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Sign in to view your account
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Access your saved shipping profile, address book, loyalty rewards, returns, and order history.
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-6 py-3 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors"
        >
          Sign In or Register
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 mb-8">
        <div className="flex items-center gap-4">
          {profile?.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.fullName || 'Account photo'}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 shrink-0">
              <User className="w-6 h-6" />
            </div>
          )}
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
              {profile?.fullName || 'Your Account'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {profile?.email} · <span className="capitalize">{profile?.role || 'customer'}</span>
              {emailVerified ? ' · Verified Email' : ''}
              {' · '}
              <span className="font-mono text-blue-600">{loyaltyPoints} pts</span>
              {' · '}
              <span className="font-mono">{formatMoney(storeCreditCents)} Credit</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/vendor')}
            className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:border-blue-600"
          >
            Vendor Portal
          </button>
          {profile?.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Open Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:border-slate-950"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="overflow-x-auto mb-8">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
          {[
            { id: 'orders' as const, label: `Order History (${orders.length})` },
            { id: 'wishlist' as const, label: `Wishlist (${wishlist.length})` },
            { id: 'addresses' as const, label: `Addresses (${savedAddresses.length})` },
            { id: 'returns' as const, label: `Returns & RMA (${returns.length})` },
            { id: 'rewards' as const, label: 'Loyalty & Credit' },
            { id: 'reviews' as const, label: `Reviews & Tickets (${myReviews.length + myTickets.length})` },
            { id: 'profile' as const, label: 'Profile & Preferences' },
            { id: 'security' as const, label: 'Security' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Tab */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {loadingOrders ? (
            <p className="text-sm text-slate-500">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center bg-slate-50 dark:bg-slate-900">
              <Package className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="font-display text-base font-semibold text-slate-950 dark:text-white">
                No orders placed yet
              </p>
              <p className="text-sm text-slate-500 mt-1">Your confirmed orders and receipts will appear here.</p>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="mt-5 px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
              >
                Explore Catalog
              </button>
            </div>
          ) : (
            orders.map((order) => {
              const cancellable = ['pending', 'placed', 'confirmed'].includes(order.status);
              return (
                <div
                  key={order.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="space-y-0.5">
                      <p className="font-mono text-sm font-semibold text-slate-950 dark:text-white">
                        {order.orderNumber}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Placed {new Date(order.createdAt).toLocaleDateString()} ·{' '}
                        <span className="capitalize font-medium text-slate-900 dark:text-white">{order.status}</span>{' '}
                        ·{' '}
                        <span className="font-mono">
                          {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                        </span>
                        {order.paymentTrxId ? (
                          <span className="font-mono"> · TrxID: {order.paymentTrxId}</span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold text-slate-950 dark:text-white tabular-nums mr-2">
                        {formatMoney(order.totalCents)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-slate-950 rounded-lg"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(order)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-slate-950 rounded-lg"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Invoice</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/track?order=${order.orderNumber}`)}
                        className="px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-slate-950 rounded-lg"
                      >
                        Track
                      </button>
                      {cancellable && (
                        <button
                          type="button"
                          onClick={() => setCancelTargetOrder(order)}
                          className="px-3.5 py-2 text-xs font-medium border border-red-200 text-red-600 hover:bg-red-50 rounded-lg"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {(order.items ?? []).map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-sm">
                        <span className="text-slate-800 dark:text-slate-200">
                          {item.productName}{' '}
                          <span className="text-xs text-slate-500">
                            ({item.variantLabel}) × {item.quantity}
                          </span>
                        </span>
                        <span className="font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                          {formatMoney(item.lineTotalCents)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 rounded-lg">
                    Status Note: {order.trackingNote}
                  </p>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Wishlist Tab */}
      {tab === 'wishlist' && (
        <div>
          {wishlist.length === 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center bg-slate-50 dark:bg-slate-900">
              <Heart className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Your wishlist is empty
              </p>
              <p className="text-sm text-slate-500 mt-1">Save objects while browsing to revisit them anytime.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {wishlist.map((item) => (
                <div
                  key={item.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 flex flex-col"
                >
                  <a
                    href={`/product/${item.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/product/${item.slug}`);
                    }}
                  >
                    <ProductImage src={item.images?.[0]} alt={item.name} aspectClass="aspect-[4/3]" />
                  </a>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <p className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                        {item.name}
                      </p>
                      <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-200 mt-1 tabular-nums">
                        {formatMoney(item.priceCents)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={item.stock <= 0}
                        onClick={() =>
                          addToCart(
                            {
                              id: item.productId,
                              categoryId: null,
                              name: item.name,
                              slug: item.slug,
                              sku: '',
                              shortDescription: item.shortDescription,
                              description: '',
                              priceCents: item.priceCents,
                              compareAtPriceCents: null,
                              stock: item.stock,
                              images: item.images,
                              variants: [],
                              specs: [],
                              isFeatured: false,
                              isNewArrival: false,
                              isBestSeller: false,
                              ratingAvg: '0',
                              reviewCount: 0,
                              isDemo: false,
                            },
                            'Standard',
                            1,
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-600 disabled:opacity-40"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{item.stock > 0 ? 'Move to Bag' : 'Out of Stock'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          toggleWishlist({
                            id: item.productId,
                            name: item.name,
                          } as never)
                        }
                        className="py-2 px-3 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:text-red-600 rounded-lg"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Saved Addresses Tab */}
      {tab === 'addresses' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                Saved Delivery Addresses
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Store multiple destinations for faster 1-click checkout.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewAddressForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-xs font-medium rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Address</span>
            </button>
          </div>

          {addrFormOpen && (
            <form
              onSubmit={handleSaveAddress}
              className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-900 p-6 space-y-4 max-w-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  {editingAddress ? `Edit ${editingAddress.label}` : 'New Delivery Address'}
                </h3>
                <button
                  type="button"
                  onClick={() => setAddrFormOpen(false)}
                  className="text-xs text-slate-500 hover:text-slate-950"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Address Label
                  </label>
                  <input
                    type="text"
                    required
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    placeholder="Home, Office, Studio"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Recipient Name
                  </label>
                  <input
                    type="text"
                    required
                    value={addrFullName}
                    onChange={(e) => setAddrFullName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone</label>
                  <input
                    type="tel"
                    required
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Country</label>
                  <input
                    type="text"
                    required
                    value={addrCountry}
                    onChange={(e) => setAddrCountry(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    required
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Postal Code
                  </label>
                  <input
                    type="text"
                    required
                    value={addrPostal}
                    onChange={(e) => setAddrPostal(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={addrIsDefault}
                  onChange={(e) => setAddrIsDefault(e.target.checked)}
                  className="accent-blue-600"
                />
                <span>Set as default delivery address</span>
              </label>
              <div>
                <button
                  type="submit"
                  disabled={savingAddress}
                  className="px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg disabled:opacity-50"
                >
                  {savingAddress ? 'Saving...' : editingAddress ? 'Update Address' : 'Save Address'}
                </button>
              </div>
            </form>
          )}

          {savedAddresses.length === 0 && !addrFormOpen ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center bg-slate-50 dark:bg-slate-900">
              <MapPin className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="font-display text-base font-semibold text-slate-950 dark:text-white">
                No saved addresses yet
              </p>
              <p className="text-sm text-slate-500 mt-1">Add your home or office address for faster checkout.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedAddresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`border rounded-2xl p-5 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4 ${
                    addr.isDefault ? 'border-blue-600' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-950 dark:text-white">
                        <MapPin className="w-4 h-4 text-blue-600" />
                        <span>{addr.label}</span>
                      </span>
                      {addr.isDefault && (
                        <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-2">{addr.fullName}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {addr.address}, {addr.city} {addr.postalCode}, {addr.country}
                    </p>
                    <p className="text-xs font-mono text-slate-500 mt-1">{addr.phone}</p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEditAddressForm(addr)}
                        className="font-medium text-slate-800 dark:text-slate-200 hover:text-blue-600"
                      >
                        Edit
                      </button>
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => handleSetDefaultAddress(addr)}
                          className="font-medium text-blue-600 hover:underline"
                        >
                          Set Default
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteAddrTarget(addr)}
                      className="text-slate-400 hover:text-red-600 p-1"
                      aria-label={`Delete ${addr.label} address`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Returns & Refunds Tab */}
      {tab === 'returns' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleSubmitReturn}
            className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-900 p-6 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-blue-600" />
              <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Request Return or Refund (RMA)
              </h2>
            </div>

            {orders.length === 0 ? (
              <p className="text-xs text-slate-500">You need at least one placed order to open an RMA request.</p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Select Order
                  </label>
                  <select
                    value={rmaOrderNumber}
                    onChange={(e) => setRmaOrderNumber(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  >
                    {orders.map((o) => (
                      <option key={o.id} value={o.orderNumber}>
                        {o.orderNumber} · {formatMoney(o.totalCents)} ({o.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Request Type
                    </label>
                    <select
                      value={rmaType}
                      onChange={(e) => setRmaType(e.target.value as 'refund' | 'return' | 'replacement')}
                      className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                    >
                      <option value="refund">Refund</option>
                      <option value="return">Return Item</option>
                      <option value="replacement">Replacement Unit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Settlement Target
                    </label>
                    <select
                      value={rmaRefundTo}
                      onChange={(e) => setRmaRefundTo(e.target.value as 'store_credit' | 'original_method')}
                      className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                    >
                      <option value="store_credit">Instant Store Credit</option>
                      <option value="original_method">Original Method</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Reason & Details
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={rmaReason}
                    onChange={(e) => setRmaReason(e.target.value)}
                    placeholder="Describe defect, sizing mismatch, or return context..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingRma}
                  className="w-full py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
                >
                  {submittingRma ? 'Submitting...' : 'Submit RMA Request'}
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-7 space-y-4">
            {returns.length === 0 ? (
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500">
                No return or refund requests logged yet.
              </div>
            ) : (
              returns.map((rma) => (
                <div
                  key={rma.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-blue-600">
                      RMA #{rma.id} · {rma.orderNumber}
                    </span>
                    <span className="capitalize text-xs font-semibold px-2.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      {rma.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200">{rma.reason}</p>
                  <p className="text-xs text-slate-500">
                    Type: <span className="capitalize">{rma.type}</span> · Amount:{' '}
                    <span className="font-mono">{formatMoney(rma.amountCents)}</span> · Target:{' '}
                    {rma.refundTo.replace('_', ' ')}
                  </p>
                  {rma.adminNote && (
                    <p className="text-xs text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30 p-2.5 rounded-lg">
                      Resolution Note: {rma.adminNote}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Loyalty & Store Credit Tab */}
      {tab === 'rewards' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Loyalty Balance</span>
                <Award className="w-4 h-4 text-blue-600" />
              </div>
              <p className="font-mono text-2xl font-bold text-slate-950 dark:text-white">{loyaltyPoints} pts</p>
              <button
                type="button"
                disabled={loyaltyPoints < 100 || redeemingPoints}
                onClick={handleConvertPoints}
                className="mt-2 px-3.5 py-2 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg disabled:opacity-40"
              >
                Convert 100 pts → $5 Credit
              </button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Available Store Credit</span>
                <Wallet className="w-4 h-4 text-blue-600" />
              </div>
              <p className="font-mono text-2xl font-bold text-slate-950 dark:text-white">
                {formatMoney(storeCreditCents)}
              </p>
              <p className="text-xs text-slate-500">Usable automatically at checkout on any order.</p>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 space-y-2">
              <span className="text-xs text-slate-500">Referral Code</span>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-lg font-bold text-blue-600">{referralCode || 'Generating...'}</p>
                {referralCode && (
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(referralCode);
                      notify('Referral code copied.', 'success');
                    }}
                    className="p-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">Earn points for every completed purchase.</p>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
              Rewards & Credit Ledger
            </div>
            {loyaltyLedger.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">No loyalty or credit transactions yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {loyaltyLedger.map((tx) => (
                  <div key={tx.id} className="px-6 py-3.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{tx.reason}</p>
                      <p className="text-slate-400">{new Date(tx.createdAt).toLocaleString()}</p>
                    </div>
                    <div className="text-right font-mono">
                      {tx.pointsDelta !== 0 && (
                        <p className={tx.pointsDelta > 0 ? 'text-blue-600' : 'text-slate-600'}>
                          {tx.pointsDelta > 0 ? `+${tx.pointsDelta}` : tx.pointsDelta} pts
                        </p>
                      )}
                      {tx.storeCreditDeltaCents !== 0 && (
                        <p className="text-slate-950 dark:text-white">
                          {tx.storeCreditDeltaCents > 0 ? '+' : ''}
                          {formatMoney(tx.storeCreditDeltaCents)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* My Reviews & Tickets Tab */}
      {tab === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              My Product Reviews ({myReviews.length})
            </h2>
            {myReviews.length === 0 ? (
              <div className="p-8 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-500">
                You have not submitted any product reviews yet.
              </div>
            ) : (
              myReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-5 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => rev.productSlug && navigate(`/product/${rev.productSlug}`)}
                      className="font-semibold text-blue-600 hover:underline"
                    >
                      {rev.productName}
                    </button>
                    <span className="font-mono">{rev.rating}.0 ★</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">{rev.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{rev.comment}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                Support Tickets ({myTickets.length})
              </h2>
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Open New Ticket</span>
              </button>
            </div>
            {myTickets.length === 0 ? (
              <div className="p-8 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-500">
                No support tickets logged under your account.
              </div>
            ) : (
              myTickets.map((tck) => (
                <div
                  key={tck.id}
                  className="p-5 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-blue-600">{tck.ticketNumber}</span>
                    <span className="capitalize px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      {tck.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{tck.topic}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{tck.message}</p>
                  {tck.adminReply && (
                    <p className="text-xs text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30 p-2.5 rounded-lg">
                      Support Reply: {tck.adminReply}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Profile Tab */}
      {tab === 'profile' && (
        <div className="max-w-2xl space-y-6">
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName || 'Avatar'}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500">
                  <User className="w-7 h-7" />
                </div>
              )}
              <div>
                <p className="text-sm font-semibold text-slate-950 dark:text-white">Profile Photo</p>
                <p className="text-xs text-slate-500">JPEG, PNG, or WebP under 2 MB.</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-900 dark:text-white text-xs font-medium rounded-lg cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingAvatar ? 'Uploading...' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </label>
          </div>

          <form
            onSubmit={handleSaveProfile}
            className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 bg-white dark:bg-slate-900 space-y-5"
          >
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              Default Delivery & B2B Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Country</label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Street Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Postal Code
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Business / Company (B2B)
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tax / VAT ID
                </label>
                <input
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Notification Preferences</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifPrefs.orderUpdates}
                    onChange={(e) => setNotifPrefs({ ...notifPrefs, orderUpdates: e.target.checked })}
                    className="accent-blue-600"
                  />
                  <span>Order & Courier Status Alerts</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifPrefs.backInStock}
                    onChange={(e) => setNotifPrefs({ ...notifPrefs, backInStock: e.target.checked })}
                    className="accent-blue-600"
                  />
                  <span>Back-in-Stock Alerts</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifPrefs.promotions}
                    onChange={(e) => setNotifPrefs({ ...notifPrefs, promotions: e.target.checked })}
                    className="accent-blue-600"
                  />
                  <span>Releases & Promotional Offers</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifPrefs.securityAlerts}
                    onChange={(e) => setNotifPrefs({ ...notifPrefs, securityAlerts: e.target.checked })}
                    className="accent-blue-600"
                  />
                  <span>Account Security Notices</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save Delivery Profile'}
            </button>
          </form>
        </div>
      )}

      {/* Security Tab */}
      {tab === 'security' && (
        <div className="max-w-2xl space-y-5">
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <Shield className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Email Verification
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Account Email:{' '}
                    <span className="font-medium text-slate-900 dark:text-white">{firebaseUser.email}</span>
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded ${
                  emailVerified
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                }`}
              >
                {emailVerified ? 'Verified' : 'Pending Verification'}
              </span>
            </div>

            {!emailVerified ? (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={sendingVerification}
                  onClick={handleSendVerification}
                  className="px-4 py-2 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg disabled:opacity-50"
                >
                  {sendingVerification ? 'Sending...' : 'Send Verification Email'}
                </button>
                <button
                  type="button"
                  onClick={handleRefreshVerification}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-lg"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Check Status</span>
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                <span>Your email address has been verified for order notifications and recovery.</span>
              </p>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 bg-white dark:bg-slate-900 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Password & Sign-In Security
            </h2>
            <p className="text-xs text-slate-500">
              Active authentication provider(s):{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">
                {firebaseUser.providerData.map((p) => p.providerId).join(', ') || 'password'}
              </span>
            </p>
            <div className="pt-1 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={sendingReset || !firebaseUser.email}
                onClick={handleSendPasswordReset}
                className="px-4 py-2 border border-slate-300 dark:border-slate-700 hover:border-slate-950 text-slate-900 dark:text-white text-xs font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {sendingReset ? 'Sending Reset Email...' : 'Send Password Reset Email'}
              </button>
            </div>
          </div>

          <div className="border border-red-200 dark:border-red-900/50 rounded-2xl p-6 bg-red-50/40 dark:bg-red-950/20 space-y-2">
            <h2 className="font-display text-sm font-semibold text-red-700 dark:text-red-400">
              Data Privacy & Account Deletion
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Request permanent removal of your storefront profile data in accordance with GDPR/privacy policies.
            </p>
            {profile?.deletionRequestedAt ? (
              <p className="text-xs font-mono text-red-600">
                Deletion request logged on {new Date(profile.deletionRequestedAt).toLocaleDateString()}.
              </p>
            ) : (
              <button
                type="button"
                disabled={requestingDelete}
                onClick={handleDeletionRequest}
                className="mt-2 px-4 py-2 border border-red-300 text-red-600 hover:bg-red-600 hover:text-white text-xs font-medium rounded-lg transition-colors"
              >
                {requestingDelete ? 'Logging...' : 'Request Account Deletion'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Order Details"
        >
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setSelectedOrder(null)} />
          <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-sm font-bold text-blue-600">{selectedOrder.orderNumber}</p>
                <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white mt-0.5">
                  Order Receipt & Details
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Placed on {new Date(selectedOrder.createdAt).toLocaleString()} · Status:{' '}
                  <span className="capitalize font-semibold text-slate-900 dark:text-white">
                    {selectedOrder.status}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="p-2 text-slate-400 hover:text-slate-950 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
              <div>
                <p className="text-slate-500">Delivery Address</p>
                <p className="font-semibold text-slate-950 dark:text-white mt-1">{selectedOrder.customerName}</p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  {selectedOrder.shippingAddress}, {selectedOrder.shippingCity}{' '}
                  {selectedOrder.shippingPostalCode}, {selectedOrder.shippingCountry}
                </p>
                <p className="font-mono text-slate-500 mt-1">{selectedOrder.customerPhone}</p>
              </div>
              <div>
                <p className="text-slate-500">Payment Summary</p>
                <p className="font-semibold text-slate-950 dark:text-white mt-1 uppercase">
                  {selectedOrder.paymentMethod.replace('_', ' ')}
                </p>
                <p className="font-mono text-slate-600 dark:text-slate-300 mt-0.5">{selectedOrder.paymentStatus}</p>
                {selectedOrder.paymentSenderNumber && (
                  <p className="font-mono text-slate-600 mt-0.5">Sender: {selectedOrder.paymentSenderNumber}</p>
                )}
                {selectedOrder.paymentTrxId && (
                  <p className="font-mono text-blue-600 mt-0.5">TrxID: {selectedOrder.paymentTrxId}</p>
                )}
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {(selectedOrder.items ?? []).map((item, idx) => (
                <div key={idx} className="py-3 flex items-center gap-3.5 text-sm">
                  <div className="w-12 shrink-0 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700">
                    <ProductImage src={item.productImage} alt={item.productName} aspectClass="aspect-square" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-950 dark:text-white truncate">{item.productName}</p>
                    <p className="text-xs text-slate-500">
                      {item.variantLabel} · Qty {item.quantity} × {formatMoney(item.unitPriceCents)}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                    {formatMoney(item.lineTotalCents)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatMoney(selectedOrder.subtotalCents)}</span>
              </div>
              {selectedOrder.discountCents > 0 && (
                <div className="flex justify-between text-blue-600">
                  <span>Discount ({selectedOrder.couponCode})</span>
                  <span className="font-mono tabular-nums">-{formatMoney(selectedOrder.discountCents)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Delivery Charge</span>
                <span className="font-mono tabular-nums">
                  {selectedOrder.shippingCents === 0 ? 'Complimentary' : formatMoney(selectedOrder.shippingCents)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-950 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatMoney(selectedOrder.totalCents)}</span>
              </div>
            </div>

            {selectedOrder.events && selectedOrder.events.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">Fulfillment Timeline</p>
                <div className="space-y-2">
                  {selectedOrder.events.map((ev) => (
                    <div key={ev.id} className="text-xs flex items-start justify-between gap-4 text-slate-600 dark:text-slate-400">
                      <span>
                        <span className="capitalize font-semibold text-slate-900 dark:text-white">{ev.status}:</span>{' '}
                        {ev.note}
                      </span>
                      <span className="font-mono text-[11px] shrink-0">
                        {new Date(ev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {['pending', 'placed', 'confirmed'].includes(selectedOrder.status) ? (
                <button
                  type="button"
                  onClick={() => setCancelTargetOrder(selectedOrder)}
                  className="px-4 py-2 text-xs font-medium border border-red-200 text-red-600 hover:bg-red-50 rounded-lg"
                >
                  Cancel Order
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 dark:border-slate-700 text-xs font-medium rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const num = selectedOrder.orderNumber;
                    setSelectedOrder(null);
                    navigate(`/track?order=${num}`);
                  }}
                  className="px-5 py-2 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
                >
                  Open Live Tracker
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}

      <ConfirmDialog
        open={Boolean(cancelTargetOrder)}
        title="Cancel Order"
        description={
          cancelTargetOrder
            ? `Are you sure you want to cancel order ${cancelTargetOrder.orderNumber}? Reserved stock will be returned automatically.`
            : ''
        }
        confirmLabel="Yes, Cancel Order"
        loading={cancellingOrder}
        onCancel={() => setCancelTargetOrder(null)}
        onConfirm={handleCancelOrder}
      />

      <ConfirmDialog
        open={Boolean(deleteAddrTarget)}
        title="Delete Saved Address"
        description={
          deleteAddrTarget
            ? `Remove "${deleteAddrTarget.label}" (${deleteAddrTarget.address}) from your address book?`
            : ''
        }
        confirmLabel="Delete Address"
        onCancel={() => setDeleteAddrTarget(null)}
        onConfirm={handleDeleteAddress}
      />
    </div>
  );
}
