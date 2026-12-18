import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildAlbaAnatomyCoachFromScene } from '../utils/albaCoachAnatomyAvatar';
import { BASE_STANDING_POSE } from '../utils/albaMascotPoses';
import { EXERCISE_3D_MODELS } from '../utils/exercise3DAssets';
import { resolveAndEvaluateKinematics } from '../utils/kinematicCore';
import {
  EXERCISES,
  getResolvedPatternForExercise,
  resolveEngineExerciseSpec,
  resolveEngineExerciseSpecWithValidation,
  selectSingleMachineInGymGltf,
} from './exerciseCatalog';
import { applyPatternIK, PATTERNS } from './movementPatterns';

const ALLOWED_MODEL_URLS = new Set<string>(
  Object.values(EXERCISE_3D_MODELS).map((entry) => entry.url)
);

describe('validateExercises — Validación automática de los 240+ ejercicios por patrones de movimiento', () => {
  it('cubre los 240+ ejercicios del catálogo con patrón válido y clip no vacío', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(240);

    const invalidPatterns: string[] = [];
    const emptyClips: string[] = [];

    for (const ex of EXERCISES) {
      if (!PATTERNS[ex.pattern]) {
        invalidPatterns.push(`${ex.id}: ${ex.pattern}`);
      }
      if (!ex.animationClip || !ex.animationClip.trim() || ex.animationClip === 'PendingValidation') {
        emptyClips.push(ex.id);
      }
    }

    expect(invalidPatterns).toEqual([]);
    expect(emptyClips).toEqual([]);
    expect(EXERCISES.filter((e) => Boolean(e.machineUrl)).length).toBeGreaterThan(80);
    expect(EXERCISES.filter((e) => Boolean(e.equipmentUrl)).length).toBeGreaterThan(40);
  });

  it('garantiza que ningún patrón ni ejercicio tenga anclajes por debajo del suelo (y >= 0)', () => {
    const belowFloor: string[] = [];

    for (const [patternId, cfg] of Object.entries(PATTERNS)) {
      if (cfg.characterBaseOffset[1] < 0) {
        belowFloor.push(`pattern:${patternId}:baseOffsetY=${cfg.characterBaseOffset[1]}`);
      }
      for (const [bone, pos] of Object.entries(cfg.anchors)) {
        if (pos && pos[1] < 0) {
          belowFloor.push(`pattern:${patternId}:${bone}:y=${pos[1]}`);
        }
      }
    }

    for (const ex of EXERCISES) {
      const resolved = getResolvedPatternForExercise(ex);
      if (resolved.characterBaseOffset[1] < 0) {
        belowFloor.push(`exercise:${ex.id}:baseOffsetY=${resolved.characterBaseOffset[1]}`);
      }
    }

    expect(belowFloor).toEqual([]);
  });

  it('verifica que todas las URLs de máquinas e implementos existan en EXERCISE_3D_MODELS y en public/ (0 errores 404)', () => {
    const missingUrls: string[] = [];
    const publicDir = path.resolve(process.cwd(), 'public');

    for (const ex of EXERCISES) {
      const urls = [ex.machineUrl, ex.equipmentUrl].filter(Boolean) as string[];
      for (const url of urls) {
        if (!ALLOWED_MODEL_URLS.has(url)) {
          missingUrls.push(`${ex.id} -> ${url} (no registrada en EXERCISE_3D_MODELS)`);
          continue;
        }
        const diskPath = path.join(publicDir, url.replace(/^\//, ''));
        if (!fs.existsSync(diskPath)) {
          missingUrls.push(`${ex.id} -> ${url} (archivo ausente en public/)`);
        }
      }
    }

    expect(missingUrls).toEqual([]);
  });

  it('selectSingleMachineInGymGltf oculta todas las máquinas hermanas, deja visible solo UNA y la apoya en y = 0', () => {
    const gymPack = new THREE.Group();
    const machineNames = [
      'Bench_press_0',
      'Treadmill_1',
      'Bench_press-up_2',
      'Armpit_3',
      'Butterfly_4',
      'Bench_press-dn_5',
      'Shoulder_6',
      'Parallel_7',
    ];

    for (let i = 0; i < machineNames.length; i++) {
      const machine = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 1.2, 1.4),
        new THREE.MeshBasicMaterial()
      );
      machine.name = machineNames[i];
      machine.userData.isMachine = true;
      // Posición inicial flotando para comprobar que placeOnFloor la baja a y = 0
      machine.position.set(i * 3, 1.75, 0);
      gymPack.add(machine);
    }

    const spec = resolveEngineExerciseSpec('Press de banca plano con barra');
    expect(spec).not.toBeNull();
    expect(spec?.machineNode).toBeTruthy();

    const selected = selectSingleMachineInGymGltf(spec!, gymPack);
    expect(selected).not.toBeNull();
    expect(selected?.visible).toBe(true);

    const visibleMachines = gymPack.children.filter((child) => child.visible);
    expect(visibleMachines).toHaveLength(1);
    expect(visibleMachines[0]).toBe(selected);

    selected!.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(selected!);
    expect(box.min.y).toBeCloseTo(0, 4);

    // Limpiar geometrías/materiales de prueba
    for (const child of gymPack.children) {
      const m = child as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });

  it('applyPatternIK se ejecuta sin NaN sobre el esqueleto articulado de 15 huesos', () => {
    const mockScene = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 1.8, 0.34, 4, 12, 4),
      new THREE.MeshStandardMaterial()
    );
    body.position.set(0, 0.9, 0);
    mockScene.add(body);

    const coach = buildAlbaAnatomyCoachFromScene(mockScene, { enableShadows: false });

    for (const pattern of Object.values(PATTERNS)) {
      const adjusted = applyPatternIK(coach.root, pattern, 0.35);
      expect(adjusted).toBeGreaterThan(0);

      for (const bone of coach.skeleton.bones) {
        expect(Number.isFinite(bone.quaternion.x)).toBe(true);
        expect(Number.isFinite(bone.quaternion.y)).toBe(true);
        expect(Number.isFinite(bone.quaternion.z)).toBe(true);
        expect(Number.isFinite(bone.quaternion.w)).toBe(true);
      }
    }

    coach.dispose();
    body.geometry.dispose();
    (body.material as THREE.Material).dispose();
  });

  it('audita los 240+ ejercicios en el Coach 3D real: 0 huesos bajo tierra, pies apoyados en french_press y curl inclinado, y brazos sin cruzarse en dominadas y sentadilla overhead', () => {
    const mockScene = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 1.8, 0.34, 4, 12, 4),
      new THREE.MeshStandardMaterial()
    );
    body.position.set(0, 0.9, 0);
    mockScene.add(body);

    const coach = buildAlbaAnatomyCoachFromScene(mockScene, { enableShadows: false });
    const bonePos = new THREE.Vector3();
    const checkedBones = [
      'L_Ankle',
      'R_Ankle',
      'L_Knee',
      'R_Knee',
      'Pelvis',
      'Head',
      'L_Wrist',
      'R_Wrist',
    ] as const;

    const undergroundViolations: string[] = [];

    for (const ex of EXERCISES) {
      for (const t of [0, 0.5]) {
        const state = resolveAndEvaluateKinematics({ exerciseId: ex.id, exerciseName: ex.name }, t);
        coach.applyPose({ ...BASE_STANDING_POSE, ...state.joints3D }, 0, 0, 0);
        coach.root.updateMatrixWorld(true);

        for (const boneName of checkedBones) {
          const bone = coach.root.getObjectByName(boneName);
          expect(bone).toBeTruthy();
          bone!.getWorldPosition(bonePos);
          if (!Number.isFinite(bonePos.y) || bonePos.y < -0.001) {
            undergroundViolations.push(`${ex.id}@t=${t}:${boneName}:y=${bonePos.y.toFixed(3)}`);
          }
        }
      }
    }

    expect(undergroundViolations).toEqual([]);

    // Verificaciones puntuales de regresiones corregidas
    const leftHand = new THREE.Vector3();
    const rightHand = new THREE.Vector3();
    const leftAnkle = new THREE.Vector3();

    // 1. Press francés: pies plantados cerca del suelo (no flotando a 1.05m)
    const frenchState = resolveAndEvaluateKinematics(
      { exerciseName: 'Press francés con barra Z' },
      0.25
    );
    coach.applyPose({ ...BASE_STANDING_POSE, ...frenchState.joints3D }, 0, 0, 0);
    coach.root.getObjectByName('L_Ankle')!.getWorldPosition(leftAnkle);
    expect(leftAnkle.y).toBeLessThan(0.35);

    // 2. Curl inclinado: pies plantados cerca del suelo (no flotando a 0.77m)
    const inclineCurlState = resolveAndEvaluateKinematics(
      { exerciseName: 'Curl inclinado con mancuernas o barra Z' },
      0.5
    );
    coach.applyPose({ ...BASE_STANDING_POSE, ...inclineCurlState.joints3D }, 0, 0, 0);
    coach.root.getObjectByName('L_Ankle')!.getWorldPosition(leftAnkle);
    expect(leftAnkle.y).toBeLessThan(0.35);

    // 3. Dominadas: brazo izquierdo en +X y brazo derecho en -X (sin cruzarse)
    const pullupState = resolveAndEvaluateKinematics(
      { exerciseName: 'Dominadas estrictas pronas' },
      0.5
    );
    coach.applyPose({ ...BASE_STANDING_POSE, ...pullupState.joints3D }, 0, 0, 0);
    coach.getHandWorldPositions(leftHand, rightHand);
    expect(leftHand.x).toBeGreaterThan(0.05);
    expect(rightHand.x).toBeLessThan(-0.05);

    // 4. Sentadilla overhead: manos separadas sin cruzarse
    const ohsState = resolveAndEvaluateKinematics(
      { exerciseName: 'Sentadilla overhead (Overhead Squat)' },
      0.5
    );
    coach.applyPose({ ...BASE_STANDING_POSE, ...ohsState.joints3D }, 0, 0, 0);
    coach.getHandWorldPositions(leftHand, rightHand);
    expect(leftHand.x).toBeGreaterThan(0.05);
    expect(rightHand.x).toBeLessThan(-0.05);

    coach.dispose();
    body.geometry.dispose();
    (body.material as THREE.Material).dispose();
  });

  it('clasifica sin colisiones curl femoral, HSPU, remo ergómetro y ángulos de banco (0° / 30° / 45° / -15°) y exige validación técnica explícita', () => {
    // 1. Curl femoral jamás puede caer en arm_isolation
    for (const id of ['ex-leg-curl', 'ex-seated-leg-curl', 'cat-leg-curl']) {
      const spec = resolveEngineExerciseSpec(id);
      expect(spec, `Falta ${id}`).not.toBeNull();
      expect(spec!.pattern).toBe('hip_hinge');
      expect(spec!.pattern).not.toBe('arm_isolation');
    }

    // 2. HSPU es empuje vertical, remo ergómetro es cardio y estiramientos de apertura no son press horizontal
    expect(resolveEngineExerciseSpec('lib-flexiones-en-pino-contra-la-pared-hspu')?.pattern).toBe('vertical_push');
    expect(resolveEngineExerciseSpec('lib-pasadas-de-remo-500-m')?.pattern).toBe('cardio');
    expect(resolveEngineExerciseSpec('lib-a-skip-y-b-skip')?.pattern).toBe('cardio');
    expect(resolveEngineExerciseSpec('Remo con barra')?.pattern).toBe('horizontal_pull');
    expect(resolveEngineExerciseSpec('Remo en polea sentado')?.pattern).toBe('horizontal_pull');
    expect(
      EXERCISES.filter((e) => e.archetype === 'happy_baby_stretch' || e.archetype === 'splits_pancake')
        .every((e) => e.pattern === 'core')
    ).toBe(true);

    // 3. Ángulos de banco exactos preservados sin sobrescritura (0°, 45°, 30°/35°, -15°)
    const flat = resolveEngineExerciseSpecWithValidation('Press de banca plano con barra', 'Pecho');
    const incline45 = resolveEngineExerciseSpecWithValidation('Press inclinado a 45° con barra', 'Pecho');
    const inclineDb = resolveEngineExerciseSpecWithValidation('Press inclinado con mancuernas', 'Pecho');
    const decline = resolveEngineExerciseSpecWithValidation('Press de banca declinado con barra', 'Pecho');

    expect(flat.validated && flat.spec?.benchAngleDeg === 0).toBe(true);
    expect(flat.spec?.equipmentRuleType).toBe('barbell');
    expect(incline45.validated && incline45.spec?.benchAngleDeg === 45).toBe(true);
    expect(incline45.spec?.fineTune?.rotation?.[0]).toBeCloseTo(-Math.PI / 4, 4);
    expect(incline45.spec?.equipmentRuleType).toBe('barbell');
    expect(incline45.spec?.openReferenceId).toBe('Barbell_Incline_Bench_Press_-_Medium_Grip');
    expect(inclineDb.validated && inclineDb.spec?.equipmentRuleType === 'dumbbell').toBe(true);
    expect(inclineDb.spec?.openReferenceId).toBe('Incline_Dumbbell_Press');
    expect(decline.validated && decline.spec?.benchAngleDeg === -15).toBe(true);
    expect(decline.spec?.fineTune?.rotation?.[0]).toBeLessThan(-Math.PI / 2);

    // 4. Ejercicio sin validación biomecánica completa queda marcado explícitamente como pendiente de validación técnica
    const unknown = resolveEngineExerciseSpecWithValidation('Ejercicio Experimental Inventado XYZ');
    expect(unknown.validated).toBe(false);
    expect(unknown.validationStatus).toBe('pending_technical_validation');
    expect(unknown.spec).toBeNull();
    expect(unknown.validationNotice).toMatch(/Pendiente de validación técnica/i);
  });
});
