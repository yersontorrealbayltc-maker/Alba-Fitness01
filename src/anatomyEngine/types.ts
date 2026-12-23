export type AnatomicalRegionId =
  | 'head'
  | 'neck'
  | 'cervical'
  | 'trunk'
  | 'back'
  | 'thorax'
  | 'abdomen'
  | 'shoulders'
  | 'arms'
  | 'forearms'
  | 'hands'
  | 'pelvis'
  | 'glutes'
  | 'thighs'
  | 'legs'
  | 'feet';

export const ANATOMICAL_REGION_LABELS: Record<AnatomicalRegionId, string> = {
  head: 'Cabeza',
  neck: 'Cuello',
  cervical: 'Región cervical',
  trunk: 'Tronco',
  back: 'Espalda',
  thorax: 'Tórax',
  abdomen: 'Abdomen',
  shoulders: 'Hombros',
  arms: 'Brazos',
  forearms: 'Antebrazos',
  hands: 'Manos',
  pelvis: 'Pelvis',
  glutes: 'Glúteos',
  thighs: 'Muslos',
  legs: 'Piernas',
  feet: 'Pies',
};

export const ALL_ANATOMICAL_REGIONS: readonly AnatomicalRegionId[] = [
  'head',
  'neck',
  'cervical',
  'trunk',
  'back',
  'thorax',
  'abdomen',
  'shoulders',
  'arms',
  'forearms',
  'hands',
  'pelvis',
  'glutes',
  'thighs',
  'legs',
  'feet',
] as const;

export type AnatomicalValidationStatus = 'validated' | 'partially_validated' | 'pending_expansion';
export type AnatomicalConfidenceLevel = 'alta' | 'media';
export type MuscleLayer = 'superficial' | 'deep';
export type MuscleFunctionalRole = 'agonist' | 'antagonist' | 'synergist' | 'stabilizer';

export interface AnatomicalBibliographicRef {
  id: string;
  citation: string;
  editionOrYear: string;
  scope: string;
}

export interface AnatomicalMuscle {
  id: string;
  anatomicalName: string;
  alternativeNames: string[];
  region: AnatomicalRegionId;
  subRegion: string;
  layer: MuscleLayer;
  origin: string;
  insertion: string;
  innervation: string;
  arterialSupply: string;
  primaryAction: string;
  secondaryActions: string[];
  involvedJointIds: string[];
  biomechanicalFunction: string;
  sportsMovementRole: string;
  exercisesInvolving: string[];
  isolationExercises: string[];
  compoundExercises: string[];
  variants: string[];
  commonTechnicalErrors: string[];
  safetyConsiderations: string;
  /** Explicit scientific caveat: estimated EMG/mechanical involvement is NOT direct hypertrophy measurement */
  hypertrophyMeasurementNote: string;
  referenceIds: string[];
  confidence: AnatomicalConfidenceLevel;
  validationStatus: AnatomicalValidationStatus;
  pendingDataFields: string[];
}

export type SkeletalDivision = 'axial' | 'appendicular';
export type BoneRegionId =
  | 'cranium'
  | 'vertebral_column'
  | 'thoracic_cage'
  | 'shoulder_girdle'
  | 'upper_limbs'
  | 'pelvis'
  | 'lower_limbs';

export interface AnatomicalBone {
  id: string;
  anatomicalName: string;
  division: SkeletalDivision;
  region: BoneRegionId;
  regionLabel: string;
  relatedJointIds: string[];
  mechanicalFunctions: string[];
  relevantMuscleInsertions: string[];
  forceTransmissionRole: string;
  exerciseAdaptations: string;
  boneHealthConsiderations: string;
  referenceIds: string[];
  confidence: AnatomicalConfidenceLevel;
  validationStatus: AnatomicalValidationStatus;
  pendingDataFields: string[];
}

export interface AnatomicalJoint {
  id: string;
  anatomicalName: string;
  subdivisions: string[];
  region: AnatomicalRegionId;
  jointType: string;
  articularSurfaces: string;
  allowedMovements: string[];
  planesAndAxes: string[];
  physiologicalRom: Record<string, string>;
  stabilizingStructures: string[];
  involvedMuscleIds: string[];
  involvedLigamentIds: string[];
  biomechanicalDemands: string;
  relatedExercises: string[];
  riskFactors: string[];
  referenceIds: string[];
  confidence: AnatomicalConfidenceLevel;
  validationStatus: AnatomicalValidationStatus;
  pendingDataFields: string[];
}

export interface AnatomicalTendon {
  id: string;
  anatomicalName: string;
  originMuscleId: string;
  originMuscleName: string;
  insertionBoneId: string;
  insertionSite: string;
  functionDescription: string;
  forceTransmission: string;
  loadingExercises: string[];
  progressiveExposureMethods: string[];
  loadAdaptationNotes: string;
  recoveryConsiderations: string;
  referenceIds: string[];
  confidence: AnatomicalConfidenceLevel;
  validationStatus: AnatomicalValidationStatus;
  pendingDataFields: string[];
}

export interface AnatomicalLigament {
  id: string;
  anatomicalName: string;
  relatedJointId: string;
  relatedJointName: string;
  insertions: string;
  stabilizingFunction: string;
  mechanicalRestraints: string[];
  tensioningMovements: string[];
  protectionConsiderations: string;
  /** Ligaments are passive dense connective tissue and cannot be trained by direct contractile isolation */
  contractileDisclaimer: string;
  referenceIds: string[];
  confidence: AnatomicalConfidenceLevel;
  validationStatus: AnatomicalValidationStatus;
  pendingDataFields: string[];
}

export interface ExerciseMuscleRoleMap {
  exerciseName: string;
  canonicalKey: string;
  agonists: AnatomicalMuscle[];
  antagonists: AnatomicalMuscle[];
  synergists: AnatomicalMuscle[];
  stabilizers: AnatomicalMuscle[];
  involvedJoints: AnatomicalJoint[];
  loadedTendons: AnatomicalTendon[];
  protectedLigaments: AnatomicalLigament[];
  scientificCaveat: string;
}

export interface TissueDifferentiationGuide {
  tissue: 'tendon' | 'ligament' | 'muscle';
  title: string;
  mechanism: string;
  typicalSignals: string[];
  trainingPrinciple: string;
  medicalWarning: string;
}

export interface AnatomyCoverageReport {
  totalStructures: number;
  musclesCount: number;
  superficialMusclesCount: number;
  deepMusclesCount: number;
  bonesCount: number;
  jointsCount: number;
  tendonsCount: number;
  ligamentsCount: number;
  coveredRegions: AnatomicalRegionId[];
  missingRegions: AnatomicalRegionId[];
  regionCoveragePct: number;
  validatedStructuresCount: number;
  validatedPct: number;
  duplicateIds: string[];
  brokenReferences: string[];
  pendingExpansionItems: string[];
  references: AnatomicalBibliographicRef[];
}
