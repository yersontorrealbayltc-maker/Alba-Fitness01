import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Request } from 'express';
import {
  createAlbaApp,
  isLocalDevEvalEnabled,
  isStrictLoopbackLocalRequest,
  PERMISSIONS_POLICY_HEADER,
  PRODUCTION_CSP_HEADER,
  resolveCheckoutAppOrigin,
  resolveWebAuthnRpAndOrigin,
} from './server.js';
import type { AccountExportData, AccountServiceAdapter } from './server/accountService.js';
import type {
  AdminAuditWriteInput,
  AdminOperationsAdapter,
  AdminStaffRecord,
  AdminTargetUserSnapshot,
} from './server/adminOperationsService.js';
import {
  DEFAULT_GYM_ID,
  type CoachAthleteLink,
  type CoachInvite,
  type CreatorLedgerEntry,
  type CreatorPayoutRequest,
  type GymEntity,
  type GymPass,
  type MonetizationSettings,
} from './src/types.js';
import {
  getAdminMonetizationOverview,
  getCreatorDashboardStats,
  reconcileCreatorImpressions,
  recordMonetizationAdEvent,
  requestCreatorPayout,
  reviewCreatorPayout,
  reviewFraudAlert,
  type MonetizationStoreAdapter,
  type StoreDocSnapshot,
  type StoreQueryOptions,
} from './server/creatorMonetizationService.js';
import {
  getAdminFirestore,
  isAdminSdkConfigured,
  setFirebaseAppletConfigOverrideForTests,
} from './server/firebaseAdmin.js';
import {
  askAlbaIntelligenceCoach,
  chatWithAlbaIntelligence,
  classifyGeminiError,
  consumeUserAiQuota,
  diagnoseGeminiModelSetup,
  GEMINI_AUTO_FALLBACK_ENABLED,
  GEMINI_MODELS,
  getActiveUserLockCount,
  getUserAiQuotaStatus,
  isGeminiConfigured,
  parseGeminiJsonPayload,
  planTrainingProgramWithGemini,
  sanitizeSecretFreeError,
  validateAndNormalizeGeminiFoodPayload,
  verifyGeminiConnection,
} from './server/geminiService.js';
import {
  buildSafePubMedQuery,
  extractEnglishScientificKeywords,
  extractVerifiedGeminiGroundingSources,
  parsePubMedSummaryResponse,
  sanitizeExternalHttpUrl,
  searchPubMedSafely,
} from './server/scientificSourcesService.js';
import {
  scalePer100gMacros,
  scoreNutritionCandidate,
  type VerifiedFoodCandidate,
} from './server/nutritionService.js';
import {
  ADMIN_EMAIL,
  processStripeWebhookEvent,
  verifyAndParseStripeEvent,
  verifyStripeSignatureHmac,
  type WebhookStoreAdapter,
} from './server/stripeWebhook.js';
import {
  buildTotpOtpAuthUriServer,
  computeTotpCodeServer,
  confirmTotpEnrollmentForUser,
  createDefaultMfaStoreAdapter,
  decryptTotpSecretOnServer,
  deleteMfaRecordForUser,
  disableBiometricMfaForUser,
  disableTotpForUser,
  encryptTotpSecretForServer,
  estimateRecoveryCodeEntropyBits,
  finishBiometricAuthenticationForUser,
  finishBiometricRegistrationForUser,
  getActiveMfaUserLockCount,
  getMfaStatusForUser,
  hashRecoveryCodeScrypt,
  isMfaEncryptionConfigured,
  RECENT_MFA_WINDOW_MS,
  regenerateRecoveryCodesForUser,
  startBiometricAuthenticationForUser,
  startBiometricRegistrationForUser,
  startTotpEnrollmentForUser,
  stripUndefinedDeep,
  toPublicMfaConfig,
  updateMfaPreferencesForUser,
  verifyRecentMfaForUser,
  verifyRecoveryCodeForUser,
  verifyTotpForUser,
  WEBAUTHN_CHALLENGE_TTL_MS,
  type MfaStoreAdapter,
  type PersistedUserMfaRecord,
} from './server/mfaService.js';
import { computeBlockSettlementBreakdown, resolveEffectiveMonetization } from './src/utils/creatorEngine.js';
import { computeDailyNutritionTotals, scaleNutritionByGrams } from './src/utils/nutritionPlanner.js';
import {
  buildMultiDisciplineKnowledgeSnapshot,
  evaluateTopicShift,
} from './src/utils/albaTopicEngine.js';

function createInMemoryStore(
  initial: Record<string, Record<string, Record<string, unknown>>> = {}
): {
  webhookStore: WebhookStoreAdapter;
  monetizationStore: MonetizationStoreAdapter;
  db: Map<string, Map<string, Record<string, unknown>>>;
} {
  const db = new Map<string, Map<string, Record<string, unknown>>>();
  for (const [col, docs] of Object.entries(initial)) {
    const map = new Map<string, Record<string, unknown>>();
    for (const [id, data] of Object.entries(docs)) {
      map.set(id, { ...data });
    }
    db.set(col, map);
  }

  const getMap = (col: string) => {
    let m = db.get(col);
    if (!m) {
      m = new Map();
      db.set(col, m);
    }
    return m;
  };

  const queryCollection = (collectionPath: string, options?: StoreQueryOptions): StoreDocSnapshot[] => {
    const docs = Array.from(getMap(collectionPath).entries()).map(([id, data]) => ({
      exists: true,
      id,
      data: () => ({ ...data }),
    }));
    const filtered = docs.filter((d) => {
      if (!options?.where) return true;
      const obj = d.data();
      return options.where.every((w) => {
        const val = obj[w.field];
        if (w.op === '==') return val === w.value;
        if (w.op === '>=') return typeof val === 'number' && val >= (w.value as number);
        if (w.op === '<=') return typeof val === 'number' && val <= (w.value as number);
        if (w.op === '>') return typeof val === 'number' && val > (w.value as number);
        return true;
      });
    });
    return options?.limit ? filtered.slice(0, options.limit) : filtered;
  };

  const webhookStore: WebhookStoreAdapter = {
    runTransaction: async (fn) => {
      const writes: Array<() => void> = [];
      const result = await fn({
        get: async (collectionPath, docId) => {
          const found = getMap(collectionPath).get(docId);
          return {
            exists: Boolean(found),
            data: () => (found ? { ...found } : undefined),
          };
        },
        set: (collectionPath, docId, data, options) => {
          writes.push(() => {
            const m = getMap(collectionPath);
            if (options?.merge && m.has(docId)) {
              m.set(docId, { ...m.get(docId), ...data });
            } else {
              m.set(docId, { ...data });
            }
          });
        },
        update: (collectionPath, docId, data) => {
          writes.push(() => {
            const m = getMap(collectionPath);
            const cur = m.get(docId);
            if (!cur) throw new Error(`Doc ${collectionPath}/${docId} does not exist`);
            m.set(docId, { ...cur, ...data });
          });
        },
      });
      for (const apply of writes) apply();
      return result;
    },
  };

  const monetizationStore: MonetizationStoreAdapter = {
    get: async (collectionPath, docId) => {
      const found = getMap(collectionPath).get(docId);
      return {
        exists: Boolean(found),
        id: docId,
        data: () => (found ? { ...found } : undefined),
      };
    },
    list: async (collectionPath, options) => queryCollection(collectionPath, options),
    set: async (collectionPath, docId, data, options) => {
      const m = getMap(collectionPath);
      if (options?.merge && m.has(docId)) {
        m.set(docId, { ...m.get(docId), ...data });
      } else {
        m.set(docId, { ...data });
      }
    },
    runTransaction: async (fn) => {
      const writes: Array<() => void> = [];
      const result = await fn({
        get: async (collectionPath, docId) => {
          const found = getMap(collectionPath).get(docId);
          return {
            exists: Boolean(found),
            id: docId,
            data: () => (found ? { ...found } : undefined),
          };
        },
        list: async (collectionPath, options) => queryCollection(collectionPath, options),
        set: (collectionPath, docId, data, options) => {
          writes.push(() => {
            const m = getMap(collectionPath);
            if (options?.merge && m.has(docId)) {
              m.set(docId, { ...m.get(docId), ...data });
            } else {
              m.set(docId, { ...data });
            }
          });
        },
        update: (collectionPath, docId, data) => {
          writes.push(() => {
            const m = getMap(collectionPath);
            const cur = m.get(docId);
            if (!cur) throw new Error(`Doc ${collectionPath}/${docId} does not exist`);
            m.set(docId, { ...cur, ...data });
          });
        },
      });
      for (const apply of writes) apply();
      return result;
    },
  };

  return { webhookStore, monetizationStore, db };
}

function buildSignedStripeHeader(payload: string, secret: string, tsSec?: number): string {
  const t = tsSec ?? Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  return `t=${t},v1=${sig}`;
}

