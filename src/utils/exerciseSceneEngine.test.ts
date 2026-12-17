import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ExerciseSceneEngine } from './exerciseSceneEngine';

describe('ExerciseSceneEngine — carga bajo demanda por ejercicio, IK local al padre y limpieza GPU', () => {
  it('normaliza el personaje a 1.75 m apoyado en y=0, alinea characterTransform y reproduce el clip del ejercicio', async () => {
    const engine = new ExerciseSceneEngine({} as THREE.WebGLRenderer);

    const charRoot = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 3.5, 0.3),
      new THREE.MeshStandardMaterial()
    );
    mesh.position.set(0.4, 2.5, -0.3); // desplazado deliberadamente
    charRoot.add(mesh);

    const pelvis = new THREE.Bone();
    pelvis.name = 'Pelvis';
    pelvis.position.set(0, 0.8, 0);
    const leftWrist = new THREE.Bone();
    leftWrist.name = 'L_Wrist';
    leftWrist.position.set(0.3, 0.2, 0);
    pelvis.add(leftWrist);
    charRoot.add(pelvis);

    const benchClip = new THREE.AnimationClip('BenchPress', 1, [
      new THREE.VectorKeyframeTrack('Pelvis.position', [0, 1], [0, 0.8, 0, 0, 0.85, 0]),
    ]);

    engine.attachCharacter(charRoot, [benchClip]);

    // Verificar normalización: altura ~1.75 m y base en y = 0
    charRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(charRoot);
    const size = box.getSize(new THREE.Vector3());
    expect(size.y).toBeCloseTo(1.75, 2);
    expect(box.min.y).toBeCloseTo(0, 2);

    // Seleccionar ejercicio sin I/O de red (validando transformada, clip e IK)
    const spec = await engine.selectExercise('bench_press', { skipAssetLoading: true });
    expect(spec.id).toBe('bench_press');
    expect(charRoot.position.y).toBeCloseTo(spec.characterTransform.position[1], 4);

    // Aplicar IK: debe rotar L_Wrist hacia hand.L sin lanzar errores ni NaN
    const adjusted = engine.applyAnchors(spec);
    expect(adjusted).toBeGreaterThanOrEqual(1);
    expect(Number.isFinite(leftWrist.quaternion.x)).toBe(true);
    expect(Number.isFinite(leftWrist.quaternion.w)).toBe(true);

    // Respeta pausa de visibilidad y límite de 30 FPS
    expect(engine.update(undefined, 1000)).toBe(true);
    expect(engine.update(undefined, 1012)).toBe(false);
    expect(engine.update(undefined, 1040)).toBe(true);

    engine.setVisible(false);
    expect(engine.update(undefined, 1200)).toBe(false);

    // Dispose libera geometría y material del personaje
    const geoSpy = vi.spyOn(mesh.geometry, 'dispose');
    const matSpy = vi.spyOn(mesh.material as THREE.Material, 'dispose');
    engine.dispose();
    expect(geoSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
    expect(engine.character).toBeNull();
  });

  it('lanza error claro si el ejercicio no existe en el catálogo', async () => {
    const engine = new ExerciseSceneEngine({} as THREE.WebGLRenderer);
    await expect(
      engine.selectExercise('ejercicio_inexistente_xyz', { skipAssetLoading: true })
    ).rejects.toThrow(/Ejercicio no encontrado/);
    engine.dispose();
  });
});
