import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Play,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  AttendanceLog,
  LiftLog,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../../types';
import { generateAutonomousTrainingBrief } from '../../coachDecisionEngine';

interface AutonomousTrainingCommandPanelProps {
  profile: UserProfile;
  routines: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weights?: WeightLog[];
  onStartRoutine?: (routine: WorkoutRoutine) => void;
  onAskAlba?: () => void;
}

export const AutonomousTrainingCommandPanel: React.FC<AutonomousTrainingCommandPanelProps> = ({
  profile,
  routines,
  logs,
  liftLogs,
  weights = [],
  onStartRoutine,
  onAskAlba,
}) => {
  const [showAuditLog, setShowAuditLog] = useState(false);

  const brief = useMemo(
    () =>
      generateAutonomousTrainingBrief({
        profile,
        routines,
        logs,
        liftLogs,
        weightLogs: weights,
        weeklyTargetDays: profile.weeklyTargetDays || 4,
      }),
    [profile, routines, logs, liftLogs, weights]
  );

  const todayRoutine = useMemo(
    () =>
      routines.find((r) => r.id === brief.nextSession.routineId) ??
      routines.find((r) => !r.archived) ??
      null,
    [routines, brief.nextSession.routineId]
  );

  const weeklyTarget = Math.max(1, profile.weeklyTargetDays || 4);
  const weeklyDone = brief.longitudinal.current7dSessionsCount;
  const weeklyPct = Math.min(100, Math.round((weeklyDone / weeklyTarget) * 100));

  const stateTone =
    brief.safetyAlerts.length > 0
      ? 'text-red-600 dark:text-red-400'
      : brief.periodization.recommendedPhase === 'descarga'
        ? 'text-amber-600 dark:text-amber-400'
        : brief.longitudinal.overallState === 'real_progression'
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-[#F04E23]';

  return (
    <section
      aria-label="Centro de mando autónomo de entrenamiento"
      className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-6 space-y-5"
    >
      {/* Top command header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
            <Compass className="w-4 h-4 shrink-0" />
            Entrenamiento Autónomo Alba · {brief.periodization.phaseLabel}
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--alba-ink)] tracking-tight leading-tight">
            {brief.nextSession.routineTitle}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--alba-ink-secondary)]">
            {brief.nextSession.sessionObjective}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {todayRoutine && onStartRoutine && (
            <button
              type="button"
              onClick={() => onStartRoutine(todayRoutine)}
              className="min-h-[46px] px-5 rounded-xl bg-[#F04E23] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#D94017] transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar sesión de hoy
            </button>
          )}
          {onAskAlba && (
            <button
              type="button"
              onClick={onAskAlba}
              className="min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs sm:text-sm font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:border-[#F04E23] transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#F04E23]" />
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

      {/* 4 key telemetry metrics — clean hairline grid, tabular numerals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-3.5 space-y-1">
          <p className="text-xs text-[var(--alba-ink-muted)] font-medium">Progreso semanal</p>
          <p className="font-mono-num tabular-nums text-lg sm:text-xl font-extrabold text-[var(--alba-ink)]">
            {weeklyDone}/{weeklyTarget} <span className="text-xs font-semibold text-[var(--alba-ink-muted)]">sesiones</span>
          </p>
          <div className="h-1.5 w-full rounded-full bg-[var(--alba-hairline)] overflow-hidden">
            <div className="h-full bg-[#F04E23]" style={{ width: `${weeklyPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-3.5 space-y-1">
          <p className="text-xs text-[var(--alba-ink-muted)] font-medium">Estado de adaptación</p>
          <p className={`text-sm sm:text-base font-bold leading-snug ${stateTone}`}>
            {brief.longitudinal.overallStateLabel}
          </p>
          <p className="text-xs text-[var(--alba-ink-muted)]">
            Confianza: {brief.longitudinal.confidence} · {brief.longitudinal.window8Weeks.sessionsCount} ses. (8 sem)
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
            Adherencia 8 sem: {brief.longitudinal.window8Weeks.adherencePct}%
          </p>
        </div>
      </div>

      {/* Primary auditable Alba recommendation + Next progression milestone */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)]/50 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#F04E23] inline-flex items-center gap-1.5">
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
            <Target className="w-3.5 h-3.5 text-[#F04E23]" />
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

      {/* Expandable Auditable Decision Log */}
      <div className="border-t border-[var(--alba-hairline)] pt-3">
        <button
          type="button"
          onClick={() => setShowAuditLog((v) => !v)}
          className="min-h-[40px] w-full flex items-center justify-between text-xs font-semibold text-[var(--alba-ink-secondary)] hover:text-[#F04E23] transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <ArrowRight className="w-3.5 h-3.5 text-[#F04E23]" />
            Ver registro auditable de decisiones ({brief.decisions.length}) y guía de periodización
          </span>
          {showAuditLog ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAuditLog && (
          <div className="mt-3 space-y-2.5">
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
                    Confianza: {dec.confidence} · {dec.ruleApplied}
                  </span>
                </div>
                <p className="text-[var(--alba-ink-secondary)]">{dec.proposedChange}</p>
                <p className="text-[var(--alba-ink-muted)]">
                  Datos analizados: {dec.analyzedData} ({dec.historyUsed})
                </p>
              </div>
            ))}
            {brief.longitudinal.missingDataNotices.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{brief.longitudinal.missingDataNotices.join(' ')}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
