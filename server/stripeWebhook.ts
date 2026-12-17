import crypto from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import Stripe from 'stripe';

export const ADMIN_EMAIL = 'yersontorrealbayltc@gmail.com';
const DEFAULT_PRO_PRICE_USD = 2.99;
const PRO_DURATION_DAYS = 30;
const SAFE_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;

export interface StripeEventLike {
  id: string;
  type: string;
  created?: number;
  data: {
    object: Record<string, unknown>;
  };
}

export interface StoreDocSnapshot {
  exists: boolean;
  data: () => Record<string, unknown> | undefined;
}

export interface StoreTransactionAdapter {
  get: (collectionPath: string, docId: string) => Promise<StoreDocSnapshot>;
  set: (
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>,
    options?: { merge?: boolean }
  ) => void;
  update: (collectionPath: string, docId: string, data: Record<string, unknown>) => void;
}

export interface WebhookStoreAdapter {
  runTransaction: <T>(fn: (tx: StoreTransactionAdapter) => Promise<T>) => Promise<T>;
}

export interface StripeWebhookProcessResult {
  ok: boolean;
  eventId: string;
  eventType: string;
  action:
    | 'deduplicated'
    | 'activated_pro'
    | 'renewed_pro'
    | 'updated_subscription'
    | 'canceled_pro'
    | 'payment_failed'
    | 'refunded_or_disputed'
    | 'ignored_stale_out_of_order'
    | 'ignored_unmapped_user'
    | 'ignored_unhandled_event';
  deduplicated?: boolean;
  userId?: string;
  subscriptionId?: string;
  reason?: string;
}

export function createFirestoreWebhookAdapter(
  firestore: import('firebase-admin/firestore').Firestore
): WebhookStoreAdapter {
  return {
    runTransaction: async <T>(fn: (tx: StoreTransactionAdapter) => Promise<T>) => {
      return firestore.runTransaction(async (adminTx) => {
        const adapter: StoreTransactionAdapter = {
          get: async (collectionPath, docId) => {
            const snap = await adminTx.get(firestore.collection(collectionPath).doc(docId));
            return {
              exists: snap.exists,
              data: () => snap.data() as Record<string, unknown> | undefined,
            };
          },
          set: (collectionPath, docId, data, options) => {
            const ref = firestore.collection(collectionPath).doc(docId);
            if (options?.merge) {
              adminTx.set(ref, data, { merge: true });
            } else {
              adminTx.set(ref, data);
            }
          },
          update: (collectionPath, docId, data) => {
            const ref = firestore.collection(collectionPath).doc(docId);
            adminTx.update(ref, data);
          },
        };
        return fn(adapter);
      });
    },
  };
}

export function verifyStripeSignatureHmac(
  rawBody: Buffer,
  sigHeader: string,
  secret: string,
  toleranceSeconds = 300
): boolean {
  if (!secret || !secret.trim() || secret.includes('MY_')) {
    return false;
  }
  const parts = sigHeader.split(',').map((item) => item.trim());
  const timestampParts = parts.filter((p) => p.startsWith('t='));
  if (timestampParts.length !== 1) {
    return false;
  }
  const timestampStr = timestampParts[0].slice(2);
  const signatures = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  const timestamp = Number(timestampStr);
  if (!Number.isFinite(timestamp) || timestamp <= 0 || signatures.length === 0) {
    return false;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > toleranceSeconds) {
    return false;
  }
  const signedPayload = `${timestampStr}.${rawBody.toString('utf8')}`;
  const expectedHex = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  return signatures.some((sig) => {
    if (!/^[a-f0-9]{64}$/i.test(sig)) return false;
    const candidateBuf = Buffer.from(sig, 'hex');
    return (
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf)
    );
  });
}

