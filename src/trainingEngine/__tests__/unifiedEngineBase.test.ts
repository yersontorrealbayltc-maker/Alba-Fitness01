import { describe, expect, it } from 'vitest';
import { ENGINE_EXERCISES } from '../exercisesCatalog';
import { ENGINE_OBJECTIVES } from '../objectives';
import { SPORTS_CATALOG } from '../sportsCatalog';
import {
  createZeroZoneLoad,
  getAllAdaptedLegacyObjectives,
  getAllAdaptedLegacySports,
  getUnifiedRuleCitationById,
  PILOT_GYM_GENERAL_PROFILE,
  sumZoneLoads,
  UNIFIED_ENGINE_EVIDENCE_RULES,
  UNIFIED_LOAD_CONFIG,
  validatePreEventLowerBodyProtection,
  validateStraightArmSpacing,
  validateWeeklySchedule,
  type ExternalCalendarEvent,
  type ScheduledTrainingSession,
} from '../unifiedEngine';

describe('Unified Engine Base (schemas, adapters, evidence, load config, scheduling rules, gym pilot)', () => {
  it('1-2. Adapta todos los deportes y objetivos existentes sin romper IDs y todos los deportes empiezan en no_validado', () => {
    const adaptedSports = getAllAdaptedLegacySports();
    const adaptedObjectives = getAllAdaptedLegacyObjectives();

    expect(adaptedSports).toHaveLength(SPORTS_CATALOG.length);
    expect(adaptedObjectives).toHaveLength(ENGINE_OBJECTIVES.length);

    for (const sport of SPORTS_CATALOG) {
      const adapted = adaptedSports.find((s) => s.id === sport.id);
      expect(adapted).toBeDefined();
      expect(adapted?.legacySportId).toBe(sport.id);
      expect(adapted?.validationStatus).toBe('no_validado');
      expect(adapted?.validationNotice.toLowerCase()).toContain('no validado');
      expect(adapted?.subGoals.length).toBeGreaterThan(0);
    }

    for (const obj of ENGINE_OBJECTIVES) {
      const adapted = adaptedObjectives.find((o) => o.id === obj.id);
      expect(adapted).toBeDefined();
      expect(adapted?.legacyObjectiveId).toBe(obj.id);
      expect(adapted?.measurableTest.id).toBeTruthy();
    }
  });

  it('Arregla los 2 IDs rotos en sportsCatalog: todos los ejerciciosClave y prehabExerciseIds existen en ENGINE_EXERCISES', () => {
    const validIds = new Set(ENGINE_EXERCISES.map((e) => e.id));
    for (const sport of SPORTS_CATALOG) {
      for (const id of [...sport.ejerciciosClave, ...sport.prehabExerciseIds]) {
        expect(validIds.has(id), `ID inexistente "${id}" en deporte "${sport.id}"`).toBe(true);
      }
    }
  });

  it('3-4. Citas verificadas, regla de sueño corregida (Milewski 2014 <8h adolescentes vs recorte adulto prudencial) y cifras en UNIFIED_LOAD_CONFIG', () => {
    const adolescentSleep = getUnifiedRuleCitationById('rule-sleep-adolescent-injury');
    const adultSleepCut = getUnifiedRuleCitationById('rule-sleep-adult-prudential-cut');
    const straightArmRule = getUnifiedRuleCitationById('rule-straight-arm-48h');
    const preEventRule = getUnifiedRuleCitationById('rule-pre-event-lower-24h');

    expect(adolescentSleep?.verifiedAgainstOriginal).toBe(true);
    expect(adolescentSleep?.citation?.year).toBe(2014);
    expect(adolescentSleep?.citation?.studiedPopulation.toLowerCase()).toContain('adolescent');
    expect(adolescentSleep?.citation?.whatOriginalFound).toContain('<8 horas');

    expect(adultSleepCut?.classification).toBe('regla_prudencial');
    expect(straightArmRule?.classification).toBe('regla_prudencial');
    expect(preEventRule?.classification).toBe('regla_prudencial');

    expect(UNIFIED_LOAD_CONFIG.sleepRules.adolescentChronicWarningHours).toBe(8);
    expect(UNIFIED_LOAD_CONFIG.minStraightArmRestHours).toBe(48);
    expect(UNIFIED_LOAD_CONFIG.preEventLowerBodyBlockHours).toBe(24);

    // Zone load summation works across gym + practice + match
    const total = sumZoneLoads([
      { zones: { ...createZeroZoneLoad(), hombro: 6, codo: 4 }, cns: 5, heavyStraightArm: true },
      UNIFIED_LOAD_CONFIG.defaultExternalLoads.practicePerSession,
      UNIFIED_LOAD_CONFIG.defaultExternalLoads.matchPerEvent,
    ]);
    expect(total.zones.hombro).toBe(11);
    expect(total.zones.codo).toBe(7);
    expect(total.cns).toBe(11);
    expect(total.heavyStraightArm).toBe(true);
    expect(total.heavyLowerOrPlyo).toBe(true);
  });

  it('5a. Regla 48 h: rechaza sesiones pesadas de brazo recto en días consecutivos (incluyendo Dom->Lun) y aprueba separación >= 48 h', () => {
    const consecutive: ScheduledTrainingSession[] = [
      {
        id: 's-mon',
        label: 'Planche pesada',
        dayIndex: 0,
        loadProfile: { zones: { ...createZeroZoneLoad(), hombro: 6, codo: 6 }, cns: 5, heavyStraightArm: true },
      },
      {
        id: 's-tue',
        label: 'Front Lever pesado',
        dayIndex: 1,
        loadProfile: { zones: { ...createZeroZoneLoad(), hombro: 5, codo: 6 }, cns: 5, heavyStraightArm: true },
      },
    ];
    const violations = validateStraightArmSpacing(consecutive);
    expect(violations).toHaveLength(1);
    expect(violations[0].code).toBe('STRAIGHT_ARM_REST_UNDER_48H');

    // Cyclic Sun (6) -> Mon (0) is only 24 h apart -> MUST fail
    const cyclicWrap: ScheduledTrainingSession[] = [
      { ...consecutive[0], id: 's-sun', dayIndex: 6 },
      { ...consecutive[1], id: 's-mon2', dayIndex: 0 },
    ];
    expect(validateStraightArmSpacing(cyclicWrap)).toHaveLength(1);

    // Mon (0), Wed (2), Fri (4) -> >= 48 h apart -> MUST pass
    const spaced: ScheduledTrainingSession[] = [
      { ...consecutive[0], dayIndex: 0 },
      { ...consecutive[1], dayIndex: 2 },
      { ...consecutive[0], id: 's-fri', label: 'Anillas pesadas', dayIndex: 4 },
    ];
    expect(validateStraightArmSpacing(spaced)).toEqual([]);
  });

  it('5b. Regla día previo a partido o tirada larga: rechaza piernas pesadas o saltos fuertes en MD-1 y aprueba si hay >= 48 h', () => {
    const matchSat: ExternalCalendarEvent = {
      id: 'ev-match',
      type: 'match',
      label: 'Partido sábado',
      dayIndex: 5,
    };
    const longRunSun: ExternalCalendarEvent = {
      id: 'ev-long-run',
      type: 'long_run',
      label: 'Tirada larga domingo',
      dayIndex: 6,
    };

    const badFridayLegs: ScheduledTrainingSession = {
      id: 's-fri-legs',
      label: 'Sentadilla pesada + Drop Jumps',
      dayIndex: 4,
      loadProfile: { zones: { ...createZeroZoneLoad(), rodilla: 7, espalda_baja: 5 }, cns: 5, heavyLowerOrPlyo: true },
    };
    const badSatPlyo: ScheduledTrainingSession = {
      id: 's-sat-plyo',
      label: 'Pliometría fuerte',
      dayIndex: 5,
      loadProfile: { zones: { ...createZeroZoneLoad(), rodilla: 6 }, cns: 4, heavyLowerOrPlyo: true },
    };

    const vMatch = validatePreEventLowerBodyProtection([badFridayLegs], [matchSat]);
    expect(vMatch).toHaveLength(1);
    expect(vMatch[0].code).toBe('HEAVY_LOWER_OR_PLYO_DAY_BEFORE_EVENT');
    expect(vMatch[0].eventId).toBe('ev-match');

    const vLongRun = validatePreEventLowerBodyProtection([badSatPlyo], [longRunSun]);
    expect(vLongRun).toHaveLength(1);
    expect(vLongRun[0].code).toBe('HEAVY_LOWER_OR_PLYO_DAY_BEFORE_EVENT');
    expect(vLongRun[0].eventId).toBe('ev-long-run');

    // Safe Thursday legs before Saturday match + Friday light upper body -> passes full weekly validation
    const safeSchedule: ScheduledTrainingSession[] = [
      { ...badFridayLegs, id: 's-thu-legs', dayIndex: 3 },
      {
        id: 's-fri-upper',
        label: 'Activación suave tren superior',
        dayIndex: 4,
        loadProfile: { zones: { ...createZeroZoneLoad(), hombro: 2 }, cns: 2, heavyLowerOrPlyo: false },
      },
    ];
    expect(validateWeeklySchedule(safeSchedule, [matchSat, longRunSun])).toEqual([]);
  });

  it('6. Perfil piloto Gym general es declarativo, completo, válido y referencia solo reglas existentes', () => {
    expect(PILOT_GYM_GENERAL_PROFILE.id).toBe('pilot_gym_general');
    expect(PILOT_GYM_GENERAL_PROFILE.domainType).toBe('gym_general');
    expect(PILOT_GYM_GENERAL_PROFILE.subGoals.length).toBeGreaterThanOrEqual(2);

    const ruleIds = new Set(UNIFIED_ENGINE_EVIDENCE_RULES.map((r) => r.id));
    for (const goal of PILOT_GYM_GENERAL_PROFILE.subGoals) {
      const weightSum = Object.values(goal.qualityWeights).reduce((a, b) => a + b, 0);
      expect(weightSum).toBeCloseTo(1, 2);
      expect(goal.measurableTest.id).toBeTruthy();
      for (const rid of goal.evidenceRuleIds) {
        expect(ruleIds.has(rid)).toBe(true);
      }
    }
  });
});
