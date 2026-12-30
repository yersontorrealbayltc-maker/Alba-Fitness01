import type {
  AttendanceLog,
  ExerciseItem,
  ExerciseLoadType,
  FitnessLevel,
  LiftLog,
  LiftMuscleGroup,
  RoutineDiscipline,
  RoutinePhase,
  TrainingProgramRecord,
  WorkoutRoutine,
} from '../types.js';

export type EngineDisciplineId =
  | 'hypertrophy'
  | 'strength'
  | 'calisthenics'
  | 'weighted_calisthenics'
  | 'gymnastics'
  | 'mobility'
  | 'conditioning'
  | 'endurance'
  | 'speed_power'
  | 'sports';

export type CalisthenicsSubTrack = 'basica' | 'skills';

export type GymnasticsSubTrack =
  | 'flexibilidad'
  | 'preparacion_articular'
  | 'dinamico'
  | 'estatico'
  | 'aparatos'
  | 'pesas_complementarias';

export type GymnasticsApparatusId =
  | 'suelo'
  | 'potro'
  | 'anillas'
  | 'barra_fija'
  | 'barras_paralelas';

export type EquipmentCategoryId =
  | 'gym'
  | 'home_dumbbells'
  | 'bodyweight'
  | 'suelo'
  | 'paralelas'
  | 'barra_fija'
  | 'anillas'
  | 'barras_paralelas'
  | 'bandas_elasticas'
  | 'potro'
  | 'cinturon_lastre'
  | 'piscina';

export type PeriodizationModelId =
  | 'linear'
  | 'undulating'
  | 'weekly_undulating'
  | 'block'
  | 'conjugated'
  | 'autoregulated'
  | 'skill_specific';

export type DataProvenanceTier = 'recorded' | 'evaluated' | 'declared' | 'unknown';

export type WeeklyBlockPhase =
  | 'adaptacion'
  | 'acumulacion'
  | 'intensificacion'
  | 'realizacion'
  | 'descarga'
  | 'evaluacion';

export interface WeeklyExecutionBlock {
  weekNumber: number;
  phase: WeeklyBlockPhase;
  phaseLabel: string;
  volumeMultiplier: number;
  targetRpeRange: string;
  targetRirRange: string;
  focusNote: string;
  isDeload: boolean;
}

export interface ThreeLayerArchitecture {
  weeklySplit: {
    id: string;
    label: string;
    description: string;
  };
  executionMethodology: {
    id: string;
    label: string;
    description: string;
  };
  periodizationModel: {
    id: PeriodizationModelId;
    label: string;
    description: string;
  };
}

export type EvidenceConfidenceLevel =
  | 'evidencia_solida'
  | 'evidencia_moderada'
  | 'evidencia_limitada'
  | 'consenso_profesional'
  | 'hipotesis'
  | 'informacion_incierta'
  | 'criterio_tecnico'
  | 'hipotesis_por_validar';

export type EvidenceStudyType =
  | 'meta_analisis'
  | 'ensayo_clinico'
  | 'revision_sistematica'
  | 'consenso_tecnico';

export type JointLimitationFlag =
  | 'wrist_pain'
  | 'elbow_tendonitis'
  | 'shoulder_impingement'
  | 'lower_back'
  | 'knee_pain'
  | 'ankle_mobility'
  | 'hamstring_tightness';

export interface DisciplineDefinition {
  id: EngineDisciplineId;
  label: string;
  tagline: string;
  description: string;
  primaryCapacities: string[];
  aliases: RoutineDiscipline[];
  supportsSubTracks?: Array<{ id: string; label: string; description: string }>;
  defaultPeriodization: PeriodizationModelId;
  defaultSessionMinutes: number;
  extensibleVersion: string;
}

