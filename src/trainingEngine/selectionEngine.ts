import type { ExerciseItem, FitnessLevel, WorkoutRoutine } from '../types.js';
import { distributeDaysAcrossWeek } from '../utils/trainingPlanner.js';
import { evaluateCapacityLevel, getEngineDiscipline, LIMITATION_LABELS } from './disciplines.js';
import { filterEngineExercises } from './exercisesCatalog.js';
import { getMethodologyById, getObjectiveById } from './objectives.js';
import { buildPeriodizationPlan } from './periodizationEngine.js';
import { applyPerSkillEvaluationsToAssessment, evaluateSkillPrerequisites } from './prerequisites.js';
import { validateProgramRequest } from './programValidator.js';
import { selectRelevantResearch } from './researchKnowledgeBase.js';
import { getSkillById, SKILL_MODALITY_LABELS } from './skillsCatalog.js';
import { getSportById, type SportDefinition } from './sportsCatalog.js';
import {
  computeSafeIsometricHoldSeconds,
  getStaticSkillExercisePrescriptionOverride,
  isStaticSkillExerciseAppropriateForAssessment,
  resolveStaticSkillPrescriptionPlan,
} from './staticSkillProgressions.js';
import type {
  EngineExerciseEntry,
  EquipmentCategoryId,
  GeneratedSessionBlueprint,
  GeneratedTrainingProgram,
  InitialCapacityAssessment,
  ObjectiveDefinition,
  ObjectiveSkillEvaluationReport,
  ObjectiveVolumeAllocation,
  ProgramGenerationRequest,
  ProgramVersionEntry,
  SkillEvaluationStage,
  SkillModality,
  ValidationIssue,
} from './types.js';
import {
  canApplyIntensificationToExercise,
  computeVolumeAndIntensity,
  VolumeIntensityPrescription,
} from './volumeIntensityEngine.js';

const ALL_SKILL_MODALITIES: readonly SkillModality[] = [
  'isometric',
  'negative',
  'dynamic',
  'accessory',
];

const STAGE_LABELS: Record<SkillEvaluationStage, string> = {
  not_started: 'Sin iniciar / base previa',
  foundation: 'Base inicial (Lean / Scap / Pared)',
  tuck: 'Tuck',
  adv_tuck: 'Advanced Tuck',
  straddle_half: 'Straddle / One Leg',
  full: 'Full / Avanzado',
};

const DAY_ROLES_BANK = [
  {
    key: 'fuerza_especifica',
    label: 'Estímulo Principal / Técnica Pesada',
    fatigueCategory: 'alta' as const,
    purpose: 'Priorizar patrones principales y adaptaciones neurales con el sistema nervioso fresco.',
  },
  {
    key: 'capacidades_complementarias',
    label: 'Capacidades Complementarias y Movilidad',
    fatigueCategory: 'media' as const,
    purpose: 'Desarrollar musculatura auxiliar, rango activo y estabilidad articular evitando interferir con días pesados.',
  },
  {
    key: 'fuerza_general_accesorios',
    label: 'Fuerza General y Volumen Estructural',
    fatigueCategory: 'media' as const,
    purpose: 'Acumular volumen de calidad en patrones antagonistas y músculos estabilizadores.',
  },
  {
    key: 'tecnica_baja_fatiga',
    label: 'Técnica Limpia / Baja Fatiga',
    fatigueCategory: 'baja_tecnica' as const,
    purpose: 'Reforzar patrones motores, equilibrio o compresión dejando 2–3 repeticiones en recámara.',
  },
  {
    key: 'consolidacion_testeo',
    label: 'Consolidación y Chequeo Progresivo',
    fatigueCategory: 'media' as const,
    purpose: 'Consolidar volumen semanal y evaluar marcadores de progresión controlada.',
  },
  {
    key: 'acondicionamiento_soporte',
    label: 'Soporte Metabólico / Tejidos',
    fatigueCategory: 'baja_tecnica' as const,
    purpose: 'Favorecer flujo sanguíneo, capacidad aeróbica y tolerancia tendinosa sin saturar recuperación.',
  },
  {
    key: 'descanso_activo',
    label: 'Movilidad Activa y Descarga',
    fatigueCategory: 'baja_tecnica' as const,
    purpose: 'Promover recuperación sistémica y amplitud articular controlada.',
  },
];

function computeVolumeShares(totalObjectives: number): number[] {
  if (totalObjectives <= 1) return [100];
  if (totalObjectives === 2) return [60, 40];
  return [50, 25, 25];
}

function isEntryStageAppropriateForAssessment(
  entry: EngineExerciseEntry,
  assessment: InitialCapacityAssessment
): boolean {
  if (entry.skillId === 'skill_full_planche' || entry.skillId === 'skill_front_lever') {
    return isStaticSkillExerciseAppropriateForAssessment(entry.id, assessment);
  }
  return true;
}

