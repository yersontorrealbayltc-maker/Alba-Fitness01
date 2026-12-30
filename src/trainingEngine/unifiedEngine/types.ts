import type { FitnessLevel } from '../../types.js';
import type {
  EngineDisciplineId,
  EquipmentCategoryId,
  JointLimitationFlag,
} from '../types.js';

export type SportValidationStatus = 'no_validado' | 'en_validacion' | 'validado';

export type QualityDimension =
  | 'fuerza'
  | 'potencia'
  | 'velocidad'
  | 'tecnica'
  | 'resistencia'
  | 'movilidad';

export type JointLoadZone = 'hombro' | 'codo' | 'muneca' | 'rodilla' | 'espalda_baja';

export type ZoneLoadMap = Record<JointLoadZone, number>;

export interface SessionLoadProfile {
  zones: ZoneLoadMap;
  cns: number;
  heavyStraightArm?: boolean;
  heavyLowerOrPlyo?: boolean;
}

export interface MeasurableTestSpec {
  id: string;
  label: string;
  metric: string;
  unit: 'kg' | 'reps' | 'seconds' | 'cm' | 'minutes' | 'km_h' | 'score_1_5';
  protocol: string;
  assessmentField?: string;
}

export type QualityWeightMap = Record<QualityDimension, number>;

export interface UnifiedGoalSpec {
  id: string;
  legacyObjectiveId?: string;
  label: string;
  shortLabel: string;
  description: string;
  measurableTest: MeasurableTestSpec;
  qualityWeights: QualityWeightMap;
  primaryJointZones: JointLoadZone[];
  cnsDemand: 1 | 2 | 3 | 4 | 5;
  minMaintenanceDoseRatio: number;
  evidenceRuleIds: string[];
}

export interface UnifiedSportDomainProfile {
  id: string;
  legacySportId?: string;
  legacyDisciplineId?: EngineDisciplineId;
  nombre: string;
  domainType: 'sport' | 'gym_general' | 'calisthenics';
  validationStatus: SportValidationStatus;
  validationNotice: string;
  subGoals: UnifiedGoalSpec[];
  recommendedEquipment: EquipmentCategoryId[];
  jointRiskFlags: JointLimitationFlag[];
  externalPracticeLoadPerSession: SessionLoadProfile;
  externalMatchLoad: SessionLoadProfile;
}

export type RuleEvidenceClassification =
  | 'evidencia_solida'
  | 'evidencia_moderada'
  | 'consenso_tecnico'
  | 'regla_prudencial';

export interface VerifiedRuleCitation {
  id: string;
  ruleName: string;
  classification: RuleEvidenceClassification;
  verifiedAgainstOriginal: boolean;
  citation?: {
    authors: string;
    year: number;
    title: string;
    journal: string;
    identifier: string;
    studiedPopulation: string;
    whatOriginalFound: string;
  };
  prudentialNote?: string;
}

export type ExternalCalendarEventType = 'match' | 'long_run' | 'sport_practice';

export interface ExternalCalendarEvent {
  id: string;
  type: ExternalCalendarEventType;
  label: string;
  /** Day index in a 7-day microcycle (0 = Lunes ... 6 = Domingo) */
  dayIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  loadProfile?: SessionLoadProfile;
}

export interface ScheduledTrainingSession {
  id: string;
  label: string;
  /** Day index in a 7-day microcycle (0 = Lunes ... 6 = Domingo) */
  dayIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  loadProfile: SessionLoadProfile;
}

export interface SchedulingRuleViolation {
  code: 'STRAIGHT_ARM_REST_UNDER_48H' | 'HEAVY_LOWER_OR_PLYO_DAY_BEFORE_EVENT';
  severity: 'error';
  message: string;
  sessionIds: string[];
  eventId?: string;
  ruleCitationId: string;
}

export interface AthleteContextSnapshot {
  ageYears?: number;
  level: FitnessLevel;
  limitations: JointLimitationFlag[];
  equipment: EquipmentCategoryId[];
  daysPerWeek: number;
  sessionMinutes: number;
  seasonPhase: 'off_season' | 'pre_season' | 'in_season' | 'taper';
  sleepHoursLastNight?: number;
  chronicSleepHoursAvg?: number;
  localPainScore0To10?: Partial<Record<JointLoadZone, number>>;
}
