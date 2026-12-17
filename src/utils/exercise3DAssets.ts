import * as THREE from 'three';
import type { EquipmentImplementType, EquipmentSceneType } from './biomechanicalBrain';
import type { MuscleRegionId } from './routineBuilderUtils';

export type Exercise3DModelId =
  | 'anatomyBasemesh'
  | 'gymEquipmentPack'
  | 'gymWeightsPack'
  | 'legExtensionMachine'
  | 'legPressMachine'
  | 'calisthenicsRig'
  | 'trainingStation';

export interface Exercise3DModelEntry {
  id: Exercise3DModelId;
  label: string;
  category: 'anatomy' | 'equipment' | 'weights' | 'calisthenics';
  url: string;
  sizeMb: number;
}

/**
 * Canonical catalog of bundled 3D GLB assets for Alba Fitness exercise visualization.
 * Optimized for fast mobile delivery and compact production builds.
 */
export const EXERCISE_3D_MODELS: Record<Exercise3DModelId, Exercise3DModelEntry> = {
  anatomyBasemesh: {
    id: 'anatomyBasemesh',
    label: 'Anatomía humana 3D',
    category: 'anatomy',
    url: '/models/exercises/anatomy-basemesh-male.glb',
    sizeMb: 1.66,
  },
  gymEquipmentPack: {
    id: 'gymEquipmentPack',
    label: 'Pack de maquinaria de gimnasio',
    category: 'equipment',
    url: '/models/exercises/gym-equipment-pack.glb',
    sizeMb: 1.08,
  },
  gymWeightsPack: {
    id: 'gymWeightsPack',
    label: 'Mancuernas hexagonales, barras y discos',
    category: 'weights',
    url: '/models/exercises/gym-weights-pack.glb',
    sizeMb: 0.75,
  },
  legExtensionMachine: {
    id: 'legExtensionMachine',
    label: 'Máquina de extensión / curl femoral',
    category: 'equipment',
    url: '/models/exercises/leg-extension-machine.glb',
    sizeMb: 0.62,
  },
  legPressMachine: {
    id: 'legPressMachine',
    label: 'Prensa de piernas 45°',
    category: 'equipment',
    url: '/models/exercises/leg-press-machine.glb',
    sizeMb: 0.68,
  },
  calisthenicsRig: {
    id: 'calisthenicsRig',
    label: 'Estructura de calistenia y barras',
    category: 'calisthenics',
    url: '/models/exercises/calisthenics-rig.glb',
    sizeMb: 0.19,
  },
  trainingStation: {
    id: 'trainingStation',
    label: 'Estación multipolea y dominadas',
    category: 'equipment',
    url: '/models/exercises/training-station.glb',
    sizeMb: 0.92,
  },
};

export interface GlbEquipmentAssetSpec {
  key: string;
  modelId: Exercise3DModelId;
  url: string;
  /** Optional named sub-node inside a multi-machine GLB pack */
  nodeName?: string;
  label: string;
  /** Uniform target height in meters (anchored at bottom-center y = 0) */
  targetHeightMeters?: number;
  /** Optional uniform target max bounding-box dimension in meters */
  targetMaxDimMeters?: number;
  /** Yaw rotation in radians so the apparatus faces +Z aligned with Alba's rig */
  rotationY: number;
  /** Fine world-space offset [x, y, z] in meters after grounding at (0, 0, 0) */
  offset: [number, number, number];
  /** Named movable sub-nodes animated with exercise excursion (e.g., leg press sled) */
  animatedSubNodes?: string[];
  /** Local excursion travel vector [dx, dy, dz] applied in normalized space */
  sledTravelVector?: [number, number, number];
}

export interface GlbImplementAssetSpec {
  key: string;
  modelId: Exercise3DModelId;
  url: string;
  nodeName: string;
  /** Optional plate node cloned onto left/right sleeves of barbells */
  plateNodeName?: string;
  label: string;
  /** Target span along X axis (meters) after rotation */
  targetLengthMeters: number;
  /** Yaw rotation so grip axis runs along X between left and right hands */
  rotationY: number;
}

