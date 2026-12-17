// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import type { AppTab } from '../app/lazyViews';
import {
  useTabScopedFirestoreSubscriptions,
  type TabScopedSubscribersApi,
} from '../app/useTabScopedFirestoreSubscriptions';
import {
  getSharedSubscriptionRefCount,
  resetSharedSubscriptionsForTests,
  subscribeSharedChannel,
} from '../services/sharedFirestoreSubscriptions';
import {
  DEFAULT_LIST_PAGE_SIZE,
  getAdaptiveListPageSize,
  getLightModeSetting,
  isEffectiveLightMode,
  isMascot3DEnabled,
  LIGHT_MODE_LIST_PAGE_SIZE,
  resetLightModePreferencesForTests,
  setLightModeSetting,
  setMascot3DOverride,
} from './lightModePreference';
import { AppDesktopSidebar, AppTopHeader } from '../components/app/AppNavigationChrome';
import {
  LightConfettiBadge,
  NutritionMascotCompanion,
} from '../components/nutrition/NutritionMotionWidgets';
import { StreakCelebrationModal } from '../components/StreakCelebrationModal';
import { ExerciseExplorerModal } from '../components/ExerciseExplorerModal';
import { HamburgerSettingsView } from '../components/app/HamburgerSettingsView';
import { buildDefaultUserAppPreferences } from '../services/gym/profileAndTrainingService';
import type {
  DirectConversation,
  ReminderNotification,
  UserProfile,
  UserSecurityMfa,
} from '../types';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  db: {},
  authErrorToSpanish: (err: unknown) => String(err),
  reauthenticateCurrentUser: vi.fn(),
  updateOrLinkUserPassword: vi.fn(),
  userHasPasswordProvider: () => true,
  handleFirestoreError: vi.fn(),
  requireVerifiedSession: vi.fn(),
  OperationType: { LIST: 'list', WRITE: 'write', DELETE: 'delete', GET: 'get' },
}));