export interface ObjectiveDefinition {
  id: string;
  disciplineId: EngineDisciplineId;
  subTrack?: string;
  label: string;
  shortLabel: string;
  description: string;
  targetSkillId?: string;
  defaultFocus: 'hypertrophy' | 'strength' | 'cardio' | 'mobility' | 'fullbody';
  recommendedPeriodization: PeriodizationModelId;
  recommendedDaysRange: [number, number];
  evidenceIds: string[];
}

export interface MethodologySplitDefinition {
  id: string;
  label: string;
  disciplines: EngineDisciplineId[];
  minDays: number;
  maxDays: number;
  recommendedDays: number[];
  description: string;
  sessionRolesTemplate: string[];
}

export type SkillModality = 'isometric' | 'negative' | 'dynamic' | 'accessory';

export type SkillEvaluationStage =
  | 'not_started'
  | 'foundation'
  | 'tuck'
  | 'adv_tuck'
  | 'straddle_half'
  | 'full';

export interface SkillSelfEvaluation {
  objectiveId?: string;
  skillId?: string;
  currentStepId?: string;
  level: SkillEvaluationStage;
  holdSeconds?: number;
  maxReps?: number;
  hasPain?: boolean;
  painNotes?: string;
}

export interface InitialCapacityAssessment {
  selfReportedLevel: FitnessLevel;
  yearsTraining?: number;
  // Hypertrophy / Strength
  squat1RmKg?: number;
  bench1RmKg?: number;
  deadlift1RmKg?: number;
  bodyweightKg?: number;
  // Calisthenics Basic & Skills
  maxStrictPullUps: number;
  maxStrictPushUps: number;
  maxStrictDips: number;
  lSitHoldSeconds: number;
  hollowBodySeconds: number;
  plancheLeanSeconds: number;
  tuckPlancheSeconds: number;
  advTuckPlancheSeconds: number;
  straddlePlancheSeconds: number;
  tuckFrontLeverSeconds: number;
  advTuckFrontLeverSeconds: number;
  straddleFrontLeverSeconds: number;
  wallHandstandSeconds: number;
  freestandingHandstandSeconds: number;
  ringSupportHoldSeconds: number;
  // Weighted Calisthenics
  weightedPullUpMaxAddedKg: number;
  weightedDipMaxAddedKg: number;
  weightedMuscleUpMaxAddedKg?: number;
  // Flexibility & Joint readiness
  wristComfortScore: 1 | 2 | 3 | 4 | 5;
  shoulderFlexionScore: 1 | 2 | 3 | 4 | 5;
  pikeCompressionScore: 1 | 2 | 3 | 4 | 5;
  // Limitations & Preferences
  limitations: JointLimitationFlag[];
  priorityMuscles?: LiftMuscleGroup[];
  preferredExerciseNames?: string[];
  avoidedExerciseNames?: string[];
  fatigueStatus: 'fresh' | 'normal' | 'fatigued';
  // Explicit per-skill/per-objective pre-generation evaluations (keyed by objectiveId or skillId)
  perSkillEvaluations?: Record<string, SkillSelfEvaluation>;
}

export interface CapacityEvaluationResult {
  evaluatedLevel: FitnessLevel;
  confidenceNote: string;
  score: number;
  downgradedFromSelfReport: boolean;
  reasons: string[];
}

export interface SkillProgressionStep {
  id: string;
  name: string;
  order: number;
  modality?: SkillModality;
  holdSecondsTarget?: string;
  repsTarget?: string;
  technicalCues: string[];
  advancementCriteria?: string[];
  equipmentSurfaces: EquipmentCategoryId[];
  prerequisites?: string[];
  regression?: string;
  commonMistakes?: string[];
  jointPainWarning?: string;
  alternativeBranchGroup?: 'intermediate_lever';
  alternativeStageIds?: string[];
}

