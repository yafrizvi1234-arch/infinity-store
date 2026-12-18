import { Router } from 'express';
import { eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../db/index.ts';
import { orderEvents, orders, paymentTransactions } from '../../db/schema.ts';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.ts';
import { createRateLimiter, logAudit } from '../../middleware/rateLimit.ts';
import { getPaymentProvidersStatus, verifyWebhookSignature } from '../payments/adapters.ts';

export const paymentsRouter = Router();

const paymentRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  keyPrefix: 'payments',
});

paymentsRouter.get('/payments/providers', (_req, res) => {
  res.json({ providers: getPaymentProvidersStatus() });
});

paymentsRouter.post('/payments/session', paymentRateLimit, optionalAuth, async (req: AuthRequest, res) => {
  try {
    const provider = typeof req.body?.provider === 'string' ? req.body.provider.trim().toLowerCase() : '';
    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().toUpperCase() : '';
    const providers = getPaymentProvidersStatus();
    const spec = providers.find((p) => p.id === provider);

    if (!spec) {
      res.status(400).json({ error: 'Unsupported payment provider.' });
      return;
    }

    if (spec.id === 'online_demo' && !spec.isConfigured) {
      res.status(403).json({
        error: 'Demo payment mode is disabled while live card gateway mode is active.',
      });
      return;
    }

    if (spec.mode === 'integration_ready' && !spec.isConfigured) {
      res.status(501).json({
        error: `${spec.name} requires server credentials before live card authorization can be initiated.`,
        code: 'CONFIGURATION_REQUIRED',
        missingEnvVars: spec.missingEnvVars,
        provider: spec,
      });
      return;
    }

    if (!orderNumber) {
      res.status(400).json({ error: 'Order number is required to initialize payment session.' });
      return;
    }

    const orderRows = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
    if (orderRows.length === 0) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const order = orderRows[0];
    if (order.profileId !== null) {
      const isOwner = req.profile?.id === order.profileId;
      const isAdmin = req.profile?.role === 'admin';
      if (!isOwner && !isAdmin) {
        res.status(403).json({ error: 'Not authorized to initialize payment for this order.' });
        return;
      }
    } else {
      const customerEmail =
        typeof req.body?.customerEmail === 'string' ? req.body.customerEmail.trim().toLowerCase() : '';
      if (!customerEmail || customerEmail !== order.customerEmail.toLowerCase()) {
        res.status(403).json({ error: 'Matching customer email required for guest order payment session.' });
        return;
      }
    }

    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
        ? req.body.idempotencyKey.trim().slice(0, 80)
        : `sess_${order.orderNumber}_${provider}_${crypto.randomUUID().slice(0, 8)}`;

    res.json({
      ok: true,
      provider: spec.id,
      mode: spec.mode,
      orderNumber: order.orderNumber,
      amountCents: order.totalCents,
      idempotencyKey,
      message:
        spec.mode === 'live_configured'
          ? `${spec.name} session initialized.`
          : `${spec.name} recorded without real card capture.`,
    });
  } catch (error) {
    console.error('Payment session error:', error);
    res.status(500).json({ error: 'Unable to initialize payment session.' });
  }
});

paymentsRouter.post('/payments/webhook/:provider', paymentRateLimit, async (req, res) => {
  try {
    const provider = req.params['provider']?.trim().toLowerCase() || '';
    if (!['stripe', 'paypal', 'sslcommerz', 'bkash', 'nagad'].includes(provider)) {
      res.status(400).json({ error: 'Webhooks are only supported for external payment gateways.' });
      return;
    }

    const signature =
      (req.headers['x-signature'] as string | undefined) ||
      (req.headers['stripe-signature'] as string | undefined);
    const rawPayload = JSON.stringify(req.body ?? {});
    const check = verifyWebhookSignature(provider, rawPayload, signature);

    if (!check.verified) {
      await logAudit({
        action: 'PAYMENT_WEBHOOK_REJECTED',
        entityType: 'payment_webhook',
        entityId: provider,
        details: { reason: check.reason },
      });
      res.status(401).json({ error: check.reason || 'Invalid webhook signature.' });
      return;
    }

    const orderNumber =
      typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().toUpperCase() : '';
    const externalRef =
      typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim().slice(0, 80) : '';
    const status = req.body?.status === 'paid' ? 'paid' : 'failed';

    if (!orderNumber) {
      res.status(400).json({ error: 'Webhook payload missing orderNumber.' });
      return;
    }

    const existingTx = externalRef
      ? await db
          .select()
          .from(paymentTransactions)
          .where(eq(paymentTransactions.externalRef, externalRef))
          .limit(1)
      : [];
    if (existingTx.length > 0) {
      res.json({ received: true, duplicate: true });
      return;
    }

    const orderRows = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
    if (orderRows.length === 0) {
      res.status(404).json({ error: 'Referenced order not found.' });
      return;
    }

    const order = orderRows[0];
    await db.transaction(async (tx) => {
      await tx.insert(paymentTransactions).values({
        orderId: order.id,
        orderNumber: order.orderNumber,
        provider,
        externalRef,
        amountCents: order.totalCents,
        status,
        rawMeta: req.body ?? {},
      });

      await tx
        .update(orders)
        .set({
          paymentStatus: status,
          status: status === 'paid' ? 'confirmed' : order.status,
          trackingNote:
            status === 'paid'
              ? `Webhook confirmed payment via ${provider.toUpperCase()}.`
              : `Payment notification (${provider.toUpperCase()}): ${status}`,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await tx.insert(orderEvents).values({
        orderId: order.id,
        actorRole: 'webhook',
        status: status === 'paid' ? 'confirmed' : order.status,
        note: `Payment webhook processed (${provider}: ${status}).`,
      });
    });

    res.json({ received: true });
  } catch (error) {
    console.error('Payment webhook handler error:', error);
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
});
