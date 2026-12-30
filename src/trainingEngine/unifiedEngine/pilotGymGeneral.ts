import type { FitnessLevel, LiftMuscleGroup } from '../../types.js';
import { ENGINE_EXERCISES } from '../exercisesCatalog.js';
import type { EquipmentCategoryId, JointLimitationFlag } from '../types.js';
import { getUnifiedRuleCitationById } from './evidenceRules.js';
import {
  createZeroSessionLoad,
  createZeroZoneLoad,
  sumZoneLoads,
  UNIFIED_LOAD_CONFIG,
} from './loadConfig.js';
import { validateWeeklySchedule } from './schedulingRules.js';
import type {
  JointLoadZone,
  RuleEvidenceClassification,
  ScheduledTrainingSession,
  SchedulingRuleViolation,
  SessionLoadProfile,
  UnifiedSportDomainProfile,
  ZoneLoadMap,
} from './types.js';

/**
 * Pilot profile #1: Gym general (usuario de gimnasio promedio).
 * Connected ONLY behind an owner-only flag that defaults to OFF.
 */
export const PILOT_GYM_GENERAL_PROFILE: Readonly<UnifiedSportDomainProfile> = {
  id: 'pilot_gym_general',
  legacyDisciplineId: 'hypertrophy',
  nombre: 'Gimnasio general (piloto)',
  domainType: 'gym_general',
  validationStatus: 'en_validacion',
  validationNotice:
    'Perfil piloto de gimnasio general: disponible únicamente bajo interruptor interno de prueba para el dueño.',
  recommendedEquipment: ['gym', 'home_dumbbells', 'bodyweight'],
  jointRiskFlags: ['shoulder_impingement', 'lower_back', 'knee_pain'],
  externalPracticeLoadPerSession: createZeroSessionLoad(),
  externalMatchLoad: createZeroSessionLoad(),
  subGoals: [
    {
      id: 'gym_general_hypertrophy',
      legacyObjectiveId: 'hyp_general',
      label: 'Masa muscular equilibrada (cuerpo completo / torso-pierna)',
      shortLabel: 'Hipertrofia equilibrada',
      description:
        'Desarrollo equilibrado de patrones de empuje, tracción, rodilla y bisagra de cadera con RIR controlado.',
      measurableTest: {
        id: 'test-gym-general-e1rm',
        label: 'Progresión de carga y repeticiones (e1RM en patrones básicos)',
        metric: 'estimated_1rm_kg',
        unit: 'kg',
        protocol: 'Registro de peso y repeticiones en 1 serie efectiva (RIR 1–2) en básicos.',
      },
      qualityWeights: {
        fuerza: 0.6,
        potencia: 0.05,
        velocidad: 0,
        tecnica: 0.15,
        resistencia: 0.1,
        movilidad: 0.1,
      },
      primaryJointZones: ['hombro', 'rodilla', 'espalda_baja'],
      cnsDemand: 3,
      minMaintenanceDoseRatio: UNIFIED_LOAD_CONFIG.maintenanceDose.youngAdultRatio,
      evidenceRuleIds: [
        'rule-hypertrophy-volume',
        'rule-rir-proximity',
        'rule-maintenance-dose',
        'rule-zone-load-budgets',
      ],
    },
    {
      id: 'gym_general_base_strength',
      legacyObjectiveId: 'str_maximal',
      label: 'Fuerza base en patrones multiarticulares (sentadilla, press banca y peso muerto)',
      shortLabel: 'Fuerza base',
      description:
        'Progresión semanal estructurada en sentadilla, press banca y peso muerto (o variante justificada).',
      measurableTest: {
        id: 'test-gym-base-strength-5rm',
        label: 'Carga controlada en 4–6 repeticiones (RIR 2–3)',
        metric: 'working_load_kg',
        unit: 'kg',
        protocol: 'Mejor serie limpia de 4–6 repeticiones manteniendo 2–3 repeticiones en reserva.',
      },
      qualityWeights: {
        fuerza: 0.75,
        potencia: 0.05,
        velocidad: 0,
        tecnica: 0.15,
        resistencia: 0,
        movilidad: 0.05,
      },
      primaryJointZones: ['espalda_baja', 'rodilla', 'hombro'],
      cnsDemand: 4,
      minMaintenanceDoseRatio: UNIFIED_LOAD_CONFIG.maintenanceDose.youngAdultRatio,
      evidenceRuleIds: [
        'rule-rir-proximity',
        'rule-maintenance-dose',
        'rule-zone-load-budgets',
      ],
    },
  ],
};

export type PilotGymGoalId = 'gym_general_hypertrophy' | 'gym_general_base_strength';

export interface PilotGymPlanRequest {
  level: FitnessLevel;
  ageYears?: number;
  daysPerWeek: 3 | 4 | 5;
  sessionMinutes: number;
  goalIds: PilotGymGoalId[];
  limitations?: JointLimitationFlag[];
  localPainScore0To10?: Partial<Record<JointLoadZone, number>>;
  sleepHoursLastNight?: number;
  chronicSleepHoursAvg?: number;
  equipment?: EquipmentCategoryId[];
}

export interface LoadProgressionInput {
  completedTargetReps: boolean;
  achievedExpectedRir: boolean;
  painScore0To10: number;
  sleepHours?: number;
  ageYears?: number;
}

export interface LoadProgressionDecision {
  action: 'increase_load' | 'maintain' | 'reduce_or_refer';
  loadDeltaPct: number;
  reason: string;
}

/**
 * Pure progression rule:
 * - Increase load (+2.5%) ONLY when target reps were completed at the planned RIR,
 *   with ZERO pain (0/10) and adequate sleep.
 * - With low sleep (<6 h adult / <8 h adolescent) or mild pain (1–4/10): MAINTAIN.
 * - With significant pain (>=5/10): REDUCE / REFER to a health professional.
 */
