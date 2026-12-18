import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, Mail, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { optionalAuthFetch } from '../lib/firebase.ts';
import type { BlogPost } from '../types/store.ts';
import { ProductImage } from '../components/ProductImage.tsx';

export function AboutPage() {
  const { navigate, settings } = useStore();
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-12">
      <div className="space-y-4 border-b border-slate-200 dark:border-slate-800 pb-8">
        <p className="text-xs font-medium text-blue-600">About {settings.storeName}</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white tracking-tight max-w-2xl">
          Industrial precision meets quiet everyday utility.
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
          Founded across Zurich, Tokyo, and New York, {settings.storeName} designs and curates durable hardware, horology, lighting, and travel carry built from Grade-5 titanium, CNC-machined aluminum, and full-grain leather.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2 bg-white dark:bg-slate-900">
          <p className="font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">01.</p>
          <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">Uncompromised Materials</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Every hinge, dial, and stitch is specified for decade-long service life with modular replaceable wear components.
          </p>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2 bg-white dark:bg-slate-900">
          <p className="font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">02.</p>
          <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">Serialized Inspection</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Each shipment undergoes multi-point acoustic, optical, or pressure verification before leaving our dispatch vaults.
          </p>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2 bg-white dark:bg-slate-900">
          <p className="font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">03.</p>
          <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">Global Support</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Backed by our 3-year international warranty, tracked air dispatch, and 30-day return coverage.
          </p>
        </div>
      </div>

      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            Explore the 2026 Collection
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Browse available studio hardware and carry goods.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Shop Collection
        </button>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { settings, profile, notify } = useStore();
  const [name, setName] = useState(profile?.fullName ?? '');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [topic, setTopic] = useState('Order Inquiry');
  const [orderNumber, setOrderNumber] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketNumber, setTicketNumber] = useState('');

  useEffect(() => {
    if (profile) {
      setName((prev) => prev || profile.fullName || '');
      setEmail((prev) => prev || profile.email || '');
    }
  }, [profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      notify('Please complete all contact form fields.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await optionalAuthFetch('/api/support-tickets', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          topic,
          orderNumber: orderNumber.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? 'Unable to open support ticket.', 'error');
      } else {
        setTicketNumber(data.ticket?.ticketNumber || 'TCK-LOGGED');
        notify('Support ticket opened. Concierge will respond within 1 business day.', 'success');
      }
    } catch {
      notify('Unable to reach concierge service right now.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12">
      <div className="lg:col-span-5 space-y-6">
        <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
          Contact Concierge
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Questions regarding product specifications, bulk studio orders, or international shipping? Open a support ticket with our specialists directly.
        </p>

        <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-sm">
          <div className="flex items-start gap-3">
            <Mail className="w-4 h-4 text-blue-600 mt-1" />
            <div>
              <p className="font-semibold text-slate-950 dark:text-white">Email</p>
              <p className="text-slate-600 dark:text-slate-300">{settings.supportEmail}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Phone className="w-4 h-4 text-blue-600 mt-1" />
            <div>
              <p className="font-semibold text-slate-950 dark:text-white">Telephone</p>
              <p className="text-slate-600 dark:text-slate-300">{settings.supportPhone}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <MapPin className="w-4 h-4 text-blue-600 mt-1" />
            <div>
              <p className="font-semibold text-slate-950 dark:text-white">Studios</p>
              <p className="text-slate-600 dark:text-slate-300">{settings.headquarters}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        {ticketNumber ? (
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-8 bg-slate-50 dark:bg-slate-900 space-y-3">
            <p className="font-mono text-xs font-bold text-blue-600">{ticketNumber}</p>
            <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
              Support Ticket Opened
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Thank you, {name}. Our client concierge team has logged your {topic.toLowerCase()} and will reply to{' '}
              <span className="font-medium text-slate-950 dark:text-white">{email}</span> within 24 hours.
            </p>
            <button
              type="button"
              onClick={() => {
                setTicketNumber('');
                setMessage('');
              }}
              className="px-4 py-2 text-xs font-medium bg-slate-950 dark:bg-blue-600 text-white rounded-lg"
            >
              Open Another Ticket
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 bg-white dark:bg-slate-900 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Topic</label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                >
                  <option>Order Inquiry</option>
                  <option>Warranty & Service</option>
                  <option>Corporate & Studio Procurement</option>
                  <option>Vendor Partnership</option>
                  <option>General Feedback</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Order Number (optional)
                </label>
                <input
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="INF-104201"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-slate-950 dark:bg-blue-600 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              {submitting ? 'Submitting Ticket...' : 'Submit Support Ticket'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

const FAQ_ITEMS = [
  {
    q: 'How long does shipping take and when is it free?',
    a: 'Orders ship within 48 business hours via tracked express courier. Orders above $250 receive complimentary shipping across primary domestic regions, or follow the configured regional shipping zones at checkout.',
  },
  {
    q: 'Which payment methods are supported?',
    a: 'We support Cash on Delivery (COD), bKash & Nagad TrxID verification, Account Store Credit, and Gift Cards, along with Demo Authorization and integration-ready adapters for Stripe, PayPal, and SSLCommerz.',
  },
  {
    q: 'How do I track my order after checkout?',
    a: 'Use the Track Order page with your Order Number and email address, or sign in to view live event logs and download a printable tax invoice inside Account -> Order History.',
  },
  {
    q: 'What is covered under the 3-year warranty?',
    a: 'All INFINITY STORE audio hardware, titanium timepieces, and desk lighting include 3-year coverage against manufacturing or component defects.',
  },
  {
    q: 'Can I return or exchange an object?',
    a: 'Yes. Unused items in original vault packaging may be returned within 30 days of delivery via Account -> Returns & RMA for Store Credit or exchange.',
  },
];

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight mb-2">
        Frequently Asked Questions
      </h1>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-8">
        Clear answers regarding fulfillment, warranty, and checkout.
      </p>
      <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
        {FAQ_ITEMS.map((item, idx) => (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
              className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
              <span className="text-sm font-semibold text-slate-950 dark:text-white">{item.q}</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform shrink-0 ${
                  openIdx === idx ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openIdx === idx && (
              <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function BlogPage({ slug }: { slug?: string }) {
  const { navigate } = useStore();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    if (slug) {
      fetch(`/api/blog/${encodeURIComponent(slug)}`)
        .then(async (r) => {
          if (r.ok) setSelectedPost((await r.json()).post);
          else setSelectedPost(null);
        })
        .finally(() => setLoading(false));
    } else {
      fetch('/api/blog')
        .then(async (r) => {
          if (r.ok) setPosts((await r.json()).posts ?? []);
        })
        .finally(() => setLoading(false));
    }
  }, [slug]);

  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-16 text-sm text-slate-500">Loading Design Journal...</div>;
  }

  if (slug && selectedPost) {
    return (
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-6">
        <button
          type="button"
          onClick={() => navigate('/blog')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-blue-600"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Journal Articles</span>
        </button>
        <p className="text-xs font-mono text-blue-600 uppercase">{selectedPost.category}</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white tracking-tight">
          {selectedPost.title}
        </h1>
        <p className="text-xs text-slate-500">
          By {selectedPost.authorName} · {new Date(selectedPost.createdAt).toLocaleDateString()}
        </p>
        {selectedPost.coverImage && (
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <ProductImage src={selectedPost.coverImage} alt={selectedPost.title} aspectClass="aspect-[16/9]" />
          </div>
        )}
        <div className="text-base text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
          {selectedPost.content}
        </div>
      </article>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
        <p className="text-xs font-medium text-blue-600">Editorial & Research</p>
        <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white mt-1">
          INFINITY Design Journal
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Deep dives into metallurgy, acoustics, ergonomics, and industrial manufacturing.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {posts.map((post) => (
          <article
            key={post.id}
            onClick={() => navigate(`/blog/${post.slug}`)}
            className="cursor-pointer border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900 hover:border-blue-600 transition-colors flex flex-col"
          >
            {post.coverImage && (
              <ProductImage src={post.coverImage} alt={post.title} aspectClass="aspect-[16/10]" />
            )}
            <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <p className="text-[11px] font-mono text-blue-600">{post.category}</p>
                <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white mt-1">
                  {post.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 line-clamp-3">{post.excerpt}</p>
              </div>
              <p className="text-[11px] text-slate-400">
                {post.authorName} · {new Date(post.createdAt).toLocaleDateString()}
              </p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-6">
      <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">Privacy Policy</h1>
      <p className="text-xs text-slate-500 font-mono">Last Updated: December 2026</p>
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <p>
          INFINITY STORE respects your privacy and collects only the personal data strictly necessary to authenticate your account, process orders, and deliver shipments accurately.
        </p>
        <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white pt-2">
          1. Information We Collect
        </h2>
        <p>
          When you sign in or place an order, we store your verified email address, full name, delivery phone number, and shipping address in our isolated PostgreSQL database.
        </p>
        <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white pt-2">
          2. Data Isolation & Security
        </h2>
        <p>
          Every authenticated API endpoint verifies your short-lived identity token server-side. Customers can only view or modify their own profile, bag, wishlist, and order records.
        </p>
        <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white pt-2">
          3. Payment Confidentiality
        </h2>
        <p>
          We never store raw payment card numbers in our database. Unconfigured third-party gateways enforce explicit credential checks before processing live charges.
        </p>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-6">
      <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
        Terms of Service
      </h1>
      <p className="text-xs text-slate-500 font-mono">Effective Date: December 2026</p>
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <p>
          By accessing INFINITY STORE, you agree to the following commercial and platform governance terms.
        </p>
        <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white pt-2">
          1. Catalog & Pricing Accuracy
        </h2>
        <p>
          All authoritative product prices, stock counts, and coupon calculations are verified server-side during checkout. Sample entries marked Demo Catalog are provided for demonstration purposes.
        </p>
        <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white pt-2">
          2. Orders & Fulfillment
        </h2>
        <p>
          Confirmed Cash on Delivery and authorized orders reserve inventory atomically. Cancellations prior to courier dispatch are honored upon request.
        </p>
        <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white pt-2">
          3. Warranty & Returns
        </h2>
        <p>
          Physical merchandise includes a 30-day return window and a 3-year hardware warranty against manufacturing defects.
        </p>
      </div>
    </div>
  );
}

export function ShippingPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-6">
      <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
        Shipping & Dispatch Policy
      </h1>
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <p>
          All confirmed physical orders are serialized, inspected, and dispatched within 24 to 48 business hours from our regional fulfillment hubs.
        </p>
        <p>
          Regional flat fees, complimentary shipping thresholds, and estimated delivery windows are calculated transparently at checkout by Shipping Zone.
        </p>
      </div>
    </div>
  );
}

export function ReturnPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-6">
      <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight">
        Returns & RMA Policy
      </h1>
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <p>
          Unopened or lightly inspected hardware in complete original packaging may be returned within 30 calendar days of courier delivery.
        </p>
        <p>
          Signed-in customers can initiate an RMA directly from Account -&gt; Returns &amp; RMA for either instant Store Credit or original payment settlement.
        </p>
      </div>
    </div>
  );
}

export function MaintenancePage() {
  const { navigate } = useStore();
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
      <ShieldAlert className="w-10 h-10 text-blue-600" />
      <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white">
        Scheduled Platform Maintenance
      </h1>
      <p className="text-sm text-slate-500 max-w-md">
        INFINITY STORE is performing brief infrastructure maintenance. Administrators can continue accessing the Admin Dashboard.
      </p>
      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
        >
          Admin Portal
        </button>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const { navigate } = useStore();
  return (
    <div className="min-h-[65vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
      <p className="font-mono text-sm font-bold text-blue-600">404</p>
      <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white">Page Not Found</h1>
      <p className="text-sm text-slate-500 max-w-md">
        The requested collection, SKU, or studio route could not be located.
      </p>
      <button
        type="button"
        onClick={() => navigate('/')}
        className="px-5 py-2.5 bg-slate-950 dark:bg-blue-600 text-white text-xs font-medium rounded-lg"
      >
        Return Home
      </button>
    </div>
  );
}
