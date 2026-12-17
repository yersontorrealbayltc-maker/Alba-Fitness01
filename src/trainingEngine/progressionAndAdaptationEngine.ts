import type { LiftLog, RoutinePhase, TrainingProgramRecord, WorkoutRoutine } from '../types.js';
import {
  getTodayKey,
  isCountableAttendanceLog,
  isCountableLiftLog,
} from '../utils/fitnessUtils.js';
import type {
  AdaptationAnalysisInput,
  AdaptationAnalysisResult,
  AdaptationProposal,
  AdaptationSignal,
  MesocyclePhaseId,
  MesocycleStatusSummary,
  PeriodizationPlan,
  ProgramVersionEntry,
} from './types.js';

export function evaluateMesocycleStatus(params: {
  program: TrainingProgramRecord;
  relevantAttendance: Array<{ dateKey: string }>;
  relevantLifts: LiftLog[];
  todayKey: string;
}): MesocycleStatusSummary {
  let parsedPeriod: Partial<PeriodizationPlan> | null = null;
  try {
    parsedPeriod = JSON.parse(params.program.periodizationJson) as Partial<PeriodizationPlan>;
  } catch {
    parsedPeriod = null;
  }

  const sessionsCompleted = params.relevantAttendance.length;
  const plannedWeeklyDays = Math.max(1, params.program.daysPerWeek || 3);
  const durationWeeks = Math.max(3, parsedPeriod?.durationWeeks || 6);

  // Adherence over last 14 days if enough history exists
  const cutoffDate = new Date(`${params.todayKey}T00:00:00Z`);
  cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 14);
  const cutoffKey = cutoffDate.toISOString().slice(0, 10);
  const sessionsLast14 = params.relevantAttendance.filter((a) => a.dateKey >= cutoffKey).length;
  const expected14 = plannedWeeklyDays * 2;
  const adherencePct =
    sessionsCompleted > 0
      ? Math.min(100, Math.round((sessionsLast14 / Math.max(1, expected14)) * 100))
      : null;

  const rpeValues = params.relevantLifts
    .slice(-12)
    .map((l) => l.rpe)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const averageRpe =
    rpeValues.length > 0
      ? Math.round((rpeValues.reduce((a, b) => a + b, 0) / rpeValues.length) * 10) / 10
      : null;

  let phase: MesocyclePhaseId = 'acumulacion';
  let phaseLabel = 'Acumulación';
  let summary =
    'Fase de acumulación progresiva: consolida volumen efectivo y técnica estable con RIR controlado.';

  const intensificacionThreshold = plannedWeeklyDays * Math.max(2, Math.floor(durationWeeks * 0.5));
  const picoThreshold = plannedWeeklyDays * Math.max(4, durationWeeks - 1);

  if (params.program.status === 'deload' || parsedPeriod?.mesocyclePhase === 'descarga') {
    phase = 'descarga';
    phaseLabel = 'Descarga';
    summary =
      'Fase de descarga activa: volumen reducido (~35%) para disipar fatiga acumulada sin perder adaptaciones.';
  } else if (parsedPeriod?.mesocyclePhase === 'pico' || sessionsCompleted >= picoThreshold) {
    phase = 'pico';
    phaseLabel = 'Pico';
    summary =
      'Fase de pico / realización: máxima especificidad y consolidación de marcas con control estricto de recuperación.';
  } else if (
    parsedPeriod?.mesocyclePhase === 'intensificacion' ||
    sessionsCompleted >= intensificacionThreshold ||
    (parsedPeriod?.mesocyclePhase === 'fuerza' && sessionsCompleted >= plannedWeeklyDays * 2)
  ) {
    phase = 'intensificacion';
    phaseLabel = 'Intensificación';
    summary =
      'Fase de intensificación: incrementa densidad, intensidad relativa y calidad técnica reduciendo volumen accesorio.';
  } else if (sessionsCompleted < Math.max(3, plannedWeeklyDays)) {
    phase = 'adaptacion';
    phaseLabel = 'Adaptación';
    summary =
      'Fase inicial de adaptación: tolerancia tendinosa, consolidación técnica y registro de líneas base reales.';
  }

  return {
    phase,
    phaseLabel,
    sessionsCompleted,
    plannedWeeklyDays,
    adherencePct,
    averageRpe,
    summary,
  };
}

