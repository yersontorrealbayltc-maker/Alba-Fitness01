import * as THREE from 'three';
import type { JointPoseTargets } from './albaMascotPoses';
import { loadCachedAnatomyScene } from './exercise3DAssets';

export type CoachClothingZone =
  | 'hair'
  | 'eyebrow'
  | 'lips'
  | 'skin'
  | 'shirt_base'
  | 'shirt_accent'
  | 'shirt_collar'
  | 'wristband'
  | 'shorts_base'
  | 'shorts_waist'
  | 'shorts_accent'
  | 'sock_base'
  | 'sock_accent'
  | 'shoe_sole'
  | 'shoe_upper'
  | 'shoe_accent'
  | 'shoe_laces';

export interface CoachVertexStyle {
  zone: CoachClothingZone;
  /** Linear-ready RGB triple [0..1] */
  color: [number, number, number];
  /** Outward displacement along vertex normal (meters) to give garments real 3D silhouette */
  extrudeMeters: number;
}

export interface CoachSkinWeights {
  indices: [number, number, number, number];
  weights: [number, number, number, number];
}

export interface AlbaAnatomyCoachAvatar {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  boneCount: number;
  applyPose: (
    pose: JointPoseTargets,
    breathOffsetY?: number,
    blinkAmt?: number,
    talkPulse?: number
  ) => void;
  getHandWorldPositions: (leftOut: THREE.Vector3, rightOut: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * 15-bone anatomical hierarchy calibrated to the normalized 1.62m standing
 * `anatomy-basemesh-male.glb` (grounded at y = 0, facing +Z, anatomical left = +X).
 */
export const COACH_BONE_INDEX = {
  PELVIS: 0,
  TORSO: 1,
  HEAD: 2,
  L_SHOULDER: 3,
  L_ELBOW: 4,
  L_WRIST: 5,
  R_SHOULDER: 6,
  R_ELBOW: 7,
  R_WRIST: 8,
  L_HIP: 9,
  L_KNEE: 10,
  L_ANKLE: 11,
  R_HIP: 12,
  R_KNEE: 13,
  R_ANKLE: 14,
} as const;

const COACH_TARGET_HEIGHT = 1.62;
/** Rest abduction angle (~12 deg) of the anatomy basemesh arms in bind pose */
const ARM_BIND_ABDUCTION_RAD = 0.21;

function srgbToLinearChannel(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function hexToLinearRgb(hex: number): [number, number, number] {
  const r = ((hex >> 16) & 255) / 255;
  const g = ((hex >> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  return [srgbToLinearChannel(r), srgbToLinearChannel(g), srgbToLinearChannel(b)];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

// Alba Fitness Coach 3D palette (linear RGB for Three.js vertexColors)
const PALETTE = {
  skinBase: hexToLinearRgb(0xd99f7e),
  skinWarmShade: hexToLinearRgb(0xb87a59),
  skinHighlight: hexToLinearRgb(0xe8b798),
  lips: hexToLinearRgb(0xb56d57),
  hairDark: hexToLinearRgb(0x211915),
  hairMid: hexToLinearRgb(0x362820),
  eyebrow: hexToLinearRgb(0x1f1713),
  shirtCharcoal: hexToLinearRgb(0x1c212b),
  shirtCharcoalPanel: hexToLinearRgb(0x252b37),
  albaOrange: hexToLinearRgb(0xf04e23),
  albaOrangeBright: hexToLinearRgb(0xff6436),
  shortsGraphite: hexToLinearRgb(0x232936),
  shortsHem: hexToLinearRgb(0x171b24),
  whiteClean: hexToLinearRgb(0xedf0f5),
  shoeUpper: hexToLinearRgb(0x1b2029),
  shoeMidsole: hexToLinearRgb(0xf2f4f8),
  shoeOutsole: hexToLinearRgb(0x13161c),
};

/**
 * Classifies a vertex of the normalized 1.62m standing anatomy basemesh into its
 * Alba Fitness Coach garment/anatomical zone, linear PBR vertex color, and subtle
 * outward fabric extrusion.
 */
export function classifyCoachAnatomyVertex(
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number
): CoachVertexStyle {
  const ax = Math.abs(x);

  // 1. Alba Pro Training Sneakers (y < 0.092)
  if (y < 0.092) {
    // Bottom rubber tread
    if (y < 0.008) {
      return { zone: 'shoe_sole', color: PALETTE.shoeOutsole, extrudeMeters: 0.0045 };
    }
    // Crisp white cushioned midsole with Alba orange heel pod
    if (y < 0.028) {
      const isHeelPod = z < -0.025 && y > 0.011 && y < 0.024;
      return {
        zone: isHeelPod ? 'shoe_accent' : 'shoe_sole',
        color: isHeelPod ? PALETTE.albaOrange : PALETTE.shoeMidsole,
        extrudeMeters: 0.0052,
      };
    }
    // Laces / tongue down the top centerline of each foot (foot centers ~ x = ±0.082)
    const footCenterDist = Math.abs(ax - 0.084);
    if (y >= 0.042 && y <= 0.088 && z > 0.005 && z < 0.105 && footCenterDist < 0.017 && ny > 0.25) {
      return { zone: 'shoe_laces', color: PALETTE.whiteClean, extrudeMeters: 0.005 };
    }
    // Lateral Alba orange speed swoosh & heel counter accent
    const isOuterSide = ax > 0.095 && z > -0.055 && z < 0.075 && Math.abs(y - (0.056 - z * 0.14)) < 0.011;
    const isHeelTab = z < -0.068 && y > 0.055;
    if (isOuterSide || isHeelTab) {
      return { zone: 'shoe_accent', color: PALETTE.albaOrange, extrudeMeters: 0.0052 };
    }
    return { zone: 'shoe_upper', color: PALETTE.shoeUpper, extrudeMeters: 0.0048 };
  }

  // 2. Athletic Crew Socks (y in [0.092, 0.172])
  if (y < 0.172) {
    const isStripe = (y > 0.153 && y < 0.163) || (y > 0.142 && y < 0.147);
    return {
      zone: isStripe ? 'sock_accent' : 'sock_base',
      color: isStripe ? PALETTE.albaOrange : PALETTE.whiteClean,
      extrudeMeters: 0.0022,
    };
  }

  // 3. Athletic Arm Separation (below armpit y = 1.148, arms are strictly at |x| > 0.154)
  const isArmRegion = y < 1.148 && ax > 0.154;

  // 3a. Alba Orange Compression Wristbands (on both forearms near wrist y in [0.79, 0.842])
  if (isArmRegion && y >= 0.79 && y <= 0.842) {
    const isEdgeTrim = y < 0.798 || y > 0.834;
    return {
      zone: 'wristband',
      color: isEdgeTrim ? PALETTE.shirtCharcoal : PALETTE.albaOrange,
      extrudeMeters: 0.0026,
    };
  }

  // 4. Alba Fitness Training Shorts (pelvis & upper/mid thighs: y in [0.555, 0.905], NOT arms)
  if (!isArmRegion && y >= 0.555 && y <= 0.905) {
    // Signature Alba orange elastic waistband at top of shorts
    if (y >= 0.874) {
      // Crisp white drawstring tie at front center
      if (z > 0.08 && ax < 0.016 && y >= 0.88 && y <= 0.898) {
        return { zone: 'shorts_waist', color: PALETTE.whiteClean, extrudeMeters: 0.0048 };
      }
      return { zone: 'shorts_waist', color: PALETTE.albaOrange, extrudeMeters: 0.0045 };
    }
    // Thin dark hem band at bottom of shorts
    if (y <= 0.572) {
      return { zone: 'shorts_base', color: PALETTE.shortsHem, extrudeMeters: 0.0042 };
    }
    // Vertical Alba orange side stripe down outer hips/thighs
    if (ax > 0.112 && Math.abs(z + 0.006) < 0.018 && Math.abs(nx) > 0.6) {
      return { zone: 'shorts_accent', color: PALETTE.albaOrange, extrudeMeters: 0.0044 };
    }
    // Subtle fabric highlight/fold shading
    const fabricTone = mixRgb(PALETTE.shortsGraphite, PALETTE.shortsHem, clamp01(-ny * 0.25 + 0.12));
    return { zone: 'shorts_base', color: fabricTone, extrudeMeters: 0.004 };
  }

  // 5. Alba Fitness Performance Compression Tee (torso + short athletic sleeves)
  const collarCutFront = z > 0.025 ? 1.335 + ax * 0.32 : 1.368;
  const inTorsoShirt = !isArmRegion && y > 0.905 && y <= collarCutFront;
  const inShortSleeve =
    (isArmRegion && y >= 1.095) ||
    (!isArmRegion && y >= 1.148 && y <= 1.355 && ax > 0.145);

  if (inTorsoShirt || inShortSleeve) {
    // Crisp Alba orange crew-neck collar trim
    if (!isArmRegion && y >= collarCutFront - 0.016 && ax < 0.115) {
      return { zone: 'shirt_collar', color: PALETTE.albaOrange, extrudeMeters: 0.0034 };
    }
    // Alba orange sleeve cuff trim (mid-bicep)
    if (isArmRegion && y >= 1.095 && y <= 1.116) {
      return { zone: 'shirt_accent', color: PALETTE.albaOrange, extrudeMeters: 0.0032 };
    }
    // Raglan shoulder accent stripe along top of deltoid/trapezius
    if (ax > 0.115 && y > 1.245 && Math.abs(z + 0.018) < 0.02 && ny > 0.22) {
      return { zone: 'shirt_accent', color: PALETTE.albaOrange, extrudeMeters: 0.0032 };
    }
    // Subtle athletic side-panel contrast along the lats/obliques
    const isSidePanel = !isArmRegion && ax > 0.098 && y > 0.92 && y < 1.18 && Math.abs(nx) > 0.55;
    // Dynamic orange vertical micro-piping framing the side panel
    const isSidePiping = !isArmRegion && y > 0.93 && y < 1.16 && Math.abs(ax - 0.102) < 0.007 && z > 0.02;
    if (isSidePiping) {
      return { zone: 'shirt_accent', color: PALETTE.albaOrange, extrudeMeters: 0.003 };
    }
    // Preserve subtle sculpted chest/back definition through compression fabric
    const baseColor = isSidePanel ? PALETTE.shirtCharcoalPanel : PALETTE.shirtCharcoal;
    const shadedFabric = mixRgb(baseColor, PALETTE.shortsHem, clamp01(-ny * 0.22 + 0.08));
    return { zone: 'shirt_base', color: shadedFabric, extrudeMeters: 0.0028 };
  }

  // 6. Head: Sculpted Athletic Fade Haircut, Eyebrows & Natural Lips (y > 1.40)
  if (y > 1.405) {
    // Natural sculpted athletic fade haircut across crown, temples, and nape
    const foreheadLine = 1.546 + 0.014 * Math.cos(Math.min(Math.PI, (ax / 0.068) * Math.PI));
    const sideFadeLine = 1.495 - smoothstep(0.02, -0.06, z) * 0.055;
    const hairCutoff = z > 0.03 ? foreheadLine : z > -0.02 ? Math.min(foreheadLine, sideFadeLine + 0.025) : sideFadeLine;
    const isEarRegion = ax > 0.064 && y < 1.525 && z > -0.03 && z < 0.03;

    if (y > hairCutoff && !isEarRegion) {
      // Subtle highlight along crown top for sculpted depth
      const crownShine = smoothstep(1.56, 1.615, y) * 0.35 + clamp01(ny) * 0.25;
      return {
        zone: 'hair',
        color: mixRgb(PALETTE.hairDark, PALETTE.hairMid, crownShine),
        extrudeMeters: 0.0036,
      };
    }

    // Crisp sculpted eyebrows on the brow ridge
    if (y >= 1.515 && y <= 1.527 && z > 0.072 && ax >= 0.01 && ax <= 0.043 && nz > 0.35) {
      return { zone: 'eyebrow', color: PALETTE.eyebrow, extrudeMeters: 0.001 };
    }

    // Natural warm lips on sculpted mouth
    if (y >= 1.449 && y <= 1.463 && z > 0.092 && ax <= 0.023 && nz > 0.45) {
      return { zone: 'lips', color: PALETTE.lips, extrudeMeters: 0.0003 };
    }
  }

  // 7. Exposed Athletic Skin (face, neck, forearms, biceps, hands, calves, lower thighs)
  // Subtle curvature-inspired shading so sculpted muscles pop naturally under studio lights
  const cavityShade = clamp01(0.28 - ny * 0.26);
  const topHighlight = clamp01((ny - 0.35) * 0.45);
  let skinRgb = mixRgb(PALETTE.skinBase, PALETTE.skinWarmShade, cavityShade);
  skinRgb = mixRgb(skinRgb, PALETTE.skinHighlight, topHighlight);

  return {
    zone: 'skin',
    color: skinRgb,
    extrudeMeters: 0,
  };
}

function packWeights(
  pairs: Array<[number, number]>
): CoachSkinWeights {
  // Merge duplicate bone indices and keep top 4 non-zero weights
  const merged = new Map<number, number>();
  for (const [idx, w] of pairs) {
    if (w <= 1e-5) continue;
    merged.set(idx, (merged.get(idx) ?? 0) + w);
  }
  const sorted = Array.from(merged.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  let sum = 0;
  for (const [, w] of sorted) sum += w;
  if (sum <= 1e-6) {
    return { indices: [0, 0, 0, 0], weights: [1, 0, 0, 0] };
  }

  const indices: [number, number, number, number] = [0, 0, 0, 0];
  const weights: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < sorted.length; i++) {
    indices[i] = sorted[i][0];
    weights[i] = sorted[i][1] / sum;
  }
  return { indices, weights };
}

/**
 * Computes clean, seam-free multi-bone GPU skinning weights for a vertex of the
 * normalized 1.62m standing anatomy basemesh (anatomical left = +X, right = -X).
 */
export function computeCoachSkinWeights(x: number, y: number, _z: number): CoachSkinWeights {
  const ax = Math.abs(x);
  const isLeft = x >= 0;
  const B = COACH_BONE_INDEX;

  // 1. Arms (strictly separated from torso below armpit y = 1.148 at |x| = 0.154,
  //    smoothly blended across deltoid cap above y = 1.148 for |x| in [0.135, 0.195])
  const isLowerArmZone = y < 1.148 && ax > 0.154;
  const isUpperShoulderZone = y >= 1.148 && ax > 0.135;

  if (isLowerArmZone || isUpperShoulderZone) {
    const shBone = isLeft ? B.L_SHOULDER : B.R_SHOULDER;
    const elBone = isLeft ? B.L_ELBOW : B.R_ELBOW;
    const wrBone = isLeft ? B.L_WRIST : B.R_WRIST;

    // Deltoid-to-torso blend above armpit so shoulder raises deform naturally without tearing
    const armFactor = isLowerArmZone ? 1 : smoothstep(0.135, 0.195, ax);
    const torsoFactor = 1 - armFactor;

    // Along the arm: shoulder (>1.055) -> elbow blend [0.955..1.055] -> forearm -> wrist blend [0.755..0.815] -> hand
    const toElbow = smoothstep(1.055, 0.955, y);
    const toWrist = smoothstep(0.815, 0.755, y);

    const wShoulder = armFactor * (1 - toElbow);
    const wElbow = armFactor * toElbow * (1 - toWrist);
    const wWrist = armFactor * toElbow * toWrist;

    return packWeights([
      [B.TORSO, torsoFactor],
      [shBone, wShoulder],
      [elBone, wElbow],
      [wrBone, wWrist],
    ]);
  }

  // 2. Legs & Pelvis (below y = 0.80, cleanly split at crotch y = 0.675)
  if (y < 0.80) {
    const hipBone = isLeft ? B.L_HIP : B.R_HIP;
    const kneeBone = isLeft ? B.L_KNEE : B.R_KNEE;
    const ankleBone = isLeft ? B.L_ANKLE : B.R_ANKLE;

    // Smooth hip-to-pelvis blend in [0.68..0.80]
    const legFactor = smoothstep(0.79, 0.675, y);
    const pelvisFactor = 1 - legFactor;

    // Knee blend in [0.395..0.495], ankle blend in [0.068..0.115]
    const toKnee = smoothstep(0.495, 0.395, y);
    const toAnkle = smoothstep(0.115, 0.068, y);

    const wHip = legFactor * (1 - toKnee);
    const wKnee = legFactor * toKnee * (1 - toAnkle);
    const wAnkle = legFactor * toKnee * toAnkle;

    return packWeights([
      [B.PELVIS, pelvisFactor],
      [hipBone, wHip],
      [kneeBone, wKnee],
      [ankleBone, wAnkle],
    ]);
  }

  // 3. Head & Neck (y >= 1.335)
  if (y >= 1.335) {
    const headFactor = smoothstep(1.345, 1.42, y);
    return packWeights([
      [B.TORSO, 1 - headFactor],
      [B.HEAD, headFactor],
    ]);
  }

  // 4. Core / Torso (pelvis-to-torso blend across waist y in [0.80..0.93])
  const torsoFactor = smoothstep(0.80, 0.93, y);
  return packWeights([
    [B.PELVIS, 1 - torsoFactor],
    [B.TORSO, torsoFactor],
  ]);
}

function createAlbaEmblemTexture(variant: 'chest' | 'back'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (variant === 'chest') {
      // Sleek orange emblem badge + crisp ALBA mark
      ctx.fillStyle = '#F04E23';
      ctx.beginPath();
      ctx.roundRect(24, 52, 92, 92, 22);
      ctx.fill();

      // Stylized geometric mountain/A peak icon inside badge
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(46, 122);
      ctx.lineTo(70, 74);
      ctx.lineTo(94, 122);
      ctx.moveTo(56, 106);
      ctx.lineTo(84, 106);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 72px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('ALBA', 136, 94);

      ctx.fillStyle = '#F04E23';
      ctx.font = '800 32px system-ui, -apple-system, sans-serif';
      ctx.fillText('COACH', 138, 144);
    } else {
      // Bold athletic back print: ALBA FITNESS
      ctx.fillStyle = '#F04E23';
      ctx.fillRect(64, 44, 384, 12);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 96px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ALBA', 256, 118);

      ctx.fillStyle = '#F04E23';
      ctx.font = '800 40px system-ui, -apple-system, sans-serif';
      ctx.fillText('FITNESS COACH', 256, 184);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the merged, dressed, vertex-painted, GPU-skinned Alba Fitness 3D Coach
 * directly from a loaded `anatomy-basemesh-male.glb` template scene.
 */
export function buildAlbaAnatomyCoachFromScene(
  templateScene: THREE.Object3D,
  options?: { enableShadows?: boolean }
): AlbaAnatomyCoachAvatar {
  const enableShadows = Boolean(options?.enableShadows);

  // 1. Measure world bounding box of template scene (already Y-up facing +Z)
  templateScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(templateScene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const uniformScale = rawSize.y > 1e-4 ? COACH_TARGET_HEIGHT / rawSize.y : 1;

  // Collect all mesh primitives and preserve indexed topology (cuts GPU vertex-skinning load ~78%)
  interface MeshPiece {
    mesh: THREE.Mesh;
    geom: THREE.BufferGeometry;
    worldMatrix: THREE.Matrix4;
    normalMatrix: THREE.Matrix3;
    uniqueVertexCount: number;
    indexCount: number;
    index: THREE.BufferAttribute | null;
  }

  const pieces: MeshPiece[] = [];
  let totalVertices = 0;
  let totalIndices = 0;

  templateScene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geom = mesh.geometry;
    const pos = geom.getAttribute('position');
    if (!pos || pos.count === 0) return;

    const index = geom.getIndex();
    const uniqueVertexCount = pos.count;
    const indexCount = index ? index.count : pos.count;
    const worldMatrix = mesh.matrixWorld.clone();
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(worldMatrix);
    pieces.push({
      mesh,
      geom,
      worldMatrix,
      normalMatrix,
      uniqueVertexCount,
      indexCount,
      index,
    });
    totalVertices += uniqueVertexCount;
    totalIndices += indexCount;
  });

  if (totalVertices === 0 || totalIndices === 0) {
    throw new Error('Anatomy basemesh contains no renderable vertices.');
  }

  // 2. Build unified indexed BufferGeometry with normalized positions, normals, vertex colors,
  //    and 4-bone GPU skinIndex / skinWeight attributes
  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);
  const skinIndices = new Uint16Array(totalVertices * 4);
  const skinWeights = new Float32Array(totalVertices * 4);
  const mergedIndices =
    totalVertices <= 65535 ? new Uint16Array(totalIndices) : new Uint32Array(totalIndices);

  const vPos = new THREE.Vector3();
  const vNorm = new THREE.Vector3();
  let writeIdx = 0;
  let writeIndexPos = 0;

  for (const piece of pieces) {
    const posAttr = piece.geom.getAttribute('position');
    const normAttr = piece.geom.getAttribute('normal');
    const idxAttr = piece.index;
    const baseVertexOffset = writeIdx;

    for (let i = 0; i < piece.uniqueVertexCount; i++) {
      vPos.fromBufferAttribute(posAttr, i).applyMatrix4(piece.worldMatrix);

      // Normalize to 1.62m standing height grounded at y = 0, centered on X/Z
      const nxPos = (vPos.x - rawCenter.x) * uniformScale;
      const nyPos = (vPos.y - rawBox.min.y) * uniformScale;
      const nzPos = (vPos.z - rawCenter.z) * uniformScale;

      if (normAttr) {
        vNorm.fromBufferAttribute(normAttr, i).applyMatrix3(piece.normalMatrix).normalize();
      } else {
        vNorm.set(0, 1, 0);
      }

      const style = classifyCoachAnatomyVertex(nxPos, nyPos, nzPos, vNorm.x, vNorm.y, vNorm.z);
      const skin = computeCoachSkinWeights(nxPos, nyPos, nzPos);

      const p3 = writeIdx * 3;
      positions[p3] = nxPos + vNorm.x * style.extrudeMeters;
      positions[p3 + 1] = nyPos + vNorm.y * style.extrudeMeters;
      positions[p3 + 2] = nzPos + vNorm.z * style.extrudeMeters;

      normals[p3] = vNorm.x;
      normals[p3 + 1] = vNorm.y;
      normals[p3 + 2] = vNorm.z;

      colors[p3] = style.color[0];
      colors[p3 + 1] = style.color[1];
      colors[p3 + 2] = style.color[2];

      const p4 = writeIdx * 4;
      skinIndices[p4] = skin.indices[0];
      skinIndices[p4 + 1] = skin.indices[1];
      skinIndices[p4 + 2] = skin.indices[2];
      skinIndices[p4 + 3] = skin.indices[3];

      skinWeights[p4] = skin.weights[0];
      skinWeights[p4 + 1] = skin.weights[1];
      skinWeights[p4 + 2] = skin.weights[2];
      skinWeights[p4 + 3] = skin.weights[3];

      writeIdx += 1;
    }

    if (idxAttr) {
      for (let j = 0; j < piece.indexCount; j++) {
        mergedIndices[writeIndexPos++] = baseVertexOffset + idxAttr.getX(j);
      }
    } else {
      for (let j = 0; j < piece.indexCount; j++) {
        mergedIndices[writeIndexPos++] = baseVertexOffset + j;
      }
    }
  }

  const mergedGeometry = new THREE.BufferGeometry();
  mergedGeometry.setIndex(new THREE.BufferAttribute(mergedIndices, 1));
  mergedGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  mergedGeometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  mergedGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  mergedGeometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  mergedGeometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  mergedGeometry.computeBoundingBox();
  mergedGeometry.computeBoundingSphere();

  const coachMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.64,
    metalness: 0.05,
  });

  // 3. Build 15-bone anatomical Skeleton in exact bind-pose coordinates
  const bones: THREE.Bone[] = Array.from({ length: 15 }, () => new THREE.Bone());
  const B = COACH_BONE_INDEX;

  bones[B.PELVIS].name = 'Pelvis';
  bones[B.PELVIS].position.set(0, 0.77, 0);

  bones[B.TORSO].name = 'Torso';
  bones[B.TORSO].position.set(0, 0.11, 0); // world y = 0.88
  bones[B.PELVIS].add(bones[B.TORSO]);

  bones[B.HEAD].name = 'Head';
  bones[B.HEAD].position.set(0, 0.5, 0.005); // world y = 1.38
  bones[B.TORSO].add(bones[B.HEAD]);

  // Anatomical Left Arm (+X)
  bones[B.L_SHOULDER].name = 'L_Shoulder';
  bones[B.L_SHOULDER].position.set(0.165, 0.375, -0.025); // world (0.165, 1.255, -0.025)
  bones[B.TORSO].add(bones[B.L_SHOULDER]);

  bones[B.L_ELBOW].name = 'L_Elbow';
  bones[B.L_ELBOW].position.set(0.067, -0.25, 0.005); // world (0.232, 1.005, -0.020)
  bones[B.L_SHOULDER].add(bones[B.L_ELBOW]);

  bones[B.L_WRIST].name = 'L_Wrist';
  bones[B.L_WRIST].position.set(0.046, -0.22, 0.025); // world (0.278, 0.785, 0.005)
  bones[B.L_ELBOW].add(bones[B.L_WRIST]);

  // Anatomical Right Arm (-X)
  bones[B.R_SHOULDER].name = 'R_Shoulder';
  bones[B.R_SHOULDER].position.set(-0.165, 0.375, -0.025);
  bones[B.TORSO].add(bones[B.R_SHOULDER]);

  bones[B.R_ELBOW].name = 'R_Elbow';
  bones[B.R_ELBOW].position.set(-0.067, -0.25, 0.005);
  bones[B.R_SHOULDER].add(bones[B.R_ELBOW]);

  bones[B.R_WRIST].name = 'R_Wrist';
  bones[B.R_WRIST].position.set(-0.046, -0.22, 0.025);
  bones[B.R_ELBOW].add(bones[B.R_WRIST]);

  // Anatomical Left Leg (+X)
  bones[B.L_HIP].name = 'L_Hip';
  bones[B.L_HIP].position.set(0.084, -0.01, 0.01); // world (0.084, 0.760, 0.010)
  bones[B.PELVIS].add(bones[B.L_HIP]);

  bones[B.L_KNEE].name = 'L_Knee';
  bones[B.L_KNEE].position.set(0, -0.315, 0); // world (0.084, 0.445, 0.010)
  bones[B.L_HIP].add(bones[B.L_KNEE]);

  bones[B.L_ANKLE].name = 'L_Ankle';
  bones[B.L_ANKLE].position.set(0, -0.357, -0.035); // world (0.084, 0.088, -0.025)
  bones[B.L_KNEE].add(bones[B.L_ANKLE]);

  // Anatomical Right Leg (-X)
  bones[B.R_HIP].name = 'R_Hip';
  bones[B.R_HIP].position.set(-0.084, -0.01, 0.01);
  bones[B.PELVIS].add(bones[B.R_HIP]);

  bones[B.R_KNEE].name = 'R_Knee';
  bones[B.R_KNEE].position.set(0, -0.315, 0);
  bones[B.R_HIP].add(bones[B.R_KNEE]);

  bones[B.R_ANKLE].name = 'R_Ankle';
  bones[B.R_ANKLE].position.set(0, -0.357, -0.035);
  bones[B.R_KNEE].add(bones[B.R_ANKLE]);

  const root = new THREE.Group();
  root.name = 'AlbaAnatomyCoach3D';

  const skinnedMesh = new THREE.SkinnedMesh(mergedGeometry, coachMaterial);
  skinnedMesh.name = 'AlbaAnatomyCoachMesh';
  skinnedMesh.castShadow = enableShadows;
  skinnedMesh.receiveShadow = enableShadows;
  skinnedMesh.frustumCulled = false;

  skinnedMesh.add(bones[B.PELVIS]);
  const skeleton = new THREE.Skeleton(bones);
  root.add(skinnedMesh);
  root.updateMatrixWorld(true);
  skinnedMesh.bind(skeleton);

  // 4. Attach crisp Alba Fitness branding emblems & expressive eyes directly to bones
  const ownedGeometries: THREE.BufferGeometry[] = [mergedGeometry];
  const ownedMaterials: THREE.Material[] = [coachMaterial];
  const ownedTextures: THREE.Texture[] = [];

  const chestTex = createAlbaEmblemTexture('chest');
  const backTex = createAlbaEmblemTexture('back');
  if (chestTex) {
    ownedTextures.push(chestTex);
    const chestBadgeGeo = new THREE.PlaneGeometry(0.11, 0.055);
    const chestBadgeMat = new THREE.MeshStandardMaterial({
      map: chestTex,
      transparent: true,
      roughness: 0.42,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const chestBadge = new THREE.Mesh(chestBadgeGeo, chestBadgeMat);
    // Relative to Torso bone at world (0, 0.88, 0) -> world (0.046, 1.23, 0.126)
    chestBadge.position.set(0.046, 0.35, 0.127);
    chestBadge.rotation.y = 0.16;
    bones[B.TORSO].add(chestBadge);
    ownedGeometries.push(chestBadgeGeo);
    ownedMaterials.push(chestBadgeMat);
  }

  if (backTex) {
    ownedTextures.push(backTex);
    const backBadgeGeo = new THREE.PlaneGeometry(0.19, 0.095);
    const backBadgeMat = new THREE.MeshStandardMaterial({
      map: backTex,
      transparent: true,
      roughness: 0.46,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const backBadge = new THREE.Mesh(backBadgeGeo, backBadgeMat);
    // Relative to Torso bone at world (0, 0.88, 0) -> world (0, 1.23, -0.155)
    backBadge.position.set(0, 0.35, -0.156);
    backBadge.rotation.y = Math.PI;
    bones[B.TORSO].add(backBadge);
    ownedGeometries.push(backBadgeGeo);
    ownedMaterials.push(backBadgeMat);
  }

  // Expressive sculpted eyes (white sclera + deep iris + bright specular highlight) on Head bone
  const eyeScleraGeo = new THREE.SphereGeometry(0.0082, 12, 10);
  const eyeIrisGeo = new THREE.SphereGeometry(0.0052, 10, 8);
  const eyeSpecGeo = new THREE.SphereGeometry(0.0018, 8, 6);
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.18 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.14 });
  const specMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  ownedGeometries.push(eyeScleraGeo, eyeIrisGeo, eyeSpecGeo);
  ownedMaterials.push(scleraMat, irisMat, specMat);

  const buildEye = (side: -1 | 1) => {
    const holder = new THREE.Group();
    // Relative to Head bone at world (0, 1.38, 0.005) -> world (±0.025, 1.506, 0.097)
    holder.position.set(side * 0.025, 0.126, 0.091);

    const sclera = new THREE.Mesh(eyeScleraGeo, scleraMat);
    sclera.scale.set(1.12, 0.85, 0.58);

    const iris = new THREE.Mesh(eyeIrisGeo, irisMat);
    iris.position.set(0, 0, 0.0036);
    iris.scale.set(1, 0.95, 0.5);

    const catchlight = new THREE.Mesh(eyeSpecGeo, specMat);
    catchlight.position.set(0.0018, 0.0018, 0.0062);

    holder.add(sclera, iris, catchlight);
    bones[B.HEAD].add(holder);
    return holder;
  };

  const leftEyeHolder = buildEye(1);
  const rightEyeHolder = buildEye(-1);

  // Exact grip palm anchors attached to wrist bones for real 3D dumbbells/barbells
  const leftGripAnchor = new THREE.Object3D();
  leftGripAnchor.name = 'L_GripAnchor';
  leftGripAnchor.position.set(0.015, -0.072, 0.018);
  bones[B.L_WRIST].add(leftGripAnchor);

  const rightGripAnchor = new THREE.Object3D();
  rightGripAnchor.name = 'R_GripAnchor';
  rightGripAnchor.position.set(-0.015, -0.072, 0.018);
  bones[B.R_WRIST].add(rightGripAnchor);

  const basePelvisY = 0.77;
  const baseLShoulderPos = new THREE.Vector3(0.165, 0.375, -0.025);
  const baseRShoulderPos = new THREE.Vector3(-0.165, 0.375, -0.025);
  const _floorProbe = new THREE.Vector3();
  const floorCheckBones: THREE.Bone[] = [
    bones[B.L_ANKLE],
    bones[B.R_ANKLE],
    bones[B.L_KNEE],
    bones[B.R_KNEE],
    bones[B.PELVIS],
    bones[B.HEAD],
    bones[B.L_WRIST],
    bones[B.R_WRIST],
  ];

  const applyPose = (
    pose: JointPoseTargets,
    breathOffsetY = 0,
    blinkAmt = 0,
    talkPulse = 0
  ) => {
    bones[B.PELVIS].position.y = basePelvisY + (pose.rootY ?? 0) + breathOffsetY;
    bones[B.TORSO].rotation.set(
      pose.torsoPitch ?? 0,
      pose.torsoYaw ?? 0,
      pose.torsoRoll ?? 0
    );
    bones[B.HEAD].rotation.set(
      (pose.headPitch ?? 0) + (talkPulse > 0.05 ? Math.sin(talkPulse * Math.PI) * 0.03 : 0),
      pose.headYaw ?? 0,
      0
    );

    const elev = pose.shoulderElevate ?? 0;
    const protr = pose.shoulderProtract ?? 0;
    bones[B.L_SHOULDER].position.set(
      baseLShoulderPos.x,
      baseLShoulderPos.y + elev,
      baseLShoulderPos.z + protr
    );
    bones[B.R_SHOULDER].position.set(
      baseRShoulderPos.x,
      baseRShoulderPos.y + elev,
      baseRShoulderPos.z + protr
    );

    // Compensate natural A-pose arm abduction in bind pose so standing & overhead poses align cleanly
    bones[B.L_SHOULDER].rotation.set(
      pose.leftShoulderX ?? 0,
      pose.leftShoulderY ?? 0,
      (pose.leftShoulderZ ?? 0) - ARM_BIND_ABDUCTION_RAD
    );
    bones[B.L_ELBOW].rotation.set(pose.leftElbowX ?? 0, pose.leftForearmY ?? 0, 0);
    bones[B.L_WRIST].rotation.set(0, 0, pose.leftWristZ ?? 0);

    bones[B.R_SHOULDER].rotation.set(
      pose.rightShoulderX ?? 0,
      pose.rightShoulderY ?? 0,
      (pose.rightShoulderZ ?? 0) + ARM_BIND_ABDUCTION_RAD
    );
    bones[B.R_ELBOW].rotation.set(pose.rightElbowX ?? 0, pose.rightForearmY ?? 0, 0);
    bones[B.R_WRIST].rotation.set(0, 0, pose.rightWristZ ?? 0);

    bones[B.L_HIP].rotation.set(pose.leftHipX ?? 0, pose.leftHipY ?? 0, pose.leftHipZ ?? 0);
    bones[B.L_KNEE].rotation.set(pose.leftKneeX ?? 0, 0, 0);
    bones[B.L_ANKLE].rotation.set(pose.leftAnkleX ?? 0, 0, pose.leftAnkleZ ?? 0);

    bones[B.R_HIP].rotation.set(pose.rightHipX ?? 0, pose.rightHipY ?? 0, pose.rightHipZ ?? 0);
    bones[B.R_KNEE].rotation.set(pose.rightKneeX ?? 0, 0, 0);
    bones[B.R_ANKLE].rotation.set(pose.rightAnkleX ?? 0, 0, pose.rightAnkleZ ?? 0);

    // Prevent any extremity or pelvis from sinking below the studio floor (y = 0)
    root.updateMatrixWorld(true);
    let minBoneY = Infinity;
    for (let i = 0; i < floorCheckBones.length; i++) {
      floorCheckBones[i].getWorldPosition(_floorProbe);
      if (_floorProbe.y < minBoneY) {
        minBoneY = _floorProbe.y;
      }
    }
    const MIN_FLOOR_CLEARANCE_M = 0.04;
    if (minBoneY < MIN_FLOOR_CLEARANCE_M) {
      bones[B.PELVIS].position.y += MIN_FLOOR_CLEARANCE_M - minBoneY;
    }

    // Natural eye blink & focus squint
    const focusSquint = pose.expression === 'focused' ? 0.88 : 1;
    const eyeScaleY = Math.max(0.12, focusSquint * (1 - blinkAmt * 0.88));
    leftEyeHolder.scale.y = eyeScaleY;
    rightEyeHolder.scale.y = eyeScaleY;
  };

  const getHandWorldPositions = (leftOut: THREE.Vector3, rightOut: THREE.Vector3) => {
    root.updateWorldMatrix(true, true);
    leftGripAnchor.getWorldPosition(leftOut);
    rightGripAnchor.getWorldPosition(rightOut);
  };

  const dispose = () => {
    root.parent?.remove(root);
    skeleton.dispose();
    ownedGeometries.forEach((g) => g.dispose());
    ownedMaterials.forEach((m) => m.dispose());
    ownedTextures.forEach((t) => t.dispose());
  };

  return {
    root,
    skinnedMesh,
    skeleton,
    boneCount: bones.length,
    applyPose,
    getHandWorldPositions,
    dispose,
  };
}

/**
 * Lazily loads `anatomy-basemesh-male.glb` (from the shared LRU GLB cache) and builds
 * the dressed, painted, GPU-skinned Alba Fitness 3D Coach character.
 */
export async function loadAlbaAnatomyCoachAvatar(options?: {
  enableShadows?: boolean;
}): Promise<AlbaAnatomyCoachAvatar> {
  const templateScene = await loadCachedAnatomyScene();
  return buildAlbaAnatomyCoachFromScene(templateScene, options);
}
