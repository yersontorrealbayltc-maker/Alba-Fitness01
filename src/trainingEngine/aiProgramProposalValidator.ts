import type { ExerciseItem, WorkoutRoutine } from '../types.js';
import { distributeDaysAcrossWeek } from '../utils/trainingPlanner.js';
import { evaluateCapacityLevel, getEngineDiscipline } from './disciplines.js';
import {
  ENGINE_EXERCISES,
  filterEngineExercises,
  findExerciseSubstitutes,
} from './exercisesCatalog.js';
import {
  getMethodologiesForDiscipline,
  getMethodologyById,
  getObjectiveById,
  getObjectivesForDiscipline,
} from './objectives.js';
import { buildPeriodizationPlan } from './periodizationEngine.js';
import { evaluateSkillPrerequisites } from './prerequisites.js';
import { validateProgramRequest } from './programValidator.js';
import { RESEARCH_KNOWLEDGE_BASE, selectRelevantResearch } from './researchKnowledgeBase.js';
import { generateAlbaIntelligenceProgram } from './selectionEngine.js';
import type {
  EngineDisciplineId,
  EngineExerciseEntry,
  EquipmentCategoryId,
  GeneratedSessionBlueprint,
  GeneratedTrainingProgram,
  GymnasticsApparatusId,
  InitialCapacityAssessment,
  PeriodizationModelId,
  ProgramGenerationRequest,
  ProgramVersionEntry,
  ValidationIssue,
} from './types.js';
import { computeVolumeAndIntensity } from './volumeIntensityEngine.js';

export interface AiProposedExerciseDraft {
  exerciseId: string;
  sets?: number;
  reps?: string;
  holdSeconds?: number;
  addedLoadKg?: number;
  weightKg?: number;
  restSeconds?: number;
  targetRpe?: number;
  targetRir?: number;
  rationale?: string;
}

export interface AiProposedSessionDraft {
  dayCode?: string;
  title: string;
  dayRoleLabel?: string;
  sessionPurpose?: string;
  fatigueCategory?: 'alta' | 'media' | 'baja_tecnica';
  exercises: AiProposedExerciseDraft[];
}

export interface AiProposedPlanPayload {
  title?: string;
  disciplineId: string;
  subTrack?: string;
  objectiveId: string;
  methodologyId: string;
  periodizationModel?: PeriodizationModelId;
  daysPerWeek: number;
  sessionDurationMin: number;
  equipment?: EquipmentCategoryId[];
  sessions: AiProposedSessionDraft[];
  evidenceIds?: string[];
  coachReasoning?: string;
}

export interface ValidatedAiProposalResult {
  valid: boolean;
  blocked: boolean;
  program: GeneratedTrainingProgram;
  repairsApplied: string[];
  rejectedExerciseIds: string[];
  acceptedEvidenceIds: string[];
}

const VALID_DISCIPLINES = new Set<EngineDisciplineId>([
  'hypertrophy',
  'strength',
  'calisthenics',
  'weighted_calisthenics',
  'gymnastics',
  'mobility',
  'conditioning',
  'endurance',
  'speed_power',
  'sports',
]);

const EXERCISE_BY_ID = new Map<string, EngineExerciseEntry>(
  ENGINE_EXERCISES.map((ex) => [ex.id, ex])
);
const RESEARCH_IDS = new Set<string>(RESEARCH_KNOWLEDGE_BASE.map((r) => r.id));

function expandEquipmentSet(equipment: EquipmentCategoryId[]): Set<EquipmentCategoryId> {
  const eqSet = new Set<EquipmentCategoryId>(equipment);
  if (eqSet.has('gym')) {
    eqSet.add('bodyweight');
    eqSet.add('suelo');
    eqSet.add('home_dumbbells');
  }
  if (eqSet.has('home_dumbbells')) {
    eqSet.add('bodyweight');
    eqSet.add('suelo');
  }
  if (eqSet.has('bodyweight')) {
    eqSet.add('suelo');
  }
  return eqSet;
}

