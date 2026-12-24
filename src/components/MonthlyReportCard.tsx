import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  FileText,
  Lock,
  QrCode,
  Share2,
  Sparkles,
} from 'lucide-react';
import { canAccessCommunity, getEffectiveTier } from '../services/gymService';
import {
  ADMIN_EMAIL,
  AttendanceLog,
  DailyCheckInLog,
  HydrationLog,
  MonetizationSettings,
  SCHEMA_BOUNDS,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import {
  computeMonthlyReportSummary,
  formatMonthLabelEs,
  generateMonthlyProgressPdf,
  getAvailableReportMonths,
} from '../utils/monthlyPdfReport';
import { ALBA_CLASSES } from '../design/tokens';
import { Button, Card } from './ui';

interface MonthlyReportCardProps {
  userEmail: string;
  profile: UserProfile;
  logs: AttendanceLog[];
  weights: WeightLog[];
  routines: WorkoutRoutine[];
  hydrationLogs?: HydrationLog[];
  checkIns?: DailyCheckInLog[];
  monetizationSettings: MonetizationSettings;
  onOpenMembership: (initialTab: 'qr' | 'pro') => void;
}

export const MonthlyReportCard: React.FC<MonthlyReportCardProps> = ({
  userEmail,
  profile,
  logs,
  weights,
  routines,
  hydrationLogs = [],
  checkIns = [],
  monetizationSettings,
  onOpenMembership,
}) => {
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const hasAccess = canAccessCommunity(profile, userEmail);
  const myTier = getEffectiveTier(profile);

  const availableMonths = useMemo(
    () => getAvailableReportMonths(logs, weights),
    [logs, weights]
  );

  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => availableMonths[0] || new Date().toISOString().slice(0, 7)
  );
  const [trainerNote, setTrainerNote] = useState('');
  const [exporting, setExporting] = useState<'download' | 'share' | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const priceLabel = (
    monetizationSettings.proPriceUsd || SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD
  ).toFixed(2);

  const summary = useMemo(
    () =>
      computeMonthlyReportSummary({
        monthKey: selectedMonth,
        userEmail,
        profile,
        tier: myTier,
        isAdmin,
        logs,
        weights,
        routines,
        hydrationLogs,
        checkIns,
        trainerNote,
      }),
    [
      selectedMonth,
      userEmail,
      profile,
      myTier,
      isAdmin,
      logs,
      weights,
      routines,
      hydrationLogs,
      checkIns,
      trainerNote,
    ]
  );

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleExportPdf = async (mode: 'download' | 'share') => {
    if (!hasAccess || exporting) return;
    setExporting(mode);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const { blob, filename } = await generateMonthlyProgressPdf({
        monthKey: selectedMonth,
        userEmail,
        profile,
        tier: myTier,
        isAdmin,
        logs,
        weights,
        routines,
        hydrationLogs,
        checkIns,
        trainerNote,
      });

      if (mode === 'share' && typeof navigator !== 'undefined' && navigator.share) {
        const pdfFile = new File([blob], filename, { type: 'application/pdf' });
        if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
          await navigator.share({
            title: `Reporte Alba Fitness · ${summary.monthLabel}`,
            text: `Comparto mi progreso mensual de entrenamiento y avances físicos (${summary.monthLabel}).`,
            files: [pdfFile],
          });
          setStatusMsg('Reporte PDF listo y compartido con éxito.');
          return;
        }
      }

      triggerBlobDownload(blob, filename);
      setStatusMsg(`PDF descargado: ${filename}`);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setErrorMsg('No se pudo generar el PDF. Inténtalo de nuevo.');
    } finally {
      setExporting(null);
    }
  };

  const supportsFileShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  return (
    <Card padding="lg" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <FileText className="w-5 h-5 text-[#F04E23] shrink-0 mt-1" />
          <div>
            <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1">
              {hasAccess ? (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Exclusivo Miembros Pro y Elite
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Beneficio Pro y Elite
                </>
              )}
            </p>
            <h3 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
              Reporte mensual en PDF para entrenador personal
            </h3>
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Exporta tu asistencia, evolución de peso corporal, IMC y cargas de rutinas en un documento listo para enviar.
            </p>
          </div>
        </div>

        {hasAccess && (
          <div className="sm:w-52 shrink-0">
            <label htmlFor="pdf-month-select" className="sr-only">
              Mes del reporte
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[var(--alba-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="pdf-month-select"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setStatusMsg('');
                  setErrorMsg('');
                }}
                className="w-full min-h-[48px] rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-9 pr-3 text-xs font-semibold text-[var(--alba-ink)]"
              >
                {availableMonths.map((key) => (
                  <option key={key} value={key}>
                    {formatMonthLabelEs(key)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {!hasAccess ? (
        <div className="pt-4 border-t border-[var(--alba-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className={`text-xs ${ALBA_CLASSES.textSecondary} space-y-1 max-w-xl`}>
            <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
              Tu plan actual: Usuario Promedio
            </p>
            <p>
              Activa Pro por ${priceLabel}/mes o escanea gratis el QR oficial en recepción si entrenas en Alba Fitness para descargar tus reportes PDF mensuales.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="dark"
              leftIcon={<QrCode className="w-4 h-4" />}
              onClick={() => onOpenMembership('qr')}
              className="whitespace-nowrap"
            >
              Escanear QR Elite
            </Button>
            <Button
              variant="primary"
              leftIcon={<Sparkles className="w-4 h-4" />}
              onClick={() => onOpenMembership('pro')}
              className="font-mono-num whitespace-nowrap"
            >
              Activar Pro ${priceLabel}/mes
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 pt-4 border-t border-[var(--alba-hairline)]">
          {/* Preview strip for chosen month */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Sesiones del mes</p>
              <p className={`mt-1 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                {summary.sessionsCount}
                {summary.monthlyTargetSessions !== null ? (
                  <span className={`text-xs font-normal ${ALBA_CLASSES.textMuted}`}>
                    {' '}/ {summary.monthlyTargetSessions}
                  </span>
                ) : (
                  <span className={`text-xs font-normal ${ALBA_CLASSES.textMuted}`}>
                    {' '}sin meta
                  </span>
                )}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Tiempo total</p>
              <p className={`mt-1 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                {summary.totalMinutes} min
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Peso / Variación</p>
              <p className={`mt-1 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                {summary.latestWeightKg !== null
                  ? `${summary.latestWeightKg.toFixed(1)} kg`
                  : 'Sin datos'}
              </p>
              {summary.weightDeltaKg !== null && (
                <p className="text-xs font-mono-num text-emerald-600 dark:text-emerald-400">
                  {summary.weightDeltaKg > 0 ? '+' : ''}
                  {summary.weightDeltaKg} kg en el mes
                </p>
              )}
            </div>
            <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Hidratación nube</p>
              <p className="mt-1 font-display text-lg font-bold font-mono-num text-[#14B88A]">
                {summary.avgHydrationMl !== null
                  ? `${(summary.avgHydrationMl / 1000).toFixed(2).replace(/\.00$/, '')} L`
                  : 'Sin dato'}
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textMuted} font-mono-num`}>
                {summary.hydrationDaysCount > 0
                  ? `${summary.hydrationDaysCount} días registrados`
                  : 'Registra agua hoy'}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>IMC &amp; Rutinas</p>
              <p className={`mt-1 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                {summary.bmi !== null ? summary.bmi.toFixed(1) : 'N/D'}
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textMuted} font-mono-num`}>
                {routines.length} rutinas activas
              </p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-stretch md:items-end gap-3">
            <div className="flex-1">
              <label
                htmlFor="trainer-note-input"
                className={`block text-xs font-semibold ${ALBA_CLASSES.textSecondary} mb-1.5`}
              >
                Nota opcional para tu entrenador personal
              </label>
              <input
                id="trainer-note-input"
                type="text"
                maxLength={240}
                value={trainerNote}
                onChange={(e) => setTrainerNote(e.target.value)}
                placeholder="Ej. Molestia leve en hombro, mejoría en sentadilla o meta para el próximo mes..."
                className="w-full min-h-[48px] rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)] placeholder:text-[var(--alba-ink-muted)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="primary"
                disabled={exporting !== null}
                onClick={() => void handleExportPdf('download')}
                leftIcon={<Download className="w-4 h-4" />}
                className="flex-1 md:flex-none whitespace-nowrap"
              >
                {exporting === 'download' ? 'Generando PDF...' : 'Descargar reporte PDF'}
              </Button>

              {supportsFileShare && (
                <Button
                  variant="secondary"
                  disabled={exporting !== null}
                  onClick={() => void handleExportPdf('share')}
                  aria-label="Compartir reporte PDF"
                  leftIcon={<Share2 className="w-4 h-4" />}
                  className="whitespace-nowrap"
                >
                  Compartir
                </Button>
              )}
            </div>
          </div>

          {statusMsg && (
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {statusMsg}
            </p>
          )}
          {errorMsg && (
            <p className="text-xs font-semibold text-red-500">{errorMsg}</p>
          )}
        </div>
      )}
    </Card>
  );
};
