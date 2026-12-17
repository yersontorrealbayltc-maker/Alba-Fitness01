import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, CheckCircle2, Palmtree, Shield, Target } from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { Button, Card, ProgressRing } from './ui';
import { AttendanceLog, UserProfile } from '../types';
import {
  getCurrentWeekDates,
  getTodayKey,
  isDateInVacationRange,
  toDateKey,
} from '../utils/fitnessUtils';
import type { WeeklyProgressDigest } from '../utils/progressAnalyticsEngine';

interface WeeklyGoalSummaryCardProps {
  logs: AttendanceLog[];
  profile: UserProfile;
  restDayCodes?: string[];
  streakProtectorMonthKey?: string;
  streakProtectorsUsedThisMonth?: number;
  streakProtectedDateKeys?: string[];
  vacationModeEnabled?: boolean;
  vacationStartDateKey?: string;
  vacationEndDateKey?: string;
  weeklyDigest?: WeeklyProgressDigest;
  onUpdateRestDays?: (codes: string[]) => Promise<unknown> | void;
  onActivateStreakProtector?: (dateKey?: string) => Promise<{ ok: boolean; reason?: string }>;
  onUpdateVacationMode?: (payload: {
    enabled: boolean;
    startDateKey: string;
    endDateKey: string;
  }) => Promise<unknown> | void;
  compact?: boolean;
}

const WEEK_REST_DAY_CHIPS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;