function computeWorkingLoad(log: LiftLog): number {
  if (log.loadType === 'weighted_bodyweight') {
    return typeof log.addedLoadKg === 'number' ? log.addedLoadKg : log.weightKg || 0;
  }
  if (log.loadType === 'isometric') {
    return typeof log.durationSeconds === 'number' ? log.durationSeconds : 0;
  }
  return log.weightKg || 0;
}

function computePerformanceIndex(log: LiftLog): number {
  if (log.loadType === 'isometric') {
    return (log.durationSeconds || 0) * Math.max(1, log.sets || 1);
  }
  const load = computeWorkingLoad(log);
  const reps = Math.max(1, log.reps || 1);
  if (load > 0) {
    // Brzycki-like proxy e1RM
    return load * (1 + reps / 30);
  }
  // Bodyweight reps * sets
  return reps * Math.max(1, log.sets || 1);
}

/**
 * Analyzes real user session & lift logs across multi-session windows.
 * Never overreacts to a single isolated session; requires sustained trends (>=2-3 sessions).
 */
export function analyzeProgramAdaptation(
  input: AdaptationAnalysisInput
): AdaptationAnalysisResult {
  const todayKey = input.todayKey || getTodayKey();
  const programRoutineIds = new Set(
    input.routines.filter((r) => r.programId === input.program.id).map((r) => r.id)
  );
  const programExerciseNames = new Set(
    input.routines
      .filter((r) => r.programId === input.program.id || input.routines.length > 0)
      .flatMap((r) => r.exercises.map((e) => e.name.toLowerCase()))
  );

  const relevantAttendance = input.attendanceLogs
    .filter(isCountableAttendanceLog)
    .filter((a) => !a.routineId || programRoutineIds.size === 0 || programRoutineIds.has(a.routineId))
    .filter((a) => a.dateKey <= todayKey)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const relevantLifts = input.liftLogs
    .filter(isCountableLiftLog)
    .filter((l) => l.dateKey <= todayKey)
    .filter(
      (l) =>
        programExerciseNames.size === 0 ||
        programExerciseNames.has(l.exerciseName.toLowerCase())
    )
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const signals: AdaptationSignal[] = [];

  const mesocycle = evaluateMesocycleStatus({
    program: input.program,
    relevantAttendance,
    relevantLifts,
    todayKey,
  });

  if (relevantAttendance.length < 3 && relevantLifts.length < 3) {
    return {
      analyzedSessionsCount: relevantAttendance.length,
      analyzedLiftLogsCount: relevantLifts.length,
      hasSufficientData: false,
      signals: [],
      proposal: null,
      mesocycle,
      honestyNotice:
        'Se necesitan al menos 3 sesiones o registros de cargas/isometrías dentro del programa antes de proponer adaptaciones automáticas.',
    };
  }

  // 1. Group lifts by exercise to detect progression, plateau, or sustained drop
  const byExercise = new Map<string, LiftLog[]>();
  for (const log of relevantLifts) {
    const key = log.exerciseName.trim();
    const arr = byExercise.get(key) || [];
    arr.push(log);
    byExercise.set(key, arr);
  }

  let sustainedDropsCount = 0;
  let plateausCount = 0;
  let progressionsCount = 0;

  for (const [exerciseName, logs] of byExercise.entries()) {
    if (logs.length < 3) continue;
    const recent3 = logs.slice(-3);
    const p0 = computePerformanceIndex(recent3[0]);
    const p1 = computePerformanceIndex(recent3[1]);
    const p2 = computePerformanceIndex(recent3[2]);

    // Sustained drop across 2 consecutive sessions (>= 8% below baseline p0)
    if (p0 > 0 && p1 <= p0 * 0.92 && p2 <= p0 * 0.9) {
      sustainedDropsCount += 1;
      signals.push({
        type: 'sustained_drop',
        severity: 'action_recommended',
        title: `Caída sostenida en ${exerciseName}`,
        detail: `Dos sesiones consecutivas por debajo de tu marca base (${recent3[0].dateKey} -> ${recent3[2].dateKey}). No se activa por 1 solo mal día.`,
        evidenceSummary: `Índice ${p0.toFixed(1)} -> ${p1.toFixed(1)} -> ${p2.toFixed(1)}`,
        exerciseName,
      });
    } else if (
      // Plateau: >= 3 sessions with variance < 2.5% and RPE >= 8.5
      p0 > 0 &&
      Math.abs(p1 - p0) / p0 < 0.025 &&
      Math.abs(p2 - p0) / p0 < 0.025 &&
      ((recent3[2].rpe || 8) >= 8.5)
    ) {
      plateausCount += 1;
      signals.push({
        type: 'plateau_detected',
        severity: 'warning',
        title: `Estancamiento en ${exerciseName}`,
        detail: `Tres registros consecutivos sin mejora de carga, repeticiones o segundos con RPE alto (${recent3[2].rpe || 8.5}).`,
        evidenceSummary: `3 registros estables (${recent3[0].dateKey} a ${recent3[2].dateKey})`,
        exerciseName,
      });
    } else if (p2 > p0 * 1.04 && (recent3[2].rpe || 7.5) <= 8) {
      progressionsCount += 1;
      signals.push({
        type: 'progression_ready',
        severity: 'info',
        title: `Progresión confirmada en ${exerciseName}`,
        detail: `Rendimiento ascendente manteniendo margen técnico (RPE <= 8). Listo para microprogresión.`,
        evidenceSummary: `Índice ${p0.toFixed(1)} -> ${p2.toFixed(1)}`,
        exerciseName,
      });
    }
  }

  // 2. Check consecutive fatigued post-workout feelings (>= 2 in last 3)
  const last3Attendance = relevantAttendance.slice(-3);
  const fatiguedCount = last3Attendance.filter((a) => a.feeling === 'fatigado').length;
  if (fatiguedCount >= 2) {
    signals.push({
      type: 'overload_risk',
      severity: 'action_recommended',
      title: 'Fatiga acumulada reportada en sesiones recientes',
      detail: `${fatiguedCount} de tus últimas ${last3Attendance.length} sesiones fueron registradas como "fatigado".`,
      evidenceSummary: last3Attendance.map((a) => `${a.dateKey}: ${a.feeling || 'sin etiqueta'}`).join(' · '),
    });
  }

  // 3. Adherence check over last 14 days
  const recent14Cutoff = new Date(`${todayKey}T00:00:00Z`);
  recent14Cutoff.setUTCDate(recent14Cutoff.getUTCDate() - 14);
  const cutoffKey = recent14Cutoff.toISOString().slice(0, 10);
  const sessionsLast14 = relevantAttendance.filter((a) => a.dateKey >= cutoffKey).length;
  const expected14 = Math.max(2, input.program.daysPerWeek * 2);
  if (relevantAttendance.length >= 4 && sessionsLast14 < expected14 * 0.55) {
    signals.push({
      type: 'low_adherence',
      severity: 'warning',
      title: 'Adherencia por debajo del plan semanal',
      detail: `Ejecutaste ${sessionsLast14} sesiones en 14 días frente a ${expected14} planificadas (${input.program.daysPerWeek}d/sem).`,
      evidenceSummary: `Cumplimiento 14d: ${Math.round((sessionsLast14 / expected14) * 100)}%`,
    });
  }

  // 4. Construct concrete user-confirmed proposal
  let proposal: AdaptationProposal | null = null;
  if (sustainedDropsCount > 0 || fatiguedCount >= 2) {
    proposal = {
      id: `prop-deload-${Date.now().toString(36)}`,
      kind: 'deload',
      title: 'Aplicar semana de descarga y ajuste de volumen (-35%)',
      rationale:
        'Detectamos caída sostenida en >=2 sesiones consecutivas o fatiga acumulada repetida. Una descarga controlada permite recuperar tejido y sistema nervioso.',
      requiresUserConfirmation: true,
      proposedChangesSummary:
        'Reduce series por ejercicio ~35%, baja RPE objetivo a 6.5 y cambia el estado del programa a Descarga durante 1 semana.',
      signals,
    };
  } else if (plateausCount > 0) {
    proposal = {
      id: `prop-plateau-${Date.now().toString(36)}`,
      kind: 'reduce_volume',
      title: 'Romper meseta: ajustar volumen accesorio y variar rango de repeticiones',
      rationale:
        'El estancamiento tras 3 sesiones con esfuerzo alto suele responder mejor a recortar volumen residual (-1 serie) y ondular estímulo.',
      requiresUserConfirmation: true,
      proposedChangesSummary:
        'Ajusta -1 serie en ejercicios auxiliares y rota el enfoque del mesociclo creando la nueva versión del programa.',
      signals,
    };
  } else if (progressionsCount > 0 && signals.every((s) => s.severity === 'info')) {
    proposal = {
      id: `prop-progress-${Date.now().toString(36)}`,
      kind: 'progress_load',
      title: 'Subir progresión planificada (+2.5% carga o +2s isométricos)',
      rationale:
        'Tus marcas muestran adaptación positiva consistente sin sobrecarga ni fatiga excesiva.',
      requiresUserConfirmation: true,
      proposedChangesSummary:
        'Incrementa ligeramente carga/tiempo objetivo en tus ejercicios principales registrando una nueva versión.',
      signals,
    };
  }

  return {
    analyzedSessionsCount: relevantAttendance.length,
    analyzedLiftLogsCount: relevantLifts.length,
    hasSufficientData: true,
    signals,
    proposal,
    mesocycle,
    honestyNotice:
      'Análisis calculado exclusivamente sobre tus registros reales guardados en bitácora y asistencia.',
  };
}

