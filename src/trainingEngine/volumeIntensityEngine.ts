import type { FitnessLevel, LiftMuscleGroup } from '../types.js';
import type {
  EngineDisciplineId,
  EngineExerciseEntry,
  InitialCapacityAssessment,
} from './types.js';
import {
  computeAdaptiveDeloadMultiplier,
  evaluateMuscleVolumeRP,
  type RpIndividualResponseSignal,
  type RpVolumeEvaluation,
} from '../../shared/skills/rpTrainingSkill.js';

export type IntensificationProtocolId =
  | 'none'
  | 'drop_set'
  | 'rest_pause'
  | 'myo_reps'
  | 'cluster'
  | 'tempo_eccentric';

export interface IntensificationRecommendation {
  protocol: IntensificationProtocolId;
  label: string;
  allowed: boolean;
  maxWeeklyAcceleratedSets: number;
  applicableTo:
    | 'isolation_accessory_only'
    | 'non_axial_compound'
    | 'primary_cluster_or_tempo'
    | 'none';
  safetyLimitNote: string;
  excludedReasons: string[];
}

export interface VolumeIntensityPrescription {
  weeklySetsPerMuscle: Partial<Record<LiftMuscleGroup, number>>;
  primarySetsPerExercise: number;
  accessorySetsPerExercise: number;
  primaryRepRange: string;
  accessoryRepRange: string;
  primaryRestSeconds: number;
  accessoryRestSeconds: number;
  targetRpe: number;
  targetRir: number;
  isometricHoldSeconds: number;
  loadPercentageNote: string;
  deloadApplied: boolean;
  intensificationRecommendation: IntensificationRecommendation;
  rpVolumeEvaluations?: RpVolumeEvaluation[];
}

export function resolveIntensificationProtocol(params: {
  disciplineId: EngineDisciplineId;
  subTrack?: string;
  objectiveId: string;
  level: FitnessLevel;
  deloadApplied: boolean;
  sessionDurationMin: number;
}): IntensificationRecommendation {
  const excludedReasons: string[] = [];

  if (params.deloadApplied) {
    excludedReasons.push('Semana de descarga activa: prohibido llevar series al fallo o usar intensificadores.');
  }
  if (params.level === 'beginner') {
    excludedReasons.push('Nivel principiante: priorizar técnica estable y sobrecarga lineal sin técnicas de fallo metabólico.');
  }
  if (
    params.disciplineId === 'speed_power' ||
    params.disciplineId === 'gymnastics' ||
    (params.disciplineId === 'calisthenics' && params.subTrack === 'skills')
  ) {
    excludedReasons.push(
      'Disciplina técnica/neural/isométrica: requiere frescura del sistema nervioso y tendones sin fatiga residual al fallo.'
    );
  }

  if (excludedReasons.length > 0) {
    return {
      protocol: 'none',
      label: 'Sin protocolos de intensificación (series rectas limpias)',
      allowed: false,
      maxWeeklyAcceleratedSets: 0,
      applicableTo: 'none',
      safetyLimitNote:
        'Mantener series rectas con RIR controlado (1–3) sin drop sets ni rest-pause para proteger técnica y recuperación.',
      excludedReasons,
    };
  }

  if (params.disciplineId === 'strength' || params.disciplineId === 'weighted_calisthenics') {
    if (params.level === 'advanced') {
      return {
        protocol: 'cluster',
        label: 'Cluster Sets controlados (pausas intra-serie 15–20s)',
        allowed: true,
        maxWeeklyAcceleratedSets: 2,
        applicableTo: 'primary_cluster_or_tempo',
        safetyLimitNote:
          'Máximo 2 series cluster/semana en un ejercicio principal no fatigante, manteniendo 1–2 reps en reserva sin colapso técnico.',
        excludedReasons: [
          'Prohibido drop sets o fallo concéntrico en sentadillas, peso muerto o básicos con carga axial alta.',
        ],
      };
    }
    return {
      protocol: 'tempo_eccentric',
      label: 'Tempo excéntrico controlado (3–4s)',
      allowed: true,
      maxWeeklyAcceleratedSets: 2,
      applicableTo: 'primary_cluster_or_tempo',
      safetyLimitNote:
        'Aplicar solo en 1–2 series de accesorios estables (RPE ≤ 8) evitando fallo técnico.',
      excludedReasons: ['Evitar rest-pause/drop sets en levantamientos pesados de fuerza.'],
    };
  }

  if (params.disciplineId === 'hypertrophy') {
    const useMyo = params.sessionDurationMin <= 45 || params.objectiveId === 'hyp_specialization';
    return {
      protocol: useMyo ? 'myo_reps' : 'drop_set',
      label: useMyo
        ? 'Myo-Reps en accesorios de aislamiento'
        : 'Drop Set controlado (última serie de accesorio)',
      allowed: true,
      maxWeeklyAcceleratedSets: params.level === 'advanced' ? 4 : 2,
      applicableTo: 'isolation_accessory_only',
      safetyLimitNote: `Límite máximo: ${params.level === 'advanced' ? 4 : 2} series intensificadas/semana, exclusivamente en la última serie de máquinas, poleas o aislamiento (RIR 0–1).`,
      excludedReasons: [
        'Excluidos multiarticulares axiales pesados (sentadillas libres, bisagras con barra, presses pesados).',
      ],
    };
  }

  return {
    protocol: 'tempo_eccentric',
    label: 'Pausa isométrica o excéntrica lenta (2–3s)',
    allowed: true,
    maxWeeklyAcceleratedSets: 2,
    applicableTo: 'non_axial_compound',
    safetyLimitNote:
      'Máximo 2 series semanales con excéntrica de 3s en básicos controlados; sin llegar al fallo postural.',
    excludedReasons: ['Evitar fallo concéntrico en habilidades o patrones con estrés de muñeca/hombro.'],
  };
}

