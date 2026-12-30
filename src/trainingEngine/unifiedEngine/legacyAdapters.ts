import { ENGINE_OBJECTIVES } from '../objectives.js';
import { SPORTS_CATALOG, type SportDefinition } from '../sportsCatalog.js';
import type { ExerciseQualityTag, JointLimitationFlag, ObjectiveDefinition } from '../types.js';
import { UNIFIED_LOAD_CONFIG } from './loadConfig.js';
import type {
  JointLoadZone,
  MeasurableTestSpec,
  QualityWeightMap,
  UnifiedGoalSpec,
  UnifiedSportDomainProfile,
} from './types.js';

export const UNVALIDATED_SPORT_NOTICE =
  'Deporte no validado aún por un entrenador: este perfil usa una estructura general provisional. Revisa cargas y sensaciones con tu entrenador antes de aplicarlo.';

function mapJointFlagsToZones(flags: readonly JointLimitationFlag[]): JointLoadZone[] {
  const zones = new Set<JointLoadZone>();
  for (const f of flags) {
    if (f === 'shoulder_impingement') zones.add('hombro');
    if (f === 'elbow_tendonitis') zones.add('codo');
    if (f === 'wrist_pain') zones.add('muneca');
    if (f === 'knee_pain' || f === 'ankle_mobility') zones.add('rodilla');
    if (f === 'lower_back' || f === 'hamstring_tightness') zones.add('espalda_baja');
  }
  return zones.size > 0 ? Array.from(zones) : ['hombro', 'rodilla'];
}

function mapQualityTagsToWeights(tags: readonly ExerciseQualityTag[]): QualityWeightMap {
  const weights: QualityWeightMap = {
    fuerza: 0.2,
    potencia: 0.15,
    velocidad: 0.15,
    tecnica: 0.15,
    resistencia: 0.2,
    movilidad: 0.15,
  };
  if (tags.length === 0) return weights;

  const raw: QualityWeightMap = {
    fuerza: 0,
    potencia: 0,
    velocidad: 0,
    tecnica: 0,
    resistencia: 0,
    movilidad: 0,
  };
  for (const tag of tags) {
    if (tag === 'fuerza') raw.fuerza += 1;
    else if (tag === 'potencia') raw.potencia += 1;
    else if (tag === 'velocidad' || tag === 'agilidad') raw.velocidad += 1;
    else if (tag === 'equilibrio') raw.tecnica += 1;
    else if (tag === 'resistencia') raw.resistencia += 1;
    else if (tag === 'movilidad') raw.movilidad += 1;
  }

  const sum = Object.values(raw).reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights;
  return {
    fuerza: Number((raw.fuerza / sum).toFixed(2)),
    potencia: Number((raw.potencia / sum).toFixed(2)),
    velocidad: Number((raw.velocidad / sum).toFixed(2)),
    tecnica: Number((raw.tecnica / sum).toFixed(2)),
    resistencia: Number((raw.resistencia / sum).toFixed(2)),
    movilidad: Number((raw.movilidad / sum).toFixed(2)),
  };
}

function defaultTestForObjective(obj: ObjectiveDefinition): MeasurableTestSpec {
  if (obj.targetSkillId) {
    return {
      id: `test-${obj.id}`,
      label: `Tiempo máximo limpio en etapa actual (${obj.shortLabel})`,
      metric: 'hold_seconds',
      unit: 'seconds',
      protocol: 'Mejor serie isométrica con técnica limpia y articulaciones alineadas.',
    };
  }
  if (obj.disciplineId === 'strength' || obj.disciplineId === 'hypertrophy') {
    return {
      id: `test-${obj.id}`,
      label: `e1RM / carga progresiva (${obj.shortLabel})`,
      metric: 'estimated_1rm_kg',
      unit: 'kg',
      protocol: 'Registro de peso y repeticiones con RIR 1–3 en ejercicios principales.',
    };
  }
  if (obj.disciplineId === 'endurance' || obj.disciplineId === 'conditioning') {
    return {
      id: `test-${obj.id}`,
      label: `Rendimiento aeróbico / tiempo objetivo (${obj.shortLabel})`,
      metric: 'time_trial_minutes',
      unit: 'minutes',
      protocol: 'Prueba de tiempo o ritmo sostenible en zona objetivo.',
    };
  }
  if (obj.disciplineId === 'speed_power') {
    return {
      id: `test-${obj.id}`,
      label: `Prueba de potencia / velocidad (${obj.shortLabel})`,
      metric: 'jump_or_sprint',
      unit: obj.id === 'pwr_sprint' ? 'seconds' : 'cm',
      protocol: 'Mejor intento fresco con descanso completo entre repeticiones.',
    };
  }
  if (obj.disciplineId === 'mobility') {
    return {
      id: `test-${obj.id}`,
      label: `Rango articular activo (${obj.shortLabel})`,
      metric: 'active_rom_score',
      unit: 'score_1_5',
      protocol: 'Evaluación de control en rango final sin compensaciones ni dolor.',
    };
  }
  return {
    id: `test-${obj.id}`,
    label: `Evaluación base (${obj.shortLabel})`,
    metric: 'repetitions_or_performance',
    unit: 'reps',
    protocol: 'Prueba estandarizada del patrón principal con técnica limpia.',
  };
}

/**
 * Adapts an existing `ObjectiveDefinition` into `UnifiedGoalSpec` preserving its exact ID.
 */