export interface NormalizedPlacementOptions {
  targetHeightMeters?: number;
  targetMaxDimMeters?: number;
  targetWidthMeters?: number;
  anchorMode: 'ground' | 'center';
  rotationY?: number;
  offset?: [number, number, number];
}

export interface AnatomyMuscleSpot3D {
  /** Normalized coordinates [x, y, z] on the 1.62m grounded anatomy basemesh facing +Z */
  positions: Array<[number, number, number]>;
  /** Ellipsoid radii [rx, ry, rz] in meters */
  radius: [number, number, number];
}

/**
 * Calibrated 3D anatomical highlight anchors for `anatomy-basemesh-male.glb`
 * normalized to height = 1.62m, grounded at y = 0, centered on X/Z, facing +Z.
 */
export const ANATOMY_MUSCLE_SPOTS_3D: Record<MuscleRegionId, AnatomyMuscleSpot3D> = {
  pecho: {
    positions: [
      [-0.085, 1.22, 0.085],
      [0.085, 1.22, 0.085],
    ],
    radius: [0.085, 0.068, 0.045],
  },
  hombros: {
    positions: [
      [-0.185, 1.29, 0.01],
      [0.185, 1.29, 0.01],
    ],
    radius: [0.062, 0.062, 0.058],
  },
  biceps: {
    positions: [
      [-0.225, 1.12, 0.032],
      [0.225, 1.12, 0.032],
    ],
    radius: [0.042, 0.078, 0.042],
  },
  triceps: {
    positions: [
      [-0.225, 1.12, -0.042],
      [0.225, 1.12, -0.042],
    ],
    radius: [0.042, 0.078, 0.042],
  },
  antebrazo: {
    positions: [
      [-0.255, 0.93, 0.02],
      [0.255, 0.93, 0.02],
    ],
    radius: [0.036, 0.085, 0.036],
  },
  abdomen: {
    positions: [
      [0, 1.03, 0.092],
      [0, 0.93, 0.086],
    ],
    radius: [0.068, 0.072, 0.038],
  },
  oblicuos: {
    positions: [
      [-0.105, 0.99, 0.035],
      [0.105, 0.99, 0.035],
    ],
    radius: [0.042, 0.082, 0.052],
  },
  dorsal: {
    positions: [
      [-0.115, 1.16, -0.088],
      [0.115, 1.16, -0.088],
    ],
    radius: [0.078, 0.115, 0.046],
  },
  trapecio: {
    positions: [
      [-0.07, 1.35, -0.06],
      [0.07, 1.35, -0.06],
    ],
    radius: [0.068, 0.062, 0.048],
  },
  lumbar: {
    positions: [[0, 0.97, -0.082]],
    radius: [0.082, 0.072, 0.042],
  },
  gluteo: {
    positions: [
      [-0.075, 0.82, -0.095],
      [0.075, 0.82, -0.095],
    ],
    radius: [0.078, 0.085, 0.058],
  },
  cuadriceps: {
    positions: [
      [-0.085, 0.62, 0.068],
      [0.085, 0.62, 0.068],
    ],
    radius: [0.064, 0.145, 0.062],
  },
  isquios: {
    positions: [
      [-0.085, 0.61, -0.072],
      [0.085, 0.61, -0.072],
    ],
    radius: [0.058, 0.135, 0.054],
  },
  aductores: {
    positions: [
      [-0.045, 0.67, 0.015],
      [0.045, 0.67, 0.015],
    ],
    radius: [0.038, 0.11, 0.048],
  },
  gemelos: {
    positions: [
      [-0.082, 0.27, -0.055],
      [0.082, 0.27, -0.055],
    ],
    radius: [0.046, 0.105, 0.046],
  },
};