function selectCandidatesForObjective(params: {
  objective: ObjectiveDefinition;
  req: ProgramGenerationRequest;
  effectiveAssessment: InitialCapacityAssessment;
  evaluatedLevel: FitnessLevel;
  skillPrerequisitesMetMap: Record<string, boolean>;
  sport?: SportDefinition;
}): {
  candidates: EngineExerciseEntry[];
  missingReason?: string;
  missingModalities: SkillModality[];
} {
  const {
    objective,
    req,
    effectiveAssessment,
    evaluatedLevel,
    skillPrerequisitesMetMap,
    sport,
  } = params;

  const allCompatible = filterEngineExercises({
    equipment: req.equipment,
    limitations: effectiveAssessment.limitations,
    avoidedNames: effectiveAssessment.avoidedExerciseNames,
    evaluatedLevel,
    skillPrerequisitesMetMap,
  });

  if (objective.targetSkillId) {
    const skill = getSkillById(objective.targetSkillId);
    const skillSpecific = allCompatible.filter(
      (ex) =>
        ex.skillId === objective.targetSkillId &&
        isEntryStageAppropriateForAssessment(ex, effectiveAssessment)
    );

    // Supplemental safe biomechanical matches for non-expanded skills or true beginners with gated support
    const bridgeExtras =
      objective.targetSkillId === 'skill_full_planche' && skillSpecific.length <= 2
        ? allCompatible.filter(
            (ex) => ex.id === 'ex-gym-wrist-prep' || ex.id === 'ex-hollow-hold'
          )
        : objective.targetSkillId === 'skill_front_lever' && skillSpecific.length <= 2
        ? allCompatible.filter(
            (ex) => ex.id === 'ex-scap-pullup' || ex.id === 'ex-hollow-hold'
          )
        : objective.targetSkillId === 'skill_handstand'
        ? allCompatible.filter(
            (ex) =>
              ex.id === 'ex-pike-pushup' ||
              ex.id === 'ex-gym-shoulder-flexion' ||
              ex.id === 'ex-gym-wrist-prep' ||
              ex.id === 'ex-hollow-hold'
          )
        : objective.targetSkillId === 'skill_lsit_manna'
        ? allCompatible.filter(
            (ex) =>
              ex.id === 'ex-gym-pike-compression' ||
              ex.id === 'ex-hollow-hold'
          )
        : objective.targetSkillId === 'skill_muscle_up' ||
          objective.targetSkillId === 'skill_human_flag'
        ? allCompatible.filter(
            (ex) =>
              ex.id === 'ex-explosive-high-pullup' ||
              ex.id === 'ex-strict-pullup' ||
              ex.id === 'ex-parallel-dips' ||
              ex.id === 'ex-hollow-hold'
          )
        : [];

    const combinedMap = new Map<string, EngineExerciseEntry>();
    for (const ex of [...skillSpecific, ...bridgeExtras]) {
      combinedMap.set(ex.id, ex);
    }
    const candidates = Array.from(combinedMap.values());

    // Diagnose missing modalities or missing equipment/pain causes honestly for Planche & Front Lever (and other skills)
    const missingModalities: SkillModality[] = [];
    if (
      objective.targetSkillId === 'skill_full_planche' ||
      objective.targetSkillId === 'skill_front_lever'
    ) {
      const coveredModalities = new Set(
        skillSpecific.map((ex) => ex.modality).filter((m): m is SkillModality => Boolean(m))
      );
      for (const m of ALL_SKILL_MODALITIES) {
        if (!coveredModalities.has(m)) missingModalities.push(m);
      }
    }

    let missingReason: string | undefined;
    if (candidates.length === 0 || missingModalities.length > 0) {
      const activePainLabels = effectiveAssessment.limitations
        .filter((l) => l === 'wrist_pain' || l === 'elbow_tendonitis' || l === 'shoulder_impingement')
        .map((l) => LIMITATION_LABELS[l]);
      const eqSet = new Set<EquipmentCategoryId>(req.equipment);
      const needsPullBar =
        objective.targetSkillId === 'skill_front_lever' ||
        objective.targetSkillId === 'skill_back_lever' ||
        objective.targetSkillId === 'skill_human_flag' ||
        objective.targetSkillId === 'skill_muscle_up';
      const lacksBarOrRings =
        needsPullBar && !eqSet.has('barra_fija') && !eqSet.has('anillas');

      if (candidates.length === 0) {
        const causes: string[] = [];
        if (lacksBarOrRings) {
          causes.push('falta barra fija o anillas en el equipamiento disponible');
        }
        if (activePainLabels.length > 0) {
          causes.push(`limitación articular activa (${activePainLabels.join(', ')})`);
        }
        if (causes.length === 0 && skill) {
          causes.push(`equipamiento o restricciones actuales insuficientes para ${skill.name}`);
        }
        missingReason = `Faltan ejercicios compatibles para ${objective.shortLabel}: ${causes.join(' y ')}. No se añadió relleno.`;
      } else if (missingModalities.length > 0) {
        const missingLabels = missingModalities.map((m) => SKILL_MODALITY_LABELS[m].toLowerCase()).join(', ');
        const causes: string[] = [];
        if (lacksBarOrRings) {
          causes.push('sin barra fija ni anillas');
        }
        if (activePainLabels.length > 0) {
          causes.push(`protección por ${activePainLabels.join(', ')}`);
        }
        if (
          objective.targetSkillId === 'skill_full_planche' &&
          !eqSet.has('home_dumbbells') &&
          !eqSet.has('gym') &&
          !eqSet.has('bandas_elasticas') &&
          !eqSet.has('paralelas')
        ) {
          causes.push('falta de paralelas/bandas o mancuernas');
        }
        missingReason = `Faltan variantes de ${objective.shortLabel} (${missingLabels})${
          causes.length > 0 ? ` por ${causes.join(' y ')}` : ''
        }; no se añadió relleno.`;
      }
    }

    return {
      candidates,
      missingReason,
      missingModalities,
    };
  }

  // Sport-specific selection using dominant capacities, key exercises, and injury prevention (prehab)
  if (
    sport &&
    (objective.disciplineId === 'sports' ||
      objective.disciplineId === 'endurance' ||
      objective.disciplineId === 'speed_power' ||
      objective.disciplineId === 'conditioning' ||
      objective.disciplineId === 'mobility')
  ) {
    const keySet = new Set(sport.ejerciciosClave);
    const prehabSet = new Set(sport.prehabExerciseIds);
    const qualitySet = new Set(sport.capacidadesQualities);

    const directSportPool = allCompatible.filter(
      (ex) =>
        keySet.has(ex.id) ||
        prehabSet.has(ex.id) ||
        (ex.sports?.includes(sport.id) ?? false)
    );

    const capacitySupplement =
      directSportPool.length >= 4
        ? []
        : allCompatible.filter(
            (ex) =>
              !directSportPool.some((d) => d.id === ex.id) &&
              (ex.disciplines.includes(sport.defaultDisciplineId) ||
                ex.disciplines.includes('sports') ||
                ex.disciplines.includes('mobility')) &&
              (ex.qualities || []).some((q) => qualitySet.has(q))
          );

    const combinedSportPool = [...directSportPool, ...capacitySupplement];
    return {
      candidates: combinedSportPool,
      missingModalities: [],
      missingReason:
        combinedSportPool.length === 0
          ? `Faltan ejercicios compatibles para ${sport.nombre} con el equipo, nivel y limitaciones actuales; no se añadió relleno.`
          : combinedSportPool.length < 3
          ? `Catálogo reducido (${combinedSportPool.length} ejercicios) para ${sport.nombre} con las restricciones actuales; no se añadió relleno ajeno.`
          : undefined,
    };
  }

  // General (non-skill) objective filtering strictly within discipline & subTrack
  let disciplinePool = allCompatible.filter((ex) =>
    ex.disciplines.includes(objective.disciplineId)
  );
  if (objective.disciplineId === 'calisthenics' && objective.subTrack === 'basica') {
    const nonAdvancedSkillBasics = disciplinePool.filter(
      (ex) => !ex.skillId || ex.difficulty === 'beginner'
    );
    if (nonAdvancedSkillBasics.length > 0) {
      disciplinePool = nonAdvancedSkillBasics;
    }
  } else if (objective.subTrack) {
    const subMatches = disciplinePool.filter(
      (ex) => !ex.subTracks || ex.subTracks.includes(objective.subTrack!)
    );
    if (subMatches.length > 0) {
      disciplinePool = subMatches;
    }
  }

  // Exclude Olympic lifts and overhead squat from general gym (hypertrophy / strength) plans
  if (objective.disciplineId === 'hypertrophy' || objective.disciplineId === 'strength') {
    const olympicOrOverheadSquatRe =
      /\b(arrancada|snatch|cargada|clean|envi[oó]n|jerk|sentadilla\s+overhead|overhead\s+squat)\b/i;
    const generalGymSafe = disciplinePool.filter(
      (ex) => !olympicOrOverheadSquatRe.test(ex.name) && !olympicOrOverheadSquatRe.test(ex.id)
    );
    if (generalGymSafe.length > 0) {
      disciplinePool = generalGymSafe;
    }
  }

  // Hypertrophy specialization or explicit targetMuscleFocus: avoid unrelated filler (e.g. Legs when focused on Chest)
  const focusMuscle =
    req.targetMuscleFocus ||
    (objective.id === 'hyp_specialization' &&
    effectiveAssessment.priorityMuscles?.length === 1
      ? effectiveAssessment.priorityMuscles[0]
      : undefined);

  if (focusMuscle) {
    const primaryMatches = disciplinePool.filter((ex) => ex.muscleGroup === focusMuscle);
    if (primaryMatches.length >= 3) {
      disciplinePool = primaryMatches;
    } else {
      const primaryOrSynergist = disciplinePool.filter(
        (ex) =>
          ex.muscleGroup === focusMuscle || ex.secondaryMuscles.includes(focusMuscle)
      );
      disciplinePool = primaryOrSynergist;
    }
  } else if (objective.id === 'hyp_upper') {
    const upperOnly = disciplinePool.filter((ex) => ex.muscleGroup !== 'Piernas');
    if (upperOnly.length >= 6) {
      disciplinePool = upperOnly;
    }
  } else if (objective.id === 'hyp_lower') {
    const lowerCore = disciplinePool.filter(
      (ex) => ex.muscleGroup === 'Piernas' || ex.muscleGroup === 'Core'
    );
    if (lowerCore.length >= 4) {
      disciplinePool = lowerCore;
    }
  }

  return {
    candidates: disciplinePool,
    missingModalities: [],
    missingReason:
      disciplinePool.length === 0
        ? `Faltan ejercicios compatibles para ${
            focusMuscle ? `${objective.shortLabel} (${focusMuscle})` : objective.shortLabel
          } con tu equipo, nivel y restricciones actuales; no se añadió relleno.`
        : undefined,
  };
}

