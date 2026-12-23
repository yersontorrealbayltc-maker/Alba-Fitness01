// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  AppBottomChrome,
  AppTopHeader,
  AppWorkspaceModeBar,
} from '../components/app/AppNavigationChrome';
import { BMICard } from '../components/BMICard';
import { BodyWeightTracker } from '../components/BodyWeightTracker';
import { HomeDashboardView } from '../components/HomeDashboardView';
import { LiftLogbookCard } from '../components/LiftLogbookCard';
import { AttendanceLog, LiftLog, UserProfile, WeightLog } from '../types';
import {
  calculateCurrentStreak,
  calculateLongestStreak,
  getTodayKey,
} from './fitnessUtils';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

const SAMPLE_PROFILE: UserProfile = {
  uid: 'u-test-1',
  displayName: 'Carlos Méndez',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  heightCm: 180,
  lastAttendanceDate: '',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
};

function makeAttendance(dateKey: string): AttendanceLog {
  return {
    id: `att-${dateKey}`,
    userId: 'u-test-1',
    dateKey,
    routineId: 'r-1',
    routineName: 'Fuerza Base',
    durationMinutes: 55,
  };
}

describe('Fase 4 & 5: Streak Protection, Alba Social Mode, Hydration Sync & Units', () => {
  it('mantiene racha continua con días de descanso programados y protector mensual sin inflar conteo', () => {
    // Wed 2026-06-10: attended
    // Thu 2026-06-11: missed, but covered by monthly protector
    // Fri 2026-06-12: attended
    // Sat 2026-06-13: attended
    // Sun 2026-06-14: scheduled rest day ('D')
    // Mon 2026-06-15: attended (today)
    const today = new Date(2026, 5, 15, 12, 0, 0);
    const logs: AttendanceLog[] = [
      makeAttendance('2026-06-15'),
      makeAttendance('2026-06-13'),
      makeAttendance('2026-06-12'),
      makeAttendance('2026-06-10'),
    ];

    expect(
      calculateCurrentStreak(logs, {
        todayDate: today,
      })
    ).toBe(1);

    expect(
      calculateCurrentStreak(logs, {
        todayDate: today,
        restDayCodes: ['D'],
        protectedDateKeys: ['2026-06-11'],
      })
    ).toBe(4);

    expect(
      calculateLongestStreak(logs, {
        restDayCodes: ['D'],
        protectedDateKeys: ['2026-06-11'],
      })
    ).toBe(4);

    // Unexcused gap breaks streak cleanly
    const brokenLogs = [
      makeAttendance('2026-06-15'),
      makeAttendance('2026-06-10'),
    ];
    expect(
      calculateCurrentStreak(brokenLogs, {
        todayDate: today,
        restDayCodes: ['D'],
        protectedDateKeys: ['2026-06-11'],
      })
    ).toBe(1);
  });

  it('cambia entre Alba Fitness y Alba Social, traduce navegación y muestra aviso sin conexión', () => {
    const onSelectMode = vi.fn();
    const onSelectTab = vi.fn();
    const onSelectSocialSection = vi.fn();

    const { rerender } = render(
      <>
        <AppTopHeader
          appMode="fitness"
          activeTab="home"
          language="es"
          unreadCount={2}
          quickCheckInBusy={false}
          onSelectTab={onSelectTab}
          onSelectSocialSection={onSelectSocialSection}
          onSetTabDirect={onSelectTab}
          onQuickCheckIn={vi.fn()}
        />
        <AppWorkspaceModeBar
          appMode="fitness"
          language="es"
          onSelectMode={onSelectMode}
        />
        <AppBottomChrome
          appMode="fitness"
          activeTab="home"
          language="es"
          isOnline={false}
          onSelectTab={onSelectTab}
          onSelectSocialSection={onSelectSocialSection}
        />
      </>
    );

    expect(screen.getAllByText('Inicio').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Entrenar').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Comunidad').length).toBeGreaterThan(0);
    expect(
      screen.getByText(/Modo sin conexión — los cambios se sincronizarán al volver/i)
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Alba Social/i }));
    expect(onSelectMode).toHaveBeenCalledWith('social');

    rerender(
      <>
        <AppTopHeader
          appMode="social"
          activeTab="community"
          communitySection="explore"
          language="en"
          unreadCount={0}
          quickCheckInBusy={false}
          onSelectTab={onSelectTab}
          onSelectSocialSection={onSelectSocialSection}
          onSetTabDirect={onSelectTab}
          onQuickCheckIn={vi.fn()}
        />
        <AppWorkspaceModeBar
          appMode="social"
          language="en"
          onSelectMode={onSelectMode}
        />
        <AppBottomChrome
          appMode="social"
          activeTab="community"
          communitySection="explore"
          language="en"
          isOnline={true}
          onSelectTab={onSelectTab}
          onSelectSocialSection={onSelectSocialSection}
        />
      </>
    );

    expect(screen.getAllByText('Feed').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Explore').length).toBeGreaterThan(0);
    expect(screen.getByText('Log today')).toBeTruthy();

    fireEvent.click(screen.getAllByText('Videos')[0]);
    expect(onSelectSocialSection).toHaveBeenCalledWith('videos');
  });

  it('sincroniza hidratación diaria en vivo en Home y refleja unidades lb', () => {
    const todayKey = getTodayKey();
    window.localStorage.setItem(`alba_water_${SAMPLE_PROFILE.uid}_${todayKey}`, '500');

    const weights: WeightLog[] = [
      { id: 'w-1', userId: SAMPLE_PROFILE.uid, dateKey: todayKey, weightKg: 80 },
    ];

    render(
      <HomeDashboardView
        profile={SAMPLE_PROFILE}
        effectiveTier="pro"
        proPriceUsd={7.99}
        logs={[makeAttendance(todayKey)]}
        routines={[]}
        liftLogs={[]}
        nutritionLogs={[]}
        weights={weights}
        language="en"
        weightUnit="lb"
        quickCheckInBusy={false}
        onQuickCheckIn={vi.fn(async () => {})}
        onGoToTraining={vi.fn()}
        onGoToProgress={vi.fn()}
        onOpenNutritionScanner={vi.fn()}
        onGoToCommunity={vi.fn()}
        onOpenMembership={vi.fn()}
      />
    );

    expect(screen.getByText('Hi, Carlos')).toBeTruthy();
    expect(screen.getByText(/176\.4 lb/i)).toBeTruthy();
    expect(screen.getByText(/500 \/ 2,640 ml/i)).toBeTruthy();

    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    fireEvent.click(screen.getByRole('button', { name: /Sumar 250 ml de agua/i }));

    expect(
      window.localStorage.getItem(`alba_water_${SAMPLE_PROFILE.uid}_${todayKey}`)
    ).toBe('750');
    expect(screen.getByText(/750 \/ 2,640 ml/i)).toBeTruthy();
    expect(dispatchSpy).toHaveBeenCalled();

    // Cross-component update arriving from AlbaFoodScanner or HydrationGuideCard
    fireEvent(
      window,
      new CustomEvent('alba:hydration-updated', {
        detail: { userId: SAMPLE_PROFILE.uid, dateKey: todayKey, ml: 1250 },
      })
    );
    expect(screen.getByText(/1,250 \/ 2,640 ml/i)).toBeTruthy();
  });

  it('convierte medidas a lb e in en trackers y guarda valores canónicos en kg/cm', async () => {
    const onSaveWeight = vi.fn<
      (dateKey: string, weightKg: number, notes?: string) => Promise<void>
    >(async () => {});
    const onSaveHeight = vi.fn<(heightCm: number) => Promise<void>>(async () => {});
    const onSaveLift = vi.fn(async () => {});

    const weights: WeightLog[] = [
      { id: 'w-1', userId: SAMPLE_PROFILE.uid, dateKey: '2026-06-15', weightKg: 100 },
    ];
    const lifts: LiftLog[] = [
      {
        id: 'l-1',
        userId: SAMPLE_PROFILE.uid,
        exerciseName: 'Press de banca',
        muscleGroup: 'Pecho',
        loadType: 'external_load',
        weightKg: 100,
        sets: 4,
        reps: 5,
        dateKey: '2026-06-15',
      },
    ];

    render(
      <>
        <BodyWeightTracker
          weights={weights}
          weightUnit="lb"
          language="en"
          onSaveWeight={onSaveWeight}
          onDeleteWeight={vi.fn(async () => {})}
        />
        <BMICard
          profile={SAMPLE_PROFILE}
          weights={weights}
          weightUnit="lb"
          lengthUnit="in"
          language="en"
          onSaveHeight={onSaveHeight}
        />
        <LiftLogbookCard
          liftLogs={lifts}
          weightUnit="lb"
          onSaveLift={onSaveLift}
          onDeleteLift={vi.fn(async () => {})}
        />
      </>
    );

    expect(screen.getByText('Body weight tracker')).toBeTruthy();
    expect(screen.getAllByText('220.5 lb').length).toBeGreaterThan(0);
    expect(screen.getByText('Body Mass Index (BMI)')).toBeTruthy();
    expect(screen.getAllByText(/70\.9 in/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Press de banca')).toBeTruthy();

    // Update weight using lb input in BodyWeightTracker -> saves canonical kg
    const weightInputs = screen.getAllByDisplayValue('220.5') as HTMLInputElement[];
    fireEvent.change(weightInputs[0], { target: { value: '220.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar peso/i }));
    expect(onSaveWeight).toHaveBeenCalledTimes(1);
    const [, savedKg] = onSaveWeight.mock.calls[0];
    expect(savedKg).toBeCloseTo(100, 0);

    // Update height using inches in BMICard -> saves canonical cm
    fireEvent.click(screen.getByRole('button', { name: /70\.9 in · Editar/i }));
    const heightInput = screen.getByDisplayValue(/70\.9/) as HTMLInputElement;
    fireEvent.change(heightInput, { target: { value: '70.9' } });
    const saveHeightBtn = screen.getByRole('button', { name: /Guardar estatura/i });
    fireEvent.submit(saveHeightBtn.closest('form')!);
    expect(onSaveHeight).toHaveBeenCalledTimes(1);
    expect(onSaveHeight.mock.calls[0][0]).toBeCloseTo(180, 0);
  });
});
