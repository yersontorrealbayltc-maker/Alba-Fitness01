import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Calendar,
  Clock,
  Copy,
  Dumbbell,
  Edit3,
  Layers,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { TrainingProgramRecord, WorkoutRoutine } from '../../types';
import { isOwnerPilotGymActive } from '../../trainingEngine/unifiedEngine';
import { DAY_CODES, DAY_LABELS, LEVEL_LABELS } from '../../utils/fitnessUtils';

export interface TrainingProgramDetailViewProps {
  program: TrainingProgramRecord;
  linkedRoutines: WorkoutRoutine[];
  isOwner?: boolean;
  onBack: () => void;
  onStartSession: (routine: WorkoutRoutine) => void;
  onEditSession: (routine: WorkoutRoutine) => void;
  onDuplicateProgram: (program: TrainingProgramRecord, linkedRoutines: WorkoutRoutine[]) => Promise<void>;
  onArchiveProgram: (program: TrainingProgramRecord) => Promise<void>;
  onRestoreProgram: (program: TrainingProgramRecord) => Promise<void>;
}

interface ParsedWeeklyBlock {
  weekNumber: number;
  phaseLabel: string;
  volumeMultiplier?: number;
  targetRpeRange?: string;
  targetRirRange?: string;
  focusNote?: string;
  isDeload?: boolean;
}

interface ParsedPeriodization {
  modelLabel?: string;
  durationWeeks?: number;
  blockGoal?: string;
  plannedProgression?: string;
  deloadCriteria?: string;
  weeklySchedule?: ParsedWeeklyBlock[];
}

interface ParsedSessionSummaryItem {
  routineId?: string;
  title?: string;
  dayRoleLabel?: string;
  scheduledDays?: string[];
}

function safeParsePeriodization(raw: string): ParsedPeriodization {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as ParsedPeriodization) : {};
  } catch {
    return {};
  }
}

function safeParseSessionOrder(raw: string): ParsedSessionSummaryItem[] {
  try {
    const parsed = JSON.parse(raw || '{}') as
      | ParsedSessionSummaryItem[]
      | { sessions?: ParsedSessionSummaryItem[] };
    if (Array.isArray(parsed)) return parsed;
    if (parsed && Array.isArray(parsed.sessions)) return parsed.sessions;
    return [];
  } catch {
    return [];
  }
}

function getEarliestDayOrder(days: string[] | undefined): number {
  if (!Array.isArray(days) || days.length === 0) return 99;
  let best = 99;
  for (const d of days) {
    const idx = DAY_CODES.indexOf(d.toLowerCase() as (typeof DAY_CODES)[number]);
    if (idx >= 0 && idx < best) best = idx;
  }
  return best;
}

