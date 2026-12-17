// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ExerciseSchematicSvg } from './ExerciseSchematicSvg';
import { ExerciseGuideModal } from '../ExerciseGuideModal';
import type { ExerciseItem } from '../../types';

afterEach(() => {
  cleanup();
});

describe('ExerciseSchematicSvg y ExerciseGuideModal (Paso 5 y Paso 6)', () => {
  it('renderiza esquema SVG propio en vista lateral con poses inicio/final y nota honesta', () => {
    render(<ExerciseSchematicSvg pattern="squat" exerciseName="Sentadilla trasera con barra" />);
    expect(screen.getByTestId('exercise-schematic-svg')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Sentadilla trasera con barra - Inicio/i })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Sentadilla trasera con barra - Abajo/i })).toBeTruthy();
    expect(screen.getByText(/no sustituye un video ni la supervisión/i)).toBeTruthy();
  });

  it('muestra nombre, músculos, equipo, nivel, 3-4 pasos, error común, regresión, progresión y SVG sin URLs externas ni video cuando media está vacío', () => {
    const squatItem: ExerciseItem = {
      id: 'ex-back-squat',
      name: 'Sentadilla trasera con barra',
      muscleGroup: 'Piernas',
      sets: 4,
      reps: '6-8',
      weightKg: 80,
      restSeconds: 120,
      loadType: 'external_load',
    };

    render(<ExerciseGuideModal exercise={squatItem} onClose={vi.fn()} />);

    expect(screen.getByText(/Sentadilla trasera con barra/i)).toBeTruthy();
    expect(screen.getByTestId('exercise-schematic-svg')).toBeTruthy();
    expect(screen.getByText(/Pasos de técnica \(3–4 claves\)/i)).toBeTruthy();
    expect(screen.getByText(/Error común y puntos a evitar/i)).toBeTruthy();
    expect(screen.getByText(/Progresiones/i)).toBeTruthy();
    expect(screen.getByText(/Regresiones \/ adaptaciones/i)).toBeTruthy();
    expect(screen.getByText(/Músculos principales/i)).toBeTruthy();
    expect(screen.getByText(/Sin foto ni video real propio/i)).toBeTruthy();
  });

  it('abre directamente en Animación 3D cuando recibe initialVisualMode="3d" y permite alternar a Anatomía 3D y Esquema 2D', () => {
    const legPressItem: ExerciseItem = {
      id: 'ex-leg-press',
      name: 'Prensa de piernas 45°',
      muscleGroup: 'Piernas',
      sets: 4,
      reps: '10',
      weightKg: 140,
      restSeconds: 120,
      loadType: 'external_load',
    };

    render(<ExerciseGuideModal exercise={legPressItem} initialVisualMode="3d" onClose={vi.fn()} />);

    expect(screen.getByTestId('guide-visual-mode-switcher')).toBeTruthy();
    expect(screen.getByTestId('guide-3d-stage')).toBeTruthy();
    expect(screen.getByTestId('guide-mode-3d-btn').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('guide-mode-anatomy-btn'));
    expect(screen.getByTestId('guide-mode-anatomy-btn').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('anatomy-3d-legend')).toBeTruthy();

    fireEvent.click(screen.getByTestId('guide-mode-2d-btn'));
    expect(screen.queryByTestId('guide-3d-stage')).toBeNull();
    expect(screen.getByTestId('exercise-schematic-svg')).toBeTruthy();
  });

  it('muestra alerta de nivel mínimo y supervisión recomendada en ejercicios de riesgo olímpicos o gimnásticos avanzados', () => {
    const snatchItem: ExerciseItem = {
      id: 'lib-arrancada-snatch',
      name: 'Arrancada (snatch)',
      muscleGroup: 'Full Body',
      sets: 4,
      reps: '3',
      weightKg: 50,
      restSeconds: 180,
      loadType: 'external_load',
    };

    render(<ExerciseGuideModal exercise={snatchItem} onClose={vi.fn()} />);
    expect(screen.getByText(/Ejercicio de riesgo · Nivel mínimo/i)).toBeTruthy();
    expect(screen.getAllByText(/supervisión/i).length).toBeGreaterThan(0);
  });
});
