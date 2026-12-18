import crypto from 'node:crypto';
import { and, eq, gte, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  cartItems,
  carts,
  coupons,
  giftCards,
  loyaltyTransactions,
  orderEvents,
  orderItems,
  orders,
  paymentTransactions,
  products,
  profiles,
  shippingZones,
  stockMovements,
  storeSettings,
  vendors,
} from '../../db/schema.ts';
import { DEFAULT_STORE_SETTINGS } from '../../db/seed.ts';
import type { ProfileRow } from '../../middleware/auth.ts';
import { getPaymentProvidersStatus, isDemoCheckoutAllowed } from '../payments/adapters.ts';

export interface CheckoutInput {
  profile: ProfileRow | null;
  isGuest: boolean;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  shippingCountry: string;
  shippingZoneId?: number | null;
  shippingMethod?: string;
  paymentMethod: string;
  paymentSenderNumber?: string;
  paymentTrxId?: string;
  couponCode?: string;
  giftCardCode?: string;
  useStoreCredit?: boolean;
  idempotencyKey?: string;
  items: Array<{ productId: number; variantLabel?: string; quantity: number }>;
}

export function resolveEffectiveUnitPriceCents(
  prod: typeof products.$inferSelect,
  quantity: number,
  customerGroup = 'retail',
): number {
  const now = Date.now();
  const flashActive =
    prod.flashSalePriceCents !== null &&
    prod.flashSalePriceCents > 0 &&
    (!prod.flashSaleEndsAt || new Date(prod.flashSaleEndsAt).getTime() > now);

  let price = flashActive ? prod.flashSalePriceCents! : prod.priceCents;

  if (Array.isArray(prod.tierPricing) && prod.tierPricing.length > 0) {
    const sortedTiers = [...prod.tierPricing].sort((a, b) => b.minQty - a.minQty);
    const matched = sortedTiers.find((t) => quantity >= t.minQty);
    if (matched && matched.unitPriceCents > 0) {
      price = Math.min(price, matched.unitPriceCents);
    }
  }

  if (customerGroup === 'vip') {
    price = Math.round(price * 0.95);
  }
  return price;
}

