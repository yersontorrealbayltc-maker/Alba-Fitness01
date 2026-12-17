import {
  ADMIN_EMAIL,
  AttendanceLog,
  CommunityPost,
  CreatorLedgerEntry,
  CreatorMonetizationStats,
  CreatorPayoutRequest,
  MembershipTier,
  MonetizationSettings,
  SCHEMA_BOUNDS,
  UserProfile,
} from '../types.js';

export interface ResolvedMonetizationConfig {
  proPriceUsd: number;
  eliteMonthlyPriceUsd: number;
  interstitialEnabled: boolean;
  interstitialSkipSeconds: number;
  interstitialCooldownSeconds: number;
  proPromoEveryNAds: number;
  rewardedUnlockEnabled: boolean;
  creatorProgramEnabled: boolean;
  creatorMinFollowers: number;
  creatorMinAccountDays: number;
  creatorMinActivityCount: number;
  creatorMinEngagements: number;
  platformCommissionPct: number;
  creatorSharePct: number;
  creatorMinPayoutUsd: number;
  minVideoWatchSeconds: number;
  creatorViewsBlockSize: number;
  creatorGrossUsdPerBlock: number;
}

export interface CreatorRequirementItem {
  id: 'tier' | 'followers' | 'tenure_activity' | 'engagement';
  label: string;
  currentText: string;
  requiredText: string;
  met: boolean;
  progressPct: number;
}

export interface CreatorEligibilityReport {
  programEnabled: boolean;
  eligible: boolean;
  metCount: number;
  totalCount: number;
  followersCount: number;
  accountDays: number;
  activityCount: number;
  genuineEngagement: number;
  requirements: CreatorRequirementItem[];
}

export interface CreatorWalletSummary {
  totalGrossUsd: number;
  totalCommissionUsd: number;
  totalNetUsd: number;
  adjustmentsDebitUsd: number;
  pendingRetentionUsd: number;
  pendingPayoutUsd: number;
  paidOutUsd: number;
  availableBalanceUsd: number;
  platformCommissionPct: number;
  creatorSharePct: number;
  minPayoutUsd: number;
  canRequestPayout: boolean;
  ledgerCount: number;
}

export interface ViewBlockProgressReport {
  unsettledValidViews: number;
  blockSize: number;
  remainingViews: number;
  progressPct: number;
  completedSettledBlocks: number;
  totalValidAdViews: number;
  totalOrganicViews: number;
  blockGrossUsd: number;
  blockCreatorNetUsd: number;
  blockPlatformUsd: number;
  pendingEstimatedUsd: number;
}

export interface MonetizableVideoViewEvaluation {
  countedAsView: boolean;
  monetizable: boolean;
  reason:
    | 'valid_monetizable'
    | 'offline'
    | 'self_view'
    | 'viewer_no_ads'
    | 'creator_ineligible'
    | 'ad_not_completed'
    | 'insufficient_watch_time';
}

function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function extractCreatedAtMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null) {
    const maybe = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      return maybe.toMillis();
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  return 0;
}

