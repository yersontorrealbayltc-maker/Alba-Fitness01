import type { FitnessLevel } from '../../types.js';
import type { JointLoadZone, SessionLoadProfile, ZoneLoadMap } from './types.js';

export const ZERO_ZONE_LOAD: Readonly<ZoneLoadMap> = Object.freeze({
  hombro: 0,
  codo: 0,
  muneca: 0,
  rodilla: 0,
  espalda_baja: 0,
});

export function createZeroZoneLoad(): ZoneLoadMap {
  return {
    hombro: 0,
    codo: 0,
    muneca: 0,
    rodilla: 0,
    espalda_baja: 0,
  };
}

export function createZeroSessionLoad(): SessionLoadProfile {
  return {
    zones: createZeroZoneLoad(),
    cns: 0,
    heavyStraightArm: false,
    heavyLowerOrPlyo: false,
  };
}

/**
 * Single configurable source of ALL load budgets, recovery windows, and
 * auto-regulation adjustment knobs for the unified engine.
 *
 * NOTE: Numerical budgets and adjustment percentages marked as prudential
 * rules are engineering defaults (not universal clinical laws) and can be
 * tuned centrally here without touching engine logic.
 */
export interface UnifiedLoadConfig {
  /** Weekly local load budgets (arbitrary load units) by verified fitness level. */
  weeklyZoneBudgetsByLevel: Record<FitnessLevel, number>;
  /** Weekly CNS load budgets by verified fitness level. */
  weeklyCnsBudgetsByLevel: Record<FitnessLevel, number>;
  /** Minimum hours between heavy straight-arm sessions (default: 48 h -> >= 2 days). */
  minStraightArmRestHours: number;
  /** Minimum hours before a match or long run where heavy lower-body or high-impact plyo is blocked (default: 24 h). */
  preEventLowerBodyBlockHours: number;
  /** Age-based budget multipliers (prudential defaults). */
  ageMultipliers: {
    youthMaxAge: number;
    youthBudgetMultiplier: number;
    mastersMinAge: number;
    mastersTendonBudgetMultiplier: number;
  };
  /** Sleep thresholds separated honestly by population (adolescents vs adults). */
  sleepRules: {
    /** Milewski et al. (2014): < 8 h chronic sleep in adolescent athletes (< 18 y). */
    adolescentChronicWarningHours: number;
    /** Prudential threshold for acute/chronic adult sleep restriction. */
    adultPrudentialWarningHours: number;
    /** Prudential volume multiplier when sleep warning triggers. */
    prudentialVolumeMultiplier: number;
  };
  /** Pain (0–10) prudential adjustment thresholds. */
  painRules: {
    cautionMinScore: number;
    stopAndReferMinScore: number;
    cautionZoneBudgetMultiplier: number;
  };
  /** Maintenance dose ratio for non-developing goals during a block (Spiering et al., 2021). */
  maintenanceDose: {
    youngAdultRatio: number;
    olderAdultRatio: number;
  };
  /** Taper volume reduction window (Bosquet et al., 2007: 41–60%). */
  taperVolumeReductionRange: readonly [number, number];
  /** Default external load profiles for unvalidated sports until coach calibration. */
  defaultExternalLoads: {
    practicePerSession: SessionLoadProfile;
    matchPerEvent: SessionLoadProfile;
  };
}

export const UNIFIED_LOAD_CONFIG: Readonly<UnifiedLoadConfig> = Object.freeze({
  weeklyZoneBudgetsByLevel: Object.freeze({
    beginner: 14,
    intermediate: 20,
    advanced: 26,
  }),
  weeklyCnsBudgetsByLevel: Object.freeze({
    beginner: 12,
    intermediate: 18,
    advanced: 24,
  }),
  minStraightArmRestHours: 48,
  preEventLowerBodyBlockHours: 24,
  ageMultipliers: Object.freeze({
    youthMaxAge: 17,
    youthBudgetMultiplier: 0.85,
    mastersMinAge: 45,
    mastersTendonBudgetMultiplier: 0.85,
  }),
  sleepRules: Object.freeze({
    adolescentChronicWarningHours: 8,
    adultPrudentialWarningHours: 6,
    prudentialVolumeMultiplier: 0.8,
  }),
  painRules: Object.freeze({
    cautionMinScore: 3,
    stopAndReferMinScore: 5,
    cautionZoneBudgetMultiplier: 0.75,
  }),
  maintenanceDose: Object.freeze({
    youngAdultRatio: 0.35,
    olderAdultRatio: 0.5,
  }),
  taperVolumeReductionRange: Object.freeze([0.41, 0.6] as const),
  defaultExternalLoads: Object.freeze({
    practicePerSession: Object.freeze({
      zones: Object.freeze({
        hombro: 2,
        codo: 1,
        muneca: 1,
        rodilla: 2,
        espalda_baja: 1,
      }),
      cns: 2,
      heavyStraightArm: false,
      heavyLowerOrPlyo: false,
    }),
    matchPerEvent: Object.freeze({
      zones: Object.freeze({
        hombro: 3,
        codo: 2,
        muneca: 1,
        rodilla: 4,
        espalda_baja: 2,
      }),
      cns: 4,
      heavyStraightArm: false,
      heavyLowerOrPlyo: true,
    }),
  }),
});

export function sumZoneLoads(profiles: readonly SessionLoadProfile[]): SessionLoadProfile {
  const totalZones: ZoneLoadMap = createZeroZoneLoad();
  let totalCns = 0;
  let heavyStraightArm = false;
  let heavyLowerOrPlyo = false;

  for (const p of profiles) {
    for (const zone of Object.keys(totalZones) as JointLoadZone[]) {
      totalZones[zone] += Number(p.zones[zone]) || 0;
    }
    totalCns += Number(p.cns) || 0;
    if (p.heavyStraightArm) heavyStraightArm = true;
    if (p.heavyLowerOrPlyo) heavyLowerOrPlyo = true;
  }

  return {
    zones: totalZones,
    cns: totalCns,
    heavyStraightArm,
    heavyLowerOrPlyo,
  };
}
