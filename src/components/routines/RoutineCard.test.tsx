// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RoutineFolder, WorkoutRoutine } from '../../types';
import { RoutineCard } from './RoutineCard';

afterEach(() => {
  cleanup();
});

const SAMPLE_FOLDERS: RoutineFolder[] = [
  { id: 'fld-1', userId: 'u-1', name: 'Bloque Hipertrofia', order: 0 },
];

const SAMPLE_ROUTINE: WorkoutRoutine = {
  id: 'rutina-1',
  userId: 'u-1',
  title: 'Empuje Fuerza',
  focus: 'hypertrophy',
  methodologyId: 'ppl',
  folderId: 'fld-1',
  scheduledDays: ['lun', 'jue'],
  estimatedMinutes: 55,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex-1',
      name: 'Press de banca plano con barra',
      muscleGroup: 'Pecho',
      sets: 4,
      reps: '6-8',
      weightKg: 70,
      restSeconds: 150,
    },
    {
      id: 'ex-2',
      name: 'Press militar con barra',
      muscleGroup: 'Hombros',
      sets: 3,
      reps: '8-10',
      weightKg: 45,
      restSeconds: 120,
    },
    {
      id: 'ex-3',
      name: 'Elevaciones laterales con mancuernas',
      muscleGroup: 'Hombros',
      sets: 3,
      reps: '12-15',
      weightKg: 10,
      restSeconds: 75,
    },
    {
      id: 'ex-4',
      name: 'Extensión de tríceps en polea',
      muscleGroup: 'Brazos',
      sets: 3,
      reps: '12-15',
      weightKg: 25,
      restSeconds: 75,
    },
  ],
};

describe('RoutineCard', () => {
  it('muestra título, nivel inferido, primeros 3 ejercicios, mapa SVG, duración e inicia sesión', () => {
    const onStart = vi.fn();
    const { container } = render(
      <RoutineCard
        routine={SAMPLE_ROUTINE}
        fallbackLevel="intermediate"
        folders={SAMPLE_FOLDERS}
        onStart={onStart}
        onEdit={vi.fn()}
        onDuplicate={vi.fn()}
        onMoveToFolder={vi.fn()}
        onShare={vi.fn()}
        onExportPdf={vi.fn()}
        onToggleArchive={vi.fn()}
        onRequestDelete={vi.fn()}
      />
    );

    expect(screen.getByText('Empuje Fuerza')).toBeTruthy();
    expect(screen.getByText('INTERMEDIO')).toBeTruthy();
    expect(screen.getByText(/4 ejercicios \| 13 series/i)).toBeTruthy();
    expect(screen.getByText(/1\. Press de banca plano con barra/i)).toBeTruthy();
    expect(screen.getByText(/\+1 ejercicio más/i)).toBeTruthy();
    expect(screen.getByText('~55 min')).toBeTruthy();
    expect(container.querySelector('[data-muscle="pecho"]')?.getAttribute('fill')).toBe('#F04E23');

    fireEvent.click(screen.getByRole('button', { name: /INICIAR/i }));
    expect(onStart).toHaveBeenCalledWith(SAMPLE_ROUTINE);
  });

  it('abre menú contextual ⋮ y dispara Editar, Duplicar, Archivar y Eliminar', () => {
    const onEdit = vi.fn();
    const onDuplicate = vi.fn();
    const onToggleArchive = vi.fn();
    const onRequestDelete = vi.fn();

    render(
      <RoutineCard
        routine={SAMPLE_ROUTINE}
        fallbackLevel="advanced"
        folders={SAMPLE_FOLDERS}
        onStart={vi.fn()}
        onEdit={onEdit}
        onDuplicate={onDuplicate}
        onMoveToFolder={vi.fn()}
        onShare={vi.fn()}
        onExportPdf={vi.fn()}
        onToggleArchive={onToggleArchive}
        onRequestDelete={onRequestDelete}
      />
    );

    const openMenu = () =>
      fireEvent.click(screen.getByRole('button', { name: /Opciones de Empuje Fuerza/i }));

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Editar/i }));
    expect(onEdit).toHaveBeenCalledWith(SAMPLE_ROUTINE);

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Duplicar/i }));
    expect(onDuplicate).toHaveBeenCalledWith(SAMPLE_ROUTINE);

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Archivar/i }));
    expect(onToggleArchive).toHaveBeenCalledWith(SAMPLE_ROUTINE);

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Eliminar/i }));
    expect(onRequestDelete).toHaveBeenCalledWith(SAMPLE_ROUTINE);
  });
});
