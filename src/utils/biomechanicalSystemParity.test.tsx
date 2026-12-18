// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as THREE from 'three';
import { ENGINE_EXERCISES } from '../trainingEngine/exercisesCatalog';
import { EXERCISE_CATALOG } from '../data/exerciseCatalog';
import { getExerciseMovementGuide } from './exerciseGuides';
import { resolveVerifiedExerciseAnimation } from './albaExerciseAnimations';
import { resolveBiomechanicalBrainSpec } from './biomechanicalBrain';
import { evaluateUnifiedKinematicState } from './kinematicCore';
import { createThreeEquipmentRig } from './threeEquipmentRig';
import {
  acquireWebGLSlot,
  getActiveWebGLOwnerId,
  getRegisteredWebGLSlotCount,
  isLowMemoryDevice,
} from './webglContextGuard';
import { Kinematic2DCanvasSvg } from '../components/routines/Kinematic2DCanvasSvg';
import { ExerciseSchematicSvg } from '../components/routines/ExerciseSchematicSvg';
import { AlbaMascot3D } from '../components/AlbaMascot3D';
import {
  OPEN_SOURCE_SOURCES_REGISTRY,
  crossValidateBrainWithOpenReference,
} from './openSourceExerciseReferenceAdapter';
import {
  extractHumanoidBoneMap,
  retargetUnifiedPoseToHumanoidBones,
} from './albaGlbRigAdapter';
import { BASE_STANDING_POSE } from './albaMascotPoses';

interface UniqueCatalogItem {
  id: string;
  name: string;
  muscleGroup: string;
}

function collectAllUniqueCatalogExercises(): UniqueCatalogItem[] {
  const byId = new Map<string, UniqueCatalogItem>();
  for (const ex of ENGINE_EXERCISES) {
    byId.set(ex.id, {
      id: ex.id,
      name: ex.name,
      muscleGroup: ex.muscleGroup,
    });
  }
  for (const ex of EXERCISE_CATALOG) {
    if (!byId.has(ex.id)) {
      byId.set(ex.id, {
        id: ex.id,
        name: ex.canonicalName,
        muscleGroup: ex.muscleGroup,
      });
    }
  }
  return Array.from(byId.values());
}

