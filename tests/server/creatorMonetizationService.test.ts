import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createFirestoreMonetizationAdapter,
  getAdminMonetizationOverview,
  getCreatorDashboardStats,
  reconcileCreatorImpressions,
  recordMonetizationAdEvent,
  requestCreatorPayout,
  resolvePeriodWindow,
  reviewCreatorPayout,
  reviewFraudAlert,
  type MonetizationStoreAdapter,
} from '../../server/creatorMonetizationService';

function createMockAdminMonetizationFirestore(
  initial: Record<string, Record<string, Record<string, unknown>>> = {}
) {
  const db = new Map<string, Map<string, Record<string, unknown>>>();
  for (const [col, docs] of Object.entries(initial)) {
    const map = new Map<string, Record<string, unknown>>();
    for (const [id, data] of Object.entries(docs)) {
      map.set(id, structuredClone(data));
    }
    db.set(col, map);
  }

  const getCol = (colPath: string) => {
    let map = db.get(colPath);
    if (!map) {
      map = new Map();
      db.set(colPath, map);
    }
    return map;
  };

  interface QueryLike {
    __colPath: string;
    __filters: Array<{ field: string; op: string; value: unknown }>;
    __limit?: number;
    where: (field: string, op: string, value: unknown) => QueryLike;
    limit: (n: number) => QueryLike;
    get: () => Promise<{ docs: Array<{ exists: boolean; id: string; data: () => Record<string, unknown> }> }>;
  }

  const executeQuery = (q: QueryLike) => {
    const entries = Array.from(getCol(q.__colPath).entries()).filter(([, data]) => {
      return q.__filters.every((f) => {
        const val = data[f.field];
        if (f.op === '==') return val === f.value;
        if (f.op === '>=') return Number(val) >= Number(f.value);
        if (f.op === '<=') return Number(val) <= Number(f.value);
        if (f.op === '>') return Number(val) > Number(f.value);
        return false;
      });
    });
    const sliced = q.__limit ? entries.slice(0, q.__limit) : entries;
    return {
      docs: sliced.map(([id, data]) => ({
        exists: true,
        id,
        data: () => structuredClone(data),
      })),
    };
  };

  const makeQuery = (colPath: string): QueryLike => {
    const q: QueryLike = {
      __colPath: colPath,
      __filters: [],
      where(field, op, value) {
        const next: QueryLike = {
          ...this,
          __filters: [...this.__filters, { field, op, value }],
        };
        return next;
      },
      limit(n) {
        const next: QueryLike = {
          ...this,
          __limit: n,
        };
        return next;
      },
      get: async () => executeQuery(q),
    };
    return q;
  };

  const firestoreMock = {
    collection: vi.fn((colPath: string) => {
      const baseQuery = makeQuery(colPath);
      return {
        ...baseQuery,
        doc: vi.fn((docId: string) => ({
          __colPath: colPath,
          __docId: docId,
          get: async () => {
            const data = getCol(colPath).get(docId);
            return {
              exists: Boolean(data),
              id: docId,
              data: () => (data ? structuredClone(data) : undefined),
            };
          },
          set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
            const col = getCol(colPath);
            if (opts?.merge && col.has(docId)) {
              col.set(docId, { ...col.get(docId)!, ...structuredClone(data) });
            } else {
              col.set(docId, structuredClone(data));
            }
          },
        })),
      };
    }),
    runTransaction: vi.fn(async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const staged: Array<() => void> = [];
      const adminTx = {
        get: vi.fn(async (target: { __colPath: string; __docId?: string; __filters?: QueryLike['__filters']; __limit?: number }) => {
          if (target.__docId !== undefined) {
            const data = getCol(target.__colPath).get(target.__docId);
            return {
              exists: Boolean(data),
              id: target.__docId,
              data: () => (data ? structuredClone(data) : undefined),
            };
          }
          return executeQuery(target as unknown as QueryLike);
        }),
        set: vi.fn(
          (
            ref: { __colPath: string; __docId: string },
            data: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => {
            staged.push(() => {
              const col = getCol(ref.__colPath);
              if (opts?.merge && col.has(ref.__docId)) {
                col.set(ref.__docId, { ...col.get(ref.__docId)!, ...structuredClone(data) });
              } else {
                col.set(ref.__docId, structuredClone(data));
              }
            });
          }
        ),
        update: vi.fn((ref: { __colPath: string; __docId: string }, data: Record<string, unknown>) => {
          staged.push(() => {
            const col = getCol(ref.__colPath);
            const cur = col.get(ref.__docId);
            if (!cur) throw new Error(`Missing ${ref.__colPath}/${ref.__docId}`);
            col.set(ref.__docId, { ...cur, ...structuredClone(data) });
          });
        }),
      };

      const res = await fn(adminTx);
      for (const apply of staged) apply();
      return res;
    }),
  };

  return { db, firestoreMock };
}