export function resolveEffectiveMonetization(
  settings?: Partial<MonetizationSettings> | null
): ResolvedMonetizationConfig {
  const rawPrice = Number(settings?.proPriceUsd);
  const proPriceUsd =
    Number.isFinite(rawPrice) && rawPrice >= 1 && rawPrice <= 100
      ? roundCents(rawPrice)
      : SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD;

  const rawCommission = Number(settings?.platformCommissionPct);
  let platformCommissionPct: number = SCHEMA_BOUNDS.DEFAULT_PLATFORM_COMMISSION_PCT;
  if (Number.isFinite(rawCommission) && rawCommission >= 5 && rawCommission <= 50) {
    platformCommissionPct = roundCents(rawCommission);
  }
  const creatorSharePct = roundCents(100 - platformCommissionPct);

  const rawMinPayout = Number(settings?.creatorMinPayoutUsd);
  const creatorMinPayoutUsd =
    Number.isFinite(rawMinPayout) && rawMinPayout >= 5 && rawMinPayout <= 500
      ? roundCents(rawMinPayout)
      : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_PAYOUT_USD;

  const rawMinFollowers = Number(settings?.creatorMinFollowers);
  const creatorMinFollowers =
    Number.isFinite(rawMinFollowers) && rawMinFollowers >= 1 && rawMinFollowers <= 10000
      ? Math.round(rawMinFollowers)
      : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_FOLLOWERS;

  const rawMinDays = Number(settings?.creatorMinAccountDays);
  const creatorMinAccountDays =
    Number.isFinite(rawMinDays) && rawMinDays >= 0 && rawMinDays <= 365
      ? Math.round(rawMinDays)
      : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ACCOUNT_DAYS;

  const rawMinActivity = Number(settings?.creatorMinActivityCount);
  const creatorMinActivityCount =
    Number.isFinite(rawMinActivity) && rawMinActivity >= 1 && rawMinActivity <= 500
      ? Math.round(rawMinActivity)
      : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ACTIVITY;

  const rawMinEngagements = Number(settings?.creatorMinEngagements);
  const creatorMinEngagements =
    Number.isFinite(rawMinEngagements) && rawMinEngagements >= 1 && rawMinEngagements <= 50000
      ? Math.round(rawMinEngagements)
      : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ENGAGEMENTS;

  const rawElitePrice = Number(settings?.eliteMonthlyPriceUsd);
  const eliteMonthlyPriceUsd =
    Number.isFinite(rawElitePrice) && rawElitePrice >= 5 && rawElitePrice <= 250
      ? roundCents(rawElitePrice)
      : SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD;

  const rawSkipSec = Number(settings?.interstitialSkipSeconds);
  const interstitialSkipSeconds =
    Number.isFinite(rawSkipSec) && rawSkipSec >= 3 && rawSkipSec <= 15
      ? Math.round(rawSkipSec)
      : SCHEMA_BOUNDS.DEFAULT_INTERSTITIAL_SKIP_SEC;

  const rawCooldownSec = Number(settings?.interstitialCooldownSeconds);
  const interstitialCooldownSeconds =
    Number.isFinite(rawCooldownSec) && rawCooldownSec >= 30 && rawCooldownSec <= 1800
      ? Math.round(rawCooldownSec)
      : SCHEMA_BOUNDS.DEFAULT_INTERSTITIAL_COOLDOWN_SEC;

  const rawEveryN = Number(settings?.proPromoEveryNAds);
  const proPromoEveryNAds =
    Number.isFinite(rawEveryN) && rawEveryN >= 2 && rawEveryN <= 20
      ? Math.round(rawEveryN)
      : SCHEMA_BOUNDS.DEFAULT_PRO_PROMO_EVERY_N_ADS;

  const rawWatchSec = Number(settings?.minVideoWatchSeconds);
  const minVideoWatchSeconds =
    Number.isFinite(rawWatchSec) &&
    rawWatchSec >= SCHEMA_BOUNDS.MIN_VIDEO_WATCH_SECONDS &&
    rawWatchSec <= SCHEMA_BOUNDS.MAX_VIDEO_WATCH_SECONDS
      ? Math.round(rawWatchSec)
      : SCHEMA_BOUNDS.DEFAULT_MIN_VIDEO_WATCH_SECONDS;

  const rawBlockSize = Number(settings?.creatorViewsBlockSize);
  const creatorViewsBlockSize =
    Number.isFinite(rawBlockSize) &&
    rawBlockSize >= SCHEMA_BOUNDS.MIN_CREATOR_VIEWS_BLOCK_SIZE &&
    rawBlockSize <= SCHEMA_BOUNDS.MAX_CREATOR_VIEWS_BLOCK_SIZE
      ? Math.round(rawBlockSize)
      : SCHEMA_BOUNDS.DEFAULT_CREATOR_VIEWS_BLOCK_SIZE;

  const rawGrossBlock = Number(settings?.creatorGrossUsdPerBlock);
  const creatorGrossUsdPerBlock =
    Number.isFinite(rawGrossBlock) &&
    rawGrossBlock >= SCHEMA_BOUNDS.MIN_CREATOR_GROSS_USD_PER_BLOCK &&
    rawGrossBlock <= SCHEMA_BOUNDS.MAX_CREATOR_GROSS_USD_PER_BLOCK
      ? roundCents(rawGrossBlock)
      : SCHEMA_BOUNDS.DEFAULT_CREATOR_GROSS_USD_PER_BLOCK;

  return {
    proPriceUsd,
    eliteMonthlyPriceUsd,
    interstitialEnabled: settings?.interstitialEnabled ?? true,
    interstitialSkipSeconds,
    interstitialCooldownSeconds,
    proPromoEveryNAds,
    rewardedUnlockEnabled: settings?.rewardedUnlockEnabled ?? true,
    creatorProgramEnabled: settings?.creatorProgramEnabled ?? true,
    creatorMinFollowers,
    creatorMinAccountDays,
    creatorMinActivityCount,
    creatorMinEngagements,
    platformCommissionPct,
    creatorSharePct,
    creatorMinPayoutUsd,
    minVideoWatchSeconds,
    creatorViewsBlockSize,
    creatorGrossUsdPerBlock,
  };
}