export function evaluateNextWeekLoadProgression(
  input: LoadProgressionInput
): LoadProgressionDecision {
  const age = input.ageYears ?? 28;
  if (input.painScore0To10 >= UNIFIED_LOAD_CONFIG.painRules.stopAndReferMinScore) {
    return {
      action: 'reduce_or_refer',
      loadDeltaPct: -15,
      reason: `Dolor elevado (${input.painScore0To10}/10): reduce carga o detén el ejercicio y consulta a un profesional de salud.`,
    };
  }
  if (input.painScore0To10 > 0) {
    return {
      action: 'maintain',
      loadDeltaPct: 0,
      reason: `Molestia reportada (${input.painScore0To10}/10): mantén la carga sin subir hasta entrenar sin dolor.`,
    };
  }
  const sleepThreshold =
    age <= UNIFIED_LOAD_CONFIG.ageMultipliers.youthMaxAge
      ? UNIFIED_LOAD_CONFIG.sleepRules.adolescentChronicWarningHours
      : UNIFIED_LOAD_CONFIG.sleepRules.adultPrudentialWarningHours;
  if (input.sleepHours !== undefined && input.sleepHours < sleepThreshold) {
    return {
      action: 'maintain',
      loadDeltaPct: 0,
      reason: `Poco sueño (${input.sleepHours} h < ${sleepThreshold} h): mantén la carga actual y prioriza técnica limpia.`,
    };
  }
  if (!input.completedTargetReps || !input.achievedExpectedRir) {
    return {
      action: 'maintain',
      loadDeltaPct: 0,
      reason: 'Aún no se completaron las repeticiones objetivo con el RIR previsto: mantén la carga.',
    };
  }
  return {
    action: 'increase_load',
    loadDeltaPct: 2.5,
    reason: 'Repeticiones objetivo completadas con el RIR previsto, sin dolor y con descanso adecuado: sube +2,5% carga.',
  };
}

export interface PilotGymExercisePrescription {
  exerciseId: string;
  name: string;
  muscleGroup: LiftMuscleGroup;
  role: 'strength_primary' | 'hypertrophy_compound' | 'isolation_or_prehab';
  sets: number;
  reps: string;
  targetRir: string;
  restSeconds: number;
  progressionCue: string;
  loadProfile: SessionLoadProfile;
  note?: string;
  inSessionPainPrompt?: string;
}

export interface PilotGymSession {
  id: string;
  dayIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  dayLabel: string;
  title: string;
  warmupMinutes: number;
  /** True computed duration (warmup + set execution + inter-set rests + transitions), never clamped. */
  estimatedMinutes: number;
  exercises: PilotGymExercisePrescription[];
  sessionLoad: SessionLoadProfile;
}

export interface PilotRuleAdjustment {
  ruleId: string;
  ruleName: string;
  classification: RuleEvidenceClassification;
  reason: string;
  effect: string;
}

/** Internal-only CNS telemetry — NEVER rendered on user-facing screens. */
export interface InternalCnsMetrics {
  weeklyCnsLoad: number;
  cnsBudget: number;
  exceedsThreshold: boolean;
  internalNote: string | null;
}

export interface PilotGymWeeklyPlan {
  profileId: string;
  weekNumber: 1 | 2 | 3 | 4;
  weekPhaseLabel: string;
  splitName: string;
  goalIds: PilotGymGoalId[];
  sessions: PilotGymSession[];
  weeklySetsByMuscle: Record<LiftMuscleGroup, number>;
  muscleBalanceSummary: string;
  weeklyZoneLoads: ZoneLoadMap;
  zoneBudgets: ZoneLoadMap;
  /** Internal telemetry only — never shown in user-facing UI. */
  internalCnsMetrics: InternalCnsMetrics;
  professionalReferralNotice: string | null;
  appliedAdjustments: PilotRuleAdjustment[];
  scheduleViolations: SchedulingRuleViolation[];
}

export interface PilotGym4WeekBlock {
  profileId: string;
  splitName: string;
  goalIds: PilotGymGoalId[];
  weeks: [PilotGymWeeklyPlan, PilotGymWeeklyPlan, PilotGymWeeklyPlan, PilotGymWeeklyPlan];
}

const DAY_LABELS: Record<0 | 1 | 2 | 3 | 4 | 5 | 6, string> = {
  0: 'Lunes',
  1: 'Martes',
  2: 'Miércoles',
  3: 'Jueves',
  4: 'Viernes',
  5: 'Sábado',
  6: 'Domingo',
};

const WEEK_PHASE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Semana 1 · Base y calibración',
  2: 'Semana 2 · Acumulación',
  3: 'Semana 3 · Intensificación',
  4: 'Semana 4 · Descarga (~40% menos series)',
};

const PER_SET_LOAD_BY_EXERCISE: Record<string, { zones: Partial<ZoneLoadMap>; cns: number }> = {
  'ex-bench-barbell': { zones: { hombro: 0.7, codo: 0.4, muneca: 0.3 }, cns: 0.7 },
  'ex-incline-db-press': { zones: { hombro: 0.65, codo: 0.35, muneca: 0.25 }, cns: 0.55 },
  'ex-machine-chest-press': { zones: { hombro: 0.3, codo: 0.3, muneca: 0.15 }, cns: 0.4 },
  'ex-cable-chest-fly': { zones: { hombro: 0.25, codo: 0.15 }, cns: 0.2 },
  'ex-ohp-barbell': { zones: { hombro: 0.85, codo: 0.35, muneca: 0.3, espalda_baja: 0.35 }, cns: 0.7 },
  'ex-lateral-raise': { zones: { hombro: 0.45 }, cns: 0.15 },
  'ex-face-pull': { zones: { hombro: 0.15, codo: 0.1 }, cns: 0.1 },
  'ex-barbell-row': { zones: { espalda_baja: 0.65, hombro: 0.35, codo: 0.35 }, cns: 0.65 },
  'ex-seated-cable-row': { zones: { hombro: 0.25, codo: 0.3, espalda_baja: 0.15 }, cns: 0.4 },
  'ex-db-row': { zones: { hombro: 0.25, codo: 0.3, espalda_baja: 0.2 }, cns: 0.45 },
  'ex-lat-pulldown': { zones: { hombro: 0.3, codo: 0.35 }, cns: 0.4 },
  'ex-strict-pullup': { zones: { hombro: 0.4, codo: 0.45 }, cns: 0.6 },
  'ex-back-squat': { zones: { rodilla: 0.8, espalda_baja: 0.75, hombro: 0.45 }, cns: 0.85 },
  'ex-goblet-squat': { zones: { rodilla: 0.55, espalda_baja: 0.25, hombro: 0.1 }, cns: 0.45 },
  'ex-leg-press': { zones: { rodilla: 0.65, espalda_baja: 0.15 }, cns: 0.5 },
  'ex-hack-squat': { zones: { rodilla: 0.7, espalda_baja: 0.2 }, cns: 0.55 },
  'ex-bulgarian-split': { zones: { rodilla: 0.6, espalda_baja: 0.2 }, cns: 0.55 },
  'lib-peso-muerto-convencional': { zones: { espalda_baja: 0.9, rodilla: 0.35, muneca: 0.25 }, cns: 0.9 },
  'lib-peso-muerto-con-barra-hexagonal': { zones: { espalda_baja: 0.65, rodilla: 0.45 }, cns: 0.75 },
  'ex-rdl-barbell': { zones: { espalda_baja: 0.75, rodilla: 0.25 }, cns: 0.75 },
  'lib-hip-thrust': { zones: { espalda_baja: 0.25, rodilla: 0.2 }, cns: 0.45 },
  'ex-leg-curl': { zones: { rodilla: 0.3 }, cns: 0.25 },
  'ex-seated-leg-curl': { zones: { rodilla: 0.3 }, cns: 0.25 },
  'lib-elevacion-de-talones-de-pie': { zones: { rodilla: 0.15 }, cns: 0.15 },
  'ex-biceps-curl': { zones: { codo: 0.35, muneca: 0.2 }, cns: 0.15 },
  'lib-curl-martillo': { zones: { codo: 0.3, muneca: 0.15 }, cns: 0.15 },
  'ex-triceps-overhead': { zones: { codo: 0.45, hombro: 0.35 }, cns: 0.2 },
  'lib-plancha-frontal': { zones: { espalda_baja: 0.15, hombro: 0.15 }, cns: 0.15 },
  'lib-bicho-muerto-dead-bug': { zones: { espalda_baja: 0.1 }, cns: 0.1 },
};

