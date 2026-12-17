// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UserProfile } from '../../types';
import { AiRoutineWizardModal } from './AiRoutineWizardModal';

vi.mock('../../services/albaIntelligenceService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/albaIntelligenceService')>();
  return {
    ...actual,
    requestHybridCoachPlan: vi.fn().mockResolvedValue({
      status: 'fallback',
      sourceMode: 'local_deterministic',
    }),
  };
});

vi.mock('../../trainingEngine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../trainingEngine')>();
  return {
    ...actual,
    requestTrainingProgramExplanation: vi.fn().mockResolvedValue({
      explanation: 'Plan validado determinísticamente.',
    }),
  };
});

afterEach(() => {
  cleanup();
});

const SAMPLE_PROFILE: UserProfile = {
  uid: 'u-wizard-1',
  displayName: 'Alba Atleta',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '09:00',
  lastAttendanceDate: '',
};

describe('AiRoutineWizardModal', () => {
  it('recorre los 8 pasos con sliders musculares y muestra vista previa editable + "¿Por qué esta rutina?"', async () => {
    render(
      <AiRoutineWizardModal
        profile={SAMPLE_PROFILE}
        latestWeightKg={74}
        folders={[]}
        customExercises={[]}
        onSaveCustomExercise={vi.fn()}
        onSaveRoutine={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText(/Paso 1 de 8/i)).toBeTruthy();

    // Steps 1 -> 6
    for (let s = 1; s < 7; s += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));
    }

    // Step 7: Muscle priority sliders
    expect(screen.getByText(/Ajusta tus 7 prioridades musculares/i)).toBeTruthy();
    const chestSlider = screen.getByLabelText(/Prioridad muscular Pecho/i) as HTMLInputElement;
    fireEvent.change(chestSlider, { target: { value: '5' } });
    expect(chestSlider.value).toBe('5');

    // Step 8: Methodology + Generate
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));
    expect(screen.getByText(/Paso 8 de 8/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Generar mi rutina/i }));

    await waitFor(
      () => {
        expect(screen.getByText(/¿Por qué esta rutina\?/i)).toBeTruthy();
      },
      { timeout: 5000 }
    );

    expect(screen.getByText(/Pecho \(5\/5\)/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ajustar respuestas/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Regenerar/i })).toBeTruthy();
  });

  it('soporta objetivo principal Planche + secundario Front Lever, evalúa cada skill y dolor en Paso 2 y muestra reparto, criterios y huecos sin relleno', async () => {
    render(
      <AiRoutineWizardModal
        profile={SAMPLE_PROFILE}
        latestWeightKg={72}
        folders={[]}
        customExercises={[]}
        onSaveCustomExercise={vi.fn()}
        onSaveRoutine={vi.fn()}
        onClose={vi.fn()}
      />
    );

    // Step 1: Select Planche primary + Front Lever secondary
    fireEvent.click(screen.getByRole('button', { name: /Planche \(Skills calistenia\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Front Lever$/i }));
    expect(screen.getByText(/Reparto: 60% principal · 40% secundario/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    // Step 2: Independent skill evaluations + joint pain question
    expect(screen.getByText(/Evaluación previa por habilidad seleccionada/i)).toBeTruthy();
    expect(screen.getByText(/¿Tienes dolor o molestias articulares actualmente\?/i)).toBeTruthy();

    const plancheLevel = screen.getByLabelText(/Nivel actual en Planche/i) as HTMLSelectElement;
    const flLevel = screen.getByLabelText(/Nivel actual en Front Lever/i) as HTMLSelectElement;
    fireEvent.change(plancheLevel, { target: { value: 'tuck' } });
    fireEvent.change(flLevel, { target: { value: 'adv_tuck' } });

    // Steps 2 -> 5 (Equipment)
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i })); // -> 3
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i })); // -> 4
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i })); // -> 5

    // Deselect pull bar & gym so Front Lever lacks pull bar/rings/bands/gym -> triggers honest gap report
    fireEvent.click(screen.getByRole('button', { name: /Gimnasio completo/i }));
    fireEvent.click(screen.getByRole('button', { name: /Barra fija de dominadas/i }));

    // Steps 5 -> 8
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i })); // -> 6
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i })); // -> 7
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i })); // -> 8

    fireEvent.click(screen.getByRole('button', { name: /Generar mi rutina/i }));

    await waitFor(
      () => {
        expect(screen.getByText(/Planche \(60%\) · Front Lever \(40%\)/i)).toBeTruthy();
      },
      { timeout: 5000 }
    );

    expect(screen.getByText(/Evaluación por habilidad y criterios para avanzar/i)).toBeTruthy();
    expect(screen.getAllByText(/Criterio de avance:/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Sin relleno: ejercicios o modalidades faltantes/i)).toBeTruthy();
    expect(screen.getAllByLabelText(/Objetivo al que sirve para/i).length).toBeGreaterThan(0);
  });

  it('permite elegir Preparación física por deporte (LA28), filtrar deportes y mostrar resumen del deporte + aviso de salud', async () => {
    render(
      <AiRoutineWizardModal
        profile={SAMPLE_PROFILE}
        latestWeightKg={74}
        folders={[]}
        customExercises={[]}
        onSaveCustomExercise={vi.fn()}
        onSaveRoutine={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Preparación física por deporte \(LA28/i })
    );
    const searchInput = screen.getByLabelText(/Buscar deporte objetivo/i);
    fireEvent.change(searchInput, { target: { value: 'voleibol' } });
    fireEvent.click(screen.getByRole('button', { name: /Voleibol \(sala y playa\)/i }));

    for (let s = 1; s < 8; s += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));
    }
    fireEvent.click(screen.getByRole('button', { name: /Generar mi rutina/i }));

    await waitFor(
      () => {
        expect(screen.getByText(/Preparación deportiva: Voleibol/i)).toBeTruthy();
      },
      { timeout: 5000 }
    );
    expect(screen.getByText(/Aviso de salud:/i)).toBeTruthy();
  });

  it('muestra datos reales conectados en Paso 2 y nunca inventa peso ni marcas faltantes', () => {
    render(
      <AiRoutineWizardModal
        profile={SAMPLE_PROFILE}
        logs={[
          {
            id: 'a-1',
            userId: SAMPLE_PROFILE.uid,
            dateKey: '2026-12-09',
            routineId: 'r-1',
            routineName: 'Fuerza Base',
            durationMinutes: 55,
          },
        ]}
        liftLogs={[
          {
            id: 'l-1',
            userId: SAMPLE_PROFILE.uid,
            dateKey: '2026-12-09',
            exerciseName: 'Press de banca plano con barra',
            muscleGroup: 'Pecho',
            sets: 4,
            reps: 5,
            weightKg: 90,
          },
        ]}
        folders={[]}
        customExercises={[]}
        onSaveCustomExercise={vi.fn()}
        onSaveRoutine={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));
    expect(screen.getByText(/Datos reales conectados y evaluación opcional/i)).toBeTruthy();
    expect(screen.getByText(/Sin registro/i)).toBeTruthy();
    expect(screen.getByText(/Banca e1RM: 105 kg/i)).toBeTruthy();
    const pullUpsInput = screen.getByLabelText(
      /Dominadas máximas estrictas \(opcional\)/i
    ) as HTMLInputElement;
    expect(pullUpsInput.value).toBe('');
  });
});


