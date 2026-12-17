// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WorkoutRoutine } from '../../types';
import { RoutineEditorModal } from './RoutineEditorModal';

afterEach(() => {
  cleanup();
});

const BASE_ROUTINE: WorkoutRoutine = {
  id: 'edit-1',
  userId: 'u-1',
  title: 'Pecho y Tríceps Base',
  focus: 'hypertrophy',
  level: 'beginner',
  methodologyId: 'ppl',
  scheduledDays: ['lun'],
  estimatedMinutes: 45,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex-1',
      name: 'Press de banca plano con barra',
      muscleGroup: 'Pecho',
      sets: 3,
      reps: '8-12',
      weightKg: 40,
      restSeconds: 90,
      techniqueId: 'straight',
    },
  ],
};

describe('RoutineEditorModal', () => {
  it('filtra técnicas avanzadas para principiantes y permite añadir/copiar series actualizando balance en vivo', () => {
    render(
      <RoutineEditorModal
        uid="u-1"
        initialRoutine={BASE_ROUTINE}
        isNew={false}
        defaultLevel="beginner"
        folders={[]}
        customExercises={[]}
        onSaveCustomExercise={vi.fn()}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const techSelect = screen.getByLabelText(/Técnica para Press de banca plano con barra/i) as HTMLSelectElement;
    const optionValuesBeginner = Array.from(techSelect.options).map((o) => o.value);
    expect(optionValuesBeginner).not.toContain('drop_set');
    expect(optionValuesBeginner).not.toContain('rest_pause');

    // Switch routine level to advanced -> rest_pause & drop_set become available
    const levelSelect = screen.getByLabelText(/Nivel de la rutina/i);
    fireEvent.change(levelSelect, { target: { value: 'advanced' } });
    const optionValuesAdvanced = Array.from(techSelect.options).map((o) => o.value);
    expect(optionValuesAdvanced).toContain('drop_set');
    expect(optionValuesAdvanced).toContain('rest_pause');

    // Verify initial live balance readout (3 series)
    expect(screen.getByText(/3 series totales/i)).toBeTruthy();

    // Add a set row -> 4 series totales
    fireEvent.click(screen.getByRole('button', { name: /Añadir serie/i }));
    expect(screen.getByText(/4 series totales/i)).toBeTruthy();

    // Edit set 3 load and copy previous set into set 4
    const loadInput3 = screen.getByLabelText(/Carga kg serie 3/i) as HTMLInputElement;
    fireEvent.change(loadInput3, { target: { value: '55' } });
    fireEvent.click(screen.getByRole('button', { name: /Copiar serie anterior en serie 4/i }));
    const loadInput4 = screen.getByLabelText(/Carga kg serie 4/i) as HTMLInputElement;
    expect(loadInput4.value).toBe('55');
  });

  it('bloquea guardar con alerta visible si una rutina principiante incluye técnica restringida', () => {
    const blockedRoutine: WorkoutRoutine = {
      ...BASE_ROUTINE,
      level: 'beginner',
      exercises: [
        {
          ...BASE_ROUTINE.exercises[0],
          techniqueId: 'drop_set',
        },
      ],
    };

    render(
      <RoutineEditorModal
        uid="u-1"
        initialRoutine={blockedRoutine}
        isNew={false}
        defaultLevel="beginner"
        folders={[]}
        customExercises={[]}
        onSaveCustomExercise={vi.fn()}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toMatch(/requiere nivel Intermedio/i);
    const saveBtn = screen.getByRole('button', { name: /Guardar rutina/i }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
  });

  it('permite editar objetivo al que sirve, duplicar y reordenar ejercicios y conservarlo al guardar', () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <RoutineEditorModal
        uid="u-1"
        initialRoutine={BASE_ROUTINE}
        isNew={false}
        defaultLevel="intermediate"
        folders={[]}
        customExercises={[]}
        onSaveCustomExercise={vi.fn()}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );

    // Edit targetCapability on the initial exercise
    const targetInput = screen.getByLabelText(
      /Objetivo al que sirve para Press de banca plano con barra/i
    ) as HTMLInputElement;
    fireEvent.change(targetInput, {
      target: { value: 'Planche · Fuerza accesoria empuje' },
    });

    // Duplicate the exercise -> 2 exercises in list
    fireEvent.click(
      screen.getByRole('button', { name: /Duplicar Press de banca plano con barra/i })
    );
    const nameInputs = screen.getAllByPlaceholderText(/Nombre del ejercicio/i) as HTMLInputElement[];
    expect(nameInputs).toHaveLength(2);
    fireEvent.change(nameInputs[1], {
      target: { value: 'Front Lever Negatives' },
    });
    const secondTarget = screen.getByLabelText(
      /Objetivo al que sirve para Front Lever Negatives/i
    ) as HTMLInputElement;
    fireEvent.change(secondTarget, {
      target: { value: 'Front Lever · Negativas controladas' },
    });

    // Reorder: move second exercise up to index 0
    fireEvent.click(screen.getByRole('button', { name: /Subir Front Lever Negatives/i }));

    // Save routine
    fireEvent.click(screen.getByRole('button', { name: /Guardar rutina/i }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const savedRoutine = onSave.mock.calls[0][0] as WorkoutRoutine;
    expect(savedRoutine.exercises).toHaveLength(2);
    expect(savedRoutine.exercises[0].name).toBe('Front Lever Negatives');
    expect(savedRoutine.exercises[0].targetCapability).toBe('Front Lever · Negativas controladas');
    expect(savedRoutine.exercises[1].targetCapability).toBe('Planche · Fuerza accesoria empuje');
  });
});

