import { describe, expect, it } from 'vitest';
import {
  calculateCalisthenicsMetrics,
  calculateDescriptiveStats,
  calculateEWMA,
  calculateHeartRateZones,
  calculateLeverTorque,
  calculateLinearRegression,
  calculateLoadFatigueACWR,
  calculateLoadFrom1RMPercent,
  calculateNormalZScore,
  calculatePercentageChange,
  calculateRelativeIntensityAndRPE,
  calculateRuleOfThree,
  calculateRunningPaceAndSpeed,
  calculateTonnageAndDensity,
  calculateWorkAndPower,
  estimate1RM,
  estimateEffectiveHypertrophySets,
  evaluateSafeMathExpression,
  goldenSectionOptimize,
  numericalDerivative,
  numericalIntegralSimpson,
  solveFreeformSportsMathQuery,
  solveLinearEquation,
  solveLinearSystem,
  solveQuadraticEquation,
} from '../../src/sportsMath';

describe('Alba Intelligence 2.0 — Sports Math & Applied Physics Engine', () => {
  it('evaluates arithmetic, powers, and trig safely without eval() and rejects unsafe/invalid expressions', () => {
    expect(evaluateSafeMathExpression('(120 * 0.85) + 15').value).toBe(117);
    expect(evaluateSafeMathExpression('sqrt(144) * 2^3').value).toBe(96);
    expect(evaluateSafeMathExpression('sind(30) * 100').value).toBeCloseTo(50, 2);

    expect(() => evaluateSafeMathExpression('10 / 0')).toThrow();
    expect(() => evaluateSafeMathExpression('process.exit(1)')).toThrow();
    expect(() => evaluateSafeMathExpression('sqrt(-9)')).toThrow();
  });

  it('solves algebra, linear systems, statistics, regression, calculus, optimization, and EWMA accurately', () => {
    expect(calculatePercentageChange(80, 100).value).toBe(25);
    expect(calculateRuleOfThree(4, 100, 6).value).toBe(150);
    expect(solveLinearEquation(3, -6, 15).value).toBe(7);

    const quad = solveQuadraticEquation(1, -5, 6);
    expect(quad.value.roots).toEqual([3, 2]);

    // 2x + y = 5, x - y = 1 => x = 2, y = 1
    const sys = solveLinearSystem(
      [
        [2, 1],
        [1, -1],
      ],
      [5, 1]
    );
    expect(sys.value).toEqual([2, 1]);

    const stats = calculateDescriptiveStats([100, 105, 110, 115, 120]);
    expect(stats.value.mean).toBe(110);
    expect(stats.value.median).toBe(110);

    const z = calculateNormalZScore(120, 100, 10);
    expect(z.value.zScore).toBe(2);
    expect(z.value.cumulativeProbabilityPct).toBeCloseTo(97.72, 1);

    const reg = calculateLinearRegression([
      { x: 1, y: 10 },
      { x: 2, y: 12 },
      { x: 3, y: 14 },
      { x: 4, y: 16 },
    ]);
    expect(reg.value.slope).toBe(2);
    expect(reg.value.rSquared).toBe(1);

    // d/dx(x^2) at x=3 is 6
    expect(numericalDerivative((x) => x * x, 3).value).toBeCloseTo(6, 3);
    // ∫[0, 1] x^2 dx = 1/3
    expect(numericalIntegralSimpson((x) => x * x, 0, 1).value).toBeCloseTo(1 / 3, 4);
    // max of -(x-4)^2 + 10 is at x=4
    const opt = goldenSectionOptimize((x) => -((x - 4) ** 2) + 10, 0, 10, 'max');
    expect(opt.value.x).toBeCloseTo(4, 3);

    const ewma = calculateEWMA([10, 20, 30], 0.5);
    expect(ewma.value).toEqual([10, 15, 22.5]);

    const wp = calculateWorkAndPower({ massKg: 100, verticalDisplacementMeters: 0.5, reps: 1, durationSeconds: 2 });
    expect(wp.value.workJ).toBeCloseTo(490.33, 1);
    expect(wp.value.powerW).toBeCloseTo(245.17, 1);

    const torque = calculateLeverTorque({ forceOrMassKg: 10, isMassKg: true, leverArmMeters: 0.4, angleDeg: 90 });
    expect(torque.value).toBeCloseTo(39.23, 1);
  });

  it('auto-selects Brzycki/Epley/Lombardi 1RM models with RIR/RPE and discloses high-rep limits', () => {
    const lowReps = estimate1RM({ weightKg: 100, reps: 4 });
    expect(lowReps.modelSelected).toBe('Brzycki');
    expect(lowReps.value.selected1RM).toBeCloseTo(109.1, 1);

    const midReps = estimate1RM({ weightKg: 80, reps: 8 });
    expect(midReps.modelSelected).toBe('Epley');
    expect(midReps.value.selected1RM).toBeCloseTo(101.3, 1);

    const highReps = estimate1RM({ weightKg: 60, reps: 15 });
    expect(highReps.modelSelected).toBe('Lombardi');
    expect(highReps.warnings.length).toBeGreaterThan(0);

    const withRpe = estimate1RM({ weightKg: 100, reps: 5, rpe: 8 });
    expect(withRpe.value.effectiveRepsUsed).toBe(7);
    expect(withRpe.value.selected1RM).toBeGreaterThan(lowReps.value.selected1RM);

    expect(calculateLoadFrom1RMPercent(120, 80).value).toBe(96);
    expect(calculateRelativeIntensityAndRPE({ reps: 5, rpe: 8 }).value.rir).toBe(2);
  });

  it('calculates tonnage, effective hypertrophy sets with caveat, calisthenics metrics, ACWR, pace, and HR zones', () => {
    const tonnage = calculateTonnageAndDensity({
      sets: [
        { weightKg: 80, reps: 8 },
        { weightKg: 80, reps: 8 },
        { weightKg: 80, reps: 8 },
      ],
      totalDurationMinutes: 12,
    });
    expect(tonnage.value.tonnageKg).toBe(1920);
    expect(tonnage.value.densityKgPerMin).toBe(160);

    const eff = estimateEffectiveHypertrophySets([
      { reps: 10, rir: 1 },
      { reps: 10, rir: 2 },
      { reps: 12, rir: 6 },
    ]);
    expect(eff.value.estimatedEffectiveSets).toBe(2);
    expect(eff.assumptions.some((a) => a.includes('NO una medición directa de hipertrofia'))).toBe(true);

    const cali = calculateCalisthenicsMetrics({
      bodyweightKg: 75,
      addedLoadKg: 15,
      holdSecondsSets: [12, 10, 11],
      leverStage: 'straddle',
    });
    expect(cali.value.totalSystemLoadKg).toBe(90);
    expect(cali.value.totalHoldSeconds).toBe(33);

    // 28 days: 21 low days then 7 spiked days -> high ACWR
    const spikedLoads = [...Array(21).fill(30), ...Array(7).fill(95)];
    const acwr = calculateLoadFatigueACWR(spikedLoads);
    expect(acwr.value.acwr).toBeGreaterThan(1.3);

    const pace = calculateRunningPaceAndSpeed({ distanceKm: 10, durationMinutes: 50 });
    expect(pace.value.speedKmH).toBe(12);
    expect(pace.value.paceFormatted).toBe('5:00 min/km');

    const hr = calculateHeartRateZones({ ageYears: 30, restingHrBpm: 55 });
    expect(hr.modelSelected).toBe('KarvonenHRReserve');
    expect(hr.value.zones).toHaveLength(5);
  });

  it('solves natural-language sports math queries deterministically', () => {
    const q1 = solveFreeformSportsMathQuery('Calcula mi 1RM con 90 kg x 6 reps');
    expect(q1.matched).toBe(true);
    expect(q1.category).toBe('1rm');
    expect(q1.formattedAnswer).toContain('Brzycki');

    const q2 = solveFreeformSportsMathQuery('¿Cuánto es el 80% de 115 kg?');
    expect(q2.matched).toBe(true);
    expect(q2.formattedAnswer).toContain('92');

    const q3 = solveFreeformSportsMathQuery('Corrí 10 km en 45 min');
    expect(q3.matched).toBe(true);
    expect(q3.formattedAnswer).toContain('4:30 min/km');

    const q4 = solveFreeformSportsMathQuery('Calcula torque con 15 kg y brazo de 40 cm');
    expect(q4.matched).toBe(true);
    expect(q4.category).toBe('torque');

    const q5 = solveFreeformSportsMathQuery('calcula (80 * 4) + 25');
    expect(q5.matched).toBe(true);
    expect(q5.formattedAnswer).toContain('345');
  });
});