function scoreCandidateForSession(params: {
  ex: EngineExerciseEntry;
  objective: ObjectiveDefinition;
  req: ProgramGenerationRequest;
  effectiveAssessment: InitialCapacityAssessment;
  sport?: SportDefinition;
  sessionIndex: number;
  totalSessions: number;
  stepName?: string;
  usedExerciseCounts: Map<string, number>;
  usedModalityCounts: Map<string, number>;
}): number {
  const {
    ex,
    objective,
    req,
    effectiveAssessment,
    sport,
    sessionIndex,
    totalSessions,
    stepName,
    usedExerciseCounts,
    usedModalityCounts,
  } = params;

  const preferredSet = new Set(
    (effectiveAssessment.preferredExerciseNames || []).map((n) => n.toLowerCase())
  );
  const priorityMuscles = new Set(effectiveAssessment.priorityMuscles || []);
  const methodology = getMethodologyById(req.methodologyId);

  let score = 0;

  if (objective.targetSkillId) {
    if (ex.skillId === objective.targetSkillId) score += 45;
    if (
      objective.targetSkillId === 'skill_full_planche' ||
      objective.targetSkillId === 'skill_front_lever'
    ) {
      const staticPlan = resolveStaticSkillPrescriptionPlan(
        objective.targetSkillId,
        effectiveAssessment
      );
      if (ex.id === staticPlan.mainStage.exerciseId) {
        score += 80;
      } else if (
        staticPlan.nextStageAssisted &&
        ex.id === staticPlan.nextStageAssisted.exerciseId
      ) {
        score += 42;
      }
    }
    if (stepName && ex.name.toLowerCase().includes(stepName.split(' ')[0].toLowerCase())) {
      score += 18;
    }
    if (ex.subTracks?.includes('skills')) score += 10;
    // Strongly favor modalities that haven't been used yet across the weekly microcycle
    if (ex.modality) {
      const modKey = `${objective.id}:${ex.modality}`;
      const modCount = usedModalityCounts.get(modKey) || 0;
      score += modCount === 0 ? 48 : Math.max(0, 22 - modCount * 10);
    }
  }

  if (sport) {
    if (sport.ejerciciosClave.includes(ex.id)) score += 55;
    if (sport.prehabExerciseIds.includes(ex.id)) {
      score += sessionIndex % 2 === 1 ? 65 : 40;
    }
    if (ex.sports?.includes(sport.id)) score += 32;
    const qOverlap = (ex.qualities || []).filter((q) =>
      sport.capacidadesQualities.includes(q)
    ).length;
    score += qOverlap * 10;
    if (sport.defaultDisciplineId === 'endurance' && ex.qualities?.includes('resistencia')) {
      score += 22;
    }
  }

  if (req.targetMuscleFocus && ex.muscleGroup === req.targetMuscleFocus) {
    score += 45;
  }

  if (objective.disciplineId === 'calisthenics' && objective.subTrack === 'basica') {
    if (
      effectiveAssessment.maxStrictPullUps === 0 &&
      (ex.id === 'ex-neg-pullup' || ex.id === 'ex-aust-row' || ex.id === 'ex-scap-pullup')
    ) {
      score += 38;
    }
    if (effectiveAssessment.maxStrictPullUps >= 8 && ex.id === 'ex-strict-pullup') {
      score += 32;
    }
    if (effectiveAssessment.maxStrictPushUps < 8 && ex.id === 'ex-incline-pushup') {
      score += 28;
    }
  }

  if (objective.disciplineId === 'gymnastics') {
    if (objective.subTrack && ex.subTracks?.includes(objective.subTrack)) score += 35;
    if (req.apparatusFocus?.length && ex.apparatus && req.apparatusFocus.includes(ex.apparatus)) {
      score += 30;
    }
  }

  if (objective.disciplineId === 'weighted_calisthenics') {
    if (objective.id === 'wcal_dips' && ex.id === 'ex-weighted-dip') score += 40;
    if (objective.id === 'wcal_pullups' && ex.id === 'ex-weighted-pullup') score += 40;
    if (
      objective.id === 'wcal_muscleup' &&
      (ex.id === 'ex-weighted-muscleup' || ex.id === 'ex-explosive-high-pullup')
    ) {
      score += 40;
    }
  }

  if (preferredSet.has(ex.name.toLowerCase())) score += 22;
  if (priorityMuscles.has(ex.muscleGroup)) score += 14;

  // Diversify exercise picks across the weekly days
  const timesUsed = usedExerciseCounts.get(ex.id) || 0;
  score -= timesUsed * 16;

  // Session role differentiation
  const mod = sessionIndex % Math.max(1, totalSessions);
  if (methodology?.id === 'upper_lower' || methodology?.id === 'phul') {
    const isUpperDay = mod % 2 === 0;
    const isLowerEx = ex.muscleGroup === 'Piernas';
    score += isUpperDay
      ? isLowerEx
        ? -35
        : 20
      : isLowerEx || ex.muscleGroup === 'Core'
      ? 28
      : -30;
  } else if (methodology?.id === 'push_pull_legs' || methodology?.id === 'ppl_ul') {
    const bucket = mod % 3;
    const isPush =
      ex.muscleGroup === 'Pecho' ||
      ex.muscleGroup === 'Hombros' ||
      ex.substituteFamily.includes('extension');
    const isPull = ex.muscleGroup === 'Espalda' || ex.substituteFamily.includes('flexion');
    const isLegs = ex.muscleGroup === 'Piernas' || ex.muscleGroup === 'Core';
    if (bucket === 0) score += isPush ? 30 : -25;
    if (bucket === 1) score += isPull ? 30 : -25;
    if (bucket === 2) score += isLegs ? 30 : -25;
  } else if (methodology?.id === 'arnold_split') {
    const bucket = mod % 3;
    if (bucket === 0) score += ex.muscleGroup === 'Pecho' || ex.muscleGroup === 'Espalda' ? 32 : -25;
    if (bucket === 1) score += ex.muscleGroup === 'Hombros' || ex.muscleGroup === 'Brazos' ? 32 : -25;
    if (bucket === 2) score += ex.muscleGroup === 'Piernas' || ex.muscleGroup === 'Core' ? 32 : -25;
  } else if (!objective.targetSkillId) {
    const isPush = ex.muscleGroup === 'Pecho' || ex.muscleGroup === 'Hombros';
    const isPull = ex.muscleGroup === 'Espalda' || ex.muscleGroup === 'Brazos';
    const isLower = ex.muscleGroup === 'Piernas';
    if (mod === 0) score += isPush || ex.loadType === 'isometric' ? 14 : 4;
    if (mod === 1) score += isPull || ex.muscleGroup === 'Core' ? 16 : 2;
    if (mod === 2) score += isLower || ex.muscleGroup === 'Full Body' ? 14 : 6;
    if (mod >= 3) {
      score +=
        ex.difficulty === 'beginner' || ex.muscleGroup === 'Core' || ex.muscleGroup === 'Hombros'
          ? 15
          : 5;
    }
  }

  const c1 = ex.id.charCodeAt(3) || 5;
  const c2 = ex.id.charCodeAt(ex.id.length - 1) || 7;
  const hashShift = (c1 * (sessionIndex + 1) + c2 * (sessionIndex + 2)) % 13;
  return score + hashShift * 0.25;
}

