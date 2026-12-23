export type BiomechanicsPrecisionKind =
  | 'exact_calculation'
  | 'simplified_model'
  | 'qualitative_estimate';

export type KineticChainType = 'closed' | 'open' | 'mixed';
export type LeverClass = 'first' | 'second' | 'third' | 'composite';
export type DemandLevel = 'muy alta' | 'alta' | 'moderada' | 'baja' | 'minima';
export type ResistanceProfileKind =
  | 'ascending'
  | 'descending'
  | 'bell_shaped'
  | 'nearly_constant'
  | 'isometric_gravity_lever';

export interface JointTorqueQualitativeMap {
  shoulder: DemandLevel;
  elbow: DemandLevel;
  wrist: DemandLevel;
  spine: DemandLevel;
  hip: DemandLevel;
  knee: DemandLevel;
  ankle: DemandLevel;
}

export interface ExerciseVariantBiomechanicalProfile {
  id: string;
  exerciseFamily: string;
  variantName: string;
  aliases: string[];
  canonicalAnatomyKey: string;
  kineticChain: KineticChainType;
  leverClass: LeverClass;
  primaryJoints: string[];
  momentArmSummary: string;
  jointTorqueProfile: JointTorqueQualitativeMap;
  centerOfMassNotes: string;
  stabilityDemand: Exclude<DemandLevel, 'minima'>;
  lengthTensionNotes: string;
  resistanceProfile: ResistanceProfileKind;
  resistanceProfileExplanation: string;
  mechanicalAdvantageNotes: string;
  localFatigue: Exclude<DemandLevel, 'minima'>;
  systemicFatigue: Exclude<DemandLevel, 'minima'>;
  tendonLoadRisk: Exclude<DemandLevel, 'minima'>;
  technicalCues: string[];
  commonCompensations: string[];
  idealFor: string[];
  limitations: string[];
}

export interface BiomechanicalAnalysisReport {
  profile: ExerciseVariantBiomechanicalProfile;
  precisionKind: 'qualitative_estimate';
  scientificLimitations: string[];
}

export interface VariantComparisonDimension {
  dimension: string;
  variantA: string;
  variantB: string;
  practicalTakeaway: string;
}

export interface VariantComparisonResult {
  variantA: ExerciseVariantBiomechanicalProfile;
  variantB: ExerciseVariantBiomechanicalProfile;
  dimensions: VariantComparisonDimension[];
  summary: string;
  scientificCaveat: string;
}

export interface JointTorqueEstimationInput {
  exerciseLabel?: string;
  externalLoadKg?: number;
  momentArmMeters?: number;
  segmentLengthMeters?: number;
  angleFromVerticalDeg?: number;
  bodyweightKg?: number;
  heightCm?: number;
  leverVariant?:
    | 'tuck_planche'
    | 'adv_tuck_planche'
    | 'straddle_planche'
    | 'full_planche'
    | 'tuck_front_lever'
    | 'straddle_front_lever'
    | 'full_front_lever';
}

export interface JointTorqueEstimationResult {
  torqueNm: number | null;
  unit: 'N·m';
  precisionKind: BiomechanicsPrecisionKind;
  formula: string;
  inputsUsed: Record<string, number | string>;
  missingInputs: string[];
  assumptions: string[];
  explanation: string;
}
