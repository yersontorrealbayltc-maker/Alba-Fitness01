import { getMethodologyById, getObjectiveById } from './objectives.js';
import { getSportById } from './sportsCatalog.js';
import {
  applyPerSkillEvaluationsToAssessment,
  evaluateSkillPrerequisites,
} from './prerequisites.js';
import type {
  PrerequisiteCheckResult,
  ProgramGenerationRequest,
  ValidationIssue,
} from './types.js';

export interface ProgramValidationResult {
  valid: boolean;
  blocked: boolean;
  resolvedMethodologyId: string;
  resolvedDaysPerWeek: number;
  resolvedSecondaryObjectiveIds: string[];
  secondaryPrerequisiteChecks: Record<string, PrerequisiteCheckResult>;
  prerequisiteCheck: PrerequisiteCheckResult;
  issues: ValidationIssue[];
}

export function validateProgramRequest(
  req: ProgramGenerationRequest
): ProgramValidationResult {
  const issues: ValidationIssue[] = [];
  let blocked = false;
  let resolvedMethodologyId = req.methodologyId;
  const resolvedDaysPerWeek = Math.max(1, Math.min(7, Math.round(req.daysPerWeek)));
  const effectiveAssessment = applyPerSkillEvaluationsToAssessment(req.assessment);

  const objective = getObjectiveById(req.objectiveId);
  if (!objective || objective.disciplineId !== req.disciplineId) {
    issues.push({
      code: 'OBJECTIVE_DISCIPLINE_MISMATCH',
      severity: 'error',
      title: 'Objetivo incompatible con la disciplina',
      message: 'El objetivo seleccionado no pertenece a la disciplina activa.',
      suggestedResolution: 'Selecciona un objetivo específico dentro de tu disciplina elegida.',
    });
    blocked = true;
  }

  if (req.sportId) {
    const sportDef = getSportById(req.sportId);
    if (!sportDef) {
      issues.push({
        code: 'UNKNOWN_SPORT_ID',
        severity: 'warning',
        title: `Deporte no registrado en catálogo (${req.sportId})`,
        message: 'El deporte indicado no coincide con el catálogo oficial LA28 / familias deportivas.',
        suggestedResolution: 'Selecciona un deporte desde el catálogo oficial de Alba Fitness.',
      });
    }
  } else if (req.objectiveId === 'spt_sport_specific') {
    issues.push({
      code: 'SPORT_NOT_SPECIFIED',
      severity: 'adjustment',
      title: 'Objetivo deportivo específico sin deporte seleccionado',
      message: 'No indicaste un deporte concreto; se utilizarán capacidades atléticas generales compatibles.',
      suggestedResolution: 'Elige tu deporte (LA28 o familia deportiva) para adaptar prehab y capacidades dominantes.',
    });
  }

  // Deduplicate and enforce limit of 2 secondary objectives
  const rawSecondary = Array.isArray(req.secondaryObjectiveIds)
    ? req.secondaryObjectiveIds
    : [];
  const uniqueValidSecondary: string[] = [];
  for (const secId of rawSecondary) {
    if (!secId || secId === req.objectiveId) continue;
    if (uniqueValidSecondary.includes(secId)) continue;
    const secObj = getObjectiveById(secId);
    if (!secObj) {
      issues.push({
        code: 'UNKNOWN_SECONDARY_OBJECTIVE',
        severity: 'warning',
        title: `Objetivo secundario desconocido ignorado (${secId})`,
        message: 'Se omitió un objetivo secundario no registrado en el catálogo oficial.',
        suggestedResolution: 'Elige objetivos secundarios desde el catálogo oficial.',
      });
      continue;
    }
    uniqueValidSecondary.push(secId);
  }

  if (uniqueValidSecondary.length > 2) {
    issues.push({
      code: 'SECONDARY_OBJECTIVES_CAPPED',
      severity: 'adjustment',
      title: 'Límite máximo de 2 objetivos secundarios aplicado',
      message: `Se recibieron ${uniqueValidSecondary.length} objetivos secundarios; se conservaron los primeros 2 para no diluir el estímulo.`,
      suggestedResolution: 'Prioriza 1 objetivo principal y hasta 2 secundarios por bloque.',
    });
  }
  const resolvedSecondaryObjectiveIds = uniqueValidSecondary.slice(0, 2);

  const methodology = getMethodologyById(req.methodologyId);
  if (methodology) {
    if (resolvedDaysPerWeek < methodology.minDays || resolvedDaysPerWeek > methodology.maxDays) {
      issues.push({
        code: 'SPLIT_DAYS_CONTRADICTION',
        severity: 'error',
        title: `Incompatibilidad entre split (${methodology.label}) y disponibilidad (${resolvedDaysPerWeek} días)`,
        message: `"${methodology.label}" requiere entre ${methodology.minDays} y ${methodology.maxDays} días semanales reales para sostener frecuencia y recuperación coherentes.`,
        suggestedResolution:
          resolvedDaysPerWeek <= 3
            ? 'Cambia a Full Body o Push/Pull/Legs de 3 días (o aumenta tu disponibilidad semanal).'
            : 'Ajusta el número de días o selecciona Upper/Lower o Especialización.',
      });
      blocked = true;
    }
    if (!methodology.disciplines.includes(req.disciplineId)) {
      issues.push({
        code: 'SPLIT_DISCIPLINE_MISMATCH',
        severity: 'warning',
        title: 'Metodología ajustada a la disciplina',
        message: `"${methodology.label}" no es óptima para ${req.disciplineId}; se adapta a estructura por capacidades.`,
        suggestedResolution: 'Usar metodología híbrida o específica de la disciplina.',
      });
      resolvedMethodologyId = 'hybrid_athletic';
    }
  }

  // Weighted calisthenics safety gate: do not prescribe heavy added weight if strict BW < 6
  if (
    req.disciplineId === 'weighted_calisthenics' &&
    (effectiveAssessment.maxStrictPullUps < 6 || effectiveAssessment.maxStrictDips < 8)
  ) {
    issues.push({
      code: 'WEIGHTED_CALISTHENICS_PREREQUISITE',
      severity: 'error',
      title: 'Base corporal insuficiente para lastre pesado',
      message: `Para programar calistenia lastrada segura se recomienda dominar al menos 6 dominadas y 8 fondos estrictos sin lastre (actual: ${effectiveAssessment.maxStrictPullUps} dominadas / ${effectiveAssessment.maxStrictDips} fondos).`,
      suggestedResolution:
        'Comienza con Calistenia Básica para consolidar técnica y fuerza relativa antes de añadir cinturón de lastre.',
    });
    blocked = true;
  }

  // Equipment sanity check
  if (req.equipment.length === 0) {
    issues.push({
      code: 'NO_EQUIPMENT_SELECTED',
      severity: 'error',
      title: 'Falta equipamiento o superficie disponible',
      message: 'Debes indicar al menos una superficie o equipamiento (por ejemplo suelo / peso corporal).',
      suggestedResolution: 'Activa al menos "Peso corporal / Suelo".',
    });
    blocked = true;
  }

  if (
    req.disciplineId === 'hypertrophy' &&
    req.equipment.length === 1 &&
    req.equipment[0] === 'bodyweight' &&
    resolvedMethodologyId === 'arnold_split'
  ) {
    issues.push({
      code: 'ARNOLD_BODYWEIGHT_CONTRADICTION',
      severity: 'warning',
      title: 'Split Arnold con equipamiento mínimo',
      message: 'Sin pesas ni poleas, un Arnold Split de 6 días ofrece poca variedad de estímulo por grupo.',
      suggestedResolution: 'Recomendado cambiar a Full Body / Calistenia o añadir mancuernas/gimnasio.',
    });
  }

  // Skill prerequisite check (never blocks, instead transparently routes to validated bridge step & warns!)
  const prerequisiteCheck = evaluateSkillPrerequisites(
    objective?.targetSkillId,
    effectiveAssessment
  );
  if (!prerequisiteCheck.allowedTargetSkill && objective?.targetSkillId) {
    issues.push({
      code: 'SKILL_PREREQUISITES_UNMET',
      severity: 'adjustment',
      title: 'Habilidad objetivo protegida por prerrequisitos reales',
      message: `Aún faltan prerrequisitos para "${objective.shortLabel}": ${prerequisiteCheck.missingPrerequisites[0] || 'base escapular y articular'}.`,
      suggestedResolution: `El motor asignó automáticamente la fase puente segura: "${prerequisiteCheck.assignedStepName}".`,
    });
  }

  const secondaryPrerequisiteChecks: Record<string, PrerequisiteCheckResult> = {};
  for (const secId of resolvedSecondaryObjectiveIds) {
    const secObj = getObjectiveById(secId);
    if (!secObj) continue;
    const secCheck = evaluateSkillPrerequisites(secObj.targetSkillId, effectiveAssessment);
    secondaryPrerequisiteChecks[secId] = secCheck;
    if (!secCheck.allowedTargetSkill && secObj.targetSkillId) {
      issues.push({
        code: `SECONDARY_SKILL_PREREQUISITES_UNMET_${secId}`,
        severity: 'adjustment',
        title: `Objetivo secundario protegido: ${secObj.shortLabel}`,
        message: `Faltan prerrequisitos para "${secObj.shortLabel}": ${secCheck.missingPrerequisites[0] || 'base articular'}.`,
        suggestedResolution: `Fase puente secundaria asignada: "${secCheck.assignedStepName}".`,
      });
    }
  }

  // Duration vs volume guard
  if (req.sessionDurationMin < 25) {
    issues.push({
      code: 'SHORT_SESSION_CAP',
      severity: 'adjustment',
      title: 'Sesiones cortas (<25 min)',
      message: 'Se priorizan únicamente ejercicios principales de alto retorno y se recortan accesorios.',
      suggestedResolution: 'Considera ampliar a 40–55 min si deseas mayor volumen por sesión.',
    });
  }

  return {
    valid: !blocked,
    blocked,
    resolvedMethodologyId,
    resolvedDaysPerWeek,
    resolvedSecondaryObjectiveIds,
    secondaryPrerequisiteChecks,
    prerequisiteCheck,
    issues,
  };
}
