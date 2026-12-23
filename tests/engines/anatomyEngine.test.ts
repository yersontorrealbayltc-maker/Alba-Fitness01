import { describe, expect, it } from 'vitest';
import {
  ANATOMICAL_LIGAMENTS,
  ANATOMICAL_MUSCLES,
  ALL_ANATOMICAL_REGIONS,
  BONE_ADAPTATION_PRINCIPLE,
  HYPERTROPHY_MEASUREMENT_CAVEAT,
  LIGAMENT_NON_CONTRACTILE_DISCLAIMER,
  buildAnatomyCoachSnippet,
  differentiateTissueCondition,
  findAnatomicalStructures,
  getAnatomyCoverageReport,
  getExerciseAnatomicalMap,
} from '../../src/anatomyEngine';

describe('Alba Intelligence 2.0 — Verifiable Anatomy Engine', () => {
  it('passes auditable integrity checks: 0 duplicates, 0 broken references, 100% regional coverage & deep+superficial muscles', () => {
    const report = getAnatomyCoverageReport();

    expect(report.duplicateIds).toEqual([]);
    expect(report.brokenReferences).toEqual([]);
    expect(report.missingRegions).toEqual([]);
    expect(report.coveredRegions.length).toBe(ALL_ANATOMICAL_REGIONS.length);
    expect(report.regionCoveragePct).toBe(100);
    expect(report.validatedPct).toBe(100);
    expect(report.musclesCount).toBeGreaterThanOrEqual(35);
    expect(report.superficialMusclesCount).toBeGreaterThan(0);
    expect(report.deepMusclesCount).toBeGreaterThan(0);
    expect(report.bonesCount).toBeGreaterThanOrEqual(12);
    expect(report.jointsCount).toBeGreaterThanOrEqual(12);
    expect(report.tendonsCount).toBeGreaterThanOrEqual(6);
    expect(report.ligamentsCount).toBeGreaterThanOrEqual(8);
    expect(report.references.length).toBeGreaterThanOrEqual(4);
  });

  it('enforces scientific rigor on ligaments (passive non-contractile) and hypertrophy caveats on muscles', () => {
    for (const lig of ANATOMICAL_LIGAMENTS) {
      expect(lig.contractileDisclaimer.toLowerCase()).toContain('no músculos contráctiles');
    }
    for (const mus of ANATOMICAL_MUSCLES) {
      expect(mus.hypertrophyMeasurementNote).toBe(HYPERTROPHY_MEASUREMENT_CAVEAT);
      expect(mus.origin.length).toBeGreaterThan(5);
      expect(mus.insertion.length).toBeGreaterThan(5);
      expect(mus.innervation.length).toBeGreaterThan(5);
    }
    expect(BONE_ADAPTATION_PRINCIPLE.toLowerCase()).toContain('wolff');
  });

  it('maps key exercises with agonists, antagonists, synergists, stabilizers, joints, tendons, and ligaments', () => {
    const exercises = ['Press de banca', 'Dominadas', 'Sentadilla', 'Peso muerto', 'Planche', 'Front Lever'];
    for (const ex of exercises) {
      const map = getExerciseAnatomicalMap(ex);
      expect(map).not.toBeNull();
      expect(map!.agonists.length).toBeGreaterThan(0);
      expect(map!.stabilizers.length).toBeGreaterThan(0);
      expect(map!.involvedJoints.length).toBeGreaterThan(0);
      expect(map!.loadedTendons.length).toBeGreaterThan(0);
      expect(map!.protectedLigaments.length).toBeGreaterThan(0);
      expect(map!.scientificCaveat).toContain(LIGAMENT_NON_CONTRACTILE_DISCLAIMER);
    }
  });

  it('differentiates tendon, ligament, and muscle injuries without diagnosing', () => {
    const allGuides = differentiateTissueCondition();
    expect(allGuides.map((g) => g.tissue)).toEqual(['tendon', 'ligament', 'muscle']);

    const tendonOnly = differentiateTissueCondition('molestia en el tendón de Aquiles');
    expect(tendonOnly.some((g) => g.tissue === 'tendon')).toBe(true);

    const ligOnly = differentiateTissueCondition('esguince de ligamento cruzado');
    expect(ligOnly.some((g) => g.tissue === 'ligament')).toBe(true);
  });

  it('searches anatomical structures and builds coherent coach snippets', () => {
    const search = findAnatomicalStructures('supraespinoso');
    expect(search.muscles.length).toBeGreaterThanOrEqual(1);
    expect(search.muscles[0].layer).toBe('deep');

    const snippet = buildAnatomyCoachSnippet('¿Qué músculos y tendones trabajan en la planche?');
    expect(snippet).not.toBeNull();
    expect(snippet).toContain('Agonistas principales');
    expect(snippet).toContain('Tendones con carga relevante');
  });
});