const EXERCISE_BY_ID = new Map(ENGINE_EXERCISES.map((e) => [e.id, e]));

interface SlotSpec {
  role: PilotGymExercisePrescription['role'];
  candidates: string[];
  baseSets: number;
  baseReps: string;
  baseRir: string;
  baseRest: number;
  swapOnShoulderDiscomfort?: boolean;
}

/**
 * Computes true session duration in minutes:
 * warmup + execution (45s/set) + inter-set rests ((sets-1)*rest) + setup transitions (1.25 min/exercise transition).
 */
export function calculateRealSessionMinutes(
  exercises: ReadonlyArray<{ sets: number; restSeconds: number }>,
  warmupMinutes: number
): number {
  const workAndRest = exercises.reduce((acc, ex) => {
    const executionMin = ex.sets * 0.75;
    const restMin = Math.max(0, ex.sets - 1) * (ex.restSeconds / 60);
    return acc + executionMin + restMin;
  }, 0);
  const transitionsMin = Math.max(0, exercises.length - 1) * 1.25;
  return Math.ceil(warmupMinutes + workAndRest + transitionsMin);
}

function buildLoadForExercise(exerciseId: string, sets: number): SessionLoadProfile {
  const perSet = PER_SET_LOAD_BY_EXERCISE[exerciseId] || { zones: {}, cns: 0.3 };
  const zones = createZeroZoneLoad();
  for (const zone of Object.keys(zones) as JointLoadZone[]) {
    zones[zone] = Number(((perSet.zones[zone] || 0) * sets).toFixed(2));
  }
  const cns = Number((perSet.cns * sets).toFixed(2));
  const heavyLowerOrPlyo =
    (exerciseId === 'ex-back-squat' ||
      exerciseId === 'lib-peso-muerto-convencional' ||
      exerciseId === 'ex-rdl-barbell') &&
    sets >= 3;
  return {
    zones,
    cns,
    heavyStraightArm: false,
    heavyLowerOrPlyo,
  };
}

function pushRuleAdjustment(
  list: PilotRuleAdjustment[],
  ruleId: string,
  reason: string,
  effect: string
) {
  const meta = getUnifiedRuleCitationById(ruleId);
  list.push({
    ruleId,
    ruleName: meta?.ruleName || ruleId,
    classification: meta?.classification || 'regla_prudencial',
    reason,
    effect,
  });
}

function pickCompatibleExerciseId(
  slot: SlotSpec,
  limitations: Set<JointLimitationFlag>,
  equipment: Set<EquipmentCategoryId>,
  hasShoulderIssue: boolean
): string {
  for (const id of slot.candidates) {
    const entry = EXERCISE_BY_ID.get(id);
    if (!entry) continue;
    const hasEq = entry.equipmentRequired.some((eq) => equipment.has(eq));
    const hasConflict = entry.jointStress.some((s) => limitations.has(s));
    const blockedByShoulderBarPosition = hasShoulderIssue && id === 'ex-back-squat';
    if (hasEq && !hasConflict && !blockedByShoulderBarPosition) return id;
  }
  return slot.candidates.find((id) => EXERCISE_BY_ID.has(id)) || slot.candidates[0];
}

function applyWeekProgression(
  slot: SlotSpec,
  weekNumber: 1 | 2 | 3 | 4,
  volumeMultiplier: number,
  sleepRestricted: boolean,
  hasActivePain: boolean
): { sets: number; reps: string; rir: string; progressionCue: string } {
  const w1Sets = Math.max(2, Math.round(slot.baseSets * volumeMultiplier));

  // Week 4 deload: genuine ~40% set reduction vs Week 1 (allows 1 set on 2-set exercises)
  if (weekNumber === 4) {
    const deloadSets = Math.max(1, Math.round(w1Sets * 0.6));
    return {
      sets: deloadSets,
      reps: slot.role === 'strength_primary' ? '5' : slot.baseReps,
      rir: slot.role === 'strength_primary' ? '3-4' : '3',
      progressionCue: 'Descarga (~40% menos series vs. Sem 1): mantén técnica limpia y frescura',
    };
  }

  const canIncreaseLoad = !sleepRestricted && !hasActivePain;

  if (slot.role === 'strength_primary') {
    if (weekNumber === 1) {
      return {
        sets: w1Sets,
        reps: '6',
        rir: sleepRestricted ? '3' : '2-3',
        progressionCue: 'Carga base técnica (~75–78% e1RM)',
      };
    }
    if (weekNumber === 2) {
      return {
        sets: w1Sets,
        reps: '5',
        rir: sleepRestricted ? '3' : '2',
        progressionCue: canIncreaseLoad
          ? 'Sube +2,5% solo si completaste 6 reps con RIR previsto y sin dolor'
          : 'Mantén carga (poco sueño o molestia): prioriza técnica limpia',
      };
    }
    // Week 3
    return {
      sets: w1Sets,
      reps: '4',
      rir: sleepRestricted ? '2-3' : '2',
      progressionCue: canIncreaseLoad
        ? 'Sube +2,5% vs. Sem 2 solo si completaste reps con RIR previsto y sin dolor'
        : 'Mantén carga (poco sueño o molestia): sin intentos máximos',
    };
  }

  if (weekNumber === 1) {
    return {
      sets: w1Sets,
      reps: slot.baseReps,
      rir: slot.baseRir,
      progressionCue: 'Rango inferior con técnica limpia (calibración)',
    };
  }
  if (weekNumber === 2) {
    return {
      sets: w1Sets,
      reps: slot.baseReps,
      rir: slot.baseRir,
      progressionCue: canIncreaseLoad
        ? 'Añade +1–2 reps con el mismo RIR y sin dolor'
        : 'Mantén carga y reps limpias (poco sueño o molestia)',
    };
  }
  // Week 3
  return {
    sets: sleepRestricted ? w1Sets : w1Sets + (slot.role === 'hypertrophy_compound' ? 1 : 0),
    reps: slot.baseReps,
    rir: sleepRestricted ? '2' : '1-2',
    progressionCue: canIncreaseLoad
      ? 'Sube +2,5% carga solo si completaste tope de reps con RIR previsto y sin dolor'
      : 'Mantén carga (poco sueño o molestia): prioriza control técnico',
  };
}

