// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LiftLog, UserProfile, WorkoutRoutine } from '../../types';

vi.mock('../../services/gymService', () => ({
  subscribeBodyMeasurements: vi.fn((_uid: string, cb: (list: unknown[]) => void) => {
    cb([
      {
        id: 'bm-1',
        userId: 'u1',
        dateKey: '2026-12-01',
        waistCm: 84,
        neckCm: 38,
        chestCm: 102,
      },
      {
        id: 'bm-2',
        userId: 'u1',
        dateKey: '2026-12-08',
        waistCm: 82,
        neckCm: 38,
        chestCm: 103,
      },
    ]);
    return () => {};
  }),
  subscribeProgressPhotos: vi.fn((_uid: string, cb: (list: unknown[]) => void) => {
    cb([
      {
        id: 'ph-2',
        userId: 'u1',
        dateKey: '2026-12-08',
        pose: 'front',
        photoUrl: 'https://example.com/after.jpg',
        visibility: 'private',
      },
      {
        id: 'ph-1',
        userId: 'u1',
        dateKey: '2026-11-01',
        pose: 'front',
        photoUrl: 'https://example.com/before.jpg',
        visibility: 'private',
      },
    ]);
    return () => {};
  }),
  saveBodyMeasurementLog: vi.fn().mockResolvedValue(undefined),
  deleteBodyMeasurementLog: vi.fn().mockResolvedValue(undefined),
  saveProgressPhotoRecord: vi.fn().mockResolvedValue('ph-new'),
  deleteProgressPhotoRecord: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../utils/storageUpload', () => ({
  uploadMediaWithFallback: vi.fn().mockResolvedValue('https://example.com/uploaded.jpg'),
}));

vi.mock('../../utils/progressExport', () => ({
  triggerTextFileDownload: vi.fn(),
}));

import { WorkoutSummaryModal } from './WorkoutSummaryModal';
import { ExerciseProgressAndRanksModal } from './ExerciseProgressAndRanksModal';
import { BodyMeasurementsSection } from '../progress/BodyMeasurementsSection';
import {
  deleteBodyMeasurementLog,
  saveBodyMeasurementLog,
} from '../../services/gymService';
import { triggerTextFileDownload } from '../../utils/progressExport';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.clearAllMocks();
});

const SAMPLE_ROUTINE: WorkoutRoutine = {
  id: 'rut-1',
  userId: 'u1',
  title: 'Empuje A',
  focus: 'hypertrophy',
  scheduledDays: ['L', 'J'],
  estimatedMinutes: 50,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex-1',
      name: 'Press Banca',
      muscleGroup: 'Pecho',
      sets: 3,
      reps: '8-10',
      weightKg: 80,
      restSeconds: 120,
    },
  ],
};

const SAMPLE_PROFILE: UserProfile = {
  uid: 'u1',
  displayName: 'Alex Alba',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '2026-12-08',
  heightCm: 178,
  age: 28,
  sex: 'male',
};

const SAMPLE_LIFTS: LiftLog[] = [
  {
    id: 'l1',
    userId: 'u1',
    exerciseName: 'Press Banca',
    muscleGroup: 'Pecho',
    weightKg: 80,
    sets: 3,
    reps: 8,
    dateKey: '2026-11-25',
  },
  {
    id: 'l2',
    userId: 'u1',
    exerciseName: 'Press Banca',
    muscleGroup: 'Pecho',
    weightKg: 90,
    sets: 3,
    reps: 8,
    dateKey: '2026-12-08',
  },
];

describe('Fase 2 UI components', () => {
  it('WorkoutSummaryModal renders KPIs, allows title update, applies progression, and triggers share', async () => {
    const onUpdateTitle = vi.fn().mockResolvedValue(undefined);
    const onApplyProgression = vi.fn().mockResolvedValue(undefined);
    const onShareToCommunity = vi.fn();
    const onClose = vi.fn();

    render(
      <WorkoutSummaryModal
        routine={SAMPLE_ROUTINE}
        elapsedMinutes={48}
        completedSetsCount={9}
        totalSetsCount={9}
        totalVolumeKg={3450}
        achievedPrs={[
          {
            exerciseName: 'Press Banca',
            pr: {
              isPr: true,
              kind: 'weight',
              valueLabel: '90kg × 8',
              deltaLabel: '+10kg',
            },
          },
        ]}
        suggestions={[
          {
            exerciseId: 'ex-1',
            exerciseName: 'Press Banca',
            previousWeightKg: 80,
            suggestedWeightKg: 82.5,
            previousReps: '8-10',
            suggestedReps: '8-10',
            reason: 'Alcanzaste 10 reps en todas tus series.',
            readyToProgress: true,
          },
        ]}
        onUpdateRoutineTitle={onUpdateTitle}
        onApplyProgression={onApplyProgression}
        onShareToCommunity={onShareToCommunity}
        onClose={onClose}
      />
    );

    expect(screen.getByText('48 min')).toBeTruthy();
    expect(screen.getByText('9/9')).toBeTruthy();
    expect(screen.getByText(/90kg × 8/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Título de la sesión'), {
      target: { value: 'Empuje Pecho PR' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onUpdateTitle).toHaveBeenCalledWith('Empuje Pecho PR'));

    fireEvent.click(screen.getByRole('button', { name: /Aplicar a rutina/i }));
    await waitFor(() =>
      expect(onApplyProgression).toHaveBeenCalledWith([
        { exerciseId: 'ex-1', weightKg: 82.5, reps: '8-10' },
      ])
    );

    fireEvent.click(screen.getByRole('button', { name: /Compartir en Alba Social/i }));
    expect(onClose).toHaveBeenCalled();
    expect(onShareToCommunity).toHaveBeenCalled();
  });

  it('ExerciseProgressAndRanksModal displays 3 PR cards and switches to Alba Ranks tab', () => {
    render(
      <ExerciseProgressAndRanksModal
        profile={SAMPLE_PROFILE}
        liftLogs={SAMPLE_LIFTS}
        routines={[SAMPLE_ROUTINE]}
        latestWeightKg={76}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('90 kg')).toBeTruthy();
    expect(screen.getByText('114 kg')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Gráfica de progresión de Press Banca/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Explicación de 1RM Estimado/i }));
    expect(screen.getByText(/Fórmula|Epley/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Rangos Alba/i }));
    expect(screen.getByText('Rango Global Alba Fitness')).toBeTruthy();
    expect(screen.getByText(/1 ejercicios medidos/i)).toBeTruthy();
  });

  it('BodyMeasurementsSection renders trends, Before/After slider, saves measurement, and exports CSV', async () => {
    render(
      <BodyMeasurementsSection
        profile={SAMPLE_PROFILE}
        weights={[{ userId: 'u1', dateKey: '2026-12-08', weightKg: 76 }]}
        nutritionLogs={[]}
        attendanceLogs={[]}
      />
    );

    expect(screen.getByText('Comparador Antes / Después')).toBeTruthy();
    expect(screen.getByText(/-2 cm/i)).toBeTruthy();

    const waistInput = screen.getByPlaceholderText('80.5');
    fireEvent.change(waistInput, { target: { value: '81.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar medida/i }));
    await waitFor(() => expect(saveBodyMeasurementLog).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /Exportar Medidas CSV/i }));
    expect(triggerTextFileDownload).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar registro 2026-12-01' }));
    expect(deleteBodyMeasurementLog).toHaveBeenCalledWith('u1', 'bm-1');
  });
});
