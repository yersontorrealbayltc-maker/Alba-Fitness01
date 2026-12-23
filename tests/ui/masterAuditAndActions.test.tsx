// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeDashboardView } from '../../src/components/HomeDashboardView';
import { NotificationsView } from '../../src/components/NotificationsView';
import { SocialPostCard } from '../../src/components/SocialPostCard';
import { SmartWodTimersPanel } from '../../src/components/routines/SmartWodTimersPanel';
import { ProgressView } from '../../src/components/ProgressView';
import { NutritionMacrosCard } from '../../src/components/NutritionMacrosCard';
import { DEFAULT_MONETIZATION_SETTINGS } from '../../src/services/gymService';
import type {
  CommunityPost,
  MonetizationSettings,
  ReminderNotification,
  UserProfile,
} from '../../src/types';

vi.mock('../../src/services/progressTelemetryService', () => ({
  subscribeDailyCheckIns: (_uid: string, cb: (items: unknown[]) => void) => {
    cb([]);
    return () => {};
  },
  subscribeHydrationLogs: (_uid: string, cb: (items: unknown[]) => void) => {
    cb([]);
    return () => {};
  },
  saveDailyCheckIn: vi.fn().mockResolvedValue({}),
  saveHydrationLog: vi.fn().mockResolvedValue({}),
}));

vi.mock('../../src/services/nutritionService', () => ({
  subscribeNutritionLogs: (_uid: string, cb: (items: unknown[]) => void) => {
    cb([]);
    return () => {};
  },
  saveNutritionLogEntry: vi.fn().mockResolvedValue({}),
}));

const BASE_EMAIL = 'carlos@albafitness.com';

const BASE_PROFILE: UserProfile = {
  uid: 'athlete-audit-1',
  displayName: 'Carlos Méndez',
  username: 'carlos_alba',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  heightCm: 178,
  age: 27,
  sex: 'male',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '',
  membershipTier: 'pro',
};

const BASE_MONETIZATION: MonetizationSettings = {
  ...DEFAULT_MONETIZATION_SETTINGS,
  adsEnabled: false,
};

const SAMPLE_POST: CommunityPost = {
  id: 'post-audit-1',
  authorId: 'coach-1',
  authorName: 'Valeria Coach',
  authorUsername: 'valeria_coach',
  authorTier: 'coach',
  authorVerified: true,
  category: 'entrenamiento',
  audience: 'all_members',
  isPinned: false,
  content: 'Bloque de fuerza completado hoy con técnica limpia.',
  mediaType: 'none',
  workoutSummary: 'Upper Body · 52 min',
  likesCount: 12,
  dislikesCount: 0,
  commentsCount: 3,
};

