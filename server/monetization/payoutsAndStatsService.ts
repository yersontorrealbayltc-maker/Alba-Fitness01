import { Timestamp } from 'firebase-admin/firestore';
import {
  DEFAULT_MIN_PAYOUT_USD,
  isValidSafeId,
  roundCents,
  roundUsd,
  sanitizeId,
  type MonetizationPeriodKey,
  type MonetizationStoreAdapter,
  type PayoutReviewStatus,
} from './typesAndStore.js';

export async function requestCreatorPayout(
  store: MonetizationStoreAdapter,
  params: {
    creatorId: string;
    destinationLabel: string;
    method: string;
    idempotencyKey?: string;
    requestedAmountUsd?: number;
    nowMs?: number;
  }
): Promise<{
  ok: boolean;
  payoutId: string;
  amountUsd: number;
  status: PayoutReviewStatus;
  deduplicated: boolean;
}> {
  if (!isValidSafeId(params.creatorId)) {
    throw new Error('INVALID_CREATOR_ID: creatorId inválido.');
  }
  const creatorId = params.creatorId.trim();
  const destinationLabel = params.destinationLabel.trim().slice(0, 120);
  if (destinationLabel.length < 4) {
    throw new Error('INVALID_DESTINATION: Indica un destino o cuenta válida para el retiro.');
  }
  const nowMs = params.nowMs ?? Date.now();
  const nowTs = Timestamp.fromMillis(nowMs);
  const idem = params.idempotencyKey?.trim()
    ? sanitizeId(params.idempotencyKey, 'pay')
    : `pay_${creatorId.slice(0, 18)}_${nowMs}`;

  return store.runTransaction(async (tx) => {
    const existingPayout = await tx.get('creatorPayouts', idem);
    if (existingPayout.exists) {
      const existingData = existingPayout.data() || {};
      return {
        ok: true,
        payoutId: idem,
        amountUsd: Number(existingData.amountUsd) || 0,
        status: (existingData.status as PayoutReviewStatus) || 'pending_review',
        deduplicated: true,
      };
    }

    const [settingsSnap, statsSnap] = await Promise.all([
      tx.get('gymSettings', 'monetization'),
      tx.get(`users/${creatorId}/creatorStats`, 'monetization'),
    ]);
    const minPayoutUsd = Math.max(
      DEFAULT_MIN_PAYOUT_USD,
      Number(settingsSnap.data()?.minPayoutUsd) || DEFAULT_MIN_PAYOUT_USD
    );

    const stats = statsSnap.data() || {};
    if (stats.payoutLock === true) {
      throw new Error('PAYOUT_LOCKED: Hay una solicitud de retiro en curso para tu cuenta.');
    }

    const confirmedAvailableUsd = roundCents(Number(stats.confirmedAvailableUsd) || 0);
    if (confirmedAvailableUsd < minPayoutUsd) {
      throw new Error(
        `INSUFFICIENT_CONFIRMED_BALANCE: Saldo confirmado disponible $${confirmedAvailableUsd.toFixed(2)} USD; el mínimo de retiro es $${minPayoutUsd.toFixed(2)} USD.`
      );
    }

    const amountUsd = params.requestedAmountUsd
      ? roundCents(Math.min(confirmedAvailableUsd, params.requestedAmountUsd))
      : confirmedAvailableUsd;

    if (amountUsd < minPayoutUsd) {
      throw new Error(
        `INSUFFICIENT_CONFIRMED_BALANCE: El monto solicitado ($${amountUsd.toFixed(2)}) debe ser al menos $${minPayoutUsd.toFixed(2)} USD.`
      );
    }

    const nextAvailable = roundCents(confirmedAvailableUsd - amountUsd);
    const nextReserved = roundCents((Number(stats.reservedForPayoutUsd) || 0) + amountUsd);

    tx.set('creatorPayouts', idem, {
      id: idem,
      userId: creatorId,
      creatorId,
      amountUsd,
      currency: 'USD',
      method: (params.method || 'paypal_o_transferencia').slice(0, 60),
      destinationLabel,
      status: 'pending_review',
      idempotencyKey: idem,
      createdAtMs: nowMs,
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    tx.set(
      `users/${creatorId}/creatorStats`,
      'monetization',
      {
        userId: creatorId,
        confirmedAvailableUsd: nextAvailable,
        reservedForPayoutUsd: nextReserved,
        payoutLock: false,
        updatedAt: nowTs,
      },
      { merge: true }
    );

    return {
      ok: true,
      payoutId: idem,
      amountUsd,
      status: 'pending_review',
      deduplicated: false,
    };
  });
}

export async function reviewCreatorPayout(
  store: MonetizationStoreAdapter,
  params: {
    payoutId: string;
    adminEmail: string;
    decision: 'in_review' | 'approved' | 'paid' | 'rejected';
    adminNote?: string;
    nowMs?: number;
  }
): Promise<{
  ok: boolean;
  payoutId: string;
  status: PayoutReviewStatus;
  amountUsd: number;
}> {
  if (!isValidSafeId(params.payoutId)) {
    throw new Error('INVALID_PAYOUT_ID: payoutId inválido.');
  }
  const payoutId = params.payoutId.trim();
  const nowMs = params.nowMs ?? Date.now();
  const nowTs = Timestamp.fromMillis(nowMs);

  return store.runTransaction(async (tx) => {
    const payoutSnap = await tx.get('creatorPayouts', payoutId);
    if (!payoutSnap.exists) {
      throw new Error('PAYOUT_NOT_FOUND: Solicitud de retiro no encontrada.');
    }
    const payout = payoutSnap.data() || {};
    const currentStatus = (payout.status as PayoutReviewStatus) || 'pending_review';
    const creatorId = String(payout.creatorId || payout.userId || '');
    const amountUsd = roundCents(Number(payout.amountUsd) || 0);

    if (currentStatus === 'paid' || currentStatus === 'rejected') {
      throw new Error(`PAYOUT_FINALIZED: El retiro ya fue cerrado en estado ${currentStatus}.`);
    }

    const statsSnap = await tx.get(`users/${creatorId}/creatorStats`, 'monetization');
    const stats = statsSnap.data() || {};
    const reserved = roundCents(Number(stats.reservedForPayoutUsd) || 0);
    const available = roundCents(Number(stats.confirmedAvailableUsd) || 0);
    const paidTotal = roundCents(Number(stats.lifetimePaidUsd) || 0);

    if (params.decision === 'rejected') {
      tx.set(
        `users/${creatorId}/creatorStats`,
        'monetization',
        {
          userId: creatorId,
          reservedForPayoutUsd: roundCents(Math.max(0, reserved - amountUsd)),
          confirmedAvailableUsd: roundCents(available + amountUsd),
          updatedAt: nowTs,
        },
        { merge: true }
      );
    } else if (params.decision === 'paid') {
      tx.set(
        `users/${creatorId}/creatorStats`,
        'monetization',
        {
          userId: creatorId,
          reservedForPayoutUsd: roundCents(Math.max(0, reserved - amountUsd)),
          lifetimePaidUsd: roundCents(paidTotal + amountUsd),
          updatedAt: nowTs,
        },
        { merge: true }
      );
    }

    tx.update('creatorPayouts', payoutId, {
      status: params.decision,
      reviewedBy: params.adminEmail,
      adminNote: (params.adminNote || '').slice(0, 240),
      reviewedAtMs: nowMs,
      updatedAt: nowTs,
    });

    return {
      ok: true,
      payoutId,
      status: params.decision,
      amountUsd,
    };
  });
}

export function resolvePeriodWindow(
  period: MonetizationPeriodKey,
  nowMs = Date.now(),
  customStartMs?: number,
  customEndMs?: number
): { startMs: number; endMs: number; label: string } {
  const d = new Date(nowMs);
  const startOfToday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  switch (period) {
    case 'today':
      return { startMs: startOfToday, endMs: nowMs, label: 'Hoy' };
    case '7d':
      return { startMs: nowMs - 7 * 24 * 60 * 60 * 1000, endMs: nowMs, label: 'Últimos 7 días' };
    case 'this_month':
      return {
        startMs: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1),
        endMs: nowMs,
        label: 'Este mes',
      };
    case 'last_month': {
      const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1);
      const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 1;
      return { startMs: start, endMs: end, label: 'Mes pasado' };
    }
    case 'custom': {
      const s = Number.isFinite(customStartMs) ? Number(customStartMs) : nowMs - 30 * 86400_000;
      const e = Number.isFinite(customEndMs) ? Number(customEndMs) : nowMs;
      return { startMs: Math.min(s, e), endMs: Math.max(s, e), label: 'Personalizado' };
    }
    case '30d':
    default:
      return { startMs: nowMs - 30 * 24 * 60 * 60 * 1000, endMs: nowMs, label: 'Últimos 30 días' };
  }
}