/**
 * Produces updated routines & next version record ONLY after explicit user confirmation.
 */
export function applyConfirmedProgramAdaptation(params: {
  program: TrainingProgramRecord;
  routines: WorkoutRoutine[];
  proposal: AdaptationProposal;
}): {
  updatedRoutines: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>;
  nextVersion: ProgramVersionEntry;
  nextStatus: TrainingProgramRecord['status'];
} {
  const existingVersions: ProgramVersionEntry[] = (() => {
    try {
      const parsed = JSON.parse(params.program.versionsJson);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  })();

  const targetRoutines = params.routines.filter(
    (r) => r.programId === params.program.id
  );

  const resolvedNextPhase: RoutinePhase =
    params.proposal.kind === 'deload'
      ? 'descarga'
      : params.proposal.targetPhase ||
        (params.proposal.kind === 'progress_load'
          ? 'intensificacion'
          : targetRoutines[0]?.phaseLabel && targetRoutines[0].phaseLabel !== 'descarga'
          ? targetRoutines[0].phaseLabel
          : 'acumulacion');

  const updatedRoutines: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>> =
    targetRoutines.map((routine) => {
      const exercises = routine.exercises.map((ex, idx) => {
        if (params.proposal.kind === 'deload') {
          return {
            ...ex,
            sets: Math.max(1, Math.round(ex.sets * 0.65)),
            targetRpe: 6.5,
            targetRir: 3,
          };
        }
        if (params.proposal.kind === 'reduce_volume') {
          return {
            ...ex,
            sets: idx >= 2 ? Math.max(1, ex.sets - 1) : ex.sets,
          };
        }
        if (params.proposal.kind === 'progress_load') {
          if (ex.loadType === 'isometric' && ex.holdSeconds) {
            const nextHold = Math.min(600, ex.holdSeconds + 2);
            return { ...ex, holdSeconds: nextHold, reps: `${nextHold}s` };
          }
          if (ex.loadType === 'weighted_bodyweight' && typeof ex.addedLoadKg === 'number') {
            const nextAdded = Math.round((ex.addedLoadKg + 2.5) * 10) / 10;
            return { ...ex, addedLoadKg: nextAdded, weightKg: nextAdded };
          }
          if (ex.loadType === 'external_load' && ex.weightKg > 0) {
            const nextWeight = Math.round((ex.weightKg * 1.025) / 0.5) * 0.5;
            return { ...ex, weightKg: nextWeight };
          }
        }
        return ex;
      });

      return {
        id: routine.id,
        userId: routine.userId,
        title: routine.title,
        focus: routine.focus,
        discipline: routine.discipline,
        phaseLabel: resolvedNextPhase,
        scheduledDays: routine.scheduledDays,
        estimatedMinutes:
          params.proposal.kind === 'deload'
            ? Math.max(20, Math.round(routine.estimatedMinutes * 0.75))
            : routine.estimatedMinutes,
        ...(routine.intervals ? { intervals: routine.intervals } : {}),
        exercises,
        assignedByCoach: routine.assignedByCoach,
        programId: routine.programId,
        sessionRole: routine.sessionRole,
        sessionPurpose: routine.sessionPurpose,
      };
    });

  const nextVersionNumber = (params.program.currentVersion || existingVersions.length || 1) + 1;
  const nextStatus: TrainingProgramRecord['status'] =
    params.proposal.kind === 'deload' ? 'deload' : 'active';

  const nextVersion: ProgramVersionEntry = {
    version: nextVersionNumber,
    createdAtIso: new Date().toISOString(),
    reason: params.proposal.title,
    changesSummary: params.proposal.proposedChangesSummary,
    daysPerWeek: params.program.daysPerWeek,
    phase: resolvedNextPhase,
    sessionsCount: updatedRoutines.length,
  };

  return {
    updatedRoutines,
    nextVersion,
    nextStatus,
  };
}
