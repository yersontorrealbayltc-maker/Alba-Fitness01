import crypto from 'node:crypto';

export const ADMIN_EMAIL = 'yersontorrealbayltc@gmail.com';
export const DEFAULT_MIN_PAYOUT_USD = 10;
export const CREATOR_SHARE_PCT = 80;
export const PLATFORM_SHARE_PCT = 20;
const SAFE_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;

export type AdSlotKind = 'creator_video_ad' | 'platform_ad';
export type AdEventKind = 'organic_view' | 'ad_impression' | 'ad_completed';
export type AdImpressionStatus = 'estimated' | 'pending_reconciliation' | 'confirmed' | 'invalidated';
export type MonetizationPeriodKey = 'today' | '7d' | '30d' | 'this_month' | 'last_month' | 'custom';
export type PayoutReviewStatus = 'pending_review' | 'in_review' | 'approved' | 'paid' | 'rejected';

export interface StoreDocSnapshot {
  exists: boolean;
  id: string;
  data: () => Record<string, unknown> | undefined;
}

export interface StoreQueryOptions {
  where?: Array<{ field: string; op: '==' | '>=' | '<=' | '>'; value: unknown }>;
  limit?: number;
}

export interface MonetizationStoreAdapter {
  get: (collectionPath: string, docId: string) => Promise<StoreDocSnapshot>;
  list: (collectionPath: string, options?: StoreQueryOptions) => Promise<StoreDocSnapshot[]>;
  set: (
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>,
    options?: { merge?: boolean }
  ) => Promise<void>;
  runTransaction: <T>(
    fn: (tx: {
      get: (collectionPath: string, docId: string) => Promise<StoreDocSnapshot>;
      list: (collectionPath: string, options?: StoreQueryOptions) => Promise<StoreDocSnapshot[]>;
      set: (
        collectionPath: string,
        docId: string,
        data: Record<string, unknown>,
        options?: { merge?: boolean }
      ) => void;
      update: (collectionPath: string, docId: string, data: Record<string, unknown>) => void;
    }) => Promise<T>
  ) => Promise<T>;
}

export function createFirestoreMonetizationAdapter(
  firestore: import('firebase-admin/firestore').Firestore
): MonetizationStoreAdapter {
  const colRef = (collectionPath: string) => firestore.collection(collectionPath);

  const runListQuery = async (
    runner: {
      get: (
        q: import('firebase-admin/firestore').Query<import('firebase-admin/firestore').DocumentData>
      ) => Promise<import('firebase-admin/firestore').QuerySnapshot<import('firebase-admin/firestore').DocumentData>>;
    },
    collectionPath: string,
    options?: StoreQueryOptions
  ): Promise<StoreDocSnapshot[]> => {
    let q: import('firebase-admin/firestore').Query<import('firebase-admin/firestore').DocumentData> =
      colRef(collectionPath);
    if (options?.where) {
      for (const w of options.where) {
        q = q.where(w.field, w.op, w.value);
      }
    }
    if (options?.limit) {
      q = q.limit(options.limit);
    }
    const snap = await runner.get(q);
    return snap.docs.map((d) => ({
      exists: d.exists,
      id: d.id,
      data: () => d.data() as Record<string, unknown>,
    }));
  };

  return {
    get: async (collectionPath, docId) => {
      const snap = await colRef(collectionPath).doc(docId).get();
      return {
        exists: snap.exists,
        id: snap.id,
        data: () => snap.data() as Record<string, unknown> | undefined,
      };
    },
    list: async (collectionPath, options) => {
      return runListQuery({ get: (q) => q.get() }, collectionPath, options);
    },
    set: async (collectionPath, docId, data, options) => {
      const ref = colRef(collectionPath).doc(docId);
      if (options?.merge) {
        await ref.set(data, { merge: true });
      } else {
        await ref.set(data);
      }
    },
    runTransaction: async <T>(
      fn: (tx: {
        get: (collectionPath: string, docId: string) => Promise<StoreDocSnapshot>;
        list: (collectionPath: string, options?: StoreQueryOptions) => Promise<StoreDocSnapshot[]>;
        set: (
          collectionPath: string,
          docId: string,
          data: Record<string, unknown>,
          options?: { merge?: boolean }
        ) => void;
        update: (collectionPath: string, docId: string, data: Record<string, unknown>) => void;
      }) => Promise<T>
    ) => {
      return firestore.runTransaction(async (adminTx) => {
        return fn({
          get: async (collectionPath, docId) => {
            const snap = await adminTx.get(colRef(collectionPath).doc(docId));
            return {
              exists: snap.exists,
              id: snap.id,
              data: () => snap.data() as Record<string, unknown> | undefined,
            };
          },
          list: async (collectionPath, options) => {
            return runListQuery(adminTx, collectionPath, options);
          },
          set: (collectionPath, docId, data, options) => {
            const ref = colRef(collectionPath).doc(docId);
            if (options?.merge) {
              adminTx.set(ref, data, { merge: true });
            } else {
              adminTx.set(ref, data);
            }
          },
          update: (collectionPath, docId, data) => {
            const ref = colRef(collectionPath).doc(docId);
            adminTx.update(ref, data);
          },
        });
      });
    },
  };
}

export function roundUsd(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 10000) / 10000;
}

export function roundCents(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

export function sanitizeId(raw: unknown, prefix: string): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s && SAFE_ID_RE.test(s)) return s;
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function isValidSafeId(raw: unknown): raw is string {
  return typeof raw === 'string' && SAFE_ID_RE.test(raw.trim());
}