export interface SkillDefinition {
  id: string;
  name: string;
  category: 'empuje_estatico' | 'traccion_estatica' | 'vertical_equilibrio' | 'compresion' | 'anillas_fuerza' | 'dinamico';
  discipline: 'calisthenics' | 'gymnastics';
  difficultyTier: 'fundamento' | 'intermedio' | 'avanzado' | 'elite';
  surfacesAndEquipment: EquipmentCategoryId[];
  apparatusTags?: GymnasticsApparatusId[];
  prerequisiteSkillIds: string[];
  prerequisiteThresholds: {
    minPullUps?: number;
    minDips?: number;
    minPushUps?: number;
    minPlancheLeanSec?: number;
    minTuckPlancheSec?: number;
    minAdvTuckPlancheSec?: number;
    minStraddlePlancheSec?: number;
    minTuckFlSec?: number;
    minAdvTuckFlSec?: number;
    minWallHsSec?: number;
    minFreestandingHsSec?: number;
    minRingSupportSec?: number;
    minHollowSec?: number;
    minLSitSec?: number;
    minWeightedPullUpKg?: number;
    minWeightedDipKg?: number;
    minWristScore?: number;
    minShoulderScore?: number;
  };
  jointDemands: string[];
  anatomicalNotes: string;
  isRegionalOrTechnicalVariant?: boolean;
  variantDocumentation?: string;
  evidenceLevel: EvidenceConfidenceLevel;
  progressionSteps: SkillProgressionStep[];
  supportWorkIds?: string[];
}

export type ExerciseQualityTag =
  | 'fuerza'
  | 'potencia'
  | 'resistencia'
  | 'movilidad'
  | 'equilibrio'
  | 'velocidad'
  | 'agilidad'
  | 'agarre';

export interface ExerciseMediaMetadata {
  imageUrl?: string;
  videoUrl?: string;
  source?: string;
  license?: string;
}

export type ExerciseSchematicPattern =
  // L-Sit & Compression family (Fase 2)
  | 'l_sit'
  | 'l_sit_floor'
  | 'tuck_l_sit'
  | 'one_leg_l_sit'
  | 'v_sit'
  | 'seated_compression'
  // Hollow Body & Supine Core family (Fase 3)
  | 'hollow_hold'
  | 'hollow_hold_arms_side'
  | 'tuck_hollow_hold'
  | 'one_leg_hollow_hold'
  | 'hollow_rocks'
  | 'dragon_flag'
  // Calisthenics & Gymnastics family (Fase 4)
  | 'planche_lean'
  | 'tuck_planche'
  | 'planche'
  | 'tuck_front_lever'
  | 'front_lever'
  | 'back_lever'
  | 'muscle_up'
  | 'ring_support'
  | 'pike_pushup'
  | 'active_hang'
  | 'tap_swing'
  | 'pommel_support'
  | 'wrist_prep'
  | 'shoulder_flexion'
  | 'splits_pancake'
  | 'handstand'
  | 'pushup'
  | 'pullup_bar'
  | 'dip_bars'
  | 'plank_core'
  // Strength & Hypertrophy family (Fase 4)
  | 'squat'
  | 'deadlift_hinge'
  | 'bench_press'
  | 'overhead_press'
  | 'row_pull'
  | 'lunge'
  | 'lat_pulldown'
  | 'bicep_curl'
  | 'triceps_extension'
  | 'lateral_raise'
  | 'leg_curl'
  | 'pallof_press'
  | 'kettlebell_swing'
  | 'olympic_lift'
  // Conditioning & Plyometrics family (Fase 4)
  | 'cardio_run'
  | 'jump_plyo'
  | 'mobility';

export type Visual2DStatus = 'verified' | 'reviewed' | 'provisional' | 'unavailable';

export type Visual2DModality = 'isometric' | 'dynamic' | 'transition';

export type Visual2DCameraView = 'side' | 'front' | 'three_quarter';

export interface ExerciseVisual2DMetadata {
  pattern?: ExerciseSchematicPattern;
  status: Visual2DStatus;
  modality: Visual2DModality;
  cameraView: Visual2DCameraView;
  phasesCount: 0 | 1 | 2;
  variantLabel?: string;
  equipmentCue?: string;
  unavailableReason?: string;
}