export async function getCreatorDashboardStats(
  store: MonetizationStoreAdapter,
  params: {
    creatorId: string;
    period?: MonetizationPeriodKey;
    startMs?: number;
    endMs?: number;
    nowMs?: number;
  }
) {
  const creatorId = params.creatorId.trim();
  const window = resolvePeriodWindow(
    params.period || '30d',
    params.nowMs ?? Date.now(),
    params.startMs,
    params.endMs
  );

  const [statsSnap, impsSnaps, vidSnaps, ledgerSnaps, payoutsSnaps, alertsSnaps] = await Promise.all([
    store.get(`users/${creatorId}/creatorStats`, 'monetization'),
    store.list('creatorAdImpressions', {
      where: [{ field: 'creatorId', op: '==', value: creatorId }],
      limit: 1000,
    }),
    store.list('creatorVideoMetrics', {
      where: [{ field: 'creatorId', op: '==', value: creatorId }],
      limit: 200,
    }),
    store.list(`users/${creatorId}/creatorLedger`, { limit: 200 }),
    store.list('creatorPayouts', {
      where: [{ field: 'creatorId', op: '==', value: creatorId }],
      limit: 100,
    }),
    store.list('adFraudAlerts', {
      where: [{ field: 'creatorId', op: '==', value: creatorId }],
      limit: 100,
    }),
  ]);

  const stats = statsSnap.data() || {};
  const periodImps = impsSnaps
    .map((d) => d.data() || {})
    .filter((d) => {
      const ts = Number(d.createdAtMs || 0);
      return ts >= window.startMs && ts <= window.endMs;
    });

  let periodValidAdViews = 0;
  let periodInvalidatedViews = 0;
  let periodEstimatedNetUsd = 0;
  let periodConfirmedNetUsd = 0;

  for (const imp of periodImps) {
    if (imp.status === 'invalidated') {
      periodInvalidatedViews += 1;
    } else if (imp.status === 'confirmed') {
      periodValidAdViews += 1;
      periodConfirmedNetUsd = roundUsd(periodConfirmedNetUsd + (Number(imp.creatorNetUsd) || 0));
    } else if (imp.status === 'pending_reconciliation' || imp.status === 'estimated') {
      periodValidAdViews += 1;
      periodEstimatedNetUsd = roundUsd(periodEstimatedNetUsd + (Number(imp.creatorNetUsd) || 0));
    }
  }

  const periodRpmUsd =
    periodValidAdViews > 0
      ? roundCents(((periodEstimatedNetUsd + periodConfirmedNetUsd) / periodValidAdViews) * 1000)
      : 0;

  return {
    creatorId,
    period: {
      key: params.period || '30d',
      label: window.label,
      startMs: window.startMs,
      endMs: window.endMs,
    },
    balances: {
      estimatedPendingUsd: roundCents(Number(stats.estimatedPendingUsd) || 0),
      confirmedAvailableUsd: roundCents(Number(stats.confirmedAvailableUsd) || 0),
      reservedForPayoutUsd: roundCents(Number(stats.reservedForPayoutUsd) || 0),
      lifetimeConfirmedUsd: roundCents(Number(stats.lifetimeConfirmedUsd) || 0),
      lifetimePaidUsd: roundCents(Number(stats.lifetimePaidUsd) || 0),
      minPayoutUsd: DEFAULT_MIN_PAYOUT_USD,
      canRequestPayout: roundCents(Number(stats.confirmedAvailableUsd) || 0) >= DEFAULT_MIN_PAYOUT_USD,
    },
    totals: {
      totalOrganicViews: Number(stats.totalOrganicViews) || 0,
      totalValidAdViews: Number(stats.totalValidAdViews) || 0,
      pendingReconciliationCount: Number(stats.pendingReconciliationCount) || 0,
      activeFraudAlertsCount: alertsSnaps.filter((a) => a.data()?.status === 'pending_review').length,
    },
    periodSummary: {
      validAdViews: periodValidAdViews,
      invalidatedViews: periodInvalidatedViews,
      estimatedPendingUsd: roundCents(periodEstimatedNetUsd),
      confirmedNetUsd: roundCents(periodConfirmedNetUsd),
      netRpmUsd: periodRpmUsd,
    },
    videos: vidSnaps.map((v) => v.data() || {}),
    recentLedger: ledgerSnaps.map((l) => l.data() || {}),
    payouts: payoutsSnaps.map((p) => p.data() || {}),
  };
}

