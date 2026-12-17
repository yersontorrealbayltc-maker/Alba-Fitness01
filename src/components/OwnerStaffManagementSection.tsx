import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeDollarSign,
  Building2,
  Check,
  Copy,
  Download,
  Dumbbell,
  FileText,
  Megaphone,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { Button } from './ui';
import {
  adminCreditCreatorLedger,
  adminDeactivateEliteMember,
  adminDeactivateExpiredProMembers,
  adminDeactivateUnpaidProMember,
  adminListAllPayoutRequests,
  adminReviewPayoutRequest,
  adminUpdateMemberTier,
  assignCoachRoutineToMember,
  createAdminGymPass,
  fetchAdminGymPasses,
  fetchAllMembersForCoach,
  getEffectiveTier,
  getProDaysRemaining,
  getProExpirationLabel,
  isMfaRequiredError,
  isProMembershipExpired,
  revokeUserControlAccess,
  saveMonetizationSettings,
  sendCoachNudgeToMember,
  subscribeAuthorizedStaff,
  subscribeOwnUserControlAccess,
  toggleAdminGymPass,
  toggleUserControlAccess,
} from '../services/gymService';
import {
  type AdminFoodScannerMetricsPayload,
  assignCoachAthlete,
  createCoachInvite,
  fetchAdminFoodScannerMetrics,
  fetchAdminMonetizationOverview,
  fetchAuditLogs,
  grantGranularStaffAccess,
  reconcileCreatorEarnings,
  recordAuditLog,
  reviewAdFraudAlert,
  reviewVerifiedCreatorPayout,
  revokeCoachAthlete,
  revokeCoachInvite,
  saveGymEntity,
  subscribeCoachAthletes,
  subscribeCoachInvites,
  subscribeGyms,
} from '../services/platformEvolutionService';
import {
  ADMIN_EMAIL,
  AdminMonetizationOverviewPayload,
  AppRole,
  AuditLogEntry,
  CoachAthleteLink,
  CoachInvite,
  CreatorLedgerKind,
  CreatorPayoutRequest,
  CreatorPayoutStatus,
  DEFAULT_GYM_ID,
  GymEntity,
  GymPass,
  isQrGeneratorOwnerEmail,
  MembershipTier,
  MonetizationSettings,
  SCHEMA_BOUNDS,
  StaffPermissions,
  UserControlStaffMember,
  UserProfile,
  UserSecurityMfa,
} from '../types';
import {
  computeCommissionBreakdown,
  resolveEffectiveMonetization,
} from '../utils/creatorEngine';
import {
  daysBetween,
  formatReadableDateEs,
  getTodayKey,
  GOAL_LABELS,
} from '../utils/fitnessUtils';
import { MfaChallengeModal } from './MfaChallengeModal';

interface OwnerStaffManagementSectionProps {
  userEmail: string;
  currentUid: string;
  userRole?: AppRole;
  monetizationSettings: MonetizationSettings;
  mfaConfig?: UserSecurityMfa;
}