export interface EngineExerciseEntry {
  id: string;
  name: string;
  muscleGroup: LiftMuscleGroup;
  secondaryMuscles: LiftMuscleGroup[];
  disciplines: EngineDisciplineId[];
  subTracks?: string[];
  equipmentRequired: EquipmentCategoryId[];
  loadType: ExerciseLoadType;
  difficulty: FitnessLevel;
  jointStress: JointLimitationFlag[];
  movementPattern: string;
  targetCapability: string;
  movementIntent: string;
  defaultReps: string;
  defaultHoldSeconds?: number;
  defaultDistanceMeters?: number;
  defaultRestSeconds: number;
  cues: string[];
  substituteFamily: string;
  skillId?: string;
  modality?: SkillModality;
  apparatus?: GymnasticsApparatusId;
  commonMistake?: string;
  sports?: string[];
  qualities?: ExerciseQualityTag[];
  progressionOf?: string;
  regressionOf?: string;
  media?: ExerciseMediaMetadata;
  requiresSupervision?: boolean;
  safetyWarning?: string;
  categoryLabel?: string;
  equipmentLabelDetail?: string;
  schematicPattern?: ExerciseSchematicPattern;
}

export interface ResearchKnowledgeEntry {
  id: string;
  title: string;
  source: string;
  authors: string;
  year: number;
  evidenceType: EvidenceStudyType;
  studiedPopulation: string;
  discipline: EngineDisciplineId | 'general';
  applicability: string;
  limitations: string;
  confidenceLevel: EvidenceConfidenceLevel;
  sourceUrl?: string;
}

export interface PeriodizationPlan {
  model: PeriodizationModelId;
  modelLabel: string;
  macrocycleLabel: string;
  mesocyclePhase: RoutinePhase;
  microcycleStructure: string;
  blockGoal: string;
  durationWeeks: number;
  priorityCapacities: string[];
  intensityDistribution: string;
  volumeDistribution: string;
  plannedProgression: string;
  deloadCriteria: string;
  evaluationCriteria: string;
  advancementOrModificationConditions: string;
  weeklyMuscleVolumeTarget: Partial<Record<LiftMuscleGroup, number>>;
  weeklySchedule?: WeeklyExecutionBlock[];
  threeLayers?: ThreeLayerArchitecture;
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning' | 'adjustment';
  title: string;
  message: string;
  suggestedResolution: string;
}

export interface PrerequisiteCheckResult {
  allowedTargetSkill: boolean;
  assignedPhaseLabel: string;
  assignedStepId?: string;
  assignedStepName?: string;
  missingPrerequisites: string[];
  anatomicalGuidance: string[];
}

export interface ObjectiveVolumeAllocation {
  objectiveId: string;
  objectiveLabel: string;
  shortLabel: string;
  disciplineId: EngineDisciplineId;
  isPrimary: boolean;
  sharePct: number;
  targetSkillId?: string;
  skillName?: string;
  prerequisiteCheck?: PrerequisiteCheckResult;
  availableExercisesCount: number;
  missingExercisesReason?: string;
}

export interface ObjectiveSkillEvaluationReport {
  objectiveId: string;
  objectiveLabel: string;
  shortLabel: string;
  skillId?: string;
  skillName?: string;
  evaluatedStageLabel: string;
  assignedStepId?: string;
  assignedStepName?: string;
  modalityCoverage: SkillModality[];
  advancementCriteria: string[];
  painWarning?: string;
}

export interface ProgramGenerationRequest {
  userId: string;
  programTitle?: string;
  disciplineId: EngineDisciplineId;
  subTrack?: string;
  objectiveId: string;
  secondaryObjectiveIds?: string[]; // Max 2 secondary objectives
  methodologyId: string;
  periodizationModel?: PeriodizationModelId;
  daysPerWeek: number;
  sessionDurationMin: number;
  equipment: EquipmentCategoryId[];
  apparatusFocus?: GymnasticsApparatusId[];
  sportId?: string;
  targetMuscleFocus?: LiftMuscleGroup;
  assessment: InitialCapacityAssessment;
  customScheduleDays?: string[];
}