/**
 * Generates a single week (1..4) using the standalone Gym General pilot profile.
 */
export function generatePilotGymWeeklyPlan(
  req: PilotGymPlanRequest,
  weekNumber: 1 | 2 | 3 | 4 = 1
): PilotGymWeeklyPlan {
  const age = req.ageYears ?? 28;
  const limitations = new Set<JointLimitationFlag>(req.limitations || []);
  const painMap = req.localPainScore0To10 || {};
  const equipment = new Set<EquipmentCategoryId>(
    req.equipment || ['gym', 'home_dumbbells', 'bodyweight']
  );
  if (equipment.has('gym')) {
    equipment.add('home_dumbbells');
    equipment.add('bodyweight');
    equipment.add('suelo');
  }

  const hasStrengthGoal = req.goalIds.includes('gym_general_base_strength');
  const hasHypertrophyGoal = req.goalIds.includes('gym_general_hypertrophy');
  const appliedAdjustments: PilotRuleAdjustment[] = [];

  const baseZoneBudget = UNIFIED_LOAD_CONFIG.weeklyZoneBudgetsByLevel[req.level];
  const zoneBudgets: ZoneLoadMap = {
    hombro: baseZoneBudget,
    codo: baseZoneBudget,
    muneca: baseZoneBudget,
    rodilla: baseZoneBudget,
    espalda_baja: baseZoneBudget,
  };
  let cnsBudget = UNIFIED_LOAD_CONFIG.weeklyCnsBudgetsByLevel[req.level];

  const shoulderPainScore = painMap.hombro ?? (limitations.has('shoulder_impingement') ? 4 : 0);
  const hasShoulderIssue =
    limitations.has('shoulder_impingement') ||
    shoulderPainScore >= UNIFIED_LOAD_CONFIG.painRules.cautionMinScore;
  const hasAnyPain =
    hasShoulderIssue || Object.values(painMap).some((score) => (score || 0) > 0);

  let professionalReferralNotice: string | null = null;
  if (hasShoulderIssue) {
    limitations.add('shoulder_impingement');
    const mult = UNIFIED_LOAD_CONFIG.painRules.cautionZoneBudgetMultiplier;
    zoneBudgets.hombro = Number((zoneBudgets.hombro * mult).toFixed(1));
    professionalReferralNotice =
      'Aviso por molestia en hombro: evalúa tu dolor (0–10) durante cada ejercicio; si supera 3/10 o persiste entre sesiones, detén el ejercicio y consulta con un profesional de salud o fisioterapeuta.';
    pushRuleAdjustment(
      appliedAdjustments,
      'rule-zone-load-budgets',
      `Molestia/limitación de hombro reportada (dolor ${shoulderPainScore}/10).`,
      `Presupuesto semanal de hombro reducido ${Math.round((1 - mult) * 100)}% (a ${zoneBudgets.hombro} UCL); sustituidos presses libres, elevaciones laterales, tríceps sobre cabeza y sentadilla con barra trasera por alternativas de menor carga para el hombro.`
    );
  }

  const effectiveSleep = req.sleepHoursLastNight ?? req.chronicSleepHoursAvg;
  let volumeMultiplier = 1;
  let sleepRestricted = false;
  if (effectiveSleep !== undefined) {
    if (
      age <= UNIFIED_LOAD_CONFIG.ageMultipliers.youthMaxAge &&
      effectiveSleep < UNIFIED_LOAD_CONFIG.sleepRules.adolescentChronicWarningHours
    ) {
      sleepRestricted = true;
      volumeMultiplier *= UNIFIED_LOAD_CONFIG.sleepRules.prudentialVolumeMultiplier;
      cnsBudget = Number((cnsBudget * volumeMultiplier).toFixed(1));
      pushRuleAdjustment(
        appliedAdjustments,
        'rule-sleep-adolescent-injury',
        `Atleta adolescente (${age} años) durmiendo ${effectiveSleep} h (<${UNIFIED_LOAD_CONFIG.sleepRules.adolescentChronicWarningHours} h).`,
        `Alerta de riesgo lesivo (Milewski 2014), recorte prudencial de volumen (${Math.round((1 - volumeMultiplier) * 100)}%) y mantener carga sin subidas.`
      );
    } else if (
      age > UNIFIED_LOAD_CONFIG.ageMultipliers.youthMaxAge &&
      effectiveSleep < UNIFIED_LOAD_CONFIG.sleepRules.adultPrudentialWarningHours
    ) {
      sleepRestricted = true;
      volumeMultiplier *= UNIFIED_LOAD_CONFIG.sleepRules.prudentialVolumeMultiplier;
      cnsBudget = Number((cnsBudget * volumeMultiplier).toFixed(1));
      pushRuleAdjustment(
        appliedAdjustments,
        'rule-sleep-adult-prudential-cut',
        `Adulto durmiendo ${effectiveSleep} h (<${UNIFIED_LOAD_CONFIG.sleepRules.adultPrudentialWarningHours} h).`,
        `Recorte prudencial de volumen del ${Math.round((1 - volumeMultiplier) * 100)}%, RIR mínimo 2–3 y carga en mantenimiento (sin subir peso).`
      );
    }
  }

  if (hasHypertrophyGoal) {
    pushRuleAdjustment(
      appliedAdjustments,
      'rule-hypertrophy-volume',
      'Objetivo de ganancia muscular.',
      'Volumen semanal equilibrado con frecuencia ≥2x/semana y descarga de ~40% en semana 4.'
    );
  }
  pushRuleAdjustment(
    appliedAdjustments,
    'rule-rir-proximity',
    hasStrengthGoal && hasHypertrophyGoal
      ? 'Doble objetivo Fuerza (sentadilla, banca y peso muerto) + Músculo.'
      : 'Control de proximidad al fallo según objetivo y nivel.',
    sleepRestricted
      ? 'Básicos de fuerza en RIR 2–3 e hipertrofia en RIR 2 manteniendo carga por déficit de sueño.'
      : 'Sube carga solo al completar reps objetivo con el RIR previsto y sin dolor.'
  );

  type DayTemplate = { dayIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6; title: string; slots: SlotSpec[] };
  let splitName = '';
  let templates: DayTemplate[] = [];

  if (req.daysPerWeek === 3) {
    splitName = 'Cuerpo completo 3 días (45 min)';
    const rir = req.level === 'beginner' ? '2-3' : '1-2';
    templates = [
      {
        dayIndex: 0,
        title: 'Full Body A (Rodilla + Empuje + Tracción)',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['ex-goblet-squat', 'ex-leg-press'], baseSets: 3, baseReps: '8-10', baseRir: rir, baseRest: 120 },
          { role: 'hypertrophy_compound', candidates: ['ex-machine-chest-press', 'ex-bench-barbell'], baseSets: 3, baseReps: '8-12', baseRir: rir, baseRest: 105 },
          { role: 'hypertrophy_compound', candidates: ['ex-seated-cable-row', 'ex-db-row'], baseSets: 3, baseReps: '10-12', baseRir: rir, baseRest: 90 },
          { role: 'isolation_or_prehab', candidates: ['ex-face-pull', 'ex-lateral-raise'], baseSets: 3, baseReps: '12-15', baseRir: '2', baseRest: 60 },
        ],
      },
      {
        dayIndex: 2,
        title: 'Full Body B (Bisagra + Tracción vertical + Empuje)',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['ex-rdl-barbell', 'lib-hip-thrust'], baseSets: 3, baseReps: '8-10', baseRir: rir, baseRest: 120 },
          { role: 'hypertrophy_compound', candidates: ['ex-lat-pulldown', 'ex-strict-pullup'], baseSets: 3, baseReps: '8-12', baseRir: rir, baseRest: 90 },
          { role: 'hypertrophy_compound', candidates: ['ex-incline-db-press', 'ex-machine-chest-press'], baseSets: 3, baseReps: '8-12', baseRir: rir, baseRest: 90 },
          { role: 'isolation_or_prehab', candidates: ['lib-plancha-frontal', 'lib-bicho-muerto-dead-bug'], baseSets: 2, baseReps: '30-40s', baseRir: '2', baseRest: 60 },
        ],
      },
      {
        dayIndex: 4,
        title: 'Full Body C (Pierna + Espalda + Pecho + Brazos)',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['ex-leg-press', 'ex-goblet-squat'], baseSets: 3, baseReps: '10-12', baseRir: rir, baseRest: 120 },
          { role: 'hypertrophy_compound', candidates: ['ex-db-row', 'ex-seated-cable-row'], baseSets: 3, baseReps: '10-12', baseRir: rir, baseRest: 90 },
          { role: 'hypertrophy_compound', candidates: ['ex-cable-chest-fly', 'ex-machine-chest-press'], baseSets: 3, baseReps: '12-15', baseRir: rir, baseRest: 75 },
          { role: 'isolation_or_prehab', candidates: ['ex-biceps-curl', 'lib-curl-martillo'], baseSets: 3, baseReps: '10-12', baseRir: '2', baseRest: 60 },
        ],
      },
    ];
  } else if (req.daysPerWeek === 4) {
    splitName = 'Torso / Pierna 4 días (Frecuencia 2x)';
    const rir = sleepRestricted ? '2-3' : '1-2';
    templates = [
      {
        dayIndex: 0,
        title: 'Torso A (Empuje + Tracción horizontal)',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['ex-bench-barbell', 'ex-machine-chest-press'], baseSets: 4, baseReps: '8-10', baseRir: rir, baseRest: 120 },
          { role: 'hypertrophy_compound', candidates: ['ex-seated-cable-row', 'ex-db-row'], baseSets: 3, baseReps: '8-12', baseRir: rir, baseRest: 105 },
          { role: 'hypertrophy_compound', candidates: ['ex-incline-db-press', 'ex-cable-chest-fly'], baseSets: 3, baseReps: '10-12', baseRir: rir, baseRest: 90 },
          { role: 'isolation_or_prehab', candidates: ['ex-face-pull'], baseSets: 3, baseReps: '15', baseRir: '2', baseRest: 60 },
          { role: 'isolation_or_prehab', candidates: ['ex-biceps-curl', 'lib-curl-martillo'], baseSets: 3, baseReps: '10-12', baseRir: rir, baseRest: 60 },
        ],
      },
      {
        dayIndex: 1,
        title: 'Pierna A (Cuádriceps + Isquios)',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['ex-back-squat', 'ex-hack-squat', 'ex-leg-press'], baseSets: 3, baseReps: '6-8', baseRir: '2', baseRest: 150, swapOnShoulderDiscomfort: true },
          { role: 'hypertrophy_compound', candidates: ['ex-rdl-barbell', 'lib-hip-thrust'], baseSets: 3, baseReps: '8-10', baseRir: '2', baseRest: 120 },
          { role: 'isolation_or_prehab', candidates: ['ex-seated-leg-curl', 'ex-leg-curl'], baseSets: 2, baseReps: '10-12', baseRir: rir, baseRest: 75 },
          { role: 'isolation_or_prehab', candidates: ['lib-elevacion-de-talones-de-pie'], baseSets: 2, baseReps: '12-15', baseRir: rir, baseRest: 60 },
        ],
      },
      {
        dayIndex: 3,
        title: 'Torso B (Tracción vertical + Empuje)',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['ex-lat-pulldown', 'ex-strict-pullup'], baseSets: 4, baseReps: '8-12', baseRir: rir, baseRest: 105 },
          { role: 'hypertrophy_compound', candidates: ['ex-ohp-barbell', 'ex-machine-chest-press'], baseSets: 3, baseReps: '8-10', baseRir: rir, baseRest: 120 },
          { role: 'hypertrophy_compound', candidates: ['ex-db-row', 'ex-seated-cable-row'], baseSets: 3, baseReps: '10-12', baseRir: rir, baseRest: 90 },
          { role: 'isolation_or_prehab', candidates: ['ex-lateral-raise', 'ex-face-pull'], baseSets: 3, baseReps: '12-15', baseRir: '2', baseRest: 60 },
          { role: 'isolation_or_prehab', candidates: ['ex-triceps-overhead', 'lib-curl-martillo'], baseSets: 3, baseReps: '10-12', baseRir: rir, baseRest: 60 },
        ],
      },
      {
        dayIndex: 4,
        title: 'Pierna B (Cadena posterior + Core)',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['lib-hip-thrust', 'ex-rdl-barbell'], baseSets: 3, baseReps: '8-10', baseRir: rir, baseRest: 120 },
          { role: 'hypertrophy_compound', candidates: ['ex-leg-press', 'ex-goblet-squat'], baseSets: 3, baseReps: '10-12', baseRir: rir, baseRest: 120 },
          { role: 'isolation_or_prehab', candidates: ['ex-leg-curl', 'ex-seated-leg-curl'], baseSets: 2, baseReps: '10-12', baseRir: rir, baseRest: 75 },
          { role: 'isolation_or_prehab', candidates: ['lib-bicho-muerto-dead-bug', 'lib-plancha-frontal'], baseSets: 3, baseReps: '10/lado', baseRir: '2', baseRest: 60 },
        ],
      },
    ];
  } else {
    splitName = 'Conjugado 5 días (Fuerza S/B/D + Hipertrofia)';
    const hypRir = sleepRestricted ? '2' : '1-2';
    templates = [
      {
        dayIndex: 0,
        title: 'Día 1 · Fuerza Torso (Press Banca)',
        slots: [
          { role: 'strength_primary', candidates: ['ex-bench-barbell', 'ex-machine-chest-press'], baseSets: 4, baseReps: '4-6', baseRir: '2-3', baseRest: 180 },
          { role: 'hypertrophy_compound', candidates: ['ex-barbell-row', 'ex-seated-cable-row'], baseSets: 4, baseReps: '6-8', baseRir: hypRir, baseRest: 150 },
          { role: 'hypertrophy_compound', candidates: ['ex-incline-db-press', 'ex-machine-chest-press'], baseSets: 3, baseReps: '8-10', baseRir: hypRir, baseRest: 105 },
          { role: 'isolation_or_prehab', candidates: ['ex-face-pull'], baseSets: 3, baseReps: '15', baseRir: '2', baseRest: 60 },
        ],
      },
      {
        dayIndex: 1,
        title: 'Día 2 · Fuerza Pierna (Sentadilla)',
        slots: [
          { role: 'strength_primary', candidates: ['ex-back-squat', 'ex-hack-squat', 'ex-leg-press'], baseSets: 4, baseReps: '4-6', baseRir: '2-3', baseRest: 180, swapOnShoulderDiscomfort: true },
          { role: 'hypertrophy_compound', candidates: ['ex-rdl-barbell', 'lib-hip-thrust'], baseSets: 3, baseReps: '8-10', baseRir: hypRir, baseRest: 120 },
          { role: 'isolation_or_prehab', candidates: ['ex-seated-leg-curl', 'ex-leg-curl'], baseSets: 3, baseReps: '10-12', baseRir: hypRir, baseRest: 75 },
          { role: 'isolation_or_prehab', candidates: ['lib-elevacion-de-talones-de-pie'], baseSets: 2, baseReps: '12-15', baseRir: hypRir, baseRest: 60 },
        ],
      },
      {
        dayIndex: 2,
        title: 'Día 3 · Hipertrofia Empuje',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['ex-incline-db-press', 'ex-machine-chest-press'], baseSets: 3, baseReps: '8-10', baseRir: hypRir, baseRest: 105 },
          { role: 'hypertrophy_compound', candidates: ['ex-ohp-barbell', 'ex-machine-chest-press'], baseSets: 3, baseReps: '8-10', baseRir: hypRir, baseRest: 120 },
          { role: 'isolation_or_prehab', candidates: ['ex-cable-chest-fly'], baseSets: 3, baseReps: '12-15', baseRir: hypRir, baseRest: 75 },
          { role: 'isolation_or_prehab', candidates: ['ex-lateral-raise', 'ex-face-pull'], baseSets: 3, baseReps: '12-15', baseRir: hypRir, baseRest: 60 },
          { role: 'isolation_or_prehab', candidates: ['ex-triceps-overhead', 'lib-curl-martillo'], baseSets: 3, baseReps: '10-12', baseRir: hypRir, baseRest: 75 },
        ],
      },
      {
        dayIndex: 4,
        title: 'Día 4 · Hipertrofia Tracción',
        slots: [
          { role: 'hypertrophy_compound', candidates: ['ex-lat-pulldown', 'ex-strict-pullup'], baseSets: 4, baseReps: '8-12', baseRir: hypRir, baseRest: 105 },
          { role: 'hypertrophy_compound', candidates: ['ex-seated-cable-row', 'ex-db-row'], baseSets: 4, baseReps: '10-12', baseRir: hypRir, baseRest: 90 },
          { role: 'hypertrophy_compound', candidates: ['ex-db-row', 'ex-seated-cable-row'], baseSets: 3, baseReps: '10-12', baseRir: hypRir, baseRest: 90 },
          { role: 'isolation_or_prehab', candidates: ['ex-biceps-curl', 'lib-curl-martillo'], baseSets: 3, baseReps: '10-12', baseRir: hypRir, baseRest: 60 },
        ],
      },
      {
        dayIndex: 5,
        title: 'Día 5 · Fuerza Bisagra (Peso Muerto) + Pierna',
        slots: [
          { role: 'strength_primary', candidates: ['lib-peso-muerto-convencional', 'lib-peso-muerto-con-barra-hexagonal', 'ex-rdl-barbell'], baseSets: 4, baseReps: '4-6', baseRir: '2-3', baseRest: 180 },
          { role: 'hypertrophy_compound', candidates: ['ex-leg-press', 'ex-hack-squat'], baseSets: 3, baseReps: '10-12', baseRir: hypRir, baseRest: 120 },
          { role: 'hypertrophy_compound', candidates: ['ex-bulgarian-split', 'ex-goblet-squat'], baseSets: 2, baseReps: '10/lado', baseRir: hypRir, baseRest: 90 },
          { role: 'isolation_or_prehab', candidates: ['lib-bicho-muerto-dead-bug', 'lib-plancha-frontal'], baseSets: 2, baseReps: '10/lado', baseRir: '2', baseRest: 60 },
        ],
      },
    ];
  }

  const warmupMinutes = req.sessionMinutes <= 45 ? 6 : 8;
  const maxExercises = req.sessionMinutes <= 45 ? 4 : 5;

  const sessions: PilotGymSession[] = templates.map((tpl, idx) => {
    const selectedSlots = tpl.slots.slice(0, maxExercises);
    const exercises: PilotGymExercisePrescription[] = selectedSlots.map((slot) => {
      const exerciseId = pickCompatibleExerciseId(slot, limitations, equipment, hasShoulderIssue);
      const entry = EXERCISE_BY_ID.get(exerciseId)!;
      const prog = applyWeekProgression(
        slot,
        weekNumber,
        volumeMultiplier,
        sleepRestricted,
        hasAnyPain
      );
      const loadProfile = buildLoadForExercise(exerciseId, prog.sets);

      const wasSwappedForShoulder = hasShoulderIssue && slot.candidates[0] !== exerciseId;
      const note = wasSwappedForShoulder
        ? slot.swapOnShoulderDiscomfort
          ? 'Alternativa de menor carga para el hombro (sin barra trasera sobre hombros)'
          : 'Alternativa de menor carga para el hombro'
        : sleepRestricted && slot.role === 'strength_primary'
          ? 'Volumen recortado (-20%), RIR conservador y carga mantenida por déficit de sueño'
          : undefined;

      const inSessionPainPrompt =
        hasShoulderIssue && loadProfile.zones.hombro > 0
          ? '¿Dolor en el hombro durante la serie (0–10)? Si supera 3/10 o persiste, detén el ejercicio y consulta a un profesional.'
          : undefined;

      return {
        exerciseId,
        name: entry.name,
        muscleGroup: entry.muscleGroup,
        role: slot.role,
        sets: prog.sets,
        reps: prog.reps,
        targetRir: prog.rir,
        restSeconds: slot.baseRest,
        progressionCue: prog.progressionCue,
        loadProfile,
        ...(note ? { note } : {}),
        ...(inSessionPainPrompt ? { inSessionPainPrompt } : {}),
      };
    });

    // Fit session HONESTLY into req.sessionMinutes (no fake Math.min clamp!).
    // Regla estricta: NUNCA acortar descansos de Sentadilla, Press Banca o Peso Muerto
    // (ni de ningún básico strength_primary) para encajar el tiempo; quitar antes accesorios.
    const PROTECTED_REST_IDS = new Set([
      'ex-back-squat',
      'ex-bench-barbell',
      'lib-peso-muerto-convencional',
      'lib-peso-muerto-con-barra-hexagonal',
    ]);
    let realMinutes = calculateRealSessionMinutes(exercises, warmupMinutes);
    for (let guard = 0; guard < 25 && realMinutes > req.sessionMinutes; guard += 1) {
      let adjusted = false;

      // 1. Primero: recortar series de accesorios (isolation_or_prehab) o quitar el accesorio completo
      for (let i = exercises.length - 1; i >= 0; i -= 1) {
        const ex = exercises[i];
        if (ex.role !== 'isolation_or_prehab') continue;
        if (ex.sets > 2) {
          ex.sets -= 1;
          ex.loadProfile = buildLoadForExercise(ex.exerciseId, ex.sets);
        } else {
          exercises.splice(i, 1);
        }
        adjusted = true;
        break;
      }

      // 2. Segundo (solo si ya no quedan accesorios): acortar descanso solo en compuestos NO protegidos
      if (!adjusted) {
        for (let i = exercises.length - 1; i >= 0; i -= 1) {
          const ex = exercises[i];
          if (ex.role === 'strength_primary' || PROTECTED_REST_IDS.has(ex.exerciseId)) continue;
          const minRest = 75;
          if (ex.restSeconds > minRest) {
            ex.restSeconds = Math.max(minRest, ex.restSeconds - 15);
            adjusted = true;
            break;
          }
        }
      }

      // 3. Tercero: recortar series en compuestos secundarios (hypertrophy_compound)
      if (!adjusted) {
        for (let i = exercises.length - 1; i >= 0; i -= 1) {
          const ex = exercises[i];
          if (ex.role !== 'hypertrophy_compound') continue;
          if (ex.sets > 2) {
            ex.sets -= 1;
            ex.loadProfile = buildLoadForExercise(ex.exerciseId, ex.sets);
            adjusted = true;
            break;
          }
        }
      }

      // 4. Último recurso: quitar un compuesto secundario no protegido si aún excede el tiempo
      if (!adjusted) {
        for (let i = exercises.length - 1; i >= 0; i -= 1) {
          const ex = exercises[i];
          if (
            ex.role === 'hypertrophy_compound' &&
            !PROTECTED_REST_IDS.has(ex.exerciseId) &&
            exercises.length > 2
          ) {
            exercises.splice(i, 1);
            adjusted = true;
            break;
          }
        }
      }

      // 5. Extremo (sesiones muy cortas): reducir series de strength_primary manteniendo su descanso intacto
      if (!adjusted) {
        for (let i = exercises.length - 1; i >= 0; i -= 1) {
          const ex = exercises[i];
          if (ex.sets > 2) {
            ex.sets -= 1;
            ex.loadProfile = buildLoadForExercise(ex.exerciseId, ex.sets);
            adjusted = true;
            break;
          }
        }
      }

      if (!adjusted) break;
      realMinutes = calculateRealSessionMinutes(exercises, warmupMinutes);
    }

    const sessionLoad = sumZoneLoads(exercises.map((e) => e.loadProfile));
    return {
      id: `pilot-gym-w${weekNumber}-s${idx + 1}`,
      dayIndex: tpl.dayIndex,
      dayLabel: DAY_LABELS[tpl.dayIndex],
      title: tpl.title,
      warmupMinutes,
      estimatedMinutes: realMinutes,
      exercises,
      sessionLoad,
    };
  });

  // Enforce ONLY local joint zone budgets (e.g. injured shoulder). CNS NEVER trims sets!
  const recomputeTotals = () => sumZoneLoads(sessions.map((s) => s.sessionLoad));
  let totals = recomputeTotals();
  for (let pass = 0; pass < 30; pass += 1) {
    const overZones = (Object.keys(zoneBudgets) as JointLoadZone[]).filter(
      (z) => totals.zones[z] > zoneBudgets[z]
    );
    if (overZones.length === 0) break;

    let bestCandidate: { session: PilotGymSession; ex: PilotGymExercisePrescription; score: number } | null =
      null;
    for (const session of sessions) {
      for (const ex of session.exercises) {
        if (ex.sets <= 1) continue;
        const hitsOverZone = overZones.some((z) => ex.loadProfile.zones[z] > 0);
        if (!hitsOverZone) continue;
        const rolePriority =
          ex.role === 'isolation_or_prehab' ? 20 : ex.role === 'hypertrophy_compound' ? 10 : 0;
        const score = rolePriority + ex.sets * 3;
        if (!bestCandidate || score > bestCandidate.score) {
          bestCandidate = { session, ex, score };
        }
      }
    }
    if (!bestCandidate) break;
    bestCandidate.ex.sets -= 1;
    bestCandidate.ex.loadProfile = buildLoadForExercise(
      bestCandidate.ex.exerciseId,
      bestCandidate.ex.sets
    );
    bestCandidate.session.sessionLoad = sumZoneLoads(
      bestCandidate.session.exercises.map((e) => e.loadProfile)
    );
    bestCandidate.session.estimatedMinutes = calculateRealSessionMinutes(
      bestCandidate.session.exercises,
      bestCandidate.session.warmupMinutes
    );
    totals = recomputeTotals();
  }

  for (const z of Object.keys(totals.zones) as JointLoadZone[]) {
    totals.zones[z] = Number(totals.zones[z].toFixed(2));
  }
  totals.cns = Number(totals.cns.toFixed(2));

  const internalCnsMetrics: InternalCnsMetrics = {
    weeklyCnsLoad: totals.cns,
    cnsBudget,
    exceedsThreshold: totals.cns > cnsBudget,
    internalNote:
      totals.cns > cnsBudget
        ? `Dato interno SNC (${totals.cns}/${cnsBudget}): no se muestra al usuario ni recorta series.`
        : null,
  };

  const weeklySetsByMuscle: Record<LiftMuscleGroup, number> = {
    Pecho: 0,
    Espalda: 0,
    Hombros: 0,
    Piernas: 0,
    Brazos: 0,
    Core: 0,
    'Full Body': 0,
  };
  for (const s of sessions) {
    for (const ex of s.exercises) {
      weeklySetsByMuscle[ex.muscleGroup] = (weeklySetsByMuscle[ex.muscleGroup] || 0) + ex.sets;
    }
  }

  const muscleBalanceSummary = hasShoulderIssue
    ? `Equilibrio adaptado por molestia de hombro: Espalda (${weeklySetsByMuscle.Espalda}) y Piernas (${weeklySetsByMuscle.Piernas}) lideran el volumen; Pecho (${weeklySetsByMuscle.Pecho}) y Hombros (${weeklySetsByMuscle.Hombros}, enfocado en deltoide posterior/face pull) se mantienen moderados para reducir carga articular.`
    : req.daysPerWeek === 3
      ? `Equilibrio 1:1:1 en grandes grupos (Pecho ${weeklySetsByMuscle.Pecho}, Espalda ${weeklySetsByMuscle.Espalda}, Piernas ${weeklySetsByMuscle.Piernas}); Hombros (${weeklySetsByMuscle.Hombros}), Brazos (${weeklySetsByMuscle.Brazos}) y Core (${weeklySetsByMuscle.Core}) llevan menos series directas por el tope de ${req.sessionMinutes} min y el estímulo indirecto en presses y remos.`
      : `Equilibrio fuerza + hipertrofia en grandes grupos (Pecho ${weeklySetsByMuscle.Pecho}, Espalda ${weeklySetsByMuscle.Espalda}, Piernas ${weeklySetsByMuscle.Piernas}) con trabajo directo de Hombros (${weeklySetsByMuscle.Hombros}) y Brazos (${weeklySetsByMuscle.Brazos})${
          sleepRestricted ? ', escalado proporcionalmente (-20%) por déficit de sueño.' : '.'
        }`;

  const scheduledForValidation: ScheduledTrainingSession[] = sessions.map((s) => ({
    id: s.id,
    label: s.title,
    dayIndex: s.dayIndex,
    loadProfile: s.sessionLoad,
  }));
  const scheduleViolations = validateWeeklySchedule(scheduledForValidation, []);

  return {
    profileId: PILOT_GYM_GENERAL_PROFILE.id,
    weekNumber,
    weekPhaseLabel: WEEK_PHASE_LABELS[weekNumber],
    splitName,
    goalIds: req.goalIds,
    sessions,
    weeklySetsByMuscle,
    muscleBalanceSummary,
    weeklyZoneLoads: totals.zones,
    zoneBudgets,
    internalCnsMetrics,
    professionalReferralNotice,
    appliedAdjustments,
    scheduleViolations,
  };
}

/**
 * Generates a full 4-week mesocycle block (Base -> Acumulación -> Intensificación -> Descarga ~40%)
 * for the Gym General pilot profile.
 */
export function generatePilotGym4WeekBlock(req: PilotGymPlanRequest): PilotGym4WeekBlock {
  const w1 = generatePilotGymWeeklyPlan(req, 1);
  const w2 = generatePilotGymWeeklyPlan(req, 2);
  const w3 = generatePilotGymWeeklyPlan(req, 3);
  const w4 = generatePilotGymWeeklyPlan(req, 4);
  return {
    profileId: PILOT_GYM_GENERAL_PROFILE.id,
    splitName: w1.splitName,
    goalIds: req.goalIds,
    weeks: [w1, w2, w3, w4],
  };
}
