import { getObjectiveById } from './objectives.js';
import { getSkillById } from './skillsCatalog.js';
import type {
  InitialCapacityAssessment,
  PrerequisiteCheckResult,
  SkillSelfEvaluation,
} from './types.js';

function findEvalForSkill(
  assessment: InitialCapacityAssessment,
  targetSkillId?: string
): SkillSelfEvaluation | undefined {
  const map = assessment.perSkillEvaluations;
  if (!map) return undefined;
  if (targetSkillId && map[targetSkillId]) return map[targetSkillId];
  return Object.values(map).find((entry) => {
    if (entry.skillId && entry.skillId === targetSkillId) return true;
    if (entry.objectiveId) {
      const obj = getObjectiveById(entry.objectiveId);
      if (obj?.targetSkillId && obj.targetSkillId === targetSkillId) return true;
    }
    return false;
  });
}

/**
 * Merges explicit per-skill self-evaluations into effective assessment thresholds
 * so pre-generation per-skill screening directly informs step assignment.
 */
export function applyPerSkillEvaluationsToAssessment(
  assessment: InitialCapacityAssessment
): InitialCapacityAssessment {
  const next: InitialCapacityAssessment = {
    ...assessment,
    limitations: [...assessment.limitations],
  };

  const plancheEval = findEvalForSkill(assessment, 'skill_full_planche');
  if (plancheEval) {
    const hold = Math.max(0, Number(plancheEval.holdSeconds) || 0);
    if (plancheEval.level === 'foundation') {
      next.plancheLeanSeconds = Math.max(next.plancheLeanSeconds, hold || 20);
    } else if (plancheEval.level === 'tuck') {
      next.plancheLeanSeconds = Math.max(next.plancheLeanSeconds, 25);
      next.tuckPlancheSeconds = Math.max(next.tuckPlancheSeconds, hold || 12);
    } else if (plancheEval.level === 'adv_tuck') {
      next.plancheLeanSeconds = Math.max(next.plancheLeanSeconds, 25);
      next.tuckPlancheSeconds = Math.max(next.tuckPlancheSeconds, 12);
      next.advTuckPlancheSeconds = Math.max(next.advTuckPlancheSeconds, hold || 10);
    } else if (plancheEval.level === 'straddle_half') {
      next.plancheLeanSeconds = Math.max(next.plancheLeanSeconds, 25);
      next.tuckPlancheSeconds = Math.max(next.tuckPlancheSeconds, 14);
      next.advTuckPlancheSeconds = Math.max(next.advTuckPlancheSeconds, 10);
      next.straddlePlancheSeconds = Math.max(next.straddlePlancheSeconds, hold || 6);
    } else if (plancheEval.level === 'full') {
      next.plancheLeanSeconds = Math.max(next.plancheLeanSeconds, 30);
      next.tuckPlancheSeconds = Math.max(next.tuckPlancheSeconds, 15);
      next.advTuckPlancheSeconds = Math.max(next.advTuckPlancheSeconds, 12);
      next.straddlePlancheSeconds = Math.max(next.straddlePlancheSeconds, hold || 8);
    }
  }

  const flEval = findEvalForSkill(assessment, 'skill_front_lever');
  if (flEval) {
    const hold = Math.max(0, Number(flEval.holdSeconds) || 0);
    if (flEval.level === 'foundation') {
      next.hollowBodySeconds = Math.max(next.hollowBodySeconds, 35);
    } else if (flEval.level === 'tuck') {
      next.hollowBodySeconds = Math.max(next.hollowBodySeconds, 35);
      next.tuckFrontLeverSeconds = Math.max(next.tuckFrontLeverSeconds, hold || 12);
    } else if (flEval.level === 'adv_tuck') {
      next.hollowBodySeconds = Math.max(next.hollowBodySeconds, 35);
      next.tuckFrontLeverSeconds = Math.max(next.tuckFrontLeverSeconds, 14);
      next.advTuckFrontLeverSeconds = Math.max(next.advTuckFrontLeverSeconds, hold || 10);
    } else if (flEval.level === 'straddle_half') {
      next.hollowBodySeconds = Math.max(next.hollowBodySeconds, 40);
      next.tuckFrontLeverSeconds = Math.max(next.tuckFrontLeverSeconds, 15);
      next.advTuckFrontLeverSeconds = Math.max(next.advTuckFrontLeverSeconds, 10);
      next.straddleFrontLeverSeconds = Math.max(next.straddleFrontLeverSeconds, hold || 6);
    } else if (flEval.level === 'full') {
      next.hollowBodySeconds = Math.max(next.hollowBodySeconds, 45);
      next.tuckFrontLeverSeconds = Math.max(next.tuckFrontLeverSeconds, 15);
      next.advTuckFrontLeverSeconds = Math.max(next.advTuckFrontLeverSeconds, 12);
      next.straddleFrontLeverSeconds = Math.max(next.straddleFrontLeverSeconds, hold || 8);
    }
  }

  const hsEval = findEvalForSkill(assessment, 'skill_handstand');
  if (hsEval) {
    const hold = Math.max(0, Number(hsEval.holdSeconds) || 0);
    if (hsEval.level === 'foundation' || hsEval.level === 'tuck') {
      next.wallHandstandSeconds = Math.max(next.wallHandstandSeconds, hold || 35);
    } else if (
      hsEval.level === 'adv_tuck' ||
      hsEval.level === 'straddle_half' ||
      hsEval.level === 'full'
    ) {
      next.wallHandstandSeconds = Math.max(next.wallHandstandSeconds, 40);
      next.freestandingHandstandSeconds = Math.max(next.freestandingHandstandSeconds, hold || 15);
    }
  }

  const blEval = findEvalForSkill(assessment, 'skill_back_lever');
  if (blEval) {
    if (blEval.level !== 'not_started') {
      next.hollowBodySeconds = Math.max(next.hollowBodySeconds, 30);
      next.ringSupportHoldSeconds = Math.max(next.ringSupportHoldSeconds, 25);
    }
    if (blEval.level === 'straddle_half' || blEval.level === 'full') {
      next.maxStrictPullUps = Math.max(next.maxStrictPullUps, 8);
    }
  }

  const muEval = findEvalForSkill(assessment, 'skill_muscle_up');
  if (muEval && (muEval.level === 'straddle_half' || muEval.level === 'full')) {
    next.maxStrictPullUps = Math.max(next.maxStrictPullUps, 10);
    next.maxStrictDips = Math.max(next.maxStrictDips, 12);
  }

  const hfEval = findEvalForSkill(assessment, 'skill_human_flag');
  if (hfEval && (hfEval.level === 'straddle_half' || hfEval.level === 'full')) {
    next.maxStrictPullUps = Math.max(next.maxStrictPullUps, 12);
    next.maxStrictDips = Math.max(next.maxStrictDips, 15);
    next.wallHandstandSeconds = Math.max(next.wallHandstandSeconds, 30);
    next.hollowBodySeconds = Math.max(next.hollowBodySeconds, 35);
  }

  return next;
}