export interface GeneratedSessionBlueprint {
  routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>;
  dayRole: string;
  dayRoleLabel: string;
  sessionPurpose: string;
  fatigueCategory: 'alta' | 'media' | 'baja_tecnica';
  exerciseRationales: Array<{
    exerciseId: string;
    exerciseName: string;
    targetCapability: string;
    selectionReason: string;
    substituteFamily: string;
    servedObjectiveId?: string;
    servedObjectiveLabel?: string;
    modality?: SkillModality;
  }>;
}

export interface ProgramVersionEntry {
  version: number;
  createdAtIso: string;
  reason: string;
  changesSummary: string;
  daysPerWeek: number;
  phase: RoutinePhase;
  sessionsCount: number;
}

export interface GeneratedTrainingProgram {
  programId: string;
  title: string;
  disciplineId: EngineDisciplineId;
  subTrack?: string;
  objectiveId: string;
  objectiveLabel: string;
  secondaryObjectives?: ObjectiveVolumeAllocation[];
  objectiveAllocations?: ObjectiveVolumeAllocation[];
  skillEvaluations?: ObjectiveSkillEvaluationReport[];
  coverageGaps?: string[];
  methodologyId: string;
  methodologyLabel: string;
  capacityEvaluation: CapacityEvaluationResult;
  prerequisiteCheck: PrerequisiteCheckResult;
  periodization: PeriodizationPlan;
  validationIssues: ValidationIssue[];
  blocked: boolean;
  sessions: GeneratedSessionBlueprint[];
  deterministicExplanation: string;
  evidenceUsed: ResearchKnowledgeEntry[];
  safetyDisclaimer: string;
  sportDefinition?: {
    id: string;
    nombre: string;
    familiaId: string;
    familia: string;
  };
  highRiskExercisesPresent?: boolean;
  versions: ProgramVersionEntry[];
}

export interface AdaptationSignal {
  type:
    | 'progression_ready'
    | 'plateau_detected'
    | 'sustained_drop'
    | 'low_adherence'
    | 'overload_risk'
    | 'technical_improvement';
  severity: 'info' | 'warning' | 'action_recommended';
  title: string;
  detail: string;
  evidenceSummary: string;
  exerciseName?: string;
}

export interface AdaptationProposal {
  id: string;
  kind: 'deload' | 'progress_load' | 'reduce_volume' | 'adjust_frequency' | 'regression_bridge';
  title: string;
  rationale: string;
  requiresUserConfirmation: true;
  proposedChangesSummary: string;
  targetPhase?: MesocyclePhaseId;
  signals: AdaptationSignal[];
}

export interface AdaptationAnalysisInput {
  program: TrainingProgramRecord;
  routines: WorkoutRoutine[];
  liftLogs: LiftLog[];
  attendanceLogs: AttendanceLog[];
  todayKey?: string;
}

export type MesocyclePhaseId =
  | 'adaptacion'
  | 'acumulacion'
  | 'intensificacion'
  | 'pico'
  | 'descarga';

export interface MesocycleStatusSummary {
  phase: MesocyclePhaseId;
  phaseLabel: string;
  sessionsCompleted: number;
  plannedWeeklyDays: number;
  adherencePct: number | null;
  averageRpe: number | null;
  summary: string;
}

export interface AdaptationAnalysisResult {
  analyzedSessionsCount: number;
  analyzedLiftLogsCount: number;
  hasSufficientData: boolean;
  signals: AdaptationSignal[];
  proposal: AdaptationProposal | null;
  honestyNotice: string;
  mesocycle?: MesocycleStatusSummary;
}