export function buildViewDedupeId(videoId: string, viewerUid: string, dateKey: string): string {
  const cleanVideoId = videoId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 72);
  const cleanViewer = viewerUid.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 42);
  const cleanDate = dateKey.slice(0, 10);
  return `${cleanVideoId}_${cleanViewer}_${cleanDate}`;
}

export function evaluateMonetizableVideoView(params: {
  videoId: string;
  creatorId: string;
  creatorEligible: boolean;
  viewerUid: string;
  viewerTier: MembershipTier;
  isOnline: boolean;
  adCompleted: boolean;
  watchSeconds: number;
  settings?: Partial<MonetizationSettings> | null;
}): MonetizableVideoViewEvaluation {
  const config = resolveEffectiveMonetization(params.settings);
  if (!params.isOnline) {
    return { countedAsView: false, monetizable: false, reason: 'offline' };
  }
  if (!params.videoId || !params.creatorId || params.viewerUid === params.creatorId) {
    return { countedAsView: false, monetizable: false, reason: 'self_view' };
  }
  if (params.watchSeconds < config.minVideoWatchSeconds) {
    return { countedAsView: false, monetizable: false, reason: 'insufficient_watch_time' };
  }
  if (!config.creatorProgramEnabled || !params.creatorEligible) {
    return { countedAsView: true, monetizable: false, reason: 'creator_ineligible' };
  }
  if (params.viewerTier !== 'promedio') {
    return { countedAsView: true, monetizable: false, reason: 'viewer_no_ads' };
  }
  if (!params.adCompleted) {
    return { countedAsView: true, monetizable: false, reason: 'ad_not_completed' };
  }
  return { countedAsView: true, monetizable: true, reason: 'valid_monetizable' };
}

export function computeBlockSettlementBreakdown(
  config: Pick<ResolvedMonetizationConfig, 'creatorGrossUsdPerBlock' | 'platformCommissionPct'>
): { grossUsd: number; commissionUsd: number; netCreatorUsd: number } {
  return computeCommissionBreakdown(config.creatorGrossUsdPerBlock, config.platformCommissionPct);
}

export function computeViewBlockProgress(
  stats?: Partial<CreatorMonetizationStats> | null,
  settings?: Partial<MonetizationSettings> | null
): ViewBlockProgressReport {
  const config = resolveEffectiveMonetization(settings);
  const blockSize = Math.max(1, config.creatorViewsBlockSize);
  const unsettledValidViews = Math.max(0, Math.floor(Number(stats?.unsettledValidViews) || 0));
  const totalValidAdViews = Math.max(
    unsettledValidViews,
    Math.floor(Number(stats?.totalValidAdViews) || 0)
  );
  const totalOrganicViews = Math.max(0, Math.floor(Number(stats?.totalOrganicViews) || 0));
  const completedSettledBlocks = Math.max(0, Math.floor(Number(stats?.settledBlocksCount) || 0));

  const clampedInBlock = unsettledValidViews % blockSize;
  const readyBlocks = Math.floor(unsettledValidViews / blockSize);
  const displayViewsInBlock = readyBlocks > 0 ? blockSize : clampedInBlock;
  const progressPct = Math.min(100, Math.round((displayViewsInBlock / blockSize) * 100));
  const remainingViews = readyBlocks > 0 ? 0 : Math.max(0, blockSize - displayViewsInBlock);

  const breakdown = computeBlockSettlementBreakdown(config);
  const pendingEstimatedUsd = roundCents(
    (unsettledValidViews / blockSize) * breakdown.netCreatorUsd
  );

  return {
    unsettledValidViews,
    blockSize,
    remainingViews,
    progressPct,
    completedSettledBlocks,
    totalValidAdViews,
    totalOrganicViews,
    blockGrossUsd: breakdown.grossUsd,
    blockCreatorNetUsd: breakdown.netCreatorUsd,
    blockPlatformUsd: breakdown.commissionUsd,
    pendingEstimatedUsd,
  };
}