export function adaptLegacyObjectiveToUnifiedGoal(obj: ObjectiveDefinition): UnifiedGoalSpec {
  const isSkill = Boolean(obj.targetSkillId);
  const isHypertrophyOrStrength =
    obj.disciplineId === 'hypertrophy' || obj.disciplineId === 'strength';
  const qualityWeights: QualityWeightMap = isSkill
    ? { fuerza: 0.4, potencia: 0.1, velocidad: 0, tecnica: 0.35, resistencia: 0, movilidad: 0.15 }
    : obj.disciplineId === 'hypertrophy'
      ? { fuerza: 0.65, potencia: 0.05, velocidad: 0, tecnica: 0.15, resistencia: 0.05, movilidad: 0.1 }
      : obj.disciplineId === 'strength'
        ? { fuerza: 0.75, potencia: 0.1, velocidad: 0, tecnica: 0.1, resistencia: 0, movilidad: 0.05 }
        : obj.disciplineId === 'endurance' || obj.disciplineId === 'conditioning'
          ? { fuerza: 0.2, potencia: 0.05, velocidad: 0.1, tecnica: 0.1, resistencia: 0.5, movilidad: 0.05 }
          : obj.disciplineId === 'speed_power'
            ? { fuerza: 0.25, potencia: 0.35, velocidad: 0.3, tecnica: 0.05, resistencia: 0, movilidad: 0.05 }
            : obj.disciplineId === 'mobility'
              ? { fuerza: 0.15, potencia: 0, velocidad: 0, tecnica: 0.25, resistencia: 0, movilidad: 0.6 }
              : { fuerza: 0.3, potencia: 0.2, velocidad: 0.15, tecnica: 0.15, resistencia: 0.1, movilidad: 0.1 };

  return {
    id: obj.id,
    legacyObjectiveId: obj.id,
    label: obj.label,
    shortLabel: obj.shortLabel,
    description: obj.description,
    measurableTest: defaultTestForObjective(obj),
    qualityWeights,
    primaryJointZones: isSkill
      ? ['hombro', 'codo', 'muneca']
      : isHypertrophyOrStrength
        ? ['hombro', 'rodilla', 'espalda_baja']
        : ['rodilla', 'hombro', 'espalda_baja'],
    cnsDemand: isSkill || obj.disciplineId === 'strength' || obj.disciplineId === 'speed_power' ? 4 : 3,
    minMaintenanceDoseRatio: UNIFIED_LOAD_CONFIG.maintenanceDose.youngAdultRatio,
    evidenceRuleIds: isHypertrophyOrStrength
      ? ['rule-hypertrophy-volume', 'rule-rir-proximity', 'rule-maintenance-dose']
      : isSkill
        ? ['rule-straight-arm-48h', 'rule-maintenance-dose']
        : ['rule-maintenance-dose', 'rule-zone-load-budgets'],
  };
}

/**
 * Adapts an existing `SportDefinition` into `UnifiedSportDomainProfile`,
 * preserving its exact ID and ALWAYS starting as `validationStatus: 'no_validado'`
 * until reviewed and signed off by a qualified coach.
 */
export function adaptLegacySportToUnifiedProfile(
  sport: SportDefinition
): UnifiedSportDomainProfile {
  const zones = mapJointFlagsToZones(sport.jointFlags);
  const weights = mapQualityTagsToWeights(sport.capacidadesQualities);

  const defaultGoal: UnifiedGoalSpec = {
    id: `${sport.id}__general`,
    legacyObjectiveId: 'spt_sport_specific',
    label: `Preparación física general para ${sport.nombre}`,
    shortLabel: sport.nombre,
    description: sport.enfasis,
    measurableTest: {
      id: `test-${sport.id}-general`,
      label: `Evaluación física base de ${sport.nombre}`,
      metric: 'sport_baseline',
      unit: 'score_1_5',
      protocol: 'Prueba específica pendiente de validación por entrenador de la disciplina.',
    },
    qualityWeights: weights,
    primaryJointZones: zones,
    cnsDemand: 3,
    minMaintenanceDoseRatio: UNIFIED_LOAD_CONFIG.maintenanceDose.youngAdultRatio,
    evidenceRuleIds: ['rule-pre-event-lower-24h', 'rule-zone-load-budgets'],
  };

  return {
    id: sport.id,
    legacySportId: sport.id,
    legacyDisciplineId: sport.defaultDisciplineId,
    nombre: sport.nombre,
    domainType: 'sport',
    validationStatus: 'no_validado',
    validationNotice: UNVALIDATED_SPORT_NOTICE,
    subGoals: [defaultGoal],
    recommendedEquipment: [...sport.recommendedEquipment],
    jointRiskFlags: [...sport.jointFlags],
    externalPracticeLoadPerSession: {
      zones: { ...UNIFIED_LOAD_CONFIG.defaultExternalLoads.practicePerSession.zones },
      cns: UNIFIED_LOAD_CONFIG.defaultExternalLoads.practicePerSession.cns,
      heavyStraightArm: false,
      heavyLowerOrPlyo: false,
    },
    externalMatchLoad: {
      zones: { ...UNIFIED_LOAD_CONFIG.defaultExternalLoads.matchPerEvent.zones },
      cns: UNIFIED_LOAD_CONFIG.defaultExternalLoads.matchPerEvent.cns,
      heavyStraightArm: false,
      heavyLowerOrPlyo: true,
    },
  };
}

export function getAllAdaptedLegacySports(): UnifiedSportDomainProfile[] {
  return SPORTS_CATALOG.map(adaptLegacySportToUnifiedProfile);
}

export function getAllAdaptedLegacyObjectives(): UnifiedGoalSpec[] {
  return ENGINE_OBJECTIVES.map(adaptLegacyObjectiveToUnifiedGoal);
}