export function verifyAndParseStripeEvent(
  rawBody: Buffer,
  sigHeader: string,
  webhookSecret: string,
  stripeSecretKey?: string
): StripeEventLike {
  if (!webhookSecret || !webhookSecret.trim() || webhookSecret.includes('MY_')) {
    throw new Error('STRIPE_WEBHOOK_SECRET no configurado o inválido.');
  }
  if (!sigHeader || rawBody.length === 0) {
    throw new Error('Firma Stripe-Signature o payload vacío.');
  }
  if (stripeSecretKey && stripeSecretKey.trim() && !stripeSecretKey.includes('MY_')) {
    const stripe = new Stripe(stripeSecretKey.trim());
    const event = stripe.webhooks.constructEvent(rawBody, sigHeader, webhookSecret);
    return event as unknown as StripeEventLike;
  }

  if (!verifyStripeSignatureHmac(rawBody, sigHeader, webhookSecret)) {
    throw new Error('Firma Stripe-Signature inválida o expirada.');
  }

  const parsed = JSON.parse(rawBody.toString('utf8')) as StripeEventLike;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.id !== 'string' ||
    !parsed.id.trim() ||
    typeof parsed.type !== 'string' ||
    !parsed.type.trim() ||
    !parsed.data ||
    typeof parsed.data !== 'object' ||
    !parsed.data.object ||
    typeof parsed.data.object !== 'object' ||
    Array.isArray(parsed.data.object)
  ) {
    throw new Error('Evento de Stripe malformado.');
  }
  return parsed;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asMetadataUid(obj: Record<string, unknown>): string {
  const metadata = (obj.metadata && typeof obj.metadata === 'object' ? obj.metadata : {}) as Record<
    string,
    unknown
  >;
  const candidates = [
    asString(metadata.userId),
    asString(metadata.uid),
    asString(obj.client_reference_id),
  ];
  for (const cand of candidates) {
    if (cand && SAFE_ID_RE.test(cand)) {
      return cand;
    }
  }
  return '';
}

function extractCustomerId(obj: Record<string, unknown>): string {
  if (typeof obj.customer === 'string') return obj.customer.trim();
  if (obj.customer && typeof obj.customer === 'object') {
    return asString((obj.customer as Record<string, unknown>).id);
  }
  return '';
}

function extractSubscriptionId(obj: Record<string, unknown>, eventType = ''): string {
  if (typeof obj.subscription === 'string') return obj.subscription.trim();
  if (obj.subscription && typeof obj.subscription === 'object') {
    return asString((obj.subscription as Record<string, unknown>).id);
  }
  const objectType = asString(obj.object);
  if (objectType === 'subscription' || eventType.startsWith('customer.subscription.')) {
    return asString(obj.id);
  }
  return '';
}

function extractPeriodEndMs(obj: Record<string, unknown>, fallbackDays = PRO_DURATION_DAYS): number {
  const periodEndSec = typeof obj.current_period_end === 'number' ? obj.current_period_end : 0;
  if (periodEndSec > 0) {
    return periodEndSec * 1000;
  }
  const lines = obj.lines as { data?: Array<{ period?: { end?: number } }> } | undefined;
  const lineEndSec = lines?.data?.[0]?.period?.end;
  if (typeof lineEndSec === 'number' && lineEndSec > 0) {
    return lineEndSec * 1000;
  }
  return Date.now() + fallbackDays * 24 * 60 * 60 * 1000;
}

function extractAmountUsd(obj: Record<string, unknown>): {
  amountUsd: number;
  hasExplicitAmount: boolean;
} {
  const rawCents =
    typeof obj.amount_total === 'number' && Number.isFinite(obj.amount_total)
      ? obj.amount_total
      : typeof obj.amount_paid === 'number' && Number.isFinite(obj.amount_paid)
      ? obj.amount_paid
      : typeof obj.amount === 'number' && Number.isFinite(obj.amount)
      ? obj.amount
      : null;
  if (rawCents !== null) {
    return {
      amountUsd: Number((Math.max(0, rawCents) / 100).toFixed(2)),
      hasExplicitAmount: true,
    };
  }
  return {
    amountUsd: DEFAULT_PRO_PRICE_USD,
    hasExplicitAmount: false,
  };
}