const AXIAL_SPINAL_LOAD_PATTERN = /(sentadilla|squat|peso muerto|deadlift|rdl|remo con barra|barbell row|press militar)/i;
const ISOLATION_SAFE_PATTERN = /(curl|extensi[oó]n|elevaciones|face pull|cruces|polea|femoral|gemelo|tr[ií]ceps|b[ií]ceps)/i;

export function canApplyIntensificationToExercise(
  entry: EngineExerciseEntry,
  recommendation: IntensificationRecommendation
): boolean {
  if (!recommendation.allowed || recommendation.protocol === 'none') return false;
  if (entry.loadType === 'isometric' || entry.skillId) return false;
  if (AXIAL_SPINAL_LOAD_PATTERN.test(entry.name) && recommendation.protocol !== 'cluster') {
    return false;
  }
  if (recommendation.applicableTo === 'isolation_accessory_only') {
    return ISOLATION_SAFE_PATTERN.test(entry.name) && entry.difficulty !== 'advanced';
  }
  if (recommendation.applicableTo === 'primary_cluster_or_tempo') {
    return recommendation.protocol === 'cluster'
      ? entry.loadType === 'external_load' || entry.loadType === 'weighted_bodyweight'
      : !AXIAL_SPINAL_LOAD_PATTERN.test(entry.name);
  }
  return !AXIAL_SPINAL_LOAD_PATTERN.test(entry.name);
}