export async function executeAtomicOrder(input: CheckoutInput) {
  const allowedMethods = new Set([
    'cod',
    'bkash',
    'nagad',
    'store_credit',
    'stripe',
    'paypal',
    'sslcommerz',
    'online_demo',
  ]);
  const paymentMethod = allowedMethods.has(input.paymentMethod) ? input.paymentMethod : 'cod';

  const providers = getPaymentProvidersStatus();
  const providerSpec = providers.find((p) => p.id === paymentMethod);
  if (paymentMethod === 'online_demo' && !isDemoCheckoutAllowed()) {
    throw new Error('DEMO_PAYMENT_DISABLED');
  }
  if (providerSpec && providerSpec.mode === 'integration_ready' && !providerSpec.isConfigured) {
    const err = new Error(`GATEWAY_UNCONFIGURED:${providerSpec.name}`);
    (err as Error & { missingEnvVars?: string[] }).missingEnvVars = providerSpec.missingEnvVars;
    throw err;
  }

  if (paymentMethod === 'store_credit' && !input.profile) {
    throw new Error('STORE_CREDIT_REQUIRES_AUTH');
  }

  if (
    (paymentMethod === 'bkash' || paymentMethod === 'nagad') &&
    (!input.paymentSenderNumber?.trim() || (input.paymentTrxId?.trim().length ?? 0) < 5)
  ) {
    throw new Error(
      `MFS_FIELDS_REQUIRED:${paymentMethod === 'bkash' ? 'bKash' : 'Nagad'}`,
    );
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('EMPTY_BAG');
  }

  if (input.idempotencyKey) {
    const existingTx = await db
      .select()
      .from(paymentTransactions)
      .where(eq(paymentTransactions.idempotencyKey, input.idempotencyKey))
      .limit(1);
    if (existingTx.length > 0 && existingTx[0].orderId) {
      const existingOrder = await db
        .select()
        .from(orders)
        .where(eq(orders.id, existingTx[0].orderId))
        .limit(1);
      if (existingOrder.length > 0) {
        const ord = existingOrder[0];
        const sameOwner = input.profile
          ? ord.profileId === input.profile.id
          : ord.profileId === null &&
            ord.customerEmail.toLowerCase() === input.customerEmail.trim().toLowerCase();
        if (!sameOwner) {
          throw new Error('DUPLICATE_IDEMPOTENCY_KEY');
        }
        const existingItems = await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, ord.id));
        return { ...ord, items: existingItems };
      }
    }
  }

  const settingsRow = await db
    .select()
    .from(storeSettings)
    .where(eq(storeSettings.key, 'general'))
    .limit(1);
  const settings = {
    ...DEFAULT_STORE_SETTINGS,
    ...((settingsRow[0]?.value ?? {}) as Partial<typeof DEFAULT_STORE_SETTINGS>),
  };

  let zone: typeof shippingZones.$inferSelect | null = null;
  if (input.shippingZoneId) {
    const zRows = await db
      .select()
      .from(shippingZones)
      .where(eq(shippingZones.id, input.shippingZoneId))
      .limit(1);
    zone = zRows[0] ?? null;
  } else {
    const allZones = await db.select().from(shippingZones).where(eq(shippingZones.isActive, true));
    zone =
      allZones.find((z) =>
        z.countries.some((c) => c.toLowerCase() === input.shippingCountry.trim().toLowerCase()),
      ) ?? null;
  }

  return db.transaction(async (tx) => {
    let subtotalCents = 0;
    const vendorSplits = new Map<number, number>();
    const verifiedItems: Array<{
      productId: number;
      vendorId: number | null;
      productName: string;
      productImage: string;
      variantLabel: string;
      quantity: number;
      unitPriceCents: number;
      lineTotalCents: number;
    }> = [];

    for (const rawItem of input.items) {
      const productId = Number(rawItem?.productId);
      const quantity = Math.floor(Number(rawItem?.quantity));
      const variantLabel =
        typeof rawItem?.variantLabel === 'string' && rawItem.variantLabel.trim()
          ? rawItem.variantLabel.trim().slice(0, 120)
          : 'Standard';

      if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
        throw new Error('INVALID_ITEM');
      }

      const precheck = await tx.select().from(products).where(eq(products.id, productId)).limit(1);
      if (precheck.length === 0) {
        throw new Error('INVALID_ITEM');
      }
      const prodMeta = precheck[0];
      const isScheduledActive =
        prodMeta.status === 'scheduled' &&
        prodMeta.publishAt !== null &&
        new Date(prodMeta.publishAt).getTime() <= Date.now();
      if (prodMeta.status !== 'published' && !isScheduledActive) {
        throw new Error('INVALID_ITEM');
      }
      if (quantity < (prodMeta.moq ?? 1)) {
        throw new Error(`MOQ_REQUIRED:${prodMeta.name}:${prodMeta.moq}`);
      }

      const decremented = await tx
        .update(products)
        .set({
          stock: sql`${products.stock} - ${quantity}`,
          soldCount: sql`${products.soldCount} + ${quantity}`,
          updatedAt: new Date(),
        })
        .where(and(eq(products.id, productId), gte(products.stock, quantity)))
        .returning();

      if (decremented.length === 0) {
        throw new Error(`OUT_OF_STOCK:${precheck[0].name} (only ${precheck[0].stock} left)`);
      }

      const prod = decremented[0];
      const unitPriceCents = resolveEffectiveUnitPriceCents(
        prod,
        quantity,
        input.profile?.customerGroup ?? 'retail',
      );
      const lineTotalCents = unitPriceCents * quantity;
      subtotalCents += lineTotalCents;

      if (prod.vendorId) {
        vendorSplits.set(prod.vendorId, (vendorSplits.get(prod.vendorId) ?? 0) + lineTotalCents);
      }

      verifiedItems.push({
        productId: prod.id,
        vendorId: prod.vendorId ?? null,
        productName: prod.name,
        productImage: prod.images[0] ?? '',
        variantLabel,
        quantity,
        unitPriceCents,
        lineTotalCents,
      });

      await tx.insert(stockMovements).values({
        productId: prod.id,
        delta: -quantity,
        reason: 'Customer Checkout',
        actorEmail: input.customerEmail,
      });
    }

    let couponDiscountCents = 0;
    let appliedCouponCode: string | null = null;
    if (input.couponCode?.trim()) {
      const code = input.couponCode.trim().toUpperCase();
      const couponRows = await tx.select().from(coupons).where(eq(coupons.code, code)).limit(1);
      if (couponRows.length > 0) {
        const coupon = couponRows[0];
        const notExpired = !coupon.expiresAt || new Date(coupon.expiresAt).getTime() >= Date.now();
        const hasUses = coupon.maxUses === null || coupon.usedCount < coupon.maxUses;
        if (coupon.isActive && notExpired && hasUses && subtotalCents >= coupon.minOrderCents) {
          const incremented = await tx
            .update(coupons)
            .set({ usedCount: sql`${coupons.usedCount} + 1` })
            .where(
              and(
                eq(coupons.id, coupon.id),
                or(isNull(coupons.maxUses), lt(coupons.usedCount, coupons.maxUses)),
              ),
            )
            .returning();
          if (incremented.length > 0) {
            couponDiscountCents =
              coupon.discountType === 'percentage'
                ? Math.round((subtotalCents * coupon.discountValue) / 100)
                : Math.min(subtotalCents, coupon.discountValue);
            appliedCouponCode = coupon.code;
          }
        }
      }
    }

    const discountedSubtotal = Math.max(0, subtotalCents - couponDiscountCents);
    const shippingThreshold = zone?.freeThresholdCents ?? settings.freeShippingThresholdCents ?? 25000;
    const flatShipping = zone?.flatRateCents ?? settings.flatShippingCents ?? 1800;
    const shippingCents = discountedSubtotal >= shippingThreshold ? 0 : flatShipping;
    const taxRateBps = zone?.taxRateBps ?? settings.taxRateBps ?? 0;
    const taxCents = taxRateBps > 0 ? Math.round((discountedSubtotal * taxRateBps) / 10000) : 0;

    const grossBeforeGift = discountedSubtotal + shippingCents + taxCents;

    let giftDeductionCents = 0;
    let appliedGiftCardCode: string | null = null;
    if (input.giftCardCode?.trim()) {
      const gcCode = input.giftCardCode.trim().toUpperCase();
      const gcRows = await tx.select().from(giftCards).where(eq(giftCards.code, gcCode)).limit(1);
      if (gcRows.length > 0) {
        const gc = gcRows[0];
        const notExpired = !gc.expiresAt || new Date(gc.expiresAt).getTime() >= Date.now();
        if (gc.isActive && notExpired && gc.balanceCents > 0) {
          const candidateDeduction = Math.min(grossBeforeGift, gc.balanceCents);
          if (candidateDeduction > 0) {
            const deducted = await tx
              .update(giftCards)
              .set({ balanceCents: sql`${giftCards.balanceCents} - ${candidateDeduction}` })
              .where(and(eq(giftCards.id, gc.id), gte(giftCards.balanceCents, candidateDeduction)))
              .returning();
            if (deducted.length > 0) {
              giftDeductionCents = candidateDeduction;
              appliedGiftCardCode = gc.code;
            }
          }
        }
      }
    }

    const discountCents = couponDiscountCents + giftDeductionCents;
    const grossTotalCents = Math.max(0, grossBeforeGift - giftDeductionCents);

    let storeCreditUsedCents = 0;
    if ((input.useStoreCredit || paymentMethod === 'store_credit') && input.profile) {
      const freshProfile = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.id, input.profile.id))
        .limit(1);
      const availCredit = freshProfile[0]?.storeCreditCents ?? 0;
      if (paymentMethod === 'store_credit' && availCredit < grossTotalCents) {
        throw new Error(`INSUFFICIENT_STORE_CREDIT:${availCredit}`);
      }
      storeCreditUsedCents = Math.min(availCredit, grossTotalCents);
      if (storeCreditUsedCents > 0) {
        await tx
          .update(profiles)
          .set({
            storeCreditCents: sql`${profiles.storeCreditCents} - ${storeCreditUsedCents}`,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, input.profile.id));

        await tx.insert(loyaltyTransactions).values({
          profileId: input.profile.id,
          pointsDelta: 0,
          storeCreditDeltaCents: -storeCreditUsedCents,
          reason: 'Applied Store Credit at Checkout',
        });
      }
    }

    const totalCents = Math.max(0, grossTotalCents - storeCreditUsedCents);

    const paymentStatus =
      paymentMethod === 'online_demo'
        ? 'demo_authorized'
        : totalCents === 0 && (storeCreditUsedCents > 0 || giftDeductionCents > 0)
          ? 'paid'
          : paymentMethod === 'store_credit'
            ? 'paid'
            : paymentMethod === 'cod'
              ? 'pending_cod'
              : paymentMethod === 'bkash' || paymentMethod === 'nagad'
                ? 'pending_verification'
                : 'awaiting_gateway';

    const orderNumber = `INF-${crypto.randomInt(100000, 999999)}`;
    const primaryVendorId = vendorSplits.size === 1 ? [...vendorSplits.keys()][0] : null;

    const trackingNote =
      paymentStatus === 'demo_authorized'
        ? 'Demo checkout authorized (Test Mode — not a real payment).'
        : paymentMethod === 'cod'
          ? 'Cash on Delivery order confirmed. Preparing dispatch.'
          : paymentMethod === 'bkash'
            ? `bKash payment submitted (TrxID: ${input.paymentTrxId}). Pending merchant verification.`
            : paymentMethod === 'nagad'
              ? `Nagad payment submitted (TrxID: ${input.paymentTrxId}). Pending merchant verification.`
              : paymentStatus === 'paid'
                ? 'Payment verified. Preparing shipment.'
                : `Awaiting live ${paymentMethod.toUpperCase()} gateway confirmation.`;

    const estimatedDeliveryDate = new Date(Date.now() + 5 * 24 * 3600 * 1000);

    const insertedOrders = await tx
      .insert(orders)
      .values({
        orderNumber,
        profileId: input.profile?.id ?? null,
        vendorId: primaryVendorId,
        isGuest: input.isGuest,
        customerEmail: input.customerEmail,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        shippingAddress: input.shippingAddress,
        shippingCity: input.shippingCity,
        shippingPostalCode: input.shippingPostalCode,
        shippingCountry: input.shippingCountry,
        shippingZone: zone?.name ?? 'International Express',
        shippingMethod: input.shippingMethod?.trim() || 'Express Courier',
        estimatedDeliveryDate,
        subtotalCents,
        discountCents,
        taxCents,
        storeCreditUsedCents,
        shippingCents,
        totalCents,
        couponCode: appliedCouponCode,
        giftCardCode: appliedGiftCardCode,
        paymentMethod,
        paymentStatus,
        paymentSenderNumber: input.paymentSenderNumber?.trim() || null,
        paymentTrxId: input.paymentTrxId?.trim().toUpperCase() || null,
        status: paymentStatus === 'paid' ? 'confirmed' : 'pending',
        trackingNote,
      })
      .returning();

    const order = insertedOrders[0];

    await tx.insert(orderItems).values(
      verifiedItems.map((item) => ({
        orderId: order.id,
        ...item,
      })),
    );

    await tx.insert(orderEvents).values({
      orderId: order.id,
      actorRole: input.isGuest ? 'guest' : 'customer',
      status: order.status,
      note: trackingNote,
    });

    await tx.insert(paymentTransactions).values({
      orderId: order.id,
      orderNumber: order.orderNumber,
      provider: paymentMethod,
      externalRef: input.paymentTrxId?.trim().toUpperCase() || '',
      idempotencyKey: input.idempotencyKey || '',
      amountCents: totalCents > 0 ? totalCents : storeCreditUsedCents,
      currency: settings.currencyCode || 'USD',
      status: paymentStatus,
      rawMeta: { isGuest: input.isGuest, storeCreditUsedCents, isDemoOrder: paymentStatus === 'demo_authorized' },
    });

    // Credit vendor ledgers only for real non-demo orders
    if (paymentStatus !== 'demo_authorized') {
      for (const [vId, vSubtotal] of vendorSplits.entries()) {
        const vRows = await tx.select().from(vendors).where(eq(vendors.id, vId)).limit(1);
        if (vRows.length > 0) {
          const feePct = vRows[0].commissionRatePct ?? 12;
          const netCents = Math.round(vSubtotal * ((100 - feePct) / 100));
          await tx
            .update(vendors)
            .set({
              totalEarningsCents: sql`${vendors.totalEarningsCents} + ${netCents}`,
              pendingPayoutCents: sql`${vendors.pendingPayoutCents} + ${netCents}`,
              updatedAt: new Date(),
            })
            .where(eq(vendors.id, vId));
        }
      }
    }

    // Clear saved DB cart & award loyalty points (real orders only) for authenticated buyers
    if (input.profile) {
      const userCart = await tx.select().from(carts).where(eq(carts.profileId, input.profile.id)).limit(1);
      if (userCart.length > 0) {
        await tx
          .delete(cartItems)
          .where(and(eq(cartItems.cartId, userCart[0].id), eq(cartItems.savedForLater, false)));
      }

      if (paymentStatus !== 'demo_authorized') {
        const earnedPoints = Math.max(1, Math.floor(grossTotalCents / 100) * (settings.loyaltyPointsPerDollar ?? 1));
        await tx
          .update(profiles)
          .set({
            fullName: input.customerName,
            phone: input.customerPhone,
            address: input.shippingAddress,
            city: input.shippingCity,
            postalCode: input.shippingPostalCode,
            country: input.shippingCountry,
            loyaltyPoints: sql`${profiles.loyaltyPoints} + ${earnedPoints}`,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, input.profile.id));

        await tx.insert(loyaltyTransactions).values({
          profileId: input.profile.id,
          pointsDelta: earnedPoints,
          storeCreditDeltaCents: 0,
          reason: `Earned on Order ${order.orderNumber}`,
        });
      }
    }

    return { ...order, items: verifiedItems };
  });
}