describe('Auditoría Maestra Alba Fitness — Acciones conectadas y flujos completos', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('HomeDashboardView conecta Coach IA global, deep-links de Progreso (cuerpo/logros) e hidratación +/-250 ml', () => {
    const onOpenAiCoach = vi.fn();
    const onGoToTraining = vi.fn();
    const onGoToProgress = vi.fn();
    const onGoToProgressSection = vi.fn();

    render(
      <HomeDashboardView
        profile={BASE_PROFILE}
        effectiveTier="pro"
        proPriceUsd={4.99}
        logs={[]}
        routines={[]}
        liftLogs={[]}
        nutritionLogs={[]}
        weights={[{ id: 'w1', userId: BASE_PROFILE.uid, dateKey: '2026-05-01', weightKg: 76 }]}
        quickCheckInBusy={false}
        onQuickCheckIn={vi.fn().mockResolvedValue(undefined)}
        onGoToTraining={onGoToTraining}
        onGoToProgress={onGoToProgress}
        onGoToProgressSection={onGoToProgressSection}
        onOpenAiCoach={onOpenAiCoach}
        onOpenNutritionScanner={vi.fn()}
        onGoToCommunity={vi.fn()}
        onOpenMembership={vi.fn()}
      />
    );

    // 1. Preguntar al Coach IA y Abrir Hub IA abren el modal global real
    fireEvent.click(screen.getByTestId('home-ask-ai-coach-btn'));
    fireEvent.click(screen.getByTestId('alba-card-open-hub-btn'));
    expect(onOpenAiCoach).toHaveBeenCalledTimes(2);
    expect(onGoToTraining).not.toHaveBeenCalled();

    // 2. Control de Peso va directo a Progreso -> cuerpo
    fireEvent.click(screen.getByTestId('home-weight-tile'));
    expect(onGoToProgressSection).toHaveBeenCalledWith('cuerpo');

    // 3. Retos activos -> Ver todo va directo a Progreso -> logros
    fireEvent.click(screen.getByRole('button', { name: /Ver todo/i }));
    expect(onGoToProgressSection).toHaveBeenCalledWith('logros');

    // 4. Hidratación +250 ml y -250 ml actualizan correctamente el contador
    const subtractBtn = screen.getByRole('button', {
      name: /Restar 250 ml de agua/i,
    }) as HTMLButtonElement;
    const addBtn = screen.getByRole('button', { name: /Sumar 250 ml de agua/i });
    expect(subtractBtn.disabled).toBe(true);

    fireEvent.click(addBtn);
    expect(screen.getByText(/250 \/ /)).toBeTruthy();
    expect(subtractBtn.disabled).toBe(false);

    fireEvent.click(subtractBtn);
    expect(screen.getByText(/^0 \/ .*ml$/i)).toBeTruthy();
    expect(subtractBtn.disabled).toBe(true);
  });

  it('SmartWodTimersPanel permite pausar, reanudar y finalizar anticipadamente mostrando estado completado', async () => {
    vi.useFakeTimers();
    render(<SmartWodTimersPanel />);

    await act(async () => {
      fireEvent.click(screen.getByTestId('wod-start-btn'));
      await Promise.resolve();
    });

    // Avanzar los 5 segundos de preparación
    act(() => {
      vi.advanceTimersByTime(5200);
    });

    // Ahora está en marcha: debe aparecer el botón Finalizar y Pausar
    expect(screen.getByTestId('wod-finish-btn')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Pausar/i }));
    expect(screen.getByText(/En pausa/i)).toBeTruthy();

    // Finalizar desde pausa
    fireEvent.click(screen.getByTestId('wod-finish-btn'));
    expect(screen.getAllByText(/¡Felicidades!/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('wod-start-btn').textContent).toMatch(/Iniciar de nuevo/i);
  });

  it('ProgressView respeta requestedTab para abrir directamente la pestaña Cuerpo', async () => {
    render(
      <ProgressView
        userEmail={BASE_EMAIL}
        profile={BASE_PROFILE}
        logs={[]}
        weights={[]}
        liftLogs={[]}
        nutritionLogs={[]}
        routines={[]}
        monetizationSettings={BASE_MONETIZATION}
        requestedTab={{ tab: 'cuerpo', token: 42 }}
        onSaveAttendance={vi.fn().mockResolvedValue(undefined)}
        onDeleteAttendance={vi.fn().mockResolvedValue(undefined)}
        onSaveWeight={vi.fn().mockResolvedValue(undefined)}
        onDeleteWeight={vi.fn().mockResolvedValue(undefined)}
        onSaveLift={vi.fn().mockResolvedValue(undefined)}
        onDeleteLift={vi.fn().mockResolvedValue(undefined)}
        onSaveHeight={vi.fn().mockResolvedValue(undefined)}
        onSaveNutritionParams={vi.fn().mockResolvedValue(undefined)}
        onOpenMembership={vi.fn()}
        onGoToTraining={vi.fn()}
        onGoToNotifications={vi.fn()}
        onShareToCommunity={vi.fn()}
        onShareToChat={vi.fn()}
      />
    );

    const cuerpoTab = screen.getByRole('tab', { name: /Cuerpo/i });
    await waitFor(() => {
      expect(cuerpoTab.getAttribute('aria-selected')).toBe('true');
    });
  });

  it('NutritionMacrosCard expone accesos rápidos de 1 toque (Escáner/OCR, Plan semanal, Resumen 7d, Hidratación)', () => {
    render(
      <NutritionMacrosCard
        userEmail={BASE_EMAIL}
        profile={BASE_PROFILE}
        weights={[{ id: 'w1', userId: BASE_PROFILE.uid, dateKey: '2026-05-01', weightKg: 76 }]}
        nutritionLogs={[]}
        monetizationSettings={BASE_MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByTestId('nutrition-quick-shortcuts')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Escáner \/ OCR/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Plan semanal$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Resumen 7 días$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Hidratación$/i })).toBeTruthy();
  });

  it('SocialPostCard incluye menú Compartir funcional conectado al chat directo', () => {
    const onShareToChat = vi.fn();

    render(
      <SocialPostCard
        post={SAMPLE_POST}
        currentUser={BASE_PROFILE}
        isAdmin={false}
        myAuthorTier="pro"
        isCurrentVerified
        myReaction={null}
        reacting={false}
        onReact={vi.fn()}
        onOpenUserProfile={vi.fn()}
        onShareToChat={onShareToChat}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Compartir publicación/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Enviar por chat directo/i }));
    expect(onShareToChat).toHaveBeenCalledTimes(1);
    expect(onShareToChat.mock.calls[0][0]).toContain('Valeria Coach');
  });

  it('NotificationsView permite marcar todas las notificaciones no leídas en un solo clic', async () => {
    const onMarkRead = vi.fn().mockResolvedValue(undefined);
    const items: ReminderNotification[] = [
      {
        id: 'n-1',
        userId: BASE_PROFILE.uid,
        title: 'Racha de 7 días',
        message: 'Excelente constancia esta semana.',
        daysInactive: 0,
        type: 'streak_milestone',
        read: false,
      },
      {
        id: 'n-2',
        userId: BASE_PROFILE.uid,
        title: 'Mensaje del coach',
        message: 'Revisa tu progresión de prensa.',
        daysInactive: 0,
        type: 'coach_nudge',
        read: false,
      },
    ];

    render(
      <NotificationsView
        profile={BASE_PROFILE}
        logs={[]}
        notifications={items}
        onUpdateReminderSettings={vi.fn().mockResolvedValue(undefined)}
        onCreateNotification={vi.fn().mockResolvedValue(undefined)}
        onMarkRead={onMarkRead}
        onDeleteNotification={vi.fn().mockResolvedValue(undefined)}
        onGoToCalendar={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('mark-all-notifications-read-btn'));
    await waitFor(() => {
      expect(onMarkRead).toHaveBeenCalledTimes(2);
    });
    expect(onMarkRead).toHaveBeenCalledWith('n-1');
    expect(onMarkRead).toHaveBeenCalledWith('n-2');
    expect(
      await screen.findByText(/Todas las notificaciones marcadas como leídas/i)
    ).toBeTruthy();
  });
});
