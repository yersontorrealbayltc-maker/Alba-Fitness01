import type { TrainingProgramRecord } from '../types.js';
import type { GeneratedTrainingProgram, ProgramGenerationRequest } from './types.js';

export * from './types.js';
export * from './disciplines.js';
export * from './sportsCatalog.js';
export * from './objectives.js';
export * from './skillsCatalog.js';
export * from './exercisesCatalog.js';
export * from './prerequisites.js';
export * from './researchKnowledgeBase.js';
export * from './generalKnowledgeBase.js';
export * from './volumeIntensityEngine.js';
export * from './periodizationEngine.js';
export * from './programValidator.js';
export * from './selectionEngine.js';
export * from './aiProgramProposalValidator.js';
export * from './progressionAndAdaptationEngine.js';
export * from './trainingAiService.js';
export * from './intensificationTechniques.js';
export * from './freeFormWorkoutParser.js';
export * from './athletePerformanceProfile.js';
export * from './universalWorkoutInterpreter.js';

export function serializeProgramToRecord(
  userId: string,
  req: ProgramGenerationRequest,
  generated: GeneratedTrainingProgram,
  aiExplanation?: string
): Omit<TrainingProgramRecord, 'createdAt' | 'updatedAt'> {
  return {
    id: generated.programId,
    userId,
    title: generated.title.slice(0, 100),
    disciplineId: generated.disciplineId,
    subTrack: generated.subTrack || '',
    objectiveId: generated.objectiveId,
    objectiveLabel: generated.objectiveLabel.slice(0, 100),
    methodologyId: generated.methodologyId,
    methodologyLabel: generated.methodologyLabel.slice(0, 100),
    evaluatedLevel: generated.capacityEvaluation.evaluatedLevel,
    daysPerWeek: req.daysPerWeek,
    sessionDurationMin: Math.max(10, Math.min(180, Math.round(req.sessionDurationMin))),
    status: generated.periodization.mesocyclePhase === 'descarga' ? 'deload' : 'active',
    currentVersion: generated.versions[generated.versions.length - 1]?.version || 1,
    equipmentProfileJson: JSON.stringify({
      equipment: req.equipment,
      apparatusFocus: req.apparatusFocus || [],
    }).slice(0, 4000),
    assessmentJson: JSON.stringify({
      capacityEvaluation: generated.capacityEvaluation,
      prerequisiteCheck: generated.prerequisiteCheck,
      skillEvaluations: generated.skillEvaluations || [],
      secondaryObjectiveIds: generated.secondaryObjectives?.map((s) => s.objectiveId) || [],
      assessment: req.assessment,
    }).slice(0, 6000),
    periodizationJson: JSON.stringify(generated.periodization).slice(0, 6000),
    sessionsSummaryJson: JSON.stringify({
      objectiveAllocations: generated.objectiveAllocations || [],
      coverageGaps: generated.coverageGaps || [],
      sessions: generated.sessions.map((s) => ({
        routineId: s.routine.id,
        title: s.routine.title,
        dayRoleLabel: s.dayRoleLabel,
        sessionPurpose: s.sessionPurpose,
        fatigueCategory: s.fatigueCategory,
        exerciseRationales: s.exerciseRationales,
      })),
      evidenceUsed: generated.evidenceUsed.map((e) => ({
        id: e.id,
        title: e.title,
        authors: e.authors,
        year: e.year,
        confidenceLevel: e.confidenceLevel,
        limitations: e.limitations,
      })),
      deterministicExplanation: generated.deterministicExplanation,
    }).slice(0, 12000),
    versionsJson: JSON.stringify(generated.versions).slice(0, 16000),
    ...(aiExplanation ? { aiExplanation: aiExplanation.slice(0, 4000) } : {}),
  };
}
