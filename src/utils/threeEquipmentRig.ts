import * as THREE from 'three';
import type { UnifiedEquipmentState3D } from './kinematicCore';
import {
  applyEquipmentRules,
  type EquipmentRuleType,
} from '../engine/equipmentRules';
import {
  loadNormalizedGlbApparatus,
  loadNormalizedGlbImplement,
  resolveGlbApparatusForScene,
  resolveGlbImplementForType,
  type GlbEquipmentAssetSpec,
  type GlbImplementAssetSpec,
  type LoadedEquipmentGlbInstance,
} from './exercise3DAssets';

export interface ThreeEquipmentRigOptions {
  enableGlbAssets?: boolean;
  enableShadows?: boolean;
}

export interface ThreeEquipmentRig {
  root: THREE.Group;
  update: (
    state: UnifiedEquipmentState3D | null | undefined,
    leftHandWorld: THREE.Vector3,
    rightHandWorld: THREE.Vector3,
    exerciseName?: string
  ) => void;
  getActiveGlbLabels: () => { apparatusLabel: string | null; implementLabel: string | null };
  dispose: () => void;
}

// Pre-allocated module-scope scratch vectors & quaternions (ZERO GC in animation loop)
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _pulleyPos = new THREE.Vector3();
const _pivotPos = new THREE.Vector3(0, 0.06, 1.38);

/**
 * Builds composite procedural PBR 3D gym equipment synced directly to Layer 2 Kinematic Core
 * (`UnifiedEquipmentState3D`) and live hand world positions, seamlessly upgrading each active
 * apparatus and free weight to its real bundled 3D GLB model on demand.
 */
