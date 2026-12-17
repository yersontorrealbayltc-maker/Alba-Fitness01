import { describe, expect, it } from 'vitest';
import {
  AttendanceLog,
  BodyMeasurementLog,
  NutritionLog,
  UserProfile,
  WeightLog,
} from '../types';
import {
  buildProgressCsvExport,
  computeAdaptiveTdeeAndCalorieTarget,
  computeMeasurementTrends,
} from './measurementsAndTdee';

const BASE_PROFILE: UserProfile = {
  uid: 'u1',
  displayName: 'Alex Alba',
  goal: 'fat_loss',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '2026-12-08',
  heightCm: 178,
  age: 29,
  sex: 'male',
};

function makeNutritionDay(dateKey: string, totalCalories: number): NutritionLog {
  return {
    id: `nut-${dateKey}`,
    userId: 'u1',
    dateKey,
    mealSlot: 'almuerzo',
    dishTitle: 'Comida',
    entryMethod: 'manual',
    items: [],
    totalCalories,
    totalProteinG: 150,
    totalCarbsG: 200,
    totalFatG: 60,
    totalFiberG: 25,
    totalSodiumMg: 1200,
    totalSugarsG: 20,
  };
}

describe('measurementsAndTdee', () => {
  it('computeMeasurementTrends computes deltas, waist-to-height ratio, US Navy BF%, and lean mass', () => {
    const logs: BodyMeasurementLog[] = [
      {
        id: 'm1',
        userId: 'u1',
        dateKey: '2026-11-15',
        waistCm: 86,
        chestCm: 100,
        armLeftCm: 35,
        armRightCm: 35.5,
        neckCm: 38,
      },
      {
        id: 'm2',
        userId: 'u1',
        dateKey: '2026-12-08',
        waistCm: 83,
        chestCm: 101.5,
        armLeftCm: 36,
        armRightCm: 36.5,
        neckCm: 38,
      },
    ];

    const summary = computeMeasurementTrends(logs, BASE_PROFILE, 78);
    expect(summary.waistDeltaCm).toBe(-3);
    expect(summary.chestDeltaCm).toBe(1.5);
    expect(summary.armsDeltaCm).toBe(1);
    expect(summary.waistToHeightRatio).toBe(0.47);
    expect(summary.waistToHeightLabel).toContain('Rango saludable');
    expect(summary.bodyFatEstimatePct).not.toBeNull();
    expect(summary.bodyFatEstimatePct!).toBeGreaterThan(8);
    expect(summary.bodyFatEstimatePct!).toBeLessThan(30);
    expect(summary.estimatedLeanMassKg).not.toBeNull();
    expect(summary.waistSeries.map((p) => p.dateKey)).toEqual(['2026-11-15', '2026-12-08']);
  });

  it('computeAdaptiveTdeeAndCalorieTarget uses baseline Mifflin-St Jeor when adherence < 5 days and calibrates with >= 5 days', () => {
    const shortWeights: WeightLog[] = [{ userId: 'u1', dateKey: '2026-12-08', weightKg: 78 }];
    const base = computeAdaptiveTdeeAndCalorieTarget(BASE_PROFILE, shortWeights, [], []);
    expect(base.status).toBe('insufficient_data');
    expect(base.recommendedTargetKcal).toBeLessThan(base.estimatedTdeeKcal); // fat_loss goal

    const weights: WeightLog[] = [
      { userId: 'u1', dateKey: '2026-12-01', weightKg: 80.0 },
      { userId: 'u1', dateKey: '2026-12-08', weightKg: 79.5 }, // -0.5 kg/week ≈ -550 kcal/day deficit
    ];
    const nutrition: NutritionLog[] = [
      makeNutritionDay('2026-12-02', 2100),
      makeNutritionDay('2026-12-03', 2100),
      makeNutritionDay('2026-12-04', 2100),
      makeNutritionDay('2026-12-05', 2100),
      makeNutritionDay('2026-12-06', 2100),
    ];
    const attendance: AttendanceLog[] = [
      { userId: 'u1', dateKey: '2026-12-07', routineName: 'Full', durationMinutes: 50 },
    ];

    const calibrated = computeAdaptiveTdeeAndCalorieTarget(
      BASE_PROFILE,
      weights,
      nutrition,
      attendance
    );
    expect(calibrated.status).toBe('calibrated');
    expect(calibrated.avgDailyLoggedKcal).toBe(2100);
    expect(calibrated.weeklyWeightTrendKg).toBe(-0.5);
    expect(calibrated.estimatedTdeeKcal).toBeGreaterThan(2400);
    expect(calibrated.recommendedTargetKcal).toBe(calibrated.estimatedTdeeKcal - 350);
  });

  it('buildProgressCsvExport merges weights and measurements sorted by date and escapes quotes', () => {
    const csv = buildProgressCsvExport(
      [
        {
          id: 'm1',
          userId: 'u1',
          dateKey: '2026-12-08',
          waistCm: 82,
          notes: 'Medición "en ayunas"',
        },
      ],
      [
        { userId: 'u1', dateKey: '2026-12-01', weightKg: 79 },
        { userId: 'u1', dateKey: '2026-12-08', weightKg: 78.2 },
      ]
    );
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('fecha,peso_kg,cintura_cm');
    expect(lines[1]).toContain('2026-12-01,79');
    expect(lines[2]).toContain('2026-12-08,78.2,82');
    expect(lines[2]).toContain('""en ayunas""');
  });
});