export const TrainingProgramDetailView: React.FC<TrainingProgramDetailViewProps> = ({
  program,
  linkedRoutines,
  isOwner = false,
  onBack,
  onStartSession,
  onEditSession,
  onDuplicateProgram,
  onArchiveProgram,
  onRestoreProgram,
}) => {
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [busyAction, setBusyAction] = useState<'duplicate' | 'archive' | 'restore' | null>(null);
  const [feedbackError, setFeedbackError] = useState('');
  const [selectedPilotWeek, setSelectedPilotWeek] = useState<number>(1);

  const periodization = useMemo(
    () => safeParsePeriodization(program.periodizationJson),
    [program.periodizationJson]
  );

  const orderedRoutines = useMemo(() => {
    const summaryItems = safeParseSessionOrder(program.sessionsSummaryJson);
    const orderMap = new Map<string, number>();
    summaryItems.forEach((item, idx) => {
      if (item.routineId) orderMap.set(item.routineId, idx);
      if (item.title) orderMap.set(`title:${item.title.toLowerCase()}`, idx);
    });

    return [...linkedRoutines].sort((a, b) => {
      const idxA =
        orderMap.get(a.id) ?? orderMap.get(`title:${a.title.toLowerCase()}`) ?? 1000;
      const idxB =
        orderMap.get(b.id) ?? orderMap.get(`title:${b.title.toLowerCase()}`) ?? 1000;
      if (idxA !== idxB) return idxA - idxB;
      return getEarliestDayOrder(a.scheduledDays) - getEarliestDayOrder(b.scheduledDays);
    });
  }, [linkedRoutines, program.sessionsSummaryJson]);

  const pilotWeekNumbers = useMemo<number[]>(() => {
    if (program.methodologyId !== 'pilot_gym_general' || !isOwnerPilotGymActive(isOwner)) {
      return [];
    }
    const found = new Set<number>();
    for (const r of orderedRoutines) {
      const match = (r.sessionRole || '').match(/^pilot_w([1-4])_/);
      if (match) found.add(Number(match[1]));
    }
    return Array.from(found).sort((a, b) => a - b);
  }, [orderedRoutines, program.methodologyId, isOwner]);

  const visibleRoutines = useMemo(() => {
    if (pilotWeekNumbers.length <= 1) return orderedRoutines;
    const prefix = `pilot_w${selectedPilotWeek}_`;
    const filtered = orderedRoutines.filter((r) => (r.sessionRole || '').startsWith(prefix));
    return filtered.length > 0 ? filtered : orderedRoutines;
  }, [orderedRoutines, pilotWeekNumbers, selectedPilotWeek]);

  const weeklySchedule = useMemo<ParsedWeeklyBlock[]>(() => {
    if (Array.isArray(periodization.weeklySchedule) && periodization.weeklySchedule.length > 0) {
      return periodization.weeklySchedule;
    }
    const weeks =
      typeof periodization.durationWeeks === 'number' && periodization.durationWeeks > 0
        ? Math.min(12, Math.round(periodization.durationWeeks))
        : 4;
    return Array.from({ length: weeks }, (_, idx) => ({
      weekNumber: idx + 1,
      phaseLabel: idx === weeks - 1 && weeks >= 4 ? 'Descarga y consolidación' : 'Acumulación progresiva',
      isDeload: idx === weeks - 1 && weeks >= 4,
    }));
  }, [periodization]);

  const isArchived = program.status === 'archived';

  const runDuplicate = async () => {
    if (busyAction) return;
    setBusyAction('duplicate');
    setFeedbackError('');
    try {
      await onDuplicateProgram(program, orderedRoutines);
    } catch {
      setFeedbackError('No pudimos duplicar el programa. Intenta nuevamente.');
    } finally {
      setBusyAction(null);
    }
  };

  const runArchive = async () => {
    if (busyAction) return;
    setBusyAction('archive');
    setFeedbackError('');
    try {
      await onArchiveProgram(program);
      setConfirmArchive(false);
    } catch {
      setFeedbackError('No pudimos archivar el programa. Revisa tu conexión.');
    } finally {
      setBusyAction(null);
    }
  };

  const runRestore = async () => {
    if (busyAction) return;
    setBusyAction('restore');
    setFeedbackError('');
    try {
      await onRestoreProgram(program);
    } catch {
      setFeedbackError('No pudimos restaurar el programa. Intenta nuevamente.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section
      aria-label={`Detalle del programa ${program.title}`}
      data-testid="program-detail-screen"
      className="space-y-6"
    >
      {/* Breadcrumb & Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs sm:text-sm font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Mis programas</span>
          </button>
          <span className="text-xs text-zinc-400 truncate hidden sm:inline">
            Entrenamiento / Mis programas / {program.title}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void runDuplicate()}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{busyAction === 'duplicate' ? 'Duplicando...' : 'Duplicar programa'}</span>
          </button>

          {isArchived ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runRestore()}
              className="min-h-[44px] px-3.5 rounded-xl border border-emerald-500/35 text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5 hover:bg-emerald-500/10 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{busyAction === 'restore' ? 'Restaurando...' : 'Restaurar programa'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmArchive(true)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 hover:border-amber-500/45 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archivar</span>
            </button>
          )}
        </div>
      </div>

      {feedbackError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
        >
          {feedbackError}
        </div>
      )}

      {confirmArchive && (
        <div
          role="alertdialog"
          aria-label="Confirmar archivo de programa"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-3 text-xs"
        >
          <p className="font-semibold text-amber-900 dark:text-amber-100">
            ¿Archivar «{program.title}»? Sus {orderedRoutines.length} sesiones permanecerán guardadas y entrenables en Mis rutinas, y podrás restaurar el programa en cualquier momento.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction === 'archive'}
              onClick={() => void runArchive()}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] font-semibold"
            >
              {busyAction === 'archive' ? 'Archivando...' : 'Confirmar archivo'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmArchive(false)}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] font-semibold text-zinc-700 dark:text-zinc-200"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Program Hero Header */}
      <div className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-md)] p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="font-semibold text-[var(--alba-accent)]">
              {isArchived ? 'Programa archivado' : 'Programa activo'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{LEVEL_LABELS[program.evaluatedLevel] || program.evaluatedLevel}</span>
            <span aria-hidden="true">·</span>
            <span>{program.methodologyLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">v{program.currentVersion || 1}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--alba-ink)]">
            {program.title}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-3xl">
            {program.objectiveLabel}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[var(--alba-hairline)]">
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Frecuencia</p>
            <p className="font-mono-num text-sm sm:text-base font-bold text-[var(--alba-ink)] mt-0.5">
              {program.daysPerWeek} días/sem
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Duración estimada</p>
            <p className="font-mono-num text-sm sm:text-base font-bold text-[var(--alba-ink)] mt-0.5">
              ~{program.sessionDurationMin} min/ses.
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Horizonte</p>
            <p className="font-mono-num text-sm sm:text-base font-bold text-[var(--alba-ink)] mt-0.5">
              {weeklySchedule.length} semanas
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Sesiones vinculadas</p>
            <p className="font-mono-num text-sm sm:text-base font-bold text-[var(--alba-ink)] mt-0.5">
              {orderedRoutines.length}
            </p>
          </div>
        </div>

        {(periodization.blockGoal || program.aiExplanation) && (
          <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-1.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
            {periodization.modelLabel && (
              <p>
                <strong className="text-[var(--alba-ink)]">Periodización:</strong>{' '}
                {periodization.modelLabel}
              </p>
            )}
            {periodization.plannedProgression && (
              <p>
                <strong className="text-[var(--alba-ink)]">Progresión:</strong>{' '}
                {periodization.plannedProgression}
              </p>
            )}
            {program.aiExplanation && (
              <p className="leading-relaxed whitespace-pre-line">{program.aiExplanation}</p>
            )}
          </div>
        )}
      </div>

      {/* Week-by-Week Schedule */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[var(--alba-ink)] inline-flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--alba-accent)]" />
            <span>Estructura por semanas ({weeklySchedule.length})</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {weeklySchedule.map((week) => (
            <div
              key={week.weekNumber}
              className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-md)] p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num text-xs font-bold text-[var(--alba-accent)]">
                  Semana {week.weekNumber}
                </span>
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {week.isDeload ? 'Descarga activa' : week.targetRirRange || week.targetRpeRange || 'Progresión'}
                </span>
              </div>
              <p className="text-sm font-bold text-[var(--alba-ink)]">
                {week.phaseLabel}
              </p>
              {week.focusNote && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {week.focusNote}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Linked Sessions & Exercises */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[var(--alba-ink)] inline-flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--alba-accent)]" />
            <span>
              Sesiones y ejercicios del programa ({visibleRoutines.length}
              {pilotWeekNumbers.length > 1 ? ` · Semana ${selectedPilotWeek}` : ''})
            </span>
          </h2>
        </div>

        {pilotWeekNumbers.length > 1 && (
          <div
            role="tablist"
            aria-label="Semanas del programa Piloto"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            {pilotWeekNumbers.map((wk) => {
              const active = selectedPilotWeek === wk;
              return (
                <button
                  key={wk}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedPilotWeek(wk)}
                  className={`min-h-[44px] px-3 rounded-[var(--alba-radius-md)] text-xs font-bold border transition-colors duration-200 ${
                    active
                      ? 'bg-[var(--alba-ink)] text-[var(--alba-canvas)] border-[var(--alba-ink)]'
                      : 'bg-[var(--alba-surface)] text-[var(--alba-ink)] border-[var(--alba-hairline)]'
                  }`}
                >
                  Semana {wk}
                  {wk === 4 ? ' · Descarga' : ''}
                </button>
              );
            })}
          </div>
        )}

        {visibleRoutines.length === 0 ? (
          <div className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-md)] p-6 text-center space-y-2">
            <p className="text-sm font-bold text-[var(--alba-ink)]">
              No encontramos sesiones vinculadas activas para este programa
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
              Es posible que sus rutinas individuales se hayan eliminado manualmente en Mis rutinas.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleRoutines.map((routine, idx) => {
              const dayLabels =
                routine.scheduledDays && routine.scheduledDays.length > 0
                  ? routine.scheduledDays
                      .map((d) => DAY_LABELS[d as keyof typeof DAY_LABELS] || d)
                      .join(', ')
                  : `Día ${idx + 1}`;
              return (
                <article
                  key={routine.id}
                  data-testid={`program-session-${routine.id}`}
                  className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-md)] p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--alba-hairline)]">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-1.5">
                        <span className="font-mono-num font-bold text-[var(--alba-accent)]">
                          Sesión {idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{dayLabels}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono-num">
                          <Clock className="w-3 h-3" />~{routine.estimatedMinutes} min
                        </span>
                        {routine.sessionRole && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{routine.sessionRole}</span>
                          </>
                        )}
                      </p>
                      <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                        {routine.title}
                      </h3>
                      {routine.sessionPurpose && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          {routine.sessionPurpose}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStartSession(routine)}
                        className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--alba-accent-hover)] whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Iniciar sesión</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditSession(routine)}
                        aria-label={`Editar sesión ${routine.title}`}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                    </div>
                  </div>

                  {/* Ordered exercises table */}
                  <div className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                    {routine.exercises.map((ex, exIdx) => (
                      <div
                        key={ex.id || `${routine.id}-${exIdx}`}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[var(--alba-ink)] flex items-center gap-2">
                            <span className="font-mono-num text-xs text-zinc-400 w-5 shrink-0">
                              {String(exIdx + 1).padStart(2, '0')}
                            </span>
                            <span className="truncate">{ex.name}</span>
                          </p>
                          <p className="pl-7 text-xs text-zinc-500 dark:text-zinc-400">
                            {ex.muscleGroup}
                            {ex.targetCapability
                              ? ` · Objetivo: ${ex.targetCapability}`
                              : ex.selectionReason
                              ? ` · ${ex.selectionReason}`
                              : ''}
                            {ex.tempoOrNotes ? ` · ${ex.tempoOrNotes}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 font-mono-num text-xs text-zinc-600 dark:text-zinc-300 shrink-0 pl-7 sm:pl-0">
                          <span className="font-bold text-[var(--alba-ink)]">
                            {ex.sets} × {ex.reps}
                          </span>
                          {ex.weightKg > 0 && <span>{ex.weightKg} kg</span>}
                          <span>Desc. {ex.restSeconds}s</span>
                          {typeof ex.targetRir === 'number' && <span>RIR {ex.targetRir}</span>}
                        </div>
                      </div>
                    ))}
                    {routine.exercises.length === 0 && (
                      <p className="py-3 text-xs text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                        <Dumbbell className="w-3.5 h-3.5" />
                        Sin ejercicios cargados todavía; pulsa Editar para añadirlos.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
