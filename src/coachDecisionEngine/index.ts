import type {
  AttendanceLog,
  FitnessGoal,
  LiftLog,
  RoutinePhase,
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

export { findProgressionLadder, PROGRESSION_LADDERS };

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
  pause_for_safety_review: 'Pausa de seguridad y revisión',
};

export type AutonomyTier = 'low_risk_auto' | 'requires_confirmation' | 'safety_stop';

export interface CoachDecisionRecord {
  id: string;
  timestampIso: string;
  action: CoachDecisionAction;
  actionLabel: string;
  autonomyTier: AutonomyTier;
  targetExercise?: string;
  analyzedData: string;
  historyUsed: string;
  ruleApplied: string;
  justification: string;
  confidence: ConfidenceTier;
  proposedChange: string;
  followUpResult: 'pendiente_evaluacion';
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
  routineTitle: string;
  sessionObjective: string;
  readinessLabel: string;
  keyExercisesCues: Array<{
    exerciseName: string;
    targetChange: string;
    anatomicalFocus: string;
    biomechanicalCue: string;
  }>;
}

export interface AutonomousTrainingBrief {
  generatedAtIso: string;
  athleteGoal: FitnessGoal;
  longitudinal: AthleteLongitudinalAnalysis;
  periodization: PeriodizationDirective;
  decisions: CoachDecisionRecord[];
  primaryRecommendation: CoachDecisionRecord;
  safetyAlerts: string[];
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

function determinePeriodizationDirective(
  analysis: AthleteLongitudinalAnalysis,
  goal: FitnessGoal,
  routines: WorkoutRoutine[]
): PeriodizationDirective {
  const existingPhase = routines.find((r) => r.phaseLabel)?.phaseLabel as RoutinePhase | undefined;
  const sessions8w = analysis.window8Weeks.sessionsCount;
  const fatiguePct = analysis.window8Weeks.fatigueRatioPct;
  const acwr = analysis.acwr.ratio;

  let currentPhase: RoutinePhase = existingPhase || (sessions8w < 6 ? 'adaptacion' : 'acumulacion');
  let recommendedPhase: RoutinePhase = currentPhase;
  let transitionReason = 'Mantener la fase actual mientras la tolerancia y adaptación sean estables.';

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
    transitionReason = 'Historial inicial (< 4 sesiones en 8 semanas): priorizar adaptación anatómica, técnica estable y consistencia semanal antes de intensificar.';
  } else if (analysis.overallState === 'low_adherence') {
    recommendedPhase = 'mantenimiento';
    transitionReason = `Adherencia reciente baja (${analysis.window8Weeks.adherencePct}%): simplificar a bloque de mantenimiento/adherencia sostenible para reconstruir hábito sin sobrepasar recuperación.`;
  } else if (analysis.overallState === 'plateau' && currentPhase === 'acumulacion') {
    recommendedPhase = goal === 'strength' ? 'intensificacion' : 'volumen';
    transitionReason =
      goal === 'strength'
        ? 'Estancamiento tras fase de acumulación: transicionar a intensificación (rangos 3–5 reps, mayor especificidad neural).'
        : 'Estancamiento en acumulación: rotar estímulo con nuevo bloque de volumen estructurado o micro-descarga previa.';
  } else if (analysis.overallState === 'real_progression') {
    recommendedPhase =
      goal === 'strength' && sessions8w >= 12 ? 'intensificacion' : currentPhase === 'descarga' ? 'acumulacion' : currentPhase;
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
        ? '8–12 series efectivas/músculo con mayor intensidad relativa.'
        : '10–16 series efectivas estimadas/músculo repartidas en 2 frecuencias.';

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
  hasAcutePainForEx: boolean
): CoachDecisionRecord {
  if (hasAcutePainForEx) {
    return {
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
      confidence: 'alta',
      proposedChange: `Suspender temporalmente ${ex.exerciseName}, evitar rangos dolorosos y valorar evaluación clínica antes de reintroducir carga.`,
      followUpResult: 'pendiente_evaluacion',
    };
  }

  const isIsometric = ex.observedLatestHoldSeconds > 0 && ex.observedLatestWeightKg === 0;
  const ladder = findProgressionLadder(ex.exerciseName);

  if (ex.state === 'isolated_dip') {
    return {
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
      confidence: ex.confidence,
      proposedChange: `Repetir exactamente ${ex.observedLatestWeightKg > 0 ? `${ex.observedLatestWeightKg} kg` : 'la variante actual'} en la próxima sesión y reevaluar.`,
      followUpResult: 'pendiente_evaluacion',
    };
  }

  if (ex.state === 'insufficient_recovery' || ex.state === 'sustained_decline') {
    return {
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
      confidence: ex.confidence,
      proposedChange:
        ex.state === 'insufficient_recovery'
          ? `Reducir 1–2 series en ${ex.exerciseName} durante 1 semana dejando RIR 2–3.`
          : `Ajustar intensidad -5% a -7.5% en ${ex.exerciseName} para recuperar velocidad técnica y calidad.`,
      followUpResult: 'pendiente_evaluacion',
    };
  }

  if (ex.state === 'plateau') {
    return {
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
      confidence: ex.confidence,
      proposedChange: `Aumentar descanso +45 s o rotar a una variante biomecánica afín de ${ex.exerciseName} durante 3–4 semanas.`,
      followUpResult: 'pendiente_evaluacion',
    };
  }

  if (ex.state === 'real_progression') {
    const lowRpeHeadroom = ex.observedAverageRpe === null || ex.observedAverageRpe <= 8.5;
    if (isIsometric && ladder) {
      return {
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
        confidence: ex.confidence,
        proposedChange: `Consolidar 2 s extra por serie o probar el siguiente paso de "${ladder.title}" si la técnica es impecable.`,
        followUpResult: 'pendiente_evaluacion',
      };
    }

    if (lowRpeHeadroom && ex.observedLatestWeightKg > 0 && ex.observedLatestReps >= 8) {
      const incrementKg = ex.observedLatestWeightKg >= 60 ? 2.5 : 1.25;
      return {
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
        confidence: ex.confidence,
        proposedChange: `Subir +${incrementKg} kg (objetivo ${ex.observedLatestWeightKg + incrementKg} kg) manteniendo técnica limpia y RIR 1–2.`,
        followUpResult: 'pendiente_evaluacion',
      };
    }

    return {
      id: `dec_inc_reps_${ex.exerciseName.toLowerCase().replace(/\s+/g, '_')}`,
      timestampIso: nowIso,
      action: 'increase_reps',
      actionLabel: COACH_ACTION_LABELS.increase_reps,
      autonomyTier: 'low_risk_auto',
      targetExercise: ex.exerciseName,
      analyzedData: `Progresión activa (+${ex.observedDeltaPct}%) en ${ex.observedLatestWeightKg} kg × ${ex.observedLatestReps}.`,
      historyUsed: `${ex.sessionsCount} sesiones.`,
      ruleApplied: 'RULE_DOUBLE_PROGRESSION_ADD_REP',
      justification: 'Consolidar +1 repetición con la carga actual antes de subir peso protege técnica y tendones.',
      confidence: ex.confidence,
      proposedChange: `Mantener ${ex.observedLatestWeightKg > 0 ? `${ex.observedLatestWeightKg} kg` : 'carga actual'} e intentar +1 repetición limpia en la primera serie efectiva.`,
      followUpResult: 'pendiente_evaluacion',
    };
  }

  return {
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
    confidence: ex.confidence,
    proposedChange:
      ex.sessionsCount < 2
        ? `Registrar al menos 2 sesiones completas de ${ex.exerciseName} con RPE/RIR para habilitar progresión automática.`
        : `Mantener carga actual buscando mejor calidad técnica o +1 rep en la última serie.`,
    followUpResult: 'pendiente_evaluacion',
  };
}

/**
 * SINGLE COHERENT AUTONOMOUS COACHING ENGINE
 * Shared across Entrenamiento, Progreso, and Alba Intelligence so recommendations never conflict.
 */
export function generateAutonomousTrainingBrief(input: {
  profile?: Partial<UserProfile> | null;
  routines: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weightLogs?: WeightLog[];
  weeklyTargetDays?: number;
  referenceDateKey?: string;
}): AutonomousTrainingBrief {
  const nowIso = new Date().toISOString();
  const goal: FitnessGoal = input.profile?.goal ?? 'hypertrophy';
  const longitudinal = analyzeAthleteLongitudinalProgress(input);
  const periodization = determinePeriodizationDirective(longitudinal, goal, input.routines);

  const decisions: CoachDecisionRecord[] = [];
  const safetyAlerts: string[] = [];

  // 1. Acute pain global safety stop (highest priority, never diagnoses)
  const acuteFlags = longitudinal.discomfortFlags.filter((f) => f.severity === 'acute_pain');
  if (acuteFlags.length > 0) {
    const latestFlag = acuteFlags[0];
    safetyAlerts.push(
      `Alerta de seguridad (${latestFlag.dateKey}): se registró dolor agudo/pinchazo${latestFlag.exerciseName ? ` en ${latestFlag.exerciseName}` : ''}. Detener el gesto doloroso y consultar a un profesional sanitario. Alba no diagnostica lesiones.`
    );
    decisions.push({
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
      confidence: 'alta',
      proposedChange: `Pausar cargas en ${latestFlag.exerciseName || 'la zona afectada'} y confirmar evaluación profesional antes de progresar.`,
      followUpResult: 'pendiente_evaluacion',
    });
  }

  // 2. Periodization / Deload / Adherence global decisions
  if (periodization.recommendedPhase === 'descarga') {
    decisions.push({
      id: 'dec_global_deload',
      timestampIso: nowIso,
      action: 'schedule_deload',
      actionLabel: COACH_ACTION_LABELS.schedule_deload,
      autonomyTier: 'requires_confirmation',
      analyzedData: `Fatiga ${longitudinal.window8Weeks.fatigueRatioPct}% (${longitudinal.window8Weeks.fatiguedSessionsCount} sesiones), ACWR ${longitudinal.acwr.ratio ?? 'N/D'}.`,
      historyUsed: `Ventana de 8 semanas (${longitudinal.window8Weeks.sessionsCount} sesiones) y EWMA 28 días.`,
      ruleApplied: 'RULE_FATIGUE_TRIGGERED_DELOAD',
      justification: periodization.transitionReason,
      confidence: longitudinal.confidence,
      proposedChange: 'Activar semana de descarga: reducir 35–45% las series totales y entrenar a RIR 3–4.',
      followUpResult: 'pendiente_evaluacion',
    });
  } else if (longitudinal.overallState === 'low_adherence') {
    decisions.push({
      id: 'dec_global_frequency',
      timestampIso: nowIso,
      action: 'adjust_frequency',
      actionLabel: COACH_ACTION_LABELS.adjust_frequency,
      autonomyTier: 'requires_confirmation',
      analyzedData: `Adherencia 8 semanas: ${longitudinal.window8Weeks.adherencePct}% (${longitudinal.window8Weeks.weeklyFrequencyAvg} días/sem).`,
      historyUsed: `Comparación frente a objetivo de ${input.weeklyTargetDays ?? input.profile?.weeklyTargetDays ?? 4} días/semana.`,
      ruleApplied: 'RULE_LOW_ADHERENCE_REALISTIC_FREQUENCY',
      justification:
        'Un plan realista cumplido al 90% supera siempre a uno exigente cumplido al 40%. Ajustar frecuencia reduce frustración y mejora continuidad.',
      confidence: longitudinal.confidence,
      proposedChange: `Ajustar objetivo semanal temporalmente a ${Math.max(2, Math.round(longitudinal.window8Weeks.weeklyFrequencyAvg) + 1)} sesiones/semana de alta calidad.`,
      followUpResult: 'pendiente_evaluacion',
    });
  } else if (periodization.shouldTransition) {
    decisions.push({
      id: 'dec_global_phase',
      timestampIso: nowIso,
      action: 'change_training_phase',
      actionLabel: COACH_ACTION_LABELS.change_training_phase,
      autonomyTier: 'requires_confirmation',
      analyzedData: `Estado global: ${longitudinal.overallStateLabel}; fase actual: ${periodization.currentPhase}.`,
      historyUsed: `${longitudinal.window8Weeks.sessionsCount} sesiones en 8 semanas.`,
      ruleApplied: 'RULE_ADAPTIVE_PHASE_TRANSITION',
      justification: periodization.transitionReason,
      confidence: longitudinal.confidence,
      proposedChange: `Cambiar fase del bloque hacia "${periodization.phaseLabel}" (${periodization.targetRirBand}).`,
      followUpResult: 'pendiente_evaluacion',
    });
  }

  // 3. Exercise-level decisions (top 4 tracked exercises)
  for (const ex of longitudinal.exercises.slice(0, 4)) {
    const hasAcuteForEx = acuteFlags.some(
      (f) => f.exerciseName && f.exerciseName.toLowerCase() === ex.exerciseName.toLowerCase()
    );
    decisions.push(buildExerciseDecision(ex, nowIso, hasAcuteForEx));
  }

  // Fallback decision when athlete has zero lift logs yet
  if (decisions.length === 0) {
    decisions.push({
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
      confidence: 'baja',
      proposedChange: 'Ejecutar tu rutina base priorizando técnica limpia (RIR 2–3) y guardar registros reales.',
      followUpResult: 'pendiente_evaluacion',
    });
  }

  // 4. Select today's routine & build anatomical + biomechanical cues for each exercise
  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const todayLabel = dayNames[new Date().getDay()] ?? 'Lunes';
  const activeRoutines = input.routines.filter((r) => !r.archived);
  const todayRoutine =
    activeRoutines.find((r) => r.scheduledDays?.includes(todayLabel)) ?? activeRoutines[0] ?? null;

  const keyExercisesCues = (todayRoutine?.exercises ?? []).slice(0, 4).map((ex) => {
    const anat = getExerciseAnatomicalMap(ex.name);
    const bio = analyzeExerciseBiomechanics(ex.name);
    const matchingDecision = decisions.find(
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
        : longitudinal.overallState === 'real_progression'
          ? 'Óptima para progresar'
          : longitudinal.overallState === 'insufficient_data'
            ? 'Recopilando línea base'
            : 'Estable para consolidar';

  const nextProgressionMilestone =
    decisions.find((d) => d.action === 'increase_load' || d.action === 'advance_progression')
      ?.proposedChange ?? periodization.nextMilestone;

  return {
    generatedAtIso: nowIso,
    athleteGoal: goal,
    longitudinal,
    periodization,
    decisions,
    primaryRecommendation: decisions[0],
    safetyAlerts,
    nextSession: {
      routineId: todayRoutine?.id,
      routineTitle: todayRoutine?.title ?? 'Sin rutina asignada hoy',
      sessionObjective: todayRoutine
        ? `${periodization.phaseLabel} · ${periodization.targetRirBand}`
        : 'Crea o selecciona una rutina para activar el mando guiado de hoy.',
      readinessLabel,
      keyExercisesCues,
    },
    nextProgressionMilestone,
  };
}
