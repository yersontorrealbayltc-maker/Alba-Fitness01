import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  History,
  Info,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  analyzeProgramAdaptation,
  applyConfirmedProgramAdaptation,
  findExerciseSubstitutes,
  getEngineDiscipline,
  type AdaptationProposal,
  type EquipmentCategoryId,
  type PeriodizationPlan,
  type ProgramVersionEntry,
} from '../trainingEngine';
import {
  requestHybridProgramAdaptation,
  type HybridProgramAdaptationResponse,
} from '../services/albaIntelligenceService';
import type {
  AttendanceLog,
  ExerciseItem,
  LiftLog,
  TrainingProgramRecord,
  WorkoutRoutine,
} from '../types';

interface TrainingProgramHubProps {
  programs: TrainingProgramRecord[];
  routines: WorkoutRoutine[];
  liftLogs: LiftLog[];
  attendanceLogs: AttendanceLog[];
  onOpenWizard: () => void;
  onUpdateRoutine: (routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onApplyAdaptation: (
    programId: string,
    updates: {
      status: TrainingProgramRecord['status'];
      currentVersion: number;
      versionsJson: string;
      periodizationJson?: string;
    },
    updatedRoutines: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteProgram: (programId: string) => Promise<void>;
}

interface ParsedSummaryPayload {
  sessions?: Array<{
    routineId: string;
    title: string;
    dayRoleLabel: string;
    sessionPurpose: string;
    fatigueCategory: string;
    exerciseRationales: Array<{
      exerciseId: string;
      exerciseName: string;
      targetCapability: string;
      selectionReason: string;
    }>;
  }>;
  evidenceUsed?: Array<{
    id: string;
    title: string;
    authors: string;
    year: number;
    confidenceLevel: string;
    limitations: string;
  }>;
  deterministicExplanation?: string;
}

export const TrainingProgramHub: React.FC<TrainingProgramHubProps> = ({
  programs,
  routines,
  liftLogs,
  attendanceLogs,
  onOpenWizard,
  onUpdateRoutine,
  onApplyAdaptation,
  onDeleteProgram,
}) => {
  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'sessions' | 'adaptation' | 'history'>('overview');
  const [expandedExerciseKey, setExpandedExerciseKey] = useState<string | null>(null);
  const [substitutingTarget, setSubstitutingTarget] = useState<{
    routine: WorkoutRoutine;
    exercise: ExerciseItem;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [evaluatingHybridAdapt, setEvaluatingHybridAdapt] = useState(false);
  const [hybridAdaptResult, setHybridAdaptResult] = useState<HybridProgramAdaptationResponse | null>(null);

  const activeProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || programs[0] || null,
    [programs, selectedProgramId]
  );

  const parsedPeriodization = useMemo<PeriodizationPlan | null>(() => {
    if (!activeProgram) return null;
    try {
      return JSON.parse(activeProgram.periodizationJson) as PeriodizationPlan;
    } catch {
      return null;
    }
  }, [activeProgram]);

  const parsedSummary = useMemo<ParsedSummaryPayload>(() => {
    if (!activeProgram) return {};
    try {
      return JSON.parse(activeProgram.sessionsSummaryJson) as ParsedSummaryPayload;
    } catch {
      return {};
    }
  }, [activeProgram]);

  const parsedVersions = useMemo<ProgramVersionEntry[]>(() => {
    if (!activeProgram) return [];
    try {
      const parsed = JSON.parse(activeProgram.versionsJson);
      return Array.isArray(parsed) ? (parsed as ProgramVersionEntry[]) : [];
    } catch {
      return [];
    }
  }, [activeProgram]);

  const parsedEquipmentAndLimitations = useMemo<{
    equipment: EquipmentCategoryId[];
    limitations: string[];
  }>(() => {
    if (!activeProgram) return { equipment: ['gym', 'bodyweight', 'suelo'], limitations: [] };
    try {
      const eq = JSON.parse(activeProgram.equipmentProfileJson) as {
        equipment?: EquipmentCategoryId[];
      };
      const ass = JSON.parse(activeProgram.assessmentJson) as {
        assessment?: { limitations?: string[] };
      };
      return {
        equipment: eq.equipment && eq.equipment.length > 0 ? eq.equipment : ['gym', 'bodyweight'],
        limitations: ass.assessment?.limitations || [],
      };
    } catch {
      return { equipment: ['gym', 'bodyweight', 'suelo'], limitations: [] };
    }
  }, [activeProgram]);

  const programRoutines = useMemo(() => {
    if (!activeProgram) return [];
    return routines.filter((r) => r.programId === activeProgram.id);
  }, [routines, activeProgram]);

  const adaptationResult = useMemo(() => {
    if (!activeProgram) return null;
    return analyzeProgramAdaptation({
      program: activeProgram,
      routines,
      liftLogs,
      attendanceLogs,
    });
  }, [activeProgram, routines, liftLogs, attendanceLogs]);

  const substituteCandidates = useMemo(() => {
    if (!substitutingTarget) return [];
    return findExerciseSubstitutes({
      exerciseName: substitutingTarget.exercise.name,
      muscleGroup: substitutingTarget.exercise.muscleGroup,
      equipment: parsedEquipmentAndLimitations.equipment,
      limitations: parsedEquipmentAndLimitations.limitations,
    });
  }, [substitutingTarget, parsedEquipmentAndLimitations]);

  if (programs.length === 0) {
    return (
      <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Alba Intelligence Training · Motor multidisciplinario
          </p>
          <h2 className="font-display text-base sm:text-lg font-bold text-[var(--alba-ink)]">
            Planificación por disciplina, capacidad real y periodización
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Crea un programa completo adaptado a Musculación, Fuerza, Calistenia (Básica o Skills), Lastre, Gimnasia Artística o Deportes con historial de versiones.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenWizard}
          className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#D94017] shrink-0 whitespace-nowrap"
        >
          <Sparkles className="w-4 h-4" />
          Crear programa inteligente
        </button>
      </section>
    );
  }

  if (!activeProgram) return null;

  const disciplineDef = getEngineDiscipline(activeProgram.disciplineId);

  const handleConfirmProposal = async (proposal: AdaptationProposal) => {
    if (busyAction) return;
    setBusyAction(true);
    setFeedback('');
    try {
      const applied = applyConfirmedProgramAdaptation({
        program: activeProgram,
        routines,
        proposal,
      });
      const nextVersions = [...parsedVersions, applied.nextVersion];
      const nextPeriodization = parsedPeriodization
        ? JSON.stringify({
            ...parsedPeriodization,
            mesocyclePhase: applied.nextVersion.phase,
          })
        : undefined;

      await onApplyAdaptation(
        activeProgram.id,
        {
          status: applied.nextStatus,
          currentVersion: applied.nextVersion.version,
          versionsJson: JSON.stringify(nextVersions),
          ...(nextPeriodization ? { periodizationJson: nextPeriodization } : {}),
        },
        applied.updatedRoutines
      );
      setFeedback(
        `Versión v${applied.nextVersion.version} guardada con tu confirmación (${applied.nextVersion.reason}).`
      );
      setHybridAdaptResult(null);
    } catch {
      setFeedback('No se pudo guardar la nueva versión del programa.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleEvaluateHybridAdaptation = async () => {
    if (!adaptationResult || evaluatingHybridAdapt) return;
    setEvaluatingHybridAdapt(true);
    setFeedback('');
    try {
      const res = await requestHybridProgramAdaptation({
        program: activeProgram,
        routines,
        liftLogs,
        attendanceLogs,
        analysis: adaptationResult,
      });
      setHybridAdaptResult(res);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'No se pudo consultar la adaptación híbrida.'
      );
    } finally {
      setEvaluatingHybridAdapt(false);
    }
  };

  const handleSubstituteExercise = async (replacementName: string, replacementCap: string, restSec: number) => {
    if (!substitutingTarget || busyAction) return;
    setBusyAction(true);
    setFeedback('');
    try {
      const { routine, exercise } = substitutingTarget;
      const updatedExercises = routine.exercises.map((ex) =>
        ex.id === exercise.id
          ? {
              ...ex,
              name: replacementName,
              restSeconds: restSec,
              targetCapability: replacementCap.slice(0, 60),
              selectionReason: `Sustitución segura adaptada a equipamiento/limitaciones (antes: ${exercise.name})`.slice(0, 140),
            }
          : ex
      );
      await onUpdateRoutine({
        ...routine,
        exercises: updatedExercises,
      });
      setFeedback(`"${exercise.name}" sustituido por "${replacementName}".`);
      setSubstitutingTarget(null);
    } catch {
      setFeedback('No se pudo aplicar la sustitución del ejercicio.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5">
      {/* Program Selector Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {disciplineDef.label}
            {activeProgram.subTrack ? ` · ${activeProgram.subTrack}` : ''}
            {' · '}
            Nivel {activeProgram.evaluatedLevel}
            {' · '}
            v{activeProgram.currentVersion}
            {' · '}
            Estado: {activeProgram.status === 'deload' ? 'Descarga' : 'Activo'}
          </p>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-[var(--alba-ink)] truncate">
            {activeProgram.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {programs.length > 1 && (
            <select
              aria-label="Seleccionar programa guardado"
              value={activeProgram.id}
              onChange={(e) => setSelectedProgramId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} (v{p.currentVersion})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={onOpenWizard}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017] whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Nuevo programa
          </button>
          {confirmDeleteId === activeProgram.id ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onDeleteProgram(activeProgram.id);
                    setConfirmDeleteId(null);
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="min-h-[42px] px-3 rounded-xl bg-red-600 text-white text-xs font-semibold"
              >
                Confirmar borrar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[42px] px-2.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              aria-label="Eliminar registro del programa"
              onClick={() => setConfirmDeleteId(activeProgram.id)}
              className="min-h-[42px] min-w-[42px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-zinc-500 hover:text-red-600"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-[var(--alba-surface-subtle)] rounded-xl overflow-x-auto no-scrollbar">
        {(
          [
            ['overview', 'Periodización'],
            ['sessions', `Sesiones (${programRoutines.length})`],
            ['adaptation', 'Adaptación'],
            ['history', `Versiones (${parsedVersions.length}) y Ciencia`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setActiveSubTab(k)}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeSubTab === k
                ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111315] dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {feedback}
        </p>
      )}

      {activeSubTab === 'overview' && parsedPeriodization && (
        <div className="space-y-4 text-xs">
          {adaptationResult?.mesocycle && (
            <div className="p-3.5 rounded-2xl border border-[#F04E23]/30 bg-[#F04E23]/[0.06] flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="font-bold text-[#F04E23]">
                  Mesociclo actual: {adaptationResult.mesocycle.phaseLabel} ({adaptationResult.mesocycle.sessionsCompleted} sesiones · {adaptationResult.mesocycle.plannedWeeklyDays} d/sem)
                </p>
                <p className="text-zinc-700 dark:text-zinc-300">
                  {adaptationResult.mesocycle.summary}
                </p>
              </div>
              <div className="flex items-center gap-2 font-mono-num shrink-0">
                {adaptationResult.mesocycle.adherencePct !== null && (
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--alba-surface)] border border-[var(--alba-hairline)] font-bold">
                    Adherencia 14d: {adaptationResult.mesocycle.adherencePct}%
                  </span>
                )}
                {adaptationResult.mesocycle.averageRpe !== null && (
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--alba-surface)] border border-[var(--alba-hairline)] font-bold">
                    RPE medio: {adaptationResult.mesocycle.averageRpe}
                  </span>
                )}
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 space-y-1.5">
              <p className="font-bold text-[var(--alba-ink)]">
                {parsedPeriodization.modelLabel} · {parsedPeriodization.durationWeeks} semanas
              </p>
              <p className="text-zinc-600 dark:text-zinc-400">{parsedPeriodization.macrocycleLabel}</p>
              <p className="text-zinc-600 dark:text-zinc-400">
                <strong className="text-[#111315] dark:text-zinc-200">Microciclo:</strong>{' '}
                {parsedPeriodization.microcycleStructure}
              </p>
              <p className="text-zinc-600 dark:text-zinc-400">
                <strong className="text-[#111315] dark:text-zinc-200">Objetivo del bloque:</strong>{' '}
                {parsedPeriodization.blockGoal}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 space-y-1.5">
              <p className="text-zinc-600 dark:text-zinc-400">
                <strong className="text-[#111315] dark:text-zinc-200">Intensidad:</strong>{' '}
                {parsedPeriodization.intensityDistribution}
              </p>
              <p className="text-zinc-600 dark:text-zinc-400">
                <strong className="text-[#111315] dark:text-zinc-200">Volumen:</strong>{' '}
                {parsedPeriodization.volumeDistribution}
              </p>
              <p className="text-zinc-600 dark:text-zinc-400">
                <strong className="text-[#111315] dark:text-zinc-200">Progresión:</strong>{' '}
                {parsedPeriodization.plannedProgression}
              </p>
              <p className="text-zinc-600 dark:text-zinc-400">
                <strong className="text-[#111315] dark:text-zinc-200">Descarga y evaluación:</strong>{' '}
                {parsedPeriodization.deloadCriteria} · {parsedPeriodization.evaluationCriteria}
              </p>
            </div>
          </div>

          {(activeProgram.aiExplanation || parsedSummary.deterministicExplanation) && (
            <div className="p-4 rounded-2xl border border-[var(--alba-hairline)] space-y-1.5">
              <p className="font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#F04E23]" />
                Fundamento de selección y dosificación
              </p>
              <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                {activeProgram.aiExplanation || parsedSummary.deterministicExplanation}
              </p>
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'sessions' && (
        <div className="space-y-3">
          {programRoutines.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No se encontraron rutinas vinculadas activas para este programa.
            </p>
          ) : (
            programRoutines.map((rt) => (
              <div
                key={rt.id}
                className="p-4 rounded-2xl border border-[var(--alba-hairline)] space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--alba-ink)]">{rt.title}</h3>
                    {rt.sessionPurpose && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{rt.sessionPurpose}</p>
                    )}
                  </div>
                  <span className="text-xs font-mono-num text-zinc-500">
                    {rt.scheduledDays.join(', ').toUpperCase()} · {rt.estimatedMinutes} min
                  </span>
                </div>

                <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {rt.exercises.map((ex) => {
                    const rowKey = `${rt.id}:${ex.id}`;
                    const expanded = expandedExerciseKey === rowKey;
                    const cap = ex.targetCapability || 'Desarrollo técnico/estructural';
                    const reason =
                      ex.selectionReason || 'Seleccionado por coherencia con tu disciplina, equipo y tolerancia articular.';
                    return (
                      <li key={ex.id} className="py-2.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111315] dark:text-zinc-100">
                              {ex.name}
                            </p>
                            <p className="text-xs font-mono-num text-zinc-500">
                              {ex.sets}×{ex.reps}
                              {ex.weightKg > 0 ? ` · ${ex.weightKg}kg` : ''}
                              {` · ${ex.restSeconds}s desc.`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setExpandedExerciseKey(expanded ? null : rowKey)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1"
                            >
                              <Info className="w-3.5 h-3.5 text-[#F04E23]" />
                              ¿Por qué?
                            </button>
                            <button
                              type="button"
                              onClick={() => setSubstitutingTarget({ routine: rt, exercise: ex })}
                              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              Sustituir
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <p className="text-xs text-zinc-600 dark:text-zinc-400 bg-[var(--alba-surface-subtle)] rounded-xl p-2.5">
                            <strong>Capacidad:</strong> {cap}. <strong>Criterio:</strong> {reason}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}

          {substitutingTarget && (
            <div className="p-4 rounded-2xl border border-[#F04E23]/40 bg-[#F04E23]/[0.06] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--alba-ink)]">
                  Alternativas seguras para "{substitutingTarget.exercise.name}"
                </p>
                <button
                  type="button"
                  onClick={() => setSubstitutingTarget(null)}
                  className="text-xs font-semibold text-zinc-500 hover:underline"
                >
                  Cerrar
                </button>
              </div>
              {substituteCandidates.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No encontramos más variantes compatibles con tus restricciones actuales.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {substituteCandidates.map((cand) => (
                    <button
                      key={cand.id}
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void handleSubstituteExercise(
                          cand.name,
                          cand.targetCapability,
                          cand.defaultRestSeconds
                        )
                      }
                      className="text-left p-2.5 rounded-xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] hover:border-[#F04E23] transition-colors"
                    >
                      <p className="text-xs font-semibold text-[var(--alba-ink)]">
                        {cand.name}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {cand.movementPattern} · {cand.muscleGroup}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'adaptation' && adaptationResult && (
        <div className="space-y-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[var(--alba-ink)] flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#F04E23]" />
                Registros válidos analizados: {adaptationResult.analyzedSessionsCount} sesiones ·{' '}
                {adaptationResult.analyzedLiftLogsCount} cargas/marcas
                {adaptationResult.mesocycle ? ` · Fase ${adaptationResult.mesocycle.phaseLabel}` : ''}
              </p>
              <button
                type="button"
                disabled={evaluatingHybridAdapt}
                onClick={() => void handleEvaluateHybridAdaptation()}
                className="min-h-[38px] px-3 rounded-xl border border-[#F04E23]/40 text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5 hover:bg-[#F04E23]/10 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {evaluatingHybridAdapt ? 'Evaluando con Gemini...' : 'Evaluar con Gemini + Motor'}
              </button>
            </div>
            <p className="text-zinc-600 dark:text-zinc-400">{adaptationResult.honestyNotice}</p>
          </div>

          {hybridAdaptResult && (
            <div
              className={`p-4 rounded-2xl border space-y-2 ${
                hybridAdaptResult.justified && hybridAdaptResult.validatedProposal
                  ? 'border-[#F04E23]/40 bg-[#F04E23]/[0.07]'
                  : 'border-emerald-500/30 bg-emerald-500/[0.06]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm font-bold text-[var(--alba-ink)]">
                  {hybridAdaptResult.justified
                    ? 'Ajuste justificado por Alba Intelligence'
                    : 'Plan estable · No se justifica modificar el programa'}
                </p>
                <span className="font-mono-num text-xs text-zinc-500">
                  {hybridAdaptResult.sourceMode === 'gemini_hybrid' ? 'Gemini Híbrido' : 'Motor Local'} · Fase {hybridAdaptResult.targetPhase}
                </span>
              </div>
              {hybridAdaptResult.sourceMode === 'local_deterministic' && (
                <p className="rounded-lg border border-amber-500/35 bg-amber-500/[0.08] px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-200">
                  {hybridAdaptResult.honestNotice}
                </p>
              )}
              <p className="text-zinc-700 dark:text-zinc-300">{hybridAdaptResult.assistantMessage}</p>
              <p className="text-zinc-600 dark:text-zinc-400">{hybridAdaptResult.rationale}</p>
              {hybridAdaptResult.evidenceDetails.length > 0 && (
                <p className="text-xs text-zinc-500">
                  Evidencia: {hybridAdaptResult.evidenceDetails.map((e) => `${e.authors} (${e.year})`).join(' · ')}
                </p>
              )}
              {hybridAdaptResult.justified && hybridAdaptResult.validatedProposal && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleConfirmProposal(hybridAdaptResult.validatedProposal!)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017] disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Confirmar ajuste IA (v{activeProgram.currentVersion + 1})
                </button>
              )}
            </div>
          )}

          {adaptationResult.signals.length > 0 && (
            <div className="space-y-2">
              {adaptationResult.signals.map((sig, idx) => (
                <div
                  key={`${sig.type}-${idx}`}
                  className="p-3 rounded-xl border border-[var(--alba-hairline)] space-y-0.5"
                >
                  <p className="font-bold text-[var(--alba-ink)]">{sig.title}</p>
                  <p className="text-zinc-600 dark:text-zinc-400">{sig.detail}</p>
                  <p className="text-xs font-mono-num text-zinc-500">{sig.evidenceSummary}</p>
                </div>
              ))}
            </div>
          )}

          {adaptationResult.proposal ? (
            <div className="p-4 rounded-2xl border border-[#F04E23]/40 bg-[#F04E23]/[0.07] space-y-2.5">
              <p className="font-display text-sm font-bold text-[var(--alba-ink)]">
                Propuesta de ajuste: {adaptationResult.proposal.title}
              </p>
              <p className="text-zinc-700 dark:text-zinc-300">{adaptationResult.proposal.rationale}</p>
              <p className="font-semibold text-zinc-700 dark:text-zinc-200">
                Cambios propuestos: {adaptationResult.proposal.proposedChangesSummary}
              </p>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleConfirmProposal(adaptationResult.proposal!)}
                className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017] disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busyAction
                  ? 'Guardando nueva versión...'
                  : `Confirmar y crear v${activeProgram.currentVersion + 1}`}
              </button>
            </div>
          ) : (
            adaptationResult.hasSufficientData && (
              <p className="text-zinc-600 dark:text-zinc-400">
                Tendencia estable sin señales que exijan cambio brusco en este momento. Mantén la progresión programada.
              </p>
            )
          )}
        </div>
      )}

      {activeSubTab === 'history' && (
        <div className="space-y-4 text-xs">
          <div className="space-y-2">
            <p className="font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#F04E23]" />
              Historial de versiones del programa
            </p>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] border border-[var(--alba-hairline)] rounded-2xl px-4">
              {parsedVersions.map((ver) => (
                <div key={ver.version} className="py-2.5 space-y-0.5">
                  <p className="font-bold text-[var(--alba-ink)] font-mono-num">
                    v{ver.version} · {ver.createdAtIso.slice(0, 10)} · Fase {ver.phase} ·{' '}
                    {ver.daysPerWeek}d/sem ({ver.sessionsCount} sesiones)
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    {ver.reason} — {ver.changesSummary}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {parsedSummary.evidenceUsed && parsedSummary.evidenceUsed.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold text-[var(--alba-ink)]">
                Base científica y criterio técnico utilizado
              </p>
              <div className="space-y-2">
                {parsedSummary.evidenceUsed.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl border border-[var(--alba-hairline)] space-y-1"
                  >
                    <p className="font-semibold text-[var(--alba-ink)]">
                      {ev.title} · {ev.authors} ({ev.year})
                    </p>
                    <p className="text-xs text-zinc-500">
                      Nivel: {ev.confidenceLevel.replace(/_/g, ' ')}
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-400">{ev.limitations}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