/**
 * Enforces objective capability gates so a user cannot jump directly to elite skills
 * (Full Planche, Full Front Lever, Iron Cross, Maltese, Carusso, Carmona, Heavy Muscle Up)
 * merely by clicking "Avanzado".
 */
export function evaluateSkillPrerequisites(
  targetSkillId: string | undefined,
  rawAssessment: InitialCapacityAssessment
): PrerequisiteCheckResult {
  if (!targetSkillId) {
    return {
      allowedTargetSkill: true,
      assignedPhaseLabel: 'Progresión estructural acorde a métricas actuales',
      missingPrerequisites: [],
      anatomicalGuidance: [],
    };
  }

  const skill = getSkillById(targetSkillId);
  if (!skill) {
    return {
      allowedTargetSkill: true,
      assignedPhaseLabel: 'Habilidad personalizada',
      missingPrerequisites: [],
      anatomicalGuidance: [],
    };
  }

  const assessment = applyPerSkillEvaluationsToAssessment(rawAssessment);
  const missing: string[] = [];
  const t = skill.prerequisiteThresholds;

  if (t.minPullUps && assessment.maxStrictPullUps < t.minPullUps) {
    missing.push(`Requiere >= ${t.minPullUps} dominadas estrictas (actual: ${assessment.maxStrictPullUps}).`);
  }
  if (t.minDips && assessment.maxStrictDips < t.minDips) {
    missing.push(`Requiere >= ${t.minDips} fondos estrictos (actual: ${assessment.maxStrictDips}).`);
  }
  if (t.minPushUps && assessment.maxStrictPushUps < t.minPushUps) {
    missing.push(`Requiere >= ${t.minPushUps} flexiones estrictas (actual: ${assessment.maxStrictPushUps}).`);
  }
  if (t.minHollowSec && assessment.hollowBodySeconds < t.minHollowSec) {
    missing.push(`Requiere >= ${t.minHollowSec}s de Hollow Body (actual: ${assessment.hollowBodySeconds}s).`);
  }
  if (t.minWristScore && assessment.wristComfortScore < t.minWristScore) {
    missing.push(`Tolerancia de muñeca mínima ${t.minWristScore}/5 (actual: ${assessment.wristComfortScore}/5).`);
  }
  if (t.minShoulderScore && assessment.shoulderFlexionScore < t.minShoulderScore) {
    missing.push(`Flexión de hombro mínima ${t.minShoulderScore}/5 (actual: ${assessment.shoulderFlexionScore}/5).`);
  }
  if (t.minPlancheLeanSec && assessment.plancheLeanSeconds < t.minPlancheLeanSec) {
    missing.push(`Requiere >= ${t.minPlancheLeanSec}s de Planche Lean estable (actual: ${assessment.plancheLeanSeconds}s).`);
  }
  if (t.minTuckPlancheSec && assessment.tuckPlancheSeconds < t.minTuckPlancheSec) {
    missing.push(`Requiere >= ${t.minTuckPlancheSec}s en Tuck Planche limpio (actual: ${assessment.tuckPlancheSeconds}s).`);
  }
  if (t.minAdvTuckPlancheSec && assessment.advTuckPlancheSeconds < t.minAdvTuckPlancheSec) {
    missing.push(`Requiere >= ${t.minAdvTuckPlancheSec}s en Adv. Tuck Planche (actual: ${assessment.advTuckPlancheSeconds}s).`);
  }
  if (t.minStraddlePlancheSec && assessment.straddlePlancheSeconds < t.minStraddlePlancheSec) {
    missing.push(`Requiere >= ${t.minStraddlePlancheSec}s en Straddle Planche (actual: ${assessment.straddlePlancheSeconds}s).`);
  }
  if (t.minTuckFlSec && assessment.tuckFrontLeverSeconds < t.minTuckFlSec) {
    missing.push(`Requiere >= ${t.minTuckFlSec}s en Tuck Front Lever (actual: ${assessment.tuckFrontLeverSeconds}s).`);
  }
  if (t.minAdvTuckFlSec && assessment.advTuckFrontLeverSeconds < t.minAdvTuckFlSec) {
    missing.push(`Requiere >= ${t.minAdvTuckFlSec}s en Adv. Tuck Front Lever (actual: ${assessment.advTuckFrontLeverSeconds}s).`);
  }
  if (t.minWallHsSec && assessment.wallHandstandSeconds < t.minWallHsSec) {
    missing.push(`Requiere >= ${t.minWallHsSec}s de pino pecho a la pared (actual: ${assessment.wallHandstandSeconds}s).`);
  }
  if (t.minFreestandingHsSec && assessment.freestandingHandstandSeconds < t.minFreestandingHsSec) {
    missing.push(`Requiere >= ${t.minFreestandingHsSec}s de pino libre (actual: ${assessment.freestandingHandstandSeconds}s).`);
  }
  if (t.minRingSupportSec && assessment.ringSupportHoldSeconds < t.minRingSupportSec) {
    missing.push(`Requiere >= ${t.minRingSupportSec}s de soporte firme en anillas (actual: ${assessment.ringSupportHoldSeconds}s).`);
  }
  if (t.minWeightedPullUpKg && assessment.weightedPullUpMaxAddedKg < t.minWeightedPullUpKg) {
    missing.push(`Requiere >= +${t.minWeightedPullUpKg} kg en dominada lastrada (actual: +${assessment.weightedPullUpMaxAddedKg} kg).`);
  }
  if (t.minWeightedDipKg && assessment.weightedDipMaxAddedKg < t.minWeightedDipKg) {
    missing.push(`Requiere >= +${t.minWeightedDipKg} kg en fondo lastrado (actual: +${assessment.weightedDipMaxAddedKg} kg).`);
  }

  // Active joint limitations block high-stress full skills
  if (
    (skill.id === 'skill_full_planche' || skill.id === 'skill_handstand') &&
    assessment.limitations.includes('wrist_pain')
  ) {
    missing.push('Molestia activa en muñeca: se excluyen apoyos agresivos y se limita a trabajo compatible sin dolor.');
  }
  if (
    (skill.id === 'skill_full_planche' || skill.id === 'skill_front_lever') &&
    assessment.limitations.includes('elbow_tendonitis')
  ) {
    missing.push('Molestia tendinosa de codo reportada: se restringen isométricos/negativas de brazos rectos hasta recuperar tolerancia.');
  }
  if (
    (skill.id === 'skill_iron_cross' ||
      skill.id === 'skill_carusso_rings' ||
      skill.id === 'skill_carmona_rings' ||
      skill.id === 'skill_back_lever') &&
    assessment.limitations.includes('elbow_tendonitis')
  ) {
    missing.push('Molestia tendinosa de codo reportada: prohibida carga directa de brazos rectos pesados hasta recuperar tolerancia.');
  }

  const findStep = (stepId: string) =>
    skill.progressionSteps.find((s) => s.id === stepId) || skill.progressionSteps[0];

  // Choose realistic step based on verified metrics & per-skill self-evaluation
  let assignedStep = skill.progressionSteps[0];
  if (skill.id === 'skill_full_planche') {
    if (missing.length === 0) {
      assignedStep = findStep('pl_full');
    } else if (assessment.advTuckPlancheSeconds >= 8 && assessment.wristComfortScore >= 4) {
      assignedStep = findStep('pl_straddle');
    } else if (assessment.tuckPlancheSeconds >= 8 && assessment.wristComfortScore >= 3) {
      assignedStep = findStep('pl_adv_tuck');
    } else if (assessment.plancheLeanSeconds >= 15 && assessment.maxStrictDips >= 8) {
      assignedStep = findStep('pl_tuck');
    } else if (assessment.plancheLeanSeconds >= 5) {
      assignedStep = findStep('pl_lean');
    } else {
      assignedStep = findStep('pl_accessory_scap');
    }
  } else if (skill.id === 'skill_front_lever') {
    if (missing.length === 0 && assessment.straddleFrontLeverSeconds >= 5) {
      assignedStep = findStep('fl_straddle_full');
    } else if (assessment.advTuckFrontLeverSeconds >= 8) {
      assignedStep = findStep('fl_one_leg');
    } else if (assessment.tuckFrontLeverSeconds >= 10) {
      assignedStep = findStep('fl_adv_tuck');
    } else if (assessment.maxStrictPullUps >= 6 || assessment.tuckFrontLeverSeconds >= 3) {
      assignedStep = findStep('fl_tuck');
    } else {
      assignedStep = findStep('fl_scap_active');
    }
  } else if (skill.id === 'skill_handstand') {
    if (assessment.freestandingHandstandSeconds >= 15) {
      assignedStep = findStep('hs_hspu');
    } else if (assessment.wallHandstandSeconds >= 30) {
      assignedStep = findStep('hs_rebalance');
    } else {
      assignedStep = findStep('hs_wall');
    }
  } else if (skill.id === 'skill_back_lever') {
    if (missing.length === 0) {
      assignedStep = findStep('bl_full');
    } else if (assessment.maxStrictPullUps >= 6 && assessment.ringSupportHoldSeconds >= 20) {
      assignedStep = findStep('bl_tuck_straddle');
    } else if (assessment.hollowBodySeconds >= 25) {
      assignedStep = findStep('bl_negatives');
    } else {
      assignedStep = findStep('bl_german_hang');
    }
  } else if (skill.id === 'skill_muscle_up') {
    if (missing.length === 0) {
      assignedStep = findStep('mu_strict');
    } else if (assessment.maxStrictPullUps >= 7) {
      assignedStep = findStep('mu_explosive_pull');
    } else if (assessment.maxStrictPullUps >= 4) {
      assignedStep = findStep('mu_negative_transition');
    } else {
      assignedStep = findStep('mu_accessory_grip');
    }
  } else if (skill.id === 'skill_human_flag') {
    if (missing.length === 0) {
      assignedStep = findStep('hf_straddle_full');
    } else if (assessment.maxStrictPullUps >= 8 && assessment.hollowBodySeconds >= 25) {
      assignedStep = findStep('hf_vertical');
    } else {
      assignedStep = findStep('hf_accessory');
    }
  } else if (missing.length === 0 && skill.progressionSteps.length > 1) {
    assignedStep = skill.progressionSteps[skill.progressionSteps.length - 1];
  }

  const allowedTargetSkill = missing.length === 0;
  const anatomicalGuidance = [skill.anatomicalNotes, ...skill.jointDemands.map((d) => `Demanda articular: ${d}`)];
  if (skill.variantDocumentation) {
    anatomicalGuidance.unshift(skill.variantDocumentation);
  }

  return {
    allowedTargetSkill,
    assignedPhaseLabel: allowedTargetSkill
      ? `Habilitado: ${assignedStep.name}`
      : `Fase puente asignada: ${assignedStep.name}`,
    assignedStepId: assignedStep.id,
    assignedStepName: assignedStep.name,
    missingPrerequisites: missing,
    anatomicalGuidance,
  };
}
