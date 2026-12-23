// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AppBottomChrome,
  AppDesktopSidebar,
  AppTopHeader,
} from '../../src/components/app/AppNavigationChrome';
import { Button, ScreenHeader } from '../../src/components/ui';
import type { UserProfile } from '../../src/types';

afterEach(() => {
  cleanup();
});

const TEST_PROFILE: UserProfile = {
  uid: 'u-p0-1',
  displayName: 'Carlos Méndez',
  username: 'carlosfit',
  bio: 'Atleta Alba Fitness',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  heightCm: 176,
  age: 29,
  sex: 'male',
  membershipTier: 'pro',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  socialNotificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '2026-06-15',
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('P0 — Estructura general, mapa de 5 pestañas y ScreenHeader', () => {
  it('muestra exactamente 5 pestañas en la navegación inferior (Inicio, Entrenar, Nutrición, Progreso, Comunidad) y abre Perfil desde el avatar superior', () => {
    const onSelectTab = vi.fn();
    const onSelectSocialSection = vi.fn();

    render(
      <>
        <AppTopHeader
          appMode="fitness"
          activeTab="home"
          language="es"
          profile={TEST_PROFILE}
          unreadCount={1}
          unreadMessagesCount={2}
          quickCheckInBusy={false}
          onSelectTab={onSelectTab}
          onSelectSocialSection={onSelectSocialSection}
          onSetTabDirect={onSelectTab}
          onQuickCheckIn={vi.fn()}
        />
        <AppBottomChrome
          appMode="fitness"
          activeTab="home"
          language="es"
          isOnline={true}
          onSelectTab={onSelectTab}
          onSelectSocialSection={onSelectSocialSection}
        />
      </>
    );

    const bottomNav = screen.getByTestId('alba-bottom-nav');
    const bottomButtons = bottomNav.querySelectorAll('button');
    expect(bottomButtons.length).toBe(5);

    const labels = Array.from(bottomButtons).map((b) => b.textContent?.trim());
    expect(labels).toEqual(['Inicio', 'Entrenar', 'Nutrición', 'Progreso', 'Comunidad']);
    expect(labels).not.toContain('Perfil');

    // Al tocar Comunidad navega directamente a 'community'
    fireEvent.click(bottomButtons[4]);
    expect(onSelectTab).toHaveBeenCalledWith('community');

    // Perfil se abre desde el avatar en la esquina superior con etiqueta accesible
    const avatarBtn = screen.getByTestId('header-profile-avatar-btn');
    expect(avatarBtn.getAttribute('aria-label')).toBe('Abrir mi perfil');
    fireEvent.click(avatarBtn);
    expect(onSelectTab).toHaveBeenCalledWith('profile');
  });

  it('mantiene 5 pestañas en barra lateral de escritorio y permite volver a Inicio desde modo Social', () => {
    const onSelectTab = vi.fn();
    const onSelectSocialSection = vi.fn();

    const { rerender } = render(
      <AppDesktopSidebar
        appMode="fitness"
        activeTab="nutrition"
        communitySection="wall"
        language="es"
        profile={TEST_PROFILE}
        effectiveTier="pro"
        currentStreak={6}
        unreadCount={0}
        isDark={false}
        onToggleTheme={vi.fn()}
        onSelectMode={vi.fn()}
        onSelectTab={onSelectTab}
        onSelectSocialSection={onSelectSocialSection}
        onSetTabDirect={onSelectTab}
      />
    );

    expect(screen.getByText('Inicio')).toBeTruthy();
    expect(screen.getByText('Entrenar')).toBeTruthy();
    expect(screen.getByText('Nutrición')).toBeTruthy();
    expect(screen.getByText('Progreso')).toBeTruthy();
    expect(screen.getByText('Comunidad')).toBeTruthy();

    rerender(
      <AppBottomChrome
        appMode="social"
        activeTab="community"
        communitySection="wall"
        language="es"
        isOnline={true}
        onSelectTab={onSelectTab}
        onSelectSocialSection={onSelectSocialSection}
      />
    );

    const socialNavButtons = screen.getByTestId('alba-bottom-nav').querySelectorAll('button');
    expect(socialNavButtons.length).toBe(5);
    expect(Array.from(socialNavButtons).map((b) => b.textContent?.trim())).toEqual([
      'Muro',
      'Videos',
      'Explorar',
      'Mensajes',
      'Inicio',
    ]);
    fireEvent.click(socialNavButtons[4]);
    expect(onSelectTab).toHaveBeenCalledWith('home');
  });

  it('ScreenHeader renderiza título, subtítulo opcional, acción principal accesible y soporta estado mínimo sin subtítulo', () => {
    const onAction = vi.fn();
    const { rerender } = render(
      <ScreenHeader
        title="Nutrición"
        subtitle="Resumen diario y registro rápido."
        eyebrow="Alba Fitness"
        action={
          <Button variant="primary" onClick={onAction}>
            Registrar comida
          </Button>
        }
      />
    );

    const heading = screen.getByRole('heading', { level: 1, name: 'Nutrición' });
    expect(heading).toBeTruthy();
    expect(screen.getByText('Resumen diario y registro rápido.')).toBeTruthy();
    expect(screen.getByText('Alba Fitness')).toBeTruthy();

    const actionBtn = screen.getByRole('button', { name: 'Registrar comida' });
    expect(actionBtn.className).toContain('min-h-[48px]');
    fireEvent.click(actionBtn);
    expect(onAction).toHaveBeenCalledTimes(1);

    // Estado mínimo (solo título, sin subtítulo ni acción)
    rerender(<ScreenHeader title="Progreso" as="h2" compact />);
    expect(screen.getByRole('heading', { level: 2, name: 'Progreso' })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
