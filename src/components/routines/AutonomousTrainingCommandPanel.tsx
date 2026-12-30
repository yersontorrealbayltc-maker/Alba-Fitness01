import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  AlbaCoachMemory,
  AttendanceLog,
  LiftLog,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../../types';
import {
  generateAutonomousTrainingBrief,
  loadCalendarOverrides,
  type CalendarInstanceOverride,
  type MissedSessionReason,
  type RescheduleOptionEvaluation,
} from '../../coachDecisionEngine';
import {
  applyCalendarOverridesSynced,
  revertCalendarOverridesByDecisionSynced,
  subscribeCalendarOverridesSynced,
} from '../../services/calendarOverrideSyncService';

interface AutonomousTrainingCommandPanelProps {
  profile: UserProfile;
  trainingPrograms?: TrainingProgramRecord[];
  routines: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weights?: WeightLog[];
  restDayCodes?: string[];
  coachMemory?: AlbaCoachMemory | null;
  onStartRoutine?: (routine: WorkoutRoutine) => void;
  onAskAlba?: () => void;
  onOpenPrograms?: () => void;
}

const DAY_SHORT_LABEL: Record<string, string> = {
  lun: 'Lun',
  mar: 'Mar',
  mie: 'Mié',
  jue: 'Jue',
  vie: 'Vie',
  sab: 'Sáb',
  dom: 'Dom',
};

const MISS_REASON_OPTIONS: Array<{ id: MissedSessionReason; label: string }> = [
  { id: 'busy', label: 'Falta de tiempo' },
  { id: 'voluntary_rest', label: 'Descanso voluntario' },
  { id: 'illness', label: 'Enfermedad' },
  { id: 'pain_or_injury', label: 'Dolor o molestia' },
];

