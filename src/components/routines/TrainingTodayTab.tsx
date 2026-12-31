import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Play, Sparkles, Timer } from 'lucide-react';
import type {
  AlbaCoachMemory,
  AttendanceLog,
  LiftLog,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../../types';
import { AutonomousTrainingCommandPanel } from './AutonomousTrainingCommandPanel';
import { SmartWodTimersPanel } from './SmartWodTimersPanel';

interface TrainingTodayTabProps {
  profile: UserProfile;
  trainingPrograms: TrainingProgramRecord[];
  routines: WorkoutRoutine[];
  todayRoutines: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weights: WeightLog[];
  restDayCodes?: string[];
  coachMemory: AlbaCoachMemory | null;
  hasPausedSession: boolean;
  pausedRoutineTitle?: string;
  todayDayLabel: string;
  currentStreak: number;
  onPrimaryAction: () => void;
  onStartRoutine: (routine: WorkoutRoutine) => void;
  onOpenAlbaHub: () => void;
  onOpenPlanTab: () => void;
  onOpenCreatePlan: () => void;
}

export const TrainingTodayTab: React.FC<TrainingTodayTabProps> = ({
  profile,
  trainingPrograms,
  routines,
  todayRoutines,
  logs,
  liftLogs,
  weights,
  restDayCodes,
  coachMemory,
  hasPausedSession,
  pausedRoutineTitle,
  todayDayLabel,
  currentStreak,
  onPrimaryAction,
  onStartRoutine,
  onOpenAlbaHub,
  onOpenPlanTab,
  onOpenCreatePlan,
}) => {
  const [timersOpen, setTimersOpen] = useState(false);

  const primaryRoutine = todayRoutines[0] || null;
  const primaryLabel = hasPausedSession
    ? `Continuar sesión${pausedRoutineTitle ? `: ${pausedRoutineTitle}` : ''}`
    : primaryRoutine
      ? `Empezar: ${primaryRoutine.title}`
      : routines.length > 0
        ? 'Elegir rutina en Mi plan'
        : 'Crear mi primer plan';

  const subtitle = hasPausedSession
    ? 'Tienes una sesión en pausa lista para retomar donde la dejaste.'
    : primaryRoutine
      ? `${todayDayLabel} · ${primaryRoutine.exercises.length} ejercicios · ~${primaryRoutine.estimatedMinutes} min`
      : routines.length > 0
        ? `${todayDayLabel} · Sin rutina fija asignada para hoy (día libre o elige una en Mi plan).`
        : 'Aún no tienes rutinas guardadas. Crea un plan con Alba o ármalo a tu medida.';

  return (
    <div data-testid="training-today-tab" className="alba-view-enter space-y-4">
      {/* Tarjeta principal de Hoy: un único botón grande principal */}
      <section className="rounded-[var(--alba-radius-lg)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] shadow-[var(--alba-shadow-card)] p-4 sm:p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--alba-accent)]">
              Hoy · {todayDayLabel}
            </span>
            {currentStreak > 0 && (
              <span className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                Racha: {currentStreak} {currentStreak === 1 ? 'día' : 'días'}
              </span>
            )}
          </div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-[var(--alba-ink)]">
            {hasPausedSession
              ? 'Sesión en progreso'
              : primaryRoutine
                ? primaryRoutine.title
                : routines.length > 0
                  ? 'Día flexible de entrenamiento'
                  : 'Listo para empezar'}
          </h2>
          <p className="text-xs text-[var(--alba-ink-secondary)] leading-relaxed">{subtitle}</p>
        </div>

        {/* Único botón principal de la pantalla */}
        <button
          type="button"
          data-testid="today-primary-cta"
          onClick={routines.length === 0 && !hasPausedSession ? onOpenCreatePlan : onPrimaryAction}
          className="alba-press w-full min-h-[52px] px-4 rounded-[var(--alba-radius-md)] bg-[var(--alba-accent)] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-opacity duration-200 hover:opacity-95"
        >
          <Play className="w-4 h-4 fill-current shrink-0" />
          <span className="truncate">{primaryLabel}</span>
        </button>

        {/* Acciones secundarias compactas: Temporizadores + Alba Intelligence */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="today-toggle-timers-btn"
            aria-expanded={timersOpen}
            onClick={() => setTimersOpen((prev) => !prev)}
            className="alba-press min-h-[44px] px-3 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-bold text-[var(--alba-ink)] inline-flex items-center justify-center gap-1.5"
          >
            <Timer className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
            <span>Temporizadores</span>
            {timersOpen ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>

          <button
            type="button"
            data-testid="today-open-alba-hub-btn"
            onClick={onOpenAlbaHub}
            className="alba-press min-h-[44px] px-3 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-bold text-[var(--alba-ink)] inline-flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
            <span>Alba Coach</span>
          </button>
        </div>
      </section>

      {/* Herramienta de Temporizadores integrada en Hoy */}
      {timersOpen && (
        <div data-testid="today-timers-drawer" className="alba-panel-reveal">
          <SmartWodTimersPanel />
        </div>
      )}

      {/* Panel autónomo funcional: calendario de hoy, adherencia y reprogramación real */}
      {routines.length > 0 && (
        <AutonomousTrainingCommandPanel
          profile={profile}
          trainingPrograms={trainingPrograms}
          routines={routines}
          logs={logs}
          liftLogs={liftLogs}
          weights={weights}
          restDayCodes={restDayCodes}
          coachMemory={coachMemory}
          onStartRoutine={onStartRoutine}
          onAskAlba={onOpenAlbaHub}
          onOpenPrograms={onOpenPlanTab}
        />
      )}
    </div>
  );
};