function buildServedCapabilityLabel(
  entry: EngineExerciseEntry,
  objective: ObjectiveDefinition
): string {
  if (entry.modality) {
    const modalityLabel = SKILL_MODALITY_LABELS[entry.modality];
    return `${objective.shortLabel} · ${modalityLabel}`.slice(0, 60);
  }
  const combined = `${objective.shortLabel} · ${entry.targetCapability}`;
  return combined.slice(0, 60);
}

function buildExerciseItemFromEntry(
  entry: EngineExerciseEntry,
  objective: ObjectiveDefinition,
  index: number,
  effectiveAssessment: InitialCapacityAssessment,
  prescription: VolumeIntensityPrescription,
  sessionIndex: number
): ExerciseItem {
  const isFirstTwo = index < 2;
  const staticOverride = getStaticSkillExercisePrescriptionOverride(
    entry.id,
    effectiveAssessment
  );

  const sets =
    staticOverride?.sets ??
    (isFirstTwo
      ? prescription.primarySetsPerExercise
      : prescription.accessorySetsPerExercise);

  let weightKg = 0;
  let addedLoadKg: number | undefined;
  const rawPrimaryReps = prescription.primaryRepRange;
  const primaryIsSeconds = /^\d+(?:\s*-\s*\d+)?\s*s$/i.test(rawPrimaryReps.trim());
  let reps = isFirstTwo
    ? primaryIsSeconds
      ? entry.defaultReps || prescription.accessoryRepRange
      : rawPrimaryReps
    : entry.defaultReps || prescription.accessoryRepRange;
  let holdSeconds = entry.loadType === 'isometric' ? entry.defaultHoldSeconds : undefined;

  if (staticOverride) {
    holdSeconds = staticOverride.holdSeconds;
    reps = staticOverride.reps;
  } else if (entry.loadType === 'isometric') {
    if (entry.id === 'ex-hollow-hold' && effectiveAssessment.hollowBodySeconds > 0) {
      holdSeconds = computeSafeIsometricHoldSeconds(effectiveAssessment.hollowBodySeconds);
    } else {
      holdSeconds = entry.defaultHoldSeconds || prescription.isometricHoldSeconds;
    }
    reps = `${holdSeconds}s`;
  } else {
    // Dynamic, negative, and rep-based accessory exercises MUST ALWAYS use repetitions, never seconds
    holdSeconds = undefined;
    if (/^\d+(?:\s*-\s*\d+)?\s*s$/i.test(reps.trim())) {
      reps =
        entry.defaultReps && !/^\d+(?:\s*-\s*\d+)?\s*s$/i.test(entry.defaultReps.trim())
          ? entry.defaultReps
          : '6-10';
    }
  }

  if (entry.loadType === 'weighted_bodyweight') {
    const baseAdded =
      entry.muscleGroup === 'Espalda'
        ? effectiveAssessment.weightedPullUpMaxAddedKg
        : effectiveAssessment.weightedDipMaxAddedKg;
    if (baseAdded > 0) {
      const pct = sessionIndex % 2 === 0 ? 0.8 : 0.65;
      addedLoadKg = Math.max(2.5, Math.round((baseAdded * pct) / 2.5) * 2.5);
      weightKg = addedLoadKg;
    } else {
      addedLoadKg = 0;
      weightKg = 0;
    }
  } else if (entry.loadType === 'external_load') {
    const bw = effectiveAssessment.bodyweightKg || 72;
    if (entry.id === 'ex-back-squat' && effectiveAssessment.squat1RmKg) {
      weightKg =
        Math.round(
          (effectiveAssessment.squat1RmKg * (sessionIndex % 2 === 0 ? 0.78 : 0.7)) / 2.5
        ) * 2.5;
    } else if (entry.id === 'ex-bench-barbell' && effectiveAssessment.bench1RmKg) {
      weightKg =
        Math.round(
          (effectiveAssessment.bench1RmKg * (sessionIndex % 2 === 0 ? 0.78 : 0.7)) / 2.5
        ) * 2.5;
    } else if (entry.id === 'ex-rdl-barbell' && effectiveAssessment.deadlift1RmKg) {
      weightKg = Math.round((effectiveAssessment.deadlift1RmKg * 0.65) / 2.5) * 2.5;
    } else {
      const mult = effectiveAssessment.selfReportedLevel === 'advanced' ? 0.45 : 0.25;
      weightKg = Math.max(6, Math.round((bw * mult) / 2) * 2);
    }
  }

  const allowIntensifierOnThis =
    !isFirstTwo &&
    canApplyIntensificationToExercise(entry, prescription.intensificationRecommendation);
  const intentWithOverride = staticOverride?.noteSuffix
    ? `${staticOverride.noteSuffix} · ${entry.movementIntent}`
    : entry.movementIntent;
  const baseNote = allowIntensifierOnThis
    ? `${intentWithOverride} · Opción última serie: ${prescription.intensificationRecommendation.label}`
    : intentWithOverride;
  const tempoNote = (
    entry.requiresSupervision ? `Supervisión requerida · ${baseNote}` : baseNote
  ).slice(0, 120);

  const servedCapability = staticOverride?.isNextStageAssistedAttempt
    ? `${objective.shortLabel} · Intentos cortos asistidos`
    : staticOverride?.isAssistedRegression
      ? `${objective.shortLabel} · Regresión asistida`
      : buildServedCapabilityLabel(entry, objective);
  const selectionReason = `[${objective.shortLabel}] ${entry.movementPattern}: ${entry.targetCapability}`.slice(
    0,
    140
  );

  return {
    id: `ex-${sessionIndex + 1}-${index + 1}`,
    name: staticOverride?.name || entry.name,
    muscleGroup: entry.muscleGroup,
    sets,
    reps: reps.slice(0, 20),
    weightKg,
    ...(addedLoadKg !== undefined ? { addedLoadKg } : {}),
    loadType: entry.loadType,
    restSeconds: isFirstTwo
      ? prescription.primaryRestSeconds
      : prescription.accessoryRestSeconds,
    targetRpe: prescription.targetRpe,
    targetRir: prescription.targetRir,
    ...(holdSeconds ? { holdSeconds } : {}),
    ...(entry.defaultDistanceMeters ? { distanceMeters: entry.defaultDistanceMeters } : {}),
    tempoOrNotes: tempoNote,
    targetCapability: servedCapability,
    selectionReason,
  };
}

