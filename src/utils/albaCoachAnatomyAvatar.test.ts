import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildAlbaAnatomyCoachFromScene,
  classifyCoachAnatomyVertex,
  COACH_BONE_INDEX,
  computeCoachSkinWeights,
} from './albaCoachAnatomyAvatar';
import { BASE_STANDING_POSE } from './albaMascotPoses';

describe('albaCoachAnatomyAvatar — Coach 3D vestido, pintado y riggeado desde anatomía 3D', () => {
  it('clasifica y pinta con precisión camiseta Alba, cuello naranja, muñequeras, short deportivo, calcetines, tenis, cabello y piel', () => {
    expect(classifyCoachAnatomyVertex(0, 1.59, -0.02, 0, 0.9, -0.1).zone).toBe('hair');
    expect(classifyCoachAnatomyVertex(0.025, 1.52, 0.095, 0, 0, 1).zone).toBe('eyebrow');
    expect(classifyCoachAnatomyVertex(0, 1.456, 0.102, 0, 0, 1).zone).toBe('lips');
    expect(classifyCoachAnatomyVertex(0.03, 1.48, 0.098, 0.2, 0, 0.98).zone).toBe('skin');
    expect(classifyCoachAnatomyVertex(0, 1.2, 0.115, 0, 0, 1).zone).toBe('shirt_base');
    expect(classifyCoachAnatomyVertex(0, 1.33, 0.08, 0, 0.2, 0.98).zone).toBe('shirt_collar');
    expect(classifyCoachAnatomyVertex(0.22, 1.105, 0.01, 1, 0, 0).zone).toBe('shirt_accent');
    expect(classifyCoachAnatomyVertex(0.27, 0.815, 0.01, 1, 0, 0).zone).toBe('wristband');
    expect(classifyCoachAnatomyVertex(0.28, 0.72, 0.01, 1, 0, 0).zone).toBe('skin');
    expect(classifyCoachAnatomyVertex(0.06, 0.89, 0.09, 0, 0, 1).zone).toBe('shorts_waist');
    expect(classifyCoachAnatomyVertex(0.07, 0.72, 0.08, 0, 0, 1).zone).toBe('shorts_base');
    expect(classifyCoachAnatomyVertex(0.08, 0.35, 0.06, 0, 0, 1).zone).toBe('skin');
    expect(classifyCoachAnatomyVertex(0.08, 0.12, 0.05, 0, 0, 1).zone).toBe('sock_base');
    expect(classifyCoachAnatomyVertex(0.08, 0.158, 0.05, 0, 0, 1).zone).toBe('sock_accent');
    expect(classifyCoachAnatomyVertex(0.08, 0.018, 0.06, 0, 0, 1).zone).toBe('shoe_sole');
    expect(classifyCoachAnatomyVertex(0.08, 0.055, 0.05, 0.2, 0.5, 0.8).zone).toBe('shoe_laces');
  });

  it('asigna pesos de skinning normalizados (suma = 1) con separación limpia entre torso, brazos y piernas', () => {
    const samplePoints: Array<[number, number, number]> = [
      [0, 1.54, 0.04], // Cabeza
      [0, 1.18, 0.1], // Pecho
      [0.24, 1.08, 0], // Brazo izquierdo superior
      [0.27, 0.9, 0], // Antebrazo izquierdo
      [-0.28, 0.72, 0], // Mano derecha
      [0.085, 0.58, 0.05], // Muslo izquierdo
      [-0.085, 0.26, -0.04], // Pantorrilla derecha
      [0.085, 0.03, 0.08], // Pie izquierdo
    ];

    for (const [x, y, z] of samplePoints) {
      const { weights } = computeCoachSkinWeights(x, y, z);
      const sum = weights[0] + weights[1] + weights[2] + weights[3];
      expect(sum).toBeCloseTo(1, 5);
      for (const w of weights) {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeLessThanOrEqual(1);
      }
    }

    // Brazo izquierdo inferior no contamina torso ni brazo derecho
    const leftForearm = computeCoachSkinWeights(0.26, 0.89, 0);
    expect(leftForearm.indices[0]).toBe(COACH_BONE_INDEX.L_ELBOW);
    expect(leftForearm.indices).not.toContain(COACH_BONE_INDEX.TORSO);
    expect(leftForearm.indices).not.toContain(COACH_BONE_INDEX.R_ELBOW);

    // Pierna izquierda no contamina pierna derecha
    const leftShin = computeCoachSkinWeights(0.085, 0.25, 0);
    expect(leftShin.indices[0]).toBe(COACH_BONE_INDEX.L_KNEE);
    expect(leftShin.indices).not.toContain(COACH_BONE_INDEX.R_KNEE);
    expect(leftShin.indices).not.toContain(COACH_BONE_INDEX.R_HIP);

    // Cabeza responde al hueso HEAD
    const headTop = computeCoachSkinWeights(0, 1.56, 0);
    expect(headTop.indices[0]).toBe(COACH_BONE_INDEX.HEAD);
    expect(headTop.weights[0]).toBeCloseTo(1, 5);
  });

  it('construye un SkinnedMesh vestido con 15 huesos, aplica poses biomecánicas y devuelve anclajes de mano válidos', () => {
    const mockScene = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 1.8, 0.34, 4, 16, 4),
      new THREE.MeshStandardMaterial()
    );
    body.position.set(0, 0.9, 0);
    mockScene.add(body);

    const coach = buildAlbaAnatomyCoachFromScene(mockScene, { enableShadows: false });

    expect(coach.boneCount).toBe(15);
    expect(coach.skinnedMesh.isSkinnedMesh).toBe(true);
    expect((coach.skinnedMesh.material as THREE.MeshStandardMaterial).vertexColors).toBe(true);
    expect(coach.skinnedMesh.geometry.getIndex()).toBeTruthy();
    expect(coach.skinnedMesh.geometry.getAttribute('position').count).toBe(
      body.geometry.getAttribute('position').count
    );
    expect(coach.skinnedMesh.geometry.getAttribute('color')).toBeTruthy();
    expect(coach.skinnedMesh.geometry.getAttribute('skinIndex')).toBeTruthy();
    expect(coach.skinnedMesh.geometry.getAttribute('skinWeight')).toBeTruthy();

    // Aplicar pose base y pose de curl de bíceps
    coach.applyPose(BASE_STANDING_POSE, 0, 0.2, 0);
    const leftHand = new THREE.Vector3();
    const rightHand = new THREE.Vector3();
    coach.getHandWorldPositions(leftHand, rightHand);

    expect(Number.isFinite(leftHand.x)).toBe(true);
    expect(Number.isFinite(rightHand.x)).toBe(true);
    expect(leftHand.x).toBeGreaterThan(0.1);
    expect(rightHand.x).toBeLessThan(-0.1);

    const curledYBefore = leftHand.y;
    coach.applyPose(
      {
        ...BASE_STANDING_POSE,
        leftElbowX: -2.0,
        rightElbowX: -2.0,
      },
      0,
      0,
      0
    );
    coach.getHandWorldPositions(leftHand, rightHand);
    expect(leftHand.y).toBeGreaterThan(curledYBefore + 0.15);

    expect(() => coach.dispose()).not.toThrow();
    body.geometry.dispose();
    (body.material as THREE.Material).dispose();
  });
});
