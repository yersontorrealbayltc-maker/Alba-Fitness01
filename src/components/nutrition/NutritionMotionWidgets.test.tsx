// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  AnimatedMacroRings,
  AnimatedWaterVessel,
  LightConfettiBadge,
  NutritionMascotCompanion,
} from './NutritionMotionWidgets';
import {
  MAX_CONFETTI_PARTICLES,
  NUTRITION_MILESTONE_BADGES,
  resetMascot3DCanvasLeasesForTests,
} from '../../utils/nutritionMotionEngine';

// Avoid initializing Three.js WebGL context inside jsdom while verifying 3D vs 2D-lite mode
vi.mock('../AlbaMascot3D', () => ({
  AlbaMascot3D: ({ pose }: { pose: string }) => (
    <div data-testid="mock-alba-mascot-3d" data-pose={pose}>
      3D:{pose}
    </div>
  ),
}));

describe('NutritionMotionWidgets — Fase N5', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMascot3DCanvasLeasesForTests();
    Object.defineProperty(navigator, 'deviceMemory', {
      value: 8,
      configurable: true,
    });
    Object.defineProperty(navigator, 'hardwareConcurrency', {
      value: 8,
      configurable: true,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('muestra anillo de calorías + 3 macros, ámbar en exceso, mensaje 1x/día de proteína/fibra y valores finales directos con reducción de movimiento', () => {
    const { rerender } = render(
      <AnimatedMacroRings
        userId="u-n5"
        dateKey="2026-06-15"
        consumedCalories={2350}
        targetCalories={2100}
        consumedProteinG={150}
        targetProteinG={140}
        consumedCarbsG={240}
        targetCarbsG={230}
        consumedFatG={60}
        targetFatG={65}
        consumedFiberG={32}
        targetFiberG={30}
        reducedMotionOverride
      />
    );

    expect(screen.getByTestId('ring-calories').getAttribute('data-exceeded')).toBe('true');
    expect(screen.getByTestId('animated-macro-rings').getAttribute('data-reduced-motion')).toBe(
      'true'
    );
    expect(screen.getByTestId('animated-remaining-calories').textContent).toContain('+250');
    expect(screen.getByTestId('protein-goal-message').textContent).toContain('Proteína lograda');
    expect(screen.getByTestId('fiber-goal-message').textContent).toContain('Fibra lograda');

    // Re-mounting same day must not re-fire once-per-day toast
    cleanup();
    render(
      <AnimatedMacroRings
        userId="u-n5"
        dateKey="2026-06-15"
        consumedCalories={1600}
        targetCalories={2100}
        consumedProteinG={150}
        targetProteinG={140}
        consumedCarbsG={160}
        targetCarbsG={230}
        consumedFatG={45}
        targetFatG={65}
        consumedFiberG={32}
        targetFiberG={30}
        reducedMotionOverride
      />
    );
    expect(screen.getByTestId('ring-calories').getAttribute('data-exceeded')).toBe('false');
    expect(screen.getByTestId('animated-remaining-calories').textContent).toContain('500');
    expect(screen.queryByTestId('protein-goal-message')).toBeNull();
    void rerender;
  });

  it('anima el vaso de agua y celebra la meta de hidratación una sola vez al día', () => {
    const onUpdate = vi.fn();
    const { rerender } = render(
      <AnimatedWaterVessel
        userId="u-n5"
        dateKey="2026-06-15"
        loggedMl={2000}
        targetMl={2500}
        onUpdateWaterMl={onUpdate}
        reducedMotionOverride
      />
    );

    expect(screen.getByTestId('water-vessel-fill').getAttribute('style')).toContain(
      'translateY(20%)'
    );
    expect(screen.queryByTestId('water-goal-celebration')).toBeNull();

    fireEvent.click(screen.getByTestId('water-add-500'));
    expect(onUpdate).toHaveBeenCalledWith(500);

    // Reaching target triggers celebration once
    rerender(
      <AnimatedWaterVessel
        userId="u-n5"
        dateKey="2026-06-15"
        loggedMl={2500}
        targetMl={2500}
        onUpdateWaterMl={onUpdate}
        reducedMotionOverride
      />
    );
    expect(screen.getByTestId('water-goal-celebration').textContent).toContain(
      '¡Meta de agua lograda hoy!'
    );

    // Remounting same day does NOT celebrate again
    cleanup();
    render(
      <AnimatedWaterVessel
        userId="u-n5"
        dateKey="2026-06-15"
        loggedMl={2500}
        targetMl={2500}
        onUpdateWaterMl={onUpdate}
        reducedMotionOverride
      />
    );
    expect(screen.queryByTestId('water-goal-celebration')).toBeNull();
  });

  it('renderiza confeti ligero (<= 40 partículas) en modo normal y sin partículas con reducción de movimiento', () => {
    const { rerender } = render(
      <LightConfettiBadge
        badge={NUTRITION_MILESTONE_BADGES.streak_3}
        onDismiss={vi.fn()}
        reducedMotionOverride={false}
      />
    );

    const particles = screen.getAllByTestId('confetti-particle');
    expect(particles.length).toBeGreaterThan(0);
    expect(particles.length).toBeLessThanOrEqual(MAX_CONFETTI_PARTICLES);
    expect(screen.getByTestId('nutrition-milestone-badge').textContent).toContain(
      'Racha de 3 días'
    );

    rerender(
      <LightConfettiBadge
        badge={NUTRITION_MILESTONE_BADGES.streak_7}
        onDismiss={vi.fn()}
        reducedMotionOverride
      />
    );
    expect(screen.queryByTestId('nutrition-confetti-layer')).toBeNull();
    expect(screen.getByTestId('nutrition-milestone-badge').textContent).toContain(
      'Racha de 7 días'
    );
  });

  it('mantiene un solo canvas 3D activo entre dos mascotas Alba y desactiva 3D en dispositivos de poca memoria', () => {
    render(
      <>
        <NutritionMascotCompanion
          ownerId="nutrition-home"
          reachedProtein
          reducedMotionOverride={false}
        />
        <NutritionMascotCompanion
          ownerId="food-scanner-thinking"
          isAnalyzing
          reducedMotionOverride={false}
        />
      </>
    );

    const homeMascot = screen.getByTestId('nutrition-mascot-nutrition-home');
    const scannerMascot = screen.getByTestId('nutrition-mascot-food-scanner-thinking');

    expect(homeMascot.getAttribute('data-mood')).toBe('cheering');
    expect(scannerMascot.getAttribute('data-mood')).toBe('thinking');

    // Strictly ONE 3D canvas active at once
    const active3DCount = [homeMascot, scannerMascot].filter(
      (el) => el.getAttribute('data-render-mode') === '3d'
    ).length;
    expect(active3DCount).toBe(1);

    // Low-memory device disables 3D completely
    cleanup();
    Object.defineProperty(navigator, 'deviceMemory', {
      value: 2,
      configurable: true,
    });
    render(
      <NutritionMascotCompanion
        ownerId="nutrition-home"
        hasLoggedToday={false}
        reducedMotionOverride={false}
      />
    );
    const lowMemMascot = screen.getByTestId('nutrition-mascot-nutrition-home');
    expect(lowMemMascot.getAttribute('data-mood')).toBe('motivation');
    expect(lowMemMascot.getAttribute('data-render-mode')).toBe('2d-lite');
  });
});
