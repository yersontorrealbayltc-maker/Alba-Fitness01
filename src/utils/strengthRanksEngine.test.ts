// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { LiftLog } from '../types';
import {
  ALBA_RANK_LADDER,
  ALBA_RANK_TIERS,
  computeExerciseProgressSummary,
  detectRankUp,
  evaluateStrengthRanks,
  readStoredAlbaRankId,
  resolveRankForScore,
  writeStoredAlbaRankId,
} from './strengthRanksEngine';

describe('strengthRanksEngine', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defines original Alba tiers (18 steps from Chispa I to Élite III) with zero prohibited league names', () => {
    expect(ALBA_RANK_TIERS.map((t) => t.tier)).toEqual([
      'Chispa',
      'Brasa',
      'Llama',
      'Forja',
      'Cumbre',
      'Élite',
    ]);
    expect(ALBA_RANK_LADDER).toHaveLength(18);
    expect(ALBA_RANK_LADDER[0].label).toBe('Chispa I');
    expect(ALBA_RANK_LADDER[17].label).toBe('Élite III');
  });

  it('resolveRankForScore resolves boundary ratios and progressPct cleanly', () => {
    const low = resolveRankForScore(0);
    expect(low.current.label).toBe('Chispa I');
    expect(low.next?.label).toBe('Chispa II');

    const top = resolveRankForScore(10);
    expect(top.current.label).toBe('Élite III');
    expect(top.next).toBeNull();
    expect(top.progressPct).toBe(100);
  });

  it('evaluateStrengthRanks computes overall rank, muscle colors, and kgToNextLevel', () => {
    const lifts: LiftLog[] = [
      {
        id: 'l1',
        userId: 'u1',
        exerciseName: 'Press de Banca',
        muscleGroup: 'Pecho',
        weightKg: 100,
        sets: 3,
        reps: 5, // 1RM ≈ 116.7kg on 70kg BW -> ratio 116.7 / (70 * 0.55) ≈ 3.03 (Cumbre II)
        dateKey: '2026-12-01',
      },
      {
        id: 'l2',
        userId: 'u1',
        exerciseName: 'Remo con Barra',
        muscleGroup: 'Espalda',
        weightKg: 70,
        sets: 3,
        reps: 8,
        dateKey: '2026-12-02',
      },
    ];

    const evalMale = evaluateStrengthRanks(lifts, 70, 'male');
    expect(evalMale.totalPrsLogged).toBe(2);
    expect(evalMale.muscleRanks.Pecho.bestEstimated1RmKg).toBeGreaterThan(110);
    expect(evalMale.muscleRanks.Pecho.rank.tier).toBe('Cumbre');
    expect(evalMale.muscleColors.pecho).toBe(evalMale.muscleRanks.Pecho.colorHex);
    expect(evalMale.muscleColors.dorsal).toBe(evalMale.muscleRanks.Espalda.colorHex);
    expect(evalMale.overallRank.order).toBeGreaterThan(0);

    // Female sex factor scales relative strength standards appropriately
    const evalFemale = evaluateStrengthRanks(lifts, 70, 'female');
    expect(evalFemale.muscleRanks.Pecho.rank.order).toBeGreaterThanOrEqual(
      evalMale.muscleRanks.Pecho.rank.order
    );
  });

  it('detectRankUp and localStorage helpers detect promotions cleanly', () => {
    expect(detectRankUp(null, 'brasa_I')).toBe(false);
    expect(detectRankUp('chispa_I', 'chispa_I')).toBe(false);
    expect(detectRankUp('chispa_III', 'brasa_I')).toBe(true);
    expect(detectRankUp('llama_I', 'brasa_III')).toBe(false);

    writeStoredAlbaRankId('llama_II', 'user-abc');
    expect(readStoredAlbaRankId('user-abc')).toBe('llama_II');
  });

  it('computeExerciseProgressSummary computes max weight, best volume, best 1RM, and deltaPct', () => {
    const lifts: LiftLog[] = [
      {
        id: 's1',
        userId: 'u1',
        exerciseName: 'Sentadilla',
        muscleGroup: 'Piernas',
        weightKg: 80,
        sets: 3,
        reps: 5,
        dateKey: '2026-11-01',
      },
      {
        id: 's2',
        userId: 'u1',
        exerciseName: 'Sentadilla',
        muscleGroup: 'Piernas',
        weightKg: 100,
        sets: 4,
        reps: 6,
        dateKey: '2026-12-01',
      },
    ];

    const summary = computeExerciseProgressSummary('Sentadilla', lifts);
    expect(summary.maxWeightKg).toBe(100);
    expect(summary.maxWeightDate).toBe('2026-12-01');
    expect(summary.bestVolumeKg).toBe(2400);
    expect(summary.bestEstimated1RmKg).toBe(120);
    expect(summary.deltaPct).toBeGreaterThan(20);
    expect(summary.series).toHaveLength(2);
  });
});
