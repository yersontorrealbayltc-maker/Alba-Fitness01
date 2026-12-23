// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HomeDashboardView } from '../../src/components/HomeDashboardView';
import { AppTopHeader } from '../../src/components/app/AppNavigationChrome';
import { UserProfile } from '../../src/types';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const EMPTY_PROFILE: UserProfile = {
  uid: 'u-proto-1',
  displayName: 'María Gómez',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 5,
  heightCm: 165,
  age: 26,
  sex: 'female',
  lastAttendanceDate: '',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
};

describe('Rediseño interfaz Alba Fitness basado en prototipo móvil', () => {
  it('renderiza Alba Intelligence Hub, Meta semanal, cuadrícula 2x2 y Asistencia Semanal sin micro-texto ni fallos con datos vacíos', () => {
    const onGoToTraining = vi.fn();
    const onOpenNutritionScanner = vi.fn();
    const onGoToProgress = vi.fn();
    const onOpenMembership = vi.fn();

    const { container } = render(
      <HomeDashboardView
        profile={EMPTY_PROFILE}
        effectiveTier="elite"
        proPriceUsd={7.99}
        logs={[]}
        routines={[]}
        liftLogs={[]}
        nutritionLogs={[]}
        weights={[]}
        quickCheckInBusy={false}
        onQuickCheckIn={vi.fn(async () => {})}
        onGoToTraining={onGoToTraining}
        onGoToProgress={onGoToProgress}
        onOpenNutritionScanner={onOpenNutritionScanner}
        onGoToCommunity={vi.fn()}
        onOpenMembership={onOpenMembership}
      />
    );

    expect(screen.getByTestId('home-intelligence-spotlight')).toBeTruthy();
    expect(screen.getByText('Alba Intelligence Hub')).toBeTruthy();
    expect(screen.getByText('Meta semanal')).toBeTruthy();
    expect(screen.getByText('Asistencia Semanal')).toBeTruthy();
    expect(screen.getByText('Lunes – Domingo')).toBeTruthy();
    expect(screen.getByTestId('home-quick-grid')).toBeTruthy();
    expect(screen.getByTestId('home-member-pass-tile')).toBeTruthy();
    expect(screen.getByText('ELITE')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Rutina de Hoy/i }));
    expect(onGoToTraining).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Escáner IA/i }));
    expect(onOpenNutritionScanner).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Control de Peso/i }));
    expect(onGoToProgress).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('home-member-pass-tile'));
    expect(onOpenMembership).toHaveBeenCalledWith('qr');

    expect(
      container.querySelectorAll(
        '[class*="text-[9px]"], [class*="text-[10px]"], [class*="text-[11px]"]'
      ).length
    ).toBe(0);
  });

  it('muestra marca ALBA FITNESS y subtítulo contextual en la cabecera superior móvil', () => {
    const onSelectTab = vi.fn();
    render(
      <AppTopHeader
        activeTab="nutrition"
        profile={{ displayName: EMPTY_PROFILE.displayName }}
        unreadCount={2}
        quickCheckInBusy={false}
        isDark={true}
        onToggleTheme={vi.fn()}
        onSelectTab={onSelectTab}
        onSetTabDirect={vi.fn()}
        onQuickCheckIn={vi.fn()}
      />
    );

    expect(screen.getAllByText(/ALBA/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/FITNESS/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Nutrición').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('header-profile-avatar-btn')).toBeTruthy();
  });
});