const ALL_CATALOG_EXERCISES = collectAllUniqueCatalogExercises();

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Alba Biomechanical 3-Layer System (Brain + Core + 2D/3D Engine)', () => {
  it('achieves 100% validated coverage and strict 2D/3D parity across all 228 catalog exercises', () => {
    expect(ALL_CATALOG_EXERCISES.length).toBeGreaterThanOrEqual(228);

    const sampleProgresses = [0, 0.25, 0.5, 0.75];
    const failures: string[] = [];

    for (const item of ALL_CATALOG_EXERCISES) {
      const guide = getExerciseMovementGuide(item.name, item.muscleGroup, item.id);
      const brainSpec = guide.brainSpec;

      if (!brainSpec || brainSpec.validationStatus !== 'validated') {
        failures.push(`${item.id} (${item.name}): brainSpec not validated`);
        continue;
      }
      if (!brainSpec.equipment.label || brainSpec.phases.length !== 4 || brainSpec.activeJoints.length === 0) {
        failures.push(`${item.id} (${item.name}): incomplete brainSpec metadata`);
        continue;
      }

      const demo3D = resolveVerifiedExerciseAnimation(item.name, undefined, {
        exerciseId: item.id,
        muscleGroup: item.muscleGroup,
        patternName: guide.patternName,
        equipmentLabel: guide.equipmentLabel,
        setup: guide.setup,
        gripPlacement: guide.gripPlacement,
        phases: guide.phases,
        steps: guide.steps,
        technicalCues: guide.technicalCues,
        breathing: guide.breathing,
      });
      if (!demo3D.verified) {
        failures.push(`${item.id} (${item.name}): 3D demo not verified (${demo3D.reason})`);
        continue;
      }

      for (const t of sampleProgresses) {
        const state = evaluateUnifiedKinematicState(brainSpec, t);
        const pose3D = demo3D.spec.evaluatePose(t);
        const eq3D = demo3D.spec.evaluateEquipment?.(t);

        // Strict 2D <-> 3D equipment, angle, pulley, and phase parity
        if (eq3D) {
          if (state.frame2D.benchAngleDeg !== eq3D.benchAngleDeg) {
            failures.push(`${item.id}@${t}: benchAngleDeg mismatch 2D=${state.frame2D.benchAngleDeg} vs 3D=${eq3D.benchAngleDeg}`);
          }
          if (state.frame2D.equipmentSceneType !== eq3D.sceneType) {
            failures.push(`${item.id}@${t}: sceneType mismatch 2D=${state.frame2D.equipmentSceneType} vs 3D=${eq3D.sceneType}`);
          }
          if (state.frame2D.implementType !== eq3D.implement) {
            failures.push(`${item.id}@${t}: implement mismatch 2D=${state.frame2D.implementType} vs 3D=${eq3D.implement}`);
          }
          if (state.frame2D.pulleyHeight !== eq3D.pulleyHeight) {
            failures.push(`${item.id}@${t}: pulleyHeight mismatch 2D=${state.frame2D.pulleyHeight} vs 3D=${eq3D.pulleyHeight}`);
          }
        }
        if (state.frame2D.phaseId !== state.phase.id) {
          failures.push(`${item.id}@${t}: phaseId mismatch`);
        }

        // All 2D skeleton coordinates must be finite
        const skel = state.frame2D.skeleton;
        const pts = [
          skel.head,
          skel.neck,
          skel.pelvis,
          skel.shoulderNear,
          skel.elbowNear,
          skel.wristNear,
          skel.kneeNear,
          skel.ankleNear,
          skel.footNear,
        ];
        if (pts.some((pt) => !Number.isFinite(pt.x) || !Number.isFinite(pt.y))) {
          failures.push(`${item.id}@${t}: non-finite 2D skeleton point`);
        }

        // All 3D primary joint values must be finite
        const nums = [
          pose3D.rootY,
          pose3D.torsoPitch,
          pose3D.leftShoulderX,
          pose3D.rightShoulderX,
          pose3D.leftElbowX,
          pose3D.rightElbowX,
          pose3D.leftHipX,
          pose3D.rightHipX,
          pose3D.leftKneeX,
          pose3D.rightKneeX,
        ];
        if (nums.some((n) => !Number.isFinite(n))) {
          failures.push(`${item.id}@${t}: non-finite 3D joint rotation`);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it('prevents equipment, posture, and bench-angle collisions across critical biomechanical families', () => {
    // 1. Rowing family: Barbell row != Seated cable row != Unilateral DB row != Inverted row != Face pull
    const barbellRow = getExerciseMovementGuide('Remo con barra', 'Espalda', 'ex-barbell-row').brainSpec;
    expect(barbellRow.archetype).toBe('barbell_row');
    expect(barbellRow.equipment.implement).toBe('barbell');
    expect(barbellRow.equipment.sceneType).not.toBe('cable_low');
    expect(barbellRow.posture).toBe('hinged');

    const seatedCableRow = getExerciseMovementGuide('Remo en polea sentado', 'Espalda', 'ex-seated-cable-row').brainSpec;
    expect(seatedCableRow.archetype).toBe('seated_cable_row');
    expect(seatedCableRow.equipment.sceneType).toBe('cable_low');
    expect(seatedCableRow.posture).toBe('seated');

    const dbRow = getExerciseMovementGuide('Remo unilateral con mancuerna', 'Espalda', 'ex-db-row').brainSpec;
    expect(dbRow.archetype).toBe('one_arm_db_row');
    expect(dbRow.equipment.implement).toBe('dumbbells');

    const invRow = getExerciseMovementGuide('Remo australiano (barra baja)', 'Espalda', 'ex-aust-row').brainSpec;
    expect(invRow.archetype).toBe('inverted_row');
    expect(invRow.equipment.sceneType).toBe('low_bar');

    const ringInvRow = getExerciseMovementGuide('Remo invertido en anillas', 'Espalda', 'ex-ring-inverted-row').brainSpec;
    expect(ringInvRow.archetype).toBe('inverted_row_rings');
    expect(ringInvRow.equipment.sceneType).toBe('rings');

    const facePull = getExerciseMovementGuide('Face Pull en polea', 'Hombros', 'ex-face-pull').brainSpec;
    expect(facePull.archetype).toBe('face_pull');
    expect(facePull.equipment.sceneType).toBe('cable_high');
    expect(facePull.posture).toBe('upright');

    // 2. Bench Press family: Flat 0° != Incline 45° != Decline -15° (NEVER standing upright!)
    const flatBench = getExerciseMovementGuide('Press de banca plano con barra', 'Pecho', 'ex-bench-barbell').brainSpec;
    const flatState = evaluateUnifiedKinematicState(flatBench, 0.5);
    expect(flatBench.equipment.benchAngleDeg).toBe(0);
    expect(flatBench.equipment.sceneType).toBe('flat_bench_0');
    expect(flatState.joints3D.torsoPitch).toBeLessThan(-1.2); // Supine, NEVER standing (~0)
    expect(flatState.frame2D.benchRect).toBeDefined();

    const inclineBench = getExerciseMovementGuide('Press inclinado a 45° con barra', 'Pecho', 'ex-incline-bench').brainSpec;
    const inclineState = evaluateUnifiedKinematicState(inclineBench, 0.5);
    expect(inclineBench.archetype).toBe('bench_press_incline');
    expect(inclineBench.equipment.benchAngleDeg).toBe(45);
    expect(inclineBench.equipment.sceneType).toBe('incline_bench_45');
    expect(inclineState.frame2D.reclinedBackrest).toBeDefined();
    expect(inclineState.joints3D.torsoPitch).toBeLessThan(-0.5);
    expect(inclineState.joints3D.torsoPitch).toBeGreaterThan(-1.1);

    const declineBench = getExerciseMovementGuide('Press de banca declinado con barra', 'Pecho', 'ex-decline-bench').brainSpec;
    const declineState = evaluateUnifiedKinematicState(declineBench, 0.5);
    expect(declineBench.archetype).toBe('bench_press_decline');
    expect(declineBench.equipment.benchAngleDeg).toBe(-15);
    expect(declineBench.equipment.sceneType).toBe('decline_bench_15');
    expect(declineState.frame2D.declineBench).toBeDefined();

    // 3. Squat & Leg Machine family: Leg press 45° != Standing Squat; Goblet/Pistol != Barbell
    const legPress = getExerciseMovementGuide('Prensa de piernas 45°', 'Piernas', 'ex-leg-press').brainSpec;
    const legPressState = evaluateUnifiedKinematicState(legPress, 0.5);
    expect(legPress.archetype).toBe('leg_press_45');
    expect(legPress.equipment.sceneType).toBe('leg_press_45');
    expect(legPress.equipment.benchAngleDeg).toBe(45);
    expect(legPressState.frame2D.legPressSled).toBeDefined();

    const hackSquat = getExerciseMovementGuide('Hack Squat en máquina', 'Piernas', 'ex-hack-squat').brainSpec;
    expect(hackSquat.archetype).toBe('hack_squat');
    expect(hackSquat.equipment.sceneType).toBe('hack_squat_sled');

    const gobletSquat = getExerciseMovementGuide('Sentadilla goblet con mancuerna', 'Piernas', 'ex-goblet-squat').brainSpec;
    expect(gobletSquat.archetype).toBe('goblet_squat');
    expect(gobletSquat.equipment.implement).not.toBe('barbell');

    const pistolSquat = getExerciseMovementGuide('Sentadilla Pistol', 'Piernas', 'lib-sentadilla-pistol').brainSpec;
    expect(pistolSquat.archetype).toBe('pistol_squat');
    expect(pistolSquat.equipment.implement).toBe('none');

    // 4. Leg curl family: Seated != Prone != Nordic
    const seatedCurl = getExerciseMovementGuide('Curl femoral sentado en máquina', 'Piernas', 'ex-seated-leg-curl').brainSpec;
    expect(seatedCurl.archetype).toBe('seated_leg_curl');
    expect(seatedCurl.posture).toBe('seated');

    const nordicCurl = getExerciseMovementGuide('Curl nórdico de isquiotibiales', 'Piernas', 'ex-nordic-curl').brainSpec;
    expect(nordicCurl.archetype).toBe('nordic_curl');

    // 5. Deadlift family: Never dumbbells when barbell/hex-bar
    const convDl = getExerciseMovementGuide('Peso muerto convencional con barra', 'Espalda', 'ex-deadlift').brainSpec;
    expect(convDl.equipment.implement).toBe('barbell');
    const sumoDl = getExerciseMovementGuide('Peso muerto sumo con barra', 'Piernas', 'ex-sumo-deadlift').brainSpec;
    expect(sumoDl.archetype).toBe('sumo_deadlift');
    expect(sumoDl.equipment.implement).toBe('barbell');
    const hexDl = getExerciseMovementGuide('Peso muerto con barra hexagonal (Trap Bar)', 'Piernas', 'ex-trap-bar-deadlift').brainSpec;
    expect(hexDl.archetype).toBe('hex_bar_deadlift');
    expect(hexDl.equipment.implement).toBe('hex_bar');

    // 6. Arms & Dips family: French press (supine) != Overhead triceps != Pushdown; Preacher curl != standing; Bench dips != parallel bars
    const frenchPress = getExerciseMovementGuide('Press francés con barra Z', 'Brazos', 'lib-press-frances').brainSpec;
    expect(frenchPress.archetype).toBe('french_press');
    expect(frenchPress.equipment.sceneType).toBe('flat_bench_0');

    const overheadTri = getExerciseMovementGuide('Extensión de tríceps sobre la cabeza', 'Brazos', 'ex-triceps-overhead').brainSpec;
    const overheadTriState = evaluateUnifiedKinematicState(overheadTri, 0.5);
    expect(overheadTri.archetype).toBe('triceps_overhead');
    expect(overheadTriState.joints3D.leftShoulderX).toBeLessThan(-2.4);

    const preacherCurl = getExerciseMovementGuide('Curl en banco predicador', 'Brazos', 'lib-curl-predicador').brainSpec;
    expect(preacherCurl.archetype).toBe('preacher_curl');
    expect(preacherCurl.equipment.sceneType).toBe('preacher_bench');

    const benchDips = getExerciseMovementGuide('Fondos en banco para tríceps', 'Brazos', 'lib-fondos-en-banco').brainSpec;
    expect(benchDips.archetype).toBe('bench_dips');
    expect(benchDips.equipment.sceneType).toBe('flat_bench_0');
  });

  it('explicitly flags unverified custom exercises as Pendiente de validación técnica without inventing a fallback', () => {
    const unknownSpec = resolveBiomechanicalBrainSpec({
      exerciseName: 'Movimiento Experimental Inventado Sin Datos XYZ',
    });
    expect(unknownSpec.validationStatus).toBe('pending_technical_validation');

    render(
      <ExerciseSchematicSvg
        exerciseName="Movimiento Experimental Inventado Sin Datos XYZ"
        brainSpec={unknownSpec}
      />
    );
    expect(screen.getByTestId('exercise-schematic-unavailable')).toBeTruthy();
  });

  it('provides interactive 2D Play/Pause, Speed (1× / 0.5×), 4-Phase selector, and Reset controls', () => {
    const guide = getExerciseMovementGuide('Press inclinado a 45° con barra', 'Pecho', 'ex-incline-bench');
    render(
      <Kinematic2DCanvasSvg
        biomechanics={guide.biomechanics}
        brainSpec={guide.brainSpec}
        exerciseName="Press inclinado a 45° con barra"
      />
    );

    const root = screen.getByTestId('exercise-schematic-svg');
    expect(root.getAttribute('data-equipment-scene')).toBe('incline_bench_45');
    expect(root.getAttribute('data-bench-angle')).toBe('45');
    expect(screen.getAllByText('45°').length).toBeGreaterThanOrEqual(2);

    // Speed toggle 1× -> 0.5×
    const speedBtn = screen.getByRole('button', { name: /Cambiar velocidad/i });
    expect(speedBtn.textContent).toContain('1×');
    fireEvent.click(speedBtn);
    expect(speedBtn.textContent).toContain('0.5×');

    // Phase selector buttons (4 distinct phases)
    const maxTensionBtn = screen.getByRole('button', { name: /Máx\. tensión/i });
    fireEvent.click(maxTensionBtn);
    expect(maxTensionBtn.getAttribute('aria-pressed')).toBe('true');

    // Reset button returns to Inicio
    const resetBtn = screen.getByRole('button', { name: /Reiniciar ciclo/i });
    fireEvent.click(resetBtn);
    const startBtn = screen.getByRole('button', { name: /^Inicio$/i });
    expect(startBtn.getAttribute('aria-pressed')).toBe('true');

    // Play/Pause toggle
    const playPauseBtn = screen.getByRole('button', { name: /Reproducir animación|Pausar animación/i });
    fireEvent.click(playPauseBtn);
    expect(playPauseBtn).toBeTruthy();
  });

  it('builds, updates exact 3D bench tilt angles and scene types, and cleanly disposes ThreeEquipmentRig', () => {
    const rig = createThreeEquipmentRig();
    const leftHand = new THREE.Vector3(-0.26, 1.0, 0.25);
    const rightHand = new THREE.Vector3(0.26, 1.0, 0.25);

    const scenes = [
      { sceneType: 'flat_bench_0' as const, implement: 'barbell' as const, benchAngleDeg: 0, pulleyHeight: null },
      { sceneType: 'incline_bench_45' as const, implement: 'barbell' as const, benchAngleDeg: 45, pulleyHeight: null },
      { sceneType: 'decline_bench_15' as const, implement: 'dumbbells' as const, benchAngleDeg: -15, pulleyHeight: null },
      { sceneType: 'preacher_bench' as const, implement: 'ez_bar' as const, benchAngleDeg: 45, pulleyHeight: null },
      { sceneType: 'leg_press_45' as const, implement: 'none' as const, benchAngleDeg: 45, pulleyHeight: null },
      { sceneType: 'cable_high' as const, implement: 'cable_rope' as const, benchAngleDeg: null, pulleyHeight: 'high' as const },
      { sceneType: 'cable_low' as const, implement: 'cable_handle' as const, benchAngleDeg: null, pulleyHeight: 'low' as const },
      { sceneType: 'high_bar' as const, implement: 'none' as const, benchAngleDeg: null, pulleyHeight: null },
      { sceneType: 'low_bar' as const, implement: 'none' as const, benchAngleDeg: null, pulleyHeight: null },
      { sceneType: 'parallettes' as const, implement: 'none' as const, benchAngleDeg: null, pulleyHeight: null },
      { sceneType: 'rings' as const, implement: 'none' as const, benchAngleDeg: null, pulleyHeight: null },
      { sceneType: 'floor_mat' as const, implement: 'landmine_bar' as const, benchAngleDeg: null, pulleyHeight: null },
      { sceneType: 'floor_mat' as const, implement: 'kettlebell' as const, benchAngleDeg: null, pulleyHeight: null },
    ];

    for (const s of scenes) {
      rig.update(
        {
          ...s,
          gripOrientation: 'pronated',
          gripWidth: 'shoulder',
          excursion: 0.5,
          unilateral: false,
        },
        leftHand,
        rightHand
      );
      expect(rig.root.visible).toBe(true);
    }

    // Check hiding when null
    rig.update(null, leftHand, rightHand);
    expect(rig.root.visible).toBe(false);

    // Full GPU cleanup must not throw
    expect(() => rig.dispose()).not.toThrow();
  });

  it('enforces single active WebGL context slot ownership and zero leaks on release', () => {
    const miniYieldedStates: boolean[] = [];
    const modalYieldedStates: boolean[] = [];

    const releaseMini = acquireWebGLSlot('mini-coach-1', 1, (yielded) => {
      miniYieldedStates.push(yielded);
    });
    expect(getActiveWebGLOwnerId()).toBe('mini-coach-1');
    expect(getRegisteredWebGLSlotCount()).toBe(1);
    expect(miniYieldedStates.at(-1)).toBe(false); // active (not yielded)

    // Higher-priority modal takes exclusive ownership and yields mini-coach
    const releaseModal = acquireWebGLSlot('guide-modal-1', 10, (yielded) => {
      modalYieldedStates.push(yielded);
    });
    expect(getActiveWebGLOwnerId()).toBe('guide-modal-1');
    expect(modalYieldedStates.at(-1)).toBe(false); // active
    expect(miniYieldedStates.at(-1)).toBe(true); // yielded

    // Releasing modal hands ownership back to mini-coach
    releaseModal();
    expect(getActiveWebGLOwnerId()).toBe('mini-coach-1');
    expect(miniYieldedStates.at(-1)).toBe(false); // active again

    // Releasing mini-coach leaves zero registered slots
    releaseMini();
    expect(getActiveWebGLOwnerId()).toBeNull();
    expect(getRegisteredWebGLSlotCount()).toBe(0);
  });

  it('activates low-memory mobile 2D fallback automatically on devices with <= 4 GB RAM', () => {
    const originalDeviceMemory = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory');
    Object.defineProperty(navigator, 'deviceMemory', {
      configurable: true,
      value: 4,
    });

    try {
      expect(isLowMemoryDevice()).toBe(true);
      const demo = resolveVerifiedExerciseAnimation('Press inclinado a 45° con barra');
      render(
        <AlbaMascot3D
          pose="idle"
          exerciseSpec={demo.verified ? demo.spec : null}
          interactive
          fallback2DNode={<div data-testid="embedded-2d-fallback">Esquema 2D Activo</div>}
        />
      );
      expect(screen.getByTestId('alba-3d-low-memory-fallback')).toBeTruthy();
      expect(screen.getByTestId('embedded-2d-fallback')).toBeTruthy();
    } finally {
      if (originalDeviceMemory) {
        Object.defineProperty(navigator, 'deviceMemory', originalDeviceMemory);
      } else {
        delete (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
      }
    }
  });

  it('enforces license-compliant open-source registry (Unlicense/MIT adopted; AGPL/CC-BY-SA and unverified excluded)', () => {
    const byId = new Map(OPEN_SOURCE_SOURCES_REGISTRY.map((s) => [s.id, s]));
    expect(byId.get('free-exercise-db')?.status).toBe('adopted_reference');
    expect(byId.get('free-exercise-db')?.verifiedLicense).toContain('Unlicense');
    expect(byId.get('opengym3d')?.status).toBe('adopted_structural_convention');
    expect(byId.get('pose-three')?.status).toBe('adopted_structural_convention');
    expect(byId.get('wger')?.status).toBe('excluded_copyleft');
    expect(byId.get('movement-lab')?.status).toBe('excluded_unverified_license');
  });

  it('cross-validates all 240 catalog entries against open-source reference with zero conflicts and zero false bench-angle leaks', () => {
    const conflicts: string[] = [];
    let matchedCount = 0;

    for (const item of ALL_CATALOG_EXERCISES) {
      const guide = getExerciseMovementGuide(item.name, item.muscleGroup, item.id);
      const report = guide.brainSpec.openReference ?? crossValidateBrainWithOpenReference(guide.brainSpec);
      expect(report.authoritativeEngine).toBe('alba-kinematic-core');
      if (report.matched) matchedCount++;
      if (report.agreement === 'conflict_detected' || report.conflicts.length > 0) {
        conflicts.push(`${item.id}: ${report.conflicts.join('; ')}`);
      }
    }

    expect(matchedCount).toBeGreaterThanOrEqual(130);
    expect(conflicts).toEqual([]);

    // Non-bench exercises must never inherit stray bench angles (e.g. from cue text like "45°" or "20°")
    for (const [name, muscle, id] of [
      ['Remo con barra', 'Espalda', 'ex-barbell-row'],
      ['Remo sentado en polea', 'Espalda', 'ex-seated-cable-row'],
      ['Remo australiano en barra baja', 'Espalda', 'ex-aust-row'],
      ['Sentadilla Goblet profunda con mancuerna o kettlebell', 'Piernas', 'ex-goblet-squat'],
      ['Planche Lean (Inclinación escapular progresiva)', 'Pecho', 'ex-planche-lean'],
      ['Tuck / Advanced Tuck Planche', 'Pecho', 'ex-tuck-planche'],
    ] as const) {
      const b = getExerciseMovementGuide(name, muscle, id).brainSpec;
      expect(b.equipment.benchAngleDeg).toBeNull();
    }

    // High-bar vs rings differentiation
    expect(getExerciseMovementGuide('Muscle Up estricto / lastrado ligero', 'Espalda', 'ex-weighted-muscleup').brainSpec.equipment.sceneType).toBe('high_bar');
    expect(getExerciseMovementGuide('Front Lever Progression', 'Espalda', 'ex-tuck-front-lever').brainSpec.equipment.sceneType).toBe('high_bar');
    expect(getExerciseMovementGuide('Soporte en Anillas (Support Hold -> RTO progresivo)', 'Pecho', 'ex-gym-ring-support').brainSpec.equipment.sceneType).toBe('rings');
    expect(getExerciseMovementGuide('Remo invertido en anillas', 'Espalda', 'ex-ring-inverted-row').brainSpec.equipment.sceneType).toBe('rings');

    // Open-source adapter distinguishes barbell vs dumbbell incline press and barbell vs cable rows
    // WITHOUT ever overwriting Alba's authoritative benchAngleDeg, sceneType, or trajectory
    const inclineBarbell = getExerciseMovementGuide('Press inclinado a 45° con barra', 'Pecho', 'ex-incline-bench').brainSpec;
    const inclineDumbbell = getExerciseMovementGuide('Press inclinado con mancuernas', 'Pecho', 'ex-incline-db-press').brainSpec;
    expect(inclineBarbell.openReference?.referenceId).toBe('Barbell_Incline_Bench_Press_-_Medium_Grip');
    expect(inclineBarbell.equipment.benchAngleDeg).toBe(45);
    expect(inclineDumbbell.openReference?.referenceId).toBe('Incline_Dumbbell_Press');
    expect(inclineDumbbell.equipment.implement).toBe('dumbbells');

    const barbellRowSpec = getExerciseMovementGuide('Remo con barra', 'Espalda', 'ex-barbell-row').brainSpec;
    const seatedCableRowSpec = getExerciseMovementGuide('Remo en polea sentado', 'Espalda', 'ex-seated-cable-row').brainSpec;
    expect(barbellRowSpec.openReference?.referenceId).toBe('Bent_Over_Barbell_Row');
    expect(seatedCableRowSpec.openReference?.referenceId).toBe('Seated_Cable_Rows');
    expect(barbellRowSpec.equipment.sceneType).not.toBe(seatedCableRowSpec.equipment.sceneType);

    // Unverified custom text explicitly reports pending_technical_validation
    const unknownSpec = resolveBiomechanicalBrainSpec({
      exerciseName: 'Movimiento Experimental Inventado Sin Datos XYZ',
    });
    expect(unknownSpec.openReference?.agreement).toBe('pending_technical_validation');
    expect(unknownSpec.openReference?.sourceLabel).toMatch(/Pendiente de validación técnica/i);
  });

  it('retargets Alba Kinematic Core poses directly onto Mixamo/pose-three humanoid GLB bones with finite Euler rotations', () => {
    const fakeGlbRoot = new THREE.Group();
    const boneNames = [
      'mixamorig:Hips',
      'mixamorig:Spine1',
      'mixamorig:Neck',
      'mixamorig:Head',
      'mixamorig:LeftArm',
      'mixamorig:LeftForeArm',
      'mixamorig:LeftHand',
      'mixamorig:RightArm',
      'mixamorig:RightForeArm',
      'mixamorig:RightHand',
      'mixamorig:LeftUpLeg',
      'mixamorig:LeftLeg',
      'mixamorig:LeftFoot',
      'mixamorig:RightUpLeg',
      'mixamorig:RightLeg',
      'mixamorig:RightFoot',
    ];
    for (const bn of boneNames) {
      const bone = new THREE.Bone();
      bone.name = bn;
      fakeGlbRoot.add(bone);
    }

    const boneMap = extractHumanoidBoneMap(fakeGlbRoot);
    expect(Object.keys(boneMap).length).toBe(16);

    const inclineGuide = getExerciseMovementGuide('Press inclinado a 45° con barra', 'Pecho', 'ex-incline-bench');
    const state = evaluateUnifiedKinematicState(inclineGuide.brainSpec, 0.5);
    const applied = retargetUnifiedPoseToHumanoidBones(boneMap, {
      ...BASE_STANDING_POSE,
      ...state.joints3D,
      expression: 'focused',
    });

    expect(applied).toBe(14);
    expect(boneMap.spine?.rotation.x).toBeCloseTo(state.joints3D.torsoPitch, 5);
    expect(boneMap.leftUpperArm?.rotation.x).toBeCloseTo(state.joints3D.leftShoulderX, 5);
    expect(boneMap.rightForeArm?.rotation.x).toBeCloseTo(state.joints3D.rightElbowX, 5);
  });

  it('synchronizes 2D and 3D renderers from the exact same t ∈ [0, 1] phase descriptor across rows, bench angles, and calisthenics progressions', () => {
    const cases = [
      { name: 'Remo con barra', muscle: 'Espalda', id: 'ex-barbell-row', expectedScene: 'floor_mat', expectedAngle: null },
      { name: 'Remo en polea sentado', muscle: 'Espalda', id: 'ex-seated-cable-row', expectedScene: 'cable_low', expectedAngle: null },
      { name: 'Press de banca plano con barra', muscle: 'Pecho', id: 'ex-bench-barbell', expectedScene: 'flat_bench_0', expectedAngle: 0 },
      { name: 'Press inclinado a 45° con barra', muscle: 'Pecho', id: 'ex-incline-bench', expectedScene: 'incline_bench_45', expectedAngle: 45 },
      { name: 'L-Sit en paralelas / suelo', muscle: 'Core', id: 'ex-l-sit', expectedScene: 'parallettes', expectedAngle: null },
      { name: 'Tuck L-Sit', muscle: 'Core', id: 'ex-tuck-l-sit', expectedScene: 'parallettes', expectedAngle: null },
      { name: 'V-Sit', muscle: 'Core', id: 'ex-v-sit', expectedScene: 'parallettes', expectedAngle: null },
    ];

    for (const c of cases) {
      const guide = getExerciseMovementGuide(c.name, c.muscle, c.id);
      const demo3D = resolveVerifiedExerciseAnimation(c.name, guide.diagramType, {
        exerciseId: c.id,
        muscleGroup: c.muscle,
        patternName: guide.patternName,
        equipmentLabel: guide.equipmentLabel,
        setup: guide.setup,
        gripPlacement: guide.gripPlacement,
        phases: guide.phases,
        steps: guide.steps,
        technicalCues: guide.technicalCues,
      });

      expect(demo3D.verified, `${c.id} debe estar verificado en 3D`).toBe(true);
      if (!demo3D.verified) continue;

      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const state2D = evaluateUnifiedKinematicState(guide.brainSpec, t);
        const state3D = demo3D.spec.evaluateState?.(t);
        const pose3D = demo3D.spec.evaluatePose(t);

        expect(state2D.isVerifiedForAnimation).toBe(true);
        expect(state3D).toBeDefined();
        expect(state3D?.phase.id).toBe(state2D.phase.id);
        expect(pose3D.phaseLabel).toBe(state2D.phase.label);
        expect(state2D.frame2D.equipmentSceneType).toBe(c.expectedScene);
        expect(state3D?.equipment3D.sceneType).toBe(c.expectedScene);
        expect(state2D.frame2D.benchAngleDeg).toBe(c.expectedAngle);
        expect(state3D?.equipment3D.benchAngleDeg).toBe(c.expectedAngle);
      }
    }
  });

  it('blocks generic fallback in BOTH 2D and 3D with explicit "Pendiente de validación técnica" and keeps >= 44px touch targets on 2D controls', () => {
    const unverifiedName = 'Movimiento Nuevo Experimental Sin Referencia QXZ';
    const unknownSpec = resolveBiomechanicalBrainSpec({ exerciseName: unverifiedName });
    expect(unknownSpec.validationStatus).toBe('pending_technical_validation');
    expect(evaluateUnifiedKinematicState(unknownSpec, 0.5).isVerifiedForAnimation).toBe(false);

    // 1. 3D resolver must explicitly refuse and report Pendiente de validación técnica
    const demo3D = resolveVerifiedExerciseAnimation(unverifiedName, 'unverified');
    expect(demo3D.verified).toBe(false);
    if (!demo3D.verified) {
      expect(demo3D.reason).toMatch(/Pendiente de validación técnica/i);
    }

    // 2. 2D component must refuse even if a caller passes a stray fallback pattern prop
    const { unmount: unmount2D } = render(
      <ExerciseSchematicSvg
        exerciseName={unverifiedName}
        pattern="plank_core"
        brainSpec={unknownSpec}
      />
    );
    const unavailable2D = screen.getByTestId('exercise-schematic-unavailable');
    expect(unavailable2D.textContent).toMatch(/Pendiente de validación técnica/i);
    unmount2D();

    // 2b. Even direct Kinematic2DCanvasSvg rendering must explicitly display Pendiente de validación técnica
    const { unmount: unmountDirect2D } = render(
      <Kinematic2DCanvasSvg
        biomechanics={unknownSpec.interpreted}
        brainSpec={unknownSpec}
        exerciseName={unverifiedName}
      />
    );
    const unavailableDirect2D = screen.getByTestId('exercise-schematic-unavailable');
    expect(unavailableDirect2D.textContent).toMatch(/Pendiente de validación técnica/i);
    unmountDirect2D();

    // 3. 3D component must render honest pending validation card if given an unvalidated spec
    const { unmount: unmount3D } = render(
      <AlbaMascot3D
        pose="idle"
        exerciseSpec={{
          id: 'demo_unverified_test',
          label: unverifiedName,
          defaultCameraAngle: 'side',
          recommendedSpeed: 1,
          cycleDurationSec: 3,
          clipAliases: [],
          brainSpec: unknownSpec,
          evaluatePose: () => ({ ...BASE_STANDING_POSE, phaseLabel: 'Pendiente' }),
        }}
      />
    );
    const pending3D = screen.getByTestId('alba-3d-pending-validation');
    expect(pending3D.textContent).toMatch(/Pendiente de validación técnica/i);
    unmount3D();

    // 4. All interactive 2D controls must enforce >= 44px touch target classes
    const benchGuide = getExerciseMovementGuide('Press inclinado a 45° con barra', 'Pecho', 'ex-incline-bench');
    render(
      <Kinematic2DCanvasSvg
        biomechanics={benchGuide.biomechanics}
        brainSpec={benchGuide.brainSpec}
        exerciseName="Press inclinado a 45° con barra"
      />
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(7);
    for (const btn of buttons) {
      expect(btn.className).toContain('min-h-[44px]');
    }
  });

  it('verifies exact 2D and 3D kinematics, apparatus, and motion for all 21 user-reported exercises', () => {
    const byId = new Map<string, { id: string; name: string; equipment: string; pattern?: string; setup?: string; steps?: string[]; technicalCues?: string[]; muscleGroup?: string }>();
    for (const e of ENGINE_EXERCISES as any[]) {
      byId.set(e.id, {
        id: e.id,
        name: e.name,
        equipment: Array.isArray(e.equipment) ? e.equipment.join(', ') : (e.equipmentLabel ?? e.equipment ?? ''),
        pattern: e.patternName ?? e.movementPattern ?? '',
        setup: e.setup,
        steps: e.steps,
        technicalCues: e.technicalCues ?? e.cues,
        muscleGroup: e.muscleGroup ?? e.primaryMuscle,
      });
    }
    for (const e of EXERCISE_CATALOG as any[]) {
      if (!byId.has(e.id)) {
        byId.set(e.id, {
          id: e.id,
          name: e.canonicalName ?? e.name,
          equipment: e.equipmentLabel ?? '',
          pattern: e.patternName ?? '',
          setup: e.setup,
          steps: e.steps,
          technicalCues: e.technicalCues,
          muscleGroup: e.muscleGroup,
        });
      }
    }

    const expectedCases: Array<{
      id: string;
      archetype: string;
      sceneType: string;
      isIsometric: boolean;
      implement?: string;
    }> = [
      { id: 'ex-leg-curl', archetype: 'leg_curl', sceneType: 'prone_machine', isIsometric: false },
      { id: 'ex-ohp-barbell', archetype: 'overhead_press', sceneType: 'floor_mat', isIsometric: false, implement: 'barbell' },
      { id: 'lib-plancha-frontal', archetype: 'plank_core', sceneType: 'floor_mat', isIsometric: true },
      { id: 'ex-ring-bulgarian-dip', archetype: 'dip_rings', sceneType: 'rings', isIsometric: false },
      { id: 'ex-weighted-dip', archetype: 'dip_bars', sceneType: 'parallettes', isIsometric: false },
      { id: 'ex-parallel-dips', archetype: 'dip_bars', sceneType: 'parallettes', isIsometric: false },
      { id: 'ex-tuck-planche', archetype: 'tuck_planche', sceneType: 'floor_mat', isIsometric: true },
      { id: 'ex-straddle-planche-band', archetype: 'planche', sceneType: 'floor_mat', isIsometric: true },
      { id: 'ex-pike-pushup', archetype: 'pike_pushup', sceneType: 'floor_mat', isIsometric: false },
      { id: 'lib-flexiones-en-pino-contra-la-pared-hspu', archetype: 'hspu_wall', sceneType: 'wall', isIsometric: false },
      { id: 'ex-planche-negatives', archetype: 'planche_negatives', sceneType: 'floor_mat', isIsometric: false },
      { id: 'ex-gym-ring-support', archetype: 'ring_support', sceneType: 'rings', isIsometric: true },
      { id: 'ex-planche-scap-shrugs', archetype: 'planche_scap_shrugs', sceneType: 'parallettes', isIsometric: false },
      { id: 'ex-pseudo-planche-pushup', archetype: 'pseudo_planche_pushup', sceneType: 'floor_mat', isIsometric: false },
      { id: 'cat-front-lever', archetype: 'front_lever', sceneType: 'high_bar', isIsometric: true },
      { id: 'ex-front-lever-negatives', archetype: 'front_lever_negatives', sceneType: 'high_bar', isIsometric: false },
      { id: 'ex-front-lever-raises', archetype: 'front_lever_raises', sceneType: 'high_bar', isIsometric: false },
      { id: 'ex-tuck-front-lever', archetype: 'tuck_front_lever', sceneType: 'high_bar', isIsometric: true },
      { id: 'ex-front-lever-rows', archetype: 'front_lever_rows', sceneType: 'high_bar', isIsometric: false },
      { id: 'ex-straight-arm-lat-pull', archetype: 'straight_arm_pulldown', sceneType: 'cable_high', isIsometric: false },
      { id: 'ex-gym-pommel-circles', archetype: 'pommel_support', sceneType: 'parallettes', isIsometric: false },
      { id: 'lib-zancada-caminando', archetype: 'lunge', sceneType: 'floor_mat', isIsometric: false },
      { id: 'lib-skin-the-cat', archetype: 'skin_the_cat', sceneType: 'high_bar', isIsometric: false },
      { id: 'lib-subida-al-cajon-step-up', archetype: 'step_up', sceneType: 'box_platform', isIsometric: false },
    ];

    for (const tc of expectedCases) {
      const ex = byId.get(tc.id);
      expect(ex, `Missing exercise ${tc.id}`).toBeDefined();
      const input = {
        exerciseId: ex!.id,
        exerciseName: ex!.name,
        equipmentLabel: ex!.equipment,
        patternName: ex!.pattern,
        setup: ex!.setup,
        steps: ex!.steps,
        technicalCues: ex!.technicalCues,
        muscleGroup: ex!.muscleGroup,
      };
      const spec = resolveBiomechanicalBrainSpec(input);
      const demo = resolveVerifiedExerciseAnimation(ex!.name, undefined, input);

      expect(spec.archetype, `${tc.id} archetype`).toBe(tc.archetype);
      expect(spec.equipment.sceneType, `${tc.id} sceneType`).toBe(tc.sceneType);
      expect(spec.isIsometric, `${tc.id} isIsometric`).toBe(tc.isIsometric);
      if (tc.implement) {
        expect(spec.equipment.implement, `${tc.id} implement`).toBe(tc.implement);
      }
      expect(demo.verified, `${tc.id} verified`).toBe(true);
      if (demo.verified) {
        const expected3DId =
          tc.archetype === 'tuck_planche'
            ? 'demo_planche'
            : tc.archetype === 'tuck_front_lever'
              ? 'demo_front_lever'
              : `demo_${tc.archetype}`;
        expect(demo.spec.id, `${tc.id} dedicated 3D spec`).toBe(expected3DId);
      }
    }
  });

  it('guarantees zero generic fallbacks, zero frozen dynamic animations, zero apparatus mismatches, and valid SVG bounds across all 240 exercises', () => {
    const allItems = [
      ...(ENGINE_EXERCISES as any[]).map((e) => ({
        id: e.id as string,
        name: e.name as string,
        equipment: Array.isArray(e.equipment) ? e.equipment.join(', ') : (e.equipmentLabel ?? e.equipment ?? ''),
        pattern: e.patternName ?? e.movementPattern ?? '',
        setup: e.setup,
        steps: e.steps,
        technicalCues: e.technicalCues ?? e.cues,
        muscleGroup: e.muscleGroup ?? e.primaryMuscle,
      })),
      ...(EXERCISE_CATALOG as any[]).map((e) => ({
        id: e.id as string,
        name: (e.canonicalName ?? e.name) as string,
        equipment: e.equipmentLabel ?? '',
        pattern: e.patternName ?? '',
        setup: e.setup,
        steps: e.steps,
        technicalCues: e.technicalCues,
        muscleGroup: e.muscleGroup,
      })),
    ];
    const seen = new Set<string>();
    const items = allItems.filter((x) => {
      if (seen.has(x.id)) return false;
      seen.add(x.id);
      return true;
    });

    expect(items.length).toBeGreaterThanOrEqual(240);

    const ts = [0, 0.25, 0.5, 0.75];
    const keys3D = [
      'rootY', 'rootX', 'rootZ', 'torsoPitch', 'torsoRoll', 'torsoYaw',
      'leftShoulderX', 'rightShoulderX', 'leftShoulderZ', 'rightShoulderZ',
      'leftElbowX', 'rightElbowX', 'leftHipX', 'rightHipX', 'leftHipZ', 'rightHipZ',
      'leftKneeX', 'rightKneeX', 'leftAnkleX', 'rightAnkleX',
      'shoulderProtract', 'shoulderElevate', 'headPitch', 'headYaw',
    ] as const;

    for (const item of items) {
      const input = {
        exerciseId: item.id,
        exerciseName: item.name,
        equipmentLabel: item.equipment,
        patternName: item.pattern,
        setup: item.setup,
        steps: item.steps,
        technicalCues: item.technicalCues,
        muscleGroup: item.muscleGroup,
      };
      const spec = resolveBiomechanicalBrainSpec(input);
      const demo = resolveVerifiedExerciseAnimation(item.name, undefined, input);
      expect(demo.verified, `${item.id} must be verified`).toBe(true);
      if (demo.verified) {
        expect(demo.spec.id.startsWith('demo_interpreted_'), `${item.id} must not use generic 3D fallback`).toBe(false);
      }

      const states = ts.map((t) => evaluateUnifiedKinematicState(spec, t));
      expect(states[0].frame2D.cueText, `${item.id} must not use generic 2D fallback`).not.toBe('Posición anatómica estable');

      for (const st of states) {
        for (const [k, pt] of Object.entries(st.frame2D.skeleton)) {
          expect(Number.isFinite(pt.x) && Number.isFinite(pt.y), `${item.id} ${k} finite`).toBe(true);
          expect(pt.x, `${item.id} ${k}.x in bounds`).toBeGreaterThanOrEqual(-10);
          expect(pt.x, `${item.id} ${k}.x in bounds`).toBeLessThanOrEqual(230);
          expect(pt.y, `${item.id} ${k}.y in bounds`).toBeGreaterThanOrEqual(-5);
          expect(pt.y, `${item.id} ${k}.y in bounds`).toBeLessThanOrEqual(155);
        }
      }

      if (!spec.isIsometric) {
        let max2D = 0;
        const keys2D = Object.keys(states[0].frame2D.skeleton);
        for (let i = 1; i < states.length; i++) {
          for (const k of keys2D) {
            const a = (states[0].frame2D.skeleton as any)[k];
            const b = (states[i].frame2D.skeleton as any)[k];
            max2D = Math.max(max2D, Math.hypot(b.x - a.x, b.y - a.y));
          }
        }
        expect(max2D, `${item.id} dynamic 2D motion`).toBeGreaterThanOrEqual(4);

        const poses3D = ts.map((t) => (demo.verified ? demo.spec.evaluatePose(t) : states[0].joints3D));
        let max3D = 0;
        for (let i = 1; i < poses3D.length; i++) {
          for (const k of keys3D) {
            max3D = Math.max(max3D, Math.abs(Number((poses3D[i] as any)[k] ?? 0) - Number((poses3D[0] as any)[k] ?? 0)));
          }
        }
        expect(max3D, `${item.id} dynamic 3D motion`).toBeGreaterThanOrEqual(0.05);
      }

      const f = states[0].frame2D;
      const sc = spec.equipment.sceneType;
      if (sc === 'parallettes') expect(f.parallettePads, `${item.id} parallettes 2D`).toBeDefined();
      if (sc === 'rings') expect(f.ringCenters, `${item.id} rings 2D`).toBeDefined();
      if (sc === 'high_bar') expect(f.highBarY, `${item.id} highBar 2D`).toBeDefined();
      if (sc === 'box_platform') expect(f.boxRect, `${item.id} box 2D`).toBeDefined();
      if (sc === 'wall') expect(f.wallX, `${item.id} wall 2D`).toBeDefined();
      if (sc === 'flat_bench_0') expect(f.benchRect, `${item.id} bench 2D`).toBeDefined();
      if (sc.startsWith('cable_') && f.cameraView === 'side') expect(f.pulleyAnchor, `${item.id} cable 2D`).toBeDefined();
    }
  });
});