function normalizeSearchText(value?: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Resolves the real 3D GLB gym apparatus & calibrated spatial placement for a given
 * biomechanical sceneType and exercise name.
 */
export function resolveGlbApparatusForScene(
  sceneType: EquipmentSceneType,
  exerciseName?: string
): GlbEquipmentAssetSpec | null {
  const name = normalizeSearchText(exerciseName);

  switch (sceneType) {
    case 'flat_bench_0':
      if (name.includes('remo') || name.includes('row')) {
        return {
          key: 'apparatus:row_bench_side',
          modelId: 'gymEquipmentPack',
          url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
          nodeName: 'Bench_press_0',
          label: 'Banco de apoyo para remo 3D',
          targetHeightMeters: 1.04,
          rotationY: 0,
          offset: [0.46, 0, 0.14],
        };
      }
      return {
        key: 'apparatus:flat_bench_0',
        modelId: 'gymEquipmentPack',
        url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
        nodeName: 'Bench_press_0',
        label: 'Banco plano 3D',
        targetHeightMeters: 1.08,
        rotationY: 0,
        offset: [0, 0, -0.06],
      };

    case 'incline_bench_30':
    case 'incline_bench_45':
      return {
        key: `apparatus:${sceneType}`,
        modelId: 'gymEquipmentPack',
        url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
        nodeName: 'Bench_press-up_2',
        label: 'Banco inclinado 3D',
        targetHeightMeters: 1.22,
        rotationY: 0,
        offset: [0, 0, -0.08],
      };

    case 'decline_bench_15':
      return {
        key: 'apparatus:decline_bench_15',
        modelId: 'gymEquipmentPack',
        url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
        nodeName: 'Bench_press-dn_5',
        label: 'Banco declinado 3D',
        targetHeightMeters: 1.18,
        rotationY: 0,
        offset: [0, 0, -0.08],
      };

    case 'preacher_bench':
      return {
        key: 'apparatus:preacher_bench',
        modelId: 'gymEquipmentPack',
        url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
        nodeName: 'Arc_Bench_8',
        label: 'Banco Scott / curvo 3D',
        targetHeightMeters: 0.94,
        rotationY: Math.PI / 2,
        offset: [0, 0, 0.12],
      };

    case 'leg_press_45':
    case 'hack_squat_sled':
      return {
        key: `apparatus:${sceneType}`,
        modelId: 'legPressMachine',
        url: EXERCISE_3D_MODELS.legPressMachine.url,
        label: 'Prensa de piernas 45° 3D',
        targetHeightMeters: 1.48,
        rotationY: -Math.PI / 2,
        offset: [0, 0, 0.26],
        animatedSubNodes: ['Foot_Place', 'Bar_XL', 'Bars_Large', 'Bar_Medium', 'Bar_Small'],
        sledTravelVector: [0, 0.3, 0.3],
      };

    case 'seated_machine': {
      if (
        name.includes('extension de cuadriceps') ||
        name.includes('extensión') ||
        name.includes('leg extension') ||
        name.includes('cuadriceps en maquina') ||
        name.includes('curl femoral') ||
        name.includes('leg curl')
      ) {
        return {
          key: 'apparatus:leg_extension',
          modelId: 'legExtensionMachine',
          url: EXERCISE_3D_MODELS.legExtensionMachine.url,
          label: 'Máquina extensión de piernas 3D',
          targetHeightMeters: 1.48,
          rotationY: Math.PI / 2,
          offset: [0, 0, 0.04],
        };
      }
      if (
        name.includes('pec') ||
        name.includes('peck') ||
        name.includes('mariposa') ||
        name.includes('apertura') ||
        name.includes('fly') ||
        name.includes('contractora')
      ) {
        return {
          key: 'apparatus:butterfly',
          modelId: 'gymEquipmentPack',
          url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
          nodeName: 'Butterfly_4',
          label: 'Máquina pec-deck 3D',
          targetHeightMeters: 1.72,
          rotationY: 0,
          offset: [0, 0, -0.1],
        };
      }
      if (
        name.includes('dorsal') ||
        name.includes('jalon') ||
        name.includes('lat') ||
        name.includes('remo') ||
        name.includes('pullover')
      ) {
        return {
          key: 'apparatus:armpit_lat',
          modelId: 'gymEquipmentPack',
          url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
          nodeName: 'Armpit_3',
          label: 'Máquina de tracción dorsal 3D',
          targetHeightMeters: 1.78,
          rotationY: 0,
          offset: [0, 0, -0.12],
        };
      }
      return {
        key: 'apparatus:shoulder_machine',
        modelId: 'gymEquipmentPack',
        url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
        nodeName: 'Shoulder_6',
        label: 'Máquina de press guiado 3D',
        targetHeightMeters: 1.62,
        rotationY: 0,
        offset: [0, 0, -0.1],
      };
    }

    case 'prone_machine': {
      if (name.includes('femoral') || name.includes('leg curl') || name.includes('isquio')) {
        return {
          key: 'apparatus:leg_extension_prone',
          modelId: 'legExtensionMachine',
          url: EXERCISE_3D_MODELS.legExtensionMachine.url,
          label: 'Máquina femoral 3D',
          targetHeightMeters: 1.42,
          rotationY: Math.PI / 2,
          offset: [0, 0, 0.05],
        };
      }
      return {
        key: 'apparatus:prone_arc_bench',
        modelId: 'gymEquipmentPack',
        url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
        nodeName: 'Arc_Bench_8',
        label: 'Banco máquina prono 3D',
        targetHeightMeters: 0.92,
        rotationY: Math.PI / 2,
        offset: [0, 0, 0.04],
      };
    }

    case 'cable_high':
    case 'cable_mid':
    case 'cable_low':
      return {
        key: `apparatus:${sceneType}`,
        modelId: 'trainingStation',
        url: EXERCISE_3D_MODELS.trainingStation.url,
        label: 'Estación de poleas 3D',
        targetHeightMeters: 2.18,
        rotationY: 0,
        offset: [0, 0, 1.05],
      };

    case 'high_bar':
      return {
        key: 'apparatus:high_bar',
        modelId: 'calisthenicsRig',
        url: EXERCISE_3D_MODELS.calisthenicsRig.url,
        nodeName: 'calistenia_3',
        label: 'Barra de dominadas 3D',
        targetHeightMeters: 2.22,
        rotationY: 0,
        offset: [0, 0, 0],
      };

    case 'low_bar':
      return {
        key: 'apparatus:low_bar',
        modelId: 'calisthenicsRig',
        url: EXERCISE_3D_MODELS.calisthenicsRig.url,
        nodeName: 'calistenia_2',
        label: 'Barra baja de calistenia 3D',
        targetHeightMeters: 1.02,
        rotationY: 0,
        offset: [0, 0, 0],
      };

    case 'parallettes':
      return {
        key: 'apparatus:parallettes',
        modelId: 'gymEquipmentPack',
        url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
        nodeName: 'Parallel_7',
        label: 'Barras paralelas 3D',
        targetHeightMeters: 1.24,
        rotationY: 0,
        offset: [0, 0, 0],
      };

    case 'ergometer':
      return {
        key: 'apparatus:ergometer',
        modelId: 'gymEquipmentPack',
        url: EXERCISE_3D_MODELS.gymEquipmentPack.url,
        nodeName: 'Treadmill_1',
        label: 'Estación cardiovascular 3D',
        targetHeightMeters: 1.32,
        rotationY: Math.PI / 2,
        offset: [0, 0, 0.08],
      };

    default:
      return null;
  }
}

/**
 * Resolves the real 3D GLB hand-held weight implement (hex dumbbell, Olympic barbell, EZ bar).
 * Uses the lightweight 0.75 MB `gym-weights-pack.glb` so weights load almost instantaneously.
 */
export function resolveGlbImplementForType(
  implement: EquipmentImplementType
): GlbImplementAssetSpec | null {
  switch (implement) {
    case 'dumbbells':
      return {
        key: 'implement:dumbbells',
        modelId: 'gymWeightsPack',
        url: EXERCISE_3D_MODELS.gymWeightsPack.url,
        nodeName: 'Bases1_D_12_5_Handle2',
        label: 'Mancuerna hexagonal 3D',
        targetLengthMeters: 0.32,
        rotationY: Math.PI / 2,
      };
    case 'barbell':
    case 'hex_bar':
      return {
        key: `implement:${implement}`,
        modelId: 'gymWeightsPack',
        url: EXERCISE_3D_MODELS.gymWeightsPack.url,
        nodeName: 'Barbell5Ft',
        plateNodeName: 'pCylinder5',
        label: 'Barra olímpica con discos 3D',
        targetLengthMeters: 1.56,
        rotationY: Math.PI / 2,
      };
    case 'ez_bar':
      return {
        key: 'implement:ez_bar',
        modelId: 'gymWeightsPack',
        url: EXERCISE_3D_MODELS.gymWeightsPack.url,
        nodeName: 'Curve_Barbell4Ft',
        plateNodeName: 'pCylinder4',
        label: 'Barra Z olímpica 3D',
        targetLengthMeters: 1.22,
        rotationY: Math.PI / 2,
      };
    default:
      return null;
  }
}

/**
 * Normalizes any Three.js Object3D (including Sketchfab exports with arbitrary cm/m scales,
 * far-away world offsets, and inverted Z-facing) into a cleanly anchored wrapper `THREE.Group`:
 * - `anchorMode: 'ground'`: centered on X/Z with bottom resting flush at `y = 0`
 * - `anchorMode: 'center'`: centered on X/Y/Z at `(0, 0, 0)` (ideal for hand-held weights)
 */
export function normalizeGlbObjectToBounds(
  source: THREE.Object3D,
  options: NormalizedPlacementOptions
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.name = `${source.name || 'GlbModel'}_Normalized`;

  const inner = new THREE.Group();
  inner.add(source);
  pivot.add(inner);

  if (options.rotationY) {
    inner.rotation.y = options.rotationY;
  }

  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  if (!box.isEmpty()) {
    const size = box.getSize(new THREE.Vector3());
    let scale = 1;
    if (options.targetHeightMeters && size.y > 1e-4) {
      scale = options.targetHeightMeters / size.y;
    } else if (options.targetWidthMeters && size.x > 1e-4) {
      scale = options.targetWidthMeters / size.x;
    } else if (options.targetMaxDimMeters) {
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 1e-4) scale = options.targetMaxDimMeters / maxDim;
    }

    inner.scale.setScalar(scale);
    pivot.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(inner);
    const center = scaledBox.getCenter(new THREE.Vector3());
    inner.position.x -= center.x;
    inner.position.z -= center.z;
    if (options.anchorMode === 'ground') {
      inner.position.y -= scaledBox.min.y;
    } else {
      inner.position.y -= center.y;
    }
  }

  if (options.offset) {
    pivot.position.set(options.offset[0], options.offset[1], options.offset[2]);
  }

  pivot.updateMatrixWorld(true);
  return pivot;
}

