import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createFirestoreWebhookAdapter,
  processStripeWebhookEvent,
  verifyAndParseStripeEvent,
  verifyStripeSignatureHmac,
  type StripeEventLike,
  type WebhookStoreAdapter,
} from '../../server/stripeWebhook';

const { mockConstructEvent, mockStripeCtor } = vi.hoisted(() => {
  const constructEvent = vi.fn();
  const StripeMock = vi.fn(function StripeMockImpl() {
    return {
      webhooks: {
        constructEvent,
      },
    };
  });
  return { mockConstructEvent: constructEvent, mockStripeCtor: StripeMock };
});

vi.mock('stripe', () => ({
  default: mockStripeCtor,
}));

function makeSignedStripeHeader(rawBody: Buffer, secret: string, tsSec?: number): string {
  const t = tsSec ?? Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${t}.${rawBody.toString('utf8')}`)
    .digest('hex');
  return `t=${t},v1=${sig}`;
}

function createMockFirebaseAdminFirestore(initial: Record<string, Record<string, Record<string, unknown>>> = {}) {
  const db = new Map<string, Map<string, Record<string, unknown>>>();
  for (const [col, docs] of Object.entries(initial)) {
    const map = new Map<string, Record<string, unknown>>();
    for (const [id, data] of Object.entries(docs)) {
      map.set(id, structuredClone(data));
    }
    db.set(col, map);
  }

  const getOrCreateCol = (colPath: string) => {
    let map = db.get(colPath);
    if (!map) {
      map = new Map();
      db.set(colPath, map);
    }
    return map;
  };

  const makeDocRef = (colPath: string, docId: string) => ({
    __colPath: colPath,
    __docId: docId,
  });

  const firestoreMock = {
    collection: vi.fn((colPath: string) => ({
      doc: vi.fn((docId: string) => makeDocRef(colPath, docId)),
    })),
    runTransaction: vi.fn(async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const stagedWrites: Array<() => void> = [];
      const adminTx = {
        get: vi.fn(async (ref: { __colPath: string; __docId: string }) => {
          const data = getOrCreateCol(ref.__colPath).get(ref.__docId);
          return {
            exists: Boolean(data),
            data: () => (data ? structuredClone(data) : undefined),
          };
        }),
        set: vi.fn(
          (
            ref: { __colPath: string; __docId: string },
            data: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => {
            stagedWrites.push(() => {
              const col = getOrCreateCol(ref.__colPath);
              if (opts?.merge && col.has(ref.__docId)) {
                col.set(ref.__docId, {
                  ...col.get(ref.__docId)!,
                  ...structuredClone(data),
                });
              } else {
                col.set(ref.__docId, structuredClone(data));
              }
            });
          }
        ),
        update: vi.fn((ref: { __colPath: string; __docId: string }, data: Record<string, unknown>) => {
          stagedWrites.push(() => {
            const col = getOrCreateCol(ref.__colPath);
            const cur = col.get(ref.__docId);
            if (!cur) {
              throw new Error(`Document ${ref.__colPath}/${ref.__docId} missing during tx.update`);
            }
            col.set(ref.__docId, { ...cur, ...structuredClone(data) });
          });
        }),
      };

      const result = await fn(adminTx);
      for (const apply of stagedWrites) apply();
      return result;
    }),
  };

  return { db, firestoreMock };
}

describe('server/stripeWebhook.ts (Mocks de Stripe y Firebase Admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Verificación de firma (Stripe SDK mock y HMAC fallback)', () => {
    const secret = 'whsec_test_alba_fitness_1234567890';
    const validEvent: StripeEventLike = {
      id: 'evt_sig_1',
      type: 'checkout.session.completed',
      created: 1760000000,
      data: { object: { id: 'cs_1', payment_status: 'paid', metadata: { userId: 'u_1' } } },
    };
    const rawBody = Buffer.from(JSON.stringify(validEvent), 'utf8');

    it('verifica evento usando mock oficial de Stripe SDK cuando stripeSecretKey es válida', () => {
      mockConstructEvent.mockReturnValueOnce(validEvent);
      const sigHeader = makeSignedStripeHeader(rawBody, secret);

      const parsed = verifyAndParseStripeEvent(rawBody, sigHeader, secret, 'sk_test_mock_real_key');

      expect(mockStripeCtor).toHaveBeenCalledWith('sk_test_mock_real_key');
      expect(mockConstructEvent).toHaveBeenCalledWith(rawBody, sigHeader, secret);
      expect(parsed.id).toBe('evt_sig_1');
    });

    it('propaga error del SDK de Stripe cuando la firma o red falla en constructEvent', () => {
      mockConstructEvent.mockImplementationOnce(() => {
        throw new Error('No signatures found matching the expected signature for payload');
      });

      expect(() =>
        verifyAndParseStripeEvent(rawBody, 't=1,v1=deadbeef', secret, 'sk_test_mock_real_key')
      ).toThrow(/No signatures found/);
    });

    it('valida firma HMAC fallback y rechaza secretos inválidos, headers corruptos, timestamps caducados o JSON malformado', () => {
      const sigHeader = makeSignedStripeHeader(rawBody, secret);
      const parsed = verifyAndParseStripeEvent(rawBody, sigHeader, secret);
      expect(parsed.id).toBe('evt_sig_1');

      expect(() => verifyAndParseStripeEvent(rawBody, sigHeader, 'MY_WEBHOOK_SECRET')).toThrow(
        /no configurado/
      );
      expect(() => verifyAndParseStripeEvent(Buffer.alloc(0), sigHeader, secret)).toThrow(
        /payload vacío/
      );
      expect(() => verifyAndParseStripeEvent(rawBody, 't=123,v1=invalidhex', secret)).toThrow(
        /inválida o expirada/
      );

      // Expired timestamp outside tolerance window
      const staleHeader = makeSignedStripeHeader(
        rawBody,
        secret,
        Math.floor(Date.now() / 1000) - 600
      );
      expect(verifyStripeSignatureHmac(rawBody, staleHeader, secret, 300)).toBe(false);

      // Duplicate t= tags or non-hex v1
      const dupT = `t=100,t=200,v1=${'a'.repeat(64)}`;
      expect(verifyStripeSignatureHmac(rawBody, dupT, secret)).toBe(false);
      expect(verifyStripeSignatureHmac(rawBody, 't=100,v1=not_hex', secret)).toBe(false);
      expect(verifyStripeSignatureHmac(rawBody, 't=abc,v1=abcd', secret)).toBe(false);

      // Malformed Stripe object structure even with valid HMAC
      const malformedBuf = Buffer.from(JSON.stringify({ id: '', type: 'x', data: {} }), 'utf8');
      const malformedSig = makeSignedStripeHeader(malformedBuf, secret);
      expect(() => verifyAndParseStripeEvent(malformedBuf, malformedSig, secret)).toThrow(
        /malformado/
      );
    });
  });

  describe('Procesamiento con adaptador mock de Firebase Admin', () => {
    it('activa Alba Pro en checkout.session.completed, actualiza publicProfiles, stripeCustomers y auditLogs', async () => {
      const { db, firestoreMock } = createMockFirebaseAdminFirestore({
        users: { u1: { uid: 'u1', membershipTier: 'promedio', proStatus: 'none' } },
        publicProfiles: { u1: { uid: 'u1', membershipTier: 'promedio', isVerifiedPro: false } },
        gymSettings: { monetization: { proPriceUsd: 4.99 } },
      });

      const store = createFirestoreWebhookAdapter(
        firestoreMock as unknown as import('firebase-admin/firestore').Firestore
      );

      const res = await processStripeWebhookEvent(
        {
          id: 'evt_checkout_ok',
          type: 'checkout.session.completed',
          created: 1760000100,
          data: {
            object: {
              id: 'cs_ok_1',
              payment_status: 'paid',
              currency: 'usd',
              amount_total: 499,
              customer: { id: 'cus_alba_1' },
              subscription: { id: 'sub_alba_1' },
              client_reference_id: 'u1',
              current_period_end: 1762592100,
            },
          },
        },
        store,
        { nowMs: 1760000100_000 }
      );

      expect(res).toMatchObject({
        ok: true,
        action: 'activated_pro',
        userId: 'u1',
        subscriptionId: 'sub_alba_1',
      });
      expect(db.get('users')?.get('u1')?.membershipTier).toBe('pro');
      expect(db.get('publicProfiles')?.get('u1')?.isVerifiedPro).toBe(true);
      expect(db.get('stripeCustomers')?.get('cus_alba_1')?.userId).toBe('u1');
      expect(db.get('subscriptions')?.get('sub_alba_1')?.priceUsd).toBe(4.99);
      expect(db.get('auditLogs')?.size).toBe(1);
      expect(db.get('users/u1/notifications')?.size).toBe(1);
      expect(db.get('creatorAdImpressions')?.size ?? 0).toBe(0);
      expect(db.get('platformAdEvents')?.size ?? 0).toBe(0);
      expect(db.get('users/u1/creatorStats')).toBeUndefined();
    });

    it('rechaza checkout sub-pagado, moneda distinta de USD y checkout impago sin activar Pro', async () => {
      const { db, firestoreMock } = createMockFirebaseAdminFirestore({
        users: { u1: { uid: 'u1', membershipTier: 'promedio' } },
        gymSettings: { monetization: { proPriceUsd: 5.0 } },
      });
      const store = createFirestoreWebhookAdapter(
        firestoreMock as unknown as import('firebase-admin/firestore').Firestore
      );

      const nonUsd = await processStripeWebhookEvent(
        {
          id: 'evt_eur',
          type: 'checkout.session.completed',
          created: 1760000010,
          data: { object: { metadata: { uid: 'u1' }, currency: 'eur', payment_status: 'paid', amount_total: 500 } },
        },
        store
      );
      expect(nonUsd.action).toBe('ignored_unhandled_event');
      expect(nonUsd.reason).toContain('EUR');

      const unpaid = await processStripeWebhookEvent(
        {
          id: 'evt_unpaid',
          type: 'checkout.session.completed',
          created: 1760000020,
          data: { object: { metadata: { uid: 'u1' }, currency: 'usd', payment_status: 'unpaid', amount_total: 500 } },
        },
        store
      );
      expect(unpaid.action).toBe('ignored_unhandled_event');
      expect(unpaid.reason).toContain('unpaid');

      const underpaid = await processStripeWebhookEvent(
        {
          id: 'evt_underpaid',
          type: 'checkout.session.completed',
          created: 1760000030,
          data: { object: { metadata: { uid: 'u1' }, currency: 'usd', payment_status: 'paid', amount_total: 200 } },
        },
        store
      );
      expect(underpaid.action).toBe('ignored_unhandled_event');
      expect(underpaid.reason).toContain('$2');
      expect(db.get('users')?.get('u1')?.membershipTier).toBe('promedio');
    });

    it('maneja customer.subscription.updated (active, past_due, canceled) y preserva Elite en cancelación o disputa', async () => {
      const { db, firestoreMock } = createMockFirebaseAdminFirestore({
        users: {
          u_pro: { uid: 'u_pro', membershipTier: 'pro', proReference: 'sub_pro' },
          u_elite: { uid: 'u_elite', membershipTier: 'elite', proReference: 'sub_elite' },
        },
        publicProfiles: {
          u_pro: { uid: 'u_pro', membershipTier: 'pro', isVerifiedPro: true },
          u_elite: { uid: 'u_elite', membershipTier: 'elite', isVerifiedPro: true },
        },
      });
      const store = createFirestoreWebhookAdapter(
        firestoreMock as unknown as import('firebase-admin/firestore').Firestore
      );

      // past_due keeps tier as updated_subscription
      const pastDue = await processStripeWebhookEvent(
        {
          id: 'evt_past_due',
          type: 'customer.subscription.updated',
          created: 1760000100,
          data: {
            object: {
              object: 'subscription',
              id: 'sub_pro',
              status: 'past_due',
              metadata: { userId: 'u_pro' },
            },
          },
        },
        store
      );
      expect(pastDue.action).toBe('updated_subscription');
      expect(db.get('subscriptions')?.get('sub_pro')?.status).toBe('past_due');

      // canceled downgrades normal user
      await processStripeWebhookEvent(
        {
          id: 'evt_sub_canceled',
          type: 'customer.subscription.updated',
          created: 1760000200,
          data: {
            object: {
              object: 'subscription',
              id: 'sub_pro',
              status: 'canceled',
              metadata: { userId: 'u_pro' },
            },
          },
        },
        store
      );
      expect(db.get('users')?.get('u_pro')?.membershipTier).toBe('promedio');
      expect(db.get('publicProfiles')?.get('u_pro')?.isVerifiedPro).toBe(false);

      // Re-activate via trialing
      await processStripeWebhookEvent(
        {
          id: 'evt_sub_trial',
          type: 'customer.subscription.updated',
          created: 1760000300,
          data: {
            object: {
              object: 'subscription',
              id: 'sub_pro',
              status: 'trialing',
              metadata: { userId: 'u_pro' },
            },
          },
        },
        store
      );
      expect(db.get('users')?.get('u_pro')?.membershipTier).toBe('pro');

      // Dispute on Elite user keeps membershipTier='elite' while marking subscription canceled
      const disputeElite = await processStripeWebhookEvent(
        {
          id: 'evt_dispute_elite',
          type: 'charge.dispute.created',
          created: 1760000400,
          data: {
            object: {
              id: 'dp_1',
              metadata: { userId: 'u_elite' },
              amount: 299,
            },
          },
        },
        store
      );
      expect(disputeElite.action).toBe('refunded_or_disputed');
      expect(db.get('users')?.get('u_elite')?.membershipTier).toBe('elite');
      expect(db.get('subscriptions')?.get('sub_elite')?.status).toBe('canceled');
    });

    it('distingue reembolso parcial (mantiene Pro) vs reembolso total y resuelve usuario vía stripeCustomers', async () => {
      const { db, firestoreMock } = createMockFirebaseAdminFirestore({
        users: { u_ref: { uid: 'u_ref', membershipTier: 'pro', proReference: 'sub_ref' } },
        stripeCustomers: { cus_ref_1: { customerId: 'cus_ref_1', userId: 'u_ref' } },
      });
      const store = createFirestoreWebhookAdapter(
        firestoreMock as unknown as import('firebase-admin/firestore').Firestore
      );

      // Partial refund -> keeps pro
      const partialRes = await processStripeWebhookEvent(
        {
          id: 'evt_partial_ref',
          type: 'charge.refunded',
          created: 1760000100,
          data: {
            object: {
              id: 'ch_1',
              customer: 'cus_ref_1',
              amount: 299,
              amount_refunded: 100,
              refunded: false,
            },
          },
        },
        store
      );
      expect(partialRes.action).toBe('refunded_or_disputed');
      expect(partialRes.userId).toBe('u_ref');
      expect(db.get('users')?.get('u_ref')?.membershipTier).toBe('pro');

      // Full refund -> revokes pro
      const fullRes = await processStripeWebhookEvent(
        {
          id: 'evt_full_ref',
          type: 'charge.refunded',
          created: 1760000200,
          data: {
            object: {
              id: 'ch_1',
              customer: 'cus_ref_1',
              amount: 299,
              amount_refunded: 299,
              refunded: true,
            },
          },
        },
        store
      );
      expect(fullRes.action).toBe('refunded_or_disputed');
      expect(db.get('users')?.get('u_ref')?.membershipTier).toBe('promedio');
    });

    it('ignora eventos sin usuario, usuario inexistente y eventos no manejados; propaga errores de Firebase Admin', async () => {
      const { firestoreMock } = createMockFirebaseAdminFirestore({});
      const store = createFirestoreWebhookAdapter(
        firestoreMock as unknown as import('firebase-admin/firestore').Firestore
      );

      const unhandled = await processStripeWebhookEvent(
        { id: 'evt_other', type: 'payment_intent.created', data: { object: {} } },
        store
      );
      expect(unhandled.action).toBe('ignored_unhandled_event');

      const unmapped = await processStripeWebhookEvent(
        { id: 'evt_nomap', type: 'invoice.paid', data: { object: { customer: 'cus_missing' } } },
        store
      );
      expect(unmapped.action).toBe('ignored_unmapped_user');

      const missingUser = await processStripeWebhookEvent(
        {
          id: 'evt_nouser',
          type: 'invoice.paid',
          data: { object: { metadata: { userId: 'ghost_user' } } },
        },
        store
      );
      expect(missingUser.action).toBe('ignored_unmapped_user');
      expect(missingUser.reason).toContain('no existe');

      // Dependency / Firestore error propagation
      const failingStore: WebhookStoreAdapter = {
        runTransaction: async () => {
          throw new Error('FIRESTORE_DEADLINE_EXCEEDED');
        },
      };
      await expect(
        processStripeWebhookEvent(
          { id: 'evt_err', type: 'invoice.paid', data: { object: { metadata: { userId: 'u1' } } } },
          failingStore
        )
      ).rejects.toThrow(/FIRESTORE_DEADLINE_EXCEEDED/);
    });

    it('rechaza explícitamente amount_total: 0, no_payment_required y facturas sub-pagadas; permite renovación en el mismo segundo tras reembolso parcial', async () => {
      const { db, firestoreMock } = createMockFirebaseAdminFirestore({
        users: {
          u_zero: { uid: 'u_zero', membershipTier: 'promedio', proStatus: 'none' },
          u_partial: { uid: 'u_partial', membershipTier: 'pro', proStatus: 'active' },
        },
        publicProfiles: {
          u_zero: { uid: 'u_zero', membershipTier: 'promedio', isVerifiedPro: false },
          u_partial: { uid: 'u_partial', membershipTier: 'pro', isVerifiedPro: true },
        },
        gymSettings: { monetization: { proPriceUsd: 4.99 } },
      });
      const store = createFirestoreWebhookAdapter(
        firestoreMock as unknown as import('firebase-admin/firestore').Firestore
      );

      const zeroPaid = await processStripeWebhookEvent(
        {
          id: 'evt_zero_paid',
          type: 'checkout.session.completed',
          created: 1760000100,
          data: {
            object: {
              id: 'cs_zero_1',
              payment_status: 'paid',
              currency: 'usd',
              amount_total: 0,
              client_reference_id: 'u_zero',
            },
          },
        },
        store
      );
      expect(zeroPaid.action).toBe('ignored_unhandled_event');
      expect(zeroPaid.reason).toContain('menor');

      const noPayment = await processStripeWebhookEvent(
        {
          id: 'evt_no_payment',
          type: 'checkout.session.completed',
          created: 1760000101,
          data: {
            object: {
              id: 'cs_nopay_1',
              payment_status: 'no_payment_required',
              currency: 'usd',
              amount_total: 0,
              client_reference_id: 'u_zero',
            },
          },
        },
        store
      );
      expect(noPayment.action).toBe('ignored_unhandled_event');
      expect(db.get('users')?.get('u_zero')?.membershipTier).toBe('promedio');

      const underpaidInvoice = await processStripeWebhookEvent(
        {
          id: 'evt_under_inv',
          type: 'invoice.paid',
          created: 1760000102,
          data: {
            object: {
              id: 'in_under_1',
              currency: 'usd',
              amount_paid: 100,
              metadata: { userId: 'u_zero' },
            },
          },
        },
        store
      );
      expect(underpaidInvoice.action).toBe('ignored_unhandled_event');
      expect(underpaidInvoice.reason).toContain('Factura recibida por $1 menor');
      expect(db.get('users')?.get('u_zero')?.membershipTier).toBe('promedio');

      // Partial refund at t=1760000500 followed by invoice.paid at same second t=1760000500
      const partial = await processStripeWebhookEvent(
        {
          id: 'evt_p_same_sec',
          type: 'charge.refunded',
          created: 1760000500,
          data: {
            object: {
              id: 'ch_same_1',
              metadata: { userId: 'u_partial' },
              amount: 499,
              amount_refunded: 100,
              refunded: false,
            },
          },
        },
        store
      );
      expect(partial.action).toBe('refunded_or_disputed');

      const renewSameSec = await processStripeWebhookEvent(
        {
          id: 'evt_inv_same_sec',
          type: 'invoice.paid',
          created: 1760000500,
          data: {
            object: {
              id: 'in_same_1',
              currency: 'usd',
              amount_paid: 499,
              metadata: { userId: 'u_partial' },
            },
          },
        },
        store
      );
      expect(renewSameSec.action).toBe('renewed_pro');
      expect(db.get('users')?.get('u_partial')?.membershipTier).toBe('pro');
    });
  });
});