describe('Backend Security, Stripe Webhooks, Monetization 80/20, Gemini & Nutrition Math', () => {
  beforeEach(() => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.GEMINI_API_KEY;
    delete process.env.ALBA_QUOTA_STORE_PATH;
  });

  function encodeCborSimple(val: unknown): Buffer {
    if (typeof val === 'number' && Number.isInteger(val)) {
      if (val >= 0) {
        if (val < 24) return Buffer.from([val]);
        if (val <= 0xff) return Buffer.from([24, val]);
        throw new Error('Unsupported positive CBOR int');
      }
      const enc = -1 - val;
      if (enc < 24) return Buffer.from([0x20 | enc]);
      if (enc <= 0xff) return Buffer.from([0x20 | 24, enc]);
      throw new Error('Unsupported negative CBOR int');
    }
    if (Buffer.isBuffer(val)) {
      const len = val.length;
      let head: Buffer;
      if (len < 24) head = Buffer.from([0x40 | len]);
      else if (len <= 0xff) head = Buffer.from([0x40 | 24, len]);
      else head = Buffer.from([0x40 | 25, (len >> 8) & 0xff, len & 0xff]);
      return Buffer.concat([head, val]);
    }
    if (typeof val === 'string') {
      const b = Buffer.from(val, 'utf8');
      let head: Buffer;
      if (b.length < 24) head = Buffer.from([0x60 | b.length]);
      else if (b.length <= 0xff) head = Buffer.from([0x60 | 24, b.length]);
      else head = Buffer.from([0x60 | 25, (b.length >> 8) & 0xff, b.length & 0xff]);
      return Buffer.concat([head, b]);
    }
    if (val instanceof Map) {
      const chunks: Uint8Array[] = [Buffer.from([0xa0 | val.size])];
      for (const [k, v] of val.entries()) {
        chunks.push(encodeCborSimple(k), encodeCborSimple(v));
      }
      return Buffer.concat(chunks);
    }
    if (val && typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      const chunks: Uint8Array[] = [Buffer.from([0xa0 | entries.length])];
      for (const [k, v] of entries) {
        chunks.push(encodeCborSimple(k), encodeCborSimple(v));
      }
      return Buffer.concat(chunks);
    }
    throw new Error(`Unsupported CBOR type: ${typeof val}`);
  }

  function createVirtualWebAuthnDevice(rpId = 'localhost') {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
    const xBytes = Buffer.from(jwk.x, 'base64url');
    const yBytes = Buffer.from(jwk.y, 'base64url');
    const credId = crypto.randomBytes(32);
    const credIdB64 = credId.toString('base64url');

    const coseMap = new Map<number, unknown>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, xBytes],
      [-3, yBytes],
    ]);
    const cosePublicKey = encodeCborSimple(coseMap);

    const createRegistrationResponse = (opts: {
      challenge: string;
      origin?: string;
      rpIdOverride?: string;
      userVerified?: boolean;
      initialCounter?: number;
    }): RegistrationResponseJSON => {
      const effectiveRpId = opts.rpIdOverride ?? rpId;
      const rpIdHash = crypto.createHash('sha256').update(effectiveRpId).digest();
      const flags = opts.userVerified === false ? 0x41 : 0x45;
      const signCountBuf = Buffer.alloc(4);
      signCountBuf.writeUInt32BE(opts.initialCounter ?? 0, 0);
      const aaguid = Buffer.alloc(16, 0);
      const credLen = Buffer.alloc(2);
      credLen.writeUInt16BE(credId.length, 0);
      const authData = Buffer.concat([
        rpIdHash,
        Buffer.from([flags]),
        signCountBuf,
        aaguid,
        credLen,
        credId,
        cosePublicKey,
      ]);
      const attestationObject = encodeCborSimple({
        fmt: 'none',
        attStmt: {},
        authData,
      });
      const clientDataJSON = Buffer.from(
        JSON.stringify({
          type: 'webauthn.create',
          challenge: opts.challenge,
          origin: opts.origin ?? `http://${effectiveRpId}:3000`,
          crossOrigin: false,
        }),
        'utf8'
      );
      return {
        id: credIdB64,
        rawId: credIdB64,
        type: 'public-key',
        authenticatorAttachment: 'platform',
        clientExtensionResults: {},
        response: {
          clientDataJSON: clientDataJSON.toString('base64url'),
          attestationObject: attestationObject.toString('base64url'),
          authenticatorData: authData.toString('base64url'),
          publicKeyAlgorithm: -7,
          transports: ['internal'],
        },
      };
    };

    const createAuthenticationResponse = (opts: {
      challenge: string;
      counter: number;
      origin?: string;
      rpIdOverride?: string;
      userVerified?: boolean;
      tamperSignature?: boolean;
    }): AuthenticationResponseJSON => {
      const effectiveRpId = opts.rpIdOverride ?? rpId;
      const rpIdHash = crypto.createHash('sha256').update(effectiveRpId).digest();
      const flags = opts.userVerified === false ? 0x01 : 0x05;
      const signCountBuf = Buffer.alloc(4);
      signCountBuf.writeUInt32BE(opts.counter, 0);
      const authData = Buffer.concat([rpIdHash, Buffer.from([flags]), signCountBuf]);
      const clientDataJSON = Buffer.from(
        JSON.stringify({
          type: 'webauthn.get',
          challenge: opts.challenge,
          origin: opts.origin ?? `http://${effectiveRpId}:3000`,
          crossOrigin: false,
        }),
        'utf8'
      );
      const clientDataHash = crypto.createHash('sha256').update(clientDataJSON).digest();
      const signer = crypto.createSign('SHA256');
      signer.update(Buffer.concat([authData, clientDataHash]));
      signer.end();
      const sig = signer.sign(privateKey);
      if (opts.tamperSignature) {
        sig[sig.length - 1] ^= 0xff;
      }
      return {
        id: credIdB64,
        rawId: credIdB64,
        type: 'public-key',
        authenticatorAttachment: 'platform',
        clientExtensionResults: {},
        response: {
          clientDataJSON: clientDataJSON.toString('base64url'),
          authenticatorData: authData.toString('base64url'),
          signature: sig.toString('base64url'),
          userHandle: Buffer.from('user_webauthn_1', 'utf8').toString('base64url'),
        },
      };
    };

    return { credIdB64, createRegistrationResponse, createAuthenticationResponse };
  }

  function createStrictNoUndefinedMfaStore(): {
    store: MfaStoreAdapter;
    records: Map<string, PersistedUserMfaRecord>;
  } {
    const records = new Map<string, PersistedUserMfaRecord>();
    const assertNoUndefined = (val: unknown, currentPath = 'root') => {
      if (val === undefined) {
        throw new Error(`Firestore rejected undefined property at ${currentPath}`);
      }
      if (Array.isArray(val)) {
        val.forEach((item, idx) => assertNoUndefined(item, `${currentPath}[${idx}]`));
        return;
      }
      if (val && typeof val === 'object') {
        for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
          if (v === undefined) {
            throw new Error(`Firestore rejected undefined property at ${currentPath}.${k}`);
          }
          assertNoUndefined(v, `${currentPath}.${k}`);
        }
      }
    };

    return {
      records,
      store: {
        get: async (uid) => (records.has(uid) ? structuredClone(records.get(uid)!) : null),
        set: async (uid, rec) => {
          assertNoUndefined(rec, `userMfaSecrets/${uid}`);
          records.set(uid, structuredClone(rec));
        },
        delete: async (uid) => {
          records.delete(uid);
        },
        runTransaction: async <T>(
          fn: (tx: {
            get: (uid: string) => Promise<PersistedUserMfaRecord | null>;
            set: (uid: string, rec: PersistedUserMfaRecord) => Promise<void>;
            delete: (uid: string) => Promise<void>;
          }) => Promise<T>
        ) => {
          const tx = {
            get: async (uid: string) =>
              records.has(uid) ? structuredClone(records.get(uid)!) : null,
            set: async (uid: string, rec: PersistedUserMfaRecord) => {
              assertNoUndefined(rec, `userMfaSecrets/${uid}`);
              records.set(uid, structuredClone(rec));
            },
            delete: async (uid: string) => {
              records.delete(uid);
            },
          };
          return fn(tx);
        },
      },
    };
  }

  describe('Firebase Admin & Gemini Configuration Fail-Closed Checks', () => {
    it('habilita Admin SDK con ADC cuando firebase-applet-config es válido y falla cerrado ante placeholders o secretos faltantes', () => {
      expect(isAdminSdkConfigured()).toBe(true);
      try {
        setFirebaseAppletConfigOverrideForTests({
          projectId: 'remixed-project-id',
          firestoreDatabaseId: 'remixed-firestore-database-id',
        });
        expect(isAdminSdkConfigured()).toBe(false);
        expect(getAdminFirestore()).toBeNull();
      } finally {
        setFirebaseAppletConfigOverrideForTests(undefined);
      }
      process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
      expect(isGeminiConfigured()).toBe(false);
    });
  });

  describe('Stripe Signature Verification & Idempotent Event Processing', () => {
    const secret = 'whsec_test_alba_fitness_secret_12345';

    it('valida firmas Stripe HMAC-SHA256 y rechaza firmas o timestamps alterados', () => {
      const payload = JSON.stringify({
        id: 'evt_sig_1',
        type: 'checkout.session.completed',
        data: { object: { id: 'cs_1', payment_status: 'paid' } },
      });
      const rawBuf = Buffer.from(payload, 'utf8');
      const validHeader = buildSignedStripeHeader(payload, secret);

      expect(verifyStripeSignatureHmac(rawBuf, validHeader, secret)).toBe(true);
      const parsed = verifyAndParseStripeEvent(rawBuf, validHeader, secret);
      expect(parsed.id).toBe('evt_sig_1');

      expect(() =>
        verifyAndParseStripeEvent(Buffer.from(payload + ' ', 'utf8'), validHeader, secret)
      ).toThrow();

      const expiredHeader = buildSignedStripeHeader(
        payload,
        secret,
        Math.floor(Date.now() / 1000) - 900
      );
      expect(verifyStripeSignatureHmac(rawBuf, expiredHeader, secret)).toBe(false);
    });

    it('procesa checkout, deduplica duplicados, maneja fallos de pago, cancelaciones y reembolsos', async () => {
      const { webhookStore, db } = createInMemoryStore({
        users: {
          u1: { uid: 'u1', membershipTier: 'promedio', proStatus: 'none', subscriptionStatus: 'inactive' },
        },
        publicProfiles: {
          u1: { uid: 'u1', membershipTier: 'promedio', isVerifiedPro: false },
        },
      });

      const checkoutRes = await processStripeWebhookEvent(
        {
          id: 'evt_checkout_1',
          type: 'checkout.session.completed',
          data: {
            object: {
              id: 'cs_test_1',
              customer: 'cus_alba_1',
              subscription: 'sub_alba_1',
              payment_status: 'paid',
              amount_total: 299,
              metadata: { userId: 'u1' },
            },
          },
        },
        webhookStore
      );
      expect(checkoutRes.action).toBe('activated_pro');
      expect(db.get('users')?.get('u1')?.membershipTier).toBe('pro');
      expect(db.get('publicProfiles')?.get('u1')?.isVerifiedPro).toBe(true);

      const dupRes = await processStripeWebhookEvent(
        {
          id: 'evt_checkout_1',
          type: 'checkout.session.completed',
          data: { object: { id: 'cs_test_1', metadata: { userId: 'u1' } } },
        },
        webhookStore
      );
      expect(dupRes.action).toBe('deduplicated');
      expect(dupRes.deduplicated).toBe(true);

      const failRes = await processStripeWebhookEvent(
        {
          id: 'evt_fail_1',
          type: 'invoice.payment_failed',
          data: {
            object: {
              id: 'in_fail_1',
              customer: 'cus_alba_1',
              subscription: 'sub_alba_1',
            },
          },
        },
        webhookStore
      );
      expect(failRes.action).toBe('payment_failed');
      expect(db.get('subscriptions')?.get('sub_alba_1')?.status).toBe('past_due');

      const renewRes = await processStripeWebhookEvent(
        {
          id: 'evt_paid_2',
          type: 'invoice.paid',
          data: {
            object: {
              id: 'in_paid_2',
              customer: 'cus_alba_1',
              subscription: 'sub_alba_1',
              amount_paid: 299,
            },
          },
        },
        webhookStore
      );
      expect(renewRes.action).toBe('renewed_pro');

      const refundRes = await processStripeWebhookEvent(
        {
          id: 'evt_refund_1',
          type: 'charge.refunded',
          data: {
            object: {
              id: 'ch_1',
              customer: 'cus_alba_1',
              subscription: 'sub_alba_1',
            },
          },
        },
        webhookStore
      );
      expect(refundRes.action).toBe('refunded_or_disputed');
      expect(db.get('users')?.get('u1')?.membershipTier).toBe('promedio');
      expect(db.get('publicProfiles')?.get('u1')?.isVerifiedPro).toBe(false);
    });

    it('ignora eventos atrasados fuera de orden, aplica precedencia en el mismo segundo, deduplica factura y preserva startedAtMs', async () => {
      const { webhookStore, db } = createInMemoryStore({
        users: {
          u2: { uid: 'u2', membershipTier: 'promedio', proStatus: 'none', subscriptionStatus: 'inactive' },
        },
        publicProfiles: {
          u2: { uid: 'u2', membershipTier: 'promedio', isVerifiedPro: false },
        },
      });

      const t0 = 1_760_000_000;
      const checkout = await processStripeWebhookEvent(
        {
          id: 'evt_order_1',
          type: 'checkout.session.completed',
          created: t0,
          data: {
            object: {
              id: 'cs_order_1',
              customer: 'cus_order_2',
              subscription: 'sub_order_2',
              payment_status: 'paid',
              amount_total: 299,
              metadata: { userId: 'u2' },
            },
          },
        },
        webhookStore
      );
      expect(checkout.action).toBe('activated_pro');
      const initialStartedAtMs = Number(db.get('subscriptions')?.get('sub_order_2')?.startedAtMs || 0);
      expect(initialStartedAtMs).toBeGreaterThan(0);

      // Renewal at t0 + 100 preserves original startedAtMs
      const renewal1 = await processStripeWebhookEvent(
        {
          id: 'evt_order_2',
          type: 'invoice.paid',
          created: t0 + 100,
          data: {
            object: {
              id: 'in_dup_99',
              customer: 'cus_order_2',
              subscription: 'sub_order_2',
              amount_paid: 299,
            },
          },
        },
        webhookStore
      );
      expect(renewal1.action).toBe('renewed_pro');
      expect(db.get('subscriptions')?.get('sub_order_2')?.startedAtMs).toBe(initialStartedAtMs);

      // Same-invoice duplicate event (invoice.payment_succeeded with same invoice id) is ignored cleanly
      const notifCountBefore = db.get('users/u2/notifications')?.size || 0;
      const dupInvoice = await processStripeWebhookEvent(
        {
          id: 'evt_order_2b',
          type: 'invoice.payment_succeeded',
          created: t0 + 101,
          data: {
            object: {
              id: 'in_dup_99',
              customer: 'cus_order_2',
              subscription: 'sub_order_2',
              amount_paid: 299,
            },
          },
        },
        webhookStore
      );
      expect(dupInvoice.action).toBe('deduplicated');
      expect(dupInvoice.deduplicated).toBe(true);
      expect(dupInvoice.reason).toContain('in_dup_99');
      expect(db.get('users/u2/notifications')?.size || 0).toBe(notifCountBefore);

      // Cancellation arrives at t0 + 200
      const canceled = await processStripeWebhookEvent(
        {
          id: 'evt_order_3',
          type: 'customer.subscription.deleted',
          created: t0 + 200,
          data: {
            object: {
              id: 'sub_order_2',
              customer: 'cus_order_2',
            },
          },
        },
        webhookStore
      );
      expect(canceled.action).toBe('canceled_pro');
      expect(db.get('users')?.get('u2')?.membershipTier).toBe('promedio');

      // Delayed older invoice.paid (t0 + 150 < t0 + 200) must NOT reactivate Pro
      const stalePaid = await processStripeWebhookEvent(
        {
          id: 'evt_order_late_paid',
          type: 'invoice.paid',
          created: t0 + 150,
          data: {
            object: {
              id: 'in_late_1',
              customer: 'cus_order_2',
              subscription: 'sub_order_2',
              amount_paid: 299,
            },
          },
        },
        webhookStore
      );
      expect(stalePaid.action).toBe('ignored_stale_out_of_order');
      expect(db.get('users')?.get('u2')?.membershipTier).toBe('promedio');

      // Same-second precedence: invoice.paid at exact same timestamp (t0 + 200) must NOT revert canceled_pro
      const sameSecPaid = await processStripeWebhookEvent(
        {
          id: 'evt_order_samesec_paid',
          type: 'invoice.paid',
          created: t0 + 200,
          data: {
            object: {
              id: 'in_samesec_1',
              customer: 'cus_order_2',
              subscription: 'sub_order_2',
              amount_paid: 299,
            },
          },
        },
        webhookStore
      );
      expect(sameSecPaid.action).toBe('ignored_stale_out_of_order');
      expect(db.get('users')?.get('u2')?.membershipTier).toBe('promedio');
    });
  });

  describe('2FA / MFA Server-Side Encryption, Anti-Replay, Rate Limiting & >=80-bit Scrypt Recovery', () => {
    const createMemoryMfaStore = (): {
      store: MfaStoreAdapter;
      records: Map<string, PersistedUserMfaRecord>;
    } => {
      const records = new Map<string, PersistedUserMfaRecord>();
      return {
        records,
        store: {
          get: async (uid) => (records.has(uid) ? { ...records.get(uid)! } : null),
          set: async (uid, rec) => {
            records.set(uid, { ...rec });
          },
          delete: async (uid) => {
            records.delete(uid);
          },
        },
      };
    };

    it('cifra TOTP en servidor con AES-256-GCM + AAD por uid y falla cerrado en producción sin MFA_ENCRYPTION_SECRET', () => {
      const prevEnv = process.env.NODE_ENV;
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      try {
        delete process.env.MFA_ENCRYPTION_SECRET;
        expect(isMfaEncryptionConfigured()).toBe(false);
        process.env.NODE_ENV = 'production';
        expect(() => encryptTotpSecretForServer('u_prod', 'JBSWY3DPEHPK3PXP')).toThrow(
          /MFA_NOT_CONFIGURED/
        );

        process.env.MFA_ENCRYPTION_SECRET = 'alba-super-secret-mfa-key-2026-prod-test';
        expect(isMfaEncryptionConfigured()).toBe(true);

        const sealed = encryptTotpSecretForServer('uid_alpha', 'JBSWY3DPEHPK3PXP');
        expect(sealed.cipherB64).toBeTruthy();
        expect(sealed.ivB64).toBeTruthy();
        expect(sealed.tagB64).toBeTruthy();
        expect(decryptTotpSecretOnServer('uid_alpha', sealed)).toBe('JBSWY3DPEHPK3PXP');

        // Wrong UID AAD must fail GCM auth tag verification
        expect(() => decryptTotpSecretOnServer('uid_attacker', sealed)).toThrow();

        // Tampered authTag must fail
        const badTag = Buffer.from(sealed.tagB64, 'base64');
        badTag[0] ^= 0xff;
        expect(() =>
          decryptTotpSecretOnServer('uid_alpha', { ...sealed, tagB64: badTag.toString('base64') })
        ).toThrow();
      } finally {
        process.env.NODE_ENV = prevEnv;
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('verifica TOTP en servidor, bloquea reuso (replay) y aplica rate limit persistente', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-mfa-integration-test-key-32-chars!!';
      try {
        const { store, records } = createMemoryMfaStore();
        const uid = 'mfa_user_1';
        const baseStep = 58_000_000;
        const step0Ms = baseStep * 30_000 + 5_000;

        const started = await startTotpEnrollmentForUser(
          { uid, email: 'atleta@albafitness.com', nowMs: step0Ms },
          store
        );
        expect(started.otpAuthUri).toContain('otpauth://totp/');
        const secretMatch = started.otpAuthUri.match(/secret=([A-Z2-7]+)/);
        expect(secretMatch).toBeTruthy();
        const secretBase32 = secretMatch![1];
        expect(buildTotpOtpAuthUriServer('atleta@albafitness.com', secretBase32)).toBe(
          started.otpAuthUri
        );

        const enrollCode = computeTotpCodeServer(secretBase32, baseStep);
        const confirmed = await confirmTotpEnrollmentForUser(
          { uid, code: enrollCode, nowMs: step0Ms },
          store
        );
        expect(confirmed.config.totpEnabled).toBe(true);
        expect(confirmed.recoveryCodes).toHaveLength(8);
        for (const rc of confirmed.recoveryCodes) {
          expect(estimateRecoveryCodeEntropyBits(rc)).toBeGreaterThanOrEqual(80);
        }

        // Public projection never exposes ciphertext, IV, GCM tag, or recovery hashes
        const storedRecord = records.get(uid)!;
        expect(storedRecord.totpCipherB64).toBeTruthy();
        expect(storedRecord.recoveryCodeHashes?.every((h) => h.startsWith('scrypt:16384:8:1:'))).toBe(
          true
        );
        const publicView = toPublicMfaConfig(uid, storedRecord);
        const serializedPublic = JSON.stringify(publicView);
        expect(serializedPublic).not.toContain(storedRecord.totpCipherB64!);
        expect(serializedPublic).not.toContain(storedRecord.totpTagB64!);
        expect(serializedPublic).not.toContain('scrypt:');
        expect(publicView.recoveryCodesRemaining).toBe(8);

        // Next step verifies once, then exact same code is rejected for replay
        const nextStepMs = (baseStep + 1) * 30_000 + 5_000;
        const step1Code = computeTotpCodeServer(secretBase32, baseStep + 1);
        const verified1 = await verifyTotpForUser({ uid, code: step1Code, nowMs: nextStepMs }, store);
        expect(verified1.verified).toBe(true);

        await expect(
          verifyTotpForUser({ uid, code: step1Code, nowMs: nextStepMs + 2_000 }, store)
        ).rejects.toThrow(/MFA_CODE_REPLAYED/);

        // Previous step code within ±1 window is also rejected as replayed
        await expect(
          verifyTotpForUser({ uid, code: enrollCode, nowMs: nextStepMs + 3_000 }, store)
        ).rejects.toThrow(/MFA_CODE_REPLAYED/);

        // Subsequent time-step succeeds
        const step2Ms = (baseStep + 2) * 30_000 + 5_000;
        const step2Code = computeTotpCodeServer(secretBase32, baseStep + 2);
        const verified2 = await verifyTotpForUser({ uid, code: step2Code, nowMs: step2Ms }, store);
        expect(verified2.verified).toBe(true);

        // 5 consecutive invalid attempts trigger persisted lockout
        for (let i = 0; i < 5; i++) {
          await expect(
            verifyTotpForUser({ uid, code: '000000', nowMs: step2Ms + 1000 + i * 100 }, store)
          ).rejects.toThrow(/MFA_INVALID_CODE/);
        }
        await expect(
          verifyTotpForUser(
            {
              uid,
              code: computeTotpCodeServer(secretBase32, baseStep + 3),
              nowMs: (baseStep + 3) * 30_000 + 2_000,
            },
            store
          )
        ).rejects.toThrow(/MFA_RATE_LIMIT/);
      } finally {
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('invalida códigos de recuperación tras primer uso, usa salt único por hash y regenera con TOTP', async () => {
      const tmpMfaPath = path.join(os.tmpdir(), `alba-mfa-test-${Date.now()}.json`);
      const prevStorePath = process.env.ALBA_MFA_STORE_PATH;
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.ALBA_MFA_STORE_PATH = tmpMfaPath;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-mfa-recovery-test-secret-32chars!';
      setFirebaseAppletConfigOverrideForTests(null);
      try {
        // Distinct salts even for identical input
        const h1 = hashRecoveryCodeScrypt('ABCD-EFGH-JKLM-NPQR');
        const h2 = hashRecoveryCodeScrypt('ABCD-EFGH-JKLM-NPQR');
        expect(h1).not.toBe(h2);
        expect(h1.startsWith('scrypt:')).toBe(true);

        const defaultStore = createDefaultMfaStoreAdapter();
        const uid = 'mfa_recovery_user';
        const baseStep = 59_000_000;
        const now0 = baseStep * 30_000 + 2_000;

        const started = await startTotpEnrollmentForUser(
          { uid, email: 'recovery@albafitness.com', nowMs: now0 },
          defaultStore
        );
        const secretBase32 = started.otpAuthUri.match(/secret=([A-Z2-7]+)/)![1];
        const confirmCode = computeTotpCodeServer(secretBase32, baseStep);
        const enrolled = await confirmTotpEnrollmentForUser(
          { uid, code: confirmCode, nowMs: now0 },
          defaultStore
        );
        const firstRecovery = enrolled.recoveryCodes[0];
        const secondRecovery = enrolled.recoveryCodes[1];

        // Single-use recovery verification succeeds once and decrements remainingCount
        const usedOnce = await verifyRecoveryCodeForUser(
          { uid, recoveryCode: firstRecovery, nowMs: now0 + 5_000 },
          defaultStore
        );
        expect(usedOnce.verified).toBe(true);
        expect(usedOnce.remainingCount).toBe(7);

        // Reusing the consumed recovery code fails
        await expect(
          verifyRecoveryCodeForUser(
            { uid, recoveryCode: firstRecovery, nowMs: now0 + 6_000 },
            defaultStore
          )
        ).rejects.toThrow(/MFA_INVALID_RECOVERY/);

        // Regenerate recovery codes with valid TOTP invalidates secondRecovery
        const regenStep = baseStep + 1;
        const regenNow = regenStep * 30_000 + 2_000;
        const regenCode = computeTotpCodeServer(secretBase32, regenStep);
        const regenRes = await regenerateRecoveryCodesForUser(
          { uid, totpCode: regenCode, nowMs: regenNow },
          defaultStore
        );
        expect(regenRes.recoveryCodes).toHaveLength(8);
        expect(regenRes.config.recoveryCodesRemaining).toBe(8);

        await expect(
          verifyRecoveryCodeForUser(
            { uid, recoveryCode: secondRecovery, nowMs: regenNow + 1_000 },
            defaultStore
          )
        ).rejects.toThrow(/MFA_INVALID_RECOVERY/);

        // New recovery code works and disableTotpForUser cleans up
        const newCodeCheck = await verifyRecoveryCodeForUser(
          { uid, recoveryCode: regenRes.recoveryCodes[0], nowMs: regenNow + 2_000 },
          defaultStore
        );
        expect(newCodeCheck.verified).toBe(true);
        expect(newCodeCheck.remainingCount).toBe(7);

        const disabled = await disableTotpForUser(
          { uid, recoveryCode: regenRes.recoveryCodes[1], nowMs: regenNow + 3_000 },
          defaultStore
        );
        expect(disabled.totpEnabled).toBe(false);
        expect(disabled.recoveryCodesRemaining).toBe(0);

        const statusAfter = await getMfaStatusForUser(uid, defaultStore);
        expect(statusAfter.enabled).toBe(false);
      } finally {
        setFirebaseAppletConfigOverrideForTests(undefined);
        if (fs.existsSync(tmpMfaPath)) fs.unlinkSync(tmpMfaPath);
        if (prevStorePath === undefined) delete process.env.ALBA_MFA_STORE_PATH;
        else process.env.ALBA_MFA_STORE_PATH = prevStorePath;
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('libera entradas de mfaUserLocks tras ejecuciones secuenciales y concurrentes sin fuga de memoria', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-mfa-lock-cleanup-test-secret-32c!';
      try {
        const order: number[] = [];
        const slowStore: MfaStoreAdapter = {
          get: async () => {
            await new Promise((r) => setTimeout(r, 15));
            return null;
          },
          set: async (_uid, rec) => {
            order.push(rec.updatedAtMs);
          },
          delete: async () => {},
        };

        await Promise.all([
          startTotpEnrollmentForUser(
            { uid: 'lock_u1', email: 'u1@albafitness.com', nowMs: 1001 },
            slowStore
          ),
          startTotpEnrollmentForUser(
            { uid: 'lock_u1', email: 'u1@albafitness.com', nowMs: 1002 },
            slowStore
          ),
          startTotpEnrollmentForUser(
            { uid: 'lock_u2', email: 'u2@albafitness.com', nowMs: 2001 },
            slowStore
          ),
        ]);

        expect(order.filter((ts) => ts === 1001 || ts === 1002)).toEqual([1001, 1002]);
        expect(getActiveMfaUserLockCount()).toBe(0);
      } finally {
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('cumple vectores oficiales RFC 6238 (SHA-1), tolerancia ±1 paso y expiración de bloqueo tras 5 minutos', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-rfc6238-test-secret-32-chars!!';
      try {
        // Official RFC 6238 Appendix B test secret ASCII "12345678901234567890" -> Base32 "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
        const rfcSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
        expect(computeTotpCodeServer(rfcSecret, Math.floor(59 / 30))).toBe('287082');
        expect(computeTotpCodeServer(rfcSecret, Math.floor(1111111109 / 30))).toBe('081804');
        expect(computeTotpCodeServer(rfcSecret, Math.floor(1111111111 / 30))).toBe('050471');
        expect(computeTotpCodeServer(rfcSecret, Math.floor(1234567890 / 30))).toBe('005924');
        expect(computeTotpCodeServer(rfcSecret, Math.floor(2000000000 / 30))).toBe('279037');

        const { store } = createStrictNoUndefinedMfaStore();
        const uid = 'u_rfc_window';
        const step100Ms = 100 * 30_000 + 5_000;
        const enrolled = await startTotpEnrollmentForUser({ uid, email: 'rfc@alba.test', nowMs: step100Ms }, store);
        const secret = enrolled.otpAuthUri.match(/secret=([A-Z2-7]+)/)![1];
        await confirmTotpEnrollmentForUser(
          { uid, code: computeTotpCodeServer(secret, 100), nowMs: step100Ms },
          store
        );

        await expect(
          verifyTotpForUser({ uid, code: computeTotpCodeServer(secret, 103), nowMs: 105 * 30_000 }, store)
        ).rejects.toThrow(/MFA_INVALID_CODE/);
        await expect(
          verifyTotpForUser({ uid, code: computeTotpCodeServer(secret, 107), nowMs: 105 * 30_000 }, store)
        ).rejects.toThrow(/MFA_INVALID_CODE/);
        const withinWindow = await verifyTotpForUser(
          { uid, code: computeTotpCodeServer(secret, 106), nowMs: 105 * 30_000 },
          store
        );
        expect(withinWindow.verified).toBe(true);

        const lockBaseMs = 200 * 30_000;
        for (let i = 0; i < 5; i++) {
          await expect(
            verifyTotpForUser({ uid, code: '999999', nowMs: lockBaseMs + i * 100 }, store)
          ).rejects.toThrow(/MFA_INVALID_CODE/);
        }
        await expect(
          verifyTotpForUser(
            { uid, code: computeTotpCodeServer(secret, 200), nowMs: lockBaseMs + 10_000 },
            store
          )
        ).rejects.toThrow(/MFA_RATE_LIMIT/);

        const postLockStep = Math.floor((lockBaseMs + 5 * 60_000 + 2_000) / 30_000);
        const unlocked = await verifyTotpForUser(
          {
            uid,
            code: computeTotpCodeServer(secret, postLockStep),
            nowMs: postLockStep * 30_000 + 1_000,
          },
          store
        );
        expect(unlocked.verified).toBe(true);
      } finally {
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('rechaza valores undefined ante almacén estricto Firestore-compatible (stripUndefinedDeep)', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-strict-undefined-secret-32-chars!!';
      try {
        expect(
          stripUndefinedDeep({
            a: 1,
            b: undefined,
            nested: { x: undefined, y: 'ok' },
            arr: [1, undefined, { z: undefined }],
          })
        ).toEqual({
          a: 1,
          nested: { y: 'ok' },
          arr: [1, {}],
        });

        const { store } = createStrictNoUndefinedMfaStore();
        const uid = 'u_strict_firestore';
        const device = createVirtualWebAuthnDevice('localhost');
        const step0 = 60_000_000;
        const now0 = step0 * 30_000 + 2_000;

        const totpStart = await startTotpEnrollmentForUser({ uid, email: 'strict@alba.test', nowMs: now0 }, store);
        const secret = totpStart.otpAuthUri.match(/secret=([A-Z2-7]+)/)![1];
        await confirmTotpEnrollmentForUser(
          { uid, code: computeTotpCodeServer(secret, step0), nowMs: now0 },
          store
        );

        await expect(
          verifyTotpForUser({ uid, code: '000000', nowMs: (step0 + 1) * 30_000 + 500 }, store)
        ).rejects.toThrow(/MFA_INVALID_CODE/);
        const step1Ms = (step0 + 1) * 30_000 + 1_000;
        await verifyTotpForUser(
          { uid, code: computeTotpCodeServer(secret, step0 + 1), nowMs: step1Ms },
          store
        );

        const regOpts = await startBiometricRegistrationForUser(
          { uid, email: 'strict@alba.test', rpID: 'localhost', origin: 'http://localhost:3000', nowMs: step1Ms + 1_000 },
          store
        );
        const regResp = device.createRegistrationResponse({ challenge: regOpts.options.challenge });
        await finishBiometricRegistrationForUser(
          { uid, response: regResp, deviceLabel: 'Touch ID Strict', nowMs: step1Ms + 2_000 },
          store
        );

        const authOpts = await startBiometricAuthenticationForUser(
          { uid, rpID: 'localhost', origin: 'http://localhost:3000', nowMs: step1Ms + 3_000 },
          store
        );
        const authResp = device.createAuthenticationResponse({ challenge: authOpts.options.challenge, counter: 1 });
        await finishBiometricAuthenticationForUser({ uid, response: authResp, nowMs: step1Ms + 4_000 }, store);

        await updateMfaPreferencesForUser({ uid, requireOnSensitiveActions: false, nowMs: step1Ms + 5_000 }, store);
        await disableBiometricMfaForUser({ uid, nowMs: step1Ms + 6_000 }, store);
        await disableTotpForUser(
          { uid, totpCode: computeTotpCodeServer(secret, step0 + 2), nowMs: (step0 + 2) * 30_000 + 1_000 },
          store
        );
      } finally {
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('ejecuta ciclo real WebAuthn (@simplewebauthn/server) y rechaza textos arbitrarios, caducidad, reuso, origen/RP inválido, firma falsa y retroceso de contador', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-webauthn-real-secret-32-chars!!';
      try {
        const { store, records } = createStrictNoUndefinedMfaStore();
        const uid = 'u_webauthn_1';
        const device = createVirtualWebAuthnDevice('localhost');
        const t0 = 1_760_000_000_000;

        const bogusReg = device.createRegistrationResponse({ challenge: 'bogus_client_challenge' });
        await expect(
          finishBiometricRegistrationForUser({ uid, response: bogusReg, nowMs: t0 }, store)
        ).rejects.toThrow(/MFA_NO_PENDING/);

        const expiredStart = await startBiometricRegistrationForUser(
          { uid, email: 'bio@alba.test', rpID: 'localhost', origin: 'http://localhost:3000', nowMs: t0 },
          store
        );
        const expiredResp = device.createRegistrationResponse({ challenge: expiredStart.options.challenge });
        await expect(
          finishBiometricRegistrationForUser(
            { uid, response: expiredResp, nowMs: t0 + WEBAUTHN_CHALLENGE_TTL_MS + 1 },
            store
          )
        ).rejects.toThrow(/MFA_PENDING_EXPIRED/);
        await expect(
          finishBiometricRegistrationForUser(
            { uid, response: expiredResp, nowMs: t0 + WEBAUTHN_CHALLENGE_TTL_MS + 2 },
            store
          )
        ).rejects.toThrow(/MFA_NO_PENDING/);

        const wrongOriginStart = await startBiometricRegistrationForUser(
          { uid, email: 'bio@alba.test', rpID: 'localhost', origin: 'http://localhost:3000', nowMs: t0 + 10_000 },
          store
        );
        await expect(
          finishBiometricRegistrationForUser(
            {
              uid,
              response: device.createRegistrationResponse({
                challenge: wrongOriginStart.options.challenge,
                origin: 'https://evil.example.com',
              }),
              nowMs: t0 + 11_000,
            },
            store
          )
        ).rejects.toThrow(/INVALID_CREDENTIAL/);

        const validStart = await startBiometricRegistrationForUser(
          { uid, email: 'bio@alba.test', rpID: 'localhost', origin: 'http://localhost:3000', nowMs: t0 + 20_000 },
          store
        );
        const validReg = device.createRegistrationResponse({ challenge: validStart.options.challenge });
        const regConfig = await finishBiometricRegistrationForUser(
          {
            uid,
            response: validReg,
            deviceLabel: 'Touch ID Alba',
            nowMs: t0 + 20_000 + WEBAUTHN_CHALLENGE_TTL_MS,
          },
          store
        );
        expect(regConfig.biometricEnabled).toBe(true);
        expect(records.get(uid)?.biometricPublicKeyB64).toBeTruthy();
        expect(records.get(uid)?.biometricCounter).toBe(0);

        await expect(
          finishBiometricRegistrationForUser({ uid, response: validReg, nowMs: t0 + 25_000 }, store)
        ).rejects.toThrow(/MFA_NO_PENDING/);

        const a1Start = await startBiometricAuthenticationForUser(
          { uid, rpID: 'localhost', origin: 'http://localhost:3000', nowMs: t0 + 400_000 },
          store
        );
        await finishBiometricAuthenticationForUser(
          {
            uid,
            response: device.createAuthenticationResponse({ challenge: a1Start.options.challenge, counter: 1 }),
            nowMs: t0 + 401_000,
          },
          store
        );
        expect(records.get(uid)?.biometricCounter).toBe(1);

        const a2Start = await startBiometricAuthenticationForUser(
          { uid, rpID: 'localhost', origin: 'http://localhost:3000', nowMs: t0 + 402_000 },
          store
        );
        await finishBiometricAuthenticationForUser(
          {
            uid,
            response: device.createAuthenticationResponse({ challenge: a2Start.options.challenge, counter: 2 }),
            nowMs: t0 + 403_000,
          },
          store
        );
        expect(records.get(uid)?.biometricCounter).toBe(2);

        const downgradeStart = await startBiometricAuthenticationForUser(
          { uid, rpID: 'localhost', origin: 'http://localhost:3000', nowMs: t0 + 404_000 },
          store
        );
        await expect(
          finishBiometricAuthenticationForUser(
            {
              uid,
              response: device.createAuthenticationResponse({ challenge: downgradeStart.options.challenge, counter: 1 }),
              nowMs: t0 + 405_000,
            },
            store
          )
        ).rejects.toThrow(/INVALID_CREDENTIAL/);

        const tamperedStart = await startBiometricAuthenticationForUser(
          { uid, rpID: 'localhost', origin: 'http://localhost:3000', nowMs: t0 + 406_000 },
          store
        );
        await expect(
          finishBiometricAuthenticationForUser(
            {
              uid,
              response: device.createAuthenticationResponse({
                challenge: tamperedStart.options.challenge,
                counter: 3,
                tamperSignature: true,
              }),
              nowMs: t0 + 407_000,
            },
            store
          )
        ).rejects.toThrow(/INVALID_CREDENTIAL/);
      } finally {
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('elimina rama recentlyVerified de disableTotpForUser y aplica validación/bloqueo también en deleteMfaRecordForUser', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-disable-delete-test-secret-32chars!';
      try {
        const { store, records } = createStrictNoUndefinedMfaStore();
        const uid = 'u_no_grace';
        const step0 = 61_000_000;
        const now0 = step0 * 30_000 + 2_000;
        const start = await startTotpEnrollmentForUser({ uid, email: 'nograce@alba.test', nowMs: now0 }, store);
        const secret = start.otpAuthUri.match(/secret=([A-Z2-7]+)/)![1];
        const enrolled = await confirmTotpEnrollmentForUser(
          { uid, code: computeTotpCodeServer(secret, step0), nowMs: now0 },
          store
        );
        expect(records.get(uid)?.lastVerifiedAtMs).toBe(now0);

        await expect(
          disableTotpForUser({ uid, nowMs: now0 + 100 }, store)
        ).rejects.toThrow(/MFA_REAUTH_REQUIRED/);
        await expect(
          deleteMfaRecordForUser({ uid, nowMs: now0 + 200 }, store)
        ).rejects.toThrow(/MFA_REAUTH_REQUIRED/);

        for (let i = 0; i < 5; i++) {
          await expect(
            deleteMfaRecordForUser({ uid, totpCode: '000000', nowMs: now0 + 300 + i * 50 }, store)
          ).rejects.toThrow(/MFA_INVALID_CODE/);
        }
        await expect(
          deleteMfaRecordForUser({ uid, recoveryCode: enrolled.recoveryCodes[0], nowMs: now0 + 1_000 }, store)
        ).rejects.toThrow(/MFA_RATE_LIMIT/);

        const afterLock = now0 + 5 * 60_000 + 5_000;
        await deleteMfaRecordForUser({ uid, recoveryCode: enrolled.recoveryCodes[0], nowMs: afterLock }, store);
        expect(records.has(uid)).toBe(false);
      } finally {
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('protege endpoints HTTP DELETE /api/security/mfa, WebAuthn real, requireRecentMfa y cabeceras de seguridad en producción', async () => {
      const prevEnv = process.env.NODE_ENV;
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      const prevRpId = process.env.WEBAUTHN_RP_ID;
      const prevOrigins = process.env.WEBAUTHN_ORIGINS;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-http-e2e-mfa-secret-32-chars!!';

      const { store, records } = createStrictNoUndefinedMfaStore();
      const device = createVirtualWebAuthnDevice('127.0.0.1');

      const mockAccountState = {
        deletedUids: [] as string[],
        membershipTier: 'elite' as 'promedio' | 'pro' | 'elite',
        proStatus: 'none',
        proReference: '',
      };
      const accountAdapter: AccountServiceAdapter = {
        readExportData: async (uid): Promise<AccountExportData | null> => ({
          profile: {
            uid,
            displayName: 'Atleta E2E',
            goal: 'hypertrophy',
            level: 'intermediate',
            weeklyTargetDays: 4,
            inactivityThresholdDays: 3,
            notificationsEnabled: true,
            reminderHour: '18:00',
            lastAttendanceDate: '2026-11-27',
            membershipTier: mockAccountState.membershipTier,
          },
          logs: [
            {
              id: '2026-11-27',
              userId: uid,
              dateKey: '2026-11-27',
              routineName: 'Torso A',
              durationMinutes: 55,
              feeling: 'optimo',
            },
          ],
          weights: [{ id: '2026-11-27', userId: uid, dateKey: '2026-11-27', weightKg: 76.2 }],
          liftLogs: [],
          routines: [],
        }),
        deleteAccountDataAndAuth: async (uid) => {
          mockAccountState.deletedUids.push(uid);
          return { deletedFirestoreCollections: true, deletedAuthUser: true };
        },
        redeemQrPass: async ({ passCode }) => {
          mockAccountState.membershipTier = 'elite';
          return { passCode, gymId: 'alba-fitness-hq', membershipTier: 'elite' };
        },
        requestProMembership: async ({ reference }) => {
          mockAccountState.proStatus = 'pending';
          mockAccountState.proReference = reference;
          return { proReference: reference, proStatus: 'pending' };
        },
        cancelMembership: async () => {
          mockAccountState.membershipTier = 'promedio';
          return { membershipTier: 'promedio', subscriptionStatus: 'canceled', keptPeriodEnd: false };
        },
      };

      process.env.NODE_ENV = 'production';
      const app = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        accountAdapterOverride: accountAdapter,
        verifyBearerTokenOverride: async (token) => {
          if (token === 'token-user-1') {
            return {
              uid: 'http_user_1',
              email: 'httpuser@albafitness.com',
              emailVerified: true,
              authTimeSec: 1760000000,
              verifiedVia: 'admin_sdk',
            };
          }
          if (token === 'token-admin') {
            return {
              uid: 'http_admin_1',
              email: 'yersontorrealbayltc@gmail.com',
              emailVerified: true,
              authTimeSec: 1760000000,
              verifiedVia: 'admin_sdk',
            };
          }
          throw new Error('Token inválido.');
        },
      });
      const srv = await new Promise<http.Server>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addr = srv.address();
      if (!addr || typeof addr === 'string') throw new Error('Bad address');
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      process.env.WEBAUTHN_RP_ID = '127.0.0.1';
      process.env.WEBAUTHN_ORIGINS = baseUrl;

      try {
        // Production Express Security Headers
        const healthRes = await fetch(`${baseUrl}/api/health`);
        expect(healthRes.status).toBe(200);
        expect(healthRes.headers.get('content-security-policy')).toBe(PRODUCTION_CSP_HEADER);
        expect(healthRes.headers.get('strict-transport-security')).toBe(
          'max-age=31536000; includeSubDomains'
        );
        expect(healthRes.headers.get('x-frame-options')).toBe('DENY');
        expect(healthRes.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
        expect(healthRes.headers.get('permissions-policy')).toBe(PERMISSIONS_POLICY_HEADER);
        expect(healthRes.headers.get('permissions-policy')).toContain('publickey-credentials-get=(self)');
        expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
        expect(healthRes.headers.get('cache-control')).toBe('no-store');

        const authHeaders = {
          Authorization: 'Bearer token-user-1',
          'Content-Type': 'application/json',
        };

        // When MFA is disabled, requireRecentMfa allows sensitive action
        const noMfaExport = await fetch(`${baseUrl}/api/account/export`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ format: 'csv' }),
        });
        expect(noMfaExport.status).toBe(200);

        // Reject arbitrary bodies on /biometric/register and /biometric/verify
        const bogusRegHttp = await fetch(`${baseUrl}/api/security/mfa/biometric/register`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ credentialIdB64: 'arbitrary-string-123456', deviceLabel: 'Fake' }),
        });
        expect(bogusRegHttp.status).toBe(400);

        const bogusVerifyHttp = await fetch(`${baseUrl}/api/security/mfa/biometric/verify`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({}),
        });
        expect(bogusVerifyHttp.status).toBe(400);

        // Enroll TOTP over HTTP
        const stepNow = Math.floor(Date.now() / 30_000);
        const startTotpRes = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers: authHeaders,
        });
        const startTotpJson = (await startTotpRes.json()) as { otpAuthUri: string };
        const totpSecret = startTotpJson.otpAuthUri.match(/secret=([A-Z2-7]+)/)![1];
        const enrollTotpRes = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/confirm`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ code: computeTotpCodeServer(totpSecret, stepNow) }),
        });
        expect(enrollTotpRes.status).toBe(200);

        // Real WebAuthn HTTP flow
        const bioOptsRes = await fetch(`${baseUrl}/api/security/mfa/biometric/register/options`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ displayName: 'Atleta HTTP' }),
        });
        expect(bioOptsRes.status).toBe(200);
        const bioOptsJson = (await bioOptsRes.json()) as {
          options: { challenge: string; rp: { id: string } };
        };
        const regPayload = device.createRegistrationResponse({
          challenge: bioOptsJson.options.challenge,
          rpIdOverride: bioOptsJson.options.rp.id,
          origin: baseUrl,
        });
        const bioRegRes = await fetch(`${baseUrl}/api/security/mfa/biometric/register`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ response: regPayload, deviceLabel: 'Touch ID HTTP' }),
        });
        expect(bioRegRes.status).toBe(200);

        // Force stale lastVerifiedAtMs (> 5 min ago) -> sensitive endpoints return 403 MFA_REQUIRED
        const staleRecord = records.get('http_user_1')!;
        staleRecord.lastVerifiedAtMs = Date.now() - RECENT_MFA_WINDOW_MS - 1;
        records.set('http_user_1', staleRecord);

        const sensitiveTargets: Array<{ url: string; body: unknown }> = [
          { url: '/api/payments/create-checkout-session', body: {} },
          { url: '/api/creator/payouts/request', body: { destinationLabel: 'paypal' } },
          { url: '/api/creator/payouts/review', body: { payoutId: 'p1', decision: 'in_review' } },
          { url: '/api/admin/monetization/reconcile', body: { creatorId: 'c1' } },
          { url: '/api/admin/monetization/review-alert', body: { alertId: 'a1', decision: 'dismissed' } },
          { url: '/api/membership/change', body: { action: 'request_pro' } },
          { url: '/api/account/export', body: { format: 'json' } },
          { url: '/api/account/delete', body: {} },
          { url: '/api/security/mfa/preferences', body: { requireOnSensitiveActions: false } },
          { url: '/api/security/mfa/biometric/disable', body: {} },
        ];
        for (const target of sensitiveTargets) {
          const r = await fetch(`${baseUrl}${target.url}`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify(target.body),
          });
          expect(r.status).toBe(403);
          const json = (await r.json()) as { code?: string };
          expect(json.code).toBe('MFA_REQUIRED');
        }

        // Exact boundary verification check (lastVerifiedAtMs === now - RECENT_MFA_WINDOW_MS passes; +1ms fails)
        const okRecent = await verifyRecentMfaForUser(
          { uid: 'http_user_1', nowMs: staleRecord.lastVerifiedAtMs! + RECENT_MFA_WINDOW_MS },
          store
        );
        expect(okRecent.allowed).toBe(true);
        const expiredRecent = await verifyRecentMfaForUser(
          { uid: 'http_user_1', nowMs: staleRecord.lastVerifiedAtMs! + RECENT_MFA_WINDOW_MS + 1 },
          store
        );
        expect(expiredRecent.allowed).toBe(false);

        // Re-verify via real WebAuthn assertion over HTTP -> refreshes lastVerifiedAtMs
        const verifyOptsRes = await fetch(`${baseUrl}/api/security/mfa/biometric/verify/options`, {
          method: 'POST',
          headers: authHeaders,
        });
        expect(verifyOptsRes.status).toBe(200);
        const verifyOptsJson = (await verifyOptsRes.json()) as {
          options: { challenge: string; rpId: string };
        };
        const assertPayload = device.createAuthenticationResponse({
          challenge: verifyOptsJson.options.challenge,
          counter: 1,
          rpIdOverride: verifyOptsJson.options.rpId,
          origin: baseUrl,
        });
        const bioVerifyRes = await fetch(`${baseUrl}/api/security/mfa/biometric/verify`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ response: assertPayload }),
        });
        expect(bioVerifyRes.status).toBe(200);
        expect(records.get('http_user_1')?.biometricCounter).toBe(1);

        // Sensitive actions pass middleware when verified recently
        const okMembership = await fetch(`${baseUrl}/api/membership/change`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ action: 'cancel_membership' }),
        });
        expect(okMembership.status).toBe(200);

        const okExport = await fetch(`${baseUrl}/api/account/export`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ format: 'json' }),
        });
        expect(okExport.status).toBe(200);

        // DELETE /api/security/mfa requires TOTP or recovery code and enforces lockout
        const delWithoutCode = await fetch(`${baseUrl}/api/security/mfa`, {
          method: 'DELETE',
          headers: authHeaders,
          body: JSON.stringify({}),
        });
        expect(delWithoutCode.status).toBe(403);

        for (let i = 0; i < 5; i++) {
          const badDel = await fetch(`${baseUrl}/api/security/mfa`, {
            method: 'DELETE',
            headers: authHeaders,
            body: JSON.stringify({ totpCode: '000000' }),
          });
          expect(badDel.status).toBe(400);
        }
        const lockedDel = await fetch(`${baseUrl}/api/security/mfa`, {
          method: 'DELETE',
          headers: authHeaders,
          body: JSON.stringify({ totpCode: computeTotpCodeServer(totpSecret, stepNow + 1) }),
        });
        expect(lockedDel.status).toBe(429);

        const recAfterLock = records.get('http_user_1')!;
        delete recAfterLock.lockedUntilMs;
        recAfterLock.failedAttempts = 0;
        records.set('http_user_1', recAfterLock);

        const okDel = await fetch(`${baseUrl}/api/security/mfa`, {
          method: 'DELETE',
          headers: authHeaders,
          body: JSON.stringify({ totpCode: computeTotpCodeServer(totpSecret, stepNow + 1) }),
        });
        expect(okDel.status).toBe(200);
        expect(records.has('http_user_1')).toBe(false);
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
        process.env.NODE_ENV = prevEnv;
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
        if (prevRpId === undefined) delete process.env.WEBAUTHN_RP_ID;
        else process.env.WEBAUTHN_RP_ID = prevRpId;
        if (prevOrigins === undefined) delete process.env.WEBAUTHN_ORIGINS;
        else process.env.WEBAUTHN_ORIGINS = prevOrigins;
      }
    });

    it('falla cerrado en producción sin credenciales Firebase Admin (sin caída a /tmp)', async () => {
      const prevEnv = process.env.NODE_ENV;
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      const prevPath = process.env.ALBA_MFA_STORE_PATH;
      const forbiddenTmpFile = path.join(os.tmpdir(), `alba-prod-must-not-exist-${Date.now()}.json`);
      process.env.NODE_ENV = 'production';
      process.env.MFA_ENCRYPTION_SECRET = 'alba-prod-fail-closed-test-secret-32c!';
      process.env.ALBA_MFA_STORE_PATH = forbiddenTmpFile;
      setFirebaseAppletConfigOverrideForTests({
        projectId: 'remixed-project-id',
        firestoreDatabaseId: 'remixed-firestore-database-id',
      });
      try {
        expect(isAdminSdkConfigured()).toBe(false);
        expect(() => createDefaultMfaStoreAdapter()).toThrow(/MFA_NOT_CONFIGURED/);
        expect(fs.existsSync(forbiddenTmpFile)).toBe(false);

        const app = await createAlbaApp({
          skipFrontendMiddleware: true,
          verifyBearerTokenOverride: async () => ({
            uid: 'u_prod_noadmin',
            email: 'noadmin@albafitness.com',
            emailVerified: true,
            verifiedVia: 'google_x509_fallback',
          }),
        });
        const srv = await new Promise<http.Server>((resolve) => {
          const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        try {
          const addr = srv.address();
          if (!addr || typeof addr === 'string') throw new Error('Bad address');
          const res = await fetch(`http://127.0.0.1:${addr.port}/api/security/mfa/status`, {
            headers: { Authorization: 'Bearer valid-stub' },
          });
          expect(res.status).toBe(503);
          const sensRes = await fetch(`http://127.0.0.1:${addr.port}/api/account/export`, {
            method: 'POST',
            headers: {
              Authorization: 'Bearer valid-stub',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ format: 'csv' }),
          });
          expect(sensRes.status).toBe(503);
          expect(fs.existsSync(forbiddenTmpFile)).toBe(false);
        } finally {
          await new Promise<void>((resolve) => srv.close(() => resolve()));
        }
      } finally {
        setFirebaseAppletConfigOverrideForTests(undefined);
        if (fs.existsSync(forbiddenTmpFile)) fs.unlinkSync(forbiddenTmpFile);
        process.env.NODE_ENV = prevEnv;
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
        if (prevPath === undefined) delete process.env.ALBA_MFA_STORE_PATH;
        else process.env.ALBA_MFA_STORE_PATH = prevPath;
      }
    });

    it('serializa concurrencia distribuida mediante runTransaction de Firestore (anti-reuso y bloqueo entre instancias simuladas)', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-dist-tx-secret-32-characters!!';
      try {
        const dbMap = new Map<string, PersistedUserMfaRecord>();
        let txQueue: Promise<unknown> = Promise.resolve();
        const txStore: MfaStoreAdapter = {
          get: async (uid) => (dbMap.has(uid) ? structuredClone(dbMap.get(uid)!) : null),
          set: async (uid, rec) => {
            dbMap.set(uid, structuredClone(rec));
          },
          delete: async (uid) => {
            dbMap.delete(uid);
          },
          runTransaction: async <T>(
            fn: (tx: {
              get: (uid: string) => Promise<PersistedUserMfaRecord | null>;
              set: (uid: string, rec: PersistedUserMfaRecord) => Promise<void>;
              delete: (uid: string) => Promise<void>;
            }) => Promise<T>
          ) => {
            const run = txQueue.then(async () => {
              const staged = new Map(dbMap);
              const res = await fn({
                get: async (uid) => {
                  await new Promise((r) => setTimeout(r, 8));
                  return staged.has(uid) ? structuredClone(staged.get(uid)!) : null;
                },
                set: async (uid, rec) => {
                  staged.set(uid, structuredClone(rec));
                },
                delete: async (uid) => {
                  staged.delete(uid);
                },
              });
              dbMap.clear();
              staged.forEach((v, k) => dbMap.set(k, v));
              return res;
            });
            txQueue = run.catch(() => {});
            return run;
          },
        };

        const uid = 'u_dist_tx';
        const step0 = 62_000_000;
        const now0 = step0 * 30_000 + 2_000;
        const start = await startTotpEnrollmentForUser({ uid, email: 'tx@alba.test', nowMs: now0 }, txStore);
        const secret = start.otpAuthUri.match(/secret=([A-Z2-7]+)/)![1];
        await confirmTotpEnrollmentForUser(
          { uid, code: computeTotpCodeServer(secret, step0), nowMs: now0 },
          txStore
        );

        const nextMs = (step0 + 1) * 30_000 + 2_000;
        const code1 = computeTotpCodeServer(secret, step0 + 1);
        const results = await Promise.allSettled([
          verifyTotpForUser({ uid, code: code1, nowMs: nextMs }, txStore),
          verifyTotpForUser({ uid, code: code1, nowMs: nextMs }, txStore),
        ]);
        const fulfilled = results.filter((r) => r.status === 'fulfilled');
        const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect(String(rejected[0].reason)).toContain('MFA_CODE_REPLAYED');
        expect(getActiveMfaUserLockCount()).toBe(0);
      } finally {
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });
  });

  describe('Gemini Service Validation, Persistent Quota & Secret Redaction', () => {
    it('redacta claves secretas y tokens en errores', () => {
      const msg = sanitizeSecretFreeError(
        new Error('Request failed for key AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz12345 with Bearer abcdef.12345')
      );
      expect(msg).not.toContain('AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz12345');
      expect(msg).not.toContain('abcdef.12345');
      expect(msg).toContain('[REDACTED_KEY]');
    });

    it('valida y normaliza payloads JSON de Gemini', () => {
      const valid = validateAndNormalizeGeminiFoodPayload(
        JSON.stringify({
          dishTitle: 'Pollo con arroz',
          notes: 'Plato balanceado',
          items: [
            {
              name: 'Pechuga asada',
              searchQuery: 'chicken breast grilled',
              estimatedGrams: 180,
              confidence: 'alta',
              caloriesKcal: 295,
              proteinG: 55,
              carbsG: 0,
              fatG: 6.5,
              fiberG: 0,
              sodiumMg: 140,
              sugarsG: 0,
            },
          ],
        })
      );
      expect(valid.dishTitle).toBe('Pollo con arroz');
      expect(valid.items[0].estimatedGrams).toBe(180);
      expect(() => validateAndNormalizeGeminiFoodPayload('no-es-json')).toThrow();
      expect(() => parseGeminiJsonPayload('', 'coach_chat')).toThrow(/GEMINI_INVALID_JSON/);
      expect(() => parseGeminiJsonPayload('texto sin json', 'coach_plan')).toThrow(/GEMINI_INVALID_JSON/);
      expect(parseGeminiJsonPayload<{ answer: string }>('{"answer":"ok"}', 'coach_chat').answer).toBe('ok');
    });

    it('persiste cuota diaria en disco con permisos 0700/0600, limpia mutex sin fugas y aplica límite por minuto por usuario', async () => {
      const tmpQuotaDir = path.join(os.tmpdir(), `alba-quota-dir-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      const tmpQuotaPath = path.join(tmpQuotaDir, 'ai-quotas.json');
      process.env.ALBA_QUOTA_STORE_PATH = tmpQuotaPath;

      try {
        const uid = `rate_test_${Date.now()}`;
        const fixedTs = 1_700_000_000_000;
        // Run concurrent quota updates to prove serialization + queuedTail cleanup
        await Promise.all([
          consumeUserAiQuota(uid, fixedTs),
          consumeUserAiQuota(uid, fixedTs),
          consumeUserAiQuota(uid, fixedTs),
        ]);
        for (let i = 0; i < 3; i++) {
          await consumeUserAiQuota(uid, fixedTs);
        }
        await expect(consumeUserAiQuota(uid, fixedTs)).rejects.toThrow(/RATE_LIMIT_MINUTE/);
        expect(getActiveUserLockCount()).toBe(0);

        const persisted = await getUserAiQuotaStatus(uid, fixedTs);
        expect(persisted.dailyUsed).toBe(6);
        expect(persisted.remainingToday).toBe(34);
        expect(fs.existsSync(tmpQuotaPath)).toBe(true);
        if (process.platform !== 'win32') {
          expect(fs.statSync(tmpQuotaDir).mode & 0o777).toBe(0o700);
          expect(fs.statSync(tmpQuotaPath).mode & 0o777).toBe(0o600);
        }
      } finally {
        fs.rmSync(tmpQuotaDir, { recursive: true, force: true });
      }
    });

    it('planTrainingProgramWithGemini y chatWithAlbaIntelligence fallan de forma segura sin GEMINI_API_KEY y validan prompts vacíos', async () => {
      await expect(
        planTrainingProgramWithGemini({
          uid: 'u-test-no-key',
          goalText: 'Quiero rutina de hipertrofia 4 días en gimnasio',
          conversationHistory: [],
          knownContext: {},
        })
      ).rejects.toThrow(/GEMINI_NOT_CONFIGURED/);

      await expect(
        chatWithAlbaIntelligence({
          uid: 'u-test-no-key',
          message: '¿Cómo progreso mis dominadas?',
          conversationHistory: [],
          context: {
            attendanceCount: 2,
            recentSessionDates: [],
            weeklyTargetDays: 4,
            liftLogsCount: 1,
            topLifts: [],
            routinesCount: 1,
            routineNames: ['Push'],
            bodyWeightsCount: 0,
            latestBodyWeightKg: null,
            nutritionLogsCount: 0,
            avgDailyCaloriesKcal: null,
          },
        })
      ).rejects.toThrow(/GEMINI_NOT_CONFIGURED/);

      process.env.GEMINI_API_KEY = 'fake-valid-looking-key-for-validation-check';
      await expect(
        planTrainingProgramWithGemini({
          uid: 'u-test-short',
          goalText: 'hi',
          conversationHistory: [],
          knownContext: {},
        })
      ).rejects.toThrow(/INVALID_QUESTION/);
      await expect(
        chatWithAlbaIntelligence({
          uid: 'u-test-short',
          message: 'ok',
          conversationHistory: [],
          context: {
            attendanceCount: 0,
            recentSessionDates: [],
            weeklyTargetDays: 3,
            liftLogsCount: 0,
            topLifts: [],
            routinesCount: 0,
            routineNames: [],
            bodyWeightsCount: 0,
            latestBodyWeightKg: null,
            nutritionLogsCount: 0,
            avgDailyCaloriesKcal: null,
          },
        })
      ).rejects.toThrow(/INVALID_QUESTION/);
    });
  });

  describe('Monetización 80/20 Creadores vs 100% Alba, Antifraude sin auto-ban y Retiros $10+', () => {
    it('separa 100% Alba en anuncios generales, $0 en orgánicas, y 80/20 en anuncios válidos sobre videos', async () => {
      const { monetizationStore, db } = createInMemoryStore({
        communityPosts: {
          vid1: {
            authorId: 'creator1',
            mediaType: 'video',
            content: 'Técnica sentadilla profunda',
          },
        },
        gymSettings: {
          monetization: { minPayoutUsd: 10, platformCommissionPct: 20 },
        },
      });

      const baseMs = 1_750_000_000_000;

      // 1. Platform general ad -> 100% Alba, $0 creator
      const platRes = await recordMonetizationAdEvent(monetizationStore, {
        viewerUid: 'viewerA',
        adSlot: 'platform_ad',
        eventType: 'ad_impression',
        estimatedGrossUsd: 0.05,
        nowMs: baseMs,
      });
      expect(platRes.creatorNetEstimatedUsd).toBe(0);
      expect(platRes.platformGrossEstimatedUsd).toBe(0.05);

      // 2. Creator video organic view -> $0 creator
      const orgRes = await recordMonetizationAdEvent(monetizationStore, {
        viewerUid: 'viewerA',
        adSlot: 'creator_video_ad',
        eventType: 'organic_view',
        postId: 'vid1',
        creatorId: 'creator1',
        durationWatchedSec: 20,
        nowMs: baseMs + 1000,
      });
      expect(orgRes.creatorNetEstimatedUsd).toBe(0);
      expect(orgRes.status).toBe('organic_only');

      // 3. Creator video completed ad -> 80/20 estimated pending
      const validAdRes = await recordMonetizationAdEvent(monetizationStore, {
        viewerUid: 'viewerA',
        adSlot: 'creator_video_ad',
        eventType: 'ad_completed',
        postId: 'vid1',
        creatorId: 'creator1',
        durationWatchedSec: 15,
        estimatedGrossUsd: 15,
        nowMs: baseMs + 2000,
      });
      // Clamped max gross per ad event is 0.05 -> 80% of 0.05 = 0.04, 20% = 0.01
      expect(validAdRes.creatorNetEstimatedUsd).toBe(0.04);

      // 4. Self-ad-view from creator triggers fraud alert WITHOUT banning creator
      const selfAdRes = await recordMonetizationAdEvent(monetizationStore, {
        viewerUid: 'creator1',
        adSlot: 'creator_video_ad',
        eventType: 'ad_completed',
        postId: 'vid1',
        creatorId: 'creator1',
        durationWatchedSec: 12,
        estimatedGrossUsd: 0.05,
        nowMs: baseMs + 4000,
      });
      expect(selfAdRes.fraudFlagged).toBe(true);
      expect(selfAdRes.creatorNetEstimatedUsd).toBe(0);
      expect(db.get('users')?.get('creator1')?.banned).toBeUndefined();

      // Verify dashboard separates estimatedPendingUsd vs confirmedAvailableUsd & blocks <$10 payout
      const dashBefore = await getCreatorDashboardStats(monetizationStore, {
        creatorId: 'creator1',
        period: 'this_month',
        nowMs: baseMs + 5000,
      });
      expect(dashBefore.balances.estimatedPendingUsd).toBe(0.04);
      expect(dashBefore.balances.confirmedAvailableUsd).toBe(0);
      expect(dashBefore.balances.canRequestPayout).toBe(false);

      await expect(
        requestCreatorPayout(monetizationStore, {
          creatorId: 'creator1',
          method: 'paypal',
          destinationLabel: 'paypal@creator.com',
        })
      ).rejects.toThrow(/INSUFFICIENT_CONFIRMED_BALANCE/);

      // Accumulate 279 additional valid distinct viewer ads ($0.04 net each -> 280 * $0.04 = $11.20)
      // Space timestamps by 12s so normal distinct-viewer traffic stays below burst fraud threshold
      for (let i = 0; i < 279; i++) {
        await recordMonetizationAdEvent(monetizationStore, {
          viewerUid: `viewer_${i}`,
          adSlot: 'creator_video_ad',
          eventType: 'ad_completed',
          postId: 'vid1',
          creatorId: 'creator1',
          durationWatchedSec: 14,
          estimatedGrossUsd: 0.05,
          nowMs: baseMs + 120_000 + i * 12_000,
        });
      }

      const reconciled = await reconcileCreatorImpressions(monetizationStore, {
        creatorId: 'creator1',
        adminEmail: 'yersontorrealbayltc@gmail.com',
        nowMs: baseMs + 4_000_000,
      });
      expect(reconciled.reconciledCount).toBe(280); // 1 initial + 279 loop
      expect(reconciled.creatorNetConfirmedUsd).toBeCloseTo(11.2, 2);

      // Admin overview isolates platform ads ($0.05) vs creator video pool
      const adminOverview = await getAdminMonetizationOverview(monetizationStore);
      expect(adminOverview.platformAdRevenueUsd).toBeCloseTo(0.05, 4);
      expect(adminOverview.creatorNetUsd).toBeCloseTo(11.2, 2);
      expect(adminOverview.albaCommissionFromCreatorsUsd).toBeCloseTo(2.8, 2);
      expect(adminOverview.fraudAlerts.length).toBeGreaterThanOrEqual(1);

      // Review fraud alert manually
      const alertId = String(adminOverview.fraudAlerts[0].id || '');
      const alertReviewed = await reviewFraudAlert(monetizationStore, {
        alertId,
        decision: 'confirmed_fraud',
        adminEmail: 'yersontorrealbayltc@gmail.com',
      });
      expect(alertReviewed.status).toBe('confirmed_fraud');

      // Request $10+ payout -> succeeds & locks reserved balance, second overdraw fails
      const payRes = await requestCreatorPayout(monetizationStore, {
        creatorId: 'creator1',
        method: 'paypal',
        destinationLabel: 'PayPal creator@alba.com',
        requestedAmountUsd: 10.5,
        idempotencyKey: 'pay_test_1',
        nowMs: baseMs + 4_005_000,
      });
      expect(payRes.amountUsd).toBe(10.5);
      expect(payRes.status).toBe('pending_review');

      await expect(
        requestCreatorPayout(monetizationStore, {
          creatorId: 'creator1',
          method: 'paypal',
          destinationLabel: 'PayPal creator@alba.com',
          requestedAmountUsd: 10,
          idempotencyKey: 'pay_test_2',
        })
      ).rejects.toThrow(/INSUFFICIENT_CONFIRMED_BALANCE/);

      // Rejecting payout restores confirmedAvailableUsd atomically
      const rejected = await reviewCreatorPayout(monetizationStore, {
        payoutId: 'pay_test_1',
        adminEmail: 'yersontorrealbayltc@gmail.com',
        decision: 'rejected',
        adminNote: 'Verificación adicional requerida',
      });
      expect(rejected.status).toBe('rejected');
      const dashRestored = await getCreatorDashboardStats(monetizationStore, {
        creatorId: 'creator1',
        period: 'this_month',
        nowMs: baseMs + 4_010_000,
      });
      expect(dashRestored.balances.confirmedAvailableUsd).toBeCloseTo(11.2, 2);
      expect(dashRestored.balances.reservedForPayoutUsd).toBe(0);
    });
  });

  describe('Cálculos Nutricionales, Plausibilidad & Reparto Legacy', () => {
    it('rechaza o advierte inconsistencias crudo/cocido y macros improbables en scanner', () => {
      const rawRice: VerifiedFoodCandidate = {
        id: 'off-1',
        name: 'White rice raw dry grain',
        source: 'open_food_facts',
        per100g: {
          caloriesKcal: 365,
          proteinG: 7.1,
          carbsG: 80,
          fatG: 0.7,
          fiberG: 1.3,
          sodiumMg: 5,
          sugarsG: 0.1,
        },
      };
      const check = scoreNutritionCandidate(
        {
          name: 'Arroz blanco cocido',
          searchQuery: 'cooked white rice',
          estimatedGrams: 150,
          visualEstimate: {
            caloriesKcal: 130,
            proteinG: 2.7,
            carbsG: 28,
            fatG: 0.3,
            fiberG: 0.4,
            sodiumMg: 1,
            sugarsG: 0,
          },
        },
        rawRice
      );
      expect(check.plausible).toBe(false);
      expect(check.plausibilityWarning).toBeTruthy();

      const scaled = scalePer100gMacros(rawRice.per100g, 50);
      expect(scaled.carbsG).toBe(40);
    });

    it('escala macronutrientes por gramos y suma totales diarios con precisión', () => {
      const scaled = scaleNutritionByGrams(
        {
          caloriesKcal: 165,
          proteinG: 31,
          carbsG: 0,
          fatG: 3.6,
          fiberG: 0,
          sodiumMg: 74,
          sugarsG: 0,
        },
        150
      );
      expect(scaled.caloriesKcal).toBe(248);
      expect(scaled.proteinG).toBe(46.5);

      const daily = computeDailyNutritionTotals([
        {
          totalCalories: 248,
          totalProteinG: 46.5,
          totalCarbsG: 0,
          totalFatG: 5.4,
          totalFiberG: 0,
          totalSodiumMg: 111,
          totalSugarsG: 0,
        },
        {
          totalCalories: 350,
          totalProteinG: 12,
          totalCarbsG: 58,
          totalFatG: 7,
          totalFiberG: 8.5,
          totalSodiumMg: 210,
          totalSugarsG: 4.5,
        },
      ]);
      expect(daily.caloriesKcal).toBe(598);
      expect(daily.fiberG).toBe(8.5);
    });

    it('calcula correctamente el reparto 80% creador / 20% plataforma', () => {
      const resolved = resolveEffectiveMonetization({
        platformCommissionPct: 20,
        creatorGrossUsdPerBlock: 1.5,
      });
      const split = computeBlockSettlementBreakdown(resolved);
      expect(split.grossUsd).toBe(1.5);
      expect(split.commissionUsd).toBe(0.3);
      expect(split.netCreatorUsd).toBe(1.2);
    });
  });

  describe('Alba Intelligence — Cambio de tema y consultas libres multidisciplica', () => {
    it('detecta cambio de tema de rutina a nutrición y genera confirmación sin bloqueo', () => {
      const shift = evaluateTopicShift({
        message: '¿Cuántas calorías y proteína necesito para definir?',
        previousTopicId: 'routine_adjustment',
        pausedTopicIds: [],
      });
      expect(shift.topicId).toBe('nutrition');
      expect(shift.topicShift?.previousTopicId).toBe('routine_adjustment');
      expect(shift.topicShift?.confirmationPrompt).toContain('Ajuste o cambio de rutina');

      const snapshot = buildMultiDisciplineKnowledgeSnapshot({
        message: '¿Cómo empiezo Muscle-Up si nunca hice calistenia?',
        topicId: 'calisthenics',
        routineDisciplines: ['hypertrophy'],
        attendanceCount: 4,
      });
      expect(snapshot.guidanceMode).toBe('exploratory');
      expect(snapshot.prerequisiteNote?.toLowerCase()).toContain('muscle');
    });

    it('askAlbaIntelligenceCoach mantiene paridad fail-closed con chatWithAlbaIntelligence', async () => {
      await expect(
        askAlbaIntelligenceCoach({
          uid: 'u-legacy-no-key',
          question: '¿El ibuprofeno afecta la hipertrofia?',
          context: {
            attendanceCount: 0,
            recentSessionDates: [],
            weeklyTargetDays: 4,
            liftLogsCount: 0,
            topLifts: [],
            routinesCount: 0,
            routineNames: [],
            bodyWeightsCount: 0,
            nutritionLogsCount: 0,
          },
        })
      ).rejects.toThrow(/GEMINI_NOT_CONFIGURED/);

      await expect(
        askAlbaIntelligenceCoach({
          uid: 'u-legacy-short',
          question: 'hi',
          context: {
            attendanceCount: 0,
            recentSessionDates: [],
            weeklyTargetDays: 4,
            liftLogsCount: 0,
            topLifts: [],
            routinesCount: 0,
            routineNames: [],
            bodyWeightsCount: 0,
            nutritionLogsCount: 0,
          },
        })
      ).rejects.toThrow(/INVALID_QUESTION/);
    });
  });

  describe('Fuentes Científicas Verificadas, Anti-SSRF PubMed y Grounding Web', () => {
    it('bloquea URLs inseguras o locales (SSRF) y permite solo HTTPS públicos', () => {
      expect(sanitizeExternalHttpUrl('https://pubmed.ncbi.nlm.nih.gov/12345678/')).toBe(
        'https://pubmed.ncbi.nlm.nih.gov/12345678/'
      );
      expect(sanitizeExternalHttpUrl('http://pubmed.ncbi.nlm.nih.gov/12345678/')).toBeNull();
      expect(sanitizeExternalHttpUrl('https://localhost:3000/secret')).toBeNull();
      expect(sanitizeExternalHttpUrl('https://127.0.0.1/admin')).toBeNull();
      expect(sanitizeExternalHttpUrl('https://192.168.1.50/router')).toBeNull();
      expect(sanitizeExternalHttpUrl('https://169.254.169.254/latest/meta-data')).toBeNull();
    });

    it('traduce términos biomédicos específicos a consultas PubMed en inglés y parsea eSummary/grounding', async () => {
      const kw = extractEnglishScientificKeywords(
        '¿Tomar ibuprofeno tras entrenar frena la hipertrofia?'
      );
      expect(kw).toContain('ibuprofen NSAIDs');
      expect(kw).toContain('muscle hypertrophy');

      const query = buildSafePubMedQuery(
        '¿Tomar ibuprofeno tras entrenar frena la hipertrofia?',
        'hypertrophy'
      );
      expect(query).toContain('ibuprofen');
      expect(query).toContain('hypertrophy');

      const parsed = parsePubMedSummaryResponse(['34567890'], {
        result: {
          '34567890': {
            uid: '34567890',
            title: '<b>Ibuprofen</b> and muscle hypertrophy adaptation',
            source: 'Sports Med',
            pubdate: '2023 May 10',
          },
        },
      });
      expect(parsed).toHaveLength(1);
      expect(parsed[0].url).toBe('https://pubmed.ncbi.nlm.nih.gov/34567890/');
      expect(parsed[0].year).toBe('2023');

      const webSources = extractVerifiedGeminiGroundingSources({
        candidates: [
          {
            groundingMetadata: {
              groundingChunks: [
                { web: { uri: 'http://insecure.example.com', title: 'Bad HTTP' } },
                { web: { uri: 'https://www.who.int/news-room/fact-sheets', title: 'WHO Guidance' } },
              ],
            },
          },
        ],
      });
      expect(webSources).toHaveLength(1);
      expect(webSources[0].url).toBe('https://www.who.int/news-room/fact-sheets');

      process.env.ALBA_DISABLE_EXTERNAL_LOOKUP = '1';
      try {
        const offlineFallback = await searchPubMedSafely('Tendinopatía', 'injuries_rehab');
        expect(offlineFallback.length).toBeGreaterThanOrEqual(2);
        expect(offlineFallback.every((s) => s.url.startsWith('https://'))).toBe(true);
      } finally {
        delete process.env.ALBA_DISABLE_EXTERNAL_LOOKUP;
      }
    });
  });

  describe('Fase 1-3: Seguridad de endpoints dev-eval, Auth/Cuotas y Diagnóstico de Modelo Gemini', () => {
    async function withTestServer(
      envOverrides: Record<string, string | undefined>,
      fn: (baseUrl: string) => Promise<void>
    ) {
      const saved: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(envOverrides)) {
        saved[k] = process.env[k];
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      const app = await createAlbaApp({ skipFrontendMiddleware: true });
      const server = await new Promise<http.Server>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      try {
        const addr = server.address();
        if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
        await fn(`http://127.0.0.1:${addr.port}`);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        for (const [k, v] of Object.entries(saved)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }
    }

    it('desactiva /api/dev-eval/* por defecto cuando falta ALBA_ENABLE_LOCAL_DEV_EVAL', async () => {
      expect(isLocalDevEvalEnabled({ NODE_ENV: 'development' })).toBe(false);
      expect(
        isLocalDevEvalEnabled({ NODE_ENV: 'development', ALBA_ENABLE_LOCAL_DEV_EVAL: 'false' })
      ).toBe(false);

      await withTestServer(
        { NODE_ENV: 'development', ALBA_ENABLE_LOCAL_DEV_EVAL: undefined },
        async (baseUrl) => {
          const r1 = await fetch(`${baseUrl}/api/dev-eval/verify-connection`, { method: 'POST' });
          const r2 = await fetch(`${baseUrl}/api/dev-eval/coach-chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: 'hola' }),
          });
          expect(r1.status).toBe(404);
          expect(r2.status).toBe(404);
          expect(fs.existsSync(path.join(os.tmpdir(), 'alba-dev-eval-token'))).toBe(false);
        }
      );
    });

    it('bloquea /api/dev-eval/* en producción aunque ALBA_ENABLE_LOCAL_DEV_EVAL=true', async () => {
      expect(
        isLocalDevEvalEnabled({ NODE_ENV: 'production', ALBA_ENABLE_LOCAL_DEV_EVAL: 'true' })
      ).toBe(false);

      await withTestServer(
        { NODE_ENV: 'production', ALBA_ENABLE_LOCAL_DEV_EVAL: 'true' },
        async (baseUrl) => {
          const r1 = await fetch(`${baseUrl}/api/dev-eval/verify-connection`, { method: 'POST' });
          const r2 = await fetch(`${baseUrl}/api/dev-eval/coach-chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: 'hola' }),
          });
          expect(r1.status).toBe(404);
          expect(r2.status).toBe(404);
          expect(fs.existsSync(path.join(os.tmpdir(), 'alba-dev-eval-token'))).toBe(false);
        }
      );
    });

    it('no confía solo en x-forwarded-for, rechaza proxies/host externo/token inválido y limpia token al desactivarse', async () => {
      // Direct unit check on isStrictLoopbackLocalRequest for proxy headers, non-loopback IP, and external host
      expect(
        isStrictLoopbackLocalRequest({
          headers: { host: '127.0.0.1:3000' },
          socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
        } as unknown as Parameters<typeof isStrictLoopbackLocalRequest>[0])
      ).toBe(true);

      expect(
        isStrictLoopbackLocalRequest({
          headers: { host: '127.0.0.1:3000', 'x-real-ip': '203.0.113.5' },
          socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
        } as unknown as Parameters<typeof isStrictLoopbackLocalRequest>[0])
      ).toBe(false);

      expect(
        isStrictLoopbackLocalRequest({
          headers: { host: 'ais-dev.run.app' },
          socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
        } as unknown as Parameters<typeof isStrictLoopbackLocalRequest>[0])
      ).toBe(false);

      expect(
        isStrictLoopbackLocalRequest({
          headers: { host: '127.0.0.1:3000' },
          socket: { remoteAddress: '10.0.0.15', localAddress: '127.0.0.1' },
        } as unknown as Parameters<typeof isStrictLoopbackLocalRequest>[0])
      ).toBe(false);

      const tokenPath = path.join(os.tmpdir(), 'alba-dev-eval-token');
      await withTestServer(
        { NODE_ENV: 'development', ALBA_ENABLE_LOCAL_DEV_EVAL: 'true' },
        async (baseUrl) => {
          expect(fs.existsSync(tokenPath)).toBe(true);
          const parsed = JSON.parse(fs.readFileSync(tokenPath, 'utf8')) as { token: string };

          // Missing token -> 401
          const noTok = await fetch(`${baseUrl}/api/dev-eval/verify-connection`, { method: 'POST' });
          expect(noTok.status).toBe(401);

          // Valid token + proxy header (forwarded / x-real-ip / x-forwarded-for) -> 403
          const proxyBypass = await fetch(`${baseUrl}/api/dev-eval/verify-connection`, {
            method: 'POST',
            headers: {
              'x-alba-dev-eval-token': parsed.token,
              'x-real-ip': '198.51.100.1',
            },
          });
          expect(proxyBypass.status).toBe(403);
        }
      );

      // Re-mounting with dev-eval disabled removes leftover token file
      await withTestServer(
        { NODE_ENV: 'development', ALBA_ENABLE_LOCAL_DEV_EVAL: undefined },
        async () => {
          expect(fs.existsSync(tokenPath)).toBe(false);
        }
      );
    });

    it('protege rutas públicas /api/ai/* contra omisión de autenticación/cuotas y nunca filtra secretos', async () => {
      await withTestServer(
        {
          NODE_ENV: 'production',
          GEMINI_API_KEY: 'AIzaSyFakeSecretValueNeverExpose12345678',
          MFA_ENCRYPTION_SECRET: 'super-secret-mfa-key-never-return-client',
        },
        async (baseUrl) => {
          const healthRes = await fetch(`${baseUrl}/api/health`);
          const healthBody = await healthRes.text();
          expect(healthRes.status).toBe(200);
          expect(healthBody).not.toContain('AIzaSyFakeSecretValueNeverExpose12345678');
          expect(healthBody).not.toContain('super-secret-mfa-key-never-return-client');

          const unauthChat = await fetch(`${baseUrl}/api/ai/coach-chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: 'Consulta de prueba',
              evalOptions: { skipUserRateLimit: true },
            }),
          });
          expect(unauthChat.status).toBe(401);

          const unauthVerify = await fetch(`${baseUrl}/api/ai/verify-connection`, {
            method: 'POST',
            headers: { Authorization: 'Bearer fake.jwt.token' },
          });
          expect(unauthVerify.status).toBe(401);
        }
      );
    });

    it('separa errores de auth, cuota, disponibilidad y timeout y mantiene desactivado el cambio automático de modelo', async () => {
      expect(GEMINI_AUTO_FALLBACK_ENABLED).toBe(false);
      expect(GEMINI_MODELS.COACH).toBe('gemini-4-hydrogen');

      expect(classifyGeminiError(new Error('403 PERMISSION_DENIED API key not valid')).category).toBe(
        'auth'
      );
      expect(classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED quota exceeded')).category).toBe(
        'quota'
      );
      expect(classifyGeminiError(new Error('503 UNAVAILABLE high demand')).category).toBe(
        'unavailable'
      );
      expect(classifyGeminiError(new Error('Tiempo de espera agotado consultando Gemini.')).category).toBe(
        'timeout'
      );
      expect(classifyGeminiError(new Error('404 NOT_FOUND models/x')).category).toBe(
        'model_not_found'
      );
      expect(classifyGeminiError(new Error('400 INVALID_ARGUMENT malformed schema')).category).toBe(
        'bad_request'
      );
      expect(classifyGeminiError(new Error('Unexpected upstream trace id=1404')).category).toBe(
        'unknown'
      );

      const noKeyStatus = await verifyGeminiConnection();
      expect(noKeyStatus.configured).toBe(false);
      expect(noKeyStatus.model).toBe('gemini-4-hydrogen');
      expect(noKeyStatus.modelSwitched).toBe(false);
      expect(noKeyStatus.fallbackEnabled).toBe(false);
      expect(noKeyStatus.errorCategory).toBe('not_configured');
    });

    it('diagnoseGeminiModelSetup reporta structuredJsonSupported="not_tested" ante 503/omisión y distingue generación vs compatibilidad JSON', async () => {
      const mockCatalog = async () => ({
        configured: true,
        ok: true,
        models: [
          {
            id: 'gemini-4-hydrogen',
            rawName: 'models/gemini-4-hydrogen',
            displayName: 'Gemini 4 Hydrogen',
            supportedActions: ['generateContent'],
            supportsGenerateContent: true,
          },
        ],
      });

      // 1. HTTP 503 UNAVAILABLE must NOT mark JSON as incompatible
      const diag503 = await diagnoseGeminiModelSetup({
        runLiveProbe: true,
        deps: {
          isConfigured: () => true,
          listModels: mockCatalog,
          runJsonProbe: async () => {
            throw new Error('503 UNAVAILABLE: This model is currently experiencing high demand.');
          },
        },
      });
      expect(diag503.configuredModel).toBe('gemini-4-hydrogen');
      expect(diag503.modelSwitched).toBe(false);
      expect(diag503.capabilities).toEqual({
        modelListed: true,
        generateContentDeclared: true,
        generateContentTested: true,
        generateContentSucceeded: false,
        structuredJsonTested: false,
        structuredJsonSupported: 'not_tested',
      });
      expect(diag503.liveProbe.errorCategory).toBe('unavailable');
      expect(diag503.liveProbe.structuredJsonSupported).toBe('not_tested');

      // 2. Omitted live probe marks generation and JSON as not tested
      const diagSkipped = await diagnoseGeminiModelSetup({
        runLiveProbe: false,
        deps: {
          isConfigured: () => true,
          listModels: mockCatalog,
        },
      });
      expect(diagSkipped.capabilities).toEqual({
        modelListed: true,
        generateContentDeclared: true,
        generateContentTested: false,
        generateContentSucceeded: false,
        structuredJsonTested: false,
        structuredJsonSupported: 'not_tested',
      });

      // 3. Successful generation + valid JSON proves structuredJsonSupported === 'supported'
      const diagOk = await diagnoseGeminiModelSetup({
        runLiveProbe: true,
        deps: {
          isConfigured: () => true,
          listModels: mockCatalog,
          runJsonProbe: async () => ({ text: '{"ok": true}' }),
        },
      });
      expect(diagOk.capabilities).toEqual({
        modelListed: true,
        generateContentDeclared: true,
        generateContentTested: true,
        generateContentSucceeded: true,
        structuredJsonTested: true,
        structuredJsonSupported: 'supported',
      });
      expect(diagOk.liveProbe.connected).toBe(true);

      // 4. Successful generation + invalid non-JSON text marks structuredJsonSupported === 'incompatible'
      const diagBadJson = await diagnoseGeminiModelSetup({
        runLiveProbe: true,
        deps: {
          isConfigured: () => true,
          listModels: mockCatalog,
          runJsonProbe: async () => ({ text: 'Respuesta en texto plano no JSON' }),
        },
      });
      expect(diagBadJson.capabilities).toEqual({
        modelListed: true,
        generateContentDeclared: true,
        generateContentTested: true,
        generateContentSucceeded: true,
        structuredJsonTested: true,
        structuredJsonSupported: 'incompatible',
      });
      expect(diagBadJson.liveProbe.connected).toBe(false);
    });

    it('el script start de package.json establece NODE_ENV=production de forma portable', () => {
      const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')) as {
        scripts?: { start?: string };
      };
      expect(pkg.scripts?.start).toContain("NODE_ENV='production'");
    });
  });

  describe('Fase 1.6: Endurecimiento de Export, Delete, Membresía, WebAuthn Estático, Sesión MFA, Scrypt y CSP WASM', () => {
    it('1a/1b/1c: export, delete y membership/change ejecutan operaciones autoritativas en servidor y devuelven 503 sin Admin SDK', async () => {
      const prevEnv = process.env.NODE_ENV;
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-fase16-account-secret-32-chars!!';

      const { store, records } = createStrictNoUndefinedMfaStore();
      const redeemedPasses = new Set<string>();
      const validPasses = new Map<string, { gymId: string; active: boolean }>([
        ['ALBA_ELITE_PASS_2026', { gymId: 'gym-norte', active: true }],
      ]);
      const usersDb = new Map<string, { membershipTier: 'promedio' | 'pro' | 'elite'; proStatus: string; proReference?: string }>([
        ['u_acct_1', { membershipTier: 'promedio', proStatus: 'none' }],
      ]);
      const deletedLog: string[] = [];

      const adapter: AccountServiceAdapter = {
        readExportData: async (uid) => {
          const u = usersDb.get(uid);
          if (!u) return null;
          return {
            profile: {
              uid,
              displayName: 'Atleta Autoritativo',
              goal: 'strength',
              level: 'advanced',
              weeklyTargetDays: 5,
              inactivityThresholdDays: 3,
              notificationsEnabled: true,
              reminderHour: '07:00',
              lastAttendanceDate: '2026-12-01',
              membershipTier: u.membershipTier,
            },
            logs: [
              {
                id: '2026-12-01',
                userId: uid,
                dateKey: '2026-12-01',
                routineName: 'Pierna Pesada',
                durationMinutes: 65,
                feeling: 'exigente',
              },
            ],
            weights: [{ id: '2026-12-01', userId: uid, dateKey: '2026-12-01', weightKg: 81.5 }],
            liftLogs: [
              {
                id: 'lift1',
                userId: uid,
                exerciseName: 'Sentadilla',
                muscleGroup: 'Piernas',
                weightKg: 140,
                sets: 4,
                reps: 5,
                dateKey: '2026-12-01',
              },
            ],
            routines: [],
          };
        },
        deleteAccountDataAndAuth: async (uid) => {
          usersDb.delete(uid);
          deletedLog.push(uid);
          return { deletedFirestoreCollections: true, deletedAuthUser: true };
        },
        redeemQrPass: async ({ uid, passCode }) => {
          const pass = validPasses.get(passCode);
          if (!pass) throw new Error('NOT_FOUND: Pase QR inexistente.');
          if (!pass.active || redeemedPasses.has(passCode)) {
            throw new Error('CONFLICT: Pase QR ya utilizado.');
          }
          redeemedPasses.add(passCode);
          pass.active = false;
          usersDb.set(uid, { membershipTier: 'elite', proStatus: 'none' });
          return { passCode, gymId: pass.gymId, membershipTier: 'elite' };
        },
        requestProMembership: async ({ uid, reference }) => {
          const current = usersDb.get(uid);
          if (!current) throw new Error('ACCOUNT_NOT_FOUND: No existe usuario.');
          usersDb.set(uid, { membershipTier: 'promedio', proStatus: 'pending', proReference: reference });
          return { proReference: reference, proStatus: 'pending' };
        },
        cancelMembership: async ({ uid, keepAccessUntilPeriodEnd }) => {
          usersDb.set(uid, { membershipTier: 'promedio', proStatus: 'none' });
          return {
            membershipTier: 'promedio',
            subscriptionStatus: 'canceled',
            keptPeriodEnd: Boolean(keepAccessUntilPeriodEnd && false),
          };
        },
      };

      const app = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        accountAdapterOverride: adapter,
        verifyBearerTokenOverride: async () => ({
          uid: 'u_acct_1',
          email: 'acct1@albafitness.com',
          emailVerified: true,
          authTimeSec: 1760000100,
          verifiedVia: 'admin_sdk',
        }),
      });
      const srv = await new Promise<http.Server>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addr = srv.address();
      if (!addr || typeof addr === 'string') throw new Error('Bad address');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      // Also create an app WITHOUT accountAdapterOverride (and no live Admin SDK in test) to verify 503 fail-closed
      const appNoAdmin = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        verifyBearerTokenOverride: async () => ({
          uid: 'u_acct_1',
          email: 'acct1@albafitness.com',
          emailVerified: true,
          authTimeSec: 1760000100,
          verifiedVia: 'admin_sdk',
        }),
      });
      const srvNoAdmin = await new Promise<http.Server>((resolve) => {
        const s = appNoAdmin.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addrNoAdmin = srvNoAdmin.address();
      if (!addrNoAdmin || typeof addrNoAdmin === 'string') throw new Error('Bad address');
      const baseUrlNoAdmin = `http://127.0.0.1:${addrNoAdmin.port}`;

      try {
        const headers = { Authorization: 'Bearer tok', 'Content-Type': 'application/json' };

        // 1a: Server generates CSV and JSON directly
        const csvRes = await fetch(`${baseUrl}/api/account/export`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ format: 'csv' }),
        });
        expect(csvRes.status).toBe(200);
        const csvJson = (await csvRes.json()) as {
          ok: boolean;
          format: string;
          filename: string;
          mimeType: string;
          content: string;
        };
        expect(csvJson.ok).toBe(true);
        expect(csvJson.format).toBe('csv');
        expect(csvJson.mimeType).toContain('text/csv');
        expect(csvJson.content).toContain('Pierna Pesada');
        expect(csvJson.content).toContain('Sentadilla');

        const jsonRes = await fetch(`${baseUrl}/api/account/export`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ format: 'json' }),
        });
        expect(jsonRes.status).toBe(200);
        const jsonBody = (await jsonRes.json()) as { content: string };
        const parsedBackup = JSON.parse(jsonBody.content) as {
          app: string;
          athlete: { displayName: string };
          attendanceLogs: Array<{ routineName: string }>;
          liftLogs: Array<{ exerciseName: string }>;
        };
        expect(parsedBackup.app).toBe('Alba Fitness');
        expect(parsedBackup.athlete.displayName).toBe('Atleta Autoritativo');
        expect(parsedBackup.attendanceLogs[0]?.routineName).toBe('Pierna Pesada');
        expect(parsedBackup.liftLogs[0]?.exerciseName).toBe('Sentadilla');

        // 1c: Server-authoritative membership change (request_pro, redeem_qr + single-use conflict, cancel)
        const proRes = await fetch(`${baseUrl}/api/membership/change`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ action: 'request_pro', reference: 'ZELLE-REF-9001' }),
        });
        expect(proRes.status).toBe(200);
        expect((await proRes.json()) as Record<string, unknown>).toMatchObject({
          ok: true,
          action: 'request_pro',
          proStatus: 'pending',
          proReference: 'ZELLE-REF-9001',
        });

        const qrRes = await fetch(`${baseUrl}/api/membership/change`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'redeem_qr',
            qrCode: 'https://albafitness.app/join?code=ALBA_ELITE_PASS_2026',
          }),
        });
        expect(qrRes.status).toBe(200);
        expect((await qrRes.json()) as Record<string, unknown>).toMatchObject({
          ok: true,
          action: 'redeem_qr',
          membershipTier: 'elite',
          passCode: 'ALBA_ELITE_PASS_2026',
          gymId: 'gym-norte',
        });

        const qrReplay = await fetch(`${baseUrl}/api/membership/change`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ action: 'redeem_qr', qrCode: 'ALBA_ELITE_PASS_2026' }),
        });
        expect(qrReplay.status).toBe(409);

        const cancelRes = await fetch(`${baseUrl}/api/membership/change`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ action: 'cancel_membership' }),
        });
        expect(cancelRes.status).toBe(200);
        expect((await cancelRes.json()) as Record<string, unknown>).toMatchObject({
          ok: true,
          action: 'cancel_membership',
          membershipTier: 'promedio',
        });

        // 1b: Server deletes user data + auth + MFA record
        records.set('u_acct_1', {
          userId: 'u_acct_1',
          enabled: false,
          totpEnabled: false,
          biometricEnabled: false,
          requireOnSensitiveActions: true,
          updatedAtMs: Date.now(),
        });
        const delRes = await fetch(`${baseUrl}/api/account/delete`, {
          method: 'POST',
          headers,
        });
        expect(delRes.status).toBe(200);
        expect((await delRes.json()) as Record<string, unknown>).toMatchObject({
          ok: true,
          deleted: true,
          deletedFirestoreCollections: true,
          deletedAuthUser: true,
        });
        expect(deletedLog).toEqual(['u_acct_1']);
        expect(records.has('u_acct_1')).toBe(false);

        // Without Admin SDK, endpoints fail closed with 503 if not configured
        if (!isAdminSdkConfigured()) {
          for (const [url, payload] of [
            ['/api/account/export', { format: 'json' }],
            ['/api/account/delete', {}],
            ['/api/membership/change', { action: 'cancel_membership' }],
          ] as const) {
            const noAdminRes = await fetch(`${baseUrlNoAdmin}${url}`, {
              method: 'POST',
              headers,
              body: JSON.stringify(payload),
            });
            expect(noAdminRes.status).toBe(503);
          }
        }
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
        await new Promise<void>((resolve) => srvNoAdmin.close(() => resolve()));
        process.env.NODE_ENV = prevEnv;
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('2: resolveWebAuthnRpAndOrigin ignora headers manipulados, devuelve 503 en producción sin env y rechaza orígenes falsos por HTTP', async () => {
      const spoofedReq = {
        headers: {
          host: 'evil.attacker.com',
          'x-forwarded-host': 'phish.attacker.com',
          'x-forwarded-proto': 'https',
          origin: 'https://evil.attacker.com',
        },
        protocol: 'https',
        get: (h: string) => (h.toLowerCase() === 'host' ? 'evil.attacker.com' : undefined),
      } as unknown as Request;

      // Missing env in production -> fail closed (configured: false) regardless of spoofed headers
      const prodMissing = resolveWebAuthnRpAndOrigin(spoofedReq, { NODE_ENV: 'production' });
      expect(prodMissing.configured).toBe(false);
      expect(prodMissing.rpID).toBe('');
      expect(prodMissing.origins).toEqual([]);

      // Configured env in production -> ignores spoofed Host/X-Forwarded-Host/Origin completely
      const prodConfigured = resolveWebAuthnRpAndOrigin(spoofedReq, {
        NODE_ENV: 'production',
        WEBAUTHN_RP_ID: 'albafitness.app',
        WEBAUTHN_ORIGINS: 'https://albafitness.app,https://www.albafitness.app',
      });
      expect(prodConfigured).toEqual({
        configured: true,
        rpID: 'albafitness.app',
        origin: 'https://albafitness.app',
        origins: ['https://albafitness.app', 'https://www.albafitness.app'],
      });

      // Production HTTP check: 503 when WEBAUTHN env missing, and rejects credential signed for spoofed Host/Origin when set
      const prevEnv = process.env.NODE_ENV;
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      const prevRp = process.env.WEBAUTHN_RP_ID;
      const prevOrig = process.env.WEBAUTHN_ORIGINS;
      process.env.NODE_ENV = 'production';
      process.env.MFA_ENCRYPTION_SECRET = 'alba-webauthn-env-strict-32-chars!!';
      delete process.env.WEBAUTHN_RP_ID;
      delete process.env.WEBAUTHN_ORIGINS;

      const { store } = createStrictNoUndefinedMfaStore();
      const app = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        verifyBearerTokenOverride: async () => ({
          uid: 'u_webauthn_strict',
          email: 'wb@albafitness.com',
          emailVerified: true,
          authTimeSec: 1760000200,
          verifiedVia: 'admin_sdk',
        }),
      });
      const srv = await new Promise<http.Server>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addr = srv.address();
      if (!addr || typeof addr === 'string') throw new Error('Bad address');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      try {
        const headers = {
          Authorization: 'Bearer tok',
          'Content-Type': 'application/json',
          'X-Forwarded-Host': 'evil.attacker.com',
          Origin: 'https://evil.attacker.com',
        };
        const r503 = await fetch(`${baseUrl}/api/security/mfa/biometric/register/options`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        expect(r503.status).toBe(503);

        process.env.WEBAUTHN_RP_ID = '127.0.0.1';
        process.env.WEBAUTHN_ORIGINS = baseUrl;

        const optsRes = await fetch(`${baseUrl}/api/security/mfa/biometric/register/options`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        expect(optsRes.status).toBe(200);
        const optsJson = (await optsRes.json()) as { options: { challenge: string; rp: { id: string } } };
        expect(optsJson.options.rp.id).toBe('127.0.0.1');

        const spoofDevice = createVirtualWebAuthnDevice('evil.attacker.com');
        const spoofAttestation = spoofDevice.createRegistrationResponse({
          challenge: optsJson.options.challenge,
          origin: 'https://evil.attacker.com',
          rpIdOverride: 'evil.attacker.com',
        });
        const regSpoofRes = await fetch(`${baseUrl}/api/security/mfa/biometric/register`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ response: spoofAttestation, deviceLabel: 'Spoofed' }),
        });
        expect(regSpoofRes.status).toBe(400);
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
        process.env.NODE_ENV = prevEnv;
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
        if (prevRp === undefined) delete process.env.WEBAUTHN_RP_ID;
        else process.env.WEBAUTHN_RP_ID = prevRp;
        if (prevOrig === undefined) delete process.env.WEBAUTHN_ORIGINS;
        else process.env.WEBAUTHN_ORIGINS = prevOrig;
      }
    });

    it('3: exige 2FA en el registro biométrico si el usuario ya tiene MFA activo y bloquea sobrescritura sin replaceExisting + reauth', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      const prevRp = process.env.WEBAUTHN_RP_ID;
      const prevOrig = process.env.WEBAUTHN_ORIGINS;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-bio-reauth-replace-32-chars!!';

      const { store, records } = createStrictNoUndefinedMfaStore();
      const device1 = createVirtualWebAuthnDevice('127.0.0.1');
      const device2 = createVirtualWebAuthnDevice('127.0.0.1');
      let currentSessionStamp = 1760000300;

      const app = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        verifyBearerTokenOverride: async () => ({
          uid: 'u_bio_guard',
          email: 'bioguard@albafitness.com',
          emailVerified: true,
          authTimeSec: currentSessionStamp,
          verifiedVia: 'admin_sdk',
        }),
      });
      const srv = await new Promise<http.Server>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addr = srv.address();
      if (!addr || typeof addr === 'string') throw new Error('Bad address');
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      process.env.WEBAUTHN_RP_ID = '127.0.0.1';
      process.env.WEBAUTHN_ORIGINS = baseUrl;

      try {
        const headers = { Authorization: 'Bearer tok', 'Content-Type': 'application/json' };
        const stepNow = Math.floor(Date.now() / 30_000);
        const startTotp = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers,
        });
        const totpSecret = ((await startTotp.json()) as { otpAuthUri: string }).otpAuthUri.match(
          /secret=([A-Z2-7]+)/
        )![1];
        const confirmTotpRes = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/confirm`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: computeTotpCodeServer(totpSecret, stepNow) }),
        });
        expect(confirmTotpRes.status).toBe(200);
        const { recoveryCodes } = (await confirmTotpRes.json()) as { recoveryCodes: string[] };
        expect(recoveryCodes.length).toBeGreaterThan(0);

        // Switch to a new Auth session -> active 2FA without reauth in this session must fail with 403 MFA_REAUTH_REQUIRED
        currentSessionStamp = 1760000999;
        const blockedOpts = await fetch(`${baseUrl}/api/security/mfa/biometric/register/options`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        expect(blockedOpts.status).toBe(403);
        expect(((await blockedOpts.json()) as { code?: string }).code).toBe('MFA_REAUTH_REQUIRED');

        // Enroll biometric in new session by supplying valid TOTP challenge
        const nextCode = computeTotpCodeServer(totpSecret, stepNow + 1);
        const okOpts = await fetch(`${baseUrl}/api/security/mfa/biometric/register/options`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ totpCode: nextCode }),
        });
        expect(okOpts.status).toBe(200);
        const okOptsJson = (await okOpts.json()) as { options: { challenge: string } };
        const reg1 = await fetch(`${baseUrl}/api/security/mfa/biometric/register`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            response: device1.createRegistrationResponse({
              challenge: okOptsJson.options.challenge,
              origin: baseUrl,
            }),
            deviceLabel: 'Llave Original',
          }),
        });
        expect(reg1.status).toBe(200);
        const origCredId = records.get('u_bio_guard')?.biometricCredentialId;
        expect(origCredId).toBeTruthy();

        // Attempting to register another biometric credential without replaceExisting=true returns 409 BIOMETRIC_ALREADY_EXISTS
        const conflictOpts = await fetch(`${baseUrl}/api/security/mfa/biometric/register/options`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        expect(conflictOpts.status).toBe(409);
        expect(((await conflictOpts.json()) as { code?: string }).code).toBe(
          'BIOMETRIC_ALREADY_EXISTS'
        );

        // Explicitly setting replaceExisting: true in a brand-new session requires fresh 2FA (e.g., recovery code)
        currentSessionStamp = 1760001555;
        const replaceOpts = await fetch(`${baseUrl}/api/security/mfa/biometric/register/options`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ replaceExisting: true, recoveryCode: recoveryCodes[0] }),
        });
        expect(replaceOpts.status).toBe(200);
        const replaceOptsJson = (await replaceOpts.json()) as { options: { challenge: string } };
        const reg2 = await fetch(`${baseUrl}/api/security/mfa/biometric/register`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            replaceExisting: true,
            response: device2.createRegistrationResponse({
              challenge: replaceOptsJson.options.challenge,
              origin: baseUrl,
            }),
            deviceLabel: 'Llave Reemplazada',
          }),
        });
        expect(reg2.status).toBe(200);
        expect(records.get('u_bio_guard')?.biometricCredentialId).not.toBe(origCredId);
        expect(records.get('u_bio_guard')?.biometricDeviceLabel).toBe('Llave Reemplazada');
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
        if (prevRp === undefined) delete process.env.WEBAUTHN_RP_ID;
        else process.env.WEBAUTHN_RP_ID = prevRp;
        if (prevOrig === undefined) delete process.env.WEBAUTHN_ORIGINS;
        else process.env.WEBAUTHN_ORIGINS = prevOrig;
      }
    });

    it('4: ata requireRecentMfa a la sesión de autenticación y exige MFA obligatorio para ADMIN_EMAIL y liquidaciones', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-session-mandatory-mfa-32-chars!';
      const { store } = createStrictNoUndefinedMfaStore();

      let userAuthTime = 1760000100;
      const app = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        accountAdapterOverride: {
          readExportData: async (uid) => ({
            profile: {
              uid,
              displayName: 'User',
              goal: 'hypertrophy',
              level: 'beginner',
              weeklyTargetDays: 3,
              inactivityThresholdDays: 3,
              notificationsEnabled: true,
              reminderHour: '08:00',
              lastAttendanceDate: '',
            },
            logs: [],
            weights: [],
            liftLogs: [],
            routines: [],
          }),
          deleteAccountDataAndAuth: async () => ({
            deletedFirestoreCollections: true,
            deletedAuthUser: true,
          }),
          redeemQrPass: async ({ passCode }) => ({
            passCode,
            gymId: 'alba-fitness-hq',
            membershipTier: 'elite',
          }),
          requestProMembership: async ({ reference }) => ({
            proReference: reference,
            proStatus: 'pending',
          }),
          cancelMembership: async () => ({
            membershipTier: 'promedio',
            subscriptionStatus: 'canceled',
            keptPeriodEnd: false,
          }),
        },
        verifyBearerTokenOverride: async (token) => {
          if (token === 'admin-no-mfa') {
            return {
              uid: 'admin_uid_1',
              email: 'yersontorrealbayltc@gmail.com',
              emailVerified: true,
              authTimeSec: 1760000500,
              verifiedVia: 'admin_sdk',
            };
          }
          if (token === 'creator-no-mfa') {
            return {
              uid: 'creator_uid_1',
              email: 'creator@albafitness.com',
              emailVerified: true,
              authTimeSec: 1760000500,
              verifiedVia: 'admin_sdk',
            };
          }
          return {
            uid: 'u_session_bound',
            email: 'session@albafitness.com',
            emailVerified: true,
            authTimeSec: userAuthTime,
            verifiedVia: 'admin_sdk',
          };
        },
      });
      const srv = await new Promise<http.Server>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addr = srv.address();
      if (!addr || typeof addr === 'string') throw new Error('Bad address');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      try {
        // Mandatory MFA for admin email even when MFA disabled
        for (const [method, url] of [
          ['GET', '/api/admin/monetization/overview'],
          ['POST', '/api/admin/monetization/reconcile'],
          ['POST', '/api/creator/payouts/review'],
          ['POST', '/api/ai/verify-connection'],
          ['POST', '/api/account/export'],
        ] as const) {
          const r = await fetch(`${baseUrl}${url}`, {
            method,
            headers: {
              Authorization: 'Bearer admin-no-mfa',
              'Content-Type': 'application/json',
            },
            body: method === 'POST' ? JSON.stringify({ format: 'json' }) : undefined,
          });
          expect(r.status).toBe(403);
          expect(((await r.json()) as { code?: string }).code).toBe('MFA_REQUIRED');
        }

        // Mandatory MFA for creator payouts even when MFA disabled
        const creatorPayoutRes = await fetch(`${baseUrl}/api/creator/payouts/request`, {
          method: 'POST',
          headers: { Authorization: 'Bearer creator-no-mfa', 'Content-Type': 'application/json' },
          body: JSON.stringify({ destinationLabel: 'paypal' }),
        });
        expect(creatorPayoutRes.status).toBe(403);
        expect(((await creatorPayoutRes.json()) as { code?: string }).code).toBe('MFA_REQUIRED');

        // Session A enrolls & verifies TOTP -> sensitive action succeeds in Session A
        const userHeaders = { Authorization: 'Bearer u-tok', 'Content-Type': 'application/json' };
        const stepNow = Math.floor(Date.now() / 30_000);
        const startTotp = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers: userHeaders,
        });
        const secret = ((await startTotp.json()) as { otpAuthUri: string }).otpAuthUri.match(
          /secret=([A-Z2-7]+)/
        )![1];
        await fetch(`${baseUrl}/api/security/mfa/totp/enroll/confirm`, {
          method: 'POST',
          headers: userHeaders,
          body: JSON.stringify({ code: computeTotpCodeServer(secret, stepNow) }),
        });

        const sameSessionOk = await fetch(`${baseUrl}/api/account/export`, {
          method: 'POST',
          headers: userHeaders,
          body: JSON.stringify({ format: 'json' }),
        });
        expect(sameSessionOk.status).toBe(200);

        // Session B (different authTimeSec for same UID) CANNOT inherit Session A's lastVerifiedAtMs
        userAuthTime = 1760000999;
        const otherSessionBlocked = await fetch(`${baseUrl}/api/account/export`, {
          method: 'POST',
          headers: userHeaders,
          body: JSON.stringify({ format: 'json' }),
        });
        expect(otherSessionBlocked.status).toBe(403);
        expect(((await otherSessionBlocked.json()) as { code?: string }).code).toBe('MFA_REQUIRED');
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('5: no ejecuta crypto.scrypt ni scryptSync dentro de transacciones MFA y mantiene uso único atómico bajo concurrencia', async () => {
      const mfaSource = fs.readFileSync(path.resolve('server/mfaService.ts'), 'utf8');
      const txBlocks = [...mfaSource.matchAll(/runMfaTransaction[\s\S]*?\n\s*\}\);/g)];
      expect(txBlocks.length).toBeGreaterThan(0);
      for (const match of txBlocks) {
        expect(match[0]).not.toMatch(/scryptSync|crypto\.scrypt/);
      }

      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-async-scrypt-concurrency-32c!';
      try {
        const { store } = createStrictNoUndefinedMfaStore();
        const uid = 'u_concurrent_recovery';
        const step0 = 62_000_000;
        const now0 = step0 * 30_000 + 2_000;
        const started = await startTotpEnrollmentForUser({ uid, email: 'scrypt@alba.test', nowMs: now0 }, store);
        const secret = started.otpAuthUri.match(/secret=([A-Z2-7]+)/)![1];
        const enrolled = await confirmTotpEnrollmentForUser(
          { uid, code: computeTotpCodeServer(secret, step0), nowMs: now0 },
          store
        );
        const code = enrolled.recoveryCodes[0];
        const [r1, r2] = await Promise.allSettled([
          verifyRecoveryCodeForUser({ uid, recoveryCode: code, nowMs: now0 + 1_000 }, store),
          verifyRecoveryCodeForUser({ uid, recoveryCode: code, nowMs: now0 + 1_001 }, store),
        ]);
        const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
        const rejected = [r1, r2].filter((r) => r.status === 'rejected');
        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
      } finally {
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });

    it('6: PRODUCTION_CSP_HEADER habilita wasm-unsafe-eval para decodificador Draco WASM sin unsafe-eval', () => {
      const scriptSrcDirective = PRODUCTION_CSP_HEADER.split(';')
        .map((d) => d.trim())
        .find((d) => d.startsWith('script-src '));
      expect(scriptSrcDirective).toBeTruthy();
      expect(scriptSrcDirective).toContain("'wasm-unsafe-eval'");
      expect(scriptSrcDirective).not.toContain("'unsafe-eval'");
    });

    it('7: blinda verifyBearerFn (emailVerified), resolveCheckoutAppOrigin, overwrite TOTP, requireMfaWhenEnabled y validación de parámetros', async () => {
      // resolveCheckoutAppOrigin strictly rejects attacker Host and fails closed in production without configured origin
      expect(resolveCheckoutAppOrigin({ NODE_ENV: 'production' })).toBeNull();
      expect(
        resolveCheckoutAppOrigin({
          NODE_ENV: 'production',
          APP_URL: 'https://user:pass@evil.example',
          VITE_APP_URL: 'https://aistudio.google.com/preview',
        })
      ).toBeNull();
      expect(
        resolveCheckoutAppOrigin({
          NODE_ENV: 'production',
          APP_URL: 'https://app.albafitness.com/billing',
        })
      ).toBe('https://app.albafitness.com');

      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-hardening-integration-32chars!';

      const { store, records } = createStrictNoUndefinedMfaStore();
      let emailVerifiedFlag = true;
      let sessionAuthTime = 1760000100;

      const app = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        verifyBearerTokenOverride: async (token) => ({
          uid: token === 'user2' ? 'u_other' : 'u_hardened',
          email: token === 'user2' ? 'other@alba.test' : 'hardened@alba.test',
          emailVerified: emailVerifiedFlag,
          authTimeSec: sessionAuthTime,
          verifiedVia: 'admin_sdk',
        }),
      });

      const srv = app.listen(0);
      const addr = srv.address();
      if (!addr || typeof addr === 'string') throw new Error('Expected address');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      try {
        const headers = { Authorization: 'Bearer user1', 'Content-Type': 'application/json' };

        // 1. Unverified email returns 403 even across non-MFA routes (AI, nutrition, WebRTC)
        emailVerifiedFlag = false;
        for (const [method, url] of [
          ['GET', '/api/ai/status'],
          ['POST', '/api/ai/coach'],
          ['GET', '/api/nutrition/search?q=pollo'],
          ['GET', '/api/nutrition/barcode/123456'],
          ['GET', '/api/webrtc/ice-config'],
          ['GET', '/api/creator/dashboard'],
        ] as const) {
          const r = await fetch(`${baseUrl}${url}`, {
            method,
            headers,
            body: method === 'POST' ? JSON.stringify({ question: 'Hola coach?' }) : undefined,
          });
          expect(r.status).toBe(403);
        }
        emailVerifiedFlag = true;

        // 2. Nutrition & AI input validation bounds
        const longSearch = await fetch(`${baseUrl}/api/nutrition/search?q=${'a'.repeat(125)}`, {
          headers,
        });
        expect(longSearch.status).toBe(400);

        const badBarcode = await fetch(`${baseUrl}/api/nutrition/barcode/12`, { headers });
        expect(badBarcode.status).toBe(400);

        const prevGemKey = process.env.GEMINI_API_KEY;
        process.env.GEMINI_API_KEY = 'AIzaSyTestFakeKeyBounds1234567890';
        try {
          const longCoachQ = await fetch(`${baseUrl}/api/ai/coach`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ question: 'x'.repeat(3005) }),
          });
          expect(longCoachQ.status).toBe(400);

          const longCoachChat = await fetch(`${baseUrl}/api/ai/coach-chat`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ message: 'x'.repeat(3005) }),
          });
          expect(longCoachChat.status).toBe(400);
        } finally {
          if (prevGemKey === undefined) delete process.env.GEMINI_API_KEY;
          else process.env.GEMINI_API_KEY = prevGemKey;
        }

        // 3. TOTP enroll overwrite protection: new session without challenge cannot overwrite active TOTP
        const step0 = Math.floor(Date.now() / 30_000);
        const start1 = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers,
        });
        expect(start1.status).toBe(200);
        const secret1 = ((await start1.json()) as { otpAuthUri: string }).otpAuthUri.match(
          /secret=([A-Z2-7]+)/
        )![1];
        const confirm1 = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/confirm`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: computeTotpCodeServer(secret1, step0) }),
        });
        expect(confirm1.status).toBe(200);

        // Switch to another session without re-verifying -> start enroll must return 403 MFA_REAUTH_REQUIRED
        sessionAuthTime = 1760000900;
        const overwriteBlocked = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        expect(overwriteBlocked.status).toBe(403);
        expect(((await overwriteBlocked.json()) as { code?: string }).code).toBe('MFA_REAUTH_REQUIRED');

        // Re-verify TOTP in new session -> without replaceExisting returns 409 TOTP_ALREADY_EXISTS
        const verifyNewSess = await fetch(`${baseUrl}/api/security/mfa/totp/verify`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: computeTotpCodeServer(secret1, step0 + 1) }),
        });
        expect(verifyNewSess.status).toBe(200);

        const missingReplaceFlag = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        expect(missingReplaceFlag.status).toBe(409);
        expect(((await missingReplaceFlag.json()) as { code?: string }).code).toBe('TOTP_ALREADY_EXISTS');

        // With replaceExisting: true and active recent session verification, replacement succeeds
        const replaceStart = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ replaceExisting: true }),
        });
        expect(replaceStart.status).toBe(200);
        const secret2 = ((await replaceStart.json()) as { otpAuthUri: string }).otpAuthUri.match(
          /secret=([A-Z2-7]+)/
        )![1];
        expect(secret2).not.toBe(secret1);

        // 4. Even if requireOnSensitiveActions is set to false, biometric/disable & preferences still require recent MFA
        const rec = records.get('u_hardened')!;
        rec.requireOnSensitiveActions = false;
        rec.lastVerifiedAtMs = Date.now() - RECENT_MFA_WINDOW_MS - 1_000;
        records.set('u_hardened', rec);

        for (const target of ['/api/security/mfa/preferences', '/api/security/mfa/biometric/disable']) {
          const r = await fetch(`${baseUrl}${target}`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ requireOnSensitiveActions: true }),
          });
          expect(r.status).toBe(403);
          expect(((await r.json()) as { code?: string }).code).toBe('MFA_REQUIRED');
        }
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });
  });

  describe('Stripe Checkout Pro & Protected Admin/Staff HTTP Endpoints', () => {
    function createHttpAdminOpsMemoryAdapter() {
      const nowMs = Date.now();
      const users = new Map<string, AdminTargetUserSnapshot>([
        [
          'uid_admin',
          {
            uid: 'uid_admin',
            email: ADMIN_EMAIL,
            displayName: 'Propietario',
            role: 'admin',
            membershipTier: 'elite',
            proStatus: 'none',
            proExpiresAtMs: null,
          },
        ],
        [
          'uid_staff',
          {
            uid: 'uid_staff',
            email: 'staff@albafitness.com',
            displayName: 'Staff Delegado',
            role: 'staff',
            membershipTier: 'promedio',
            proStatus: 'none',
            proExpiresAtMs: null,
          },
        ],
        [
          'uid_member',
          {
            uid: 'uid_member',
            email: 'member@albafitness.com',
            displayName: 'Atleta Regular',
            role: 'user',
            membershipTier: 'promedio',
            proStatus: 'none',
            proExpiresAtMs: null,
          },
        ],
        [
          'uid_pro_exp',
          {
            uid: 'uid_pro_exp',
            email: 'exp@albafitness.com',
            displayName: 'Atleta Pro Expirado',
            role: 'user',
            membershipTier: 'pro',
            proStatus: 'active',
            proExpiresAtMs: nowMs - 60_000,
          },
        ],
      ]);
      const staff = new Map<string, AdminStaffRecord>([
        [
          'staff@albafitness.com',
          {
            email: 'staff@albafitness.com',
            label: 'Recepción Principal',
            active: true,
            gymId: DEFAULT_GYM_ID,
            permissions: {
              canManageMembers: true,
              canAssignRoutines: true,
              canScanQr: true,
              canManageBilling: false,
            },
            expiresAtMs: nowMs + 86_400_000,
            status: 'active',
            grantedByEmail: ADMIN_EMAIL,
          },
        ],
      ]);
      const passes = new Map<string, GymPass>([
        [
          'ALBA-USED-9999-8888',
          {
            code: 'ALBA-USED-9999-8888',
            label: 'Usado',
            active: false,
            gymId: DEFAULT_GYM_ID,
            singleUse: true,
            status: 'utilizado',
            createdBy: ADMIN_EMAIL,
          },
        ],
      ]);
      const gyms = new Map<string, Omit<GymEntity, 'createdAt' | 'updatedAt'>>();
      const invites = new Map<string, CoachInvite>();
      const coachAthletes = new Map<string, Omit<CoachAthleteLink, 'createdAt' | 'updatedAt'>>();
      const ledger = new Map<string, Omit<CreatorLedgerEntry, 'createdAt'>>();
      const payouts = new Map<string, CreatorPayoutRequest>([
        [
          'req_open',
          {
            id: 'req_open',
            userId: 'uid_member',
            creatorName: 'Atleta Regular',
            creatorUsername: 'atletaregular',
            requestedUsd: 35,
            payoutDestination: 'atleta@paypal.me',
            status: 'pending',
          },
        ],
        [
          'req_closed',
          {
            id: 'req_closed',
            userId: 'uid_member',
            creatorName: 'Atleta Regular',
            creatorUsername: 'atletaregular',
            requestedUsd: 40,
            payoutDestination: 'atleta@paypal.me',
            status: 'paid',
          },
        ],
      ]);
      const audits: Array<AdminAuditWriteInput & { id: string }> = [];
      let savedSettings: Omit<MonetizationSettings, 'updatedAt'> | null = null;

      const adapter: AdminOperationsAdapter = {
        getStaffByEmail: async (emailLower) => staff.get(emailLower) ?? null,
        getUserById: async (uid) => users.get(uid) ?? null,
        listProUsers: async () =>
          Array.from(users.values()).filter((u) => u.membershipTier === 'pro'),
        applyMemberTierChange: async (params) => {
          const cur = users.get(params.targetUid);
          if (!cur) throw new Error('NOT_FOUND: Missing user');
          users.set(params.targetUid, {
            ...cur,
            membershipTier: params.membershipTier,
            proStatus: params.proStatus,
            proExpiresAtMs: params.proExpiresAtMs,
          });
        },
        saveMonetizationSettings: async (settings) => {
          savedSettings = settings;
        },
        listGymPasses: async () => Array.from(passes.values()),
        createGymPass: async (p) => {
          passes.set(p.code, {
            code: p.code,
            label: p.label,
            active: p.active,
            gymId: p.gymId,
            singleUse: p.singleUse,
            status: p.status,
            createdBy: p.createdBy,
            expiresAt: p.expiresAtMs,
          });
        },
        getGymPassByCode: async (code) => passes.get(code) ?? null,
        toggleGymPass: async ({ code, active, status }) => {
          const cur = passes.get(code);
          if (cur) passes.set(code, { ...cur, active, status });
        },
        upsertStaffMember: async (s) => {
          staff.set(s.email, {
            email: s.email,
            label: s.label,
            active: s.active,
            gymId: s.gymId,
            permissions: s.permissions,
            expiresAtMs: s.expiresAtMs,
            status: s.status,
            grantedByEmail: s.grantedByEmail,
          });
        },
        updateStaffActive: async ({ email, active, status }) => {
          const cur = staff.get(email);
          if (!cur) return false;
          staff.set(email, { ...cur, active, status });
          return true;
        },
        deleteStaffMember: async (email) => {
          staff.delete(email);
        },
        saveGymEntity: async (gym) => {
          gyms.set(gym.id, gym);
        },
        createCoachInvite: async (inv) => {
          invites.set(inv.code, {
            code: inv.code,
            email: inv.email,
            label: inv.label,
            gymId: inv.gymId,
            status: inv.status,
            invitedByEmail: inv.invitedByEmail,
            expiresAt: inv.expiresAtMs,
          });
        },
        getCoachInvite: async (code) => invites.get(code) ?? null,
        revokeCoachInvite: async (code) => {
          const cur = invites.get(code);
          if (cur) invites.set(code, { ...cur, status: 'revoked' });
        },
        assignCoachAthlete: async (link) => {
          coachAthletes.set(link.athleteUid, link);
        },
        revokeCoachAthlete: async (athleteUid) => {
          coachAthletes.delete(athleteUid);
        },
        createCreatorLedgerEntry: async (entry) => {
          ledger.set(entry.id, entry);
        },
        listLegacyPayoutRequests: async () => Array.from(payouts.values()),
        getLegacyPayoutRequest: async (id) => payouts.get(id) ?? null,
        updateLegacyPayoutRequest: async ({ requestId, status, adminNote }) => {
          const cur = payouts.get(requestId);
          if (cur) payouts.set(requestId, { ...cur, status, adminNote });
        },
        recordAuditLog: async (entry) => {
          audits.push({ ...entry, id: `aud_${audits.length + 1}` });
        },
        listAuditLogs: async () =>
          audits.map((a) => ({
            id: a.id,
            actorUid: a.actorUid,
            actorEmail: a.actorEmail,
            actorRole: a.actorRole,
            action: a.action,
            targetCollection: a.targetCollection,
            targetId: a.targetId,
            summary: a.summary,
          })),
      };

      return {
        adapter,
        users,
        staff,
        passes,
        gyms,
        invites,
        coachAthletes,
        ledger,
        payouts,
        audits,
        getSavedSettings: () => savedSettings,
      };
    }

    it('protege POST /api/payments/create-checkout-session con Auth, email verificado, MFA reciente y configuración Stripe/SDK', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      const prevStripe = process.env.STRIPE_SECRET_KEY;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-checkout-http-test-secret-32!';
      delete process.env.STRIPE_SECRET_KEY;

      const { store } = createStrictNoUndefinedMfaStore();
      let currentActor = {
        uid: 'uid_checkout',
        email: 'checkout@albafitness.com',
        emailVerified: true,
        authTimeSec: 1760000100,
      };

      const app = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        verifyBearerTokenOverride: async () => ({
          uid: currentActor.uid,
          email: currentActor.email,
          emailVerified: currentActor.emailVerified,
          authTimeSec: currentActor.authTimeSec,
          verifiedVia: 'admin_sdk',
        }),
      });

      const srv = await new Promise<http.Server>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addr = srv.address();
      if (!addr || typeof addr === 'string') throw new Error('Bad address');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      try {
        // 1. Unauthenticated -> 401
        const r401 = await fetch(`${baseUrl}/api/payments/create-checkout-session`, {
          method: 'POST',
        });
        expect(r401.status).toBe(401);

        // 2. Unverified email -> 403
        currentActor.emailVerified = false;
        const rUnverified = await fetch(`${baseUrl}/api/payments/create-checkout-session`, {
          method: 'POST',
          headers: { Authorization: 'Bearer tok' },
        });
        expect(rUnverified.status).toBe(403);
        currentActor.emailVerified = true;

        // 3. Enroll TOTP for uid_checkout, then advance session without re-verifying -> 403 MFA_REQUIRED
        const headers = { Authorization: 'Bearer tok', 'Content-Type': 'application/json' };
        const step = Math.floor(Date.now() / 30_000);
        const startRes = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers,
        });
        const secret = ((await startRes.json()) as { otpAuthUri: string }).otpAuthUri.match(
          /secret=([A-Z2-7]+)/
        )![1];
        const confirmRes = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/confirm`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: computeTotpCodeServer(secret, step) }),
        });
        expect(confirmRes.status).toBe(200);

        currentActor.authTimeSec = 1760000999;
        const rMfaBlocked = await fetch(`${baseUrl}/api/payments/create-checkout-session`, {
          method: 'POST',
          headers,
        });
        expect(rMfaBlocked.status).toBe(403);
        expect(((await rMfaBlocked.json()) as { code?: string }).code).toBe('MFA_REQUIRED');

        // 4. Verify TOTP in active session -> reaches Stripe config check (503 since no STRIPE_SECRET_KEY in test env)
        const verRes = await fetch(`${baseUrl}/api/security/mfa/totp/verify`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: computeTotpCodeServer(secret, step + 1) }),
        });
        expect(verRes.status).toBe(200);

        const r503 = await fetch(`${baseUrl}/api/payments/create-checkout-session`, {
          method: 'POST',
          headers,
        });
        expect(r503.status).toBe(503);

        // 5. Origin resolution safety for Checkout URLs
        expect(
          resolveCheckoutAppOrigin({
            NODE_ENV: 'production',
            APP_URL: 'http://albafitness.com',
          } as NodeJS.ProcessEnv)
        ).toBeNull();
        expect(
          resolveCheckoutAppOrigin({
            NODE_ENV: 'production',
            APP_URL: 'https://app.albafitness.com/dashboard',
          } as NodeJS.ProcessEnv)
        ).toBe('https://app.albafitness.com');
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
        if (prevStripe === undefined) delete process.env.STRIPE_SECRET_KEY;
        else process.env.STRIPE_SECRET_KEY = prevStripe;
      }
    });

    it('aplica RBAC estricto, 2FA obligatorio y auditoría en todas las rutas /api/admin/*', async () => {
      const prevSecret = process.env.MFA_ENCRYPTION_SECRET;
      process.env.MFA_ENCRYPTION_SECRET = 'alba-admin-ops-http-secret-32chars!';

      const { store } = createStrictNoUndefinedMfaStore();
      const mem = createHttpAdminOpsMemoryAdapter();
      let currentActor: { uid: string; email: string; authTimeSec: number } = {
        uid: 'uid_admin',
        email: ADMIN_EMAIL,
        authTimeSec: 1760000100,
      };

      const app = await createAlbaApp({
        skipFrontendMiddleware: true,
        mfaStoreOverride: store,
        adminOpsAdapterOverride: mem.adapter,
        verifyBearerTokenOverride: async () => ({
          uid: currentActor.uid,
          email: currentActor.email,
          emailVerified: true,
          authTimeSec: currentActor.authTimeSec,
          verifiedVia: 'admin_sdk',
        }),
      });

      const srv = await new Promise<http.Server>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addr = srv.address();
      if (!addr || typeof addr === 'string') throw new Error('Bad address');
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      const headers = { Authorization: 'Bearer tok', 'Content-Type': 'application/json' };

      try {
        // 1. Unauthenticated blocked
        const r401 = await fetch(`${baseUrl}/api/admin/audit-logs`);
        expect(r401.status).toBe(401);

        // 2. Admin without enrolled 2FA -> 403 MFA_REQUIRED
        const adminNoMfa = await fetch(`${baseUrl}/api/admin/gym-passes`, { headers });
        expect(adminNoMfa.status).toBe(403);
        expect(((await adminNoMfa.json()) as { code?: string }).code).toBe('MFA_REQUIRED');

        // 3. Enroll + verify TOTP for Admin
        const step = Math.floor(Date.now() / 30_000);
        const startRes = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/start`, {
          method: 'POST',
          headers,
        });
        const secret = ((await startRes.json()) as { otpAuthUri: string }).otpAuthUri.match(
          /secret=([A-Z2-7]+)/
        )![1];
        const confirmRes = await fetch(`${baseUrl}/api/security/mfa/totp/enroll/confirm`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: computeTotpCodeServer(secret, step) }),
        });
        expect(confirmRes.status).toBe(200);

        // 4. Admin can execute all administrative mutations & queries
        const badUrlSave = await fetch(`${baseUrl}/api/admin/monetization/settings`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ adTargetUrl: 'http://not-https.example.com' }),
        });
        expect(badUrlSave.status).toBe(400);

        const goodSettings = await fetch(`${baseUrl}/api/admin/monetization/settings`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            proPriceUsd: 5.99,
            eliteMonthlyPriceUsd: 35,
            adTargetUrl: 'https://albafitness.com/pro',
            proCheckoutUrl: 'https://checkout.stripe.com/c/pay/cs_1',
          }),
        });
        expect(goodSettings.status).toBe(200);
        expect(mem.getSavedSettings()?.proPriceUsd).toBe(5.99);

        const createPassRes = await fetch(`${baseUrl}/api/admin/gym-passes`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ label: 'Pase VIP HTTP', gymId: 'alba-main', expiryHours: 24 }),
        });
        expect(createPassRes.status).toBe(200);
        const passCode = ((await createPassRes.json()) as { pass: GymPass }).pass.code;

        const listPassesRes = await fetch(`${baseUrl}/api/admin/gym-passes`, { headers });
        expect(listPassesRes.status).toBe(200);
        expect(((await listPassesRes.json()) as { passes: GymPass[] }).passes.length).toBeGreaterThanOrEqual(2);

        const toggleNewPass = await fetch(`${baseUrl}/api/admin/gym-passes/toggle`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: passCode, active: false }),
        });
        expect(toggleNewPass.status).toBe(200);

        const toggleUsedPass = await fetch(`${baseUrl}/api/admin/gym-passes/toggle`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: 'ALBA-USED-9999-8888', active: true }),
        });
        expect(toggleUsedPass.status).toBe(409);

        const grantStaffRes = await fetch(`${baseUrl}/api/admin/staff/grant`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            email: 'nuevo@albafitness.com',
            label: 'Staff HTTP',
            gymId: 'alba-main',
          }),
        });
        expect(grantStaffRes.status).toBe(200);

        const toggleStaffRes = await fetch(`${baseUrl}/api/admin/staff/toggle`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ email: 'nuevo@albafitness.com', active: false }),
        });
        expect(toggleStaffRes.status).toBe(200);

        const revokeStaffRes = await fetch(`${baseUrl}/api/admin/staff/revoke`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ email: 'nuevo@albafitness.com' }),
        });
        expect(revokeStaffRes.status).toBe(200);

        const saveGymRes = await fetch(`${baseUrl}/api/admin/gyms`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'Alba Studio HTTP', city: 'Bogotá', eliteMonthlyPriceUsd: 42 }),
        });
        expect(saveGymRes.status).toBe(200);

        const coachInviteRes = await fetch(`${baseUrl}/api/admin/coach-invites`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ email: 'coach.http@albafitness.com' }),
        });
        expect(coachInviteRes.status).toBe(200);
        const inviteCode = ((await coachInviteRes.json()) as { invite: CoachInvite }).invite.code;

        const revokeInviteRes = await fetch(`${baseUrl}/api/admin/coach-invites/revoke`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code: inviteCode }),
        });
        expect(revokeInviteRes.status).toBe(200);

        const selfAssignRes = await fetch(`${baseUrl}/api/admin/coach-athletes/assign`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ coachUid: 'uid_member', athleteUid: 'uid_member' }),
        });
        expect(selfAssignRes.status).toBe(400);

        const assignRes = await fetch(`${baseUrl}/api/admin/coach-athletes/assign`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ coachUid: 'uid_staff', athleteUid: 'uid_member' }),
        });
        expect(assignRes.status).toBe(200);

        const revokeAssignRes = await fetch(`${baseUrl}/api/admin/coach-athletes/revoke`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ athleteUid: 'uid_member' }),
        });
        expect(revokeAssignRes.status).toBe(200);

        const creditLedgerRes = await fetch(`${baseUrl}/api/admin/creator-ledger/credit`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            targetUid: 'uid_member',
            kind: 'bonus',
            grossUsd: 50,
            platformCommissionPct: 20,
            sourceSummary: 'Bono rendimiento mensual',
          }),
        });
        expect(creditLedgerRes.status).toBe(200);

        const listLegacyRes = await fetch(`${baseUrl}/api/admin/creator-payouts/legacy`, { headers });
        expect(listLegacyRes.status).toBe(200);

        const reviewOpenRes = await fetch(`${baseUrl}/api/admin/creator-payouts/legacy/review`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ requestId: 'req_open', nextStatus: 'approved', adminNote: 'OK' }),
        });
        expect(reviewOpenRes.status).toBe(200);

        const reviewClosedRes = await fetch(`${baseUrl}/api/admin/creator-payouts/legacy/review`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ requestId: 'req_closed', nextStatus: 'rejected' }),
        });
        expect(reviewClosedRes.status).toBe(409);

        // 5. Delegated Staff can mutate 3rd-party member tier & run expired Pro cleanup,
        //    but CANNOT self-edit, edit Admin, or call admin-only endpoints
        currentActor = { uid: 'uid_staff', email: 'staff@albafitness.com', authTimeSec: 1760000200 };

        const staffMemberRes = await fetch(`${baseUrl}/api/admin/members/tier`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ targetUid: 'uid_member', mode: 'update_tier', tier: 'pro' }),
        });
        expect(staffMemberRes.status).toBe(200);
        expect(mem.users.get('uid_member')?.membershipTier).toBe('pro');

        const staffSelfRes = await fetch(`${baseUrl}/api/admin/members/tier`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ targetUid: 'uid_staff', mode: 'update_tier', tier: 'elite' }),
        });
        expect(staffSelfRes.status).toBe(403);

        const staffAdminRes = await fetch(`${baseUrl}/api/admin/members/tier`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ targetUid: 'uid_admin', mode: 'update_tier', tier: 'promedio' }),
        });
        expect(staffAdminRes.status).toBe(403);

        const staffCleanupRes = await fetch(`${baseUrl}/api/admin/members/deactivate-expired-pro`, {
          method: 'POST',
          headers,
        });
        expect(staffCleanupRes.status).toBe(200);
        expect(((await staffCleanupRes.json()) as { updatedCount: number }).updatedCount).toBe(1);

        for (const [method, url] of [
          ['POST', '/api/admin/monetization/settings'],
          ['POST', '/api/admin/staff/grant'],
          ['GET', '/api/admin/gym-passes'],
          ['GET', '/api/admin/audit-logs'],
        ] as const) {
          const forbiddenAdmin = await fetch(`${baseUrl}${url}`, {
            method,
            headers,
            body: method === 'POST' ? JSON.stringify({}) : undefined,
          });
          expect(forbiddenAdmin.status).toBe(403);
        }

        // 6. Regular user is always blocked even on member management routes
        currentActor = { uid: 'uid_member', email: 'member@albafitness.com', authTimeSec: 1760000300 };
        const memberBlocked = await fetch(`${baseUrl}/api/admin/members/deactivate-expired-pro`, {
          method: 'POST',
          headers,
        });
        expect(memberBlocked.status).toBe(403);

        // 7. Admin reads generated audit trail
        currentActor = { uid: 'uid_admin', email: ADMIN_EMAIL, authTimeSec: 1760000100 };
        const auditListRes = await fetch(`${baseUrl}/api/admin/audit-logs`, { headers });
        expect(auditListRes.status).toBe(200);
        const auditJson = (await auditListRes.json()) as { logs: Array<{ action: string }> };
        expect(auditJson.logs.length).toBeGreaterThanOrEqual(10);
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
        if (prevSecret === undefined) delete process.env.MFA_ENCRYPTION_SECRET;
        else process.env.MFA_ENCRYPTION_SECRET = prevSecret;
      }
    });
  });
});


