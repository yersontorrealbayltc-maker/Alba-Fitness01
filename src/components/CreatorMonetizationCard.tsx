import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Coins,
  Crown,
  Film,
  Info,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  fetchCreatorDashboard,
  requestVerifiedCreatorPayout,
} from '../services/platformEvolutionService';
import {
  AttendanceLog,
  CommunityPost,
  CreatorDashboardPayload,
  CreatorLedgerEntry,
  CreatorLedgerKind,
  CreatorMonetizationStats,
  CreatorPayoutRequest,
  CreatorPayoutStatus,
  MonetizationPeriodKey,
  MonetizationSettings,
  SCHEMA_BOUNDS,
  UserProfile,
} from '../types';
import {
  computeCreatorEligibility,
  computeCreatorWalletSummary,
} from '../utils/creatorEngine';

interface CreatorMonetizationCardProps {
  profile: UserProfile;
  userEmail: string;
  effectiveTier: 'promedio' | 'pro' | 'elite';
  monetizationSettings: MonetizationSettings;
  followersCount: number;
  userPosts: CommunityPost[];
  logs: AttendanceLog[];
  ledgerEntries: CreatorLedgerEntry[];
  payoutRequests: CreatorPayoutRequest[];
  creatorStats?: CreatorMonetizationStats | null;
  onOpenMembership: (tab: 'qr' | 'pro') => void;
}

const PERIOD_OPTIONS: { key: MonetizationPeriodKey; label: string }[] = [
  { key: 'today', label: 'Hoy' },
  { key: '7d', label: '7 días' },
  { key: '30d', label: '30 días' },
  { key: 'this_month', label: 'Este mes' },
  { key: 'last_month', label: 'Mes pasado' },
];

const LEDGER_KIND_LABELS: Record<CreatorLedgerKind, string> = {
  video_views: 'Anuncios válidos en videos (80/20)',
  sponsorship_pool: 'Fondo de comunidad',
  bonus: 'Bono por mérito',
  adjustment: 'Ajuste administrativo',
  invalid_traffic_adjustment: 'Ajuste por tráfico inválido',
  tax_withholding: 'Retención fiscal',
  refund: 'Reembolso aplicado',
  chargeback: 'Contracargo aplicado',
};

const PAYOUT_STATUS_LABELS: Record<CreatorPayoutStatus, string> = {
  pending: 'Pendiente de revisión',
  pending_review: 'Pendiente de revisión',
  in_review: 'En auditoría detallada',
  approved: 'Aprobada · por pagar',
  processing: 'Procesando desembolso',
  paid: 'Liquidada',
  rejected: 'Rechazada',
};

