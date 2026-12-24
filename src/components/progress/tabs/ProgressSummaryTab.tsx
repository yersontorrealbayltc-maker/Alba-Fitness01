import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronRight, FileText, Moon } from 'lucide-react';
import { ALBA_CLASSES } from '../../../design/tokens';
import { Card } from '../../ui';
import { WeeklyGoalSummaryCard } from '../../WeeklyGoalSummaryCard';
import type {
  AttendanceLog,
  DailyCheckInLog,
  HydrationLog,
  LiftLog,
  TrainingProgramRecord,
  UserAppPreferences,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../../../types';
import type { SaveDailyCheckInInput } from '../../../services/progressTelemetryService';
import {
  calculateCurrentStreak,
  getTodayKey,
  isCountableAttendanceLog,
  isDateInVacationRange,
} from '../../../utils/fitnessUtils';
import { formatWeightUnit } from '../../../utils/i18n';
import {
  computeSmoothedWeightAndGoal,
  computeWeeklyProgressDigest,
  computeWeeklyTrainingLoad,
  computeWellnessPerformanceSeries,
} from '../../../utils/progressAnalyticsEngine';
import {
  isDateKeyWithinPeriod,
  type ProgressGlobalPeriod,
  type ProgressSheetRequest,
  type ProgressTabId,
} from '../progressTypes';
import {
  generateAutonomousTrainingBrief,
  loadCalendarOverrides,
  type CalendarInstanceOverride,
} from '../../../coachDecisionEngine';
import { subscribeCalendarOverridesSynced } from '../../../services/calendarOverrideSyncService';

export interface ProgressSummaryTabProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  weights: WeightLog[];
  liftLogs: LiftLog[];
  routines?: WorkoutRoutine[];
  trainingPrograms?: TrainingProgramRecord[];
  dailyCheckIns: DailyCheckInLog[];
  hydrationLogs: HydrationLog[];
  userAppPrefs?: UserAppPreferences;
  globalPeriod: ProgressGlobalPeriod;
  onUpdateRestDays?: (codes: string[]) => Promise<unknown> | void;
  onActivateStreakProtector?: (dateKey?: string) => Promise<{ ok: boolean; reason?: string }>;
  onUpdateVacationMode?: (payload: {
    enabled: boolean;
    startDateKey: string;
    endDateKey: string;
  }) => Promise<unknown> | void;
  onSaveCheckIn: (input: SaveDailyCheckInInput) => Promise<void>;
  onOpenSheet: (req: ProgressSheetRequest) => void;
  onSelectTab: (tab: ProgressTabId) => void;
}

const SCALE_LEVELS = [1, 2, 3, 4, 5] as const;

function formatHydrationCompact(ml: number): string {
  if (ml >= 1000) {
    return `${(ml / 1000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')} L`;
  }
  return `${ml} ml`;
}