export const WeeklyGoalSummaryCard: React.FC<WeeklyGoalSummaryCardProps> = React.memo(({
  logs,
  profile,
  restDayCodes = [],
  streakProtectorMonthKey = '',
  streakProtectorsUsedThisMonth = 0,
  streakProtectedDateKeys = [],
  vacationModeEnabled = false,
  vacationStartDateKey = '',
  vacationEndDateKey = '',
  weeklyDigest,
  onUpdateRestDays,
  onActivateStreakProtector,
  onUpdateVacationMode,
  compact = false,
}) => {
  const [protectorMsg, setProtectorMsg] = useState('');
  const [protectorBusy, setProtectorBusy] = useState(false);
  const [vacStart, setVacStart] = useState(vacationStartDateKey || getTodayKey());
  const [vacEnd, setVacEnd] = useState(vacationEndDateKey || getTodayKey());
  const [vacBusy, setVacBusy] = useState(false);

  const todayKey = getTodayKey();

  useEffect(() => {
    if (vacationStartDateKey) setVacStart(vacationStartDateKey);
  }, [vacationStartDateKey]);

  useEffect(() => {
    if (vacationEndDateKey) setVacEnd(vacationEndDateKey);
  }, [vacationEndDateKey]);

  const vacationActiveToday = isDateInVacationRange(todayKey, {
    enabled: vacationModeEnabled,
    startDateKey: vacationStartDateKey,
    endDateKey: vacationEndDateKey,
  });

  const currentMonthKey = todayKey.slice(0, 7);
  const usedThisMonth =
    streakProtectorMonthKey === currentMonthKey ? streakProtectorsUsedThisMonth : 0;
  const protectorsRemaining = Math.max(0, 2 - usedThisMonth);
  const todayProtected = streakProtectedDateKeys.includes(todayKey);

  const {
    weekAttendedCount,
    weeklyTarget,
    compliancePct,
    monthlyCompliancePct,
    remainingDays,
  } = useMemo(() => {
    const target = Math.max(1, profile.weeklyTargetDays || 1);
    const logDates = new Set(logs.map((l) => l.dateKey));

    const weekDates = getCurrentWeekDates();
    const currentWeekCount = weekDates.filter((d) =>
      logDates.has(toDateKey(d))
    ).length;

    const pct = Math.min(100, Math.round((currentWeekCount / target) * 100));
    const remaining = Math.max(0, target - currentWeekCount);

    const monday = weekDates[0];
    let fourWeekCount = 0;
    for (let w = 0; w < 4; w++) {
      for (let d = 0; d < 7; d++) {
        const dt = new Date(
          monday.getFullYear(),
          monday.getMonth(),
          monday.getDate() - w * 7 + d,
          12,
          0,
          0
        );
        if (logDates.has(toDateKey(dt))) {
          fourWeekCount++;
        }
      }
    }
    const monthlyPct = Math.min(
      100,
      Math.round((fourWeekCount / (target * 4)) * 100)
    );

    return {
      weekAttendedCount: currentWeekCount,
      weeklyTarget: target,
      compliancePct: pct,
      monthlyCompliancePct: monthlyPct,
      remainingDays: remaining,
    };
  }, [logs, profile.weeklyTargetDays]);

  const goalCompleted = weekAttendedCount >= weeklyTarget;

  const handleToggleRestDay = (code: string) => {
    if (!onUpdateRestDays) return;
    setProtectorMsg('');
    if (restDayCodes.includes(code)) {
      void onUpdateRestDays(restDayCodes.filter((c) => c !== code));
      return;
    }
    if (restDayCodes.length >= 4) {
      setProtectorMsg('Puedes marcar hasta 4 días de descanso fijos por semana.');
      return;
    }
    void onUpdateRestDays([...restDayCodes, code]);
  };

  const handleUseProtector = async () => {
    if (!onActivateStreakProtector || protectorBusy) return;
    setProtectorBusy(true);
    setProtectorMsg('');
    try {
      const res = await onActivateStreakProtector(todayKey);
      setProtectorMsg(
        res.ok
          ? 'Protector activado para hoy: tu racha semanal queda cubierta.'
          : res.reason || 'No se pudo activar el protector.'
      );
    } finally {
      setProtectorBusy(false);
    }
  };

  const handleToggleVacationMode = async () => {
    if (!onUpdateVacationMode || vacBusy) return;
    setVacBusy(true);
    setProtectorMsg('');
    try {
      const nextEnabled = !vacationModeEnabled;
      const start = vacStart || todayKey;
      const end = vacEnd && vacEnd >= start ? vacEnd : start;
      await onUpdateVacationMode({
        enabled: nextEnabled,
        startDateKey: start,
        endDateKey: end,
      });
      setProtectorMsg(
        nextEnabled
          ? `Modo vacaciones activado (${start} a ${end}): tu racha queda protegida durante esas fechas.`
          : 'Modo vacaciones desactivado.'
      );
    } finally {
      setVacBusy(false);
    }
  };

  const handleSaveVacationDates = async () => {
    if (!onUpdateVacationMode || vacBusy) return;
    const start = vacStart || todayKey;
    const end = vacEnd && vacEnd >= start ? vacEnd : start;
    setVacEnd(end);
    setVacBusy(true);
    setProtectorMsg('');
    try {
      await onUpdateVacationMode({
        enabled: true,
        startDateKey: start,
        endDateKey: end,
      });
      setProtectorMsg(`Rango de vacaciones guardado (${start} a ${end}).`);
    } finally {
      setVacBusy(false);
    }
  };

  return (
    <Card padding={compact ? 'sm' : 'lg'} className={compact ? 'space-y-4' : 'space-y-6'}>
      {/* Primary Big Datum + Progress Ring */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
              Cumplimiento de meta semanal
            </p>
            {vacationActiveToday && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400">
                <Palmtree className="w-3.5 h-3.5" aria-hidden="true" />
                Modo vacaciones activo
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <h2
              className={`font-display font-mono-num ${compact ? 'text-3xl' : 'text-4xl'} font-extrabold tracking-tight leading-none ${
                goalCompleted ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#F04E23]'
              }`}
            >
              {compliancePct}%
            </h2>
            <span className={`text-sm font-semibold ${ALBA_CLASSES.textMuted}`}>
              completado
            </span>
          </div>
          <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted} leading-snug`}>
            {goalCompleted
              ? `Cumpliste tu meta de ${weeklyTarget} ${
                  weeklyTarget === 1 ? 'día' : 'días'
                } esta semana`
              : `Llevas ${weekAttendedCount} de ${weeklyTarget} ${
                  weeklyTarget === 1 ? 'día' : 'días'
                } · Faltan ${remainingDays} ${
                  remainingDays === 1 ? 'sesión' : 'sesiones'
                }`}
          </p>
        </div>

        <ProgressRing
          value={compliancePct}
          size={compact ? 68 : 84}
          strokeWidth={compact ? 6 : 7}
          tone={goalCompleted ? 'success' : 'accent'}
          ariaLabel={`Meta semanal completada al ${compliancePct} por ciento`}
        />
      </div>

      {/* Secondary Breakdown Below */}
      <div className={`grid grid-cols-3 gap-3 ${compact ? 'pt-3' : 'pt-4'} border-t border-[var(--alba-hairline)]`}>
        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1`}>
            <CalendarCheck2 className="w-3.5 h-3.5 text-[#F04E23] shrink-0" />
            <span className="truncate">Semana</span>
          </p>
          <p className={`mt-1 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
            {weekAttendedCount} / {weeklyTarget}
          </p>
        </div>

        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1`}>
            <Target className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">4 semanas</span>
          </p>
          <p className={`mt-1 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
            {monthlyCompliancePct}%
          </p>
        </div>

        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1`}>
            <CheckCircle2
              className={`w-3.5 h-3.5 shrink-0 ${
                goalCompleted ? 'text-emerald-500' : ''
              }`}
            />
            <span className="truncate">Estado</span>
          </p>
          <p
            className={`mt-1 text-sm font-bold ${
              vacationActiveToday
                ? 'text-sky-400'
                : goalCompleted
                ? 'text-emerald-600 dark:text-emerald-400'
                : weekAttendedCount > 0
                ? 'text-[#F04E23]'
                : ALBA_CLASSES.textMuted
            }`}
          >
            {vacationActiveToday
              ? 'Vacaciones'
              : goalCompleted
              ? 'Lograda'
              : weekAttendedCount > 0
              ? 'En curso'
              : 'Sin sesiones'}
          </p>
        </div>
      </div>

      {/* Weekly Activity & Progress Digest Strip */}
      {!compact && weeklyDigest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[var(--alba-hairline)] text-xs">
          <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] px-3 py-2.5 border border-[var(--alba-hairline)]">
            <p className="text-[var(--alba-ink-muted)]">Tiempo semanal</p>
            <p className="mt-0.5 font-mono-num font-bold text-sm text-[var(--alba-ink)]">
              {weeklyDigest.minutesThisWeek > 0 ? `${weeklyDigest.minutesThisWeek} min` : 'Sin sesiones'}
            </p>
          </div>
          <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] px-3 py-2.5 border border-[var(--alba-hairline)]">
            <p className="text-[var(--alba-ink-muted)]">Carga semanal</p>
            <p className="mt-0.5 font-mono-num font-bold text-sm text-[var(--alba-ink)]">
              {weeklyDigest.weeklyLoadUnits > 0
                ? `${weeklyDigest.weeklyLoadUnits.toLocaleString('es-ES')} UA`
                : 'Sin RPE'}
            </p>
          </div>
          <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] px-3 py-2.5 border border-[var(--alba-hairline)]">
            <p className="text-[var(--alba-ink-muted)]">Hidratación media</p>
            <p className="mt-0.5 font-mono-num font-bold text-sm text-[#14B88A]">
              {weeklyDigest.avgHydrationMl !== null
                ? `${(weeklyDigest.avgHydrationMl / 1000).toFixed(2).replace(/\.00$/, '')} L/día`
                : 'Sin registro'}
            </p>
          </div>
          <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] px-3 py-2.5 border border-[var(--alba-hairline)]">
            <p className="text-[var(--alba-ink-muted)]">Sueño / Energía</p>
            <p className="mt-0.5 font-mono-num font-bold text-sm text-[var(--alba-ink)]">
              {weeklyDigest.avgSleepHours !== null
                ? `${weeklyDigest.avgSleepHours} h`
                : weeklyDigest.avgEnergy !== null
                ? `Energía ${weeklyDigest.avgEnergy}/5`
                : 'Sin chequeo'}
            </p>
          </div>
        </div>
      )}

      {(onUpdateRestDays || onActivateStreakProtector || onUpdateVacationMode) && (
        <div className="pt-4 border-t border-[var(--alba-hairline)] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {onUpdateRestDays && (
              <div className="space-y-2">
                <span className={`block text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                  Días de descanso ({restDayCodes.length}/4)
                </span>
                <div className="grid grid-cols-7 gap-1.5 max-w-[320px]">
                  {WEEK_REST_DAY_CHIPS.map((code) => {
                    const active = restDayCodes.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleToggleRestDay(code)}
                        aria-pressed={active}
                        aria-label={`Descanso ${code}`}
                        className={`min-h-[44px] rounded-[var(--alba-radius-sm)] text-xs font-bold border transition-colors ${
                          active
                            ? 'bg-[#0F1115] dark:bg-[#F5F7FA] text-white dark:text-[#0F1115] border-transparent'
                            : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] border-[var(--alba-hairline)] hover:border-[#F04E23]/60'
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {onActivateStreakProtector && (
                <Button
                  variant="secondary"
                  disabled={protectorBusy || protectorsRemaining === 0 || todayProtected}
                  onClick={() => void handleUseProtector()}
                  leftIcon={<Shield className="w-4 h-4 text-[#F04E23]" />}
                >
                  {todayProtected
                    ? `Hoy protegido (${protectorsRemaining}/2)`
                    : `Protector de racha (${protectorsRemaining}/2)`}
                </Button>
              )}

              {onUpdateVacationMode && (
                <Button
                  variant={vacationModeEnabled ? 'primary' : 'secondary'}
                  disabled={vacBusy}
                  onClick={() => void handleToggleVacationMode()}
                  leftIcon={<Palmtree className="w-4 h-4" />}
                  aria-pressed={vacationModeEnabled}
                >
                  {vacationModeEnabled ? 'Modo vacaciones: ON' : 'Modo vacaciones'}
                </Button>
              )}
            </div>
          </div>

          {onUpdateVacationMode && vacationModeEnabled && (
            <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3.5 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-end gap-3">
                <label className="space-y-1">
                  <span className="block text-[var(--alba-ink-muted)] font-medium">
                    Inicio vacaciones
                  </span>
                  <input
                    type="date"
                    aria-label="Fecha de inicio del modo vacaciones"
                    value={vacStart}
                    onChange={(e) => setVacStart(e.target.value)}
                    className="min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 font-mono-num text-xs text-[var(--alba-ink)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[var(--alba-ink-muted)] font-medium">
                    Fin vacaciones
                  </span>
                  <input
                    type="date"
                    aria-label="Fecha de fin del modo vacaciones"
                    min={vacStart}
                    value={vacEnd}
                    onChange={(e) => setVacEnd(e.target.value)}
                    className="min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 font-mono-num text-xs text-[var(--alba-ink)]"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={vacBusy}
                onClick={() => void handleSaveVacationDates()}
                className="min-h-[44px] px-4 rounded-[var(--alba-radius-sm)] bg-[#F04E23] text-white text-xs font-bold shrink-0 disabled:opacity-50"
              >
                Guardar fechas
              </button>
            </div>
          )}
        </div>
      )}

      {protectorMsg && (
        <p className="text-xs font-semibold text-[#F04E23]" role="status" aria-live="polite">
          {protectorMsg}
        </p>
      )}
    </Card>
  );
});
