// @vitest-environment jsdom
import React from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { FEATURES } from '../config/features';
import { applyEquipmentRules } from './equipmentRules';
import { AiCoachAvatar3D } from '../components/AiCoachAvatar3D';

vi.mock('../components/AlbaMascot3D', () => ({
  AlbaMascot3D: ({ pose, ariaLabel }: { pose?: string; ariaLabel?: string }) => (
    <div data-testid="mock-alba-mascot-3d" data-pose={pose} aria-label={ariaLabel} />
  ),
}));

afterEach(() => {
  cleanup();
});

describe('FEATURES, applyEquipmentRules y AiCoachAvatar3D', () => {
  it('mantiene ENABLE_EXERCISE_3D_VIEW en false y ENABLE_AI_3D_AVATAR en true', () => {
    expect(FEATURES.ENABLE_EXERCISE_3D_VIEW).toBe(false);
    expect(FEATURES.ENABLE_AI_3D_AVATAR).toBe(true);
  });

  it('applyEquipmentRules oculta la barra del banco en ejercicios con mancuernas y viceversa', () => {
    const scene = new THREE.Scene();

    const bench = new THREE.Group();
    bench.name = 'Bench_press_0';

    const benchBarbell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.5),
      new THREE.MeshBasicMaterial()
    );
    benchBarbell.userData.type = 'barbell';
    bench.add(benchBarbell);

    const dumbbellL = new THREE.Group();
    dumbbellL.userData.type = 'dumbbell';
    const dumbbellR = new THREE.Group();
    dumbbellR.userData.type = 'dumbbell';

    scene.add(bench, dumbbellL, dumbbellR);

    // Con mancuernas -> barra oculta, mancuernas visibles
    const dbResult = applyEquipmentRules(scene, 'dumbbell');
    expect(dbResult.barbellsUpdated).toBe(1);
    expect(dbResult.dumbbellsUpdated).toBe(2);
    expect(benchBarbell.visible).toBe(false);
    expect(dumbbellL.visible).toBe(true);
    expect(dumbbellR.visible).toBe(true);

    // Con barra -> barra visible, mancuernas ocultas
    applyEquipmentRules(scene, 'barbell');
    expect(benchBarbell.visible).toBe(true);
    expect(dumbbellL.visible).toBe(false);
    expect(dumbbellR.visible).toBe(false);

    // Con máquina o peso corporal -> ambos ocultos
    applyEquipmentRules(scene, 'machine');
    expect(benchBarbell.visible).toBe(false);
    expect(dumbbellL.visible).toBe(false);

    applyEquipmentRules(scene, 'bodyweight');
    expect(benchBarbell.visible).toBe(false);
    expect(dumbbellR.visible).toBe(false);

    benchBarbell.geometry.dispose();
    (benchBarbell.material as THREE.Material).dispose();
  });

  it('AiCoachAvatar3D renderiza activo y mapea idle, thinking, talking y celebrating correctamente', () => {
    const { rerender } = render(<AiCoachAvatar3D state="idle" />);
    expect(screen.getByTestId('ai-coach-avatar-3d').getAttribute('data-avatar-clip')).toBe('Idle');
    expect(screen.getByTestId('mock-alba-mascot-3d').getAttribute('data-pose')).toBe('idle');

    rerender(<AiCoachAvatar3D state="thinking" />);
    expect(screen.getByTestId('ai-coach-avatar-3d').getAttribute('data-avatar-clip')).toBe('Thinking');
    expect(screen.getByTestId('mock-alba-mascot-3d').getAttribute('data-pose')).toBe('thinking');

    rerender(<AiCoachAvatar3D state="talking" />);
    expect(screen.getByTestId('ai-coach-avatar-3d').getAttribute('data-avatar-clip')).toBe('Talking');
    expect(screen.getByTestId('mock-alba-mascot-3d').getAttribute('data-pose')).toBe('talking');

    rerender(<AiCoachAvatar3D state="celebrating" />);
    expect(screen.getByTestId('ai-coach-avatar-3d').getAttribute('data-avatar-clip')).toBe('Celebrate');
    expect(screen.getByTestId('mock-alba-mascot-3d').getAttribute('data-pose')).toBe('cheering');
  });
});