export const OwnerStaffManagementSection: React.FC<OwnerStaffManagementSectionProps> = ({
  userEmail,
  currentUid,
  userRole = 'user',
  monetizationSettings,
  mfaConfig,
}) => {
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const isQrOwner = isQrGeneratorOwnerEmail(userEmail);
  const isCoach = !isAdmin && userRole === 'coach';
  const [hasDelegatedAccess, setHasDelegatedAccess] = useState(false);
  const [delegatedStaffRecord, setDelegatedStaffRecord] =
    useState<UserControlStaffMember | null>(null);
  const canGenerateQr =
    isQrOwner || Boolean(hasDelegatedAccess && delegatedStaffRecord?.permissions?.canGenerateQr);
  const canUseUserControl =
    isAdmin ||
    Boolean(
      hasDelegatedAccess &&
        (delegatedStaffRecord ? (delegatedStaffRecord.permissions?.canManageMembers ?? true) : true)
    );
  const hasEnrolledMfa = Boolean(
    mfaConfig &&
      (mfaConfig.totpEnabled ||
        mfaConfig.biometricEnabled ||
        (mfaConfig.recoveryCodesRemaining ?? 0) > 0)
  );
  const [pendingMfaAction, setPendingMfaAction] = useState<(() => Promise<void>) | null>(null);

  const [members, setMembers] = useState<UserProfile[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [coachActionStatus, setCoachActionStatus] = useState('');
  const [coachErrorStatus, setCoachErrorStatus] = useState('');
  const [busyMemberUid, setBusyMemberUid] = useState<string | null>(null);
  const [confirmDeactivateUid, setConfirmDeactivateUid] = useState<string | null>(null);
  const [deactivatingExpiredBatch, setDeactivatingExpiredBatch] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<
    'all' | MembershipTier | 'pending' | 'expired'
  >('all');

  // Multi-Gym State (Admin)
  const [gyms, setGyms] = useState<GymEntity[]>([]);
  const [newGymName, setNewGymName] = useState('');
  const [newGymCity, setNewGymCity] = useState('');
  const [newGymPrice, setNewGymPrice] = useState(String(SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD));
  const [savingGym, setSavingGym] = useState(false);
  const [gymStatusMsg, setGymStatusMsg] = useState('');

  // Delegated Staff Management (Owner only)
  const [authorizedStaff, setAuthorizedStaff] = useState<UserControlStaffMember[]>([]);
  const [staffEmailInput, setStaffEmailInput] = useState('');
  const [staffLabelInput, setStaffLabelInput] = useState('');
  const [staffGymId, setStaffGymId] = useState(DEFAULT_GYM_ID);
  const [staffExpiryDays, setStaffExpiryDays] = useState('0');
  const [staffPermissions, setStaffPermissions] = useState<StaffPermissions>({
    canManageMembers: true,
    canAssignRoutines: true,
    canScanQr: true,
    canGenerateQr: false,
    canManageBilling: false,
  });
  const [savingStaff, setSavingStaff] = useState(false);
  const [busyStaffEmail, setBusyStaffEmail] = useState<string | null>(null);
  const [confirmRevokeStaffEmail, setConfirmRevokeStaffEmail] = useState<string | null>(null);
  const [staffStatusMsg, setStaffStatusMsg] = useState('');
  const [staffErrorMsg, setStaffErrorMsg] = useState('');

  // Coach Invites & Coach-Athlete Isolation
  const [coachInvites, setCoachInvites] = useState<CoachInvite[]>([]);
  const [coachAthletes, setCoachAthletes] = useState<CoachAthleteLink[]>([]);
  const [inviteCoachEmail, setInviteCoachEmail] = useState('');
  const [inviteCoachLabel, setInviteCoachLabel] = useState('Coach Certificado Alba');
  const [inviteCoachGymId, setInviteCoachGymId] = useState(DEFAULT_GYM_ID);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [coachInviteStatus, setCoachInviteStatus] = useState('');
  const [assignCoachUid, setAssignCoachUid] = useState('');
  const [assignAthleteUid, setAssignAthleteUid] = useState('');
  const [assigningPair, setAssigningPair] = useState(false);

  // Audit Log Viewer (Admin only)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);

  // Alba Food Scanner daily failure telemetry (Admin only)
  const [foodScannerMetrics, setFoodScannerMetrics] =
    useState<AdminFoodScannerMetricsPayload | null>(null);
  const [loadingFoodMetrics, setLoadingFoodMetrics] = useState(false);
  const [foodMetricsOpen, setFoodMetricsOpen] = useState(false);
  const [foodMetricsError, setFoodMetricsError] = useState('');

  // Exclusive QR Pass management (Admin only)
  const [gymPasses, setGymPasses] = useState<GymPass[]>([]);
  const [newPassLabel, setNewPassLabel] = useState('Pase QR Único · Alba Fitness');
  const [passGymId, setPassGymId] = useState(DEFAULT_GYM_ID);
  const [passSingleUse, setPassSingleUse] = useState(true);
  const [passExpiryHours, setPassExpiryHours] = useState('72');
  const [creatingPass, setCreatingPass] = useState(false);
  const [togglingPassCode, setTogglingPassCode] = useState<string | null>(null);
  const [activeQrDataUrl, setActiveQrDataUrl] = useState('');
  const [qrRenderError, setQrRenderError] = useState('');
  const [qrRetryNonce, setQrRetryNonce] = useState(0);
  const [qrPassError, setQrPassError] = useState('');
  const [qrPassNotice, setQrPassNotice] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const resolvedMonetization = useMemo(
    () => resolveEffectiveMonetization(monetizationSettings),
    [monetizationSettings]
  );
  const proPrice = resolvedMonetization.proPriceUsd.toFixed(2);

  // Ads, Pro & Creator Program Settings form (Admin only)
  const [adsEnabled, setAdsEnabled] = useState(monetizationSettings.adsEnabled);
  const [adTitle, setAdTitle] = useState(monetizationSettings.adTitle);
  const [adDescription, setAdDescription] = useState(monetizationSettings.adDescription);
  const [adCtaText, setAdCtaText] = useState(monetizationSettings.adCtaText);
  const [adTargetUrl, setAdTargetUrl] = useState(monetizationSettings.adTargetUrl);
  const [proPriceUsdInput, setProPriceUsdInput] = useState(
    String(resolvedMonetization.proPriceUsd)
  );
  const [elitePriceUsdInput, setElitePriceUsdInput] = useState(
    String(resolvedMonetization.eliteMonthlyPriceUsd)
  );
  const [proCheckoutUrl, setProCheckoutUrl] = useState(monetizationSettings.proCheckoutUrl);
  const [interstitialEnabledInput, setInterstitialEnabledInput] = useState(
    resolvedMonetization.interstitialEnabled
  );
  const [interstitialSkipInput, setInterstitialSkipInput] = useState(
    String(resolvedMonetization.interstitialSkipSeconds)
  );
  const [interstitialCooldownInput, setInterstitialCooldownInput] = useState(
    String(resolvedMonetization.interstitialCooldownSeconds)
  );
  const [proPromoEveryNInput, setProPromoEveryNInput] = useState(
    String(resolvedMonetization.proPromoEveryNAds)
  );
  const [rewardedUnlockInput, setRewardedUnlockInput] = useState(
    resolvedMonetization.rewardedUnlockEnabled
  );
  const [creatorProgramEnabledInput, setCreatorProgramEnabledInput] = useState(
    resolvedMonetization.creatorProgramEnabled
  );
  const [platformCommissionPctInput, setPlatformCommissionPctInput] = useState(
    String(resolvedMonetization.platformCommissionPct)
  );
  const [creatorMinPayoutUsdInput, setCreatorMinPayoutUsdInput] = useState(
    String(resolvedMonetization.creatorMinPayoutUsd)
  );
  const [creatorMinFollowersInput, setCreatorMinFollowersInput] = useState(
    String(resolvedMonetization.creatorMinFollowers)
  );
  const [creatorMinAccountDaysInput, setCreatorMinAccountDaysInput] = useState(
    String(resolvedMonetization.creatorMinAccountDays)
  );
  const [creatorMinActivityCountInput, setCreatorMinActivityCountInput] = useState(
    String(resolvedMonetization.creatorMinActivityCount)
  );
  const [creatorMinEngagementsInput, setCreatorMinEngagementsInput] = useState(
    String(resolvedMonetization.creatorMinEngagements)
  );
  const [minWatchSecondsInput, setMinWatchSecondsInput] = useState(
    String(resolvedMonetization.minVideoWatchSeconds)
  );
  const [viewsBlockSizeInput, setViewsBlockSizeInput] = useState(
    String(resolvedMonetization.creatorViewsBlockSize)
  );
  const [grossUsdPerBlockInput, setGrossUsdPerBlockInput] = useState(
    String(resolvedMonetization.creatorGrossUsdPerBlock)
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsErrorMsg, setSettingsErrorMsg] = useState('');

  // Creator Ledger Allocation, Reconciliation, Fraud & Payout Review (Admin only)
  const [payoutRequests, setPayoutRequests] = useState<CreatorPayoutRequest[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminMonetizationOverviewPayload | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const [selectedCreatorUid, setSelectedCreatorUid] = useState('');
  const [reconcilingCreatorId, setReconcilingCreatorId] = useState<string | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [ledgerKind, setLedgerKind] = useState<CreatorLedgerKind>('video_views');
  const [ledgerGrossUsd, setLedgerGrossUsd] = useState('15.00');
  const [ledgerSummary, setLedgerSummary] = useState('');
  const [creditingCreator, setCreditingCreator] = useState(false);
  const [creatorAdminMsg, setCreatorAdminMsg] = useState('');
  const [creatorAdminErr, setCreatorAdminErr] = useState('');
  const [payoutNotesMap, setPayoutNotesMap] = useState<Record<string, string>>({});
  const [busyPayoutId, setBusyPayoutId] = useState<string | null>(null);

  useEffect(() => {
    const resolved = resolveEffectiveMonetization(monetizationSettings);
    setAdsEnabled(monetizationSettings.adsEnabled);
    setAdTitle(monetizationSettings.adTitle);
    setAdDescription(monetizationSettings.adDescription);
    setAdCtaText(monetizationSettings.adCtaText);
    setAdTargetUrl(monetizationSettings.adTargetUrl);
    setProPriceUsdInput(String(resolved.proPriceUsd));
    setElitePriceUsdInput(String(resolved.eliteMonthlyPriceUsd));
    setProCheckoutUrl(monetizationSettings.proCheckoutUrl);
    setInterstitialEnabledInput(resolved.interstitialEnabled);
    setInterstitialSkipInput(String(resolved.interstitialSkipSeconds));
    setInterstitialCooldownInput(String(resolved.interstitialCooldownSeconds));
    setProPromoEveryNInput(String(resolved.proPromoEveryNAds));
    setRewardedUnlockInput(resolved.rewardedUnlockEnabled);
    setCreatorProgramEnabledInput(resolved.creatorProgramEnabled);
    setPlatformCommissionPctInput(String(resolved.platformCommissionPct));
    setCreatorMinPayoutUsdInput(String(resolved.creatorMinPayoutUsd));
    setCreatorMinFollowersInput(String(resolved.creatorMinFollowers));
    setCreatorMinAccountDaysInput(String(resolved.creatorMinAccountDays));
    setCreatorMinActivityCountInput(String(resolved.creatorMinActivityCount));
    setCreatorMinEngagementsInput(String(resolved.creatorMinEngagements));
    setMinWatchSecondsInput(String(resolved.minVideoWatchSeconds));
    setViewsBlockSizeInput(String(resolved.creatorViewsBlockSize));
    setGrossUsdPerBlockInput(String(resolved.creatorGrossUsdPerBlock));
  }, [monetizationSettings]);

  useEffect(() => {
    if (isAdmin) {
      setHasDelegatedAccess(false);
      setDelegatedStaffRecord(null);
      return;
    }
    return subscribeOwnUserControlAccess(
      userEmail,
      setHasDelegatedAccess,
      setDelegatedStaffRecord
    );
  }, [isAdmin, userEmail]);

  useEffect(() => {
    if (!isAdmin && !canGenerateQr) {
      setGyms([]);
      return;
    }
    return subscribeGyms(setGyms);
  }, [isAdmin, canGenerateQr]);

  useEffect(() => {
    if (!isAdmin) {
      setAuthorizedStaff([]);
      setCoachInvites([]);
      return;
    }
    const unsubStaff = subscribeAuthorizedStaff(setAuthorizedStaff);
    const unsubInvites = subscribeCoachInvites(setCoachInvites);
    const unsubPairs = subscribeCoachAthletes(null, setCoachAthletes);
    return () => {
      unsubStaff();
      unsubInvites();
      unsubPairs();
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isCoach) return;
    return subscribeCoachAthletes(currentUid, setCoachAthletes);
  }, [isCoach, currentUid]);

  const handleAdminActionError = (
    err: unknown,
    setErr: (msg: string) => void,
    fallback: string,
    retryAction?: () => Promise<void>
  ) => {
    if (isMfaRequiredError(err)) {
      if (hasEnrolledMfa && retryAction) {
        setPendingMfaAction(() => retryAction);
        setErr('Confirma tu verificación en dos pasos (2FA) para completar esta acción.');
        return;
      }
      setErr(
        err instanceof Error && err.message
          ? err.message
          : 'Activa o valida 2FA en Seguridad para ejecutar acciones administrativas.'
      );
      return;
    }
    setErr(err instanceof Error && err.message ? err.message : fallback);
  };

  const loadMonetizationOverview = async () => {
    if (!isAdmin) return;
    setLoadingOverview(true);
    setOverviewError('');
    try {
      const overview = await fetchAdminMonetizationOverview();
      setAdminOverview(overview);
    } catch (err) {
      handleAdminActionError(
        err,
        setOverviewError,
        'No se pudo cargar el resumen financiero de monetización.',
        () => loadMonetizationOverview()
      );
    } finally {
      setLoadingOverview(false);
    }
  };

  const reloadAdminData = async () => {
    if (!canUseUserControl && !canGenerateQr) return;
    setLoadingMembers(true);
    setCoachErrorStatus('');
    setQrPassError('');
    try {
      const [memberList, passList, payoutList] = await Promise.all([
        canUseUserControl ? fetchAllMembersForCoach() : Promise.resolve([] as UserProfile[]),
        canGenerateQr ? fetchAdminGymPasses() : Promise.resolve([] as GymPass[]),
        isAdmin
          ? adminListAllPayoutRequests().catch(() => [] as CreatorPayoutRequest[])
          : Promise.resolve([] as CreatorPayoutRequest[]),
      ]);
      if (canUseUserControl) {
        setMembers(memberList);
      }
      if (canGenerateQr) {
        setGymPasses(passList);
      }
      if (isAdmin) {
        setPayoutRequests(payoutList);
        void loadMonetizationOverview();
      }
    } catch (err) {
      const setBothErrors = (msg: string) => {
        if (canUseUserControl) setCoachErrorStatus(msg);
        if (canGenerateQr) setQrPassError(msg);
      };
      handleAdminActionError(
        err,
        setBothErrors,
        canGenerateQr && canUseUserControl
          ? 'No pudimos cargar la lista de usuarios ni los pases QR Elite. Verifica tu conexión o sesión.'
          : canGenerateQr
          ? 'No pudimos cargar los pases QR Elite. Verifica tu conexión o sesión.'
          : 'No pudimos cargar la lista de usuarios.',
        () => reloadAdminData()
      );
    } finally {
      setLoadingMembers(false);
    }
  };

  useEffect(() => {
    if (canUseUserControl || canGenerateQr) {
      void reloadAdminData();
    } else {
      setMembers([]);
      setConfirmDeactivateUid(null);
      setGymPasses([]);
      setPayoutRequests([]);
      setAdminOverview(null);
    }
  }, [canUseUserControl, canGenerateQr, isAdmin]);

  const primaryActivePass = useMemo(
    () => gymPasses.find((p) => p.active) || null,
    [gymPasses]
  );

  useEffect(() => {
    if (!canGenerateQr || !primaryActivePass) {
      setActiveQrDataUrl('');
      setQrRenderError('');
      return;
    }
    let cancelled = false;
    setQrRenderError('');
    import('qrcode')
      .then((QRCode) =>
        QRCode.default.toDataURL(primaryActivePass.code, {
          width: 240,
          margin: 2,
          color: {
            dark: '#111827',
            light: '#FFFFFF',
          },
        })
      )
      .then((url) => {
        if (!cancelled) {
          setActiveQrDataUrl(url);
          setQrRenderError('');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setActiveQrDataUrl('');
          setQrRenderError(
            'No se pudo generar la imagen del código QR Elite. Puedes reintentar o compartir el código manual.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [canGenerateQr, primaryActivePass, qrRetryNonce]);

  const tierCounts = useMemo(() => {
    let promedio = 0;
    let pro = 0;
    let elite = 0;
    let pending = 0;
    let expired = 0;
    let unSyncedExpiredPro = 0;
    for (const m of members) {
      const t = getEffectiveTier(m);
      const isExpired = m.proStatus === 'expired' || isProMembershipExpired(m);
      if (m.membershipTier === 'pro' && isProMembershipExpired(m)) {
        unSyncedExpiredPro++;
      }
      if (t === 'elite') elite++;
      else if (t === 'pro') pro++;
      else promedio++;
      if (m.proStatus === 'pending' && t === 'promedio') pending++;
      if (isExpired && t === 'promedio') expired++;
    }
    return { promedio, pro, elite, pending, expired, unSyncedExpiredPro };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      const t = getEffectiveTier(m);
      const isExpired = m.proStatus === 'expired' || isProMembershipExpired(m);
      if (tierFilter === 'pending' && !(m.proStatus === 'pending' && t === 'promedio')) {
        return false;
      }
      if (tierFilter === 'expired' && !(isExpired && t === 'promedio')) {
        return false;
      }
      if (
        tierFilter !== 'all' &&
        tierFilter !== 'pending' &&
        tierFilter !== 'expired' &&
        t !== tierFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        (m.username || '').toLowerCase().includes(q) ||
        (m.elitePassCode || '').toLowerCase().includes(q) ||
        (m.proReference || '').toLowerCase().includes(q)
      );
    });
  }, [members, tierFilter, memberSearch]);

  const creatorEligibleMembers = useMemo(
    () =>
      members.filter((m) => {
        const tier = getEffectiveTier(m);
        return tier === 'pro' || tier === 'elite';
      }),
    [members]
  );

  const ledgerPreview = useMemo(
    () =>
      computeCommissionBreakdown(
        Number(ledgerGrossUsd) || 0,
        resolvedMonetization.platformCommissionPct
      ),
    [ledgerGrossUsd, resolvedMonetization.platformCommissionPct]
  );

  const coachCandidates = useMemo(
    () => members.filter((m) => m.role === 'coach'),
    [members]
  );

  if (!canUseUserControl && !canGenerateQr && !isCoach) return null;

  if (!canUseUserControl && !canGenerateQr && isCoach) {
    return (
      <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
              Panel de Entrenador · Alumnos asignados
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Por privacidad, solo visualizas y gestionas a los atletas asignados directamente a tu perfil por la administración.
            </p>
          </div>
        </div>

        {coachActionStatus && (
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {coachActionStatus}
          </p>
        )}
        {coachErrorStatus && (
          <p className="text-xs font-semibold text-red-600 dark:text-red-400">
            {coachErrorStatus}
          </p>
        )}

        {coachAthletes.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
            Aún no tienes atletas asignados. El propietario del gimnasio puede asignarte alumnos desde su panel de Control de Usuarios.
          </p>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {coachAthletes.map((pair) => (
              <div
                key={pair.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-bold text-[var(--alba-ink)]">
                    {pair.athleteName}
                  </p>
                  <p className="text-xs font-mono-num text-zinc-500">
                    Sede: {pair.gymId} · ID: {pair.athleteUid.slice(0, 8)}...
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyMemberUid === pair.athleteUid}
                    onClick={async () => {
                      setBusyMemberUid(pair.athleteUid);
                      try {
                        await sendCoachNudgeToMember(
                          pair.athleteUid,
                          `Seguimiento de tu Coach`,
                          `Tu entrenador en Alba Fitness te invita a registrar tu sesión de hoy.`,
                          1
                        );
                        setCoachActionStatus(`Recordatorio enviado a ${pair.athleteName}.`);
                      } catch {
                        setCoachErrorStatus(`No se pudo enviar recordatorio a ${pair.athleteName}.`);
                      } finally {
                        setBusyMemberUid(null);
                      }
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Alerta
                  </button>
                  <button
                    type="button"
                    disabled={busyMemberUid === pair.athleteUid}
                    onClick={async () => {
                      setBusyMemberUid(pair.athleteUid);
                      try {
                        await assignCoachRoutineToMember(pair.athleteUid, {
                          title: 'Rutina Personalizada — Coach',
                          focus: 'fullbody',
                          scheduledDays: ['lun', 'mie', 'vie'],
                          estimatedMinutes: 45,
                          exercises: [
                            {
                              id: 'c-ex-1',
                              name: 'Sentadilla Goblet',
                              muscleGroup: 'Piernas',
                              sets: 3,
                              reps: '12',
                              weightKg: 16,
                              restSeconds: 60,
                            },
                            {
                              id: 'c-ex-2',
                              name: 'Press con mancuernas',
                              muscleGroup: 'Pecho',
                              sets: 3,
                              reps: '10',
                              weightKg: 14,
                              restSeconds: 60,
                            },
                          ],
                        });
                        setCoachActionStatus(`Rutina asignada a ${pair.athleteName}.`);
                      } catch {
                        setCoachErrorStatus(`No se pudo asignar rutina a ${pair.athleteName}.`);
                      } finally {
                        setBusyMemberUid(null);
                      }
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Dumbbell className="w-3.5 h-3.5" />
                    Rutina
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  const todayKey = getTodayKey();

  const handleCoachNudge = async (member: UserProfile, daysInactive: number) => {
    setCoachActionStatus('');
    setCoachErrorStatus('');
    setBusyMemberUid(member.uid);
    try {
      await sendCoachNudgeToMember(
        member.uid,
        `Te extrañamos en el gimnasio, ${member.displayName}`,
        `Llevas ${daysInactive} días sin asistir. Tu entrenador preparó espacio para tu rutina de hoy.`,
        daysInactive
      );
      setCoachActionStatus(`Recordatorio enviado a ${member.displayName}.`);
    } catch {
      setCoachErrorStatus(`No se pudo enviar el recordatorio a ${member.displayName}.`);
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleAssignQuickRoutine = async (member: UserProfile) => {
    setCoachActionStatus('');
    setCoachErrorStatus('');
    setBusyMemberUid(member.uid);
    try {
      await assignCoachRoutineToMember(member.uid, {
        title: 'Rutina Reactivación — Coach',
        focus: 'fullbody',
        scheduledDays: ['lun', 'mie', 'vie'],
        estimatedMinutes: 45,
        exercises: [
          {
            id: 'c-ex-1',
            name: 'Sentadilla Goblet',
            muscleGroup: 'Piernas',
            sets: 3,
            reps: '12',
            weightKg: 16,
            restSeconds: 60,
          },
          {
            id: 'c-ex-2',
            name: 'Press con mancuernas',
            muscleGroup: 'Pecho',
            sets: 3,
            reps: '10',
            weightKg: 14,
            restSeconds: 60,
          },
          {
            id: 'c-ex-3',
            name: 'Remo en polea baja',
            muscleGroup: 'Espalda',
            sets: 3,
            reps: '12',
            weightKg: 30,
            restSeconds: 60,
          },
        ],
      });
      setCoachActionStatus(`Rutina asignada a ${member.displayName}.`);
    } catch {
      setCoachErrorStatus(`No se pudo asignar la rutina a ${member.displayName}.`);
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleChangeMemberTier = async (
    member: UserProfile,
    nextTier: MembershipTier
  ) => {
    setCoachActionStatus('');
    setCoachErrorStatus('');
    setBusyMemberUid(member.uid);
    try {
      const nextProStatus = nextTier === 'pro' ? 'active' : 'none';
      const { proExpiresAt } = await adminUpdateMemberTier(
        member.uid,
        nextTier,
        nextProStatus,
        SCHEMA_BOUNDS.PRO_MONTHLY_DURATION_DAYS
      );
      setMembers((prev) =>
        prev.map((item) =>
          item.uid === member.uid
            ? {
                ...item,
                membershipTier: nextTier,
                proStatus: nextProStatus,
                proExpiresAt,
                ...(nextTier !== 'elite' ? { elitePassCode: '' } : {}),
              }
            : item
        )
      );
      setConfirmDeactivateUid(null);
      setCoachActionStatus(
        `${member.displayName} actualizado a ${
          nextTier === 'elite'
            ? 'Miembro Elite'
            : nextTier === 'pro'
            ? 'Miembro Pro (30 días)'
            : 'Usuario Promedio'
        }.`
      );
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachErrorStatus,
        `No se pudo actualizar la membresía de ${member.displayName}.`,
        () => handleChangeMemberTier(member, nextTier)
      );
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleDeactivateUnpaidPro = async (member: UserProfile) => {
    setCoachActionStatus('');
    setCoachErrorStatus('');
    setBusyMemberUid(member.uid);
    try {
      const expiredTs = await adminDeactivateUnpaidProMember(member);
      setMembers((prev) =>
        prev.map((item) =>
          item.uid === member.uid
            ? {
                ...item,
                membershipTier: 'promedio',
                proStatus: 'expired',
                proExpiresAt: expiredTs,
                elitePassCode: '',
              }
            : item
        )
      );
      setConfirmDeactivateUid(null);
      setCoachActionStatus(
        `${member.displayName} fue desactivado de Pro por falta de pago mensual y pasó a Usuario Promedio.`
      );
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachErrorStatus,
        `No se pudo desactivar la membresía Pro de ${member.displayName}.`,
        () => handleDeactivateUnpaidPro(member)
      );
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleDeactivateElite = async (member: UserProfile) => {
    setCoachActionStatus('');
    setCoachErrorStatus('');
    setBusyMemberUid(member.uid);
    try {
      const updated = await adminDeactivateEliteMember(member);
      setMembers((prev) =>
        prev.map((item) =>
          item.uid === member.uid
            ? {
                ...item,
                membershipTier: updated.membershipTier,
                proStatus: updated.proStatus,
                proExpiresAt: updated.proExpiresAt,
                elitePassCode: '',
              }
            : item
        )
      );
      setConfirmDeactivateUid(null);
      setCoachActionStatus(
        updated.membershipTier === 'pro'
          ? `Membresía Elite de ${member.displayName} desactivada. Conservó su respaldo Pro activo.`
          : `Membresía Elite de ${member.displayName} desactivada. Pasó a Usuario Promedio.`
      );
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachErrorStatus,
        `No se pudo desactivar la membresía Elite de ${member.displayName}.`,
        () => handleDeactivateElite(member)
      );
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleDeactivateAllExpiredPro = async () => {
    setCoachActionStatus('');
    setCoachErrorStatus('');
    setDeactivatingExpiredBatch(true);
    try {
      const updatedCount = await adminDeactivateExpiredProMembers(members);
      await reloadAdminData();
      setCoachActionStatus(
        updatedCount > 0
          ? `Se desactivaron ${updatedCount} membresía${updatedCount === 1 ? '' : 's'} Pro vencida${updatedCount === 1 ? '' : 's'} y pasaron a Usuario Promedio.`
          : 'No había membresías Pro vencidas por sincronizar.'
      );
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachErrorStatus,
        'No se pudieron desactivar las membresías Pro vencidas.',
        () => handleDeactivateAllExpiredPro()
      );
    } finally {
      setDeactivatingExpiredBatch(false);
    }
  };

  const submitCreatePass = async () => {
    if (!canGenerateQr) return;
    setCoachErrorStatus('');
    setQrPassError('');
    setQrPassNotice('');
    setCreatingPass(true);
    try {
      const created = await createAdminGymPass(newPassLabel, {
        gymId: passGymId,
        singleUse: passSingleUse,
        expiryHours: Number(passExpiryHours) || 72,
      });
      setGymPasses((prev) => [created, ...prev]);
      const okText = `Nuevo código QR Elite creado: ${created.code}`;
      setCoachActionStatus(okText);
      setQrPassNotice(okText);
    } catch (err) {
      handleAdminActionError(
        err,
        (msg) => {
          setCoachErrorStatus(msg);
          setQrPassError(msg);
        },
        'No se pudo generar el nuevo código QR Elite. Verifica tu conexión, permisos o verificación 2FA e intenta de nuevo.',
        () => submitCreatePass()
      );
    } finally {
      setCreatingPass(false);
    }
  };

  const handleCreatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCreatePass();
  };

  const handleTogglePass = async (pass: GymPass) => {
    if (!canGenerateQr || pass.status === 'utilizado' || togglingPassCode === pass.code) return;
    setCoachErrorStatus('');
    setQrPassError('');
    setQrPassNotice('');
    setTogglingPassCode(pass.code);
    try {
      const nextActive = !pass.active;
      await toggleAdminGymPass(pass.code, nextActive);
      setGymPasses((prev) =>
        prev.map((p) =>
          p.code === pass.code
            ? { ...p, active: nextActive, status: nextActive ? 'disponible' : 'revocado' }
            : p
        )
      );
      setQrPassNotice(
        nextActive
          ? `Pase ${pass.code} reactivado correctamente.`
          : `Pase ${pass.code} revocado correctamente.`
      );
    } catch (err) {
      handleAdminActionError(
        err,
        (msg) => {
          setCoachErrorStatus(msg);
          setQrPassError(msg);
        },
        `No se pudo actualizar el estado del pase ${pass.code}. Intenta nuevamente.`,
        () => handleTogglePass(pass)
      );
    } finally {
      setTogglingPassCode((cur) => (cur === pass.code ? null : cur));
    }
  };

  const submitSaveMonetization = async () => {
    setSavingSettings(true);
    setSettingsMsg('');
    setSettingsErrorMsg('');
    try {
      const parsedPrice = Number(proPriceUsdInput);
      const parsedElitePrice = Number(elitePriceUsdInput);
      const parsedSkipSec = Number(interstitialSkipInput);
      const parsedCooldownSec = Number(interstitialCooldownInput);
      const parsedEveryN = Number(proPromoEveryNInput);
      const parsedCommission = Number(platformCommissionPctInput);
      const parsedMinPayout = Number(creatorMinPayoutUsdInput);
      const parsedMinFollowers = Number(creatorMinFollowersInput);
      const parsedMinDays = Number(creatorMinAccountDaysInput);
      const parsedMinActivity = Number(creatorMinActivityCountInput);
      const parsedMinEngagements = Number(creatorMinEngagementsInput);
      const parsedWatchSec = Number(minWatchSecondsInput);
      const parsedBlockSize = Number(viewsBlockSizeInput);
      const parsedGrossBlock = Number(grossUsdPerBlockInput);

      await saveMonetizationSettings({
        adsEnabled,
        adTitle,
        adDescription,
        adCtaText,
        adTargetUrl,
        proPriceUsd: Number.isFinite(parsedPrice)
          ? parsedPrice
          : SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD,
        eliteMonthlyPriceUsd: Number.isFinite(parsedElitePrice)
          ? parsedElitePrice
          : SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
        proCheckoutUrl,
        interstitialEnabled: interstitialEnabledInput,
        interstitialSkipSeconds: Number.isFinite(parsedSkipSec)
          ? parsedSkipSec
          : SCHEMA_BOUNDS.DEFAULT_INTERSTITIAL_SKIP_SEC,
        interstitialCooldownSeconds: Number.isFinite(parsedCooldownSec)
          ? parsedCooldownSec
          : SCHEMA_BOUNDS.DEFAULT_INTERSTITIAL_COOLDOWN_SEC,
        proPromoEveryNAds: Number.isFinite(parsedEveryN)
          ? parsedEveryN
          : SCHEMA_BOUNDS.DEFAULT_PRO_PROMO_EVERY_N_ADS,
        rewardedUnlockEnabled: rewardedUnlockInput,
        creatorProgramEnabled: creatorProgramEnabledInput,
        platformCommissionPct: Number.isFinite(parsedCommission)
          ? parsedCommission
          : SCHEMA_BOUNDS.DEFAULT_PLATFORM_COMMISSION_PCT,
        creatorMinPayoutUsd: Number.isFinite(parsedMinPayout)
          ? parsedMinPayout
          : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_PAYOUT_USD,
        creatorMinFollowers: Number.isFinite(parsedMinFollowers)
          ? parsedMinFollowers
          : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_FOLLOWERS,
        creatorMinAccountDays: Number.isFinite(parsedMinDays)
          ? parsedMinDays
          : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ACCOUNT_DAYS,
        creatorMinActivityCount: Number.isFinite(parsedMinActivity)
          ? parsedMinActivity
          : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ACTIVITY,
        creatorMinEngagements: Number.isFinite(parsedMinEngagements)
          ? parsedMinEngagements
          : SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ENGAGEMENTS,
        minVideoWatchSeconds: Number.isFinite(parsedWatchSec)
          ? parsedWatchSec
          : SCHEMA_BOUNDS.DEFAULT_MIN_VIDEO_WATCH_SECONDS,
        creatorViewsBlockSize: Number.isFinite(parsedBlockSize)
          ? parsedBlockSize
          : SCHEMA_BOUNDS.DEFAULT_CREATOR_VIEWS_BLOCK_SIZE,
        creatorGrossUsdPerBlock: Number.isFinite(parsedGrossBlock)
          ? parsedGrossBlock
          : SCHEMA_BOUNDS.DEFAULT_CREATOR_GROSS_USD_PER_BLOCK,
      });
      setSettingsMsg('Configuración de anuncios, membresía y programa de creadores guardada.');
    } catch (err) {
      handleAdminActionError(
        err,
        setSettingsErrorMsg,
        'No se pudo guardar la configuración de monetización.',
        () => submitSaveMonetization()
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveMonetization = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitSaveMonetization();
  };

  const activeCreatorUid = selectedCreatorUid || creatorEligibleMembers[0]?.uid || '';

  const handleReconcileCreator = async (creatorId: string) => {
    if (!isAdmin || !creatorId || reconcilingCreatorId) return;
    setCreatorAdminMsg('');
    setCreatorAdminErr('');
    setReconcilingCreatorId(creatorId);
    try {
      const res = await reconcileCreatorEarnings({ creatorId });
      const creatorName = members.find((m) => m.uid === creatorId)?.displayName || creatorId;
      void recordAuditLog({
        actorUid: currentUid,
        actorEmail: userEmail,
        actorRole: 'admin',
        action: 'creator_reconcile_earnings',
        targetCollection: 'creatorBalances',
        targetId: creatorId,
        summary: `Conciliación ${creatorName}: ${res.reconciledCount} eventos (+$${res.creatorNetConfirmedUsd.toFixed(2)} USD)`,
      }).catch(() => {});
      setCreatorAdminMsg(
        `Ingresos conciliados para ${creatorName}: ${res.reconciledCount} eventos confirmados (+$${res.creatorNetConfirmedUsd.toFixed(2)} USD disponibles para retiro).`
      );
      await loadMonetizationOverview();
    } catch (error) {
      handleAdminActionError(
        error,
        setCreatorAdminErr,
        'No se pudieron conciliar los ingresos del creador.',
        () => handleReconcileCreator(creatorId)
      );
    } finally {
      setReconcilingCreatorId(null);
    }
  };

  const handleReviewFraudAlert = async (
    alertId: string,
    decision: 'dismissed' | 'confirmed_fraud'
  ) => {
    if (!isAdmin || busyAlertId) return;
    setCreatorAdminMsg('');
    setCreatorAdminErr('');
    setBusyAlertId(alertId);
    try {
      await reviewAdFraudAlert({
        alertId,
        decision,
        note: decision === 'confirmed_fraud' ? 'Confirmado en revisión manual' : 'Descartado en revisión',
      });
      setCreatorAdminMsg(
        decision === 'confirmed_fraud'
          ? 'Alerta marcada como tráfico inválido confirmado (sin bloqueo automático de cuenta).'
          : 'Alerta descartada tras revisión.'
      );
      await loadMonetizationOverview();
    } catch (error) {
      handleAdminActionError(
        error,
        setCreatorAdminErr,
        'No se pudo actualizar la alerta antifraude.',
        () => handleReviewFraudAlert(alertId, decision)
      );
    } finally {
      setBusyAlertId(null);
    }
  };

  const submitCreditCreatorLedger = async () => {
    if (!isAdmin) return;
    setCreatorAdminMsg('');
    setCreatorAdminErr('');

    const targetUid = activeCreatorUid;
    if (!targetUid) {
      setCreatorAdminErr('Selecciona un miembro Pro o Elite para acreditar el registro.');
      return;
    }

    const gross = Number(ledgerGrossUsd);
    if (!Number.isFinite(gross) || gross < 0.01 || gross > 50000) {
      setCreatorAdminErr('El monto bruto debe estar entre $0.01 y $50,000 USD.');
      return;
    }

    setCreditingCreator(true);
    try {
      const entry = await adminCreditCreatorLedger({
        targetUid,
        kind: ledgerKind,
        grossUsd: gross,
        platformCommissionPct: resolvedMonetization.platformCommissionPct,
        sourceSummary: ledgerSummary,
        idempotencyKey: `led-${targetUid.slice(0, 6)}-${Date.now().toString(36)}`,
      });
      const creatorName =
        members.find((m) => m.uid === targetUid)?.displayName || 'Creador';
      const isDebit =
        ledgerKind === 'refund' ||
        ledgerKind === 'chargeback' ||
        ledgerKind === 'invalid_traffic_adjustment' ||
        ledgerKind === 'tax_withholding';
      setLedgerSummary('');
      setCreatorAdminMsg(
        `${isDebit ? 'Reverso aplicado' : 'Acreditado'} a ${creatorName}: neto ${
          isDebit ? '-' : ''
        }$${entry.netCreatorUsd.toFixed(
          2
        )} USD (comisión plataforma $${entry.commissionUsd.toFixed(2)} USD · ${
          entry.platformCommissionPct
        }%).`
      );
    } catch (error) {
      handleAdminActionError(
        error,
        setCreatorAdminErr,
        'No se pudo registrar el movimiento al creador.',
        () => submitCreditCreatorLedger()
      );
    } finally {
      setCreditingCreator(false);
    }
  };

  const handleCreditCreatorLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCreditCreatorLedger();
  };

  const handleReviewVerifiedPayout = async (
    payoutId: string,
    creatorLabel: string,
    amountUsd: number,
    decision: 'in_review' | 'approved' | 'paid' | 'rejected'
  ) => {
    if (!isAdmin || busyPayoutId) return;
    setCreatorAdminMsg('');
    setCreatorAdminErr('');
    setBusyPayoutId(payoutId);
    const note = payoutNotesMap[payoutId] || '';
    try {
      await reviewVerifiedCreatorPayout({
        payoutId,
        decision,
        adminNote: note,
      });
      void recordAuditLog({
        actorUid: currentUid,
        actorEmail: userEmail,
        actorRole: 'admin',
        action: `payout_${decision}`,
        targetCollection: 'creatorPayouts',
        targetId: payoutId,
        summary: `Retiro verificado de ${creatorLabel} ($${amountUsd.toFixed(2)}) -> ${decision}`,
      }).catch(() => {});
      const statusTextMap: Record<typeof decision, string> = {
        in_review: 'En auditoría',
        approved: 'Aprobada',
        paid: 'Pagada',
        rejected: 'Rechazada',
      };
      setCreatorAdminMsg(
        `Retiro de ${creatorLabel} ($${amountUsd.toFixed(2)} USD) actualizado a "${statusTextMap[decision]}".`
      );
      await loadMonetizationOverview();
    } catch (error) {
      handleAdminActionError(
        error,
        setCreatorAdminErr,
        'No se pudo actualizar la solicitud de liquidación.',
        () => handleReviewVerifiedPayout(payoutId, creatorLabel, amountUsd, decision)
      );
    } finally {
      setBusyPayoutId(null);
    }
  };

  const handleReviewLegacyPayout = async (
    req: CreatorPayoutRequest,
    nextStatus: Extract<
      CreatorPayoutStatus,
      'in_review' | 'approved' | 'processing' | 'paid' | 'rejected'
    >
  ) => {
    if (!isAdmin) return;
    setCreatorAdminMsg('');
    setCreatorAdminErr('');
    setBusyPayoutId(req.id);
    const note = payoutNotesMap[req.id] || req.adminNote || '';
    try {
      await adminReviewPayoutRequest(req.id, nextStatus, note);
      setPayoutRequests((prev) =>
        prev.map((item) =>
          item.id === req.id ? { ...item, status: nextStatus, adminNote: note } : item
        )
      );
      setCreatorAdminMsg(
        `Solicitud histórica de ${req.creatorName} ($${req.requestedUsd.toFixed(2)} USD) actualizada.`
      );
    } catch (error) {
      handleAdminActionError(
        error,
        setCreatorAdminErr,
        'No se pudo actualizar la solicitud de liquidación.',
        () => handleReviewLegacyPayout(req, nextStatus)
      );
    } finally {
      setBusyPayoutId(null);
    }
  };

  const handleCopyCode = async (code: string) => {
    setQrPassError('');
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('clipboard_unavailable');
      }
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setQrPassError(
        'No se pudo copiar el código automáticamente. Selecciónalo y cópialo de forma manual.'
      );
    }
  };

  const submitGrantStaffAccess = async () => {
    if (!isAdmin) return;
    setStaffStatusMsg('');
    setStaffErrorMsg('');
    setSavingStaff(true);
    try {
      const added = await grantGranularStaffAccess({
        email: staffEmailInput,
        label: staffLabelInput,
        gymId: staffGymId,
        permissions: staffPermissions,
        expiryDays: Number(staffExpiryDays) || 0,
      });
      setStaffEmailInput('');
      setStaffLabelInput('');
      setStaffStatusMsg(`Acceso granular autorizado para ${added.email} en sede ${staffGymId}.`);
    } catch (error) {
      handleAdminActionError(
        error,
        setStaffErrorMsg,
        'No se pudo autorizar el correo electrónico.',
        () => submitGrantStaffAccess()
      );
    } finally {
      setSavingStaff(false);
    }
  };

  const handleGrantStaffAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitGrantStaffAccess();
  };

  const handleToggleStaffAccess = async (staff: UserControlStaffMember) => {
    if (!isAdmin) return;
    setStaffStatusMsg('');
    setStaffErrorMsg('');
    setBusyStaffEmail(staff.email);
    try {
      await toggleUserControlAccess(staff.email, !staff.active);
      setStaffStatusMsg(
        !staff.active
          ? `Acceso reactivado para ${staff.email}.`
          : `Acceso pausado temporalmente para ${staff.email}.`
      );
    } catch (error) {
      handleAdminActionError(
        error,
        setStaffErrorMsg,
        `No se pudo actualizar el acceso de ${staff.email}.`,
        () => handleToggleStaffAccess(staff)
      );
    } finally {
      setBusyStaffEmail(null);
    }
  };

  const handleRevokeStaffAccess = async (staff: UserControlStaffMember) => {
    if (!isAdmin) return;
    setStaffStatusMsg('');
    setStaffErrorMsg('');
    setBusyStaffEmail(staff.email);
    try {
      await revokeUserControlAccess(staff.email);
      setConfirmRevokeStaffEmail(null);
      setStaffStatusMsg(
        `Acceso revocado definitivamente para ${staff.email}. Ya no podrá ver ni gestionar usuarios.`
      );
    } catch (error) {
      handleAdminActionError(
        error,
        setStaffErrorMsg,
        `No se pudo revocar el acceso de ${staff.email}.`,
        () => handleRevokeStaffAccess(staff)
      );
    } finally {
      setBusyStaffEmail(null);
    }
  };

  const submitSaveGym = async () => {
    if (!isAdmin) return;
    setSavingGym(true);
    setGymStatusMsg('');
    try {
      const saved = await saveGymEntity({
        name: newGymName,
        city: newGymCity || 'Sede Local',
        country: 'Global',
        eliteMonthlyPriceUsd: Number(newGymPrice) || SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
        active: true,
      });
      setNewGymName('');
      setNewGymCity('');
      setGymStatusMsg(`Sede "${saved.name}" guardada (${saved.id}).`);
    } catch (err) {
      handleAdminActionError(
        err,
        setGymStatusMsg,
        'No se pudo guardar la sede.',
        () => submitSaveGym()
      );
    } finally {
      setSavingGym(false);
    }
  };

  const handleSaveGym = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitSaveGym();
  };

  const submitCreateCoachInvite = async () => {
    if (!isAdmin) return;
    setCreatingInvite(true);
    setCoachInviteStatus('');
    try {
      const inv = await createCoachInvite({
        email: inviteCoachEmail,
        label: inviteCoachLabel,
        gymId: inviteCoachGymId,
      });
      setInviteCoachEmail('');
      setCoachInviteStatus(`Invitación generada: ${inv.code} para ${inv.email}`);
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachInviteStatus,
        'Error creando invitación.',
        () => submitCreateCoachInvite()
      );
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCreateCoachInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCreateCoachInvite();
  };

  const handleRevokeCoachInviteAction = async (code: string) => {
    if (!isAdmin) return;
    setCoachInviteStatus('');
    try {
      await revokeCoachInvite(code);
      setCoachInviteStatus(`Invitación ${code} revocada.`);
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachInviteStatus,
        `No se pudo revocar la invitación ${code}.`,
        () => handleRevokeCoachInviteAction(code)
      );
    }
  };

  const submitAssignCoachPair = async () => {
    if (!isAdmin || !assignCoachUid || !assignAthleteUid) return;
    const coach = members.find((m) => m.uid === assignCoachUid);
    const athlete = members.find((m) => m.uid === assignAthleteUid);
    if (!coach || !athlete) return;
    setAssigningPair(true);
    try {
      await assignCoachAthlete({
        coachUid: coach.uid,
        coachEmail: coach.username || coach.displayName,
        athleteUid: athlete.uid,
        athleteName: athlete.displayName,
        gymId: coach.homeGymId || DEFAULT_GYM_ID,
      });
      setCoachInviteStatus(`Atleta ${athlete.displayName} asignado al coach ${coach.displayName}.`);
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachInviteStatus,
        'No se pudo asignar el par coach-atleta.',
        () => submitAssignCoachPair()
      );
    } finally {
      setAssigningPair(false);
    }
  };

  const handleAssignCoachPair = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitAssignCoachPair();
  };

  const handleRevokeCoachAthleteAction = async (athleteUid: string) => {
    if (!isAdmin) return;
    setCoachInviteStatus('');
    try {
      await revokeCoachAthlete(athleteUid);
      setCoachInviteStatus('Vínculo coach-atleta eliminado.');
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachInviteStatus,
        'No se pudo desvincular el par coach-atleta.',
        () => handleRevokeCoachAthleteAction(athleteUid)
      );
    }
  };

  const handleLoadAuditLogs = async () => {
    if (!isAdmin) return;
    setAuditOpen(true);
    setLoadingAudit(true);
    try {
      const items = await fetchAuditLogs();
      setAuditLogs(items);
    } catch (err) {
      handleAdminActionError(
        err,
        setCoachErrorStatus,
        'No se pudieron cargar los registros de auditoría.',
        () => handleLoadAuditLogs()
      );
    } finally {
      setLoadingAudit(false);
    }
  };

  const handleLoadFoodScannerMetrics = async () => {
    if (!isAdmin) return;
    setFoodMetricsOpen(true);
    setLoadingFoodMetrics(true);
    setFoodMetricsError('');
    try {
      const data = await fetchAdminFoodScannerMetrics(7);
      setFoodScannerMetrics(data);
    } catch (err) {
      handleAdminActionError(
        err,
        setFoodMetricsError,
        'No se pudieron cargar los fallos diarios de Alba Food Scanner.',
        () => handleLoadFoodScannerMetrics()
      );
    } finally {
      setLoadingFoodMetrics(false);
    }
  };

  const qrGeneratorCard = canGenerateQr ? (
    <section
      data-testid="qr-generator-section"
      className={`${isAdmin ? 'lg:col-span-5' : 'max-w-2xl'} ${ALBA_CLASSES.surfaceCard} p-5 sm:p-7 space-y-4`}
    >
      <div className="flex items-start gap-2.5">
        <QrCode className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
        <div>
          <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
            Tu QR Exclusivo Elite
          </h3>
          <p className="text-xs text-[var(--alba-ink-muted)]">
            Solo las cuentas propietarias y el personal autorizado pueden generar o revocar este QR para validar a miembros reales del gimnasio.
          </p>
          {!isAdmin && (
            <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {isQrOwner
                ? 'Cuenta propietaria autorizada para generar QR'
                : 'Personal autorizado para generar QR Elite'}
            </p>
          )}
        </div>
      </div>

      {primaryActivePass ? (
        <div className="py-4 border-y border-[var(--alba-hairline)] text-center space-y-3">
          {activeQrDataUrl ? (
            <img
              src={activeQrDataUrl}
              alt="Código QR exclusivo Alba Fitness Elite"
              loading="lazy"
              decoding="async"
              className="w-48 h-48 mx-auto rounded-2xl bg-white p-2.5 border border-black/[0.08]"
            />
          ) : qrRenderError ? (
            <div
              role="alert"
              className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-left space-y-2.5"
            >
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                {qrRenderError}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="md"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => setQrRetryNonce((n) => n + 1)}
              >
                Reintentar imagen QR
              </Button>
            </div>
          ) : (
            <div className="w-48 h-48 mx-auto rounded-2xl alba-skeleton" aria-hidden="true" />
          )}
          <div>
            <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
              {primaryActivePass.label}
            </p>
            <p className="mt-0.5 font-mono-num text-xs font-bold text-[#F04E23] select-all">
              {primaryActivePass.code}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyCode(primaryActivePass.code)}
              className="min-h-[44px] px-4 py-1.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copiar código
                </>
              )}
            </button>
            {activeQrDataUrl && (
              <a
                href={activeQrDataUrl}
                download={`alba-elite-qr-${primaryActivePass.code.toLowerCase()}.png`}
                className="min-h-[44px] px-4 py-1.5 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar QR
              </a>
            )}
          </div>
        </div>
      ) : (
        <div className="py-3 text-xs text-amber-600 dark:text-amber-400">
          Aún no tienes un QR activo. Genera uno abajo para mostrarlo en recepción a tus miembros del gym.
        </div>
      )}

      {qrPassError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-semibold text-red-700 dark:text-red-300 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{qrPassError}</span>
        </div>
      )}

      {qrPassNotice && !qrPassError && (
        <p
          role="status"
          className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {qrPassNotice}
        </p>
      )}

      <form onSubmit={handleCreatePass} className="space-y-2.5">
        <input
          type="text"
          maxLength={SCHEMA_BOUNDS.MAX_PASS_LABEL}
          value={newPassLabel}
          onChange={(e) => setNewPassLabel(e.target.value)}
          placeholder="Etiqueta (ej. Recepción Alumno Nuevo)"
          className="w-full min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={passGymId}
            onChange={(e) => setPassGymId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs"
          >
            {gyms.length > 0 ? (
              gyms.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))
            ) : (
              <option value={DEFAULT_GYM_ID}>Sede Principal ({DEFAULT_GYM_ID})</option>
            )}
          </select>
          <input
            type="number"
            min={1}
            max={720}
            value={passExpiryHours}
            onChange={(e) => setPassExpiryHours(e.target.value)}
            placeholder="Horas validez"
            title="Vigencia en horas"
            className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-mono-num"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-[var(--alba-ink-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={passSingleUse}
            onChange={(e) => setPassSingleUse(e.target.checked)}
            className="w-4 h-4 accent-[#F04E23]"
          />
          QR criptográfico de un solo uso (recomendado)
        </label>
        <Button
          type="submit"
          variant="primary"
          fullWidth
          disabled={creatingPass}
          leftIcon={<Plus className="w-4 h-4" />}
        >
          {creatingPass ? 'Generando...' : 'Generar código QR Elite'}
        </Button>
      </form>

      {gymPasses.length > 0 && (
        <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2">
          <p className="text-xs font-semibold text-zinc-500">
            Pases generados ({gymPasses.length})
          </p>
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] max-h-44 overflow-y-auto">
            {gymPasses.map((pass) => {
              const passState = pass.status || (pass.active ? 'disponible' : 'revocado');
              return (
                <div
                  key={pass.code}
                  className="flex items-center justify-between gap-2 text-xs py-2"
                >
                  <div className="min-w-0">
                    <p className="font-mono-num font-semibold truncate text-[#111315] dark:text-zinc-200">
                      {pass.code}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">
                      {pass.label} · {pass.gymId || DEFAULT_GYM_ID} ·{' '}
                      <span
                        className={
                          passState === 'disponible'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : passState === 'utilizado'
                            ? 'text-sky-600 dark:text-sky-400 font-semibold'
                            : 'text-amber-600 dark:text-amber-400 font-semibold'
                        }
                      >
                        {passState}
                      </span>
                      {pass.usedBy ? ` (${pass.usedBy.slice(0, 6)}...)` : ''}
                    </p>
                  </div>
                  {passState !== 'utilizado' && (
                    <button
                      type="button"
                      disabled={togglingPassCode === pass.code}
                      onClick={() => void handleTogglePass(pass)}
                      className="min-h-[36px] px-3 rounded-lg border border-[var(--alba-hairline-strong)] text-xs font-semibold shrink-0 disabled:opacity-50"
                    >
                      {togglingPassCode === pass.code
                        ? 'Actualizando...'
                        : pass.active
                        ? 'Revocar'
                        : 'Reactivar'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  ) : null;

  return (
    <div className="space-y-6 pt-2">
      {!isAdmin && qrGeneratorCard}

      {isAdmin && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Exclusive Owner QR Code Section */}
            {qrGeneratorCard}

            {/* Ads, Pro & Creator Program Settings */}
            <section className="lg:col-span-7 bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7">
              <div className="flex items-start gap-2.5 mb-4">
                <Megaphone className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                    Anuncios, Membresía Pro (${proPrice}/mes) y Creadores
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Ajusta la tarifa Pro sin anuncios y las reglas de elegibilidad y comisión del Programa de Creadores.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveMonetization} className="space-y-4">
                <label className="flex items-center justify-between gap-3 py-3 border-y border-[var(--alba-hairline)] cursor-pointer">
                  <span className="text-xs font-semibold text-[#111315] dark:text-zinc-200">
                    Mostrar anuncios a usuarios Promedio
                  </span>
                  <input
                    type="checkbox"
                    checked={adsEnabled}
                    onChange={(e) => setAdsEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#F04E23]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Título del anuncio
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_BOUNDS.MAX_AD_TITLE}
                      value={adTitle}
                      onChange={(e) => setAdTitle(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Texto del botón (CTA)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_BOUNDS.MAX_AD_CTA}
                      value={adCtaText}
                      onChange={(e) => setAdCtaText(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Descripción del anuncio
                  </label>
                  <textarea
                    required
                    rows={2}
                    maxLength={SCHEMA_BOUNDS.MAX_AD_DESC}
                    value={adDescription}
                    onChange={(e) => setAdDescription(e.target.value)}
                    className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Precio Pro (USD/mes)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={1}
                      max={100}
                      required
                      value={proPriceUsdInput}
                      onChange={(e) => setProPriceUsdInput(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Tarifa Elite gym (USD/mes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={5}
                      max={250}
                      required
                      value={elitePriceUsdInput}
                      onChange={(e) => setElitePriceUsdInput(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Enlace del anuncio (https://)
                    </label>
                    <input
                      type="url"
                      maxLength={SCHEMA_BOUNDS.MAX_URL}
                      value={adTargetUrl}
                      onChange={(e) => setAdTargetUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Link pago Pro ${proPrice}/mes
                    </label>
                    <input
                      type="url"
                      maxLength={SCHEMA_BOUNDS.MAX_URL}
                      value={proCheckoutUrl}
                      onChange={(e) => setProCheckoutUrl(e.target.value)}
                      placeholder="https://buy.stripe.com/..."
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                    />
                  </div>
                </div>

                {/* Interstitial & Rewarded Ad Cadence */}
                <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2.5">
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#111315] dark:text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={interstitialEnabledInput}
                        onChange={(e) => setInterstitialEnabledInput(e.target.checked)}
                        className="w-4 h-4 accent-[#F04E23]"
                      />
                      Intersticiales con salto (solo Promedio)
                    </label>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#111315] dark:text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rewardedUnlockInput}
                        onChange={(e) => setRewardedUnlockInput(e.target.checked)}
                        className="w-4 h-4 accent-[#F04E23]"
                      />
                      Recompensa 24h sin anuncios
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Salto (seg)
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={15}
                        value={interstitialSkipInput}
                        onChange={(e) => setInterstitialSkipInput(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Cooldown (seg)
                      </label>
                      <input
                        type="number"
                        min={30}
                        max={900}
                        value={interstitialCooldownInput}
                        onChange={(e) => setInterstitialCooldownInput(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Promo Pro cada N ads
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={10}
                        value={proPromoEveryNInput}
                        onChange={(e) => setProPromoEveryNInput(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-mono-num"
                      />
                    </div>
                  </div>
                </div>

                {/* Creator Program Config */}
                <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs font-semibold text-[#111315] dark:text-zinc-200">
                      Habilitar Programa de Creadores Pro / Elite
                    </span>
                    <input
                      type="checkbox"
                      checked={creatorProgramEnabledInput}
                      onChange={(e) => setCreatorProgramEnabledInput(e.target.checked)}
                      className="w-4 h-4 accent-[#F04E23]"
                    />
                  </label>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Comisión Alba (%)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={50}
                        step="0.5"
                        value={platformCommissionPctInput}
                        onChange={(e) => setPlatformCommissionPctInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Mínimo retiro (USD)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={500}
                        step="1"
                        value={creatorMinPayoutUsdInput}
                        onChange={(e) => setCreatorMinPayoutUsdInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Mín. seguidores
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={creatorMinFollowersInput}
                        onChange={(e) => setCreatorMinFollowersInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Antigüedad (días)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={365}
                        value={creatorMinAccountDaysInput}
                        onChange={(e) => setCreatorMinAccountDaysInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Mín. actividad
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={creatorMinActivityCountInput}
                        onChange={(e) => setCreatorMinActivityCountInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Mín. interacciones
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50000}
                        value={creatorMinEngagementsInput}
                        onChange={(e) => setCreatorMinEngagementsInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Seg. mínimos vista válida
                      </label>
                      <input
                        type="number"
                        min={SCHEMA_BOUNDS.MIN_VIDEO_WATCH_SECONDS}
                        max={SCHEMA_BOUNDS.MAX_VIDEO_WATCH_SECONDS}
                        value={minWatchSecondsInput}
                        onChange={(e) => setMinWatchSecondsInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Vistas por bloque
                      </label>
                      <input
                        type="number"
                        min={SCHEMA_BOUNDS.MIN_CREATOR_VIEWS_BLOCK_SIZE}
                        max={SCHEMA_BOUNDS.MAX_CREATOR_VIEWS_BLOCK_SIZE}
                        value={viewsBlockSizeInput}
                        onChange={(e) => setViewsBlockSizeInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        Bruto USD / bloque
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min={SCHEMA_BOUNDS.MIN_CREATOR_GROSS_USD_PER_BLOCK}
                        max={SCHEMA_BOUNDS.MAX_CREATOR_GROSS_USD_PER_BLOCK}
                        value={grossUsdPerBlockInput}
                        onChange={(e) => setGrossUsdPerBlockInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="min-h-[44px] px-5 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  {savingSettings ? 'Guardando...' : 'Guardar configuración de monetización'}
                </button>

                {settingsMsg && (
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {settingsMsg}
                  </p>
                )}
                {settingsErrorMsg && (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                    {settingsErrorMsg}
                  </p>
                )}
              </form>
            </section>
          </div>

          {/* Admin-only Creator Monetization Ledger, Reconciliation, Fraud & Payout Review */}
          <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <BadgeDollarSign className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                    Finanzas de Anuncios, Conciliación 80/20 y Retiros
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Anuncios generales de la app = 100% Alba Fitness. Anuncios válidos en videos de creadores = {resolvedMonetization.creatorSharePct}% creador / {resolvedMonetization.platformCommissionPct}% Alba Fitness.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loadingOverview}
                onClick={() => void loadMonetizationOverview()}
                className="min-h-[38px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04] disabled:opacity-50 shrink-0"
              >
                {loadingOverview ? 'Actualizando...' : 'Actualizar resumen'}
              </button>
            </div>

            {overviewError && (
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                {overviewError}
              </p>
            )}

            {adminOverview && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
                  <p className="text-xs font-semibold text-zinc-500">
                    Anuncios generales (100% Alba)
                  </p>
                  <p className="mt-1 font-display text-lg font-extrabold font-mono-num text-[var(--alba-ink)]">
                    ${adminOverview.platformAdRevenueUsd.toFixed(4)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
                  <p className="text-xs font-semibold text-zinc-500">
                    Bruto anuncios en videos
                  </p>
                  <p className="mt-1 font-display text-lg font-extrabold font-mono-num text-[var(--alba-ink)]">
                    ${adminOverview.creatorGrossUsd.toFixed(4)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
                  <p className="text-xs font-semibold text-zinc-500">
                    Neto creadores ({resolvedMonetization.creatorSharePct}%)
                  </p>
                  <p className="mt-1 font-display text-lg font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400">
                    ${adminOverview.creatorNetUsd.toFixed(4)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
                  <p className="text-xs font-semibold text-zinc-500">
                    Comisión Alba ({resolvedMonetization.platformCommissionPct}%)
                  </p>
                  <p className="mt-1 font-display text-lg font-extrabold font-mono-num text-[#F04E23]">
                    ${adminOverview.albaCommissionFromCreatorsUsd.toFixed(4)}
                  </p>
                </div>
              </div>
            )}

            {/* Pending Reconciliation Queue */}
            <div className="space-y-2 rounded-2xl border border-[var(--alba-hairline)] p-4">
              <p className="text-xs font-bold text-[var(--alba-ink)]">
                Ingresos estimados pendientes de conciliación ({adminOverview?.pendingReconciliationByCreator.length ?? 0})
              </p>
              {!adminOverview || adminOverview.pendingReconciliationByCreator.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  No hay eventos de anuncios pendientes por conciliar en este momento.
                </p>
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {adminOverview.pendingReconciliationByCreator.map((item) => {
                    const creatorName =
                      members.find((m) => m.uid === item.creatorId)?.displayName || item.creatorId;
                    const isBusy = reconcilingCreatorId === item.creatorId;
                    return (
                      <div
                        key={item.creatorId}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="text-xs">
                          <span className="font-bold text-[var(--alba-ink)]">
                            {creatorName}
                          </span>{' '}
                          <span className="text-zinc-500 font-mono-num">
                            · {item.count} eventos válidos · Estimado neto: +${item.estimatedNetUsd.toFixed(4)} USD
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReconcileCreator(item.creatorId)}
                          className="min-h-[36px] px-3.5 rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50 shrink-0"
                        >
                          {isBusy ? 'Conciliando...' : 'Conciliar ingresos'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Anti-Fraud Review Queue (No auto-ban) */}
            {adminOverview && adminOverview.fraudAlerts.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4">
                <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
                  Alertas antifraude para revisión manual ({adminOverview.fraudAlerts.filter((a) => a.status === 'pending_review').length} pendientes)
                </p>
                <div className="divide-y divide-amber-500/15">
                  {adminOverview.fraudAlerts.slice(0, 10).map((alert) => {
                    const creatorName =
                      members.find((m) => m.uid === alert.creatorId)?.displayName || alert.creatorId;
                    const isBusy = busyAlertId === alert.id;
                    return (
                      <div
                        key={alert.id}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--alba-ink)]">
                            {creatorName} · {alert.reason}{' '}
                            <span className="font-mono-num text-xs text-zinc-500">
                              ({alert.severity} · {alert.status})
                            </span>
                          </p>
                          <p className="text-xs text-zinc-500 truncate">
                            Video {alert.postId} · Espectador {alert.viewerUid}
                          </p>
                        </div>
                        {alert.status === 'pending_review' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReviewFraudAlert(alert.id, 'dismissed')}
                              className="min-h-[34px] px-2.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] disabled:opacity-50"
                            >
                              Descartar
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReviewFraudAlert(alert.id, 'confirmed_fraud')}
                              className="min-h-[34px] px-2.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/20 disabled:opacity-50"
                            >
                              Confirmar fraude
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Manual Ledger Adjustments / Bonuses */}
            <form
              onSubmit={handleCreditCreatorLedger}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-2xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]"
            >
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                  Creador (Pro / Elite) · Ajuste manual
                </label>
                <select
                  value={activeCreatorUid}
                  onChange={(e) => setSelectedCreatorUid(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#14171C] px-3 text-xs text-[var(--alba-ink)]"
                >
                  {creatorEligibleMembers.length === 0 ? (
                    <option value="">Sin miembros Pro / Elite</option>
                  ) : (
                    creatorEligibleMembers.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} ({getEffectiveTier(m).toUpperCase()})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                  Concepto de reparto
                </label>
                <select
                  value={ledgerKind}
                  onChange={(e) => setLedgerKind(e.target.value as CreatorLedgerKind)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#14171C] px-3 text-xs text-[var(--alba-ink)]"
                >
                  <option value="sponsorship_pool">Fondo de patrocinio</option>
                  <option value="bonus">Bono por desempeño</option>
                  <option value="adjustment">Ajuste administrativo</option>
                  <option value="invalid_traffic_adjustment">Tráfico inválido (-)</option>
                  <option value="tax_withholding">Retención fiscal (-)</option>
                  <option value="refund">Reembolso / devolución (-)</option>
                  <option value="chargeback">Contracargo (-)</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                  Bruto (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  max={50000}
                  required
                  value={ledgerGrossUsd}
                  onChange={(e) => setLedgerGrossUsd(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#14171C] px-3 text-xs font-mono-num"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                  Resumen verificado
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_BOUNDS.MAX_CREATOR_LEDGER_NOTE}
                  value={ledgerSummary}
                  onChange={(e) => setLedgerSummary(e.target.value)}
                  placeholder="Ej. Bono campaña mayo"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#14171C] px-3 text-xs"
                />
              </div>
              <div className="md:col-span-12 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                <p className="text-xs font-mono-num text-zinc-600 dark:text-zinc-300">
                  Neto creador: <strong className="text-emerald-600 dark:text-emerald-400">${ledgerPreview.netCreatorUsd.toFixed(2)}</strong> · Comisión Alba ({resolvedMonetization.platformCommissionPct}%): <strong>${ledgerPreview.commissionUsd.toFixed(2)}</strong>
                </p>
                <button
                  type="submit"
                  disabled={creditingCreator || creatorEligibleMembers.length === 0}
                  className="min-h-[42px] px-4 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                >
                  <Wallet className="w-4 h-4" />
                  {creditingCreator ? 'Acreditando...' : 'Registrar ajuste manual'}
                </button>
              </div>
            </form>

            {creatorAdminMsg && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {creatorAdminMsg}
              </p>
            )}
            {creatorAdminErr && (
              <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                {creatorAdminErr}
              </p>
            )}

            {/* Verified Backend Payout Requests Queue ($10+ minimum) */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                Solicitudes de retiro verificadas ({adminOverview?.payouts.length ?? 0})
              </p>
              {!adminOverview || adminOverview.payouts.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-2">
                  No hay solicitudes de retiro registradas en el ledger verificado todavía.
                </p>
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] border-t border-[var(--alba-hairline)]">
                  {adminOverview.payouts.map((raw) => {
                    const payoutId = String(raw.id || '');
                    const creatorId = String(raw.creatorId || '');
                    const creatorName =
                      members.find((m) => m.uid === creatorId)?.displayName || creatorId;
                    const amountUsd = typeof raw.amountUsd === 'number' ? raw.amountUsd : 0;
                    const destinationLabel = String(raw.destinationLabel || '');
                    const status = String(raw.status || 'pending_review');
                    const adminNote = typeof raw.adminNote === 'string' ? raw.adminNote : '';
                    const isBusy = busyPayoutId === payoutId;
                    const canProcess =
                      status === 'pending_review' ||
                      status === 'in_review' ||
                      status === 'approved';
                    return (
                      <div
                        key={payoutId}
                        className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-[var(--alba-ink)] truncate">
                            {creatorName}{' '}
                            <span className="font-mono-num text-[#F04E23]">
                              · ${amountUsd.toFixed(2)} USD
                            </span>
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            Destino: {destinationLabel} · Estado:{' '}
                            <strong className="text-[#111315] dark:text-zinc-200">{status}</strong>
                          </p>
                          {adminNote && (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              Nota: {adminNote}
                            </p>
                          )}
                        </div>
                        {canProcess && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <input
                              type="text"
                              maxLength={SCHEMA_BOUNDS.MAX_CREATOR_LEDGER_NOTE}
                              value={payoutNotesMap[payoutId] ?? adminNote}
                              onChange={(e) =>
                                setPayoutNotesMap((prev) => ({
                                  ...prev,
                                  [payoutId]: e.target.value,
                                }))
                              }
                              placeholder="Nota / ref. pago"
                              className="min-h-[38px] w-40 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs"
                            />
                            {status === 'pending_review' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleReviewVerifiedPayout(
                                    payoutId,
                                    creatorName,
                                    amountUsd,
                                    'in_review'
                                  )
                                }
                                className="min-h-[38px] px-2.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] disabled:opacity-50"
                              >
                                Auditar
                              </button>
                            )}
                            {(status === 'pending_review' || status === 'in_review') && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleReviewVerifiedPayout(
                                    payoutId,
                                    creatorName,
                                    amountUsd,
                                    'approved'
                                  )
                                }
                                className="min-h-[38px] px-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 disabled:opacity-50"
                              >
                                Aprobar
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleReviewVerifiedPayout(
                                  payoutId,
                                  creatorName,
                                  amountUsd,
                                  'paid'
                                )
                              }
                              className="min-h-[38px] px-3 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                            >
                              Pagada
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleReviewVerifiedPayout(
                                  payoutId,
                                  creatorName,
                                  amountUsd,
                                  'rejected'
                                )
                              }
                              className="min-h-[38px] px-2.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/20 disabled:opacity-50"
                            >
                              Rechazar
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {payoutRequests.length > 0 && (
              <details className="pt-2 border-t border-[var(--alba-hairline)]">
                <summary className="text-xs font-semibold text-zinc-500 cursor-pointer">
                  Historial previo de solicitudes ({payoutRequests.length})
                </summary>
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] mt-2">
                  {payoutRequests.map((req) => {
                    const isBusy = busyPayoutId === req.id;
                    const canProcess =
                      req.status === 'pending_review' ||
                      req.status === 'in_review' ||
                      req.status === 'approved' ||
                      req.status === 'processing';
                    return (
                      <div
                        key={req.id}
                        className="py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-bold">{req.creatorName}</span> · $
                          {req.requestedUsd.toFixed(2)} USD ({req.payoutDestination}) ·{' '}
                          <strong>{req.status}</strong>
                        </div>
                        {canProcess && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReviewLegacyPayout(req, 'paid')}
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#111315] dark:bg-white text-white dark:text-[#111315] font-semibold"
                            >
                              Pagada
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReviewLegacyPayout(req, 'rejected')}
                              className="min-h-[32px] px-2.5 rounded-lg border border-red-500/40 text-red-600 font-semibold"
                            >
                              Rechazar
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </details>
            )}
          </section>

          {/* Multi-Gym Registry & Coach Invites / Isolation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-4">
              <div className="flex items-start gap-2.5">
                <Building2 className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                    Sedes Alba Fitness ({gyms.length})
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Estructura multi-gimnasio con tarifas presenciales Elite y pases QR por sede.
                  </p>
                </div>
              </div>

              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] max-h-40 overflow-y-auto">
                {gyms.map((g) => (
                  <div key={g.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-[var(--alba-ink)]">{g.name}</p>
                      <p className="text-xs text-zinc-500 font-mono-num">
                        {g.city} · {g.id}
                      </p>
                    </div>
                    <span className="font-mono-num font-bold text-[#F04E23]">
                      ${g.eliteMonthlyPriceUsd.toFixed(2)}/mes
                    </span>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSaveGym} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_BOUNDS.MAX_GYM_NAME}
                  value={newGymName}
                  onChange={(e) => setNewGymName(e.target.value)}
                  placeholder="Nombre nueva sede"
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                />
                <input
                  type="text"
                  maxLength={60}
                  value={newGymCity}
                  onChange={(e) => setNewGymCity(e.target.value)}
                  placeholder="Ciudad"
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                />
                <input
                  type="number"
                  min={5}
                  max={250}
                  step="0.5"
                  value={newGymPrice}
                  onChange={(e) => setNewGymPrice(e.target.value)}
                  placeholder="Precio Elite USD"
                  aria-label="Tarifa mensual Elite de la sede"
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                />
                <button
                  type="submit"
                  disabled={savingGym}
                  className="min-h-[42px] px-3 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold"
                >
                  {savingGym ? 'Guardando...' : 'Registrar sede'}
                </button>
              </form>
              {gymStatusMsg && (
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {gymStatusMsg}
                </p>
              )}
            </section>

            <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-4">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                    Entrenadores certificados (aislados)
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Invita entrenadores revocables por código y asígnales únicamente sus atletas designados.
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateCoachInvite} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="email"
                  required
                  value={inviteCoachEmail}
                  onChange={(e) => setInviteCoachEmail(e.target.value)}
                  placeholder="coach@correo.com"
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                />
                <select
                  value={inviteCoachGymId}
                  onChange={(e) => setInviteCoachGymId(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs"
                >
                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={creatingInvite}
                  className="min-h-[42px] px-3 rounded-xl bg-[#F04E23] text-white text-xs font-semibold"
                >
                  {creatingInvite ? 'Creando...' : 'Invitar Coach'}
                </button>
              </form>

              {coachInviteStatus && (
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {coachInviteStatus}
                </p>
              )}

              {coachInvites.length > 0 && (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] max-h-32 overflow-y-auto">
                  {coachInvites.map((inv) => (
                    <div key={inv.code} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-mono-num font-bold truncate">{inv.code}</p>
                        <p className="text-xs text-zinc-500 truncate">
                          {inv.email} · {inv.status}
                        </p>
                      </div>
                      {inv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeCoachInviteAction(inv.code)}
                          className="min-h-[32px] px-2.5 rounded-lg border border-red-500/40 text-red-600 text-xs font-semibold"
                        >
                          Revocar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {coachCandidates.length > 0 && (
                <form onSubmit={handleAssignCoachPair} className="pt-2 border-t border-[var(--alba-hairline)] grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={assignCoachUid}
                    onChange={(e) => setAssignCoachUid(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs"
                  >
                    <option value="">Seleccionar coach...</option>
                    {coachCandidates.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {c.displayName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={assignAthleteUid}
                    onChange={(e) => setAssignAthleteUid(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs"
                  >
                    <option value="">Asignar atleta...</option>
                    {members.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={assigningPair || !assignCoachUid || !assignAthleteUid}
                    className="min-h-[40px] px-3 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold disabled:opacity-50"
                  >
                    Vincular par
                  </button>
                </form>
              )}

              {coachAthletes.length > 0 && (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] max-h-28 overflow-y-auto">
                  {coachAthletes.map((pair) => (
                    <div key={pair.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate">
                        {pair.athleteName} ← Coach {pair.coachEmail}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRevokeCoachAthleteAction(pair.athleteUid)}
                        className="text-red-600 font-semibold hover:underline shrink-0"
                      >
                        Desvincular
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Owner-Only Staff Delegation */}
          <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <UserPlus className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                    Personal autorizado · Control de Usuarios
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Solo tú ({ADMIN_EMAIL}) puedes autorizar o revocar correos electrónicos de empleados para gestionar membresías en Control de Usuarios.
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-xs font-semibold text-zinc-500 shrink-0">
                {authorizedStaff.filter((s) => s.active).length} activos · {authorizedStaff.length} total
              </span>
            </div>

            <form
              onSubmit={handleGrantStaffAccess}
              className="space-y-3 pt-1"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Correo electrónico del empleado
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={SCHEMA_BOUNDS.MAX_STAFF_EMAIL}
                    value={staffEmailInput}
                    onChange={(e) => setStaffEmailInput(e.target.value)}
                    placeholder="empleado@gmail.com"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs text-[var(--alba-ink)]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Cargo o nota (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_BOUNDS.MAX_STAFF_LABEL}
                    value={staffLabelInput}
                    onChange={(e) => setStaffLabelInput(e.target.value)}
                    placeholder="Ej. Recepción mañana"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs text-[var(--alba-ink)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Sede
                  </label>
                  <select
                    value={staffGymId}
                    onChange={(e) => setStaffGymId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs"
                  >
                    {gyms.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={savingStaff}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#D94017] disabled:opacity-60"
                  >
                    <UserPlus className="w-4 h-4" />
                    {savingStaff ? 'Autorizando...' : 'Autorizar personal'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffPermissions.canManageMembers}
                    onChange={(e) =>
                      setStaffPermissions((p) => ({ ...p, canManageMembers: e.target.checked }))
                    }
                    className="w-3.5 h-3.5 accent-[#F04E23]"
                  />
                  Gestionar miembros
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffPermissions.canAssignRoutines}
                    onChange={(e) =>
                      setStaffPermissions((p) => ({ ...p, canAssignRoutines: e.target.checked }))
                    }
                    className="w-3.5 h-3.5 accent-[#F04E23]"
                  />
                  Asignar rutinas
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffPermissions.canScanQr}
                    onChange={(e) =>
                      setStaffPermissions((p) => ({ ...p, canScanQr: e.target.checked }))
                    }
                    className="w-3.5 h-3.5 accent-[#F04E23]"
                  />
                  Escanear QR
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(staffPermissions.canGenerateQr)}
                    onChange={(e) =>
                      setStaffPermissions((p) => ({ ...p, canGenerateQr: e.target.checked }))
                    }
                    className="w-3.5 h-3.5 accent-[#F04E23]"
                  />
                  Generar QR Elite
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffPermissions.canManageBilling}
                    onChange={(e) =>
                      setStaffPermissions((p) => ({ ...p, canManageBilling: e.target.checked }))
                    }
                    className="w-3.5 h-3.5 accent-[#F04E23]"
                  />
                  Cobros Pro/Elite
                </label>
                <div className="inline-flex items-center gap-1.5">
                  <span>Vigencia (días, 0=indef.):</span>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={staffExpiryDays}
                    onChange={(e) => setStaffExpiryDays(e.target.value)}
                    className="w-16 min-h-[30px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 text-xs font-mono-num"
                  />
                </div>
              </div>
            </form>

            {staffStatusMsg && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {staffStatusMsg}
              </p>
            )}
            {staffErrorMsg && (
              <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                {staffErrorMsg}
              </p>
            )}

            {authorizedStaff.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 pt-2 border-t border-[var(--alba-hairline)]">
                Actualmente solo tu cuenta de propietario tiene acceso a Control de Usuarios. Agrega uno o varios correos arriba cuando contrates personal.
              </p>
            ) : (
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] border-t border-[var(--alba-hairline)]">
                {authorizedStaff.map((staff) => {
                  const isConfirmingRevoke = confirmRevokeStaffEmail === staff.email;
                  const isBusy = busyStaffEmail === staff.email;
                  return (
                    <div
                      key={staff.email}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-[#111315] dark:text-zinc-100 truncate">
                          {staff.email}{' '}
                          <span
                            className={`text-xs font-semibold ${
                              staff.active
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            · {staff.active ? 'Acceso activo' : 'Pausado'}
                          </span>
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {staff.label ? `${staff.label} · ` : ''}
                          {staff.permissions?.canManageMembers !== false
                            ? 'Gestión de miembros'
                            : 'Sin gestión de miembros'}
                          {' · '}
                          <span
                            className={
                              staff.permissions?.canGenerateQr
                                ? 'font-semibold text-[#F04E23]'
                                : undefined
                            }
                          >
                            {staff.permissions?.canGenerateQr
                              ? 'Puede generar QR Elite'
                              : 'Sin permiso para generar QR'}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleStaffAccess(staff)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04] disabled:opacity-50"
                        >
                          {staff.active ? 'Pausar' : 'Reactivar'}
                        </button>
                        {isConfirmingRevoke ? (
                          <div className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/10 border border-red-500/30 px-2.5 py-1">
                            <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                              ¿Revocar?
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRevokeStaffAccess(staff)}
                              className="min-h-[30px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                            >
                              Sí, revocar
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRevokeStaffEmail(null)}
                              className="min-h-[30px] px-2 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRevokeStaffEmail(staff.email)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/20 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Revocar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* Control de Usuarios */}
      {canUseUserControl && (
      <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#F04E23]" />
            <div>
              <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                Control de Usuarios: Promedio vs Pro vs Elite
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                {tierCounts.promedio} Promedio · {tierCounts.pro} Pro (${proPrice}/mes) · {tierCounts.elite} Elite (QR gym)
                {tierCounts.expired > 0 ? ` · ${tierCounts.expired} Pro vencidos` : ''}
              </p>
              {!isAdmin && (
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  Acceso autorizado por el propietario ({ADMIN_EMAIL})
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tierCounts.unSyncedExpiredPro > 0 && (
              <button
                type="button"
                disabled={deactivatingExpiredBatch}
                onClick={() => void handleDeactivateAllExpiredPro()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-500/25 disabled:opacity-60"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {deactivatingExpiredBatch
                  ? 'Desactivando...'
                  : `Desactivar Pro vencidos (${tierCounts.unSyncedExpiredPro})`}
              </button>
            )}
            <span className="font-mono-num text-xs font-semibold text-zinc-500">
              {members.length} usuarios totales
            </span>
          </div>
        </div>

        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
          Los miembros <strong>Pro</strong> vencen cada 30 días si no renuevan su mensualidad y pasan automáticamente a <strong>Promedio</strong>. Puedes desactivar individualmente a un miembro <strong>Elite</strong> que ya no pertenezca al gym sin invalidar el QR de recepción.
        </p>

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
            placeholder="Buscar usuario por nombre, @usuario, código QR o comprobante..."
            className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs text-[var(--alba-ink)]"
          />
        </div>

        <div className="flex items-center gap-1.5 p-1.5 mb-4 bg-[var(--alba-surface-subtle)] rounded-2xl overflow-x-auto no-scrollbar">
          {(
            [
              ['all', `Todos (${members.length})`],
              ['elite', `Elite (${tierCounts.elite})`],
              ['pro', `Pro (${tierCounts.pro})`],
              ['promedio', `Promedio (${tierCounts.promedio})`],
              ['pending', `Pagos pendientes (${tierCounts.pending})`],
              ['expired', `Pro vencidos (${tierCounts.expired})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTierFilter(key)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tierFilter === key
                  ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {coachActionStatus && (
          <p className="mb-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {coachActionStatus}
          </p>
        )}
        {coachErrorStatus && (
          <p className="mb-3 text-xs font-semibold text-red-600 dark:text-red-400">
            {coachErrorStatus}
          </p>
        )}

        {loadingMembers ? (
          <p className="text-sm text-zinc-500 py-4">Cargando lista de usuarios...</p>
        ) : filteredMembers.length === 0 ? (
          <p className="text-sm text-zinc-500 py-4">
            No hay usuarios en esta categoría.
          </p>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {filteredMembers.map((m) => {
              const memberTier = getEffectiveTier(m);
              const memberProExpired =
                m.proStatus === 'expired' || isProMembershipExpired(m);
              const memberProExpiryLabel = getProExpirationLabel(m);
              const memberProDays = getProDaysRemaining(m);
              const inactiveDays = m.lastAttendanceDate
                ? daysBetween(m.lastAttendanceDate, todayKey)
                : m.inactivityThresholdDays;
              const needsAttention = inactiveDays >= m.inactivityThresholdDays;
              const isConfirmingDeactivate = confirmDeactivateUid === m.uid;

              return (
                <div
                  key={m.uid}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-[#111315] dark:text-zinc-100">
                      {m.displayName}{' '}
                      {m.username ? (
                        <span className="text-xs font-normal text-zinc-400">@{m.username} </span>
                      ) : null}
                      <span
                        className={`font-semibold text-xs ${
                          memberTier === 'elite'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : memberTier === 'pro'
                            ? 'text-[#F04E23]'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        ·{' '}
                        {memberTier === 'elite'
                          ? 'Miembro Elite (QR)'
                          : memberTier === 'pro'
                          ? `Miembro Pro ($${proPrice}/mes)`
                          : memberProExpired
                          ? 'Usuario Promedio (Pro vencido)'
                          : 'Usuario Promedio'}
                      </span>
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {GOAL_LABELS[m.goal]} · Meta {m.weeklyTargetDays}d/sem · Última visita:{' '}
                      {m.lastAttendanceDate
                        ? formatReadableDateEs(m.lastAttendanceDate)
                        : 'Sin visitas'}{' '}
                      ·{' '}
                      <span
                        className={
                          needsAttention
                            ? 'font-semibold text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {inactiveDays} días sin asistir
                      </span>
                    </p>
                    {memberTier === 'elite' && m.elitePassCode && (
                      <p className="text-xs font-mono-num text-emerald-600 dark:text-emerald-400">
                        Pase QR: {m.elitePassCode}
                      </p>
                    )}
                    {memberTier === 'pro' && memberProExpiryLabel && (
                      <p className="text-xs font-mono-num text-zinc-500 dark:text-zinc-400">
                        Mensualidad Pro vence: {memberProExpiryLabel}
                        {memberProDays !== null
                          ? ` (${Math.max(0, memberProDays)}d restantes)`
                          : ''}
                      </p>
                    )}
                    {m.proStatus === 'pending' && memberTier === 'promedio' && (
                      <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                        Solicitud Pro pendiente · Comprobante: {m.proReference}
                      </p>
                    )}
                    {memberTier === 'promedio' && memberProExpired && (
                      <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                        Pro desactivado por falta de pago mensual
                        {memberProExpiryLabel ? ` (venció ${memberProExpiryLabel})` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isAdmin && m.uid === currentUid ? (
                      <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 px-2.5 py-1.5 rounded-xl border border-[var(--alba-hairline)]">
                        Tu cuenta (solo propietario modifica tu nivel)
                      </span>
                    ) : (
                      <>
                        {memberTier === 'promedio' && (
                          <button
                            type="button"
                            disabled={busyMemberUid === m.uid}
                            onClick={() => void handleChangeMemberTier(m, 'pro')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50"
                          >
                            {m.proStatus === 'pending' || memberProExpired
                              ? 'Aprobar Pro (+30d)'
                              : 'Activar Pro (+30d)'}
                          </button>
                        )}
                        {memberTier === 'pro' && (
                          <>
                            <button
                              type="button"
                              disabled={busyMemberUid === m.uid}
                              onClick={() => void handleChangeMemberTier(m, 'pro')}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50"
                            >
                              Renovar +30d
                            </button>
                            <button
                              type="button"
                              disabled={busyMemberUid === m.uid}
                              onClick={() => void handleDeactivateUnpaidPro(m)}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20 disabled:opacity-50"
                            >
                              Desactivar Pro (no pagó)
                            </button>
                          </>
                        )}
                        {memberTier !== 'elite' && (
                          <button
                            type="button"
                            disabled={busyMemberUid === m.uid}
                            onClick={() => void handleChangeMemberTier(m, 'elite')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/10 disabled:opacity-50"
                          >
                            Hacer Elite
                          </button>
                        )}
                        {memberTier === 'elite' &&
                          (isConfirmingDeactivate ? (
                            <div className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/10 border border-red-500/30 px-2.5 py-1">
                              <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                                ¿Ya no es del gym?
                              </span>
                              <button
                                type="button"
                                disabled={busyMemberUid === m.uid}
                                onClick={() => void handleDeactivateElite(m)}
                                className="min-h-[30px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                              >
                                Confirmar baja
                              </button>
                              <button
                                type="button"
                                disabled={busyMemberUid === m.uid}
                                onClick={() => setConfirmDeactivateUid(null)}
                                className="min-h-[30px] px-2 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyMemberUid === m.uid}
                              onClick={() => setConfirmDeactivateUid(m.uid)}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/20 disabled:opacity-50"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              Desactivar Elite
                            </button>
                          ))}
                      </>
                    )}
                    <button
                      type="button"
                      disabled={busyMemberUid === m.uid}
                      onClick={() => void handleCoachNudge(m, inactiveDays)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] px-3 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Alerta
                    </button>
                    <button
                      type="button"
                      disabled={busyMemberUid === m.uid}
                      onClick={() => void handleAssignQuickRoutine(m)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--alba-hairline-strong)] px-3 py-1.5 text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04] disabled:opacity-50"
                    >
                      <Dumbbell className="w-3.5 h-3.5" />
                      Rutina
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}
      {isAdmin && (
        <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#F04E23]" />
              <div>
                <h3 className="font-display text-base font-bold text-[var(--alba-ink)]">
                  Bitácora inmutable de auditoría
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Registro trazable de cambios en membresías, pases QR, staff, sedes y liquidaciones.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={loadingAudit}
              onClick={() => void handleLoadAuditLogs()}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
            >
              {loadingAudit ? 'Cargando...' : auditOpen ? 'Actualizar' : 'Ver bitácora'}
            </button>
          </div>

          {auditOpen && (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] max-h-64 overflow-y-auto border-t border-[var(--alba-hairline)] pt-2">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">Sin registros de auditoría recientes.</p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                      <p className="font-semibold text-[var(--alba-ink)]">
                        [{log.action}] {log.summary}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {log.actorEmail} ({log.actorRole}) · {log.targetCollection}/{log.targetId}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      )}

      {isAdmin && (
        <section
          data-testid="admin-food-scanner-metrics"
          className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-3"
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#F04E23]" />
              <div>
                <h3 className="font-display text-base font-bold text-[var(--alba-ink)]">
                  Alba Food Scanner · Fallos diarios por causa
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Conteo diario clasificado (timeout, cuota, JSON inválido, vacío, bloqueado y red).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('alba:open-admin-perf-diagnostics'));
                }}
                data-testid="open-admin-perf-diagnostics-btn"
                className="min-h-[44px] px-3.5 rounded-xl border border-[#F04E23]/40 bg-[#F04E23]/10 text-[#F04E23] text-xs font-semibold hover:bg-[#F04E23]/15"
              >
                Diagnóstico de rendimiento
              </button>
              <button
                type="button"
                disabled={loadingFoodMetrics}
                onClick={() => void handleLoadFoodScannerMetrics()}
                className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
              >
                {loadingFoodMetrics
                  ? 'Cargando...'
                  : foodMetricsOpen
                  ? 'Actualizar conteo'
                  : 'Ver fallos diarios'}
              </button>
            </div>
          </div>

          {foodMetricsError && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">
              {foodMetricsError}
            </p>
          )}

          {foodMetricsOpen && foodScannerMetrics && (
            <div className="space-y-3 border-t border-[var(--alba-hairline)] pt-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--alba-ink)]">
                  Hoy ({foodScannerMetrics.todayKey})
                </span>
                <span className="font-mono-num font-bold text-[#F04E23]">
                  {foodScannerMetrics.today.total} fallos registrados
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {(
                  [
                    ['timeout', 'Timeout'],
                    ['cuota', 'Cuota'],
                    ['json_invalido', 'JSON inválido'],
                    ['vacio', 'Vacío'],
                    ['bloqueado', 'Bloqueado'],
                    ['red', 'Red'],
                  ] as const
                ).map(([causeKey, label]) => (
                  <div
                    key={causeKey}
                    className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-2.5 text-xs"
                  >
                    <p className="text-[var(--alba-ink-muted)]">{label}</p>
                    <p className="mt-1 font-mono-num text-base font-extrabold text-[var(--alba-ink)]">
                      {foodScannerMetrics.today.byCause[causeKey] ?? 0}
                    </p>
                  </div>
                ))}
              </div>

              {foodScannerMetrics.days.length > 1 && (
                <div className="divide-y divide-[var(--alba-hairline)] border-t border-[var(--alba-hairline)] pt-2">
                  {foodScannerMetrics.days.slice(1).map((day) => (
                    <div
                      key={day.dayKey}
                      className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num text-[var(--alba-ink-muted)]"
                    >
                      <span className="font-semibold text-[var(--alba-ink)]">{day.dayKey}</span>
                      <span>
                        Total {day.total} · T:{day.byCause.timeout} · C:{day.byCause.cuota} · J:{day.byCause.json_invalido} · V:{day.byCause.vacio} · B:{day.byCause.bloqueado} · R:{day.byCause.red}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {pendingMfaAction && mfaConfig && (
        <MfaChallengeModal
          uid={currentUid}
          mfaConfig={mfaConfig}
          title="Verificación administrativa 2FA"
          subtitle="Confirma tu segundo factor para ejecutar esta operación administrativa."
          onVerified={() => {
            const retryFn = pendingMfaAction;
            setPendingMfaAction(null);
            if (retryFn) {
              void retryFn();
            }
          }}
          onCancel={() => setPendingMfaAction(null)}
        />
      )}
    </div>
  );
};