export async function getAdminMonetizationOverview(store: MonetizationStoreAdapter) {
  const [platformSnaps, creatorImpSnaps, payoutsSnaps, alertsSnaps] = await Promise.all([
    store.list('platformAdEvents', { limit: 500 }),
    store.list('creatorAdImpressions', { limit: 1000 }),
    store.list('creatorPayouts', { limit: 200 }),
    store.list('adFraudAlerts', { limit: 200 }),
  ]);

  let platformAdRevenueUsd = 0;
  for (const s of platformSnaps) {
    platformAdRevenueUsd = roundUsd(platformAdRevenueUsd + (Number(s.data()?.platformNetUsd) || 0));
  }

  let creatorGrossUsd = 0;
  let creatorNetEstimatedOrConfirmedUsd = 0;
  let creatorPlatformCommissionUsd = 0;
  const pendingByCreator = new Map<string, { creatorId: string; count: number; estimatedNetUsd: number }>();

  for (const s of creatorImpSnaps) {
    const d = s.data() || {};
    if (d.status === 'invalidated') continue;
    creatorGrossUsd = roundUsd(creatorGrossUsd + (Number(d.grossEstimatedUsd) || 0));
    creatorNetEstimatedOrConfirmedUsd = roundUsd(
      creatorNetEstimatedOrConfirmedUsd + (Number(d.creatorNetUsd) || 0)
    );
    creatorPlatformCommissionUsd = roundUsd(
      creatorPlatformCommissionUsd + (Number(d.platformCommissionUsd) || 0)
    );

    if (d.status === 'pending_reconciliation' || d.status === 'estimated') {
      const cid = String(d.creatorId || '');
      if (cid) {
        const cur = pendingByCreator.get(cid) || { creatorId: cid, count: 0, estimatedNetUsd: 0 };
        cur.count += 1;
        cur.estimatedNetUsd = roundCents(cur.estimatedNetUsd + (Number(d.creatorNetUsd) || 0));
        pendingByCreator.set(cid, cur);
      }
    }
  }

  return {
    platformAdRevenueUsd: roundCents(platformAdRevenueUsd),
    creatorGrossUsd: roundCents(creatorGrossUsd),
    creatorNetUsd: roundCents(creatorNetEstimatedOrConfirmedUsd),
    albaCommissionFromCreatorsUsd: roundCents(creatorPlatformCommissionUsd),
    pendingReconciliationByCreator: Array.from(pendingByCreator.values()),
    payouts: payoutsSnaps.map((p) => p.data() || {}),
    fraudAlerts: alertsSnaps.map((a) => a.data() || {}),
  };
}

export async function reviewFraudAlert(
  store: MonetizationStoreAdapter,
  params: {
    alertId: string;
    adminEmail: string;
    decision: 'dismissed' | 'confirmed_fraud';
    note?: string;
    nowMs?: number;
  }
): Promise<{ ok: boolean; alertId: string; status: string }> {
  if (!isValidSafeId(params.alertId)) {
    throw new Error('INVALID_ALERT_ID: alertId inválido.');
  }
  const nowMs = params.nowMs ?? Date.now();
  const alertSnap = await store.get('adFraudAlerts', params.alertId);
  if (!alertSnap.exists) {
    throw new Error('ALERT_NOT_FOUND: Alerta antifraude no encontrada.');
  }
  await store.set(
    'adFraudAlerts',
    params.alertId,
    {
      status: params.decision,
      reviewedBy: params.adminEmail,
      reviewNote: (params.note || '').slice(0, 240),
      reviewedAtMs: nowMs,
      updatedAt: Timestamp.fromMillis(nowMs),
    },
    { merge: true }
  );
  return {
    ok: true,
    alertId: params.alertId,
    status: params.decision,
  };
}