describe('server/creatorMonetizationService.ts (Mocks de Firebase Admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cubre ciclo completo exitoso: impresión válida 80/20, reconciliación, retiro, aprobación/pago, dashboard y overview admin', async () => {
    const { db, firestoreMock } = createMockAdminMonetizationFirestore({
      communityPosts: {
        vid_1: { id: 'vid_1', authorId: 'creator_1', mediaType: 'video', content: 'Sentadilla técnica' },
      },
      gymSettings: {
        monetization: { creatorGrossUsdPerBlock: 2.0, minPayoutUsd: 10 },
      },
      'users/creator_1/creatorStats': {
        monetization: {
          userId: 'creator_1',
          confirmedAvailableUsd: 14.5,
          estimatedPendingUsd: 0,
          totalOrganicViews: 0,
          totalValidAdViews: 0,
        },
      },
    });
    const store = createFirestoreMonetizationAdapter(
      firestoreMock as unknown as import('firebase-admin/firestore').Firestore
    );
    const t0 = 1760000000_000;

    // 1. Platform organic + platform paid ad -> 0 creator credit (100% Alba)
    const platOrg = await recordMonetizationAdEvent(store, {
      viewerUid: 'v1',
      adSlot: 'platform_ad',
      eventType: 'organic_view',
      nowMs: t0,
    });
    expect(platOrg.creatorNetEstimatedUsd).toBe(0);
    expect(platOrg.platformGrossEstimatedUsd).toBe(0);

    const platPaid = await recordMonetizationAdEvent(store, {
      viewerUid: 'v1',
      adSlot: 'platform_ad',
      eventType: 'ad_completed',
      estimatedGrossUsd: 0.04,
      nowMs: t0 + 100,
    });
    expect(platPaid.creatorNetEstimatedUsd).toBe(0);
    expect(platPaid.platformGrossEstimatedUsd).toBe(0.04);

    // 2. Creator video ad_completed with clamped gross amount (0.5 -> clamped to 0.05)
    const adRes = await recordMonetizationAdEvent(store, {
      viewerUid: 'viewer_1',
      adSlot: 'creator_video_ad',
      eventType: 'ad_completed',
      postId: 'vid_1',
      creatorId: 'creator_1',
      sessionId: 'sess_1',
      durationWatchedSec: 12,
      estimatedGrossUsd: 0.5, // boundary upper clamp to 0.05
      nowMs: t0 + 1000,
    });
    expect(adRes.ok).toBe(true);
    expect(adRes.recorded).toBe(true);
    expect(adRes.status).toBe('pending_reconciliation');
    expect(adRes.platformGrossEstimatedUsd).toBe(0.05);
    expect(adRes.creatorNetEstimatedUsd).toBe(0.04); // 80% of 0.05

    // 3. Reconcile impressions
    const rec = await reconcileCreatorImpressions(store, {
      creatorId: 'creator_1',
      adminEmail: 'yersontorrealbayltc@gmail.com',
      nowMs: t0 + 5000,
    });
    expect(rec.reconciledCount).toBe(1);
    expect(rec.grossConfirmedUsd).toBe(0.05);
    expect(rec.creatorNetConfirmedUsd).toBe(0.04);
    expect(rec.platformCommissionUsd).toBe(0.01);
    expect(rec.ledgerId).toBeTruthy();

    // Calling reconcile again when empty returns 0 reconciled and null ledgerId
    const emptyRec = await reconcileCreatorImpressions(store, {
      creatorId: 'creator_1',
      adminEmail: 'yersontorrealbayltc@gmail.com',
      nowMs: t0 + 6000,
    });
    expect(emptyRec.reconciledCount).toBe(0);
    expect(emptyRec.ledgerId).toBeNull();

    // 4. Request payout with explicit idempotency key and verify duplicate protection
    const payout1 = await requestCreatorPayout(store, {
      creatorId: 'creator_1',
      destinationLabel: 'PayPal creator@alba.test',
      method: 'paypal',
      idempotencyKey: 'idem_pay_1',
      requestedAmountUsd: 12.0,
      nowMs: t0 + 10000,
    });
    expect(payout1.ok).toBe(true);
    expect(payout1.amountUsd).toBe(12);
    expect(payout1.deduplicated).toBe(false);

    const payoutDup = await requestCreatorPayout(store, {
      creatorId: 'creator_1',
      destinationLabel: 'PayPal creator@alba.test',
      method: 'paypal',
      idempotencyKey: 'idem_pay_1',
      requestedAmountUsd: 12.0,
      nowMs: t0 + 11000,
    });
    expect(payoutDup.deduplicated).toBe(true);
    expect(payoutDup.amountUsd).toBe(12);

    // 5. Admin reviews payout -> in_review -> paid
    const inRev = await reviewCreatorPayout(store, {
      payoutId: 'idem_pay_1',
      adminEmail: 'yersontorrealbayltc@gmail.com',
      decision: 'in_review',
      adminNote: 'Verificando identidad',
      nowMs: t0 + 12000,
    });
    expect(inRev.status).toBe('in_review');

    const paid = await reviewCreatorPayout(store, {
      payoutId: 'idem_pay_1',
      adminEmail: 'yersontorrealbayltc@gmail.com',
      decision: 'paid',
      nowMs: t0 + 13000,
    });
    expect(paid.status).toBe('paid');
    expect(db.get('users/creator_1/creatorStats')?.get('monetization')?.lifetimePaidUsd).toBe(12);

    // Finalized payout cannot be reviewed again
    await expect(
      reviewCreatorPayout(store, {
        payoutId: 'idem_pay_1',
        adminEmail: 'yersontorrealbayltc@gmail.com',
        decision: 'rejected',
      })
    ).rejects.toThrow(/PAYOUT_FINALIZED/);

    // 6. Dashboard stats & Admin overview
    const dash = await getCreatorDashboardStats(store, {
      creatorId: 'creator_1',
      period: '30d',
      nowMs: t0 + 20000,
    });
    expect(dash.balances.lifetimePaidUsd).toBe(12);
    expect(dash.periodSummary.validAdViews).toBe(1);
    expect(dash.periodSummary.confirmedNetUsd).toBe(0.04);

    const overview = await getAdminMonetizationOverview(store);
    expect(overview.creatorGrossUsd).toBe(0.05);
    expect(overview.albaCommissionFromCreatorsUsd).toBe(0.01);
    expect(overview.payouts).toHaveLength(1);
  });

  it('maneja rechazo de retiro (restaura saldo), invalidación en reconciliación y revisión de alerta antifraude', async () => {
    const { db, firestoreMock } = createMockAdminMonetizationFirestore({
      communityPosts: {
        vid_2: { id: 'vid_2', userId: 'c2', mediaUrl: 'https://cdn.alba/v.mp4' },
      },
      'users/c2/creatorStats': {
        monetization: { userId: 'c2', confirmedAvailableUsd: 25 },
      },
      creatorAdImpressions: {
        imp_a: {
          id: 'imp_a',
          creatorId: 'c2',
          postId: 'vid_2',
          status: 'pending_reconciliation',
          grossEstimatedUsd: 0.01,
          creatorNetUsd: 0.008,
          platformCommissionUsd: 0.002,
        },
        imp_b: {
          id: 'imp_b',
          creatorId: 'c2',
          postId: 'vid_2',
          status: 'estimated',
          grossEstimatedUsd: 0.002,
          creatorNetUsd: 0.0016,
          platformCommissionUsd: 0.0004,
        },
      },
    });
    const store = createFirestoreMonetizationAdapter(
      firestoreMock as unknown as import('firebase-admin/firestore').Firestore
    );

    // Self-view generates fraud alert (without banning creator)
    const selfFraud = await recordMonetizationAdEvent(store, {
      viewerUid: 'c2',
      adSlot: 'creator_video_ad',
      eventType: 'ad_completed',
      postId: 'vid_2',
      creatorId: 'c2',
      sessionId: 'self_1',
      durationWatchedSec: 10,
      nowMs: 1760000000_000,
    });
    expect(selfFraud.fraudFlagged).toBe(true);
    expect(selfFraud.status).toBe('invalidated');

    const alertId = `alert_${selfFraud.impressionId}`;
    const dismissed = await reviewFraudAlert(store, {
      alertId,
      adminEmail: 'yersontorrealbayltc@gmail.com',
      decision: 'dismissed',
      note: 'Prueba QA interna',
    });
    expect(dismissed.status).toBe('dismissed');

    // Reconcile with explicit invalidateIds
    const rec = await reconcileCreatorImpressions(store, {
      creatorId: 'c2',
      adminEmail: 'yersontorrealbayltc@gmail.com',
      invalidateIds: ['imp_a'],
    });
    expect(rec.invalidatedCount).toBe(1);
    expect(rec.reconciledCount).toBe(1);

    // Request payout & reject -> restores available balance
    const p = await requestCreatorPayout(store, {
      creatorId: 'c2',
      destinationLabel: 'Cuenta bancaria 0011',
      method: 'bank',
      idempotencyKey: 'pay_reject_1',
      requestedAmountUsd: 15,
    });
    expect(p.amountUsd).toBe(15);

    const rej = await reviewCreatorPayout(store, {
      payoutId: 'pay_reject_1',
      adminEmail: 'yersontorrealbayltc@gmail.com',
      decision: 'rejected',
      adminNote: 'Datos bancarios incompletos',
    });
    expect(rej.status).toBe('rejected');
    expect(db.get('users/c2/creatorStats')?.get('monetization')?.confirmedAvailableUsd).toBe(25);
    expect(db.get('users/c2/creatorStats')?.get('monetization')?.reservedForPayoutUsd).toBe(0);
  });

  it('valida importes límite, duración insuficiente, duplicados, errores de validación y fallos de Firebase Admin', async () => {
    const { firestoreMock } = createMockAdminMonetizationFirestore({
      communityPosts: {
        img_post: { id: 'img_post', authorId: 'c1', mediaType: 'image' },
        vid_other: { id: 'vid_other', authorId: 'other_creator', mediaType: 'video' },
        vid_ok: { id: 'vid_ok', authorId: 'c1', mediaType: 'video' },
      },
      'users/c1/creatorStats': {
        monetization: { confirmedAvailableUsd: 9.99 },
      },
      'users/c_locked/creatorStats': {
        monetization: { confirmedAvailableUsd: 50, payoutLock: true },
      },
    });
    const store = createFirestoreMonetizationAdapter(
      firestoreMock as unknown as import('firebase-admin/firestore').Firestore
    );

    await expect(
      recordMonetizationAdEvent(store, {
        viewerUid: 'v1',
        adSlot: 'creator_video_ad',
        eventType: 'ad_completed',
        postId: 'bad id with spaces!',
        creatorId: 'c1',
      })
    ).rejects.toThrow(/INVALID_CREATOR_AD_TARGET/);

    await expect(
      recordMonetizationAdEvent(store, {
        viewerUid: 'v1',
        adSlot: 'creator_video_ad',
        eventType: 'ad_completed',
        postId: 'nonexistent',
        creatorId: 'c1',
      })
    ).rejects.toThrow(/POST_NOT_FOUND/);

    await expect(
      recordMonetizationAdEvent(store, {
        viewerUid: 'v1',
        adSlot: 'creator_video_ad',
        eventType: 'ad_completed',
        postId: 'vid_other',
        creatorId: 'c1',
      })
    ).rejects.toThrow(/CREATOR_MISMATCH/);

    await expect(
      recordMonetizationAdEvent(store, {
        viewerUid: 'v1',
        adSlot: 'creator_video_ad',
        eventType: 'ad_completed',
        postId: 'img_post',
        creatorId: 'c1',
      })
    ).rejects.toThrow(/NOT_A_VIDEO/);

    // Short duration (<3s on ad_completed) yields 0 USD and status='estimated'
    const shortWatch = await recordMonetizationAdEvent(store, {
      viewerUid: 'v1',
      adSlot: 'creator_video_ad',
      eventType: 'ad_completed',
      postId: 'vid_ok',
      creatorId: 'c1',
      sessionId: 'sess_short',
      durationWatchedSec: 2,
    });
    expect(shortWatch.status).toBe('estimated');
    expect(shortWatch.creatorNetEstimatedUsd).toBe(0);

    // ad_impression (even >= 5s) never credits creator USD; only ad_completed >= 3s does
    const impressionOnly = await recordMonetizationAdEvent(store, {
      viewerUid: 'v1',
      adSlot: 'creator_video_ad',
      eventType: 'ad_impression',
      postId: 'vid_ok',
      creatorId: 'c1',
      sessionId: 'sess_imp_only',
      durationWatchedSec: 8,
    });
    expect(impressionOnly.status).toBe('estimated');
    expect(impressionOnly.creatorNetEstimatedUsd).toBe(0);
    expect(impressionOnly.platformGrossEstimatedUsd).toBe(0);

    // Duplicate impression -> recorded: false
    const dupShort = await recordMonetizationAdEvent(store, {
      viewerUid: 'v1',
      adSlot: 'creator_video_ad',
      eventType: 'ad_completed',
      postId: 'vid_ok',
      creatorId: 'c1',
      sessionId: 'sess_short',
      durationWatchedSec: 2,
    });
    expect(dupShort.recorded).toBe(false);

    // Boundary payout checks
    await expect(
      requestCreatorPayout(store, {
        creatorId: 'c1',
        destinationLabel: 'abc',
        method: 'paypal',
      })
    ).rejects.toThrow(/INVALID_DESTINATION/);

    await expect(
      requestCreatorPayout(store, {
        creatorId: 'c1',
        destinationLabel: 'PayPal valid@mail.com',
        method: 'paypal',
      })
    ).rejects.toThrow(/INSUFFICIENT_CONFIRMED_BALANCE/);

    await expect(
      requestCreatorPayout(store, {
        creatorId: 'c_locked',
        destinationLabel: 'PayPal locked@mail.com',
        method: 'paypal',
      })
    ).rejects.toThrow(/PAYOUT_LOCKED/);

    await expect(
      reviewCreatorPayout(store, {
        payoutId: 'nonexistent',
        adminEmail: 'admin@alba.test',
        decision: 'approved',
      })
    ).rejects.toThrow(/PAYOUT_NOT_FOUND/);

    await expect(
      reviewFraudAlert(store, {
        alertId: 'missing_alert',
        adminEmail: 'admin@alba.test',
        decision: 'confirmed_fraud',
      })
    ).rejects.toThrow(/ALERT_NOT_FOUND/);

    // Period windows
    const now = Date.UTC(2026, 10, 15, 12, 0, 0);
    expect(resolvePeriodWindow('today', now).label).toBe('Hoy');
    expect(resolvePeriodWindow('7d', now).label).toBe('Últimos 7 días');
    expect(resolvePeriodWindow('this_month', now).label).toBe('Este mes');
    expect(resolvePeriodWindow('last_month', now).label).toBe('Mes pasado');
    expect(resolvePeriodWindow('custom', now, now - 1000, now - 5000)).toEqual({
      startMs: now - 5000,
      endMs: now - 1000,
      label: 'Personalizado',
    });

    // Firebase Admin error propagation
    const brokenStore: MonetizationStoreAdapter = {
      get: async () => {
        throw new Error('ADMIN_NETWORK_UNAVAILABLE');
      },
      list: async () => [],
      set: async () => {},
      runTransaction: async () => {
        throw new Error('ADMIN_TX_ABORTED');
      },
    };
    await expect(
      recordMonetizationAdEvent(brokenStore, {
        viewerUid: 'v1',
        adSlot: 'creator_video_ad',
        eventType: 'ad_completed',
        postId: 'vid_ok',
        creatorId: 'c1',
      })
    ).rejects.toThrow(/ADMIN_NETWORK_UNAVAILABLE/);
  });
});
