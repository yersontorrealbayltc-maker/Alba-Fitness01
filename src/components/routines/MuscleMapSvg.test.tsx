// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MUSCLE_REGION_IDS } from '../../utils/routineBuilderUtils';
import { MuscleMapSvg } from './MuscleMapSvg';

afterEach(() => {
  cleanup();
});

describe('MuscleMapSvg', () => {
  it('renderiza las 15 regiones anatómicas con colores primario, secundario y personalizado', () => {
    const { container } = render(
      <MuscleMapSvg
        primaryMuscles={['pecho', 'cuadriceps']}
        secondaryMuscles={['triceps']}
        muscleColors={{ dorsal: '#10B981' }}
      />
    );

    for (const region of MUSCLE_REGION_IDS) {
      expect(container.querySelector(`[data-muscle="${region}"]`)).not.toBeNull();
    }

    const pechoEl = container.querySelector('[data-muscle="pecho"]');
    const tricepsEl = container.querySelector('[data-muscle="triceps"]');
    const dorsalEl = container.querySelector('[data-muscle="dorsal"]');
    const gemelosEl = container.querySelector('[data-muscle="gemelos"]');

    expect(pechoEl?.getAttribute('fill')).toBe('#F04E23');
    expect(tricepsEl?.getAttribute('fill')).toBe('rgba(240, 78, 35, 0.28)');
    expect(dorsalEl?.getAttribute('fill')).toBe('#10B981');
    expect(gemelosEl?.getAttribute('fill')).toBe('rgba(130, 138, 150, 0.24)');
  });

  it('soporta modo compacto y modo interactivo con selección muscular', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MuscleMapSvg
        interactive
        primaryMuscles={['pecho']}
        selectedMuscle="pecho"
        onSelectMuscle={onSelect}
      />
    );

    expect(screen.getByText(/Zona seleccionada: Pecho/i)).toBeTruthy();

    const espaldaRegion = container.querySelector('[data-muscle="dorsal"]');
    expect(espaldaRegion).not.toBeNull();
    if (espaldaRegion) {
      fireEvent.click(espaldaRegion);
    }
    expect(onSelect).toHaveBeenCalledWith('dorsal');
  });
});