export const AutonomousTrainingCommandPanel: React.FC<AutonomousTrainingCommandPanelProps> = ({
  profile,
  trainingPrograms = [],
  routines,
  logs,
  liftLogs,
  weights = [],
  restDayCodes = [],
  coachMemory = null,
  onStartRoutine,
  onAskAlba,
  onOpenPrograms,
}) => {
  const [showAuditLog, setShowAuditLog] = useState(false);
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [reportedMissReason, setReportedMissReason] = useState<MissedSessionReason>('unknown');
  const [calendarOverrides, setCalendarOverrides] = useState<CalendarInstanceOverride[]>(() =>
    loadCalendarOverrides(profile.uid)
  );
  const [lastAppliedDecisionId, setLastAppliedDecisionId] = useState<string | null>(null);
  const [rescheduleFeedback, setRescheduleFeedback] = useState<string | null>(null);

  useEffect(() => {
    setLastAppliedDecisionId(null);
    setRescheduleFeedback(null);
    return subscribeCalendarOverridesSynced(profile.uid, (nextOverrides) => {
      setCalendarOverrides(nextOverrides);
    });
  }, [profile.uid]);

  const brief = useMemo(
    () =>
      generateAutonomousTrainingBrief({
        uid: profile.uid,
        profile,
        trainingPrograms,
        routines,
        logs,
        liftLogs,
        weightLogs: weights,
        coachMemory,
        weeklyTargetDays: profile.weeklyTargetDays || undefined,
        calendarOverrides,
        restDayCodes,
        reportedMissReason,
      }),
    [
      profile,
      trainingPrograms,
      routines,
      logs,
      liftLogs,
      weights,
      coachMemory,
      calendarOverrides,
      restDayCodes,
      reportedMissReason,
    ]
  );

  // STRICT: Only offer to start today's routine if the shared calendar explicitly scheduled one for today
  const todayRoutine = brief.calendar.todayResolution.routine;
  const activeProgram = brief.canonicalTruth.activeProgram;

  const weeklyTarget = brief.canonicalTruth.profile.weeklyTargetDays;
  const weeklyDone = brief.calendar.completedCount > 0
    ? brief.calendar.completedCount
    : brief.longitudinal.current7dSessionsCount;
  const weeklyPct =
    weeklyTarget && weeklyTarget > 0
      ? Math.min(100, Math.round((weeklyDone / weeklyTarget) * 100))
      : null;

  const stateTone =
    brief.safetyAlerts.length > 0
      ? 'text-red-600 dark:text-red-400'
      : brief.periodization.recommendedPhase === 'descarga'
        ? 'text-amber-600 dark:text-amber-400'
        : brief.longitudinal.overallState === 'real_progression'
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-[var(--alba-accent)]';

  const handleConfirmReschedule = (option: RescheduleOptionEvaluation) => {
    if (!option.allowed || option.proposedOverrides.length === 0) return;
    const decisionId = `dec_cal_${Date.now()}`;
    const stamped = option.proposedOverrides.map((ov) => ({
      ...ov,
      decisionId,
    }));
    setLastAppliedDecisionId(decisionId);
    setShowAlternatives(false);
    void applyCalendarOverridesSynced(profile.uid, calendarOverrides, stamped).then(
      ({ overrides: updated, syncedRemote }) => {
        setCalendarOverrides(updated);
        setRescheduleFeedback(
          syncedRemote
            ? `Ajuste aplicado y sincronizado (${option.label}). Tus registros históricos permanecen intactos.`
            : `Ajuste aplicado en este dispositivo (${option.label}). Tus registros históricos permanecen intactos.`
        );
      }
    );
  };

  const handleRevertLastReschedule = () => {
    if (!lastAppliedDecisionId) return;
    const decisionToRevert = lastAppliedDecisionId;
    setLastAppliedDecisionId(null);
    void revertCalendarOverridesByDecisionSynced(
      profile.uid,
      calendarOverrides,
      decisionToRevert
    ).then(({ overrides: updated }) => {
      setCalendarOverrides(updated);
      setRescheduleFeedback('Ajuste de calendario deshecho. Se restauró la programación original.');
    });
  };

  return (
    <section
      aria-label="Centro de mando autónomo de entrenamiento"
      data-testid="autonomous-training-command-panel"
      className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-6 space-y-5"
    >
      {/* Top command header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[var(--alba-accent)]">
            <span className="inline-flex items-center gap-1.5">
              <Compass className="w-4 h-4 shrink-0" />
              Entrenamiento Autónomo Alba · {brief.periodization.phaseLabel}
            </span>
            {activeProgram && (
              <span className="text-[var(--alba-ink-muted)] font-mono-num">
                · {activeProgram.title} v{brief.canonicalTruth.programVersion}
              </span>
            )}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--alba-ink)] tracking-tight leading-tight">
            {brief.nextSession.routineTitle}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--alba-ink-secondary)]">
            {brief.nextSession.sessionObjective}
          </p>
          {brief.nextSession.resolutionKind === 'rest_day' && brief.nextSession.nextUpcomingLabel && (
            <p className="text-xs font-medium text-[var(--alba-ink-muted)]">
              Próxima sesión planificada: <strong className="text-[var(--alba-ink)]">{brief.nextSession.nextUpcomingLabel}</strong>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {todayRoutine && onStartRoutine && brief.nextSession.resolutionKind !== 'completed_today' && (
            <button
              type="button"
              onClick={() => onStartRoutine(todayRoutine)}
              className="min-h-[46px] px-5 rounded-xl bg-[var(--alba-accent)] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[var(--alba-accent-hover)] transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar sesión de hoy
            </button>
          )}
          {onOpenPrograms && (
            <button
              type="button"
              onClick={onOpenPrograms}
              className="min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs sm:text-sm font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:border-[var(--alba-accent)] transition-colors"
            >
              <Calendar className="w-4 h-4 text-[var(--alba-accent)]" />
              Mis programas
            </button>
          )}
          {onAskAlba && (
            <button
              type="button"
              onClick={onAskAlba}
              className="min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs sm:text-sm font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:border-[var(--alba-accent)] transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[var(--alba-accent)]" />
              Consultar a Alba
            </button>
          )}
        </div>
      </div>

      {/* Safety stop banner (highest priority) */}
      {brief.safetyAlerts.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-red-700 dark:text-red-300"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Protocolo de seguridad activo</p>
            <p>{brief.safetyAlerts[0]}</p>
          </div>
        </div>
      )}

      {/* Missed-session intelligent microcycle rescheduler banner (requires explicit confirmation) */}
      {brief.reschedulePlan.hasMissedSessions && brief.reschedulePlan.recommendedOption && (
        <div
          data-testid="missed-session-reschedule-card"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                Replanificación inteligente del microciclo (requiere confirmación)
              </p>
              <p className="text-xs sm:text-sm font-semibold text-[var(--alba-ink)]">
                {brief.reschedulePlan.recommendedOption.label}
              </p>
            </div>
            <span className="text-xs font-mono-num text-amber-800 dark:text-amber-300">
              {brief.reschedulePlan.missedInstances.length} sesión(es) omitida(s)
            </span>
          </div>

          <p className="text-xs text-[var(--alba-ink-secondary)] leading-relaxed">
            {brief.reschedulePlan.recommendedOption.explanation}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-[var(--alba-surface)]/80 border border-[var(--alba-hairline)] p-2.5">
              <p className="font-semibold text-[var(--alba-ink-muted)]">Qué se mueve</p>
              <p className="text-[var(--alba-ink)] mt-0.5">
                {brief.reschedulePlan.recommendedOption.whatMoves}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--alba-surface)]/80 border border-[var(--alba-hairline)] p-2.5">
              <p className="font-semibold text-[var(--alba-ink-muted)]">Qué se mantiene</p>
              <p className="text-[var(--alba-ink)] mt-0.5">
                {brief.reschedulePlan.recommendedOption.whatStays}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--alba-surface)]/80 border border-[var(--alba-hairline)] p-2.5">
              <p className="font-semibold text-[var(--alba-ink-muted)]">Qué se combina o descarta</p>
              <p className="text-[var(--alba-ink)] mt-0.5">
                {brief.reschedulePlan.recommendedOption.whatCombinesOrDrops}
              </p>
            </div>
          </div>

          {/* Optional reason selector so user can signal illness/pain/rest */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs text-[var(--alba-ink-muted)] mr-1">Motivo:</span>
            {MISS_REASON_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setReportedMissReason(opt.id)}
                aria-pressed={reportedMissReason === opt.id}
                className={`min-h-[44px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                  reportedMissReason === opt.id
                    ? 'bg-[var(--alba-ink)] text-[var(--alba-canvas)] border-transparent'
                    : 'bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)] border-[var(--alba-hairline)] hover:border-[var(--alba-accent)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleConfirmReschedule(brief.reschedulePlan.recommendedOption!)}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[var(--alba-accent-hover)] transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Confirmar ajuste recomendado
            </button>
            <button
              type="button"
              onClick={() => setShowAlternatives((v) => !v)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)]"
            >
              {showAlternatives ? 'Ocultar alternativas' : 'Ver otras opciones'}
            </button>
          </div>

          {showAlternatives && (
            <div className="space-y-2 pt-2 border-t border-amber-500/25">
              {brief.reschedulePlan.alternatives.map((alt) => (
                <div
                  key={alt.code}
                  className="rounded-xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold text-[var(--alba-ink)]">{alt.label}</p>
                    <p className="text-[var(--alba-ink-muted)]">
                      {alt.allowed ? alt.explanation : alt.blockedReason}
                    </p>
                  </div>
                  {alt.allowed && alt.proposedOverrides.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleConfirmReschedule(alt)}
                      className="min-h-[44px] px-3 rounded-lg border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[var(--alba-accent)] shrink-0"
                    >
                      Elegir esta opción
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Undo / Feedback bar after applying a calendar reschedule */}
      {rescheduleFeedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200"
        >
          <span>{rescheduleFeedback}</span>
          {lastAppliedDecisionId && (
            <button
              type="button"
              onClick={handleRevertLastReschedule}
              className="min-h-[44px] px-3 rounded-lg border border-emerald-600/40 font-semibold inline-flex items-center gap-1 hover:bg-emerald-500/15"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Deshacer ajuste
            </button>
          )}
        </div>
      )}

      {/* Weekly microcycle calendar strip (single source of truth) */}
      {brief.calendar.instances.length > 0 && (
        <div className="space-y-1.5" data-testid="microcycle-calendar-strip">
          <div className="flex items-center justify-between text-xs text-[var(--alba-ink-muted)]">
            <span className="font-semibold">
              Microciclo ({brief.calendar.weekStartDateKey} – {brief.calendar.weekEndDateKey})
            </span>
            <span className="font-mono-num tabular-nums">
              {brief.calendar.completedCount} comp. · {brief.calendar.plannedRemainingCount} pend.
              {brief.calendar.missedCount > 0 ? ` · ${brief.calendar.missedCount} omit.` : ''}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {brief.calendar.instances.slice(0, 7).map((inst) => {
              const isToday = inst.dateKey === brief.calendar.referenceDateKey;
              const statusLabel =
                inst.status === 'completed'
                  ? 'Completada'
                  : inst.status === 'rescheduled'
                    ? 'Reprogramada'
                    : inst.status === 'skipped'
                      ? 'Omitida'
                      : inst.status === 'cancelled'
                        ? 'Cancelada'
                        : isToday
                          ? 'Hoy'
                          : 'Planificada';
              const statusTone =
                inst.status === 'completed'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : inst.status === 'skipped'
                    ? 'text-amber-600 dark:text-amber-400'
                    : inst.status === 'rescheduled' || isToday
                      ? 'text-[var(--alba-accent)]'
                      : 'text-[var(--alba-ink-muted)]';

              return (
                <div
                  key={inst.id}
                  className={`rounded-xl border p-2.5 text-xs ${
                    isToday
                      ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/5'
                      : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-num font-bold text-[var(--alba-ink)]">
                      {DAY_SHORT_LABEL[inst.dayCode] || inst.dayCode}
                    </span>
                    <span className={`font-semibold ${statusTone}`}>{statusLabel}</span>
                  </div>
                  <p className="text-[var(--alba-ink-secondary)] truncate mt-0.5">
                    {inst.routineTitle}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4 key metrics — clean hairline grid, tabular numerals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-3.5 space-y-1">
          <p className="text-xs text-[var(--alba-ink-muted)] font-medium">Progreso semanal</p>
          <p className="font-mono-num tabular-nums text-lg sm:text-xl font-extrabold text-[var(--alba-ink)]">
            {weeklyTarget !== null ? (
              <>
                {weeklyDone}/{weeklyTarget}{' '}
                <span className="text-xs font-semibold text-[var(--alba-ink-muted)]">sesiones</span>
              </>
            ) : (
              <>
                {weeklyDone}{' '}
                <span className="text-xs font-semibold text-[var(--alba-ink-muted)]">
                  ses. (sin meta)
                </span>
              </>
            )}
          </p>
          <div className="h-1.5 w-full rounded-full bg-[var(--alba-hairline)] overflow-hidden">
            <div className="h-full bg-[var(--alba-accent)]" style={{ width: `${weeklyPct ?? 0}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-3.5 space-y-1">
          <p className="text-xs text-[var(--alba-ink-muted)] font-medium">Estado de adaptación</p>
          <p className={`text-sm sm:text-base font-bold leading-snug ${stateTone}`}>
            {brief.longitudinal.overallStateLabel}
          </p>
          <p className="text-xs text-[var(--alba-ink-muted)]">
            Confianza: {brief.longitudinal.confidence} · {brief.longitudinal.window8Weeks.sessionsCount}{' '}
            ses. (8 sem)
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-3.5 space-y-1">
          <p className="text-xs text-[var(--alba-ink-muted)] font-medium">Carga y recuperación</p>
          <p className="font-mono-num tabular-nums text-sm sm:text-base font-bold text-[var(--alba-ink)]">
            {brief.longitudinal.acwr.ratio !== null
              ? `ACWR ${brief.longitudinal.acwr.ratio}`
              : brief.nextSession.readinessLabel}
          </p>
          <p className="text-xs text-[var(--alba-ink-muted)]">
            Fatiga 8 sem: {brief.longitudinal.window8Weeks.fatigueRatioPct}%
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-3.5 space-y-1">
          <p className="text-xs text-[var(--alba-ink-muted)] font-medium">Esfuerzo objetivo</p>
          <p className="text-sm sm:text-base font-bold text-[var(--alba-ink)]">
            {brief.periodization.targetRirBand.split('(')[0].trim()}
          </p>
          <p className="text-xs text-[var(--alba-ink-muted)] truncate">
            {brief.longitudinal.window8Weeks.adherencePct !== null
              ? `Adherencia 8 sem: ${brief.longitudinal.window8Weeks.adherencePct}%`
              : 'Adherencia 8 sem: sin meta semanal'}
          </p>
        </div>
      </div>

      {/* Primary auditable Alba recommendation + Next progression milestone */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)]/50 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--alba-accent)] inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Decisión de Alba: {brief.primaryRecommendation.actionLabel}
            </span>
            <span className="text-xs font-mono-num text-[var(--alba-ink-muted)]">
              {brief.primaryRecommendation.autonomyTier === 'low_risk_auto'
                ? 'Ajuste seguro'
                : brief.primaryRecommendation.autonomyTier === 'safety_stop'
                  ? 'Pausa obligatoria'
                  : 'Confirmar contigo'}
            </span>
          </div>
          <p className="text-xs sm:text-sm font-semibold text-[var(--alba-ink)] leading-relaxed">
            {brief.primaryRecommendation.proposedChange}
          </p>
          <p className="text-xs text-[var(--alba-ink-muted)] leading-relaxed">
            {brief.primaryRecommendation.justification}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-4 space-y-2">
          <p className="text-xs font-bold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-[var(--alba-accent)]" />
            Próxima progresión y claves biomecánicas de hoy
          </p>
          <p className="text-xs sm:text-sm text-[var(--alba-ink-secondary)] leading-relaxed">
            {brief.nextProgressionMilestone}
          </p>
          {brief.nextSession.keyExercisesCues.length > 0 && (
            <div className="pt-1 space-y-1.5 border-t border-[var(--alba-hairline)]">
              {brief.nextSession.keyExercisesCues.slice(0, 2).map((cue) => (
                <div key={cue.exerciseName} className="text-xs text-[var(--alba-ink-muted)]">
                  <strong className="text-[var(--alba-ink)]">{cue.exerciseName}:</strong>{' '}
                  {cue.anatomicalFocus}. {cue.biomechanicalCue}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Expandable Auditable Decision Log + Conflict Resolution Trace */}
      <div className="border-t border-[var(--alba-hairline)] pt-3">
        <button
          type="button"
          onClick={() => setShowAuditLog((v) => !v)}
          className="min-h-[44px] w-full flex items-center justify-between text-xs font-semibold text-[var(--alba-ink-secondary)] hover:text-[var(--alba-accent)] transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <ArrowRight className="w-3.5 h-3.5 text-[var(--alba-accent)]" />
            Ver registro auditable de decisiones ({brief.decisions.length}) y guía de periodización
          </span>
          {showAuditLog ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAuditLog && (
          <div className="mt-3 space-y-2.5">
            {brief.conflictsResolved.length > 0 && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <p className="font-bold">Resolución automática de conflictos:</p>
                {brief.conflictsResolved.map((c) => (
                  <p key={`${c.winnerDecisionId}_${c.suppressedDecisionId}`}>{c.reason}</p>
                ))}
              </div>
            )}

            {brief.decisions.map((dec) => (
              <div
                key={dec.id}
                className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/40 p-3 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[var(--alba-ink)]">
                    {dec.actionLabel}
                    {dec.targetExercise ? ` · ${dec.targetExercise}` : ''}
                  </strong>
                  <span className="font-mono-num text-[var(--alba-ink-muted)]">
                    v{dec.engineVersion} · Confianza: {dec.confidence} · {dec.ruleApplied}
                  </span>
                </div>
                <p className="text-[var(--alba-ink-secondary)]">{dec.proposedChange}</p>
                <p className="text-[var(--alba-ink-muted)]">
                  Datos analizados: {dec.analyzedData} ({dec.historyUsed})
                </p>
              </div>
            ))}

            {brief.missingData.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{brief.missingData.join(' ')}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
