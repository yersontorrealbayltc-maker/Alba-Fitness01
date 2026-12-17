// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MealSportsGoalAnalysisCard } from './MealSportsGoalAnalysisCard';
import {
  evaluateMealAgainstGoalAndSport,
  type MealTimingContext,
} from '../../../shared/foodScannerBrain';

function InteractiveWrapper() {
  const [timing, setTiming] = useState<MealTimingContext>('dia_general');
  const evaluation = evaluateMealAgainstGoalAndSport({
    items: [
      {
        name: 'Salmón a la plancha',
        grams: 180,
        caloriesKcal: 370,
        proteinG: 40,
        carbsG: 0,
        fatG: 23,
        fiberG: 0,
        sodiumMg: 110,
        sugarsG: 0,
        source: 'usda_fdc',
        cookingMethod: 'plancha_asado',
      },
      {
        name: 'Camote al horno',
        grams: 180,
        caloriesKcal: 162,
        proteinG: 3.6,
        carbsG: 37.2,
        fatG: 0.2,
        fiberG: 5.9,
        sodiumMg: 65,
        sugarsG: 11.7,
        source: 'alba_catalog',
        cookingMethod: 'al_horno',
      },
    ],
    plan: {
      targetCalories: 2200,
      proteinG: 155,
      carbsG: 240,
      fatG: 70,
      fiberG: 30,
    },
    todayConsumed: {
      caloriesKcal: 650,
      proteinG: 45,
      carbsG: 70,
      fatG: 20,
      fiberG: 8,
    },
    sportContext: {
      goal: 'recomposition',
      weightKg: 74,
      isTrainingDay: true,
      mealTiming: timing,
    },
  });

  return (
    <MealSportsGoalAnalysisCard
      evaluation={evaluation}
      selectedTiming={timing}
      onSelectTiming={setTiming}
    />
  );
}

describe('MealSportsGoalAnalysisCard — Análisis nutricional y deportivo interactivo', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra impacto en el presupuesto diario y actualiza el análisis deportivo al cambiar el momento en 1 toque', () => {
    render(<InteractiveWrapper />);

    expect(screen.getByTestId('meal-sports-goal-analysis')).toBeTruthy();
    expect(screen.getByTestId('meal-daily-budget-impact').textContent).toContain('Te quedarían 1018 kcal');
    expect(screen.getByTestId('meal-sports-goal-analysis').textContent).toContain('Valores orientativos editables');

    // Switch to pre-workout -> detects higher fat (23.2 g) for immediate pre-workout
    fireEvent.click(screen.getByTestId('meal-timing-btn-pre_entreno'));
    expect(screen.getByTestId('meal-timing-btn-pre_entreno').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('meal-sports-goal-analysis').textContent?.toLowerCase()).toContain('grasa');

    // Switch to post-workout -> recognizes solid protein + carb recovery
    fireEvent.click(screen.getByTestId('meal-timing-btn-post_entreno'));
    expect(screen.getByTestId('meal-timing-btn-post_entreno').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('meal-sports-goal-analysis').textContent?.toLowerCase()).toContain('post-entreno');
  });
});
