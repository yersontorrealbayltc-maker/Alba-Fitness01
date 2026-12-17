import { describe, expect, it } from 'vitest';
import {
  applyPeriodizationPresetToDrafts,
  computeDropSetLoads,
  encodeExerciseMethodologyMeta,
  estimateSetTimeUnderTensionSeconds,
  parseExerciseMethodologyMeta,
  parseTempoTuple,
  resolveDynamicRestPlan,
  syncRpeAndRir,
} from './routineMethodologyEngine';

describe('routineMethodologyEngine', () => {
  it('encodes and parses training techniques, groups, micro-rests, and tempo within SCHEMA_BOUNDS', () => {
    const encoded = encodeExerciseMethodologyMeta({
      technique: 'superset',
      groupTag: 'A',
      tempo: '3-1-1-0',
      cleanNotes: 'Escápulas retraídas',
    });
    expect(encoded).toBe('[SS:A] Tempo 3-1-1-0 · Escápulas retraídas');
    const parsed = parseExerciseMethodologyMeta(encoded);
    expect(parsed.technique).toBe('superset');
    expect(parsed.groupTag).toBe('A');
    expect(parsed.tempo).toBe('3-1-1-0');
    expect(parsed.cleanNotes).toBe('Escápulas retraídas');
  });

  it('calculates tempo TUT, drop-set step-down loads, and RPE<->RIR parity', () => {
    const tempo = parseTempoTuple('3-1-1-0');
    expect(tempo?.secondsPerRep).toBe(5);
    expect(estimateSetTimeUnderTensionSeconds(tempo, '8-10')).toBe(40);

    expect(computeDropSetLoads(100, 3)).toEqual([100, 80, 64]);
    expect(computeDropSetLoads(25, 3)).toEqual([25, 20, 16]);

    expect(syncRpeAndRir({ edited: 'rpe', rawValue: '8' })).toEqual({
      targetRpeInput: '8',
      targetRirInput: '2',
    });
    expect(syncRpeAndRir({ edited: 'rir', rawValue: '1' })).toEqual({
      targetRpeInput: '9',
      targetRirInput: '1',
    });
  });

  it('resolves dynamic transitions for supersets and intra-set micro-rests for drop sets/cluster', () => {
    const exercises = [
      { id: '1', name: 'Press Banca', sets: 3, restSeconds: 120, tempoOrNotes: '[SS:A] Tempo 3-0-1-0' },
      { id: '2', name: 'Remo con barra', sets: 3, restSeconds: 120, tempoOrNotes: '[SS:A]' },
      { id: '3', name: 'Elevaciones laterales', sets: 3, restSeconds: 75, tempoOrNotes: '[DROP:10s]' },
    ];

    const firstPartnerTransition = resolveDynamicRestPlan({
      exercises,
      exerciseIndex: 0,
      setIndex: 0,
      totalSetsForExercise: 3,
    });
    expect(firstPartnerTransition.isMicroRest).toBe(true);
    expect(firstPartnerTransition.restSeconds).toBe(10);
    expect(firstPartnerTransition.nextPartnerExerciseName).toBe('Remo con barra');

    const blockCompleteRest = resolveDynamicRestPlan({
      exercises,
      exerciseIndex: 1,
      setIndex: 0,
      totalSetsForExercise: 3,
    });
    expect(blockCompleteRest.isMicroRest).toBe(false);
    expect(blockCompleteRest.restSeconds).toBe(120);

    const dropMicro = resolveDynamicRestPlan({
      exercises,
      exerciseIndex: 2,
      setIndex: 0,
      totalSetsForExercise: 3,
    });
    expect(dropMicro.isMicroRest).toBe(true);
    expect(dropMicro.restSeconds).toBe(10);

    const dropFinal = resolveDynamicRestPlan({
      exercises,
      exerciseIndex: 2,
      setIndex: 2,
      totalSetsForExercise: 3,
    });
    expect(dropFinal.isMicroRest).toBe(false);
    expect(dropFinal.restSeconds).toBe(75);
  });

  it('applies scientific periodization presets cleanly to routine drafts', () => {
    const drafts = [
      {
        setsInput: '4',
        reps: '10',
        restInput: '90',
        targetRpeInput: '7.5',
        targetRirInput: '2',
      },
    ];
    const deload = applyPeriodizationPresetToDrafts(drafts, 'descarga');
    expect(deload[0].setsInput).toBe('3');
    expect(deload[0].targetRpeInput).toBe('6');
    expect(deload[0].targetRirInput).toBe('4');

    const peak = applyPeriodizationPresetToDrafts(drafts, 'realizacion');
    expect(peak[0].reps).toBe('2-4');
    expect(peak[0].targetRpeInput).toBe('9');
    expect(Number(peak[0].restInput)).toBeGreaterThan(90);
  });
});