export function createThreeEquipmentRig(options?: ThreeEquipmentRigOptions): ThreeEquipmentRig {
  const root = new THREE.Group();
  root.name = 'AlbaEquipmentRig3D';

  const enableGlbAssets =
    (options?.enableGlbAssets ?? true) &&
    typeof window !== 'undefined' &&
    typeof fetch === 'function';
  const enableShadows = Boolean(options?.enableShadows);
  let disposed = false;

  const glbApparatusRoot = new THREE.Group();
  glbApparatusRoot.name = 'AlbaGlbApparatusRoot';
  root.add(glbApparatusRoot);

  const glbImplementRoot = new THREE.Group();
  glbImplementRoot.name = 'AlbaGlbImplementRoot';
  root.add(glbImplementRoot);

  const loadedApparatus = new Map<string, LoadedEquipmentGlbInstance & { label: string }>();
  const pendingApparatus = new Set<string>();
  const failedApparatus = new Set<string>();

  interface LoadedImplementSlot {
    primary: THREE.Group;
    secondary?: THREE.Group;
    label: string;
    dispose: () => void;
  }
  const loadedImplements = new Map<string, LoadedImplementSlot>();
  const pendingImplements = new Set<string>();
  const failedImplements = new Set<string>();

  let activeApparatusLabel: string | null = null;
  let activeImplementLabel: string | null = null;

  const ensureApparatusGlb = (spec: GlbEquipmentAssetSpec) => {
    if (
      !enableGlbAssets ||
      disposed ||
      loadedApparatus.has(spec.key) ||
      pendingApparatus.has(spec.key) ||
      failedApparatus.has(spec.key)
    ) {
      return;
    }
    pendingApparatus.add(spec.key);
    void loadNormalizedGlbApparatus(spec, { enableShadows })
      .then((loaded) => {
        pendingApparatus.delete(spec.key);
        if (disposed) {
          loaded.dispose();
          return;
        }
        loaded.group.visible = false;
        glbApparatusRoot.add(loaded.group);
        loadedApparatus.set(spec.key, { ...loaded, label: spec.label });
      })
      .catch(() => {
        pendingApparatus.delete(spec.key);
        failedApparatus.add(spec.key);
      });
  };

  const ensureImplementGlb = (spec: GlbImplementAssetSpec) => {
    if (
      !enableGlbAssets ||
      disposed ||
      loadedImplements.has(spec.key) ||
      pendingImplements.has(spec.key) ||
      failedImplements.has(spec.key)
    ) {
      return;
    }
    pendingImplements.add(spec.key);
    void loadNormalizedGlbImplement(spec, { enableShadows })
      .then((loaded) => {
        pendingImplements.delete(spec.key);
        if (disposed) {
          loaded.dispose();
          return;
        }
        const glbUserType =
          spec.key === 'implement:dumbbells'
            ? 'dumbbell'
            : spec.key === 'implement:barbell' || spec.key === 'implement:ez_bar'
              ? 'barbell'
              : undefined;
        if (glbUserType) {
          loaded.group.userData.type = glbUserType;
        }
        loaded.group.visible = false;
        glbImplementRoot.add(loaded.group);

        let secondary: THREE.Group | undefined;
        if (spec.key === 'implement:dumbbells') {
          secondary = loaded.group.clone(true);
          secondary.userData.type = 'dumbbell';
          secondary.visible = false;
          glbImplementRoot.add(secondary);
        }

        loadedImplements.set(spec.key, {
          primary: loaded.group,
          secondary,
          label: spec.label,
          dispose: () => {
            loaded.dispose();
            secondary?.parent?.remove(secondary);
          },
        });
      })
      .catch(() => {
        pendingImplements.delete(spec.key);
        failedImplements.add(spec.key);
      });
  };

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3f434a,
    metalness: 0.72,
    roughness: 0.32,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f26,
    metalness: 0.08,
    roughness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf04e23,
    metalness: 0.25,
    roughness: 0.35,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    metalness: 0.35,
    roughness: 0.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd4d8df,
    metalness: 0.85,
    roughness: 0.18,
  });
  const woodRingMat = new THREE.MeshStandardMaterial({
    color: 0xc89d6c,
    metalness: 0.05,
    roughness: 0.65,
  });

  // ── 1. ADJUSTABLE BENCH (0°, 30°, 35°, 45°, -15°, 75°) ──
  const benchGroup = new THREE.Group();
  const benchFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 1.15), steelMat);
  benchFrame.position.set(0, 0.36, -0.05);
  benchGroup.add(benchFrame);

  const benchLegF = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.06), steelMat);
  benchLegF.position.set(0, 0.18, 0.44);
  benchGroup.add(benchLegF);
  const benchLegB = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.06), steelMat);
  benchLegB.position.set(0, 0.18, -0.52);
  benchGroup.add(benchLegB);

  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.42), padMat);
  benchSeat.position.set(0, 0.42, 0.28);
  benchGroup.add(benchSeat);

  // Backrest pivots around hip joint line (z = 0.06, y = 0.42)
  const backrestPivot = new THREE.Group();
  backrestPivot.position.set(0, 0.42, 0.06);
  const backrestPad = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.82), padMat);
  backrestPad.position.set(0, 0, -0.41);
  backrestPivot.add(backrestPad);
  const backrestAccent = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 0.82), accentMat);
  backrestAccent.position.set(0, -0.045, -0.41);
  backrestPivot.add(backrestAccent);
  benchGroup.add(backrestPivot);
  benchGroup.visible = false;
  root.add(benchGroup);

  // ── 2. PREACHER (SCOTT) BENCH ──
  const preacherGroup = new THREE.Group();
  const pSeat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.36), padMat);
  pSeat.position.set(0, 0.46, -0.06);
  preacherGroup.add(pSeat);
  const pSeatPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.08), steelMat);
  pSeatPost.position.set(0, 0.23, -0.06);
  preacherGroup.add(pSeatPost);
  const pPadPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.08), steelMat);
  pPadPost.position.set(0, 0.43, 0.36);
  preacherGroup.add(pPadPost);
  const pArmPad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.36), padMat);
  pArmPad.position.set(0, 0.86, 0.34);
  pArmPad.rotation.x = Math.PI / 4; // 45° Scott pad
  preacherGroup.add(pArmPad);
  preacherGroup.visible = false;
  root.add(preacherGroup);

  // ── 3. LEG PRESS 45° / HACK SQUAT SLED ──
  const sledGroup = new THREE.Group();
  const sledBackPad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.86), padMat);
  sledBackPad.position.set(0, 0.62, -0.26);
  sledBackPad.rotation.x = Math.PI / 4; // 45° reclined
  sledGroup.add(sledBackPad);

  const railGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.5, 10);
  const railL = new THREE.Mesh(railGeo, chromeMat);
  railL.position.set(-0.28, 0.96, 0.46);
  railL.rotation.x = Math.PI / 4;
  sledGroup.add(railL);
  const railR = new THREE.Mesh(railGeo, chromeMat);
  railR.position.set(0.28, 0.96, 0.46);
  railR.rotation.x = Math.PI / 4;
  sledGroup.add(railR);

  const sledFootplate = new THREE.Group();
  const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.06), plateMat);
  const plateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.05, 0.07), accentMat);
  plateTrim.position.y = 0.22;
  sledFootplate.add(plateMesh, plateTrim);
  sledFootplate.rotation.x = -Math.PI / 4;
  sledGroup.add(sledFootplate);
  sledGroup.visible = false;
  root.add(sledGroup);

  // ── 4. SEATED / PRONE MACHINE BASE ──
  const machineGroup = new THREE.Group();
  const mSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.46), padMat);
  mSeat.position.set(0, 0.48, 0.02);
  machineGroup.add(mSeat);
  const mPost = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.48, 0.10), steelMat);
  mPost.position.set(0, 0.24, 0.02);
  machineGroup.add(mPost);
  const mStack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.35, 0.28), plateMat);
  mStack.position.set(0, 0.68, -0.68);
  machineGroup.add(mStack);
  machineGroup.visible = false;
  root.add(machineGroup);

  // ── 5. CABLE TOWER + PULLEY + DYNAMIC CABLE ──
  const cableGroup = new THREE.Group();
  const cableColumn = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.25, 0.14), steelMat);
  cableColumn.position.set(0, 1.125, 1.18);
  cableGroup.add(cableColumn);
  const cableStack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.22), plateMat);
  cableStack.position.set(0, 0.45, 1.28);
  cableGroup.add(cableStack);
  const pulleyWheel = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 8, 18), accentMat);
  pulleyWheel.rotation.y = Math.PI / 2;
  cableGroup.add(pulleyWheel);
  const cableLine = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 8), accentMat);
  cableGroup.add(cableLine);
  cableGroup.visible = false;
  root.add(cableGroup);

  // ── 6. HIGH BAR & LOW BAR ──
  const barRigGroup = new THREE.Group();
  const uprightGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.24, 10);
  const upL = new THREE.Mesh(uprightGeo, steelMat);
  upL.position.set(-0.78, 1.12, 0);
  const upR = new THREE.Mesh(uprightGeo, steelMat);
  upR.position.set(0.78, 1.12, 0);
  const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.62, 12), chromeMat);
  crossBar.rotation.z = Math.PI / 2;
  crossBar.position.set(0, 2.18, 0);
  barRigGroup.add(upL, upR, crossBar);
  barRigGroup.visible = false;
  root.add(barRigGroup);

  // ── 7. PARALLEL BARS / PARALLETTES ──
  const parallelGroup = new THREE.Group();
  const railBarGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.92, 10);
  const pRailL = new THREE.Mesh(railBarGeo, steelMat);
  pRailL.rotation.x = Math.PI / 2;
  pRailL.position.set(-0.34, 0.92, 0);
  const pRailR = new THREE.Mesh(railBarGeo, steelMat);
  pRailR.rotation.x = Math.PI / 2;
  pRailR.position.set(0.34, 0.92, 0);
  const pLegGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.92, 8);
  [
    [-0.34, -0.38],
    [-0.34, 0.38],
    [0.34, -0.38],
    [0.34, 0.38],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(pLegGeo, steelMat);
    leg.position.set(lx, 0.46, lz);
    parallelGroup.add(leg);
  });
  parallelGroup.add(pRailL, pRailR);
  parallelGroup.visible = false;
  root.add(parallelGroup);

  // ── 8. GYMNASTICS RINGS ──
  const ringsGroup = new THREE.Group();
  const strapGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.4, 8);
  const ringGeo = new THREE.TorusGeometry(0.09, 0.018, 10, 22);
  const ringL = new THREE.Mesh(ringGeo, woodRingMat);
  const ringR = new THREE.Mesh(ringGeo, woodRingMat);
  const strapL = new THREE.Mesh(strapGeo, steelMat);
  const strapR = new THREE.Mesh(strapGeo, steelMat);
  ringsGroup.add(ringL, ringR, strapL, strapR);
  ringsGroup.visible = false;
  root.add(ringsGroup);

  // ── 9. PLYO BOX / PLATFORM ──
  const boxGroup = new THREE.Group();
  const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.56), padMat);
  boxMesh.position.set(0, 0.18, 0);
  const boxTrim = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.04, 0.58), accentMat);
  boxTrim.position.set(0, 0.35, 0);
  boxGroup.add(boxMesh, boxTrim);
  boxGroup.visible = false;
  root.add(boxGroup);

  // ── 10. HAND IMPLEMENTS: BARBELL / DUMBBELLS / KETTLEBELL / LANDMINE ──
  const barbellGroup = new THREE.Group();
  barbellGroup.userData.type = 'barbell';
  const barShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.56, 12), chromeMat);
  barShaft.rotation.z = Math.PI / 2;
  barbellGroup.add(barShaft);
  const bumperGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.055, 20);
  bumperGeo.rotateZ(Math.PI / 2);
  const plateL = new THREE.Mesh(bumperGeo, plateMat);
  plateL.position.x = -0.62;
  const plateR = new THREE.Mesh(bumperGeo, plateMat);
  plateR.position.x = 0.62;
  const rimGeo = new THREE.TorusGeometry(0.16, 0.014, 8, 20);
  rimGeo.rotateY(Math.PI / 2);
  const rimL = new THREE.Mesh(rimGeo, accentMat);
  rimL.position.x = -0.62;
  const rimR = new THREE.Mesh(rimGeo, accentMat);
  rimR.position.x = 0.62;
  barbellGroup.add(plateL, plateR, rimL, rimR);
  barbellGroup.visible = false;
  root.add(barbellGroup);

  const makeDumbbell = () => {
    const g = new THREE.Group();
    g.userData.type = 'dumbbell';
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 10), chromeMat);
    handle.rotation.z = Math.PI / 2;
    const wGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.065, 6);
    wGeo.rotateZ(Math.PI / 2);
    const wL = new THREE.Mesh(wGeo, plateMat);
    wL.position.x = -0.095;
    const wR = new THREE.Mesh(wGeo, plateMat);
    wR.position.x = 0.095;
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.008, 6, 12), accentMat);
    stripe.rotation.y = Math.PI / 2;
    stripe.position.x = -0.095;
    g.add(handle, wL, wR, stripe);
    return g;
  };
  const dbLeft = makeDumbbell();
  const dbRight = makeDumbbell();
  dbLeft.visible = false;
  dbRight.visible = false;
  root.add(dbLeft, dbRight);

  const kbGroup = new THREE.Group();
  const kbBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), plateMat);
  kbBody.position.y = -0.10;
  const kbHandle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 16), accentMat);
  kbGroup.add(kbBody, kbHandle);
  kbGroup.visible = false;
  root.add(kbGroup);

  const landmineGroup = new THREE.Group();
  const lmBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 12), steelMat);
  lmBase.position.copy(_pivotPos);
  const lmShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 10), chromeMat);
  const lmPlate = new THREE.Mesh(bumperGeo, accentMat);
  landmineGroup.add(lmBase, lmShaft, lmPlate);
  landmineGroup.visible = false;
  root.add(landmineGroup);

  function hideAll(): void {
    benchGroup.visible = false;
    preacherGroup.visible = false;
    sledGroup.visible = false;
    machineGroup.visible = false;
    cableGroup.visible = false;
    cableColumn.visible = true;
    cableStack.visible = true;
    barRigGroup.visible = false;
    parallelGroup.visible = false;
    ringsGroup.visible = false;
    boxGroup.visible = false;
    barbellGroup.visible = false;
    dbLeft.visible = false;
    dbRight.visible = false;
    kbGroup.visible = false;
    landmineGroup.visible = false;

    loadedApparatus.forEach((item) => {
      item.group.visible = false;
    });
    loadedImplements.forEach((slot) => {
      slot.primary.visible = false;
      if (slot.secondary) slot.secondary.visible = false;
    });
    activeApparatusLabel = null;
    activeImplementLabel = null;
  }

  function update(
    state: UnifiedEquipmentState3D | null | undefined,
    leftHandWorld: THREE.Vector3,
    rightHandWorld: THREE.Vector3,
    exerciseName?: string
  ): void {
    hideAll();
    if (!state) {
      root.visible = false;
      return;
    }
    root.visible = true;

    // 1. Check for real bundled 3D GLB apparatus for this sceneType
    const glbAppSpec = resolveGlbApparatusForScene(state.sceneType, exerciseName);
    let usingGlbApparatus = false;
    if (glbAppSpec) {
      ensureApparatusGlb(glbAppSpec);
      const loaded = loadedApparatus.get(glbAppSpec.key);
      if (loaded) {
        loaded.group.visible = true;
        usingGlbApparatus = true;
        activeApparatusLabel = loaded.label;

        if (loaded.animatedParts.length > 0) {
          const push = 1 - state.excursion;
          for (const part of loaded.animatedParts) {
            part.object.position
              .copy(part.basePosition)
              .addScaledVector(part.localTravelDelta, push);
          }
        }
      }
    }

    // 1b. Procedural apparatus fallback (and live dynamic cable line for pulley stations)
    switch (state.sceneType) {
      case 'flat_bench_0':
      case 'incline_bench_30':
      case 'incline_bench_45':
      case 'decline_bench_15': {
        if (!usingGlbApparatus) {
          benchGroup.visible = true;
          const deg = state.benchAngleDeg ?? 0;
          backrestPivot.rotation.x = (deg * Math.PI) / 180;
        }
        break;
      }
      case 'preacher_bench': {
        if (!usingGlbApparatus) {
          preacherGroup.visible = true;
        }
        break;
      }
      case 'leg_press_45':
      case 'hack_squat_sled': {
        if (!usingGlbApparatus) {
          sledGroup.visible = true;
          const push = 1 - state.excursion;
          sledFootplate.position.set(0, 0.68 + push * 0.44, 0.34 + push * 0.44);
        }
        break;
      }
      case 'seated_machine':
      case 'prone_machine': {
        if (!usingGlbApparatus) {
          machineGroup.visible = true;
          mSeat.scale.z = state.sceneType === 'prone_machine' ? 2.1 : 1;
        }
        break;
      }
      case 'cable_high':
      case 'cable_mid':
      case 'cable_low': {
        // Always keep live moving cable + pulley wheel synced to hands; hide boxy column when 3D GLB station is loaded
        cableGroup.visible = true;
        cableColumn.visible = !usingGlbApparatus;
        cableStack.visible = !usingGlbApparatus;
        const py = state.pulleyHeight === 'high' ? 2.02 : state.pulleyHeight === 'low' ? 0.34 : 1.12;
        _pulleyPos.set(0, py, 1.05);
        pulleyWheel.position.copy(_pulleyPos);
        _mid.addVectors(leftHandWorld, rightHandWorld).multiplyScalar(0.5);
        _dir.subVectors(_mid, _pulleyPos);
        const len = Math.max(0.05, _dir.length());
        cableLine.scale.set(1, len, 1);
        cableLine.position.addVectors(_pulleyPos, _mid).multiplyScalar(0.5);
        _dir.normalize();
        _quat.setFromUnitVectors(_up, _dir);
        cableLine.quaternion.copy(_quat);
        break;
      }
      case 'high_bar':
      case 'low_bar': {
        if (!usingGlbApparatus) {
          barRigGroup.visible = true;
          const barY = state.sceneType === 'low_bar' ? 0.96 : 2.16;
          crossBar.position.y = barY;
        }
        break;
      }
      case 'parallettes': {
        if (!usingGlbApparatus) {
          parallelGroup.visible = true;
        }
        break;
      }
      case 'rings': {
        ringsGroup.visible = true;
        ringL.position.copy(leftHandWorld);
        ringR.position.copy(rightHandWorld);
        strapL.position.set(leftHandWorld.x, leftHandWorld.y + 0.72, leftHandWorld.z);
        strapR.position.set(rightHandWorld.x, rightHandWorld.y + 0.72, rightHandWorld.z);
        break;
      }
      case 'box_platform': {
        boxGroup.visible = true;
        break;
      }
      default:
        break;
    }

    // 2. Hand-held implement synced directly to mascot hand world coordinates (real GLB when loaded)
    const glbImplSpec = resolveGlbImplementForType(state.implement);
    let loadedImpl: LoadedImplementSlot | undefined;
    if (glbImplSpec) {
      ensureImplementGlb(glbImplSpec);
      loadedImpl = loadedImplements.get(glbImplSpec.key);
    }

    switch (state.implement) {
      case 'barbell':
      case 'ez_bar':
      case 'hex_bar': {
        _mid.addVectors(leftHandWorld, rightHandWorld).multiplyScalar(0.5);
        if (loadedImpl) {
          loadedImpl.primary.visible = true;
          loadedImpl.primary.position.copy(_mid);
          activeImplementLabel = loadedImpl.label;
        } else {
          barbellGroup.visible = true;
          barbellGroup.position.copy(_mid);
          barbellGroup.scale.set(state.implement === 'ez_bar' ? 0.78 : 1, 1, 1);
        }
        break;
      }
      case 'dumbbells': {
        if (loadedImpl) {
          activeImplementLabel = loadedImpl.label;
          if (state.unilateral) {
            loadedImpl.primary.visible = true;
            loadedImpl.primary.position.copy(rightHandWorld);
          } else {
            loadedImpl.primary.visible = true;
            loadedImpl.primary.position.copy(rightHandWorld);
            if (loadedImpl.secondary) {
              loadedImpl.secondary.visible = true;
              loadedImpl.secondary.position.copy(leftHandWorld);
            }
          }
        } else if (state.unilateral) {
          dbRight.visible = true;
          dbRight.position.copy(rightHandWorld);
        } else {
          dbLeft.visible = true;
          dbRight.visible = true;
          dbLeft.position.copy(leftHandWorld);
          dbRight.position.copy(rightHandWorld);
        }
        break;
      }
      case 'kettlebell':
      case 'med_ball': {
        kbGroup.visible = true;
        _mid.addVectors(leftHandWorld, rightHandWorld).multiplyScalar(0.5);
        kbGroup.position.copy(_mid);
        kbHandle.visible = state.implement === 'kettlebell';
        break;
      }
      case 'landmine_bar': {
        landmineGroup.visible = true;
        _mid.copy(rightHandWorld);
        _dir.subVectors(_mid, _pivotPos);
        const len = Math.max(0.2, _dir.length());
        lmShaft.scale.set(1, len, 1);
        lmShaft.position.addVectors(_pivotPos, _mid).multiplyScalar(0.5);
        _dir.normalize();
        _quat.setFromUnitVectors(_up, _dir);
        lmShaft.quaternion.copy(_quat);
        lmPlate.position.copy(_mid);
        lmPlate.quaternion.copy(_quat);
        break;
      }
      default:
        break;
    }

    // 3. Enforce strict barbell/dumbbell visibility rules on loaded apparatus sub-nodes
    const ruleEquipmentType: EquipmentRuleType =
      state.implement === 'dumbbells'
        ? 'dumbbell'
        : state.implement === 'barbell' ||
            state.implement === 'ez_bar' ||
            state.implement === 'hex_bar'
          ? 'barbell'
          : state.sceneType === 'floor_mat' || state.implement === 'none'
            ? 'bodyweight'
            : 'machine';
    applyEquipmentRules(glbApparatusRoot, ruleEquipmentType);
  }

  function dispose(): void {
    disposed = true;
    loadedApparatus.forEach((item) => item.dispose());
    loadedApparatus.clear();
    loadedImplements.forEach((slot) => slot.dispose());
    loadedImplements.clear();
    pendingApparatus.clear();
    pendingImplements.clear();

    // Dispose procedural geometries/materials (excluding detached GLB nodes)
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj === glbApparatusRoot || obj === glbImplementRoot) return;
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        mesh.geometry.dispose();
        disposedGeos.add(mesh.geometry);
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });
  }

  return {
    root,
    update,
    getActiveGlbLabels: () => ({
      apparatusLabel: activeApparatusLabel,
      implementLabel: activeImplementLabel,
    }),
    dispose,
  };
}