/**
 * Apoya cualquier objeto o modelo GLB directamente sobre el piso (y = 0)
 * corrigiendo orígenes elevados o desplazados propios del archivo 3D.
 */
export function placeOnFloor(object: THREE.Object3D): THREE.Box3 {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  if (!box.isEmpty()) {
    object.position.y -= box.min.y;
    object.updateMatrixWorld(true);
  }
  return box;
}

function normalizeNodeLookupKey(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Extracts a single named sub-node from a loaded GLTF scene while baking its cumulative
 * world transform (so Sketchfab Z-up -> Y-up and 0.01 FBX parent scales are preserved).
 *
 * Resolves exact names, Three.js PropertyBinding-sanitized names (e.g. "Bench press_0" ->
 * "Bench_press_0"), and alphanumeric fallback names. Never dumps the entire multi-machine
 * pack when a specific `nodeName` is requested.
 */
export function extractNormalizedSubNode(
  sceneRoot: THREE.Object3D,
  nodeName?: string
): THREE.Object3D {
  sceneRoot.updateMatrixWorld(true);
  if (!nodeName) {
    return sceneRoot.clone(true);
  }

  const sanitizedName = THREE.PropertyBinding.sanitizeNodeName(nodeName);
  let target: THREE.Object3D | undefined =
    sceneRoot.getObjectByName(nodeName) ?? sceneRoot.getObjectByName(sanitizedName);

  if (!target) {
    const targetKey = normalizeNodeLookupKey(nodeName);
    sceneRoot.traverse((child) => {
      if (!target && child.name && normalizeNodeLookupKey(child.name) === targetKey) {
        target = child;
      }
    });
  }

  if (!target) {
    throw new Error(
      `Sub-nodo 3D "${nodeName}" (sanitizado: "${sanitizedName}") no encontrado en el modelo GLB.`
    );
  }

  const worldMat = target.matrixWorld.clone();
  const cloned = target.clone(true);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  worldMat.decompose(pos, quat, scl);
  cloned.position.copy(pos);
  cloned.quaternion.copy(quat);
  cloned.scale.copy(scl);
  cloned.updateMatrixWorld(true);
  return cloned;
}

// Bounded in-memory cache of loaded GLTF scenes (never duplicated across switches)
const MAX_CACHED_GLB_TEMPLATES = 6;
const glbTemplateCache = new Map<string, Promise<THREE.Group>>();

async function loadCachedGlbScene(url: string): Promise<THREE.Group> {
  const existing = glbTemplateCache.get(url);
  if (existing) {
    // Refresh LRU order
    glbTemplateCache.delete(url);
    glbTemplateCache.set(url, existing);
    return existing;
  }

  const promise = (async () => {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });
    gltf.scene.updateMatrixWorld(true);
    return gltf.scene;
  })().catch((err) => {
    glbTemplateCache.delete(url);
    throw err;
  });

  glbTemplateCache.set(url, promise);
  if (glbTemplateCache.size > MAX_CACHED_GLB_TEMPLATES) {
    const oldestKey = glbTemplateCache.keys().next().value;
    if (oldestKey) {
      glbTemplateCache.delete(oldestKey);
    }
  }
  return promise;
}

