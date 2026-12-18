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
import { ExerciseSceneEngine } from './exerciseSceneEngine';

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

  it('diferencia sin colisiones banco plano 0° vs inclinado 45° vs inclinado 30° vs declinado -15°, remo barra vs polea vs mancuerna, y tríceps en polea vs jalón', () => {
    const flat = resolveExerciseAnchorSpec('Press de banca plano con barra', 'flat_bench_0');
    const incline45 = resolveExerciseAnchorSpec('Press inclinado a 45° con barra', 'incline_bench_45');
    const inclineDb = resolveExerciseAnchorSpec('Press inclinado con mancuernas', 'incline_bench_30');
    const decline = resolveExerciseAnchorSpec('Press de banca declinado con barra', 'decline_bench_15');
    const barbellRow = resolveExerciseAnchorSpec('Remo con barra', 'floor_mat');
    const cableRow = resolveExerciseAnchorSpec('Remo en polea sentado', 'cable_low');
    const dbRow = resolveExerciseAnchorSpec('Remo unilateral con mancuerna', 'flat_bench_0');
    const triPushdown = resolveExerciseAnchorSpec('Extensión de tríceps en polea', 'cable_high');
    const legPress = resolveExerciseAnchorSpec('Prensa de piernas 45°', 'leg_press_45');
    const rowErg = resolveExerciseAnchorSpec('Remo ergómetro', 'ergometer');

    expect(flat?.id).toBe('bench_press');
    expect(flat?.characterTransform.rotation[0]).toBeCloseTo(-Math.PI / 2, 4);

    expect(incline45?.id).toBe('incline_bench_45');
    expect(incline45?.characterTransform.rotation[0]).toBeCloseTo(-Math.PI / 4, 4);
    expect(incline45?.freeWeightNodeName).toBe('Barbell5Ft');

    expect(inclineDb?.id).toBe('incline_bench');
    expect(inclineDb?.characterTransform.rotation[0]).toBeCloseTo(-Math.PI / 3, 4);
    expect(inclineDb?.freeWeightNodeName).toBe('Bases1_D_12_5_Handle2');

    expect(decline?.id).toBe('decline_bench_press');
    expect(decline?.characterTransform.rotation[0]).toBeCloseTo(-(Math.PI / 2 + 0.26), 4);

    expect(barbellRow?.id).toBe('barbell_row');
    expect(barbellRow?.machineId).toBeNull();
    expect(cableRow?.id).toBe('cable_row');
    expect(dbRow?.id).toBe('dumbbell_row');

    expect(triPushdown?.id).toBe('triceps_pushdown');
    expect(triPushdown?.id).not.toBe('lat_pulldown');

    expect(legPress?.characterTransform.rotation[0]).toBeCloseTo(-Math.PI / 4, 4);
    expect(rowErg).toBeNull();
  });

  it('ExerciseSceneEngine resuelve huesos Mixamo/open-source, alias de clips, reglas de visibilidad de equipo y bloquea ejercicios pendientes de validación técnica', async () => {
    const engine = new ExerciseSceneEngine({} as THREE.WebGLRenderer);
    const rig = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'mixamorig:Hips';
    const handL = new THREE.Bone();
    handL.name = 'mixamorig:LeftHand';
    const handR = new THREE.Bone();
    handR.name = 'mixamorig:RightHand';
    hips.add(handL, handR);
    rig.add(hips);

    // Añadir nodos simulados de barra y mancuerna para probar applyEquipmentRules
    const barbellNode = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.05), new THREE.MeshBasicMaterial());
    barbellNode.name = 'Barbell5Ft';
    const dumbbellNode = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.1), new THREE.MeshBasicMaterial());
    dumbbellNode.name = 'Bases1_D_12_5_Handle2';
    engine.scene.add(barbellNode, dumbbellNode);

    const openAliasClip = new THREE.AnimationClip('InclineDumbbellPress', 1, [
      new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0.1, 0]),
    ]);
    engine.attachCharacter(rig, [openAliasClip]);

    const selected = await engine.selectExercise('Press inclinado con mancuernas', { skipAssetLoading: true });
    expect(selected.id).toBe('incline_bench');
    expect(selected.clipAliases).toContain('InclineDumbbellPress');
    // Mancuernas visibles y barra oculta por applyEquipmentRules
    expect(dumbbellNode.visible).toBe(true);
    expect(barbellNode.visible).toBe(false);
    // IK resuelto sobre huesos Mixamo gracias a OPEN_HUMANOID_BONE_ALIASES
    expect(engine.applyAnchors(selected)).toBeGreaterThanOrEqual(2);

    // Ejercicio no validado debe rechazarse explícitamente con "Pendiente de validación técnica"
    await expect(
      engine.selectExercise('Movimiento Experimental Inventado Sin Datos XYZ', { skipAssetLoading: true })
    ).rejects.toThrow(/Pendiente de validación técnica/i);
    expect(engine.activeSpec).toBeNull();
    expect(engine.validationNotice).toMatch(/Pendiente de validación técnica/i);

    engine.dispose();
  });
});