function isSkillExerciseAllowedForAssessment(
  entry: EngineExerciseEntry,
  assessment: InitialCapacityAssessment
): { allowed: boolean; reason?: string } {
  if (!entry.skillId) return { allowed: true };
  const check = evaluateSkillPrerequisites(entry.skillId, assessment);
  if (!check.allowedTargetSkill && (entry.difficulty === 'advanced' || entry.difficulty === 'intermediate')) {
    // Allow foundational order-1 prep exercises (e.g. Planche Lean / German Hang / Active Hang),
    // but block advanced/elite full progressions when prerequisites are missing.
    const isFoundation =
      entry.id.includes('lean') ||
      entry.id.includes('german-hang') ||
      entry.id.includes('scap') ||
      entry.id.includes('rto') ||
      entry.id.includes('wall-hs') ||
      entry.id.includes('tuck-lsit');
    if (!isFoundation) {
      return {
        allowed: false,
        reason: `Prerrequisitos pendientes para ${entry.name}: ${check.missingPrerequisites.slice(0, 2).join('; ')}`,
      };
    }
  }
  return { allowed: true };
}

export function validateAndBuildAiProgramProposal(params: {
  userId: string;
  proposal: AiProposedPlanPayload;
  assessment: InitialCapacityAssessment;
  equipment: EquipmentCategoryId[];
  apparatusFocus?: GymnasticsApparatusId[];
  bodyweightKg?: number;
}): ValidatedAiProposalResult {
  const repairsApplied: string[] = [];
  const rejectedExerciseIds: string[] = [];
  const extraIssues: ValidationIssue[] = [];

  const resolvedDiscipline: EngineDisciplineId = VALID_DISCIPLINES.has(
    params.proposal.disciplineId as EngineDisciplineId
  )
    ? (params.proposal.disciplineId as EngineDisciplineId)
    : 'hypertrophy';
  if (resolvedDiscipline !== params.proposal.disciplineId) {
    repairsApplied.push(
      `Disciplina desconocida "${params.proposal.disciplineId}" ajustada a ${resolvedDiscipline}.`
    );
  }

  const disciplineDef = getEngineDiscipline(resolvedDiscipline);
  const candidateObjectives = getObjectivesForDiscipline(
    resolvedDiscipline,
    params.proposal.subTrack || undefined
  );
  const matchedObjective = getObjectiveById(params.proposal.objectiveId);
  const resolvedObjective =
    matchedObjective && matchedObjective.disciplineId === resolvedDiscipline
      ? matchedObjective
      : candidateObjectives[0] || getObjectivesForDiscipline(resolvedDiscipline)[0];
  if (!matchedObjective || matchedObjective.disciplineId !== resolvedDiscipline) {
    repairsApplied.push(
      `Objetivo "${params.proposal.objectiveId}" ajustado a "${resolvedObjective.label}".`
    );
  }

  const candidateMethodologies = getMethodologiesForDiscipline(resolvedDiscipline);
  const matchedMethodology = getMethodologyById(params.proposal.methodologyId);
  const resolvedMethodology =
    matchedMethodology && matchedMethodology.disciplines.includes(resolvedDiscipline)
      ? matchedMethodology
      : candidateMethodologies[0] || getMethodologyById('hybrid_athletic')!;
  if (!matchedMethodology || !matchedMethodology.disciplines.includes(resolvedDiscipline)) {
    repairsApplied.push(
      `Metodología "${params.proposal.methodologyId}" ajustada a "${resolvedMethodology.label}".`
    );
  }

  const effectiveEquipment: EquipmentCategoryId[] =
    params.equipment.length > 0
      ? params.equipment
      : params.proposal.equipment && params.proposal.equipment.length > 0
      ? params.proposal.equipment
      : ['bodyweight', 'suelo'];

  const daysPerWeek = Math.max(1, Math.min(7, Math.round(params.proposal.daysPerWeek || 3)));
  const sessionDurationMin = Math.max(
    15,
    Math.min(180, Math.round(params.proposal.sessionDurationMin || disciplineDef.defaultSessionMinutes))
  );

  const req: ProgramGenerationRequest = {
    userId: params.userId,
    programTitle: (params.proposal.title || '').trim() || undefined,
    disciplineId: resolvedDiscipline,
    subTrack: params.proposal.subTrack || undefined,
    objectiveId: resolvedObjective.id,
    methodologyId: resolvedMethodology.id,
    periodizationModel: params.proposal.periodizationModel,
    daysPerWeek,
    sessionDurationMin,
    equipment: effectiveEquipment,
    apparatusFocus: params.apparatusFocus,
    assessment: params.assessment,
  };

  const validation = validateProgramRequest(req);
  const capacityEval = evaluateCapacityLevel(
    req.disciplineId,
    req.assessment,
    req.subTrack
  );
  const volumePrescription = computeVolumeAndIntensity({
    disciplineId: req.disciplineId,
    subTrack: req.subTrack,
    objectiveId: req.objectiveId,
    level: capacityEval.evaluatedLevel,
    daysPerWeek: validation.resolvedDaysPerWeek,
    sessionDurationMin: req.sessionDurationMin,
    assessment: req.assessment,
  });
  const periodization = buildPeriodizationPlan({
    disciplineId: req.disciplineId,
    subTrack: req.subTrack,
    objectiveId: req.objectiveId,
    model: req.periodizationModel,
    methodologyId: resolvedMethodology.id,
    methodologyLabel: resolvedMethodology.label,
    level: capacityEval.evaluatedLevel,
    daysPerWeek: validation.resolvedDaysPerWeek,
    assessment: req.assessment,
    prerequisiteCheck: validation.prerequisiteCheck,
    volumePrescription,
  });

  // Ground research strictly against RESEARCH_KNOWLEDGE_BASE
  const requestedEvidenceIds = Array.isArray(params.proposal.evidenceIds)
    ? params.proposal.evidenceIds
    : [];
  const acceptedEvidenceIds = requestedEvidenceIds.filter((id) => RESEARCH_IDS.has(id));
  if (requestedEvidenceIds.length !== acceptedEvidenceIds.length) {
    repairsApplied.push(
      'Se descartaron referencias científicas no registradas en la base verificada.'
    );
  }
  const evidenceUsed = selectRelevantResearch(
    req.disciplineId,
    acceptedEvidenceIds.length > 0 ? acceptedEvidenceIds : resolvedObjective.evidenceIds
  );

  const eqSet = expandEquipmentSet(effectiveEquipment);
  const limSet = new Set<string>(req.assessment.limitations || []);
  const avoidSet = new Set<string>(
    (req.assessment.avoidedExerciseNames || []).map((n) => n.trim().toLowerCase()).filter(Boolean)
  );
  const skillPrerequisitesMetMap: Record<string, boolean> = {};
  if (resolvedObjective.targetSkillId) {
    skillPrerequisitesMetMap[resolvedObjective.targetSkillId] =
      validation.prerequisiteCheck.allowedTargetSkill;
  }
  const deterministicPool = filterEngineExercises({
    disciplineId: req.disciplineId,
    equipment: effectiveEquipment,
    limitations: req.assessment.limitations,
    avoidedNames: req.assessment.avoidedExerciseNames,
    evaluatedLevel: capacityEval.evaluatedLevel,
    skillPrerequisitesMetMap,
  });

  const baselineProgram = generateAlbaIntelligenceProgram(req);
  const scheduledDays = distributeDaysAcrossWeek(validation.resolvedDaysPerWeek);
  const programId = baselineProgram.programId;

  const validSessions: GeneratedSessionBlueprint[] = [];
  const seenCombos = new Set<string>();

  if (!validation.blocked) {
    const targetSessionCount = scheduledDays.length;
    for (let sIdx = 0; sIdx < targetSessionCount; sIdx++) {
      const draft = params.proposal.sessions?.[sIdx];
      const dayCode = scheduledDays[sIdx] || 'lun';
      const fallbackSession =
        baselineProgram.sessions[sIdx] || baselineProgram.sessions[0];

      if (!draft || !Array.isArray(draft.exercises) || draft.exercises.length === 0) {
        if (fallbackSession) {
          validSessions.push({
            ...fallbackSession,
            routine: {
              ...fallbackSession.routine,
              id: `rt-${programId}-${sIdx + 1}`,
              scheduledDays: [dayCode],
              programId,
            },
          });
          repairsApplied.push(
            `Sesión ${sIdx + 1} completada con estructura determinística por falta de ejercicios válidos.`
          );
        }
        continue;
      }

      const resolvedEntries: Array<{
        entry: EngineExerciseEntry;
        draftEx: AiProposedExerciseDraft;
      }> = [];
      const usedInSession = new Set<string>();

      for (const rawEx of draft.exercises.slice(0, 8)) {
        let entry = EXERCISE_BY_ID.get(rawEx.exerciseId);
        if (!entry) {
          rejectedExerciseIds.push(rawEx.exerciseId || 'unknown');
          repairsApplied.push(
            `Ejercicio inexistente "${rawEx.exerciseId}" rechazado del catálogo verificado.`
          );
          continue;
        }

        // 1. Check skill prerequisite gate
        const skillCheck = isSkillExerciseAllowedForAssessment(entry, req.assessment);
        if (!skillCheck.allowed) {
          rejectedExerciseIds.push(entry.id);
          const safeAlt = deterministicPool.find(
            (cand) =>
              !usedInSession.has(cand.id) &&
              isSkillExerciseAllowedForAssessment(cand, req.assessment).allowed &&
              (cand.muscleGroup === entry!.muscleGroup || cand.substituteFamily === entry!.substituteFamily)
          );
          if (safeAlt) {
            repairsApplied.push(
              `"${entry.name}" bloqueado por prerrequisitos -> sustituido por "${safeAlt.name}".`
            );
            entry = safeAlt;
          } else {
            repairsApplied.push(skillCheck.reason || `"${entry.name}" bloqueado por prerrequisitos.`);
            continue;
          }
        }

        // 2. Check equipment & joint stress / avoided conflicts
        const hasEquip = entry.equipmentRequired.some((eq) => eqSet.has(eq));
        const hasJointConflict = entry.jointStress.some((js) => limSet.has(js));
        const isAvoided = avoidSet.has(entry.name.toLowerCase());

        if (!hasEquip || hasJointConflict || isAvoided) {
          const subs = findExerciseSubstitutes({
            exerciseName: entry.name,
            muscleGroup: entry.muscleGroup,
            equipment: effectiveEquipment,
            limitations: req.assessment.limitations,
          }).filter(
            (cand) =>
              !usedInSession.has(cand.id) &&
              isSkillExerciseAllowedForAssessment(cand, req.assessment).allowed
          );
          const chosenSub = subs[0];
          if (chosenSub) {
            repairsApplied.push(
              `"${entry.name}" incompatible (${!hasEquip ? 'equipamiento' : hasJointConflict ? 'articulación' : 'preferencia'}) -> cambiado a "${chosenSub.name}".`
            );
            entry = chosenSub;
          } else {
            rejectedExerciseIds.push(entry.id);
            repairsApplied.push(
              `"${entry.name}" descartado por falta de alternativa compatible con equipamiento/molestias.`
            );
            continue;
          }
        }

        if (usedInSession.has(entry.id)) continue;
        usedInSession.add(entry.id);
        resolvedEntries.push({ entry, draftEx: rawEx });
      }

      // Only top up from the same objective's verified deterministic pool if compatible exercises exist (never force-pad with unrelated filler)
      for (const fallbackCand of deterministicPool) {
        if (resolvedEntries.length >= 3) break;
        if (usedInSession.has(fallbackCand.id)) continue;
        if (resolvedObjective.targetSkillId && fallbackCand.skillId !== resolvedObjective.targetSkillId) {
          continue;
        }
        if (!isSkillExerciseAllowedForAssessment(fallbackCand, req.assessment).allowed) continue;
        usedInSession.add(fallbackCand.id);
        resolvedEntries.push({
          entry: fallbackCand,
          draftEx: { exerciseId: fallbackCand.id },
        });
      }

      // Check cloning across days
      const comboKey = resolvedEntries
        .map((r) => r.entry.id)
        .sort()
        .join('|');
      if (seenCombos.has(comboKey) && fallbackSession) {
        repairsApplied.push(
          `Sesión ${sIdx + 1} diferenciada para evitar días clonados en la semana.`
        );
        validSessions.push({
          ...fallbackSession,
          routine: {
            ...fallbackSession.routine,
            id: `rt-${programId}-${sIdx + 1}`,
            scheduledDays: [dayCode],
            programId,
          },
        });
        continue;
      }
      seenCombos.add(comboKey);

      const items: ExerciseItem[] = resolvedEntries.map(({ entry, draftEx }, idx) => {
        const sets = Math.max(
          1,
          Math.min(
            volumePrescription.deloadApplied ? 3 : 6,
            Math.round(
              typeof draftEx.sets === 'number' && Number.isFinite(draftEx.sets)
                ? draftEx.sets
                : idx < 2
                ? volumePrescription.primarySetsPerExercise
                : volumePrescription.accessorySetsPerExercise
            )
          )
        );
        const isWeightedBlocked =
          entry.loadType === 'weighted_bodyweight' &&
          (req.assessment.maxStrictPullUps < 6 || req.assessment.maxStrictDips < 8);
        const safeAddedLoad =
          isWeightedBlocked || entry.loadType !== 'weighted_bodyweight'
            ? 0
            : Math.max(
                0,
                Math.min(
                  120,
                  Math.round(
                    typeof draftEx.addedLoadKg === 'number' && Number.isFinite(draftEx.addedLoadKg)
                      ? draftEx.addedLoadKg
                      : 5
                  )
                )
              );
        const bw = params.bodyweightKg || req.assessment.bodyweightKg || 72;
        const safeWeightKg =
          entry.loadType === 'external_load'
            ? Math.max(
                0,
                Math.min(
                  350,
                  Math.round(
                    typeof draftEx.weightKg === 'number' && Number.isFinite(draftEx.weightKg)
                      ? draftEx.weightKg
                      : Math.round(bw * 0.4)
                  )
                )
              )
            : safeAddedLoad;

        const safeHold =
          entry.loadType === 'isometric'
            ? Math.max(
                4,
                Math.min(
                  120,
                  Math.round(
                    typeof draftEx.holdSeconds === 'number' && Number.isFinite(draftEx.holdSeconds)
                      ? draftEx.holdSeconds
                      : entry.defaultHoldSeconds || volumePrescription.isometricHoldSeconds
                  )
                )
              )
            : undefined;

        const safeRest = Math.max(
          30,
          Math.min(
            240,
            Math.round(
              typeof draftEx.restSeconds === 'number' && Number.isFinite(draftEx.restSeconds)
                ? draftEx.restSeconds
                : entry.defaultRestSeconds
            )
          )
        );

        const safeReps =
          typeof draftEx.reps === 'string' && draftEx.reps.trim()
            ? draftEx.reps.trim().slice(0, 20)
            : safeHold
            ? `${safeHold}s`
            : entry.defaultReps;

        return {
          id: `ex-${sIdx + 1}-${idx + 1}`,
          name: entry.name,
          muscleGroup: entry.muscleGroup,
          sets,
          reps: safeReps,
          weightKg: safeWeightKg,
          ...(safeAddedLoad > 0 ? { addedLoadKg: safeAddedLoad } : {}),
          loadType: isWeightedBlocked ? 'bodyweight' : entry.loadType,
          restSeconds: safeRest,
          targetRpe: Math.max(
            5,
            Math.min(
              9.5,
              typeof draftEx.targetRpe === 'number' && Number.isFinite(draftEx.targetRpe)
                ? draftEx.targetRpe
                : volumePrescription.targetRpe
            )
          ),
          targetRir: Math.max(
            0,
            Math.min(
              5,
              Math.round(
                typeof draftEx.targetRir === 'number' && Number.isFinite(draftEx.targetRir)
                  ? draftEx.targetRir
                  : volumePrescription.targetRir
              )
            )
          ),
          ...(safeHold ? { holdSeconds: safeHold } : {}),
          ...(entry.defaultDistanceMeters ? { distanceMeters: entry.defaultDistanceMeters } : {}),
          tempoOrNotes: (
            entry.requiresSupervision
              ? `Supervisión requerida · ${entry.movementIntent}`
              : entry.movementIntent
          ).slice(0, 120),
          targetCapability: `${resolvedObjective.shortLabel} · ${entry.targetCapability}`.slice(0, 60),
          selectionReason: (draftEx.rationale || `${entry.movementPattern}: ${entry.targetCapability}`).slice(0, 140),
        };
      });

      const routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'> = {
        id: `rt-${programId}-${sIdx + 1}`,
        userId: params.userId,
        title: (draft.title || `${disciplineDef.label.split(' ')[0]} · Día ${sIdx + 1}`).slice(0, 80),
        focus: resolvedObjective.defaultFocus || 'fullbody',
        discipline: req.disciplineId,
        phaseLabel: periodization.mesocyclePhase,
        scheduledDays: [dayCode],
        estimatedMinutes: sessionDurationMin,
        exercises: items,
        assignedByCoach: false,
        programId,
        sessionRole: `ai_day_${sIdx + 1}`,
        sessionPurpose: (draft.sessionPurpose || draft.dayRoleLabel || 'Sesión diseñada con Alba Intelligence y validada por reglas deportivas.').slice(0, 220),
      };

      validSessions.push({
        routine,
        dayRole: `ai_day_${sIdx + 1}`,
        dayRoleLabel: draft.dayRoleLabel || `Día ${sIdx + 1}`,
        sessionPurpose: routine.sessionPurpose || '',
        fatigueCategory: draft.fatigueCategory || (sIdx === 0 ? 'alta' : 'media'),
        exerciseRationales: resolvedEntries.map(({ entry, draftEx }, idx) => ({
          exerciseId: items[idx].id,
          exerciseName: entry.name,
          targetCapability: items[idx].targetCapability || entry.targetCapability,
          selectionReason: draftEx.rationale || `${entry.movementPattern}. ${entry.movementIntent}`,
          substituteFamily: entry.substituteFamily,
          servedObjectiveId: resolvedObjective.id,
          servedObjectiveLabel: resolvedObjective.shortLabel,
          ...(entry.modality ? { modality: entry.modality } : {}),
        })),
      });
    }
  }

  if (repairsApplied.length > 0) {
    extraIssues.push({
      code: 'HYBRID_ENGINE_REPAIRS',
      severity: 'adjustment',
      title: 'Validación híbrida aplicada sobre propuesta IA',
      message: repairsApplied.slice(0, 4).join(' '),
      suggestedResolution:
        'Todas las prescripciones han sido verificadas contra catálogo, equipamiento y prerrequisitos.',
    });
  }

  const initialVersion: ProgramVersionEntry = {
    version: 1,
    createdAtIso: new Date().toISOString(),
    reason: 'Diseño híbrido Alba Intelligence (IA + validación determinística)',
    changesSummary: `${scheduledDays.length} días/sem · ${resolvedMethodology.label} · Fase ${periodization.mesocyclePhase}`,
    daysPerWeek: scheduledDays.length,
    phase: periodization.mesocyclePhase,
    sessionsCount: validSessions.length,
  };

  const program: GeneratedTrainingProgram = {
    programId,
    title: (req.programTitle || `${disciplineDef.label} · ${resolvedObjective.shortLabel}`).slice(0, 100),
    disciplineId: req.disciplineId,
    subTrack: req.subTrack,
    objectiveId: resolvedObjective.id,
    objectiveLabel: resolvedObjective.label,
    secondaryObjectives: baselineProgram.secondaryObjectives,
    objectiveAllocations: baselineProgram.objectiveAllocations,
    skillEvaluations: baselineProgram.skillEvaluations,
    coverageGaps: baselineProgram.coverageGaps,
    methodologyId: resolvedMethodology.id,
    methodologyLabel: resolvedMethodology.label,
    capacityEvaluation: capacityEval,
    prerequisiteCheck: validation.prerequisiteCheck,
    periodization,
    validationIssues: [...validation.issues, ...extraIssues],
    blocked: validation.blocked,
    sessions: validSessions,
    deterministicExplanation:
      params.proposal.coachReasoning?.trim() ||
      baselineProgram.deterministicExplanation,
    evidenceUsed,
    safetyDisclaimer: baselineProgram.safetyDisclaimer,
    ...(baselineProgram.sportDefinition ? { sportDefinition: baselineProgram.sportDefinition } : {}),
    highRiskExercisesPresent: validSessions.some((s) =>
      s.routine.exercises.some((ex) => EXERCISE_BY_ID.get(ex.id)?.requiresSupervision || (ex.tempoOrNotes || '').includes('Supervisión'))
    ),
    versions: [initialVersion],
  };

  return {
    valid: !validation.blocked && validSessions.length > 0,
    blocked: validation.blocked,
    program,
    repairsApplied,
    rejectedExerciseIds,
    acceptedEvidenceIds,
  };
}