export function computeCreatorEligibility(params: {
  profile: UserProfile;
  effectiveTier: MembershipTier;
  userEmail: string;
  settings?: Partial<MonetizationSettings> | null;
  followersCount: number;
  userPosts: CommunityPost[];
  logs: AttendanceLog[];
}): CreatorEligibilityReport {
  const {
    profile,
    effectiveTier,
    userEmail,
    settings,
    followersCount,
    userPosts,
    logs,
  } = params;

  const config = resolveEffectiveMonetization(settings);
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const hasEligibleTier = isAdmin || effectiveTier === 'pro' || effectiveTier === 'elite';

  const createdMs = extractCreatedAtMs(profile.createdAt);
  const nowMs = Date.now();
  const accountDays =
    createdMs > 0 ? Math.max(0, Math.floor((nowMs - createdMs) / 86_400_000)) : 0;

  const activityCount = userPosts.length + logs.length;

  const genuineEngagement = userPosts.reduce((sum, post) => {
    const likes = Math.max(0, Number(post.likesCount) || 0);
    const comments = Math.max(0, Number(post.commentsCount) || 0);
    return sum + likes + comments;
  }, 0);

  const tierMet = hasEligibleTier;
  const followersMet = followersCount >= config.creatorMinFollowers;
  const tenureMet =
    accountDays >= config.creatorMinAccountDays &&
    activityCount >= config.creatorMinActivityCount;
  const engagementMet = genuineEngagement >= config.creatorMinEngagements;

  const requirements: CreatorRequirementItem[] = [
    {
      id: 'tier',
      label: 'Membresía Pro o Elite activa',
      currentText:
        effectiveTier === 'elite'
          ? 'Elite activa'
          : effectiveTier === 'pro'
          ? 'Pro activa'
          : 'Cuenta Promedio',
      requiredText: 'Pro o Elite vigente',
      met: tierMet,
      progressPct: tierMet ? 100 : 0,
    },
    {
      id: 'followers',
      label: 'Base mínima de seguidores',
      currentText: `${followersCount} seguidores`,
      requiredText: `Mínimo ${config.creatorMinFollowers}`,
      met: followersMet,
      progressPct: Math.min(
        100,
        Math.round((followersCount / Math.max(1, config.creatorMinFollowers)) * 100)
      ),
    },
    {
      id: 'tenure_activity',
      label: 'Antigüedad y actividad constante',
      currentText: `${accountDays}d antigüedad · ${activityCount} registros`,
      requiredText: `${config.creatorMinAccountDays}d y ${config.creatorMinActivityCount} posts/sesiones`,
      met: tenureMet,
      progressPct: Math.min(
        100,
        Math.round(
          ((Math.min(1, accountDays / Math.max(1, config.creatorMinAccountDays)) +
            Math.min(1, activityCount / Math.max(1, config.creatorMinActivityCount))) /
            2) *
            100
        )
      ),
    },
    {
      id: 'engagement',
      label: 'Interacción genuina de la comunidad',
      currentText: `${genuineEngagement} señales válidas`,
      requiredText: `Mínimo ${config.creatorMinEngagements} likes + comentarios`,
      met: engagementMet,
      progressPct: Math.min(
        100,
        Math.round((genuineEngagement / Math.max(1, config.creatorMinEngagements)) * 100)
      ),
    },
  ];

  const metCount = requirements.filter((r) => r.met).length;

  return {
    programEnabled: config.creatorProgramEnabled,
    eligible:
      config.creatorProgramEnabled &&
      tierMet &&
      followersMet &&
      tenureMet &&
      engagementMet,
    metCount,
    totalCount: requirements.length,
    followersCount,
    accountDays,
    activityCount,
    genuineEngagement,
    requirements,
  };
}