function setDeviceCapabilities(opts: {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  reducedMotion?: boolean;
}) {
  Object.defineProperty(navigator, 'deviceMemory', {
    configurable: true,
    value: opts.deviceMemory,
  });
  Object.defineProperty(navigator, 'hardwareConcurrency', {
    configurable: true,
    value: opts.hardwareConcurrency,
  });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? Boolean(opts.reducedMotion) : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

const DEMO_PROFILE: UserProfile = {
  uid: 'user-d1',
  displayName: 'Atleta Alba',
  username: 'atleta_alba',
  bio: '',
  photoUrl: '',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  socialNotificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '2026-12-16',
  membershipTier: 'promedio',
};

const DEMO_MFA: UserSecurityMfa = {
  userId: 'user-d1',
  enabled: false,
  totpEnabled: false,
  biometricEnabled: false,
  recoveryCodesRemaining: 0,
  requireOnSensitiveActions: true,
};

function makeConversation(
  id: string,
  lastSenderId: string,
  lastMessageText: string
): DirectConversation {
  return {
    id,
    participants: ['user-d1', 'coach-2'],
    user1Id: 'user-d1',
    user2Id: 'coach-2',
    user1Name: 'Atleta Alba',
    user2Name: 'Coach Alba',
    user1Username: 'atleta_alba',
    user2Username: 'coach_alba',
    user1Photo: '',
    user2Photo: '',
    user1Verified: false,
    user2Verified: true,
    user1Days: ['2026-12-16'],
    user2Days: ['2026-12-16'],
    lastSenderId,
    lastMessageText,
    streakCount: 4,
    lastCelebratedStreak: 0,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  resetSharedSubscriptionsForTests();
  resetLightModePreferencesForTests();
  setDeviceCapabilities({ deviceMemory: 8, hardwareConcurrency: 8, reducedMotion: false });
});

afterEach(() => {
  cleanup();
  resetSharedSubscriptionsForTests();
  resetLightModePreferencesForTests();
});

// ============================================================================
// 1. Escuchas por pestaña: Mensajes y Notificaciones sin pantalla vacía +
//    contadores de no leídos actualizados desde otra pestaña
// ============================================================================

describe('Sección D — Escuchas por pestaña: Mensajes y Notificaciones', () => {
  it('actualiza contadores de notificaciones y mensajes no leídos en otra pestaña y muestra datos al instante al entrar sin pantalla vacía', () => {
    let emitNotifs: ((items: ReminderNotification[]) => void) | null = null;
    let emitConvs: ((items: DirectConversation[]) => void) | null = null;
    let notifUpstreamCalls = 0;
    let convUpstreamCalls = 0;

    const subscribeNotificationsShared = (
      uid: string,
      cb: (items: ReminderNotification[]) => void
    ) =>
      subscribeSharedChannel<ReminderNotification[]>(
        `notifications:${uid}`,
        (emit) => {
          notifUpstreamCalls += 1;
          emitNotifs = emit;
          return () => {
            emitNotifs = null;
          };
        },
        cb
      );

    const subscribeConversationsShared = (
      uid: string,
      cb: (items: DirectConversation[]) => void
    ) =>
      subscribeSharedChannel<DirectConversation[]>(
        `userConversations:${uid}`,
        (emit) => {
          convUpstreamCalls += 1;
          emitConvs = emit;
          return () => {
            emitConvs = null;
          };
        },
        cb
      );

    const noopSub = () => () => {};
    const mockSubscribers: Partial<TabScopedSubscribersApi> = {
      subscribeUserProfile: noopSub,
      subscribeMonetizationSettings: noopSub,
      subscribeMyAdRewardClaims: noopSub,
      subscribeSecurityMfa: noopSub,
      ensureDefaultAlbaGym: async () => undefined,
      subscribeAttendance: noopSub,
      subscribeRoutines: noopSub,
      subscribeTrainingPrograms: noopSub,
      subscribeCoachMemory: noopSub,
      subscribeCoachThreads: noopSub,
      subscribeCoachLibrary: noopSub,
      subscribeNotifications: subscribeNotificationsShared,
      subscribeUserConversations: subscribeConversationsShared,
      subscribeWeights: noopSub,
      subscribeLiftLogs: noopSub,
      subscribeNutritionLogs: noopSub,
      subscribeCommunityPosts: noopSub,
      subscribeAllPublicProfiles: noopSub,
      subscribeAllFollows: noopSub,
      subscribeActiveStories: noopSub,
      subscribeBlockedUsers: noopSub,
      subscribeUserHighlights: noopSub,
    };

    const Harness: React.FC<{ activeTab: AppTab }> = ({ activeTab }) => {
      const [notifs, setNotifs] = React.useState<ReminderNotification[]>([]);
      const [convs, setConvs] = React.useState<DirectConversation[]>([]);
      const [messagesViewConvs, setMessagesViewConvs] = React.useState<DirectConversation[] | null>(
        null
      );

      useTabScopedFirestoreSubscriptions({
        uid: 'user-d1',
        userEmail: 'atleta@alba.test',
        ready: true,
        hasProfile: true,
        canViewProPosts: true,
        activeTab,
        keepTrainingLive: false,
        setProfile: () => {},
        setLogs: () => {},
        setRoutines: () => {},
        setTrainingPrograms: () => {},
        setCoachMemory: () => {},
        setCoachThreads: () => {},
        setCoachLibrary: () => {},
        setNotifications: setNotifs,
        setNotificationsLoaded: () => {},
        setUserConversations: setConvs,
        setWeights: () => {},
        setLiftLogs: () => {},
        setNutritionLogs: () => {},
        setMfaConfig: () => {},
        setMfaLoaded: () => {},
        setMfaUnlocked: () => {},
        setMonetizationSettings: () => {},
        setAllPublicProfiles: () => {},
        setAllFollows: () => {},
        setBlockedUsers: () => {},
        setActiveStories: () => {},
        setMyHighlights: () => {},
        setAdRewardClaims: () => {},
        setPosts: () => {},
        setLoadingPosts: () => {},
        subscribers: mockSubscribers,
      });

      // Simulates MessagesView subscribing to the shared channel when entering Messages
      React.useEffect(() => {
        if (activeTab !== 'messages') {
          setMessagesViewConvs(null);
          return;
        }
        return subscribeConversationsShared('user-d1', (items) => {
          setMessagesViewConvs(items);
        });
      }, [activeTab]);

      const unreadNotifs = notifs.filter((n) => !n.read).length;
      const unreadMsgs = convs.filter(
        (c) => Boolean(c.lastSenderId && c.lastSenderId !== 'user-d1' && c.lastMessageText)
      ).length;

      return (
        <div>
          <AppDesktopSidebar
            appMode="fitness"
            activeTab={activeTab}
            communitySection="wall"
            profile={DEMO_PROFILE}
            effectiveTier="promedio"
            currentStreak={5}
            unreadCount={unreadNotifs}
            unreadMessagesCount={unreadMsgs}
            isDark={false}
            onToggleTheme={() => {}}
            onSelectMode={() => {}}
            onSelectTab={() => {}}
            onSelectSocialSection={() => {}}
            onSetTabDirect={() => {}}
          />
          <AppTopHeader
            appMode="fitness"
            activeTab={activeTab}
            unreadCount={unreadNotifs}
            unreadMessagesCount={unreadMsgs}
            quickCheckInBusy={false}
            onSelectTab={() => {}}
            onSetTabDirect={() => {}}
            onQuickCheckIn={() => {}}
          />
          {activeTab === 'messages' && (
            <div data-testid="messages-instant-list">
              {messagesViewConvs === null
                ? 'VACÍO'
                : messagesViewConvs.map((c) => c.lastMessageText).join('|')}
            </div>
          )}
          {activeTab === 'notifications' && (
            <div data-testid="notifications-instant-list">
              {notifs.map((n) => n.title).join('|')}
            </div>
          )}
        </div>
      );
    };

    // Start on Home tab (NOT Messages or Notifications)
    const { rerender } = render(<Harness activeTab="home" />);
    expect(notifUpstreamCalls).toBe(1);
    expect(convUpstreamCalls).toBe(1);

    // Receive unread notifications & unread direct messages while on Home tab
    act(() => {
      emitNotifs?.([
        {
          id: 'n1',
          userId: 'user-d1',
          type: 'streak_milestone',
          title: '¡Racha de 7 días!',
          message: 'Sigue así',
          daysInactive: 0,
          read: false,
        },
        {
          id: 'n2',
          userId: 'user-d1',
          type: 'social_comment',
          title: 'Nuevo comentario',
          message: '¡Buen entreno!',
          daysInactive: 0,
          read: false,
        },
      ]);
      emitConvs?.([
        makeConversation('conv-1', 'coach-2', '¿Cómo fue el press banca hoy?'),
        makeConversation('conv-2', 'coach-3', 'Te dejé feedback de tu sentadilla'),
      ]);
    });

    // Unread counters update IMMEDIATELY while still on Home tab!
    expect(screen.getByTestId('sidebar-unread-messages-badge').textContent).toBe('2');
    expect(screen.getByTestId('header-unread-messages-badge').textContent).toBe('2');
    expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(2);

    // Switch to Messages -> data renders IMMEDIATELY from shared cache (no empty screen, no 2nd Firestore listener!)
    rerender(<Harness activeTab="messages" />);
    expect(screen.getByTestId('messages-instant-list').textContent).toContain(
      '¿Cómo fue el press banca hoy?'
    );
    expect(convUpstreamCalls).toBe(1);
    expect(getSharedSubscriptionRefCount('userConversations:user-d1')).toBe(2);

    // Switch to Notifications -> data renders IMMEDIATELY from already-populated state, refCount back to 1
    rerender(<Harness activeTab="notifications" />);
    expect(screen.getByTestId('notifications-instant-list').textContent).toContain(
      '¡Racha de 7 días!'
    );
    expect(getSharedSubscriptionRefCount('userConversations:user-d1')).toBe(1);
    expect(notifUpstreamCalls).toBe(1);
  });
});

// ============================================================================
// 2. Verificación de límites limit() en consultas que alimentan cálculos
// ============================================================================

describe('Sección D — Verificación de limit() para cálculos históricos', () => {
  it('mantiene límites suficientes en asistencia, pesos, liftLogs, nutrición, check-ins, hidratación y medidas corporales', () => {
    const profileService = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/gym/profileAndTrainingService.ts'),
      'utf8'
    );
    const nutritionService = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/nutritionService.ts'),
      'utf8'
    );
    const telemetryService = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/progressTelemetryService.ts'),
      'utf8'
    );

    const extractLimitNear = (src: string, fnName: string): number => {
      const idx = src.indexOf(`export function ${fnName}`);
      expect(idx).toBeGreaterThan(-1);
      const snippet = src.slice(idx, idx + 650);
      const direct = snippet.match(/limit\((\d+)\)/);
      if (direct) return Number(direct[1]);
      const defaultMax = snippet.match(/maxItems\s*=\s*(\d+)/);
      return defaultMax ? Number(defaultMax[1]) : 0;
    };

    // Multi-year / multi-month bounds so streaks, PRs, trends, monthly PDF & 90d/365d views never truncate
    expect(extractLimitNear(profileService, 'subscribeAttendance')).toBeGreaterThanOrEqual(1500);
    expect(extractLimitNear(profileService, 'subscribeWeights')).toBeGreaterThanOrEqual(1000);
    expect(extractLimitNear(profileService, 'subscribeLiftLogs')).toBeGreaterThanOrEqual(2500);
    expect(extractLimitNear(profileService, 'subscribeBodyMeasurements')).toBeGreaterThanOrEqual(
      400
    );
    expect(extractLimitNear(nutritionService, 'subscribeNutritionLogs')).toBeGreaterThanOrEqual(
      300
    );
    expect(extractLimitNear(telemetryService, 'subscribeDailyCheckIns')).toBeGreaterThanOrEqual(
      365
    );
    expect(extractLimitNear(telemetryService, 'subscribeHydrationLogs')).toBeGreaterThanOrEqual(
      365
    );
  });
});