function allocateSlotsForSession(
  allocations: ObjectiveVolumeAllocation[],
  totalSlots: number,
  sessionIndex: number
): number[] {
  if (allocations.length <= 1) return [totalSlots];
  if (allocations.length === 2) {
    // 60 / 40 split across sessions
    const primaryBase = Math.max(1, Math.round((totalSlots * allocations[0].sharePct) / 100));
    const secondaryBase = Math.max(1, totalSlots - primaryBase);
    if (totalSlots === 4 && sessionIndex % 2 === 1) {
      return [2, 2];
    }
    return [primaryBase, secondaryBase];
  }
  // 3 objectives -> 50 / 25 / 25
  if (totalSlots <= 3) return [1, 1, 1];
  if (totalSlots === 4) {
    return sessionIndex % 2 === 0 ? [2, 1, 1] : [2, 1, 1];
  }
  return sessionIndex % 2 === 0 ? [3, 1, 1] : [2, 2, 1];
}

export function generateAlbaIntelligenceProgram(
  req: ProgramGenerationRequest
): GeneratedTrainingProgram {
  const discipline = getEngineDiscipline(req.disciplineId);
  const primaryObjective = getObjectiveById(req.objectiveId);
  const effectiveAssessment = applyPerSkillEvaluationsToAssessment(req.assessment);
  const validation = validateProgramRequest(req);
  const capacityEval = evaluateCapacityLevel(
    req.disciplineId,
    effectiveAssessment,
    req.subTrack
  );
  const methodology =
    getMethodologyById(validation.resolvedMethodologyId) ||
    getMethodologyById('hybrid_athletic')!;

  const volumePrescription = computeVolumeAndIntensity({
    disciplineId: req.disciplineId,
    subTrack: req.subTrack,
    objectiveId: req.objectiveId,
    level: capacityEval.evaluatedLevel,
    daysPerWeek: validation.resolvedDaysPerWeek,
    sessionDurationMin: req.sessionDurationMin,
    assessment: effectiveAssessment,
  });

  const periodization = buildPeriodizationPlan({
    disciplineId: req.disciplineId,
    subTrack: req.subTrack,
    objectiveId: req.objectiveId,
    model: req.periodizationModel,
    methodologyId: methodology.id,
    methodologyLabel: methodology.label,
    level: capacityEval.evaluatedLevel,
    daysPerWeek: validation.resolvedDaysPerWeek,
    assessment: effectiveAssessment,
    prerequisiteCheck: validation.prerequisiteCheck,
    volumePrescription,
  });

  const secondaryObjectiveDefs = validation.resolvedSecondaryObjectiveIds
    .map((id) => getObjectiveById(id))
    .filter((obj): obj is ObjectiveDefinition => Boolean(obj));

  const activeObjectives: ObjectiveDefinition[] = [
    ...(primaryObjective ? [primaryObjective] : []),
    ...secondaryObjectiveDefs,
  ];

  const evidenceIdsSet = new Set<string>(primaryObjective?.evidenceIds || []);
  for (const sec of secondaryObjectiveDefs) {
    for (const eid of sec.evidenceIds) evidenceIdsSet.add(eid);
  }
  const evidenceUsed = selectRelevantResearch(
    req.disciplineId,
    Array.from(evidenceIdsSet)
  );

  const scheduledDays =
    req.customScheduleDays && req.customScheduleDays.length > 0
      ? req.customScheduleDays.slice(0, 7)
      : distributeDaysAcrossWeek(validation.resolvedDaysPerWeek);

  const programId = `prog-${req.disciplineId}-${Date.now().toString(36)}`;
  const shares = computeVolumeShares(activeObjectives.length);

  const sport = getSportById(req.sportId);
  const skillPrerequisitesMetMap: Record<string, boolean> = {};
  const coreSkillIds = [
    'skill_full_planche',
    'skill_front_lever',
    'skill_back_lever',
    'skill_handstand',
    'skill_lsit_manna',
    'skill_muscle_up',
    'skill_human_flag',
    'skill_iron_cross',
  ];
  for (const sid of coreSkillIds) {
    skillPrerequisitesMetMap[sid] = evaluateSkillPrerequisites(
      sid,
      effectiveAssessment
    ).allowedTargetSkill;
  }
  if (primaryObjective?.targetSkillId) {
    skillPrerequisitesMetMap[primaryObjective.targetSkillId] =
      validation.prerequisiteCheck.allowedTargetSkill;
  }
  for (const sec of secondaryObjectiveDefs) {
    if (sec.targetSkillId) {
      skillPrerequisitesMetMap[sec.targetSkillId] =
        validation.secondaryPrerequisiteChecks[sec.id]?.allowedTargetSkill ?? false;
    }
  }

  // Build candidate pools strictly per objective (zero unrelated filler)
  const poolResults = activeObjectives.map((obj) => {
    return selectCandidatesForObjective({
      objective: obj,
      req,
      effectiveAssessment,
      evaluatedLevel: capacityEval.evaluatedLevel,
      skillPrerequisitesMetMap,
      sport,
    });
  });

  const objectiveAllocations: ObjectiveVolumeAllocation[] = activeObjectives.map((obj, idx) => {
    const isPrimary = idx === 0;
    const prereq = isPrimary
      ? validation.prerequisiteCheck
      : validation.secondaryPrerequisiteChecks[obj.id];
    const skill = obj.targetSkillId ? getSkillById(obj.targetSkillId) : undefined;
    return {
      objectiveId: obj.id,
      objectiveLabel: obj.label,
      shortLabel: obj.shortLabel,
      disciplineId: obj.disciplineId,
      isPrimary,
      sharePct: shares[idx] ?? 0,
      ...(obj.targetSkillId ? { targetSkillId: obj.targetSkillId } : {}),
      ...(skill ? { skillName: skill.name } : {}),
      ...(prereq ? { prerequisiteCheck: prereq } : {}),
      availableExercisesCount: poolResults[idx].candidates.length,
      ...(poolResults[idx].missingReason
        ? { missingExercisesReason: poolResults[idx].missingReason }
        : {}),
    };
  });

  const secondaryObjectives = objectiveAllocations.filter((o) => !o.isPrimary);

  const coverageGaps: string[] = [];
  const gapIssues: ValidationIssue[] = [];
  for (const alloc of objectiveAllocations) {
    if (alloc.missingExercisesReason) {
      coverageGaps.push(alloc.missingExercisesReason);
      gapIssues.push({
        code: `COVERAGE_GAP_${alloc.objectiveId}`,
        severity: alloc.availableExercisesCount === 0 ? 'warning' : 'adjustment',
        title: `Cobertura parcial en ${alloc.shortLabel} (sin relleno)`,
        message: alloc.missingExercisesReason,
        suggestedResolution:
          'Añade el equipamiento necesario o resuelve la molestia articular para habilitar las progresiones faltantes.',
      });
    }
  }

  const maxExercisesPerSession =
    req.sessionDurationMin <= 25 ? 3 : req.sessionDurationMin <= 45 ? 4 : 5;

  const sessions: GeneratedSessionBlueprint[] = [];
  const coveredModalitiesByObj = new Map<string, Set<SkillModality>>();
  for (const obj of activeObjectives) {
    coveredModalitiesByObj.set(obj.id, new Set<SkillModality>());
  }

  if (!validation.blocked && activeObjectives.length > 0) {
    const usedExerciseCounts = new Map<string, number>();
    const usedModalityCounts = new Map<string, number>();

    for (let i = 0; i < scheduledDays.length; i++) {
      const dayCode = scheduledDays[i];
      const roleMeta = DAY_ROLES_BANK[i % DAY_ROLES_BANK.length];
      const splitLabel =
        methodology.sessionRolesTemplate[i % methodology.sessionRolesTemplate.length] ||
        roleMeta.label;

      const slotTargets = allocateSlotsForSession(
        objectiveAllocations,
        maxExercisesPerSession,
        i
      );

      const chosenForSession: Array<{
        entry: EngineExerciseEntry;
        objective: ObjectiveDefinition;
      }> = [];
      const usedEntryIdsInSession = new Set<string>();

      const pickForObjective = (
        objIdx: number,
        slotsNeeded: number
      ): Array<{ entry: EngineExerciseEntry; objective: ObjectiveDefinition }> => {
        const obj = activeObjectives[objIdx];
        const pool = poolResults[objIdx]?.candidates || [];
        if (pool.length === 0 || slotsNeeded <= 0) return [];
        const stepName = objectiveAllocations[objIdx]?.prerequisiteCheck?.assignedStepName;

        const ranked = pool
          .filter((ex) => !usedEntryIdsInSession.has(ex.id))
          .map((ex) => ({
            ex,
            score: scoreCandidateForSession({
              ex,
              objective: obj,
              req,
              effectiveAssessment,
              sport,
              sessionIndex: i,
              totalSessions: scheduledDays.length,
              stepName,
              usedExerciseCounts,
              usedModalityCounts,
            }),
          }))
          .sort((a, b) => b.score - a.score);

        const picked: Array<{ entry: EngineExerciseEntry; objective: ObjectiveDefinition }> = [];
        for (const item of ranked) {
          if (picked.length >= slotsNeeded) break;
          usedEntryIdsInSession.add(item.ex.id);
          usedExerciseCounts.set(item.ex.id, (usedExerciseCounts.get(item.ex.id) || 0) + 1);
          if (item.ex.modality) {
            const modKey = `${obj.id}:${item.ex.modality}`;
            usedModalityCounts.set(modKey, (usedModalityCounts.get(modKey) || 0) + 1);
            coveredModalitiesByObj.get(obj.id)?.add(item.ex.modality);
          }
          picked.push({ entry: item.ex, objective: obj });
        }
        return picked;
      };

      // 1. Allocate exact planned slots per active objective
      for (let objIdx = 0; objIdx < activeObjectives.length; objIdx++) {
        const picked = pickForObjective(objIdx, slotTargets[objIdx] || 0);
        chosenForSession.push(...picked);
      }

      // 2. If one objective had fewer compatible exercises (e.g. missing equipment) and another active objective still has genuine unused compatible exercises, top up only from real active objectives (NEVER from unrelated filler)
      if (chosenForSession.length < maxExercisesPerSession) {
        for (let objIdx = 0; objIdx < activeObjectives.length; objIdx++) {
          if (chosenForSession.length >= maxExercisesPerSession) break;
          const remaining = maxExercisesPerSession - chosenForSession.length;
          const extra = pickForObjective(objIdx, remaining);
          chosenForSession.push(...extra);
        }
      }

      const exercises = chosenForSession.map(({ entry, objective }, idx) =>
        buildExerciseItemFromEntry(
          entry,
          objective,
          idx,
          effectiveAssessment,
          volumePrescription,
          i
        )
      );

      const multiTag =
        secondaryObjectiveDefs.length > 0
          ? `${primaryObjective?.shortLabel || discipline.label} + ${secondaryObjectiveDefs
              .map((s) => s.shortLabel)
              .join(' + ')}`
          : discipline.label.split(' ')[0];

      const routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'> = {
        id: `rt-${programId}-${i + 1}`,
        userId: req.userId,
        title: `${multiTag} · Día ${i + 1}: ${splitLabel}`.slice(0, 80),
        focus: primaryObjective?.defaultFocus || 'fullbody',
        discipline: req.disciplineId,
        phaseLabel: periodization.mesocyclePhase,
        scheduledDays: [dayCode],
        estimatedMinutes: Math.max(15, Math.min(180, Math.round(req.sessionDurationMin))),
        exercises,
        assignedByCoach: false,
        programId,
        sessionRole: roleMeta.key.slice(0, 60),
        sessionPurpose: `${splitLabel} — ${roleMeta.purpose}`.slice(0, 220),
      };

      sessions.push({
        routine,
        dayRole: roleMeta.key,
        dayRoleLabel: splitLabel,
        sessionPurpose: `${splitLabel}: ${roleMeta.purpose}`,
        fatigueCategory: roleMeta.fatigueCategory,
        exerciseRationales: chosenForSession.map(({ entry, objective }, idx) => ({
          exerciseId: exercises[idx].id,
          exerciseName: entry.name,
          targetCapability: exercises[idx].targetCapability || entry.targetCapability,
          selectionReason: `${entry.movementPattern}. ${entry.movementIntent}`,
          substituteFamily: entry.substituteFamily,
          servedObjectiveId: objective.id,
          servedObjectiveLabel: objective.shortLabel,
          ...(entry.modality ? { modality: entry.modality } : {}),
        })),
      });
    }
  }

  // Build per-skill evaluation & advancement criteria report
  const skillEvaluations: ObjectiveSkillEvaluationReport[] = objectiveAllocations.map(
    (alloc, idx) => {
      const obj = activeObjectives[idx];
      const skill = obj?.targetSkillId ? getSkillById(obj.targetSkillId) : undefined;
      const evalEntry =
        effectiveAssessment.perSkillEvaluations?.[alloc.objectiveId] ||
        (alloc.targetSkillId
          ? effectiveAssessment.perSkillEvaluations?.[alloc.targetSkillId]
          : undefined);
      const assignedStep =
        skill?.progressionSteps.find((s) => s.id === alloc.prerequisiteCheck?.assignedStepId) ||
        skill?.progressionSteps[0];
      const nextStep =
        skill && assignedStep
          ? skill.progressionSteps.find((s) => s.order === assignedStep.order + 1)
          : undefined;
      const criteria = [
        ...(assignedStep?.advancementCriteria || []),
        ...(nextStep?.advancementCriteria?.slice(0, 1).map((c) => `Siguiente hito (${nextStep.name}): ${c}`) || []),
      ];

      const evaluatedStageLabel = evalEntry
        ? STAGE_LABELS[evalEntry.level]
        : alloc.prerequisiteCheck?.assignedStepName || 'Evaluación general';

      let painWarning: string | undefined;
      if (evalEntry?.hasPain) {
        painWarning =
          evalEntry.painNotes?.trim() ||
          `Molestia reportada en evaluación de ${alloc.shortLabel}: carga protegida.`;
      } else if (
        alloc.targetSkillId === 'skill_full_planche' &&
        (effectiveAssessment.limitations.includes('wrist_pain') ||
          effectiveAssessment.limitations.includes('elbow_tendonitis'))
      ) {
        painWarning = 'Limitación articular activa (muñeca/codo): progresión de Planche filtrada.';
      } else if (
        alloc.targetSkillId === 'skill_front_lever' &&
        effectiveAssessment.limitations.includes('elbow_tendonitis')
      ) {
        painWarning = 'Tendinopatía de codo activa: isométricos y negativas de brazos rectos restringidos.';
      }

      return {
        objectiveId: alloc.objectiveId,
        objectiveLabel: alloc.objectiveLabel,
        shortLabel: alloc.shortLabel,
        ...(alloc.targetSkillId ? { skillId: alloc.targetSkillId } : {}),
        ...(skill ? { skillName: skill.name } : {}),
        evaluatedStageLabel,
        assignedStepId: alloc.prerequisiteCheck?.assignedStepId,
        assignedStepName: alloc.prerequisiteCheck?.assignedStepName,
        modalityCoverage: Array.from(coveredModalitiesByObj.get(alloc.objectiveId) || []),
        advancementCriteria: criteria,
        ...(painWarning ? { painWarning } : {}),
      };
    }
  );

  const highRiskNames = Array.from(
    new Set(
      sessions.flatMap((s, sIdx) =>
        s.routine.exercises
          .filter((ex) => (ex.tempoOrNotes || '').includes('Supervisión requerida'))
          .map((ex) => ex.name)
      )
    )
  );
  const highRiskExercisesPresent = highRiskNames.length > 0;
  const supervisionIssues: ValidationIssue[] = highRiskExercisesPresent
    ? [
        {
          code: 'HIGH_RISK_SUPERVISION_REQUIRED',
          severity: 'warning',
          title: 'Ejercicios técnicos de alto riesgo con supervisión recomendada',
          message: `Incluye movimientos exigentes (${highRiskNames.join(', ')}) que requieren nivel mínimo validado y supervisión de un entrenador cualificado.`,
          suggestedResolution:
            'Aprende la técnica progresivamente con un profesional cualificado o sustituye por variantes de menor complejidad técnica si entrenas solo.',
        },
      ]
    : [];

  const programTitle =
    (req.programTitle || '').trim() ||
    (sport
      ? `Preparación ${sport.nombre} · ${discipline.label.split(' ')[0]}`
      : secondaryObjectiveDefs.length > 0
      ? `${primaryObjective?.shortLabel || discipline.label} + ${secondaryObjectiveDefs
          .map((s) => s.shortLabel)
          .join(' + ')}`
      : `${discipline.label} · ${primaryObjective?.shortLabel || 'Plan Inteligente'}`);

  const targetSkill = primaryObjective?.targetSkillId
    ? getSkillById(primaryObjective.targetSkillId)
    : undefined;
  const deterministicExplanationParts: string[] = [
    `Disciplina: ${discipline.label}${req.subTrack ? ` (${req.subTrack})` : ''}${
      sport ? ` · Deporte: ${sport.nombre} (${sport.familia})` : ''
    } · Objetivo principal (${shares[0]}%): ${primaryObjective?.label || req.objectiveId}${
      secondaryObjectives.length > 0
        ? ` · Secundarios: ${secondaryObjectives
            .map((s) => `${s.shortLabel} (${s.sharePct}%)`)
            .join(', ')}`
        : ''
    }.`,
    `Evaluación objetiva de nivel: ${capacityEval.evaluatedLevel.toUpperCase()} (${capacityEval.confidenceNote}).`,
    `Metodología: ${methodology.label} bajo ${periodization.modelLabel} (${periodization.durationWeeks} semanas).`,
    volumePrescription.loadPercentageNote,
    `Protocolo de intensificación: ${volumePrescription.intensificationRecommendation.label}. ${volumePrescription.intensificationRecommendation.safetyLimitNote}`,
  ];
  if (sport) {
    deterministicExplanationParts.push(
      `Énfasis deportivo (${sport.nombre}): ${sport.capacidadesDominantes.join(', ')}. Prevención prioritaria: ${sport.lesionesFrecuentes.join(', ')}.`
    );
  }
  if (targetSkill) {
    deterministicExplanationParts.push(
      `Habilidad analizada: ${targetSkill.name}. ${validation.prerequisiteCheck.assignedPhaseLabel}.`
    );
  }
  if (coverageGaps.length > 0) {
    deterministicExplanationParts.push(`Huecos detectados (sin relleno): ${coverageGaps.join(' ')}`);
  }
  const allIssues = [...validation.issues, ...gapIssues, ...supervisionIssues];
  if (allIssues.length > 0) {
    deterministicExplanationParts.push(
      `Ajustes/validaciones aplicadas: ${allIssues.map((i) => i.title).join(' | ')}.`
    );
  }

  const initialVersion: ProgramVersionEntry = {
    version: 1,
    createdAtIso: new Date().toISOString(),
    reason: 'Creación inicial del programa personalizado',
    changesSummary: `${scheduledDays.length} días/sem · ${methodology.label} · Fase ${periodization.mesocyclePhase}`,
    daysPerWeek: scheduledDays.length,
    phase: periodization.mesocyclePhase,
    sessionsCount: sessions.length,
  };

  return {
    programId,
    title: programTitle.slice(0, 100),
    disciplineId: req.disciplineId,
    subTrack: req.subTrack,
    objectiveId: req.objectiveId,
    objectiveLabel: primaryObjective?.label || req.objectiveId,
    secondaryObjectives,
    objectiveAllocations,
    skillEvaluations,
    coverageGaps,
    methodologyId: methodology.id,
    methodologyLabel: methodology.label,
    capacityEvaluation: capacityEval,
    prerequisiteCheck: validation.prerequisiteCheck,
    periodization,
    validationIssues: allIssues,
    blocked: validation.blocked,
    sessions,
    deterministicExplanation: deterministicExplanationParts.join(' '),
    evidenceUsed,
    safetyDisclaimer:
      'Orientación deportiva basada en ciencias del ejercicio y criterio técnico. No sustituye valoración médica ni promete prevención absoluta de lesiones. Ante dolor, lesión o condición médica previa, consulta con un profesional médico o entrenador cualificado.',
    ...(sport
      ? {
          sportDefinition: {
            id: sport.id,
            nombre: sport.nombre,
            familiaId: sport.familiaId,
            familia: sport.familia,
          },
        }
      : {}),
    highRiskExercisesPresent,
    versions: [initialVersion],
  };
}