export function clearExercise3DModelCache(): void {
  glbTemplateCache.clear();
}

export interface LoadedEquipmentGlbInstance {
  group: THREE.Group;
  animatedParts: Array<{
    object: THREE.Object3D;
    basePosition: THREE.Vector3;
    localTravelDelta: THREE.Vector3;
  }>;
  dispose: () => void;
}

/**
 * Loads, extracts, centers, grounds, and calibrates a 3D GLB gym apparatus ready for
 * direct insertion into `AlbaMascot3DCanvas`'s world space.
 */
export async function loadNormalizedGlbApparatus(
  spec: GlbEquipmentAssetSpec,
  options?: { enableShadows?: boolean }
): Promise<LoadedEquipmentGlbInstance> {
  const templateScene = await loadCachedGlbScene(spec.url);
  const extracted = extractNormalizedSubNode(templateScene, spec.nodeName);

  const enableShadows = Boolean(options?.enableShadows);
  extracted.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
    }
  });

  const group = normalizeGlbObjectToBounds(extracted, {
    targetHeightMeters: spec.targetHeightMeters,
    targetMaxDimMeters: spec.targetMaxDimMeters,
    anchorMode: 'ground',
    rotationY: spec.rotationY,
    offset: spec.offset,
  });

  const worldTravel = new THREE.Vector3(
    spec.sledTravelVector?.[0] ?? 0,
    spec.sledTravelVector?.[1] ?? 0,
    spec.sledTravelVector?.[2] ?? 0
  );
  const hasTravel = worldTravel.lengthSq() > 1e-8;
  const animatedParts: Array<{
    object: THREE.Object3D;
    basePosition: THREE.Vector3;
    localTravelDelta: THREE.Vector3;
  }> = [];

  if (spec.animatedSubNodes?.length) {
    group.updateMatrixWorld(true);
    for (const subName of spec.animatedSubNodes) {
      const part = group.getObjectByName(subName);
      if (part) {
        const localTravelDelta = new THREE.Vector3();
        if (hasTravel && part.parent) {
          const invParent = new THREE.Matrix4().copy(part.parent.matrixWorld).invert();
          const originWorld = new THREE.Vector3();
          part.getWorldPosition(originWorld);
          const targetWorld = originWorld.clone().add(worldTravel);
          const localOrigin = originWorld.clone().applyMatrix4(invParent);
          const localTarget = targetWorld.clone().applyMatrix4(invParent);
          localTravelDelta.subVectors(localTarget, localOrigin);
        }
        animatedParts.push({
          object: part,
          basePosition: part.position.clone(),
          localTravelDelta,
        });
      }
    }
  }

  return {
    group,
    animatedParts,
    dispose: () => {
      group.parent?.remove(group);
    },
  };
}

