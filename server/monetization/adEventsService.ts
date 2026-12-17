import crypto from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import {
  CREATOR_SHARE_PCT,
  isValidSafeId,
  PLATFORM_SHARE_PCT,
  roundCents,
  roundUsd,
  sanitizeId,
  type AdEventKind,
  type AdImpressionStatus,
  type AdSlotKind,
  type MonetizationStoreAdapter,
} from './typesAndStore.js';

export interface AdEventInput {
  viewerUid: string;
  adSlot: AdSlotKind;
  eventType: AdEventKind;
  postId?: string;
  creatorId?: string;
  sessionId?: string;
  durationWatchedSec?: number;
  estimatedGrossUsd?: number;
  surface?: string;
  nowMs?: number;
}

export interface AdEventOutcome {
  ok: boolean;
  recorded: boolean;
  adSlot: AdSlotKind;
  eventType: AdEventKind;
  status: AdImpressionStatus | 'organic_only';
  creatorNetEstimatedUsd: number;
  platformGrossEstimatedUsd: number;
  fraudFlagged: boolean;
  fraudReason?: string;
  impressionId?: string;
}

export async function recordMonetizationAdEvent(
  store: MonetizationStoreAdapter,
  input: AdEventInput
): Promise<AdEventOutcome> {
  const nowMs = input.nowMs ?? Date.now();
  const nowTs = Timestamp.fromMillis(nowMs);
  const viewerUid = sanitizeId(input.viewerUid, 'viewer');
  const adSlot: AdSlotKind = input.adSlot === 'creator_video_ad' ? 'creator_video_ad' : 'platform_ad';
  const eventType: AdEventKind =
    input.eventType === 'ad_completed'
      ? 'ad_completed'
      : input.eventType === 'ad_impression'
      ? 'ad_impression'
      : 'organic_view';
  const durationWatchedSec = Math.max(0, Math.min(3600, Number(input.durationWatchedSec) || 0));
  const surface = (input.surface || 'community').slice(0, 60);
  const sessionId = sanitizeId(input.sessionId, `sess_${nowMs}`);

  // 1. General app ads -> 100% Alba Fitness, zero creator credit ever
  if (adSlot === 'platform_ad') {
    const platformEventId = `plat_${sessionId}_${nowMs}_${crypto.randomBytes(3).toString('hex')}`;
    const grossUsd =
      eventType === 'organic_view'
        ? 0
        : roundUsd(
            Math.max(0.0005, Math.min(0.25, Number(input.estimatedGrossUsd) || 0.0025))
          );

    await store.set('platformAdEvents', platformEventId, {
      id: platformEventId,
      adSlot: 'platform_ad',
      eventType,
      viewerUid,
      surface,
      creatorId: null,
      creatorSharePct: 0,
      platformSharePct: 100,
      estimatedGrossUsd: grossUsd,
      platformNetUsd: grossUsd,
      status: eventType === 'organic_view' ? 'organic_only' : 'estimated',
      createdAtMs: nowMs,
      createdAt: nowTs,
    });

    return {
      ok: true,
      recorded: true,
      adSlot: 'platform_ad',
      eventType,
      status: eventType === 'organic_view' ? 'organic_only' : 'estimated',
      creatorNetEstimatedUsd: 0,
      platformGrossEstimatedUsd: grossUsd,
      fraudFlagged: false,
      impressionId: platformEventId,
    };
  }

  // 2. Creator video events MUST specify valid postId and creatorId
  if (!isValidSafeId(input.postId) || !isValidSafeId(input.creatorId)) {
    throw new Error('INVALID_CREATOR_AD_TARGET: postId y creatorId válidos son obligatorios para creator_video_ad.');
  }
  const postId = input.postId.trim();
  const creatorId = input.creatorId.trim();

  // Verify the post belongs to creatorId and is a video with monetization allowed
  const postSnap = await store.get('communityPosts', postId);
  if (!postSnap.exists) {
    throw new Error('POST_NOT_FOUND: La publicación de video indicada no existe.');
  }
  const postData = postSnap.data() || {};
  const postOwner =
    typeof postData.authorId === 'string'
      ? postData.authorId
      : typeof postData.userId === 'string'
      ? postData.userId
      : '';
  if (postOwner !== creatorId) {
    throw new Error('CREATOR_MISMATCH: El video no pertenece al creador especificado.');
  }
  const hasVideo = postData.mediaType === 'video' || Boolean(postData.mediaUrl && postData.mediaType !== 'image');
  if (!hasVideo) {
    throw new Error('NOT_A_VIDEO: Solo videos monetizables del creador pueden recibir creator_video_ad.');
  }

  const creatorStatsCol = `users/${creatorId}/creatorStats`;
  const videoMetricsCol = 'creatorVideoMetrics';

  // Raw organic view: track organic count ONLY; NEVER print money without valid completed ad
  if (eventType === 'organic_view') {
    await store.runTransaction(async (tx) => {
      const [statsSnap, vidSnap] = await Promise.all([
        tx.get(creatorStatsCol, 'monetization'),
        tx.get(videoMetricsCol, postId),
      ]);
      const stats = statsSnap.data() || {};
      const vid = vidSnap.data() || {};
      tx.set(
        creatorStatsCol,
        'monetization',
        {
          userId: creatorId,
          totalOrganicViews: Math.max(0, Number(stats.totalOrganicViews) || 0) + 1,
          updatedAt: nowTs,
        },
        { merge: true }
      );
      tx.set(
        videoMetricsCol,
        postId,
        {
          postId,
          creatorId,
          title: typeof postData.content === 'string' ? postData.content.slice(0, 90) : 'Video del creador',
          organicViews: Math.max(0, Number(vid.organicViews) || 0) + 1,
          updatedAtMs: nowMs,
          updatedAt: nowTs,
        },
        { merge: true }
      );
    });

    return {
      ok: true,
      recorded: true,
      adSlot: 'creator_video_ad',
      eventType: 'organic_view',
      status: 'organic_only',
      creatorNetEstimatedUsd: 0,
      platformGrossEstimatedUsd: 0,
      fraudFlagged: false,
    };
  }

  // Strictly credit 80/20 only on verified completed ads (>=3s) for eligible creator video posts
  const validAdDuration = eventType === 'ad_completed' && durationWatchedSec >= 3;
  const creatorTierEligible = postData.authorTier !== 'promedio';
  const dedupeKey = crypto
    .createHash('sha256')
    .update(`${viewerUid}::${postId}::${sessionId}::${eventType}`)
    .digest('hex')
    .slice(0, 24);
  const impressionId = `imp_${dedupeKey}`;

  return store.runTransaction(async (tx) => {
    const existingImp = await tx.get('creatorAdImpressions', impressionId);
    if (existingImp.exists) {
      return {
        ok: true,
        recorded: false,
        adSlot: 'creator_video_ad',
        eventType,
        status: (existingImp.data()?.status as AdImpressionStatus) || 'pending_reconciliation',
        creatorNetEstimatedUsd: 0,
        platformGrossEstimatedUsd: 0,
        fraudFlagged: false,
        impressionId,
      };
    }

    const recentWindowStart = nowMs - 60_000;
    const recentCreatorImps = await tx.list('creatorAdImpressions', {
      where: [{ field: 'creatorId', op: '==', value: creatorId }],
      limit: 80,
    });

    const recentByMinute = recentCreatorImps.filter(
      (d) => Number(d.data()?.createdAtMs || 0) >= recentWindowStart
    ).length;
    const recentSameViewer24h = recentCreatorImps.filter(
      (d) =>
        d.data()?.viewerUid === viewerUid &&
        Number(d.data()?.createdAtMs || 0) >= nowMs - 24 * 60 * 60 * 1000
    ).length;

    let fraudReason = '';
    if (viewerUid === creatorId) {
      fraudReason = 'Auto-reproducción de anuncio en video propio del creador.';
    } else if (recentByMinute >= 12) {
      fraudReason = `Pico anómalo de ${recentByMinute + 1} eventos en 60s para el mismo creador.`;
    } else if (recentSameViewer24h >= 10) {
      fraudReason = `Repetición excesiva del mismo visor (${recentSameViewer24h + 1} veces/24h).`;
    }

    const isFraud = Boolean(fraudReason);
    const isMonetizable = !isFraud && validAdDuration && creatorTierEligible;

    // Estimated gross USD based on configured ad RPM or explicit server-bounded CPM (~$2.00 RPM default -> $0.002/valid completed ad)
    const settingsSnap = await tx.get('gymSettings', 'monetization');
    const settingsData = settingsSnap.data() || {};
    const rpmGross = Math.max(
      0.5,
      Math.min(25, Number(settingsData.creatorGrossUsdPerBlock) || 2.0)
    );
    const computedGross = isMonetizable
      ? roundUsd(
          Math.min(
            0.05,
            Math.max(0.0005, Number(input.estimatedGrossUsd) || rpmGross / 1000)
          )
        )
      : 0;
    const platformCommissionUsd = roundUsd((computedGross * PLATFORM_SHARE_PCT) / 100);
    const creatorNetUsd = roundUsd(computedGross - platformCommissionUsd);

    const status: AdImpressionStatus = isFraud
      ? 'invalidated'
      : isMonetizable
      ? 'pending_reconciliation'
      : 'estimated';

    tx.set('creatorAdImpressions', impressionId, {
      id: impressionId,
      adSlot: 'creator_video_ad',
      eventType,
      creatorId,
      postId,
      viewerUid,
      sessionId,
      durationWatchedSec,
      status,
      grossEstimatedUsd: computedGross,
      creatorSharePct: CREATOR_SHARE_PCT,
      platformSharePct: PLATFORM_SHARE_PCT,
      creatorNetUsd,
      platformCommissionUsd,
      fraudFlagged: isFraud,
      fraudReason: fraudReason || null,
      createdAtMs: nowMs,
      createdAt: nowTs,
    });

    if (isFraud) {
      // IMPORTANT: Record fraud alert WITHOUT auto-banning or deleting the creator
      const alertId = `alert_${impressionId}`;
      tx.set('adFraudAlerts', alertId, {
        id: alertId,
        creatorId,
        postId,
        viewerUid,
        impressionId,
        reason: fraudReason,
        status: 'pending_review',
        autoActionTaken: 'impression_excluded_from_earnings_only',
        createdAtMs: nowMs,
        createdAt: nowTs,
      });
    }

    const [statsSnap, vidSnap] = await Promise.all([
      tx.get(creatorStatsCol, 'monetization'),
      tx.get(videoMetricsCol, postId),
    ]);
    const stats = statsSnap.data() || {};
    const vid = vidSnap.data() || {};

    tx.set(
      creatorStatsCol,
      'monetization',
      {
        userId: creatorId,
        totalValidAdViews:
          Math.max(0, Number(stats.totalValidAdViews) || 0) + (isMonetizable ? 1 : 0),
        pendingReconciliationCount:
          Math.max(0, Number(stats.pendingReconciliationCount) || 0) + (isMonetizable ? 1 : 0),
        estimatedPendingUsd: roundUsd(
          (Number(stats.estimatedPendingUsd) || 0) + creatorNetUsd
        ),
        activeFraudAlertsCount:
          Math.max(0, Number(stats.activeFraudAlertsCount) || 0) + (isFraud ? 1 : 0),
        updatedAt: nowTs,
      },
      { merge: true }
    );

    tx.set(
      videoMetricsCol,
      postId,
      {
        postId,
        creatorId,
        title: typeof postData.content === 'string' ? postData.content.slice(0, 90) : 'Video del creador',
        validAdViews: Math.max(0, Number(vid.validAdViews) || 0) + (isMonetizable ? 1 : 0),
        estimatedPendingUsd: roundUsd((Number(vid.estimatedPendingUsd) || 0) + creatorNetUsd),
        confirmedUsd: roundUsd(Number(vid.confirmedUsd) || 0),
        invalidatedViews: Math.max(0, Number(vid.invalidatedViews) || 0) + (isFraud ? 1 : 0),
        updatedAtMs: nowMs,
        updatedAt: nowTs,
      },
      { merge: true }
    );

    return {
      ok: true,
      recorded: true,
      adSlot: 'creator_video_ad',
      eventType,
      status,
      creatorNetEstimatedUsd: creatorNetUsd,
      platformGrossEstimatedUsd: computedGross,
      fraudFlagged: isFraud,
      fraudReason: fraudReason || undefined,
      impressionId,
    };
  });
}

