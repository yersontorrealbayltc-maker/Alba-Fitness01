import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EXERCISE_3D_MODELS } from './exercise3DAssets';
import {
  applyExerciseCharacterTransform,
  computeAnchorAlignmentDelta,
  EXERCISES,
  resolveAnchorWorldPoint,
  resolveCoachBoneNameForAnchor,
  resolveExerciseAnchorSpec,
} from './exerciseAnchorSpecs';
import { CoachAnimationEngine } from './coachAnimationEngine';

describe('exerciseAnchorSpecs — catálogo declarativo de anclajes, máquinas y transformadas 3D', () => {
  it('todos los ejercicios apuntan únicamente a modelos GLB reales empaquetados (cero 404) con anclajes válidos', () => {
    const validUrls = new Set(Object.values(EXERCISE_3D_MODELS).map((m) => m.url));
    expect(EXERCISES.length).toBeGreaterThanOrEqual(15);

    for (const ex of EXERCISES) {
      expect(ex.id).toBeTruthy();
      expect(ex.name).toBeTruthy();
      expect(ex.animationClip).toBeTruthy();
      expect(ex.anchorMap.length).toBeGreaterThanOrEqual(3);
      expect(ex.characterTransform.position).toHaveLength(3);
      expect(ex.characterTransform.rotation).toHaveLength(3);

      if (ex.machineUrl) {
        expect(validUrls.has(ex.machineUrl)).toBe(true);
      }
      if (ex.freeWeightUrl) {
        expect(validUrls.has(ex.freeWeightUrl)).toBe(true);
      }

      for (const anchor of ex.anchorMap) {
        expect(resolveCoachBoneNameForAnchor(anchor.bone)).toBeTruthy();
        for (const coord of anchor.position) {
          expect(Number.isFinite(coord)).toBe(true);
        }
      }
    }
  });

  it('resuelve ejercicios por ID, nombre en español/inglés y sceneType biomecánico', () => {
    expect(resolveExerciseAnchorSpec('bench_press')?.id).toBe('bench_press');
    expect(resolveExerciseAnchorSpec('Press de banca plano con barra')?.id).toBe('bench_press');
    expect(resolveExerciseAnchorSpec('Sentadilla con barra')?.id).toBe('squat');
    expect(resolveExerciseAnchorSpec('Prensa de piernas 45°')?.id).toBe('leg_press');
    expect(resolveExerciseAnchorSpec('Extensión de cuádriceps')?.id).toBe('leg_extension');
    expect(resolveExerciseAnchorSpec('Dominadas pronas')?.id).toBe('pull_up');
    expect(resolveExerciseAnchorSpec(undefined, 'flat_bench_0')?.id).toBe('bench_press');
    expect(resolveExerciseAnchorSpec(undefined, 'leg_press_45')?.id).toBe('leg_press');
  });

  it('aplica characterTransform y calcula la desviación exacta de anclaje entre hueso y máquina', () => {
    const benchSpec = resolveExerciseAnchorSpec('bench_press')!;
    const characterRoot = new THREE.Group();
    const leftWrist = new THREE.Bone();
    leftWrist.name = 'L_Wrist';
    leftWrist.position.set(0.35, 0.32, -0.18);
    characterRoot.add(leftWrist);

    applyExerciseCharacterTransform(characterRoot, benchSpec);
    expect(characterRoot.position.y).toBeCloseTo(benchSpec.characterTransform.position[1], 5);

    const anchorWorld = new THREE.Vector3();
    const resolved = resolveAnchorWorldPoint(benchSpec, 'hand.L', anchorWorld);
    expect(resolved).not.toBeNull();
    expect(anchorWorld.y).toBeCloseTo(0.9, 5);

    const delta = new THREE.Vector3();
    expect(computeAnchorAlignmentDelta(characterRoot, benchSpec, 'hand.L', delta)).toBe(true);
    expect(Number.isFinite(delta.x)).toBe(true);
    expect(Number.isFinite(delta.y)).toBe(true);
    expect(Number.isFinite(delta.z)).toBe(true);

    applyExerciseCharacterTransform(characterRoot, null);
    expect(characterRoot.position.length()).toBe(0);
  });

  it('integra applyExerciseSpec en CoachAnimationEngine aplicando transformada y clip', () => {
    const engine = new CoachAnimationEngine({} as THREE.WebGLRenderer);
    const model = new THREE.Group();
    const clip = new THREE.AnimationClip('BenchPress', 1, [
      new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0.1, 0]),
    ]);
    engine.attachPreloadedModel(model, [clip]);

    const benchSpec = resolveExerciseAnchorSpec('bench_press')!;
    expect(engine.applyExerciseSpec(benchSpec, 0.25)).toBe(true);
    expect(model.position.y).toBeCloseTo(benchSpec.characterTransform.position[1], 5);
    expect(engine.currentAction?.getClip().name).toBe('BenchPress');

    engine.dispose();
  });
});