// ============================================================================
// 3. Modo ligero (Automático / Activado / Desactivado) + Interruptor Mascota 3D
// ============================================================================

describe('Sección D — Modo ligero e interruptor Mascota 3D', () => {
  it('aplica clase CSS alba-light-mode, desactiva 3D/confeti y cambia listas de 24 a 12 al activar Modo ligero', () => {
    // Baseline: high-end device, light mode auto -> OFF, page size 24, 3D enabled
    expect(getLightModeSetting()).toBe('auto');
    expect(isEffectiveLightMode()).toBe(false);
    expect(isMascot3DEnabled()).toBe(true);
    expect(getAdaptiveListPageSize()).toBe(DEFAULT_LIST_PAGE_SIZE);
    expect(document.documentElement.classList.contains('alba-light-mode')).toBe(false);

    // Activate Modo ligero
    setLightModeSetting('on');
    expect(isEffectiveLightMode()).toBe(true);
    expect(isMascot3DEnabled()).toBe(false);
    expect(getAdaptiveListPageSize()).toBe(LIGHT_MODE_LIST_PAGE_SIZE);
    expect(document.documentElement.classList.contains('alba-light-mode')).toBe(true);

    // Confetti/particles suppressed in both LightConfettiBadge and StreakCelebrationModal
    render(
      <>
        <LightConfettiBadge
          badge={{ key: 'first_meal', title: 'Primera comida registrada', subtitle: 'Bien hecho' }}
          onDismiss={() => {}}
        />
        <StreakCelebrationModal celebration={{ kind: 'gym', days: 14 }} onClose={() => {}} />
        <NutritionMascotCompanion ownerId="test-lite" allow3D />
      </>
    );

    expect(screen.queryByTestId('nutrition-confetti-layer')).toBeNull();
    expect(screen.queryByTestId('streak-confetti-layer')).toBeNull();
    expect(screen.getByTestId('nutrition-mascot-test-lite').getAttribute('data-render-mode')).toBe(
      '2d-lite'
    );
    cleanup();

    // ExerciseExplorerModal paginates 12 items in Modo ligero vs 24 when Desactivado
    const { unmount } = render(
      <ExerciseExplorerModal onClose={() => {}} onSelectForGuide={() => {}} />
    );
    const liteCards = screen.getByTestId('explorer-cards-list').querySelectorAll('article');
    expect(liteCards.length).toBe(12);
    unmount();

    setLightModeSetting('off');
    expect(document.documentElement.classList.contains('alba-light-mode')).toBe(false);
    render(<ExerciseExplorerModal onClose={() => {}} onSelectForGuide={() => {}} />);
    const normalCards = screen.getByTestId('explorer-cards-list').querySelectorAll('article');
    expect(normalCards.length).toBe(24);
  });

  it('permite controlar Modo ligero (Automático/Activado/Desactivado) e interruptor Mascota 3D en Ajustes, incluso en teléfonos limitados', () => {
    // Simulate constrained phone (2 GB RAM, 4 cores)
    setDeviceCapabilities({ deviceMemory: 2, hardwareConcurrency: 4, reducedMotion: false });
    expect(isEffectiveLightMode('auto')).toBe(true);
    expect(isMascot3DEnabled()).toBe(false);

    render(
      <HamburgerSettingsView
        profile={DEMO_PROFILE}
        userEmail="atleta@alba.test"
        isCurrentVerified
        isAdmin={false}
        userAppPrefs={buildDefaultUserAppPreferences('user-d1')}
        themePreference="auto"
        isDark={false}
        mfaConfig={DEMO_MFA}
        initialSection="appearance"
        onBack={() => {}}
        onOpenFullProfile={() => {}}
        onChangeThemePreference={() => {}}
        onSaveProfile={async () => {}}
        onUpdateAppPrefs={async () => {}}
        onOpenMembership={() => {}}
        onLogout={() => {}}
      />
    );

    const autoBtn = screen.getByTestId('light-mode-auto');
    const onBtn = screen.getByTestId('light-mode-on');
    const offBtn = screen.getByTestId('light-mode-off');
    const mascot3DToggle = screen.getByTestId('mascot-3d-toggle');

    expect(autoBtn.getAttribute('aria-checked')).toBe('true');
    expect(mascot3DToggle.getAttribute('aria-checked')).toBe('false');
    expect(document.documentElement.classList.contains('alba-light-mode')).toBe(true);

    // Manually enable Mascota 3D on the constrained phone!
    fireEvent.click(mascot3DToggle);
    expect(mascot3DToggle.getAttribute('aria-checked')).toBe('true');
    expect(isMascot3DEnabled()).toBe(true);

    // Switch Modo ligero to Desactivado
    fireEvent.click(offBtn);
    expect(offBtn.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.classList.contains('alba-light-mode')).toBe(false);

    // Switch Modo ligero to Activado -> immediately enables light mode and disables 3D
    fireEvent.click(onBtn);
    expect(onBtn.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.classList.contains('alba-light-mode')).toBe(true);
    expect(mascot3DToggle.getAttribute('aria-checked')).toBe('false');
    expect(isMascot3DEnabled()).toBe(false);

    // User can still re-enable Mascota 3D manually if desired
    setMascot3DOverride('on');
    expect(isMascot3DEnabled()).toBe(true);
  });
});
