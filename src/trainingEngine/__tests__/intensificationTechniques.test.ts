import { describe, expect, it } from 'vitest';
import {
  buildSetPrescription,
  INTENSIFICATION_TECHNIQUES,
  INTENSIFICATION_TECHNIQUES_LIST,
  isTechniqueAllowedForLevel,
  normalizeTechniqueId,
  suggestTechniquesForMethodology,
  validateSessionTechniques,
} from '../intensificationTechniques';

describe('intensificationTechniques', () => {
  it('incluye al menos 20 técnicas con metadatos científicos y de fatiga completos', () => {
    expect(INTENSIFICATION_TECHNIQUES_LIST.length).toBeGreaterThanOrEqual(20);
    for (const spec of INTENSIFICATION_TECHNIQUES_LIST) {
      expect(spec.label.length).toBeGreaterThan(2);
      expect(spec.objective.length).toBeGreaterThan(10);
      expect(spec.effectiveSetsRule.length).toBeGreaterThan(10);
      expect(spec.whenToAvoid.length).toBeGreaterThan(10);
      expect(spec.volumeAdjustment.length).toBeGreaterThan(10);
      expect(spec.compatibleLoadTypes.length).toBeGreaterThan(0);
    }
    expect(INTENSIFICATION_TECHNIQUES.drop_set.minLevel).toBe('intermediate');
    expect(INTENSIFICATION_TECHNIQUES.rest_pause.minLevel).toBe('advanced');
  });

  it('normaliza alias legados y filtra técnicas avanzadas para principiantes', () => {
    expect(normalizeTechniqueId('normal')).toBe('straight');
    expect(normalizeTechniqueId('calentamiento')).toBe('warmup');
    expect(normalizeTechniqueId('fallo')).toBe('failure');

    expect(isTechniqueAllowedForLevel('straight', 'beginner')).toBe(true);
    expect(isTechniqueAllowedForLevel('drop_set', 'beginner')).toBe(false);
    expect(isTechniqueAllowedForLevel('rest_pause', 'beginner')).toBe(false);
    expect(isTechniqueAllowedForLevel('myo_reps', 'intermediate')).toBe(false);
    expect(isTechniqueAllowedForLevel('myo_reps', 'advanced')).toBe(true);

    const beginnerOptions = suggestTechniquesForMethodology('ppl', 'beginner');
    expect(beginnerOptions.some((t) => t.id === 'drop_set')).toBe(false);
    expect(beginnerOptions.some((t) => t.id === 'rest_pause')).toBe(false);
    expect(beginnerOptions.some((t) => t.id === 'warmup')).toBe(true);

    const strengthAdvanced = suggestTechniquesForMethodology('strength', 'advanced');
    expect(strengthAdvanced[0]?.id).toBe('straight');
    expect(strengthAdvanced.some((t) => t.id === 'top_set')).toBe(true);
    expect(strengthAdvanced.some((t) => t.id === 'cluster')).toBe(true);
  });

  it('construye vista previa realista de series según técnica (drop_set, rest_pause, top_set, warmup)', () => {
    const dropPreview = buildSetPrescription('drop_set', 3, '10-12', 60);
    expect(dropPreview.rows).toHaveLength(3);
    expect(dropPreview.rows[0]?.targetLoadKg).toBe(60);
    expect(dropPreview.rows[1]?.targetLoadKg).toBe(48);
    expect(dropPreview.rows[2]?.targetLoadKg).toBe(36);
    expect(dropPreview.effectiveSetsEstimate).toBe(4.5);

    const rpPreview = buildSetPrescription({
      techniqueId: 'rest_pause',
      baseSets: 3,
      repRange: '8-10',
      targetLoadKg: 50,
    });
    expect(rpPreview.rows[0]?.restSeconds).toBe(15);
    expect(rpPreview.rows[1]?.targetReps).toBe('3-5');

    const topPreview = buildSetPrescription('top_set', 3, '6-8', 100);
    expect(topPreview.rows[0]?.setType).toBe('top_set');
    expect(topPreview.rows[0]?.targetLoadKg).toBe(100);
    expect(topPreview.rows[1]?.setType).toBe('back_off');
    expect(topPreview.rows[1]?.targetLoadKg).toBe(85);
  });

  it('bloquea técnicas avanzadas en principiantes o sobrecarga extrema, y emite avisos no bloqueantes', () => {
    const blockedBeginner = validateSessionTechniques(
      [
        {
          id: 'ex1',
          name: 'Curl con mancuernas',
          muscleGroup: 'Brazos',
          sets: 3,
          techniqueId: 'drop_set',
        },
      ],
      'beginner'
    );
    expect(blockedBeginner.valid).toBe(false);
    expect(blockedBeginner.errors[0]?.code).toBe('LEVEL_TECHNIQUE_BLOCKED');

    const tooManyHighFatigue = validateSessionTechniques(
      [
        { id: '1', name: 'Press banca', muscleGroup: 'Pecho', sets: 3, techniqueId: 'top_set' },
        { id: '2', name: 'Press inclinado', muscleGroup: 'Pecho', sets: 3, techniqueId: 'drop_set' },
        { id: '3', name: 'Aperturas', muscleGroup: 'Pecho', sets: 3, techniqueId: 'rest_pause' },
        { id: '4', name: 'Fondos', muscleGroup: 'Pecho', sets: 3, techniqueId: 'failure' },
      ],
      'advanced'
    );
    expect(tooManyHighFatigue.valid).toBe(false);
    expect(tooManyHighFatigue.errors.some((e) => e.code === 'EXCESSIVE_SESSION_FATIGUE')).toBe(true);

    const warningOnly = validateSessionTechniques(
      [
        {
          id: '1',
          name: 'Prensa',
          muscleGroup: 'Piernas',
          sets: 3,
          techniqueId: 'superset',
          supersetGroupId: 'A',
        },
      ],
      'intermediate'
    );
    expect(warningOnly.valid).toBe(true);
    expect(warningOnly.warnings.some((w) => w.code === 'SINGLETON_GROUP')).toBe(true);
  });
});
