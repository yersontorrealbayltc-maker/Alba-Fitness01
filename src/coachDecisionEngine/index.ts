import type {
  AlbaCoachMemory,
  AttendanceLog,
  FitnessGoal,
  LiftLog,
  RoutinePhase,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types.js';
import {
  analyzeAthleteLongitudinalProgress,
  type AthleteLongitudinalAnalysis,
  type ConfidenceTier,
  type ExerciseLongitudinalSnapshot,
} from '../progressEngine/index.js';
import { analyzeExerciseBiomechanics } from '../biomechanicsEngine/index.js';
import { getExerciseAnatomicalMap } from '../anatomyEngine/index.js';
import { findProgressionLadder, PROGRESSION_LADDERS } from './progressionLadders.js';
import {
  buildCanonicalAthleteTruth,
  DEFAULT_MUSCLE_PARTICIPATION_COEFFICIENTS,
  type CanonicalAthleteTruth,
  type MuscleParticipationCoefficients,
} from './canonicalAthleteTruth.js';
import {
  buildMicrocycleCalendar,
  evaluateMissedSessionReschedule,
  type CalendarInstanceOverride,
  type MicrocycleCalendarSnapshot,
  type MissedSessionReason,
  type MissedSessionReschedulePlan,
} from './calendarRescheduler.js';

export { findProgressionLadder, PROGRESSION_LADDERS };
export * from './canonicalAthleteTruth.js';
export * from './calendarRescheduler.js';

export const COACH_DECISION_ENGINE_VERSION = '2.1.0';

export type CoachDecisionAction =
  | 'maintain_load'
  | 'increase_load'
  | 'increase_reps'
  | 'increase_sets'
  | 'reduce_sets'
  | 'reduce_intensity'
  | 'schedule_deload'
  | 'adjust_frequency'
  | 'advance_progression'
  | 'regress_progression'
  | 'swap_exercise_variant'
  | 'adjust_rest_time'
  | 'change_training_phase'
  | 'reschedule_missed_session'
  | 'pause_for_safety_review';

export const COACH_ACTION_LABELS: Record<CoachDecisionAction, string> = {
  maintain_load: 'Mantener carga actual',
  increase_load: 'Incrementar carga',
  increase_reps: 'Incrementar repeticiones',
  increase_sets: 'Incrementar series',
  reduce_sets: 'Reducir volumen (series)',
  reduce_intensity: 'Reducir intensidad',
  schedule_deload: 'Programar semana de descarga',
  adjust_frequency: 'Ajustar frecuencia semanal',
  advance_progression: 'Avanzar progresión técnica',
  regress_progression: 'Regresar a progresión previa',
  swap_exercise_variant: 'Cambiar variante biomecánica',
  adjust_rest_time: 'Ajustar descanso entre series',
  change_training_phase: 'Transicionar fase del ciclo',
  reschedule_missed_session: 'Replanificar microciclo por sesión omitida',
  pause_for_safety_review: 'Pausa de seguridad y revisión',
};

export type AutonomyTier = 'low_risk_auto' | 'requires_confirmation' | 'safety_stop';

export interface CoachDecisionRecord {
  id: string;
  timestampIso: string;
  engineVersion: string;
  action: CoachDecisionAction;
  actionLabel: string;
  autonomyTier: AutonomyTier;
  targetExercise?: string;
  analyzedData: string;
  historyUsed: string;
  missingData: string[];
  ruleApplied: string;
  justification: string;
  expectedImpact: string;
  safetyConditions: string[];
  programVersion: number;
  confidence: ConfidenceTier;
  proposedChange: string;
  followUpResult: 'pendiente_evaluacion';
  supersededByConflict?: string;
}

export interface ConflictResolutionEntry {
  winnerDecisionId: string;
  winnerAction: CoachDecisionAction;
  suppressedDecisionId: string;
  suppressedAction: CoachDecisionAction;
  reason: string;
}

export interface PeriodizationDirective {
  currentPhase: RoutinePhase;
  recommendedPhase: RoutinePhase;
  phaseLabel: string;
  shouldTransition: boolean;
  transitionReason: string;
  targetRirBand: string;
  weeklyVolumeGuideline: string;
  nextMilestone: string;
}

export interface NextSessionGuidance {
  routineId?: string;
  instanceId?: string;
  dateKey: string;
  resolutionKind:
    | 'scheduled_today'
    | 'rescheduled_today'
    | 'completed_today'
    | 'rest_day'
    | 'no_program_scheduled';
  routineTitle: string;
  sessionObjective: string;
  readinessLabel: string;
  nextUpcomingLabel?: string;
  keyExercisesCues: Array<{
    exerciseName: string;
    targetChange: string;
    anatomicalFocus: string;
    biomechanicalCue: string;
  }>;
}

export interface AutonomousTrainingBrief {
  engineVersion: string;
  generatedAtIso: string;
  athleteGoal: FitnessGoal | null;
  canonicalTruth: CanonicalAthleteTruth;
  calendar: MicrocycleCalendarSnapshot;
  reschedulePlan: MissedSessionReschedulePlan;
  longitudinal: AthleteLongitudinalAnalysis;
  periodization: PeriodizationDirective;
  decisions: CoachDecisionRecord[];
  suppressedDecisions: CoachDecisionRecord[];
  conflictsResolved: ConflictResolutionEntry[];
  primaryRecommendation: CoachDecisionRecord;
  safetyAlerts: string[];
  missingData: string[];
  nextSession: NextSessionGuidance;
  nextProgressionMilestone: string;
}

const PHASE_LABELS: Record<RoutinePhase, string> = {
  adaptacion: 'Adaptación anatómica y técnica',
  acumulacion: 'Acumulación de volumen',
  intensificacion: 'Intensificación de fuerza',
  pico: 'Realización / Pico',
  descarga: 'Descarga controlada (Deload)',
  volumen: 'Volumen / Hipertrofia',
  fuerza: 'Fuerza máxima',
  mantenimiento: 'Mantenimiento',
};

const PROGRESSION_ACTIONS = new Set<CoachDecisionAction>([
  'increase_load',
  'increase_reps',
  'increase_sets',
  'advance_progression',
]);

const RECOVERY_OVERRIDE_ACTIONS = new Set<CoachDecisionAction>([
  'schedule_deload',
  'reduce_sets',
  'reduce_intensity',
  'regress_progression',
]);

/**
 * Formal conflict resolver across all autonomous coaching engines.
 * Guarantee: Safety stops ALWAYS override progression; global fatigue/deload ALWAYS overrides
 * progression/overload; exercise-specific recovery overrides exercise-specific progression.
 */
export function resolveDecisionConflicts(decisions: CoachDecisionRecord[]): {
  resolvedDecisions: CoachDecisionRecord[];
  suppressedDecisions: CoachDecisionRecord[];
  conflictsResolved: ConflictResolutionEntry[];
} {
  const safetyStops = decisions.filter((d) => d.autonomyTier === 'safety_stop');
  const globalDeload = decisions.find((d) => d.action === 'schedule_deload');
  const exerciseRecovery = decisions.filter(
    (d) => d.targetExercise && RECOVERY_OVERRIDE_ACTIONS.has(d.action)
  );

  const resolvedDecisions: CoachDecisionRecord[] = [];
  const suppressedDecisions: CoachDecisionRecord[] = [];
  const conflictsResolved: ConflictResolutionEntry[] = [];

  for (const decision of decisions) {
    if (PROGRESSION_ACTIONS.has(decision.action)) {
      const globalSafety = safetyStops.find(
        (s) =>
          !s.targetExercise ||
          (decision.targetExercise &&
            s.targetExercise.toLowerCase() === decision.targetExercise.toLowerCase())
      );

      if (globalSafety) {
        const reason = `Conflicto resuelto por prioridad de seguridad: "${globalSafety.actionLabel}" anula "${decision.actionLabel}" (${decision.targetExercise || 'plan global'}).`;
        suppressedDecisions.push({
          ...decision,
          supersededByConflict: globalSafety.id,
        });
        conflictsResolved.push({
          winnerDecisionId: globalSafety.id,
          winnerAction: globalSafety.action,
          suppressedDecisionId: decision.id,
          suppressedAction: decision.action,
          reason,
        });
        continue;
      }

      if (globalDeload) {
        const reason = `Conflicto resuelto por prioridad de recuperación: la descarga global ("${globalDeload.actionLabel}") anula la progresión "${decision.actionLabel}" en ${decision.targetExercise || 'el microciclo'}.`;
        suppressedDecisions.push({
          ...decision,
          supersededByConflict: globalDeload.id,
        });
        conflictsResolved.push({
          winnerDecisionId: globalDeload.id,
          winnerAction: globalDeload.action,
          suppressedDecisionId: decision.id,
          suppressedAction: decision.action,
          reason,
        });
        continue;
      }

      if (decision.targetExercise) {
        const sameExRecovery = exerciseRecovery.find(
          (r) => r.targetExercise?.toLowerCase() === decision.targetExercise?.toLowerCase()
        );
        if (sameExRecovery) {
          const reason = `Conflicto resuelto para ${decision.targetExercise}: "${sameExRecovery.actionLabel}" prevalece sobre "${decision.actionLabel}".`;
          suppressedDecisions.push({
            ...decision,
            supersededByConflict: sameExRecovery.id,
          });
          conflictsResolved.push({
            winnerDecisionId: sameExRecovery.id,
            winnerAction: sameExRecovery.action,
            suppressedDecisionId: decision.id,
            suppressedAction: decision.action,
            reason,
          });
          continue;
        }
      }
    }

    resolvedDecisions.push(decision);
  }

  return { resolvedDecisions, suppressedDecisions, conflictsResolved };
}

function determinePeriodizationDirective(
  analysis: AthleteLongitudinalAnalysis,
  goal: FitnessGoal | null,
  routines: WorkoutRoutine[],
  activeProgram?: TrainingProgramRecord | null
): PeriodizationDirective {
  let programPhaseFromJson: RoutinePhase | undefined;
  if (activeProgram?.periodizationJson) {
    try {
      const parsed = JSON.parse(activeProgram.periodizationJson) as { currentPhase?: RoutinePhase };
      if (parsed && typeof parsed.currentPhase === 'string') {
        programPhaseFromJson = parsed.currentPhase;
      }
    } catch {
      programPhaseFromJson = undefined;
    }
  }
  const existingPhase = (routines.find((r) => r.phaseLabel)?.phaseLabel ||
    programPhaseFromJson) as RoutinePhase | undefined;
  const sessions8w = analysis.window8Weeks.sessionsCount;
  const fatiguePct = analysis.window8Weeks.fatigueRatioPct;
  const acwr = analysis.acwr.ratio;

  let currentPhase: RoutinePhase = existingPhase || (sessions8w < 6 ? 'adaptacion' : 'acumulacion');
  let recommendedPhase: RoutinePhase = currentPhase;
  let transitionReason =
    'Mantener la fase actual mientras la tolerancia y adaptación sean estables.';

  if (
    analysis.overallState === 'accumulated_fatigue' ||
    analysis.overallState === 'insufficient_recovery' ||
    (fatiguePct >= 45 && sessions8w >= 4)
  ) {
    recommendedPhase = 'descarga';
    transitionReason = `Señales de fatiga acumulada (${fatiguePct}% sesiones fatigadas${acwr ? `, ACWR ${acwr}` : ''}): conviene 1 semana de descarga (-35–45% volumen manteniendo técnica) para disipar fatiga y supercompensar.`;
  } else if (sessions8w < 4) {
    currentPhase = 'adaptacion';
    recommendedPhase = 'adaptacion';
    transitionReason =
      'Historial inicial (< 4 sesiones en 8 semanas): priorizar adaptación anatómica, técnica estable y consistencia semanal antes de intensificar.';
  } else if (analysis.overallState === 'low_adherence' && analysis.window8Weeks.adherencePct !== null) {
    recommendedPhase = 'mantenimiento';
    transitionReason = `Adherencia reciente baja (${analysis.window8Weeks.adherencePct}%): simplificar a bloque de mantenimiento/adherencia sostenible para reconstruir hábito sin sobrepasar recuperación.`;
  } else if (analysis.overallState === 'plateau' && currentPhase === 'acumulacion') {
    recommendedPhase =
      goal === 'strength' ? 'intensificacion' : goal === 'hypertrophy' ? 'volumen' : 'acumulacion';
    transitionReason =
      goal === 'strength'
        ? 'Estancamiento tras fase de acumulación: transicionar a intensificación (rangos 3–5 reps, mayor especificidad neural).'
        : goal === null
          ? 'Estancamiento observado en acumulación: define tu objetivo principal en tu perfil para elegir entre intensificación de fuerza o rotación de volumen.'
          : 'Estancamiento en acumulación: rotar estímulo con nuevo bloque estructurado o micro-descarga previa.';
  } else if (analysis.overallState === 'real_progression') {
    recommendedPhase =
      goal === 'strength' && sessions8w >= 12
        ? 'intensificacion'
        : currentPhase === 'descarga'
          ? 'acumulacion'
          : currentPhase;
    transitionReason =
      'Progresión real activa con fatiga controlada: continuar construyendo sobre el estímulo actual sin cambios bruscos.';
  }

  const targetRirBand =
    recommendedPhase === 'descarga'
      ? 'RIR 3–4 (técnica limpia, lejos del fallo)'
      : recommendedPhase === 'intensificacion' || recommendedPhase === 'fuerza'
        ? 'RIR 1–2 en básicos (descansos 3–4 min)'
        : recommendedPhase === 'adaptacion'
          ? 'RIR 2–3 priorizando control motor'
          : 'RIR 1–2 en series efectivas';

  const weeklyVolumeGuideline =
    recommendedPhase === 'descarga'
      ? 'Reducir 35–45% las series semanales manteniendo ~85–90% del peso habitual.'
      : recommendedPhase === 'intensificacion'
        ? '8–12 series efectivas estimadas/grupo con mayor intensidad relativa.'
        : '10–16 series efectivas estimadas/grupo repartidas en 2 frecuencias (referencia práctica, no medida directa de hipertrofia).';

  const nextMilestone =
    recommendedPhase === 'descarga'
      ? 'Completar 5–7 días de descarga y retomar acumulación con frescura.'
      : recommendedPhase === 'adaptacion'
        ? 'Alcanzar 3 semanas seguidas con ≥80% de adherencia y registros completos.'
        : 'Consolidar 2 sesiones consecutivas en tope de repeticiones para habilitar subida de carga.';

  return {
    currentPhase,
    recommendedPhase,
    phaseLabel: PHASE_LABELS[recommendedPhase],
    shouldTransition: recommendedPhase !== currentPhase,
    transitionReason,
    targetRirBand,
    weeklyVolumeGuideline,
    nextMilestone,
  };
}

function buildExerciseDecision(
  ex: ExerciseLongitudinalSnapshot,
  nowIso: string,
  hasAcutePainForEx: boolean,
  programVersion: number,
  missingData: string[]
): CoachDecisionRecord {
  const baseMeta = {
    engineVersion: COACH_DECISION_ENGINE_VERSION,
    programVersion,
    missingData,
    followUpResult: 'pendiente_evaluacion' as const,
  };

  if (hasAcutePainForEx) {
    return {
      ...baseMeta,
      id: `dec_safety_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
      timestampIso: nowIso,
      action: 'pause_for_safety_review',
      actionLabel: COACH_ACTION_LABELS.pause_for_safety_review,
      autonomyTier: 'safety_stop',
      targetExercise: ex.exerciseName,
      analyzedData: `Nota de dolor agudo registrada en ${ex.exerciseName}.`,
      historyUsed: `${ex.sessionsCount} sesiones (${ex.firstObservedDate} a ${ex.lastObservedDate}).`,
      ruleApplied: 'RULE_SAFETY_ACUTE_PAIN_STOP',
      justification:
        'Se detectó un reporte de dolor agudo o pinchazo. Alba nunca diagnostica lesiones ni fuerza cargas sobre dolor agudo: la prioridad absoluta es detener el gesto doloroso y consultar con un profesional sanitario.',
      expectedImpact: 'Prevenir agravamiento tisular y habilitar recuperación segura.',
      safetyConditions: [
        'No reintroducir carga sobre dolor agudo.',
        'Derivar a valoración médica o fisioterapéutica si persiste.',
      ],
      confidence: 'alta',
      proposedChange: `Suspender temporalmente ${ex.exerciseName}, evitar rangos dolorosos y valorar evaluación clínica antes de reintroducir carga.`,
    };
  }

  const isIsometric = ex.observedLatestHoldSeconds > 0 && ex.observedLatestWeightKg === 0;
  const ladder = findProgressionLadder(ex.exerciseName);

  if (ex.state === 'isolated_dip') {
    return {
      ...baseMeta,
      id: `dec_isolated_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
      timestampIso: nowIso,
      action: 'maintain_load',
      actionLabel: COACH_ACTION_LABELS.maintain_load,
      autonomyTier: 'low_risk_auto',
      targetExercise: ex.exerciseName,
      analyzedData: `Caída puntual solo en la última sesión (${ex.observedLatestWeightKg} kg × ${ex.observedLatestReps}); historial previo estable.`,
      historyUsed: `${ex.sessionsCount} sesiones longitudinales.`,
      ruleApplied: 'RULE_NO_PUNISH_SINGLE_BAD_SESSION',
      justification:
        'Una sola sesión por debajo de lo habitual suele deberse a sueño, estrés o fatiga transitoria. Mantener el plan evita recortes prematuros.',
      expectedImpact: 'Estabilidad técnica y confirmación de tendencia real en la siguiente sesión.',
      safetyConditions: ['Reevaluar inmediatamente si aparece una segunda caída consecutiva.'],
      confidence: ex.confidence,
      proposedChange: `Repetir exactamente ${ex.observedLatestWeightKg > 0 ? `${ex.observedLatestWeightKg} kg` : 'la variante actual'} en la próxima sesión y reevaluar.`,
    };
  }

  if (ex.state === 'insufficient_recovery' || ex.state === 'sustained_decline') {
    return {
      ...baseMeta,
      id: `dec_recover_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
      timestampIso: nowIso,
      action: ex.state === 'insufficient_recovery' ? 'reduce_sets' : 'reduce_intensity',
      actionLabel:
        ex.state === 'insufficient_recovery'
          ? COACH_ACTION_LABELS.reduce_sets
          : COACH_ACTION_LABELS.reduce_intensity,
      autonomyTier: 'requires_confirmation',
      targetExercise: ex.exerciseName,
      analyzedData: `Descenso sostenido en 2+ sesiones (1RM reciente ${ex.observedRecent1RM} kg vs pico ${ex.observedBest1RM} kg, RPE medio ${ex.observedAverageRpe ?? 'N/D'}).`,
      historyUsed: `${ex.sessionsCount} sesiones (${ex.firstObservedDate}–${ex.lastObservedDate}).`,
      ruleApplied: 'RULE_SUSTAINED_DECLINE_LOAD_MANAGEMENT',
      justification: ex.explanation,
      expectedImpact: 'Reducir fatiga local acumulada y recuperar velocidad técnica en 7–10 días.',
      safetyConditions: [
        'Requiere confirmación del atleta antes de modificar el plan.',
        'Suspender si se acompaña de dolor articular.',
      ],
      confidence: ex.confidence,
      proposedChange:
        ex.state === 'insufficient_recovery'
          ? `Reducir 1–2 series en ${ex.exerciseName} durante 1 semana dejando RIR 2–3.`
          : `Ajustar intensidad -5% a -7.5% en ${ex.exerciseName} para recuperar velocidad técnica y calidad.`,
    };
  }

  if (ex.state === 'plateau') {
    return {
      ...baseMeta,
      id: `dec_plateau_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
      timestampIso: nowIso,
      action: 'swap_exercise_variant',
      actionLabel: COACH_ACTION_LABELS.swap_exercise_variant,
      autonomyTier: 'requires_confirmation',
      targetExercise: ex.exerciseName,
      analyzedData: `Estancamiento verificado en ${ex.sessionsCount} sesiones (variación <2.2%, pendiente ${ex.regressionSlopePerSession}).`,
      historyUsed: `${ex.sessionsCount} sesiones (${ex.firstObservedDate}–${ex.lastObservedDate}).`,
      ruleApplied: 'RULE_PLATEAU_STIMULUS_ROTATION',
      justification:
        'Tras 3+ sesiones sin progreso neto pese a adherencia, conviene ajustar el rango de repeticiones, el descanso o introducir una variante biomecánica complementaria.',
      expectedImpact: 'Renovar estímulo mecánico y desbloquear adaptación en 3–4 semanas.',
      safetyConditions: ['Verificar tolerancia articular a la variante antes de cargar.'],
      confidence: ex.confidence,
      proposedChange: `Aumentar descanso +45 s o rotar a una variante biomecánica afín de ${ex.exerciseName} durante 3–4 semanas.`,
    };
  }

  if (ex.state === 'real_progression') {
    const lowRpeHeadroom = ex.observedAverageRpe === null || ex.observedAverageRpe <= 8.5;
    if (isIsometric && ladder) {
      return {
        ...baseMeta,
        id: `dec_prog_iso_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
        timestampIso: nowIso,
        action: 'advance_progression',
        actionLabel: COACH_ACTION_LABELS.advance_progression,
        autonomyTier: 'requires_confirmation',
        targetExercise: ex.exerciseName,
        analyzedData: `Progresión sostenida en isométrico (${ex.observedLatestHoldSeconds} s en última sesión).`,
        historyUsed: `${ex.sessionsCount} sesiones.`,
        ruleApplied: 'RULE_CALISTHENICS_ISOMETRIC_PROGRESSION',
        justification: ex.explanation,
        expectedImpact: 'Incremento controlado del brazo de palanca y fuerza isométrica.',
        safetyConditions: [
          'Solo avanzar con escápulas estables y sin molestia de codo/muñeca/hombro.',
        ],
        confidence: ex.confidence,
        proposedChange: `Consolidar 2 s extra por serie o probar el siguiente paso de "${ladder.title}" si la técnica es impecable.`,
      };
    }

    if (lowRpeHeadroom && ex.observedLatestWeightKg > 0 && ex.observedLatestReps >= 8) {
      const incrementKg = ex.observedLatestWeightKg >= 60 ? 2.5 : 1.25;
      return {
        ...baseMeta,
        id: `dec_inc_load_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
        timestampIso: nowIso,
        action: 'increase_load',
        actionLabel: COACH_ACTION_LABELS.increase_load,
        autonomyTier: 'low_risk_auto',
        targetExercise: ex.exerciseName,
        analyzedData: `${ex.observedLatestWeightKg} kg × ${ex.observedLatestReps} reps (+${ex.observedDeltaPct}% acumulado, RPE medio ${ex.observedAverageRpe ?? 'controlado'}).`,
        historyUsed: `${ex.sessionsCount} sesiones (${ex.firstObservedDate}–${ex.lastObservedDate}).`,
        ruleApplied: 'RULE_DOUBLE_PROGRESSION_MICROLOAD',
        justification:
          'Has demostrado progresión real y margen de esfuerzo controlado; corresponde micro-incremento conservador (+2.5% aprox.).',
        expectedImpact: 'Sobrecarga progresiva sostenible sin degradar la técnica.',
        safetyConditions: ['Mantener RIR 1–2 y técnica idéntica al peso previo.'],
        confidence: ex.confidence,
        proposedChange: `Subir +${incrementKg} kg (objetivo ${ex.observedLatestWeightKg + incrementKg} kg) manteniendo técnica limpia y RIR 1–2.`,
      };
    }

    return {
      ...baseMeta,
      id: `dec_inc_reps_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
      timestampIso: nowIso,
      action: 'increase_reps',
      actionLabel: COACH_ACTION_LABELS.increase_reps,
      autonomyTier: 'low_risk_auto',
      targetExercise: ex.exerciseName,
      analyzedData: `Progresión activa (+${ex.observedDeltaPct}%) en ${ex.observedLatestWeightKg} kg × ${ex.observedLatestReps}.`,
      historyUsed: `${ex.sessionsCount} sesiones.`,
      ruleApplied: 'RULE_DOUBLE_PROGRESSION_ADD_REP',
      justification:
        'Consolidar +1 repetición con la carga actual antes de subir peso protege técnica y tendones.',
      expectedImpact: 'Mayor densidad de trabajo efectivo antes de subir carga externa.',
      safetyConditions: ['Detener la serie si se degrada la velocidad o postura.'],
      confidence: ex.confidence,
      proposedChange: `Mantener ${ex.observedLatestWeightKg > 0 ? `${ex.observedLatestWeightKg} kg` : 'carga actual'} e intentar +1 repetición limpia en la primera serie efectiva.`,
    };
  }

  return {
    ...baseMeta,
    id: `dec_maintain_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
    timestampIso: nowIso,
    action: 'maintain_load',
    actionLabel: COACH_ACTION_LABELS.maintain_load,
    autonomyTier: 'low_risk_auto',
    targetExercise: ex.exerciseName,
    analyzedData: `${ex.sessionsCount} sesiones registradas (${ex.stateLabel}).`,
    historyUsed: `${ex.firstObservedDate} a ${ex.lastObservedDate}.`,
    ruleApplied: 'RULE_CONSOLIDATE_BEFORE_OVERLOAD',
    justification: ex.explanation,
    expectedImpact: 'Consolidación motora y recopilación de línea base fiable.',
    safetyConditions: ['Priorizar técnica constante y registro real de RPE/RIR.'],
    confidence: ex.confidence,
    proposedChange:
      ex.sessionsCount < 2
        ? `Registrar al menos 2 sesiones completas de ${ex.exerciseName} con RPE/RIR para habilitar progresión automática.`
        : `Mantener carga actual buscando mejor calidad técnica o +1 rep en la última serie.`,
  };
}

/**
 * SINGLE COHERENT AUTONOMOUS COACHING ENGINE (v2.1.0)
 * Shared across Entrenamiento, Progreso, and Alba Intelligence so recommendations never conflict,
 * calendar truth is explicit, missed sessions are reschedulable cleanly, and synthetic data is never used.
 */
export function generateAutonomousTrainingBrief(input: {
  uid?: string;
  profile?: Partial<UserProfile> | null;
  trainingPrograms?: TrainingProgramRecord[];
  routines: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weightLogs?: WeightLog[];
  coachMemory?: AlbaCoachMemory | null;
  weeklyTargetDays?: number;
  referenceDateKey?: string;
  timeZone?: string;
  calendarOverrides?: CalendarInstanceOverride[];
  restDayCodes?: string[];
  reportedMissReason?: MissedSessionReason;
  remainingAvailableDaysThisWeek?: number;
  dayClosedForToday?: boolean;
  muscleCoefficients?: Partial<MuscleParticipationCoefficients>;
}): AutonomousTrainingBrief {
  const nowIso = new Date().toISOString();

  // 1. Canonical Athlete Truth (UID-isolated, chronologically preserved, zero synthetic records)
  const canonicalTruth = buildCanonicalAthleteTruth({
    uid: input.uid ?? input.profile?.uid,
    profile: input.profile,
    trainingPrograms: input.trainingPrograms,
    routines: input.routines,
    attendanceLogs: input.logs,
    liftLogs: input.liftLogs,
    weightLogs: input.weightLogs,
    coachMemory: input.coachMemory,
    referenceDateKey: input.referenceDateKey,
    timeZone: input.timeZone,
    muscleCoefficients: input.muscleCoefficients ?? DEFAULT_MUSCLE_PARTICIPATION_COEFFICIENTS,
  });

  const effectiveWeeklyTarget: number | null =
    typeof input.weeklyTargetDays === 'number' && input.weeklyTargetDays > 0
      ? Math.max(1, Math.min(7, Math.round(input.weeklyTargetDays)))
      : canonicalTruth.profile.weeklyTargetDays;

  // 2. Longitudinal analysis fed strictly by canonical real data
  const longitudinal = analyzeAthleteLongitudinalProgress({
    profile: input.profile,
    routines: canonicalTruth.routines,
    logs: canonicalTruth.chronologicalAttendanceLogs,
    liftLogs: canonicalTruth.chronologicalLiftLogs,
    weightLogs: canonicalTruth.chronologicalWeightLogs,
    weeklyTargetDays: effectiveWeeklyTarget ?? undefined,
    referenceDateKey: input.referenceDateKey,
  });

  const periodization = determinePeriodizationDirective(
    longitudinal,
    canonicalTruth.profile.goal,
    canonicalTruth.routines,
    canonicalTruth.activeProgram
  );

  // 3. Shared Microcycle Calendar & Missed-Session Rescheduler
  const calendar = buildMicrocycleCalendar({
    activeProgram: canonicalTruth.activeProgram,
    routines: canonicalTruth.routines,
    attendanceLogs: canonicalTruth.chronologicalAttendanceLogs,
    referenceDateKey: canonicalTruth.referenceDateKey,
    timeZone: canonicalTruth.timeZone,
    overrides: input.calendarOverrides,
    restDayCodes: input.restDayCodes,
    dayClosedForToday: input.dayClosedForToday,
  });

  const fatigueHigh =
    longitudinal.overallState === 'accumulated_fatigue' ||
    longitudinal.overallState === 'insufficient_recovery' ||
    periodization.recommendedPhase === 'descarga';

  const reschedulePlan = evaluateMissedSessionReschedule({
    uid: canonicalTruth.uid || 'local',
    calendar,
    currentPhase: periodization.recommendedPhase,
    fatigueHigh,
    reportedReason: input.reportedMissReason,
    remainingAvailableDaysThisWeek: input.remainingAvailableDaysThisWeek,
    hasSufficientHistory: canonicalTruth.timeWindows.d56.sessionsCount >= 3,
  });

  const rawDecisions: CoachDecisionRecord[] = [];
  const safetyAlerts: string[] = [];
  const baseDecisionMeta = {
    engineVersion: COACH_DECISION_ENGINE_VERSION,
    programVersion: canonicalTruth.programVersion,
    missingData: canonicalTruth.missingData,
    followUpResult: 'pendiente_evaluacion' as const,
  };

  // 4. Acute pain global safety stop (highest priority, never diagnoses)
  const acuteFlags = longitudinal.discomfortFlags.filter((f) => f.severity === 'acute_pain');
  if (acuteFlags.length > 0) {
    const latestFlag = acuteFlags[0];
    safetyAlerts.push(
      `Alerta de seguridad (${latestFlag.dateKey}): se registró dolor agudo/pinchazo${latestFlag.exerciseName ? ` en ${latestFlag.exerciseName}` : ''}. Detener el gesto doloroso y consultar a un profesional sanitario. Alba no diagnostica lesiones.`
    );
    rawDecisions.push({
      ...baseDecisionMeta,
      id: 'dec_global_safety_stop',
      timestampIso: nowIso,
      action: 'pause_for_safety_review',
      actionLabel: COACH_ACTION_LABELS.pause_for_safety_review,
      autonomyTier: 'safety_stop',
      targetExercise: latestFlag.exerciseName,
      analyzedData: `Registro reciente de dolor agudo: "${latestFlag.excerpt}".`,
      historyUsed: `Revisión de notas de las últimas 8 semanas (${longitudinal.window8Weeks.sessionsCount} sesiones).`,
      ruleApplied: 'RULE_GLOBAL_ACUTE_PAIN_SAFETY_STOP',
      justification:
        'Ante dolor agudo o pérdida de función la prioridad es proteger tus tejidos, suspender la sobrecarga en esa articulación y derivar a valoración médica/fisioterapéutica.',
      expectedImpact: 'Protección inmediata y prevención de empeoramiento de la lesión.',
      safetyConditions: [
        'Prohibido progresar carga en la zona afectada.',
        'Consultar con profesional sanitario cualificado.',
      ],
      confidence: 'alta',
      proposedChange: `Pausar cargas en ${latestFlag.exerciseName || 'la zona afectada'} y confirmar evaluación profesional antes de progresar.`,
    });
  }

  // 5. Periodization / Deload / Adherence global decisions
  if (periodization.recommendedPhase === 'descarga') {
    rawDecisions.push({
      ...baseDecisionMeta,
      id: 'dec_global_deload',
      timestampIso: nowIso,
      action: 'schedule_deload',
      actionLabel: COACH_ACTION_LABELS.schedule_deload,
      autonomyTier: 'requires_confirmation',
      analyzedData: `Fatiga ${longitudinal.window8Weeks.fatigueRatioPct}% (${longitudinal.window8Weeks.fatiguedSessionsCount} sesiones), ACWR ${longitudinal.acwr.ratio ?? 'N/D'}.`,
      historyUsed: `Ventana de 8 semanas (${longitudinal.window8Weeks.sessionsCount} sesiones) y EWMA 28 días.`,
      ruleApplied: 'RULE_FATIGUE_TRIGGERED_DELOAD',
      justification: periodization.transitionReason,
      expectedImpact: 'Disipar fatiga sistémica en 5–7 días y preparar nueva fase de progresión.',
      safetyConditions: [
        'Suprime automáticamente cualquier subida de carga durante esta semana.',
        'No aplicar cambios al calendario sin confirmación.',
      ],
      confidence: longitudinal.confidence,
      proposedChange:
        'Activar semana de descarga: reducir 35–45% las series totales y entrenar a RIR 3–4.',
    });
  } else if (longitudinal.overallState === 'low_adherence' && effectiveWeeklyTarget !== null) {
    rawDecisions.push({
      ...baseDecisionMeta,
      id: 'dec_global_frequency',
      timestampIso: nowIso,
      action: 'adjust_frequency',
      actionLabel: COACH_ACTION_LABELS.adjust_frequency,
      autonomyTier: 'requires_confirmation',
      analyzedData: `Adherencia 8 semanas: ${longitudinal.window8Weeks.adherencePct ?? 0}% (${longitudinal.window8Weeks.weeklyFrequencyAvg} días/sem).`,
      historyUsed: `Comparación frente a objetivo de ${effectiveWeeklyTarget} días/semana.`,
      ruleApplied: 'RULE_LOW_ADHERENCE_REALISTIC_FREQUENCY',
      justification:
        'Un plan realista cumplido al 90% supera siempre a uno exigente cumplido al 40%. Ajustar frecuencia reduce frustración y mejora continuidad.',
      expectedImpact: 'Aumentar adherencia real por encima del 80% sin sobrepasar recuperación.',
      safetyConditions: ['Requiere confirmación del atleta antes de actualizar días semanales.'],
      confidence: longitudinal.confidence,
      proposedChange: `Ajustar objetivo semanal temporalmente a ${Math.max(2, Math.round(longitudinal.window8Weeks.weeklyFrequencyAvg) + 1)} sesiones/semana de alta calidad.`,
    });
  } else if (periodization.shouldTransition) {
    rawDecisions.push({
      ...baseDecisionMeta,
      id: 'dec_global_phase',
      timestampIso: nowIso,
      action: 'change_training_phase',
      actionLabel: COACH_ACTION_LABELS.change_training_phase,
      autonomyTier: 'requires_confirmation',
      analyzedData: `Estado global: ${longitudinal.overallStateLabel}; fase actual: ${periodization.currentPhase}.`,
      historyUsed: `${longitudinal.window8Weeks.sessionsCount} sesiones en 8 semanas.`,
      ruleApplied: 'RULE_ADAPTIVE_PHASE_TRANSITION',
      justification: periodization.transitionReason,
      expectedImpact: `Alinear el estímulo semanal hacia ${periodization.phaseLabel}.`,
      safetyConditions: ['Transición sujeta a confirmación explícita del atleta.'],
      confidence: longitudinal.confidence,
      proposedChange: `Cambiar fase del bloque hacia "${periodization.phaseLabel}" (${periodization.targetRirBand}).`,
    });
  }

  // 5b. Brand-new athlete with zero recorded history -> honest baseline recommendation first
  if (
    acuteFlags.length === 0 &&
    canonicalTruth.chronologicalAttendanceLogs.length === 0 &&
    canonicalTruth.chronologicalLiftLogs.length === 0
  ) {
    rawDecisions.push({
      ...baseDecisionMeta,
      id: 'dec_baseline_collect',
      timestampIso: nowIso,
      action: 'maintain_load',
      actionLabel: COACH_ACTION_LABELS.maintain_load,
      autonomyTier: 'low_risk_auto',
      analyzedData: 'Sin suficiente historial longitudinal de cargas para inferir progresión automática.',
      historyUsed: `${longitudinal.window8Weeks.sessionsCount} sesiones registradas.`,
      ruleApplied: 'RULE_HONEST_INSUFFICIENT_DATA_BASELINE',
      justification:
        'Alba no inventa cargas ni progresiones sin datos reales. Completa 2–3 sesiones registrando peso, repeticiones y RPE/RIR.',
      expectedImpact: 'Crear una línea base real y precisa para futuras decisiones.',
      safetyConditions: ['Priorizar técnica limpia (RIR 2–3) sin buscar fallos prematuros.'],
      confidence: 'baja',
      proposedChange:
        'Ejecutar tu rutina base priorizando técnica limpia (RIR 2–3) y guardar registros reales.',
    });
  }

  // 6. Missed-session microcycle rescheduling decision (always requires confirmation, never touches historical logs)
  if (reschedulePlan.hasMissedSessions && reschedulePlan.recommendedOption) {
    const rec = reschedulePlan.recommendedOption;
    rawDecisions.push({
      ...baseDecisionMeta,
      id: `dec_reschedule_${calendar.referenceDateKey}`,
      timestampIso: nowIso,
      action: 'reschedule_missed_session',
      actionLabel: COACH_ACTION_LABELS.reschedule_missed_session,
      autonomyTier: 'requires_confirmation',
      analyzedData: `${reschedulePlan.missedInstances.length} sesión(es) omitida(s): ${reschedulePlan.missedInstances.map((m) => `${m.routineTitle} (${m.dateKey})`).join(', ')}.`,
      historyUsed: `Microciclo ${calendar.weekStartDateKey}–${calendar.weekEndDateKey} (v${calendar.programVersion}).`,
      ruleApplied: `RULE_MICROCYCLE_RESCHEDULE_${rec.code.toUpperCase()}`,
      justification: rec.explanation,
      expectedImpact: `${rec.whatMoves} ${rec.whatStays}`.trim(),
      safetyConditions: [
        'No duplica volumen ni apila sesiones incompatibles de alta fatiga.',
        'Conserva intactos los registros históricos reales.',
        'Requiere confirmación explícita antes de aplicar cambios al calendario.',
      ],
      confidence: canonicalTruth.timeWindows.d56.sessionsCount >= 3 ? 'alta' : 'media',
      proposedChange: `${rec.label}. ${rec.whatCombinesOrDrops}`,
    });
  }

  // 7. Exercise-level decisions (top 4 tracked exercises)
  for (const ex of longitudinal.exercises.slice(0, 4)) {
    const hasAcuteForEx = acuteFlags.some(
      (f) => f.exerciseName && f.exerciseName.toLowerCase() === ex.exerciseName.toLowerCase()
    );
    rawDecisions.push(
      buildExerciseDecision(
        ex,
        nowIso,
        hasAcuteForEx,
        canonicalTruth.programVersion,
        canonicalTruth.missingData
      )
    );
  }

  // 8. Formal Conflict Resolution (Safety & Fatigue ALWAYS override progression)
  const { resolvedDecisions, suppressedDecisions, conflictsResolved } =
    resolveDecisionConflicts(rawDecisions);

  // Fallback decision when athlete has zero lift logs & no active safety/reschedule decision
  if (resolvedDecisions.length === 0) {
    resolvedDecisions.push({
      ...baseDecisionMeta,
      id: 'dec_baseline_collect',
      timestampIso: nowIso,
      action: 'maintain_load',
      actionLabel: COACH_ACTION_LABELS.maintain_load,
      autonomyTier: 'low_risk_auto',
      analyzedData: 'Sin suficiente historial longitudinal de cargas para inferir progresión automática.',
      historyUsed: `${longitudinal.window8Weeks.sessionsCount} sesiones registradas.`,
      ruleApplied: 'RULE_HONEST_INSUFFICIENT_DATA_BASELINE',
      justification:
        'Alba no inventa cargas ni progresiones sin datos reales. Completa 2–3 sesiones registrando peso, repeticiones y RPE/RIR.',
      expectedImpact: 'Crear una línea base real y precisa para futuras decisiones.',
      safetyConditions: ['Priorizar técnica limpia (RIR 2–3) sin buscar fallos prematuros.'],
      confidence: 'baja',
      proposedChange:
        'Ejecutar tu rutina base priorizando técnica limpia (RIR 2–3) y guardar registros reales.',
    });
  }

  // 9. Explicit Today Session Guidance from Shared Calendar (NEVER falls back to routines[0] on rest day!)
  const { todayResolution } = calendar;
  const todayRoutine = todayResolution.routine;

  const keyExercisesCues = (todayRoutine?.exercises ?? []).slice(0, 4).map((ex) => {
    const anat = getExerciseAnatomicalMap(ex.name);
    const bio = analyzeExerciseBiomechanics(ex.name);
    const matchingDecision = resolvedDecisions.find(
      (d) => d.targetExercise && d.targetExercise.toLowerCase() === ex.name.toLowerCase()
    );

    return {
      exerciseName: ex.name,
      targetChange:
        matchingDecision?.proposedChange ??
        `${ex.sets} × ${ex.reps}${ex.weightKg > 0 ? ` · ${ex.weightKg} kg` : ''} (${periodization.targetRirBand})`,
      anatomicalFocus: anat
        ? `Agonistas: ${anat.agonists.map((m) => m.anatomicalName.split('(')[0].trim()).join(', ')}`
        : `Grupo objetivo: ${ex.muscleGroup || 'integral'}`,
      biomechanicalCue:
        bio?.profile.technicalCues[0] ??
        'Controla la fase excéntrica y mantén estabilidad escapular y del tronco.',
    };
  });

  const readinessLabel =
    acuteFlags.length > 0
      ? 'Revisión de seguridad activa'
      : periodization.recommendedPhase === 'descarga'
        ? 'Fatiga alta — prioridad descarga'
        : todayResolution.kind === 'rest_day'
          ? 'Recuperación planificada hoy'
          : longitudinal.overallState === 'real_progression'
            ? 'Óptima para progresar'
            : longitudinal.overallState === 'insufficient_data'
              ? 'Recopilando línea base'
              : 'Estable para consolidar';

  const nextProgressionMilestone =
    resolvedDecisions.find(
      (d) => d.action === 'increase_load' || d.action === 'advance_progression'
    )?.proposedChange ?? periodization.nextMilestone;

  const nextSessionTitle =
    todayResolution.kind === 'rest_day'
      ? 'Día de descanso planificado'
      : todayResolution.kind === 'no_program_scheduled'
        ? 'Sin sesión programada hoy'
        : todayRoutine?.title ?? todayResolution.instance?.routineTitle ?? 'Sin sesión programada hoy';

  const nextSessionObjective =
    todayResolution.kind === 'rest_day' || todayResolution.kind === 'no_program_scheduled'
      ? todayResolution.reason
      : `${periodization.phaseLabel} · ${periodization.targetRirBand}`;

  return {
    engineVersion: COACH_DECISION_ENGINE_VERSION,
    generatedAtIso: nowIso,
    athleteGoal: canonicalTruth.profile.goal,
    canonicalTruth,
    calendar,
    reschedulePlan,
    longitudinal,
    periodization,
    decisions: resolvedDecisions,
    suppressedDecisions,
    conflictsResolved,
    primaryRecommendation: resolvedDecisions[0],
    safetyAlerts,
    missingData: canonicalTruth.missingData,
    nextSession: {
      routineId: todayRoutine?.id,
      instanceId: todayResolution.instance?.id,
      dateKey: todayResolution.dateKey,
      resolutionKind: todayResolution.kind,
      routineTitle: nextSessionTitle,
      sessionObjective: nextSessionObjective,
      readinessLabel,
      nextUpcomingLabel: todayResolution.nextUpcomingInstance
        ? `${todayResolution.nextUpcomingInstance.routineTitle} (${todayResolution.nextUpcomingInstance.dateKey})`
        : undefined,
      keyExercisesCues,
    },
    nextProgressionMilestone,
  };
}
