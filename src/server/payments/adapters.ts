import crypto from 'node:crypto';

export type PaymentProviderId =
  | 'cod'
  | 'bkash'
  | 'nagad'
  | 'store_credit'
  | 'stripe'
  | 'paypal'
  | 'sslcommerz'
  | 'online_demo';

export interface PaymentProviderStatus {
  id: PaymentProviderId;
  name: string;
  category: 'cash' | 'mobile_wallet' | 'card_gateway' | 'wallet_credit' | 'demo';
  mode: 'active' | 'manual_verification' | 'live_configured' | 'integration_ready' | 'demo_mode';
  isConfigured: boolean;
  missingEnvVars: string[];
  supportsRefunds: boolean;
  description: string;
}

export function hasLiveCardGatewayConfigured(): boolean {
  return Boolean(
    process.env['PAYMENT_GATEWAY_SECRET']?.trim() ||
      process.env['STRIPE_SECRET_KEY']?.trim() ||
      (process.env['PAYPAL_CLIENT_ID']?.trim() && process.env['PAYPAL_CLIENT_SECRET']?.trim()) ||
      (process.env['SSLCOMMERZ_STORE_ID']?.trim() && process.env['SSLCOMMERZ_STORE_PASSWD']?.trim()),
  );
}

export function isDemoCheckoutAllowed(): boolean {
  if (process.env['ALLOW_DEMO_PAYMENT'] === 'false') return false;
  if (process.env['ALLOW_DEMO_PAYMENT'] === 'true') return true;
  // Disable unverified demo checkout automatically once live card gateway secrets are configured
  return !hasLiveCardGatewayConfigured();
}

export function getPaymentProvidersStatus(): PaymentProviderStatus[] {
  const stripeConfigured = Boolean(process.env['STRIPE_SECRET_KEY']?.trim());
  const paypalConfigured = Boolean(
    process.env['PAYPAL_CLIENT_ID']?.trim() && process.env['PAYPAL_CLIENT_SECRET']?.trim(),
  );
  const sslConfigured = Boolean(
    process.env['SSLCOMMERZ_STORE_ID']?.trim() && process.env['SSLCOMMERZ_STORE_PASSWD']?.trim(),
  );
  const bkashApiConfigured = Boolean(
    process.env['BKASH_APP_KEY']?.trim() && process.env['BKASH_APP_SECRET']?.trim(),
  );
  const nagadApiConfigured = Boolean(process.env['NAGAD_MERCHANT_ID']?.trim());
  const demoAllowed = isDemoCheckoutAllowed();

  return [
    {
      id: 'cod',
      name: 'Cash on Delivery (COD)',
      category: 'cash',
      mode: 'active',
      isConfigured: true,
      missingEnvVars: [],
      supportsRefunds: false,
      description: 'Collect cash upon courier delivery confirmation.',
    },
    {
      id: 'bkash',
      name: 'bKash',
      category: 'mobile_wallet',
      mode: bkashApiConfigured ? 'live_configured' : 'manual_verification',
      isConfigured: true,
      missingEnvVars: bkashApiConfigured ? [] : ['BKASH_APP_KEY', 'BKASH_APP_SECRET'],
      supportsRefunds: bkashApiConfigured,
      description: bkashApiConfigured
        ? 'Tokenized bKash Checkout API ready.'
        : 'Active via merchant number & TrxID verification in Admin Portal.',
    },
    {
      id: 'nagad',
      name: 'Nagad',
      category: 'mobile_wallet',
      mode: nagadApiConfigured ? 'live_configured' : 'manual_verification',
      isConfigured: true,
      missingEnvVars: nagadApiConfigured ? [] : ['NAGAD_MERCHANT_ID'],
      supportsRefunds: nagadApiConfigured,
      description: nagadApiConfigured
        ? 'Nagad Merchant API ready.'
        : 'Active via merchant number & TrxID verification in Admin Portal.',
    },
    {
      id: 'store_credit',
      name: 'INFINITY Store Credit',
      category: 'wallet_credit',
      mode: 'active',
      isConfigured: true,
      missingEnvVars: [],
      supportsRefunds: true,
      description: 'Instant settlement using loyalty & refund wallet credit.',
    },
    {
      id: 'stripe',
      name: 'Stripe Global Cards',
      category: 'card_gateway',
      mode: stripeConfigured ? 'live_configured' : 'integration_ready',
      isConfigured: stripeConfigured,
      missingEnvVars: stripeConfigured ? [] : ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
      supportsRefunds: stripeConfigured,
      description: stripeConfigured
        ? 'Stripe Checkout & Webhook verification active.'
        : 'Adapter ready. Add STRIPE_SECRET_KEY in environment secrets to charge live cards.',
    },
    {
      id: 'paypal',
      name: 'PayPal Express',
      category: 'card_gateway',
      mode: paypalConfigured ? 'live_configured' : 'integration_ready',
      isConfigured: paypalConfigured,
      missingEnvVars: paypalConfigured ? [] : ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
      supportsRefunds: paypalConfigured,
      description: paypalConfigured
        ? 'PayPal Orders v2 integration configured.'
        : 'Adapter ready. Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in secrets.',
    },
    {
      id: 'sslcommerz',
      name: 'SSLCommerz (BD Cards & MFS)',
      category: 'card_gateway',
      mode: sslConfigured ? 'live_configured' : 'integration_ready',
      isConfigured: sslConfigured,
      missingEnvVars: sslConfigured ? [] : ['SSLCOMMERZ_STORE_ID', 'SSLCOMMERZ_STORE_PASSWD'],
      supportsRefunds: sslConfigured,
      description: sslConfigured
        ? 'SSLCommerz multi-channel gateway active.'
        : 'Adapter ready. Add SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWD in secrets.',
    },
    {
      id: 'online_demo',
      name: 'Online Payment (Test / Demo Mode)',
      category: 'demo',
      mode: 'demo_mode',
      isConfigured: demoAllowed,
      missingEnvVars: [],
      supportsRefunds: false,
      description: demoAllowed
        ? 'Sandbox-only authorization (demo_authorized). Never accepted as real paid revenue.'
        : 'Disabled while live payment gateway mode is active.',
    },
  ];
}

export function verifyWebhookSignature(
  provider: string,
  rawPayload: string,
  signatureHeader: string | undefined,
): { verified: boolean; reason?: string } {
  if (!signatureHeader) {
    return { verified: false, reason: 'Missing webhook signature header.' };
  }

  let secret = '';
  if (provider === 'stripe') {
    secret = process.env['STRIPE_WEBHOOK_SECRET']?.trim() || '';
  } else if (provider === 'sslcommerz') {
    secret = process.env['SSLCOMMERZ_STORE_PASSWD']?.trim() || '';
  } else if (provider === 'bkash') {
    secret = process.env['BKASH_APP_SECRET']?.trim() || '';
  } else {
    secret = process.env['PAYMENT_GATEWAY_SECRET']?.trim() || '';
  }

  if (!secret) {
    return { verified: false, reason: `Webhook secret not configured for ${provider}.` };
  }

  const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
  const providedClean = signatureHeader.replace(/^sha256=/, '').trim();

  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(providedClean, 'utf8');
    if (a.length !== b.length) {
      return { verified: false, reason: 'Webhook signature mismatch.' };
    }
    return { verified: crypto.timingSafeEqual(a, b) };
  } catch {
    return { verified: false, reason: 'Malformed webhook signature.' };
  }
}
