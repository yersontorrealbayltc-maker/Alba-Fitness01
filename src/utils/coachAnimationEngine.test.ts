import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  COACH_DEFAULT_MAX_FPS,
  CoachAnimationEngine,
  disposeObject3DResources,
  optimizeAnimationClip,
} from './coachAnimationEngine';

describe('coachAnimationEngine — motor optimizado 30 FPS, crossfades y limpieza de keyframes', () => {
  it('optimiza clips eliminando keyframes redundantes sin corromper QuaternionKeyframeTrack ni VectorKeyframeTrack', () => {
    const posTrack = new THREE.VectorKeyframeTrack(
      'Pelvis.position',
      [0, 0.1, 0.2, 0.3, 0.4, 0.5],
      [
        0, 0, 0,
        0, 0, 0, // redundante en meseta inicial
        0, 0, 0, // rodilla de salida de meseta (debe conservarse)
        0, 0.5, 0,
        0, 0.5, 0, // redundante antes del final? no, salida o final
        0, 0.5, 0,
      ]
    );

    const rotTrack = new THREE.QuaternionKeyframeTrack(
      'Torso.quaternion',
      [0, 0.25, 0.5, 0.75, 1.0],
      [
        0, 0, 0, 1,
        0, 0, 0, 1,
        0, 0, 0, 1,
        0, 0.38268, 0, 0.92388,
        0, 0.38268, 0, 0.92388,
      ]
    );

    const morphTrack = new THREE.NumberKeyframeTrack(
      'Face.morphTargetInfluences[0]',
      [0, 0.2, 0.4, 0.6, 0.8],
      [0, 0, 0, 0, 0]
    );

    const rawClip = new THREE.AnimationClip('squat', 1.0, [posTrack, rotTrack, morphTrack]);
    const optimized = optimizeAnimationClip(rawClip);

    expect(optimized.name).toBe('squat');
    expect(optimized.duration).toBe(1.0);
    expect(optimized.tracks[0]).toBeInstanceOf(THREE.VectorKeyframeTrack);
    expect(optimized.tracks[1]).toBeInstanceOf(THREE.QuaternionKeyframeTrack);
    expect(optimized.tracks[2]).toBeInstanceOf(THREE.NumberKeyframeTrack);

    // Keyframes internos redundantes eliminados, extremos preservados
    expect(optimized.tracks[0].times.length).toBeLessThan(posTrack.times.length);
    expect(optimized.tracks[0].times[0]).toBe(0);
    expect(optimized.tracks[0].times[optimized.tracks[0].times.length - 1]).toBe(0.5);

    expect(optimized.tracks[1].times.length).toBeLessThan(rotTrack.times.length);
    expect(optimized.tracks[1].times[0]).toBe(0);
    expect(optimized.tracks[1].times[optimized.tracks[1].times.length - 1]).toBe(1.0);

    // Una pista completamente constante se compacta exactamente a 2 keyframes (inicio y fin)
    expect(optimized.tracks[2].times.length).toBe(2);
    expect(optimized.tracks[2].times[0]).toBeCloseTo(0, 5);
    expect(optimized.tracks[2].times[1]).toBeCloseTo(0.8, 5);
  });

  it('limita la tasa de actualización a 30 FPS, pausa al ocultarse, hace crossfade y libera recursos GPU', () => {
    const fakeRenderer = {} as THREE.WebGLRenderer;
    const engine = new CoachAnimationEngine(fakeRenderer, { maxFps: COACH_DEFAULT_MAX_FPS });

    const root = new THREE.Group();
    const geom = new THREE.BoxGeometry(1, 1, 1);
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = 'CoachBody';
    root.add(mesh);

    const geomDisposeSpy = vi.spyOn(geom, 'dispose');
    const matDisposeSpy = vi.spyOn(mat, 'dispose');
    const texDisposeSpy = vi.spyOn(tex, 'dispose');

    const idleClip = new THREE.AnimationClip('idle', 1, [
      new THREE.VectorKeyframeTrack('CoachBody.position', [0, 1], [0, 0, 0, 0, 0.1, 0]),
    ]);
    const squatClip = new THREE.AnimationClip('squat', 1, [
      new THREE.VectorKeyframeTrack('CoachBody.position', [0, 1], [0, 0, 0, 0, -0.3, 0]),
    ]);

    engine.attachPreloadedModel(root, [idleClip, squatClip]);
    expect(mesh.frustumCulled).toBe(true);
    expect(mesh.castShadow).toBe(false);

    expect(engine.playExercise('idle')).toBe(true);
    const idleAction = engine.currentAction;
    expect(idleAction).toBeTruthy();

    const crossFadeSpy = vi.spyOn(idleAction!, 'crossFadeTo');
    expect(engine.playExercise('SQUAT', 0.25)).toBe(true);
    expect(crossFadeSpy).toHaveBeenCalledTimes(1);
    expect(engine.currentAction).not.toBe(idleAction);

    // 30 FPS => ~33.33ms mínimo entre frames
    expect(engine.update(1000)).toBe(true);
    expect(engine.update(1010)).toBe(false); // 10ms < 33.3ms -> saltado
    expect(engine.update(1025)).toBe(false); // 25ms < 33.3ms -> saltado
    expect(engine.update(1035)).toBe(true); // 35ms >= 33.3ms -> renderizado

    // Visibilidad: pausa y reanuda limpio
    engine.setVisible(false);
    expect(engine.mixer?.timeScale).toBe(0);
    expect(engine.update(1200)).toBe(false);

    engine.setVisible(true);
    expect(engine.mixer?.timeScale).toBe(1);
    expect(engine.update(1250)).toBe(true);

    // Liberación completa de GPU (geometría, material y textura)
    engine.dispose();
    expect(geomDisposeSpy).toHaveBeenCalledTimes(1);
    expect(matDisposeSpy).toHaveBeenCalledTimes(1);
    expect(texDisposeSpy).toHaveBeenCalledTimes(1);
    expect(engine.mixer).toBeNull();
    expect(engine.model).toBeNull();
  });

  it('disposeObject3DResources limpia múltiples materiales y texturas sin errores', () => {
    const group = new THREE.Group();
    const g = new THREE.SphereGeometry(0.5, 8, 8);
    const t1 = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    const t2 = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    const m1 = new THREE.MeshStandardMaterial({ map: t1 });
    const m2 = new THREE.MeshStandardMaterial({ normalMap: t2 });
    const mesh = new THREE.Mesh(g, [m1, m2]);
    group.add(mesh);

    const t1Spy = vi.spyOn(t1, 'dispose');
    const t2Spy = vi.spyOn(t2, 'dispose');
    disposeObject3DResources(group);

    expect(t1Spy).toHaveBeenCalledTimes(1);
    expect(t2Spy).toHaveBeenCalledTimes(1);
  });
});
