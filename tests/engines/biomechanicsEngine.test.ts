import { describe, expect, it } from 'vitest';
import {
  BIOMECHANICS_EXERCISE_PROFILES,
  analyzeExerciseBiomechanics,
  buildBiomechanicsCoachSnippet,
  compareExerciseVariants,
  estimateJointTorqueModel,
} from '../../src/biomechanicsEngine';

describe('Alba Intelligence 2.0 — Biomechanics & Variant Comparison Engine', () => {
  it('analyzes core gym and calisthenics exercises with qualitative precision disclosure', () => {
    const targets = [
      'Press de banca',
      'Dominadas pronas',
      'Fondos en anillas',
      'Sentadilla barra alta',
      'Peso muerto convencional',
      'Elevaciones laterales en polea',
      'Planche',
      'Front Lever',
      'Muscle-Up',
      'Soporte en anillas RTO',
    ];

    expect(BIOMECHANICS_EXERCISE_PROFILES.length).toBeGreaterThanOrEqual(15);

    for (const q of targets) {
      const report = analyzeExerciseBiomechanics(q);
      expect(report).not.toBeNull();
      expect(report!.precisionKind).toBe('qualitative_estimate');
      expect(report!.profile.technicalCues.length).toBeGreaterThan(0);
      expect(report!.profile.momentArmSummary.length).toBeGreaterThan(20);
      expect(report!.scientificLimitations.some((s) => s.includes('N·m'))).toBe(true);
    }
  });

  it('compares biomechanically distinct exercise variants across 5 dimensions', () => {
    const pairs: Array<[string, string]> = [
      ['squat_high_bar', 'squat_low_bar'],
      ['deadlift_conventional', 'deadlift_sumo'],
      ['pullup_pronated', 'pullup_supinated'],
      ['dips_parallel_bars', 'dips_rings'],
      ['lateral_raise_dumbbell', 'lateral_raise_cable'],
    ];

    for (const [a, b] of pairs) {
      const comp = compareExerciseVariants(a, b);
      expect(comp).not.toBeNull();
      expect(comp!.dimensions).toHaveLength(5);
      expect(comp!.variantA.id).toBe(a);
      expect(comp!.variantB.id).toBe(b);
      expect(comp!.scientificCaveat.toLowerCase()).toContain('cualitativa');
    }

    const coachSnippet = buildBiomechanicsCoachSnippet('Compara sentadilla barra alta vs barra baja');
    expect(coachSnippet).not.toBeNull();
    expect(coachSnippet).toContain('Comparativa biomecánica');
  });

  it('distinguishes exact static torque calculation, simplified anthropometric model, and refuses to invent missing numbers', () => {
    // 1. Exact static rigid-body torque: τ = 20 * 9.80665 * 0.5 = 98.07 N·m
    const exact = estimateJointTorqueModel({
      externalLoadKg: 20,
      momentArmMeters: 0.5,
    });
    expect(exact.precisionKind).toBe('exact_calculation');
    expect(exact.torqueNm).toBeCloseTo(98.07, 1);
    expect(exact.missingInputs).toEqual([]);

    // 2. Exact with length and angle (30° -> sin 30° = 0.5)
    const exactAngle = estimateJointTorqueModel({
      externalLoadKg: 20,
      segmentLengthMeters: 1.0,
      angleFromVerticalDeg: 30,
    });
    expect(exactAngle.precisionKind).toBe('exact_calculation');
    expect(exactAngle.torqueNm).toBeCloseTo(98.07, 1);

    // 3. Simplified calisthenics lever model
    const simplified = estimateJointTorqueModel({
      leverVariant: 'full_planche',
      bodyweightKg: 75,
      heightCm: 175,
    });
    expect(simplified.precisionKind).toBe('simplified_model');
    expect(simplified.torqueNm).toBeGreaterThan(500);
    expect(simplified.missingInputs.length).toBeGreaterThan(0);

    // 4. Missing inputs -> MUST return null torqueNm (never invent fake numbers!)
    const missing = estimateJointTorqueModel({});
    expect(missing.precisionKind).toBe('qualitative_estimate');
    expect(missing.torqueNm).toBeNull();
    expect(missing.missingInputs.length).toBeGreaterThanOrEqual(2);
  });
});