/**
 * Loads, extracts, centers at `(0, 0, 0)`, and aligns a hand-held weight GLB implement
 * (hex dumbbell, Olympic barbell with plates, or EZ bar) so its grip runs cleanly along X.
 */
export async function loadNormalizedGlbImplement(
  spec: GlbImplementAssetSpec,
  options?: { enableShadows?: boolean }
): Promise<{ group: THREE.Group; dispose: () => void }> {
  const templateScene = await loadCachedGlbScene(spec.url);
  const extracted = extractNormalizedSubNode(templateScene, spec.nodeName);

  const enableShadows = Boolean(options?.enableShadows);
  extracted.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = false;
    }
  });

  const group = normalizeGlbObjectToBounds(extracted, {
    targetWidthMeters: spec.targetLengthMeters,
    anchorMode: 'center',
    rotationY: spec.rotationY,
  });

  // Optionally attach real GLB bumper plates to left and right barbell sleeves
  if (spec.plateNodeName) {
    const plateSource = extractNormalizedSubNode(templateScene, spec.plateNodeName);
    const makePlate = (xOffset: number) => {
      const plateNormalized = normalizeGlbObjectToBounds(plateSource.clone(true), {
        targetHeightMeters: 0.34,
        anchorMode: 'center',
        rotationY: Math.PI / 2,
      });
      plateNormalized.position.set(xOffset, 0, 0);
      plateNormalized.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = enableShadows;
          mesh.receiveShadow = false;
        }
      });
      return plateNormalized;
    };
    const sleeveX = spec.targetLengthMeters * 0.39;
    group.add(makePlate(-sleeveX), makePlate(sleeveX));
  }

  return {
    group,
    dispose: () => {
      group.parent?.remove(group);
    },
  };
}