export function computeCreatorWalletSummary(params: {
  ledgerEntries: CreatorLedgerEntry[];
  payoutRequests: CreatorPayoutRequest[];
  stats?: Partial<CreatorMonetizationStats> | null;
  settings?: Partial<MonetizationSettings> | null;
  eligible: boolean;
}): CreatorWalletSummary {
  const { ledgerEntries, payoutRequests, stats, settings, eligible } = params;
  const config = resolveEffectiveMonetization(settings);

  let totalGrossUsd = 0;
  let totalCommissionUsd = 0;
  let totalNetUsd = 0;
  let adjustmentsDebitUsd = 0;

  for (const entry of ledgerEntries) {
    const isDebit =
      entry.kind === 'refund' ||
      entry.kind === 'chargeback' ||
      entry.kind === 'invalid_traffic_adjustment' ||
      entry.kind === 'tax_withholding';
    const sign = isDebit ? -1 : 1;
    const netAmount = Math.max(0, Number(entry.netCreatorUsd) || 0);
    if (isDebit) {
      adjustmentsDebitUsd += netAmount;
    }
    totalGrossUsd += sign * Math.max(0, Number(entry.grossUsd) || 0);
    totalCommissionUsd += sign * Math.max(0, Number(entry.commissionUsd) || 0);
    totalNetUsd += sign * netAmount;
  }

  let pendingPayoutUsd = 0;
  let paidOutUsd = 0;
  for (const req of payoutRequests) {
    const amount = Math.max(0, Number(req.requestedUsd) || 0);
    if (
      req.status === 'pending' ||
      req.status === 'pending_review' ||
      req.status === 'in_review' ||
      req.status === 'approved' ||
      req.status === 'processing'
    ) {
      pendingPayoutUsd += amount;
    } else if (req.status === 'paid') {
      paidOutUsd += amount;
    }
  }

  const blockProgress = computeViewBlockProgress(stats, settings);

  totalGrossUsd = roundCents(totalGrossUsd);
  totalCommissionUsd = roundCents(totalCommissionUsd);
  totalNetUsd = roundCents(totalNetUsd);
  adjustmentsDebitUsd = roundCents(adjustmentsDebitUsd);
  pendingPayoutUsd = roundCents(pendingPayoutUsd);
  paidOutUsd = roundCents(paidOutUsd);

  const availableBalanceUsd = Math.max(
    0,
    roundCents(totalNetUsd - pendingPayoutUsd - paidOutUsd)
  );

  return {
    totalGrossUsd,
    totalCommissionUsd,
    totalNetUsd,
    adjustmentsDebitUsd,
    pendingRetentionUsd: blockProgress.pendingEstimatedUsd,
    pendingPayoutUsd,
    paidOutUsd,
    availableBalanceUsd,
    platformCommissionPct: config.platformCommissionPct,
    creatorSharePct: config.creatorSharePct,
    minPayoutUsd: config.creatorMinPayoutUsd,
    canRequestPayout:
      config.creatorProgramEnabled &&
      eligible &&
      availableBalanceUsd >= config.creatorMinPayoutUsd,
    ledgerCount: ledgerEntries.length,
  };
}

export function computeCommissionBreakdown(
  grossUsd: number,
  platformCommissionPct: number
): { grossUsd: number; commissionUsd: number; netCreatorUsd: number } {
  const cleanGross = Math.max(0, roundCents(grossUsd));
  const cleanPct = Math.min(50, Math.max(5, roundCents(platformCommissionPct)));
  const commissionUsd = roundCents((cleanGross * cleanPct) / 100);
  const netCreatorUsd = Math.max(0, roundCents(cleanGross - commissionUsd));
  return {
    grossUsd: cleanGross,
    commissionUsd,
    netCreatorUsd,
  };
}