export function computeVolumeAndIntensity(params: {
  disciplineId: EngineDisciplineId;
  subTrack?: string;
  objectiveId: string;
  level: FitnessLevel;
  daysPerWeek: number;
  sessionDurationMin: number;
  assessment: InitialCapacityAssessment;
  rpResponseSignal?: RpIndividualResponseSignal;
}): VolumeIntensityPrescription {
  const deloadApplied = params.assessment.fatigueStatus === 'fatigued';
  const derivedRpSignal: RpIndividualResponseSignal = {
    recoveryScore1To5:
      params.assessment.fatigueStatus === 'fatigued'
        ? 2
        : params.assessment.fatigueStatus === 'fresh'
        ? 4
        : 3,
    jointStress1To10:
      (params.assessment.limitations?.length ?? 0) > 0 ? 7 : undefined,
    weeklyFrequency: Math.max(1, Math.min(4, Math.round(params.daysPerWeek / 2))),
    ...params.rpResponseSignal,
  };
  const fatigueMult = deloadApplied
    ? computeAdaptiveDeloadMultiplier(derivedRpSignal)
    : 1;
  const durationFactor = params.sessionDurationMin < 40 ? 0.78 : params.sessionDurationMin > 70 ? 1.15 : 1;
  const prioritySet = new Set(params.assessment.priorityMuscles || []);
  const intensificationRecommendation = resolveIntensificationProtocol({
    disciplineId: params.disciplineId,
    subTrack: params.subTrack,
    objectiveId: params.objectiveId,
    level: params.level,
    deloadApplied,
    sessionDurationMin: params.sessionDurationMin,
  });

  // Base weekly target sets for Hypertrophy (MEV -> MAV)
  const levelBaseSets =
    params.level === 'beginner' ? 10 : params.level === 'intermediate' ? 14 : 17;

  const muscleBase: Record<LiftMuscleGroup, number> = {
    Pecho: levelBaseSets,
    Espalda: levelBaseSets + 1,
    Piernas: levelBaseSets,
    Hombros: Math.max(8, levelBaseSets - 1),
    Brazos: Math.max(6, levelBaseSets - 4),
    Core: 8,
    'Full Body': 6,
  };

  if (params.objectiveId === 'hyp_upper') {
    muscleBase.Pecho += 3;
    muscleBase.Espalda += 3;
    muscleBase.Hombros += 3;
    muscleBase.Piernas = Math.max(6, Math.round(muscleBase.Piernas * 0.6));
  } else if (params.objectiveId === 'hyp_lower') {
    muscleBase.Piernas += 4;
    muscleBase.Pecho = Math.max(6, Math.round(muscleBase.Pecho * 0.6));
    muscleBase.Espalda = Math.max(8, Math.round(muscleBase.Espalda * 0.7));
  } else if (params.objectiveId === 'hyp_specialization') {
    for (const m of Object.keys(muscleBase) as LiftMuscleGroup[]) {
      if (prioritySet.has(m)) {
        muscleBase[m] = Math.min(20, muscleBase[m] + 4);
      } else if (m !== 'Core') {
        muscleBase[m] = Math.max(6, Math.round(muscleBase[m] * 0.6));
      }
    }
  } else {
    for (const m of prioritySet) {
      muscleBase[m] = Math.min(20, (muscleBase[m] || 12) + 3);
    }
  }

  const rpVolumeEvaluations: RpVolumeEvaluation[] = [];
  for (const m of Object.keys(muscleBase) as LiftMuscleGroup[]) {
    const rawSets = Math.max(
      4,
      Math.round(muscleBase[m] * fatigueMult * durationFactor)
    );
    if (m === 'Full Body') {
      muscleBase[m] = rawSets;
      continue;
    }
    const rpEval = evaluateMuscleVolumeRP(m, rawSets, params.level, derivedRpSignal);
    const boundedSets = deloadApplied
      ? Math.max(rpEval.landmarks.mv, Math.min(rawSets, rpEval.landmarks.mev))
      : Math.min(rawSets, rpEval.landmarks.mrv);
    muscleBase[m] = Math.max(4, boundedSets);
    rpVolumeEvaluations.push(
      boundedSets === rawSets
        ? rpEval
        : evaluateMuscleVolumeRP(m, muscleBase[m], params.level, derivedRpSignal)
    );
  }

  // Strictly differentiate discipline loading logic!
  if (params.disciplineId === 'weighted_calisthenics') {
    return {
      weeklySetsPerMuscle: {
        Espalda: deloadApplied ? 8 : 13,
        Pecho: deloadApplied ? 8 : 12,
        Hombros: 6,
        Brazos: 6,
        Core: 8,
        Piernas: 6,
      },
      primarySetsPerExercise: deloadApplied ? 3 : params.level === 'advanced' ? 5 : 4,
      accessorySetsPerExercise: deloadApplied ? 2 : 3,
      primaryRepRange: '3-5',
      accessoryRepRange: '6-10',
      primaryRestSeconds: 180,
      accessoryRestSeconds: 120,
      targetRpe: deloadApplied ? 6.5 : 8.5,
      targetRir: deloadApplied ? 3 : 2,
      isometricHoldSeconds: 20,
      loadPercentageNote:
        params.assessment.weightedPullUpMaxAddedKg > 0 || params.assessment.weightedDipMaxAddedKg > 0
          ? 'Intensidad calculada por % de carga total / 1RM estimado (77–88% en básicos lastrados) con pausas largas y máxima intención concéntrica.'
          : 'Fase de calibración de lastre: iniciar con RPE 7.5–8 hasta establecer 3RM/5RM seguro.',
      deloadApplied,
      intensificationRecommendation,
    };
  }

  if (params.disciplineId === 'strength') {
    return {
      weeklySetsPerMuscle: {
        Piernas: deloadApplied ? 8 : 12,
        Pecho: deloadApplied ? 7 : 11,
        Espalda: deloadApplied ? 8 : 12,
        Hombros: 6,
        Core: 6,
      },
      primarySetsPerExercise: deloadApplied ? 3 : params.level === 'advanced' ? 5 : 4,
      accessorySetsPerExercise: deloadApplied ? 2 : 3,
      primaryRepRange: '3-5',
      accessoryRepRange: '6-8',
      primaryRestSeconds: 180,
      accessoryRestSeconds: 120,
      targetRpe: deloadApplied ? 6.5 : 8,
      targetRir: deloadApplied ? 3 : 2,
      isometricHoldSeconds: 30,
      loadPercentageNote:
        'Carga submáxima 75–87% 1RM (RPE 7.5–8.5) priorizando velocidad y limpieza técnica antes que bombeo.',
      deloadApplied,
      intensificationRecommendation,
    };
  }

  if (params.disciplineId === 'calisthenics' && params.subTrack === 'skills') {
    const hold =
      params.level === 'advanced' ? 8 : params.level === 'intermediate' ? 12 : 18;
    return {
      weeklySetsPerMuscle: {
        Hombros: deloadApplied ? 8 : 12,
        Espalda: deloadApplied ? 8 : 12,
        Core: 10,
        Pecho: 8,
      },
      primarySetsPerExercise: deloadApplied ? 3 : 5,
      accessorySetsPerExercise: deloadApplied ? 2 : 3,
      primaryRepRange: `${hold}s`,
      accessoryRepRange: '5-8',
      primaryRestSeconds: 150,
      accessoryRestSeconds: 105,
      targetRpe: deloadApplied ? 6 : 8,
      targetRir: 2,
      isometricHoldSeconds: hold,
      loadPercentageNote:
        'Dosificación isométrica de alta calidad: mantener 1–2s en reserva sin colapsar postura ni forzar tendones al fallo.',
      deloadApplied,
      intensificationRecommendation,
    };
  }

  if (params.disciplineId === 'calisthenics') {
    return {
      weeklySetsPerMuscle: {
        Espalda: deloadApplied ? 8 : 13,
        Pecho: deloadApplied ? 8 : 12,
        Hombros: 8,
        Core: 9,
        Piernas: 8,
      },
      primarySetsPerExercise: deloadApplied ? 2 : params.level === 'beginner' ? 3 : 4,
      accessorySetsPerExercise: deloadApplied ? 2 : 3,
      primaryRepRange:
        params.assessment.maxStrictPullUps === 0 ? '4-6 exc./asist.' : '6-10',
      accessoryRepRange: '8-14',
      primaryRestSeconds: 105,
      accessoryRestSeconds: 75,
      targetRpe: deloadApplied ? 6.5 : 8,
      targetRir: deloadApplied ? 3 : 2,
      isometricHoldSeconds: 25,
      loadPercentageNote:
        'Regulación por repeticiones estrictas, rango completo y control excéntrico (2–3s).',
      deloadApplied,
      intensificationRecommendation,
    };
  }

  if (params.disciplineId === 'gymnastics') {
    return {
      weeklySetsPerMuscle: {
        Hombros: 10,
        Core: 10,
        Espalda: 9,
        Brazos: 6,
        Piernas: 6,
      },
      primarySetsPerExercise: deloadApplied ? 2 : 4,
      accessorySetsPerExercise: deloadApplied ? 2 : 3,
      primaryRepRange: params.subTrack === 'flexibilidad' ? '30-40s' : '15-30s',
      accessoryRepRange: '8-12',
      primaryRestSeconds: 90,
      accessoryRestSeconds: 60,
      targetRpe: deloadApplied ? 6 : 7.5,
      targetRir: 2,
      isometricHoldSeconds: params.subTrack === 'flexibilidad' ? 35 : 20,
      loadPercentageNote:
        'Exposición controlada de tejidos, articulaciones y línea corporal evitando fatiga residual alta.',
      deloadApplied,
      intensificationRecommendation,
    };
  }

  if (params.disciplineId === 'speed_power') {
    return {
      weeklySetsPerMuscle: {
        Piernas: 10,
        Core: 6,
        'Full Body': 6,
      },
      primarySetsPerExercise: deloadApplied ? 3 : 5,
      accessorySetsPerExercise: 3,
      primaryRepRange: '3-5',
      accessoryRepRange: '6-8',
      primaryRestSeconds: 150,
      accessoryRestSeconds: 90,
      targetRpe: 7.5,
      targetRir: 3,
      isometricHoldSeconds: 20,
      loadPercentageNote:
        'Máxima velocidad intencional con recuperación neural completa (1:8–1:10 trabajo:descanso).',
      deloadApplied,
      intensificationRecommendation,
    };
  }

  // Hypertrophy & remaining general disciplines
  const primarySets = deloadApplied
    ? 2
    : params.level === 'beginner'
    ? 3
    : params.sessionDurationMin < 40
    ? 3
    : 4;
  return {
    weeklySetsPerMuscle: muscleBase,
    primarySetsPerExercise: primarySets,
    accessorySetsPerExercise: deloadApplied ? 2 : 3,
    primaryRepRange: params.objectiveId === 'hyp_powerbuilding' ? '5-8' : '8-12',
    accessoryRepRange: '10-15',
    primaryRestSeconds: params.objectiveId === 'hyp_powerbuilding' ? 150 : 120,
    accessoryRestSeconds: 75,
    targetRpe: deloadApplied ? 6.5 : 8,
    targetRir: deloadApplied ? 3 : 2,
    isometricHoldSeconds: 30,
    loadPercentageNote:
      'Proximidad al fallo calibrada en RIR 1–2 en aislados y RIR 2 en multiarticulares pesados (hitos MV/MEV/MAV/MRV adaptados a recuperación).',
    deloadApplied,
    intensificationRecommendation,
    rpVolumeEvaluations,
  };
}