/**
 * Loads and caches the raw `anatomy-basemesh-male.glb` scene so both the dressed
 * animated Alba Coach 3D and the muscle-study Anatomía 3D view share a single download.
 */
export async function loadCachedAnatomyScene(): Promise<THREE.Group> {
  return loadCachedGlbScene(EXERCISE_3D_MODELS.anatomyBasemesh.url);
}

/**
 * Loads the sculpted 3D human anatomy basemesh (`anatomy-basemesh-male.glb`),
 * normalizes it to 1.62m tall grounded at y = 0 facing +Z toward the camera,
 * and applies a refined studio anatomical clay/slate material so highlighted
 * muscle regions pop clearly.
 */
export async function loadNormalizedAnatomyBasemesh(options?: {
  enableShadows?: boolean;
}): Promise<{ group: THREE.Group; dispose: () => void }> {
  const templateScene = await loadCachedAnatomyScene();
  const cloned = templateScene.clone(true);

  const ownedMaterials: THREE.Material[] = [];
  const clayMat = new THREE.MeshStandardMaterial({
    color: 0xcbd2dc,
    roughness: 0.56,
    metalness: 0.08,
  });
  ownedMaterials.push(clayMat);

  const enableShadows = Boolean(options?.enableShadows);
  cloned.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.material = clayMat;
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
    }
  });

  const group = normalizeGlbObjectToBounds(cloned, {
    targetHeightMeters: 1.62,
    anchorMode: 'ground',
    rotationY: 0, // Sketchfab root matrix already orients toes and face toward +Z
  });

  return {
    group,
    dispose: () => {
      group.parent?.remove(group);
      ownedMaterials.forEach((m) => m.dispose());
    },
  };
}