export const ProgressSummaryTab: React.FC<ProgressSummaryTabProps> = React.memo(
  ({
    profile,
    logs,
    weights,
    liftLogs,
    routines = [],
    trainingPrograms = [],
    dailyCheckIns,
    hydrationLogs,
    userAppPrefs,
    globalPeriod,
    onUpdateRestDays,
    onActivateStreakProtector,
    onUpdateVacationMode,
    onSaveCheckIn,
    onOpenSheet,
    onSelectTab,
  }) => {
    const todayKey = getTodayKey();
    const weightUnit = userAppPrefs?.weightUnit || 'kg';

    const validAttendanceLogs = useMemo(() => logs.filter(isCountableAttendanceLog), [logs]);

    const vacationRange = useMemo(
      () => ({
        enabled: Boolean(userAppPrefs?.vacationModeEnabled),
        startDateKey: userAppPrefs?.vacationStartDateKey || '',
        endDateKey: userAppPrefs?.vacationEndDateKey || '',
      }),
      [
        userAppPrefs?.vacationModeEnabled,
        userAppPrefs?.vacationStartDateKey,
        userAppPrefs?.vacationEndDateKey,
      ]
    );

    const vacationActiveToday = useMemo(
      () => isDateInVacationRange(todayKey, vacationRange),
      [todayKey, vacationRange]
    );

    const currentStreak = useMemo(
      () =>
        calculateCurrentStreak(validAttendanceLogs, {
          protectedDateKeys: userAppPrefs?.streakProtectedDateKeys,
          restDayCodes: userAppPrefs?.restDayCodes,
          vacationRange,
        }),
      [
        validAttendanceLogs,
        userAppPrefs?.streakProtectedDateKeys,
        userAppPrefs?.restDayCodes,
        vacationRange,
      ]
    );

    const weeklyDigest = useMemo(
      () =>
        computeWeeklyProgressDigest({
          attendanceLogs: logs,
          liftLogs,
          hydrationLogs,
          checkIns: dailyCheckIns,
          vacationActiveToday,
        }),
      [logs, liftLogs, hydrationLogs, dailyCheckIns, vacationActiveToday]
    );

    const periodSessionsCount = useMemo(
      () =>
        validAttendanceLogs.filter((l) => isDateKeyWithinPeriod(l.dateKey, globalPeriod, todayKey))
          .length,
      [validAttendanceLogs, globalPeriod, todayKey]
    );

    const weeklyLoad = useMemo(() => {
      const weeks = globalPeriod === '7d' ? 4 : globalPeriod === '90d' ? 12 : 6;
      return computeWeeklyTrainingLoad(logs, liftLogs, weeks);
    }, [logs, liftLogs, globalPeriod]);

    const weightSummary = useMemo(
      () =>
        computeSmoothedWeightAndGoal({
          weights,
          targetWeightKg: userAppPrefs?.targetWeightKg,
        }),
      [weights, userAppPrefs?.targetWeightKg]
    );

    const wellnessSummary = useMemo(
      () =>
        computeWellnessPerformanceSeries(
          dailyCheckIns,
          logs,
          liftLogs,
          globalPeriod === '7d' ? 14 : 28
        ),
      [dailyCheckIns, logs, liftLogs, globalPeriod]
    );

    const [syncedOverrides, setSyncedOverrides] = useState<CalendarInstanceOverride[]>(() =>
      loadCalendarOverrides(profile.uid)
    );

    useEffect(() => {
      return subscribeCalendarOverridesSynced(profile.uid, setSyncedOverrides);
    }, [profile.uid]);

    const autonomousBrief = useMemo(
      () =>
        generateAutonomousTrainingBrief({
          uid: profile.uid,
          profile,
          trainingPrograms,
          routines,
          logs,
          liftLogs,
          weightLogs: weights,
          weeklyTargetDays: profile.weeklyTargetDays || undefined,
          calendarOverrides: syncedOverrides,
          restDayCodes: userAppPrefs?.restDayCodes,
        }),
      [
        profile,
        trainingPrograms,
        routines,
        logs,
        liftLogs,
        weights,
        syncedOverrides,
        userAppPrefs?.restDayCodes,
      ]
    );

    const longitudinal = autonomousBrief.longitudinal;

    const todayHydration = useMemo(
      () => hydrationLogs.find((h) => h.dateKey === todayKey) || null,
      [hydrationLogs, todayKey]
    );

    // Compact Today Daily Check-In state
    const todayCheckIn = useMemo(
      () => dailyCheckIns.find((c) => c.dateKey === todayKey) || null,
      [dailyCheckIns, todayKey]
    );

    const [energy, setEnergy] = useState<number>(todayCheckIn?.energy ?? 4);
    const [sleepQuality, setSleepQuality] = useState<number>(todayCheckIn?.sleepQuality ?? 4);
    const [soreness, setSoreness] = useState<number>(todayCheckIn?.soreness ?? 2);
    const [stress, setStress] = useState<number>(todayCheckIn?.stress ?? 2);
    const [sleepHoursInput, setSleepHoursInput] = useState<string>(
      todayCheckIn?.sleepHours !== undefined ? String(todayCheckIn.sleepHours) : ''
    );
    const [savingCheckIn, setSavingCheckIn] = useState(false);
    const [checkInFeedback, setCheckInFeedback] = useState<{
      type: 'ok' | 'err';
      text: string;
    } | null>(null);

    useEffect(() => {
      if (!todayCheckIn) return;
      setEnergy(todayCheckIn.energy);
      setSleepQuality(todayCheckIn.sleepQuality);
      setSoreness(todayCheckIn.soreness);
      setStress(todayCheckIn.stress);
      setSleepHoursInput(
        todayCheckIn.sleepHours !== undefined ? String(todayCheckIn.sleepHours) : ''
      );
    }, [todayCheckIn]);

    const handleQuickCheckInSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (savingCheckIn) return;
      setCheckInFeedback(null);
      setSavingCheckIn(true);
      try {
        const parsedSleep =
          sleepHoursInput.trim() !== '' ? Number(sleepHoursInput.replace(',', '.')) : null;
        if (
          parsedSleep !== null &&
          (!Number.isFinite(parsedSleep) || parsedSleep < 0 || parsedSleep > 16)
        ) {
          setCheckInFeedback({
            type: 'err',
            text: 'Indica horas de sueño entre 0 y 16 h (o déjalo vacío).',
          });
          setSavingCheckIn(false);
          return;
        }
        await onSaveCheckIn({
          dateKey: todayKey,
          energy,
          sleepQuality,
          sleepHours: parsedSleep,
          soreness,
          stress,
          notes: todayCheckIn?.notes,
        });
        setCheckInFeedback({ type: 'ok', text: 'Chequeo de hoy guardado.' });
      } catch (err) {
        setCheckInFeedback({
          type: 'err',
          text:
            err instanceof Error ? err.message : 'No pudimos guardar el chequeo de hoy.',
        });
      } finally {
        setSavingCheckIn(false);
      }
    };

    const latestWeightLabel =
      weightSummary.latestRawKg !== null
        ? formatWeightUnit(weightSummary.latestRawKg, weightUnit)
        : 'Sin pesajes';

    const weightHelper =
      weightSummary.weeklyRateKg !== null
        ? `${weightSummary.weeklyRateKg > 0 ? '+' : ''}${weightSummary.weeklyRateKg.toFixed(2)} kg/sem`
        : weightSummary.latestSmoothedKg !== null
        ? `EWMA ${formatWeightUnit(weightSummary.latestSmoothedKg, weightUnit)}`
        : 'Añade tu peso en Cuerpo';

    const hydrationHeadline =
      todayHydration && todayHydration.waterMl > 0
        ? formatHydrationCompact(todayHydration.waterMl)
        : 'Sin registro';

    const hydrationHelper =
      wellnessSummary.avgSleepHours !== null
        ? `Sueño medio ${wellnessSummary.avgSleepHours} h`
        : todayHydration
        ? `Meta ${formatHydrationCompact(todayHydration.targetMl)}`
        : 'Registra tu agua hoy';

    const loadHeadline =
      weeklyLoad.currentWeekLoad > 0
        ? `${weeklyLoad.currentWeekLoad.toLocaleString('es-ES')} UA`
        : 'Sin RPE';

    const loadHelper =
      weeklyLoad.deltaVsAveragePct !== null
        ? `${weeklyLoad.deltaVsAveragePct > 0 ? '+' : ''}${weeklyLoad.deltaVsAveragePct}% vs media`
        : 'Registra RPE o sensación';

    return (
      <div data-testid="progress-tab-panel-resumen" className="space-y-4">
        {/* 1. Weekly Goal Summary (compact) */}
        <WeeklyGoalSummaryCard
          compact
          logs={logs}
          profile={profile}
          restDayCodes={userAppPrefs?.restDayCodes}
          streakProtectorMonthKey={userAppPrefs?.streakProtectorMonthKey}
          streakProtectorsUsedThisMonth={userAppPrefs?.streakProtectorsUsedThisMonth}
          streakProtectedDateKeys={userAppPrefs?.streakProtectedDateKeys}
          vacationModeEnabled={userAppPrefs?.vacationModeEnabled}
          vacationStartDateKey={userAppPrefs?.vacationStartDateKey}
          vacationEndDateKey={userAppPrefs?.vacationEndDateKey}
          weeklyDigest={weeklyDigest}
          onUpdateRestDays={onUpdateRestDays}
          onActivateStreakProtector={onActivateStreakProtector}
          onUpdateVacationMode={onUpdateVacationMode}
        />

        {/* 2. 2x2 Grid of 4 Real Key Numbers */}
        <section
          aria-label="Indicadores clave del periodo"
          data-testid="progress-summary-kpi-grid"
          className="grid grid-cols-2 gap-3"
        >
          <button
            type="button"
            onClick={() => onSelectTab('habitos')}
            className="min-h-[88px] rounded-[var(--alba-radius-lg)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] hover:border-[#F04E23]/50 p-3.5 text-left flex flex-col justify-between transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23]"
          >
            <p className={`text-xs font-medium ${ALBA_CLASSES.textMuted} truncate`}>
              Sesiones ({globalPeriod})
            </p>
            <p className="font-display font-mono-num text-xl sm:text-2xl font-extrabold text-[#F04E23] leading-tight">
              {periodSessionsCount > 0 ? periodSessionsCount : 'Sin sesiones'}
            </p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
              {currentStreak > 0 ? `Racha ${currentStreak}d` : 'Sin racha activa'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('fuerza')}
            className="min-h-[88px] rounded-[var(--alba-radius-lg)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] hover:border-[#F04E23]/50 p-3.5 text-left flex flex-col justify-between transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23]"
          >
            <p className={`text-xs font-medium ${ALBA_CLASSES.textMuted} truncate`}>
              Carga semanal
            </p>
            <p
              className={`font-display font-mono-num text-xl sm:text-2xl font-extrabold ${ALBA_CLASSES.textPrimary} leading-tight truncate`}
            >
              {loadHeadline}
            </p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>{loadHelper}</p>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('cuerpo')}
            className="min-h-[88px] rounded-[var(--alba-radius-lg)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] hover:border-[#F04E23]/50 p-3.5 text-left flex flex-col justify-between transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23]"
          >
            <p className={`text-xs font-medium ${ALBA_CLASSES.textMuted} truncate`}>
              Peso corporal
            </p>
            <p
              className={`font-display font-mono-num text-xl sm:text-2xl font-extrabold ${ALBA_CLASSES.textPrimary} leading-tight truncate`}
            >
              {latestWeightLabel}
            </p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>{weightHelper}</p>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenSheet({
                id: 'cloud-hydration',
                title: 'Hidratación diaria en la nube',
                subtitle: 'Seguimiento diario sincronizado y meta sugerida',
              })
            }
            className="min-h-[88px] rounded-[var(--alba-radius-lg)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] hover:border-[#F04E23]/50 p-3.5 text-left flex flex-col justify-between transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23]"
          >
            <p className={`text-xs font-medium ${ALBA_CLASSES.textMuted} truncate`}>
              Hidratación hoy
            </p>
            <p className="font-display font-mono-num text-xl sm:text-2xl font-extrabold text-[#14B88A] leading-tight truncate">
              {hydrationHeadline}
            </p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>{hydrationHelper}</p>
          </button>
        </section>

        {/* 2b. Alba Unified Longitudinal Adaptation, Shared Calendar & Decision Audit */}
        <Card
          padding="sm"
          className="space-y-3"
          data-testid="progress-longitudinal-intelligence"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#F04E23]">
                Motor Unificado de Progreso y Decisión (8 semanas)
              </p>
              <h3 className="font-display text-base font-extrabold text-[var(--alba-ink)]">
                {longitudinal.overallStateLabel} · {autonomousBrief.periodization.phaseLabel}
              </h3>
            </div>
            <span className="text-xs font-mono-num tabular-nums text-[var(--alba-ink-muted)]">
              Confianza: {longitudinal.confidence}
              {longitudinal.acwr.ratio !== null ? ` · ACWR ${longitudinal.acwr.ratio}` : ''}
            </span>
          </div>

          <p className="text-xs text-[var(--alba-ink-secondary)] leading-relaxed">
            <strong className="text-[var(--alba-ink)]">Observado:</strong>{' '}
            {longitudinal.observedSummary}
          </p>

          {autonomousBrief.calendar.instances.length > 0 && (
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--alba-surface-subtle)]/70 border border-[var(--alba-hairline)] p-2.5 text-xs">
              <div>
                <p className="text-[var(--alba-ink-muted)]">Planificado</p>
                <p className="font-mono-num tabular-nums font-bold text-[var(--alba-ink)]">
                  {autonomousBrief.calendar.instances.length} ses.
                </p>
              </div>
              <div>
                <p className="text-[var(--alba-ink-muted)]">Completado</p>
                <p className="font-mono-num tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                  {autonomousBrief.calendar.completedCount} ses.
                </p>
              </div>
              <div>
                <p className="text-[var(--alba-ink-muted)]">Omit. / Reprog.</p>
                <p className="font-mono-num tabular-nums font-bold text-amber-600 dark:text-amber-400">
                  {autonomousBrief.calendar.missedCount} / {autonomousBrief.calendar.rescheduledCount}
                </p>
              </div>
            </div>
          )}

          {autonomousBrief.canonicalTruth.muscleVolumeModel.last7Days.length > 0 && (
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-[var(--alba-ink)]">
                Volumen ponderado 7d (estimación configurable 1.0/0.5/0.25):
              </p>
              <p className="text-[var(--alba-ink-secondary)] font-mono-num tabular-nums">
                {autonomousBrief.canonicalTruth.muscleVolumeModel.last7Days
                  .slice(0, 4)
                  .map((m) => `${m.muscleOrGroup}: ${m.totalWeightedSets} (${m.directSets} dir.)`)
                  .join(' · ')}
              </p>
            </div>
          )}

          <div className="border-t border-[var(--alba-hairline)] pt-2 space-y-1 text-xs">
            <p className="text-[var(--alba-ink)] font-semibold">
              Decisión vigente ({autonomousBrief.primaryRecommendation.actionLabel}):{' '}
              <span className="font-normal text-[var(--alba-ink-secondary)]">
                {autonomousBrief.primaryRecommendation.proposedChange}
              </span>
            </p>
            <p className="text-[var(--alba-ink-muted)] leading-relaxed">
              <strong className="text-[var(--alba-ink-secondary)]">Proyección:</strong>{' '}
              {longitudinal.projectedTrendNote}
            </p>
          </div>
        </Card>

        {/* 3. Compact Today Daily Check-In */}
        <Card padding="sm" className="space-y-3" data-testid="progress-summary-checkin">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Chequeo diario de hoy</span>
              </p>
              {todayCheckIn && (
                <p className="text-xs text-emerald-500 inline-flex items-center gap-1 mt-0.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Registrado hoy ({todayKey})</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenSheet({
                  id: 'daily-checkin-sleep',
                  title: 'Chequeo diario y sueño vs rendimiento',
                  subtitle: 'Historial completo y curva comparativa',
                })
              }
              className="min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23]/50 inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <span>Ver curva</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleQuickCheckInSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  ['Energía', energy, setEnergy],
                  ['Calidad de sueño', sleepQuality, setSleepQuality],
                  ['Dolor / agujetas', soreness, setSoreness],
                  ['Estrés', stress, setStress],
                ] as const
              ).map(([label, currentVal, setter]) => (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--alba-ink)]">{label}</span>
                    <span className="font-mono-num text-[var(--alba-ink-muted)]">
                      {currentVal}/5
                    </span>
                  </div>
                  <div role="group" aria-label={label} className="grid grid-cols-5 gap-1">
                    {SCALE_LEVELS.map((lvl) => {
                      const active = currentVal === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setter(lvl)}
                          aria-pressed={active}
                          aria-label={`${label}: ${lvl} de 5`}
                          className={`min-h-[44px] rounded-[var(--alba-radius-sm)] text-xs font-mono-num font-bold border transition-colors ${
                            active
                              ? 'bg-[#F04E23] text-white border-[#F04E23]'
                              : 'bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] text-[var(--alba-ink-secondary)] border-[var(--alba-hairline)] hover:border-[var(--alba-hairline-strong)]'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
              <label className="flex-1 space-y-1 text-xs block">
                <span className="font-semibold text-[var(--alba-ink)]">
                  Horas de sueño (opcional)
                </span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={16}
                  placeholder="Ej. 7.5"
                  aria-label="Horas de sueño manuales"
                  value={sleepHoursInput}
                  onChange={(e) => setSleepHoursInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] px-3 font-mono-num text-xs text-[var(--alba-ink)]"
                />
              </label>

              <button
                type="submit"
                disabled={savingCheckIn}
                className="min-h-[44px] px-4 rounded-[var(--alba-radius-sm)] bg-[#0A0C0F] dark:bg-white text-white dark:text-[#0A0C0F] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
              >
                {savingCheckIn
                  ? 'Guardando...'
                  : todayCheckIn
                  ? 'Actualizar chequeo'
                  : 'Guardar chequeo'}
              </button>
            </div>

            {checkInFeedback && (
              <p
                role="status"
                className={`text-xs font-semibold ${
                  checkInFeedback.type === 'ok' ? 'text-emerald-500' : 'text-amber-500'
                }`}
              >
                {checkInFeedback.text}
              </p>
            )}
          </form>
        </Card>

        {/* 4. Ver informe mensual CTA */}
        <button
          type="button"
          data-testid="progress-open-monthly-report-btn"
          onClick={() =>
            onOpenSheet({
              id: 'monthly-report',
              title: 'Informe mensual',
              subtitle: 'Resumen completo de entrenamientos, peso, sueño e hidratación',
            })
          }
          className="w-full min-h-[48px] px-5 rounded-[var(--alba-radius-lg)] bg-[#F04E23] hover:bg-[#D94017] text-white text-sm font-bold flex items-center justify-between gap-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23]"
        >
          <span className="inline-flex items-center gap-2.5">
            <FileText className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Ver informe mensual</span>
          </span>
          <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
        </button>
      </div>
    );
  }
);