export const CreatorMonetizationCard: React.FC<CreatorMonetizationCardProps> = ({
  profile,
  userEmail,
  effectiveTier,
  monetizationSettings,
  followersCount,
  userPosts,
  logs,
  ledgerEntries,
  payoutRequests,
  creatorStats,
  onOpenMembership,
}) => {
  const isOnline = useOnlineStatus();
  const [period, setPeriod] = useState<MonetizationPeriodKey>('30d');
  const [dashboard, setDashboard] = useState<CreatorDashboardPayload | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [dashWarning, setDashWarning] = useState('');
  const [payoutDestInput, setPayoutDestInput] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestMsg, setRequestMsg] = useState('');
  const [requestErr, setRequestErr] = useState('');
  const payoutIdemKeyRef = useRef<string>('');

  const loadDashboard = useCallback(async () => {
    if (!isOnline) return;
    setLoadingDash(true);
    setDashWarning('');
    try {
      const data = await fetchCreatorDashboard(period);
      setDashboard(data);
    } catch (err) {
      setDashWarning(
        err instanceof Error
          ? err.message
          : 'No pudimos sincronizar métricas con el servidor en este momento.'
      );
    } finally {
      setLoadingDash(false);
    }
  }, [period, isOnline]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const eligibility = useMemo(
    () =>
      computeCreatorEligibility({
        profile,
        effectiveTier,
        userEmail,
        settings: monetizationSettings,
        followersCount,
        userPosts,
        logs,
      }),
    [
      profile,
      effectiveTier,
      userEmail,
      monetizationSettings,
      followersCount,
      userPosts,
      logs,
    ]
  );

  const fallbackWallet = useMemo(
    () =>
      computeCreatorWalletSummary({
        ledgerEntries,
        payoutRequests,
        stats: creatorStats,
        settings: monetizationSettings,
        eligible: eligibility.eligible,
      }),
    [ledgerEntries, payoutRequests, creatorStats, monetizationSettings, eligibility.eligible]
  );

  const estimatedPendingUsd =
    dashboard?.balances.estimatedPendingUsd ?? 0;
  const confirmedAvailableUsd =
    dashboard?.balances.confirmedAvailableUsd ?? fallbackWallet.availableBalanceUsd;
  const reservedForPayoutUsd =
    dashboard?.balances.reservedForPayoutUsd ?? fallbackWallet.pendingPayoutUsd;
  const lifetimePaidUsd =
    dashboard?.balances.lifetimePaidUsd ?? fallbackWallet.paidOutUsd;
  const minPayoutUsd = Math.max(
    SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_PAYOUT_USD,
    dashboard?.balances.minPayoutUsd ?? fallbackWallet.minPayoutUsd
  );
  const canRequestPayout =
    Boolean(dashboard?.balances.canRequestPayout) ||
    (eligibility.eligible && confirmedAvailableUsd >= minPayoutUsd);

  const totalValidAdViews =
    dashboard?.totals.totalValidAdViews ?? creatorStats?.totalValidAdViews ?? 0;
  const totalOrganicViews =
    dashboard?.totals.totalOrganicViews ?? creatorStats?.totalOrganicViews ?? 0;
  const activeFraudAlerts = dashboard?.totals.activeFraudAlertsCount ?? 0;

  const proPrice = (
    monetizationSettings.proPriceUsd || SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD
  ).toFixed(2);

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requestBusy) return;
    setRequestMsg('');
    setRequestErr('');
    if (!isOnline) {
      setRequestErr('Sin conexión. Conéctate a internet para solicitar la liquidación.');
      return;
    }
    if (!canRequestPayout || confirmedAvailableUsd < minPayoutUsd) {
      setRequestErr(
        `Debes alcanzar el mínimo de $${minPayoutUsd.toFixed(
          2
        )} USD en saldo confirmado disponible (el saldo estimado pendiente requiere conciliación).`
      );
      return;
    }
    if (payoutDestInput.trim().length < 4) {
      setRequestErr('Indica una cuenta o método de cobro válido (mín. 4 caracteres).');
      return;
    }

    setRequestBusy(true);
    if (!payoutIdemKeyRef.current) {
      payoutIdemKeyRef.current = `pay_${profile.uid.slice(0, 12)}_${Date.now().toString(36)}`;
    }
    try {
      const res = await requestVerifiedCreatorPayout({
        destinationLabel: payoutDestInput.trim(),
        method: 'paypal_o_transferencia',
        requestedAmountUsd: confirmedAvailableUsd,
        idempotencyKey: payoutIdemKeyRef.current,
      });
      payoutIdemKeyRef.current = '';
      setPayoutDestInput('');
      setRequestMsg(
        `Solicitud #${res.payoutId.slice(-6)} enviada por $${res.amountUsd.toFixed(
          2
        )} USD. Pasará por revisión administrativa.`
      );
      await loadDashboard();
    } catch (err) {
      setRequestErr(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar tu solicitud de liquidación.'
      );
    } finally {
      setRequestBusy(false);
    }
  };

  const mergedPayouts = useMemo(() => {
    if (dashboard?.payouts && dashboard.payouts.length > 0) {
      return dashboard.payouts.map((p) => ({
        id: String(p.id || ''),
        status: (String(p.status || 'pending_review') as CreatorPayoutStatus),
        payoutDestination: String(p.destinationLabel || p.payoutDestination || ''),
        requestedUsd: Number(p.amountUsd ?? p.requestedUsd ?? 0),
        adminNote: typeof p.adminNote === 'string' ? p.adminNote : '',
      }));
    }
    return payoutRequests.map((p) => ({
      id: p.id,
      status: p.status,
      payoutDestination: p.payoutDestination,
      requestedUsd: p.requestedUsd,
      adminNote: p.adminNote || '',
    }));
  }, [dashboard?.payouts, payoutRequests]);

  const payoutProgressPct = Math.min(
    100,
    Math.max(0, Math.round((confirmedAvailableUsd / Math.max(1, minPayoutUsd)) * 100))
  );

  return (
    <div className="space-y-6">
      <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-7 space-y-5">
        {/* Prototype Dark Orange-Glow Creator Balance & 80/20 Split Showcase */}
        <div
          data-testid="creator-monetization-hero"
          className="alba-intelligence-hero rounded-2xl p-5 sm:p-6 text-white space-y-5"
        >
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/25 text-xs font-bold text-emerald-300">
                  {effectiveTier === 'elite' ? (
                    <Crown className="w-3.5 h-3.5" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Programa de Creadores Pro / Elite · Modelo 80/20
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                {!eligibility.programEnabled
                  ? 'Programa pausado temporalmente'
                  : eligibility.eligible
                  ? 'Creador elegible · Monetización sobre anuncios en tus videos'
                  : `Progreso de elegibilidad (${eligibility.metCount}/${eligibility.totalCount} requisitos)`}
              </h2>
              <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl leading-relaxed">
                Los ingresos provienen exclusivamente de <strong className="text-white">anuncios válidos mostrados en tus propios videos</strong> (<strong className="font-mono-num text-[#FB923C]">80% creador</strong> / <strong className="font-mono-num text-zinc-200">20% Alba Fitness</strong>). Las vistas orgánicas sin anuncio generan <strong className="text-white">$0.00</strong> y los anuncios generales de la app son 100% de la plataforma.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={loadingDash || !isOnline}
                onClick={() => void loadDashboard()}
                className="min-h-[44px] px-3.5 rounded-xl border border-white/20 bg-white/10 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/20 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDash ? 'animate-spin' : ''}`} />
                Actualizar
              </button>
              {effectiveTier === 'promedio' && (
                <button
                  type="button"
                  onClick={() => onOpenMembership('pro')}
                  className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] bg-gradient-to-r from-[#F04E23] to-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:from-[#F97316] hover:to-[#DC4118] shadow-sm shadow-[#F04E23]/30"
                >
                  <Sparkles className="w-4 h-4" />
                  Activar Pro (${proPrice}/mes)
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-white/10">
            {/* Confirmed Balance + Payout Threshold Progress */}
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-zinc-300">
                  Saldo confirmado retirable
                </span>
                <span className="text-xs font-mono-num font-semibold text-emerald-300">
                  Mínimo ${minPayoutUsd.toFixed(2)} USD
                </span>
              </div>
              <p className="font-display text-3xl sm:text-4xl font-extrabold font-mono-num text-white tracking-tight">
                ${confirmedAvailableUsd.toFixed(2)}{' '}
                <span className="text-sm font-bold text-zinc-300">USD</span>
              </p>
              <div className="space-y-1">
                <div
                  data-testid="creator-payout-progress"
                  className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-500"
                    style={{ width: `${payoutProgressPct}%` }}
                  />
                </div>
                <p className="text-xs font-mono-num text-zinc-300">
                  {payoutProgressPct}% del mínimo para solicitar cobro
                </p>
              </div>
            </div>

            {/* Visual 80/20 Split Bar */}
            <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3.5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="text-[#FB923C] font-mono-num">80% Creador</span>
                <span className="text-zinc-300 font-mono-num">20% Alba Fitness</span>
              </div>
              <div
                data-testid="creator-split-bar"
                className="h-3 w-full rounded-full overflow-hidden flex bg-white/10"
              >
                <div className="w-[80%] h-full bg-gradient-to-r from-[#F04E23] to-[#FB923C]" />
                <div className="w-[20%] h-full bg-zinc-400/50" />
              </div>
              <p className="text-xs text-zinc-300">
                Reparto transparente sobre anuncios verificados en tus videos.
              </p>
            </div>
          </div>
        </div>

        {/* Period Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setPeriod(opt.key)}
              className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold transition-colors ${
                period === opt.key
                  ? 'bg-[#0F1115] dark:bg-white text-white dark:text-[#0F1115]'
                  : 'bg-[var(--alba-surface-subtle)] text-zinc-600 dark:text-zinc-400 hover:text-[#111315] dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {dashWarning && (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
            {dashWarning}
          </p>
        )}

        {/* Strict Separation: Estimated Pending vs Confirmed Available */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--alba-hairline)]">
          <div className="rounded-2xl bg-[#F4F4F2]/80 dark:bg-[#0A0C0F]/80 p-4 border border-[var(--alba-hairline)]">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Confirmado disponible (retirable)
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400">
              ${confirmedAvailableUsd.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
              Mínimo retiro: ${minPayoutUsd.toFixed(2)} USD
            </p>
          </div>

          <div className="rounded-2xl bg-[#F4F4F2]/80 dark:bg-[#0A0C0F]/80 p-4 border border-[var(--alba-hairline)]">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Estimado pendiente de conciliación
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold font-mono-num text-amber-600 dark:text-amber-400">
              ${estimatedPendingUsd.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              No retirable hasta conciliar
            </p>
          </div>

          <div className="rounded-2xl bg-[#F4F4F2]/80 dark:bg-[#0A0C0F]/80 p-4 border border-[var(--alba-hairline)]">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Anuncios válidos / Orgánicas
            </p>
            <p className="mt-1 font-display text-xl font-extrabold font-mono-num text-[var(--alba-ink)]">
              {totalValidAdViews.toLocaleString()} / {totalOrganicViews.toLocaleString()}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
              RPM neto periodo: ${(dashboard?.periodSummary.netRpmUsd ?? 0).toFixed(2)}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F4F4F2]/80 dark:bg-[#0A0C0F]/80 p-4 border border-[var(--alba-hairline)]">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Pagado / En revisión
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold font-mono-num text-[var(--alba-ink)]">
              ${lifetimePaidUsd.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
              Reservado: ${reservedForPayoutUsd.toFixed(2)}
            </p>
          </div>
        </div>

        {activeFraudAlerts > 0 && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Detectamos {activeFraudAlerts} evento(s) con actividad inusual en revisión manual. Tu cuenta sigue activa mientras el equipo verifica las impresiones.
            </span>
          </div>
        )}

        {/* Per-video monetization breakdown */}
        {dashboard?.videos && dashboard.videos.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <h3 className="font-display text-sm font-bold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
              <Film className="w-4 h-4 text-[#F04E23]" />
              Rendimiento por video publicado ({dashboard.videos.length})
            </h3>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/50 dark:bg-[#0A0C0F]/50 px-4">
              {dashboard.videos.map((v) => (
                <div
                  key={v.postId}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--alba-ink)] truncate">
                      {v.titleSnippet || `Video ${v.postId.slice(0, 10)}`}
                    </p>
                    <p className="text-xs font-mono-num text-zinc-500 dark:text-zinc-400">
                      {v.validAdViews ?? 0} c/ anuncio · {v.organicViews ?? 0} orgánicas ($0.00)
                    </p>
                  </div>
                  <div className="font-mono-num text-right shrink-0">
                    <p className="font-bold text-emerald-600 dark:text-emerald-400">
                      Confirmado: ${(v.confirmedNetUsd ?? 0).toFixed(2)}
                    </p>
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Estimado: ${(v.estimatedNetUsd ?? 0).toFixed(2)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Merit Requirements Checklist */}
        <div className="space-y-3 pt-2">
          <h3 className="font-display text-sm font-bold text-[var(--alba-ink)]">
            Requisitos por mérito (protegidos contra manipulación)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {eligibility.requirements.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl p-3.5 border border-[var(--alba-hairline)] bg-[#F4F4F2]/60 dark:bg-[#0A0C0F]/60 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {req.met ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <CircleDashed className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--alba-ink)]">
                        {req.label}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                        {req.currentText} · Meta: {req.requiredText}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono-num font-bold shrink-0 ${
                      req.met
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#F04E23]'
                    }`}
                  >
                    {req.progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      req.met ? 'bg-emerald-500' : 'bg-[#F04E23]'
                    }`}
                    style={{ width: `${req.progressPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Payout Request Form ($10 USD minimum strictly enforced by server transaction) */}
        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#F04E23] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[var(--alba-ink)]">
                Retiros con mínimo de ${minPayoutUsd.toFixed(2)} USD confirmados
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Solo puedes solicitar retiro sobre el saldo <strong>confirmado disponible</strong> tras conciliación administrativa. El saldo estimado pendiente no es retirable hasta ser verificado.
              </p>
            </div>
          </div>

          <form onSubmit={handleRequestPayout} className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              maxLength={SCHEMA_BOUNDS.MAX_PAYOUT_DESTINATION}
              value={payoutDestInput}
              onChange={(e) => setPayoutDestInput(e.target.value)}
              disabled={!canRequestPayout || requestBusy}
              placeholder={
                canRequestPayout
                  ? 'Cuenta o método de cobro (ej. PayPal / Banco)'
                  : `Confirmado $${confirmedAvailableUsd.toFixed(2)} / Mínimo $${minPayoutUsd.toFixed(2)} USD`
              }
              className="flex-1 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!canRequestPayout || requestBusy}
              className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#D94017] disabled:opacity-50 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              {requestBusy
                ? 'Enviando...'
                : `Solicitar retiro ($${confirmedAvailableUsd.toFixed(2)})`}
            </button>
          </form>

          {requestMsg && (
            <p
              role="status"
              aria-live="polite"
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400"
            >
              {requestMsg}
            </p>
          )}
          {requestErr && (
            <p
              role="alert"
              aria-live="polite"
              className="text-xs font-semibold text-red-600 dark:text-red-400"
            >
              {requestErr}
            </p>
          )}
        </div>
      </section>

      {/* Revenue Ledger & Payout Requests History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[var(--alba-ink)] inline-flex items-center gap-2">
              <Coins className="w-4 h-4 text-[#F04E23]" />
              Movimientos confirmados
            </h3>
            <span className="font-mono-num text-xs text-zinc-500 dark:text-zinc-400">
              {ledgerEntries.length} mov.
            </span>
          </div>

          {ledgerEntries.length === 0 ? (
            <div className="py-6 text-center space-y-1.5">
              <Info className="w-6 h-6 mx-auto text-zinc-400" />
              <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                Aún no tienes movimientos conciliados
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Cuando el administrador concilie los anuncios válidos de tus videos, los créditos confirmados 80/20 aparecerán aquí.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {ledgerEntries.map((entry) => {
                const isDebit =
                  entry.kind === 'refund' ||
                  entry.kind === 'chargeback' ||
                  entry.kind === 'invalid_traffic_adjustment' ||
                  entry.kind === 'tax_withholding';
                return (
                  <div key={entry.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-[var(--alba-ink)]">
                        {LEDGER_KIND_LABELS[entry.kind]}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 break-words">
                        {entry.sourceSummary}
                      </p>
                      <p className="text-xs font-mono-num text-zinc-400">
                        Bruto ${entry.grossUsd.toFixed(2)} · Comisión {entry.platformCommissionPct}% (-$
                        {entry.commissionUsd.toFixed(2)})
                      </p>
                    </div>
                    <span
                      className={`font-mono-num text-sm font-bold shrink-0 ${
                        isDebit
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isDebit ? '-' : '+'}${entry.netCreatorUsd.toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[var(--alba-ink)] inline-flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#F04E23]" />
              Solicitudes de liquidación
            </h3>
            <span className="font-mono-num text-xs text-zinc-500 dark:text-zinc-400">
              {mergedPayouts.length}
            </span>
          </div>

          {mergedPayouts.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No has solicitado liquidaciones todavía. Umbral mínimo: ${minPayoutUsd.toFixed(2)} USD.
            </p>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {mergedPayouts.map((req) => (
                <div key={req.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-[var(--alba-ink)]">
                      {PAYOUT_STATUS_LABELS[req.status] || req.status}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      Destino: {req.payoutDestination}
                    </p>
                    {req.adminNote && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300">
                        Nota admin: {req.adminNote}
                      </p>
                    )}
                  </div>
                  <span className="font-mono-num text-sm font-bold text-[var(--alba-ink)] shrink-0">
                    ${req.requestedUsd.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