function safeDocId(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  return cleaned || fallback;
}

function isSameSecondStaleOrLowerPrecedence(params: {
  incomingType: string;
  incomingSubStatus?: string;
  lastAction: string;
}): boolean {
  const { incomingType, incomingSubStatus, lastAction } = params;
  const isAlreadyRevoked =
    lastAction === 'canceled_pro' || lastAction === 'refunded_or_disputed';

  if (isAlreadyRevoked) {
    const isNonRevokingEvent =
      incomingType === 'checkout.session.completed' ||
      incomingType === 'invoice.paid' ||
      incomingType === 'invoice.payment_succeeded' ||
      incomingType === 'customer.subscription.updated' ||
      incomingType === 'invoice.payment_failed';
    if (isNonRevokingEvent) {
      return true;
    }
  }

  const isAlreadyActivatedOrRenewed =
    lastAction === 'activated_pro' || lastAction === 'renewed_pro';
  if (
    isAlreadyActivatedOrRenewed &&
    incomingType === 'customer.subscription.updated' &&
    incomingSubStatus !== 'active' &&
    incomingSubStatus !== 'trialing' &&
    incomingSubStatus !== 'canceled'
  ) {
    return true;
  }

  return false;
}

export async function processStripeWebhookEvent(
  event: StripeEventLike,
  store: WebhookStoreAdapter,
  options?: { nowMs?: number }
): Promise<StripeWebhookProcessResult> {
  const eventId = safeDocId(event.id, `evt_${Date.now()}`);
  const eventType = event.type;
  const obj = event.data.object || {};
  const nowMs = options?.nowMs ?? Date.now();
  const nowTs = Timestamp.fromMillis(nowMs);
  const eventCreatedSec =
    typeof event.created === 'number' && Number.isFinite(event.created) && event.created > 0
      ? Math.floor(event.created)
      : null;

  return store.runTransaction(async (tx) => {
    // 1. Idempotency check by Stripe event.id
    const existingEvent = await tx.get('stripeWebhookEvents', eventId);
    if (existingEvent.exists) {
      return {
        ok: true,
        eventId,
        eventType,
        action: 'deduplicated',
        deduplicated: true,
      };
    }

    const customerId = extractCustomerId(obj);
    let userId = asMetadataUid(obj);

    if (!userId && customerId) {
      const custSnap = await tx.get('stripeCustomers', safeDocId(customerId, 'unknown_cust'));
      const custData = custSnap.data();
      if (custData && typeof custData.userId === 'string' && SAFE_ID_RE.test(custData.userId)) {
        userId = custData.userId;
      }
    }

    const handledTypes = new Set([
      'checkout.session.completed',
      'invoice.paid',
      'invoice.payment_succeeded',
      'customer.subscription.updated',
      'customer.subscription.deleted',
      'invoice.payment_failed',
      'charge.refunded',
      'charge.dispute.created',
    ]);

    if (!handledTypes.has(eventType)) {
      tx.set('stripeWebhookEvents', eventId, {
        eventId,
        eventType,
        eventCreatedSec,
        status: 'ignored_unhandled',
        processedAt: nowTs,
      });
      return {
        ok: true,
        eventId,
        eventType,
        action: 'ignored_unhandled_event',
      };
    }

    if (!userId) {
      tx.set('stripeWebhookEvents', eventId, {
        eventId,
        eventType,
        eventCreatedSec,
        customerId: customerId || null,
        status: 'ignored_unmapped_user',
        processedAt: nowTs,
      });
      return {
        ok: true,
        eventId,
        eventType,
        action: 'ignored_unmapped_user',
        reason: 'No se pudo asociar un userId válido ni stripeCustomers para este evento.',
      };
    }

    const userSnap = await tx.get('users', userId);
    if (!userSnap.exists) {
      tx.set('stripeWebhookEvents', eventId, {
        eventId,
        eventType,
        eventCreatedSec,
        userId,
        status: 'ignored_missing_user',
        processedAt: nowTs,
      });
      return {
        ok: true,
        eventId,
        eventType,
        action: 'ignored_unmapped_user',
        userId,
        reason: `Usuario ${userId} no existe en Firestore.`,
      };
    }

    const userData = userSnap.data() || {};
    const publicSnap = await tx.get('publicProfiles', userId);
    const settingsSnap = await tx.get('gymSettings', 'monetization');
    const configuredPriceUsd = Number(settingsSnap.data()?.proPriceUsd);
    const expectedProPriceUsd =
      Number.isFinite(configuredPriceUsd) && configuredPriceUsd >= 1 && configuredPriceUsd <= 100
        ? configuredPriceUsd
        : DEFAULT_PRO_PRICE_USD;

    const currency = asString(obj.currency).toLowerCase();
    if (currency && currency !== 'usd') {
      tx.set('stripeWebhookEvents', eventId, {
        eventId,
        eventType,
        eventCreatedSec,
        userId,
        currency,
        status: 'rejected_currency_mismatch',
        processedAt: nowTs,
      });
      return {
        ok: true,
        eventId,
        eventType,
        action: 'ignored_unhandled_event',
        userId,
        reason: `Moneda no admitida (${currency.toUpperCase()}); solo USD autorizado.`,
      };
    }

    const fallbackSubId =
      typeof userData.proReference === 'string' && SAFE_ID_RE.test(userData.proReference)
        ? userData.proReference
        : `stripe_${userId}`;
    const subscriptionId = safeDocId(
      extractSubscriptionId(obj, eventType) || fallbackSubId,
      fallbackSubId
    );
    const existingSubSnap = await tx.get('subscriptions', subscriptionId);
    const existingSubData = existingSubSnap.exists ? existingSubSnap.data() || {} : {};
    const lastCreatedSec =
      typeof existingSubData.lastStripeEventCreatedSec === 'number' &&
      Number.isFinite(existingSubData.lastStripeEventCreatedSec)
        ? existingSubData.lastStripeEventCreatedSec
        : null;
    const lastAction = asString(existingSubData.lastAction);
    const incomingSubStatus = asString(obj.status);

    // 2. Out-of-order event protection using event.created monotonic watermark
    if (eventCreatedSec !== null && lastCreatedSec !== null) {
      if (
        eventCreatedSec < lastCreatedSec ||
        (eventCreatedSec === lastCreatedSec &&
          isSameSecondStaleOrLowerPrecedence({
            incomingType: eventType,
            incomingSubStatus,
            lastAction,
          }))
      ) {
        tx.set('stripeWebhookEvents', eventId, {
          eventId,
          eventType,
          eventCreatedSec,
          lastStripeEventCreatedSec: lastCreatedSec,
          userId,
          subscriptionId,
          status: 'ignored_stale_out_of_order',
          processedAt: nowTs,
        });
        return {
          ok: true,
          eventId,
          eventType,
          action: 'ignored_stale_out_of_order',
          userId,
          subscriptionId,
          reason: `Evento fuera de orden (created=${eventCreatedSec} <= último=${lastCreatedSec}).`,
        };
      }
    }

    // 3. Semantic duplicate check for invoice.paid + invoice.payment_succeeded on the same invoice ID
    const invoiceObjectId = asString(obj.id);
    if (
      (eventType === 'invoice.paid' || eventType === 'invoice.payment_succeeded') &&
      invoiceObjectId &&
      asString(existingSubData.lastPaidInvoiceId) === invoiceObjectId
    ) {
      tx.set('stripeWebhookEvents', eventId, {
        eventId,
        eventType,
        eventCreatedSec,
        userId,
        subscriptionId,
        invoiceObjectId,
        status: 'deduplicated_invoice',
        processedAt: nowTs,
      });
      return {
        ok: true,
        eventId,
        eventType,
        action: 'deduplicated',
        deduplicated: true,
        userId,
        subscriptionId,
        reason: `Factura ${invoiceObjectId} ya fue procesada previamente.`,
      };
    }

    const { amountUsd, hasExplicitAmount } = extractAmountUsd(obj);
    const preservedStartedAtMs =
      typeof existingSubData.startedAtMs === 'number' && existingSubData.startedAtMs > 0
        ? existingSubData.startedAtMs
        : nowMs;
    const nextWatermarkSec = eventCreatedSec ?? lastCreatedSec;

    // Keep Stripe customer mapping synced for future renewals/refunds
    if (customerId) {
      tx.set(
        'stripeCustomers',
        safeDocId(customerId, 'unknown_cust'),
        {
          customerId,
          userId,
          updatedAt: nowTs,
        },
        { merge: true }
      );
    }

    let action: StripeWebhookProcessResult['action'] = 'updated_subscription';

    if (eventType === 'checkout.session.completed') {
      const paymentStatus = asString(obj.payment_status);
      if (paymentStatus && paymentStatus !== 'paid' && paymentStatus !== 'no_payment_required') {
        tx.set('stripeWebhookEvents', eventId, {
          eventId,
          eventType,
          eventCreatedSec,
          userId,
          status: 'skipped_unpaid_checkout',
          processedAt: nowTs,
        });
        return {
          ok: true,
          eventId,
          eventType,
          action: 'ignored_unhandled_event',
          userId,
          reason: `Checkout con payment_status=${paymentStatus} no pagado aún.`,
        };
      }
      if (
        (paymentStatus === 'paid' || paymentStatus === 'no_payment_required') &&
        (hasExplicitAmount || paymentStatus === 'no_payment_required') &&
        amountUsd + 0.01 < expectedProPriceUsd
      ) {
        tx.set('stripeWebhookEvents', eventId, {
          eventId,
          eventType,
          eventCreatedSec,
          userId,
          amountUsd,
          expectedProPriceUsd,
          status: 'rejected_underpaid_checkout',
          processedAt: nowTs,
        });
        return {
          ok: true,
          eventId,
          eventType,
          action: 'ignored_unhandled_event',
          userId,
          reason: `Monto recibido ($${amountUsd}) menor al precio oficial ($${expectedProPriceUsd} USD).`,
        };
      }

      const expiresAtMs = extractPeriodEndMs(obj);
      const expiresAtTs = Timestamp.fromMillis(expiresAtMs);

      tx.update('users', userId, {
        membershipTier: 'pro',
        proStatus: 'active',
        subscriptionStatus: 'active',
        proReference: subscriptionId,
        proExpiresAt: expiresAtTs,
        canceledAt: null,
        updatedAt: nowTs,
      });
      if (publicSnap.exists) {
        tx.update('publicProfiles', userId, {
          membershipTier: 'pro',
          isVerifiedPro: true,
          updatedAt: nowTs,
        });
      }
      tx.set(
        'subscriptions',
        subscriptionId,
        {
          id: subscriptionId,
          userId,
          tier: 'pro',
          status: 'active',
          provider: 'stripe_webhook',
          priceUsd: amountUsd,
          externalRef: asString(obj.id) || eventId,
          startedAtMs: preservedStartedAtMs,
          expiresAtMs,
          lastStripeEventId: eventId,
          lastStripeEventType: eventType,
          lastAction: 'activated_pro',
          ...(nextWatermarkSec !== null ? { lastStripeEventCreatedSec: nextWatermarkSec } : {}),
          updatedAt: nowTs,
        },
        { merge: true }
      );
      tx.set(`users/${userId}/notifications`, safeDocId(`notif_${eventId}`, `notif_${nowMs}`), {
        userId,
        title: 'Membresía Alba Pro activada',
        message: 'Tu pago ha sido verificado por Stripe. Disfruta Alba Fitness sin anuncios y con todas las funciones Pro.',
        daysInactive: 0,
        type: 'membership_alert',
        read: false,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      action = 'activated_pro';
    } else if (eventType === 'invoice.paid' || eventType === 'invoice.payment_succeeded') {
      if (hasExplicitAmount && amountUsd + 0.01 < expectedProPriceUsd) {
        tx.set('stripeWebhookEvents', eventId, {
          eventId,
          eventType,
          eventCreatedSec,
          userId,
          amountUsd,
          expectedProPriceUsd,
          status: 'rejected_underpaid_invoice',
          processedAt: nowTs,
        });
        return {
          ok: true,
          eventId,
          eventType,
          action: 'ignored_unhandled_event',
          userId,
          reason: `Factura recibida por $${amountUsd} menor al precio oficial ($${expectedProPriceUsd} USD).`,
        };
      }
      const expiresAtMs = extractPeriodEndMs(obj);
      const expiresAtTs = Timestamp.fromMillis(expiresAtMs);

      tx.update('users', userId, {
        membershipTier: 'pro',
        proStatus: 'active',
        subscriptionStatus: 'active',
        proReference: subscriptionId,
        proExpiresAt: expiresAtTs,
        canceledAt: null,
        updatedAt: nowTs,
      });
      if (publicSnap.exists) {
        tx.update('publicProfiles', userId, {
          membershipTier: 'pro',
          isVerifiedPro: true,
          updatedAt: nowTs,
        });
      }
      tx.set(
        'subscriptions',
        subscriptionId,
        {
          id: subscriptionId,
          userId,
          tier: 'pro',
          status: 'active',
          provider: 'stripe_webhook',
          priceUsd: amountUsd,
          externalRef: invoiceObjectId || eventId,
          lastPaidInvoiceId: invoiceObjectId || eventId,
          startedAtMs: preservedStartedAtMs,
          expiresAtMs,
          lastStripeEventId: eventId,
          lastStripeEventType: eventType,
          lastAction: 'renewed_pro',
          ...(nextWatermarkSec !== null ? { lastStripeEventCreatedSec: nextWatermarkSec } : {}),
          updatedAt: nowTs,
        },
        { merge: true }
      );
      tx.set(`users/${userId}/notifications`, safeDocId(`notif_${eventId}`, `notif_${nowMs}`), {
        userId,
        title: 'Renovación Pro confirmada',
        message: 'Tu mensualidad Alba Pro se renovó correctamente.',
        daysInactive: 0,
        type: 'membership_alert',
        read: false,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      action = 'renewed_pro';
    } else if (eventType === 'customer.subscription.updated') {
      const subStatus = incomingSubStatus;
      const isProActive = subStatus === 'active' || subStatus === 'trialing';
      const expiresAtMs = extractPeriodEndMs(obj);
      const expiresAtTs = Timestamp.fromMillis(expiresAtMs);
      const mappedSubStatus =
        subStatus === 'canceled' || subStatus === 'unpaid'
          ? 'canceled'
          : subStatus === 'past_due'
          ? 'past_due'
          : isProActive
          ? 'active'
          : 'expired';

      if (isProActive) {
        tx.update('users', userId, {
          membershipTier: 'pro',
          proStatus: 'active',
          subscriptionStatus: 'active',
          proReference: subscriptionId,
          proExpiresAt: expiresAtTs,
          updatedAt: nowTs,
        });
        if (publicSnap.exists) {
          tx.update('publicProfiles', userId, {
            membershipTier: 'pro',
            isVerifiedPro: true,
            updatedAt: nowTs,
          });
        }
      } else if (mappedSubStatus === 'canceled' || mappedSubStatus === 'expired') {
        const keepElite = userData.membershipTier === 'elite';
        if (!keepElite) {
          tx.update('users', userId, {
            membershipTier: 'promedio',
            proStatus: 'expired',
            subscriptionStatus: mappedSubStatus,
            updatedAt: nowTs,
          });
          if (publicSnap.exists) {
            tx.update('publicProfiles', userId, {
              membershipTier: 'promedio',
              isVerifiedPro: false,
              updatedAt: nowTs,
            });
          }
        }
      }

      tx.set(
        'subscriptions',
        subscriptionId,
        {
          id: subscriptionId,
          userId,
          tier: isProActive ? 'pro' : (userData.membershipTier as string) || 'promedio',
          status: mappedSubStatus,
          provider: 'stripe_webhook',
          priceUsd: amountUsd,
          externalRef: asString(obj.id) || eventId,
          startedAtMs: preservedStartedAtMs,
          expiresAtMs,
          lastStripeEventId: eventId,
          lastStripeEventType: eventType,
          lastAction: 'updated_subscription',
          ...(nextWatermarkSec !== null ? { lastStripeEventCreatedSec: nextWatermarkSec } : {}),
          updatedAt: nowTs,
        },
        { merge: true }
      );
      action = 'updated_subscription';
    } else if (eventType === 'customer.subscription.deleted') {
      const keepElite = userData.membershipTier === 'elite';
      if (!keepElite) {
        tx.update('users', userId, {
          membershipTier: 'promedio',
          proStatus: 'expired',
          subscriptionStatus: 'canceled',
          canceledAt: nowTs,
          proExpiresAt: null,
          updatedAt: nowTs,
        });
        if (publicSnap.exists) {
          tx.update('publicProfiles', userId, {
            membershipTier: 'promedio',
            isVerifiedPro: false,
            updatedAt: nowTs,
          });
        }
      }
      tx.set(
        'subscriptions',
        subscriptionId,
        {
          id: subscriptionId,
          userId,
          tier: keepElite ? 'elite' : 'promedio',
          status: 'canceled',
          provider: 'stripe_webhook',
          priceUsd: amountUsd,
          externalRef: asString(obj.id) || eventId,
          startedAtMs: preservedStartedAtMs,
          canceledAtMs: nowMs,
          lastStripeEventId: eventId,
          lastStripeEventType: eventType,
          lastAction: 'canceled_pro',
          ...(nextWatermarkSec !== null ? { lastStripeEventCreatedSec: nextWatermarkSec } : {}),
          updatedAt: nowTs,
        },
        { merge: true }
      );
      tx.set(`users/${userId}/notifications`, safeDocId(`notif_${eventId}`, `notif_${nowMs}`), {
        userId,
        title: 'Suscripción Pro cancelada',
        message: 'Tu suscripción Pro finalizó en Stripe. Tu cuenta volvió al plan Promedio con anuncios.',
        daysInactive: 0,
        type: 'membership_alert',
        read: false,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      action = 'canceled_pro';
    } else if (eventType === 'invoice.payment_failed') {
      tx.set(
        'subscriptions',
        subscriptionId,
        {
          id: subscriptionId,
          userId,
          tier: (userData.membershipTier as string) || 'promedio',
          status: 'past_due',
          provider: 'stripe_webhook',
          priceUsd: amountUsd,
          externalRef: asString(obj.id) || eventId,
          startedAtMs: preservedStartedAtMs,
          lastStripeEventId: eventId,
          lastStripeEventType: eventType,
          lastAction: 'payment_failed',
          ...(nextWatermarkSec !== null ? { lastStripeEventCreatedSec: nextWatermarkSec } : {}),
          updatedAt: nowTs,
        },
        { merge: true }
      );
      tx.set(`users/${userId}/notifications`, safeDocId(`notif_${eventId}`, `notif_${nowMs}`), {
        userId,
        title: 'Problema con el cobro de tu membresía',
        message: 'Stripe reportó un fallo al cobrar tu renovación Pro. Actualiza tu método de pago para no perder tus beneficios.',
        daysInactive: 0,
        type: 'membership_alert',
        read: false,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      action = 'payment_failed';
    } else if (eventType === 'charge.refunded' || eventType === 'charge.dispute.created') {
      const amountCents = typeof obj.amount === 'number' ? obj.amount : 0;
      const refundedCents = typeof obj.amount_refunded === 'number' ? obj.amount_refunded : 0;
      const isFullRefund =
        eventType === 'charge.dispute.created' ||
        obj.refunded === true ||
        (amountCents > 0 && refundedCents >= amountCents) ||
        (refundedCents === 0 && obj.refunded === undefined);

      if (!isFullRefund) {
        tx.set(`users/${userId}/notifications`, safeDocId(`notif_${eventId}`, `notif_${nowMs}`), {
          userId,
          title: 'Reembolso parcial aplicado',
          message: `Se registró un reembolso parcial ($${(refundedCents / 100).toFixed(2)} USD) sin revocar tu suscripción Pro.`,
          daysInactive: 0,
          type: 'membership_alert',
          read: false,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
        tx.set(
          'subscriptions',
          subscriptionId,
          {
            lastStripeEventId: eventId,
            lastStripeEventType: eventType,
            lastAction: 'partial_refund',
            ...(nextWatermarkSec !== null ? { lastStripeEventCreatedSec: nextWatermarkSec } : {}),
            updatedAt: nowTs,
          },
          { merge: true }
        );
        action = 'refunded_or_disputed';
      } else {
        const keepElite = userData.membershipTier === 'elite';
        if (!keepElite) {
          tx.update('users', userId, {
            membershipTier: 'promedio',
            proStatus: 'expired',
            subscriptionStatus: 'canceled',
            canceledAt: nowTs,
            proExpiresAt: null,
            updatedAt: nowTs,
          });
          if (publicSnap.exists) {
            tx.update('publicProfiles', userId, {
              membershipTier: 'promedio',
              isVerifiedPro: false,
              updatedAt: nowTs,
            });
          }
        }
        tx.set(
          'subscriptions',
          subscriptionId,
          {
            id: subscriptionId,
            userId,
            tier: keepElite ? 'elite' : 'promedio',
            status: 'canceled',
            provider: 'stripe_webhook',
            priceUsd: amountUsd,
            externalRef: asString(obj.id) || eventId,
            startedAtMs: preservedStartedAtMs,
            canceledAtMs: nowMs,
            lastStripeEventId: eventId,
            lastStripeEventType: eventType,
            lastAction: 'refunded_or_disputed',
            ...(nextWatermarkSec !== null ? { lastStripeEventCreatedSec: nextWatermarkSec } : {}),
            updatedAt: nowTs,
          },
          { merge: true }
        );
        tx.set(`users/${userId}/notifications`, safeDocId(`notif_${eventId}`, `notif_${nowMs}`), {
          userId,
          title: 'Reembolso total o disputa procesada',
          message:
            eventType === 'charge.refunded'
              ? 'Se procesó un reembolso total sobre tu suscripción Pro y tu cuenta volvió al plan Promedio.'
              : 'Se abrió una disputa sobre el cargo Pro; la membresía Pro quedó suspendida hasta resolución.',
          daysInactive: 0,
          type: 'membership_alert',
          read: false,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
        action = 'refunded_or_disputed';
      }
    }

    tx.set('auditLogs', safeDocId(`stripe_${eventId}`, `stripe_${nowMs}`), {
      actorUid: 'stripe_webhook_server',
      actorEmail: ADMIN_EMAIL,
      actorRole: 'admin',
      action: `stripe_${action}`,
      targetCollection: 'subscriptions',
      targetId: subscriptionId,
      summary: `Webhook Stripe ${eventType} (${action}) para usuario ${userId}`,
      metadata: {
        eventId,
        eventType,
        eventCreatedSec,
        userId,
        subscriptionId,
      },
      createdAt: nowTs,
    });

    tx.set('stripeWebhookEvents', eventId, {
      eventId,
      eventType,
      eventCreatedSec,
      action,
      userId,
      subscriptionId,
      status: 'processed',
      processedAt: nowTs,
    });

    return {
      ok: true,
      eventId,
      eventType,
      action,
      userId,
      subscriptionId,
    };
  });
}