export interface ReconcileImpressionsResult {
  ok: boolean;
  creatorId: string;
  reconciledCount: number;
  invalidatedCount: number;
  grossConfirmedUsd: number;
  creatorNetConfirmedUsd: number;
  platformCommissionUsd: number;
  ledgerId: string | null;
}

export async function reconcileCreatorImpressions(
  store: MonetizationStoreAdapter,
  params: {
    creatorId: string;
    adminEmail: string;
    invalidateIds?: string[];
    nowMs?: number;
  }
): Promise<ReconcileImpressionsResult> {
  if (!isValidSafeId(params.creatorId)) {
    throw new Error('INVALID_CREATOR_ID: creatorId inválido.');
  }
  const creatorId = params.creatorId.trim();
  const invalidateSet = new Set(params.invalidateIds || []);
  const nowMs = params.nowMs ?? Date.now();
  const nowTs = Timestamp.fromMillis(nowMs);

  return store.runTransaction(async (tx) => {
    const imps = await tx.list('creatorAdImpressions', {
      where: [{ field: 'creatorId', op: '==', value: creatorId }],
      limit: 500,
    });

    const pending = imps.filter((d) => {
      const st = d.data()?.status;
      return st === 'pending_reconciliation' || st === 'estimated';
    });

    if (pending.length === 0) {
      return {
        ok: true,
        creatorId,
        reconciledCount: 0,
        invalidatedCount: 0,
        grossConfirmedUsd: 0,
        creatorNetConfirmedUsd: 0,
        platformCommissionUsd: 0,
        ledgerId: null,
      };
    }

    const statsSnap = await tx.get(`users/${creatorId}/creatorStats`, 'monetization');
    const stats = statsSnap.data() || {};

    let grossConfirmedUsd = 0;
    let creatorNetConfirmedUsd = 0;
    let platformCommissionUsd = 0;
    let estimatedDeductedUsd = 0;
    let reconciledCount = 0;
    let invalidatedCount = 0;
    const perVideoConfirmed = new Map<string, { confirmedUsd: number; pendingDeductUsd: number }>();

    for (const snap of pending) {
      const data = snap.data() || {};
      const postId = typeof data.postId === 'string' ? data.postId : '';
      const impGross = roundUsd(Number(data.grossEstimatedUsd) || 0);
      const impNet = roundUsd(Number(data.creatorNetUsd) || 0);
      const impComm = roundUsd(Number(data.platformCommissionUsd) || 0);

      estimatedDeductedUsd = roundUsd(estimatedDeductedUsd + impNet);
      const bucket = perVideoConfirmed.get(postId) || { confirmedUsd: 0, pendingDeductUsd: 0 };
      bucket.pendingDeductUsd = roundUsd(bucket.pendingDeductUsd + impNet);

      if (invalidateSet.has(snap.id) || data.fraudFlagged === true || impNet <= 0) {
        invalidatedCount += 1;
        tx.update('creatorAdImpressions', snap.id, {
          status: 'invalidated',
          reconciledAtMs: nowMs,
          reconciledBy: params.adminEmail,
        });
      } else {
        reconciledCount += 1;
        grossConfirmedUsd = roundUsd(grossConfirmedUsd + impGross);
        creatorNetConfirmedUsd = roundUsd(creatorNetConfirmedUsd + impNet);
        platformCommissionUsd = roundUsd(platformCommissionUsd + impComm);
        bucket.confirmedUsd = roundUsd(bucket.confirmedUsd + impNet);
        tx.update('creatorAdImpressions', snap.id, {
          status: 'confirmed',
          reconciledAtMs: nowMs,
          reconciledBy: params.adminEmail,
        });
      }
      if (postId) {
        perVideoConfirmed.set(postId, bucket);
      }
    }

    for (const [postId, delta] of perVideoConfirmed.entries()) {
      const vidSnap = await tx.get('creatorVideoMetrics', postId);
      const vid = vidSnap.data() || {};
      tx.set(
        'creatorVideoMetrics',
        postId,
        {
          postId,
          creatorId,
          estimatedPendingUsd: roundUsd(
            Math.max(0, (Number(vid.estimatedPendingUsd) || 0) - delta.pendingDeductUsd)
          ),
          confirmedUsd: roundUsd((Number(vid.confirmedUsd) || 0) + delta.confirmedUsd),
          updatedAtMs: nowMs,
          updatedAt: nowTs,
        },
        { merge: true }
      );
    }

    let ledgerId: string | null = null;
    if (creatorNetConfirmedUsd > 0) {
      ledgerId = `rec_${creatorId.slice(0, 20)}_${nowMs}`;
      tx.set(`users/${creatorId}/creatorLedger`, ledgerId, {
        id: ledgerId,
        userId: creatorId,
        kind: 'creator_video_ad_reconciliation',
        status: 'confirmed',
        grossUsd: roundCents(grossConfirmedUsd),
        platformCommissionPct: PLATFORM_SHARE_PCT,
        commissionUsd: roundCents(platformCommissionUsd),
        netCreatorUsd: roundCents(creatorNetConfirmedUsd),
        impressionsCount: reconciledCount,
        sourceSummary: `Conciliación ${reconciledCount} anuncios válidos (${CREATOR_SHARE_PCT}% creador / ${PLATFORM_SHARE_PCT}% Alba)`,
        idempotencyKey: ledgerId,
        createdByAdminEmail: params.adminEmail,
        createdAtMs: nowMs,
        createdAt: nowTs,
      });
    }

    const nextConfirmedAvailable = roundUsd(
      (Number(stats.confirmedAvailableUsd) || 0) + creatorNetConfirmedUsd
    );
    const nextLifetimeConfirmed = roundUsd(
      (Number(stats.lifetimeConfirmedUsd) || 0) + creatorNetConfirmedUsd
    );
    const nextPendingUsd = roundUsd(
      Math.max(0, (Number(stats.estimatedPendingUsd) || 0) - estimatedDeductedUsd)
    );
    const nextPendingCount = Math.max(
      0,
      (Number(stats.pendingReconciliationCount) || 0) - pending.length
    );

    tx.set(
      `users/${creatorId}/creatorStats`,
      'monetization',
      {
        userId: creatorId,
        estimatedPendingUsd: nextPendingUsd,
        pendingReconciliationCount: nextPendingCount,
        confirmedAvailableUsd: nextConfirmedAvailable,
        lifetimeConfirmedUsd: nextLifetimeConfirmed,
        lastReconciledAtMs: nowMs,
        updatedAt: nowTs,
      },
      { merge: true }
    );

    return {
      ok: true,
      creatorId,
      reconciledCount,
      invalidatedCount,
      grossConfirmedUsd: roundCents(grossConfirmedUsd),
      creatorNetConfirmedUsd: roundCents(creatorNetConfirmedUsd),
      platformCommissionUsd: roundCents(platformCommissionUsd),
      ledgerId,
    };
  });
}
