// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BottomNav } from '../components/ui/BottomNav';
import { TrainingDistributionDonutCard } from '../components/progress/TrainingDistributionDonutCard';
import { WorkoutStreakLivePill } from '../components/WorkoutStreakLivePill';
import { HamburgerSettingsView } from '../components/app/HamburgerSettingsView';
import { AppDesktopSidebar, AppTopHeader } from '../components/app/AppNavigationChrome';
import { CommunityView } from '../components/CommunityView';
import { InstagramProfileView } from '../components/InstagramProfileView';
import { StoriesBarAndViewer } from '../components/StoriesBarAndViewer';
import { SocialAvatar } from '../components/VerifiedBadge';
import { TimedCountdownProgressRing } from '../components/routines/TimedCountdownProgressRing';
import { SmartWodTimersPanel } from '../components/routines/SmartWodTimersPanel';
import {
  evaluateActiveSecondCue,
  evaluatePrepCountdownCue,
  playTimerFinishDoubleBeep,
  playTimerSound1,
  playTimerSound2,
} from './workoutTimerAudio';
import { buildHashFromRouteState, DEFAULT_ALBA_ROUTE, parseRouteStateFromHash } from './appHashRouter';
import { DEFAULT_MONETIZATION_SETTINGS } from '../services/gymService';
import type { UserAppPreferences, UserProfile } from '../types';

beforeEach(() => {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const MOCK_PROFILE: UserProfile = {
  uid: 'user-1',
  displayName: 'Alba Test Athlete',
  username: 'alba_athlete',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  membershipTier: 'pro',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  socialNotificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '',
  heightCm: 176,
};

const MOCK_PREFS: UserAppPreferences = {
  userId: 'user-1',
  language: 'es',
  weightUnit: 'kg',
  lengthUnit: 'cm',
  reducedMotion: false,
  highContrast: false,
  largeText: false,
  isPrivateAccount: false,
  hideLikeAndViewCounts: false,
  hideActivityStatus: false,
  allowDirectMessagesFrom: 'everyone',
  allowStoryRepliesFrom: 'everyone',
  teenSafeMode: false,
  hiddenWords: [],
  mutedTags: [],
  restrictedUserIds: [],
  bestFriendIds: [],
  savedPostIds: [],
  interestTopics: [],
  restDaysPerWeek: 2,
  restDayCodes: [],
  streakProtectorMonthKey: '',
  streakProtectorsUsedThisMonth: 0,
  streakProtectedDateKeys: [],
};

describe('Point 2: BottomNav Dark Neon Lens', () => {
  it('renders the Dark Neon Lens indicator on the active tab and switches cleanly', () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <BottomNav
        items={[
          { id: 'home', label: 'Inicio', icon: <span>H</span>, isActive: true, onClick: () => onSelect('home') },
          { id: 'training', label: 'Entrenar', icon: <span>T</span>, isActive: false, onClick: () => onSelect('training') },
        ]}
      />
    );

    expect(screen.getByTestId('bottom-nav-neon-lens')).toBeTruthy();
    fireEvent.click(screen.getByText('Entrenar'));
    expect(onSelect).toHaveBeenCalledWith('training');

    rerender(
      <BottomNav
        items={[
          { id: 'home', label: 'Inicio', icon: <span>H</span>, isActive: false, onClick: () => onSelect('home') },
          { id: 'training', label: 'Entrenar', icon: <span>T</span>, isActive: true, onClick: () => onSelect('training') },
        ]}
      />
    );
    expect(screen.getByTestId('bottom-nav-neon-lens')).toBeTruthy();
  });
});

describe('Point 3: Donut Chart UI Adaptation & Honest Empty State', () => {
  it('renders honest empty state when there are no real logs or lift logs', () => {
    render(<TrainingDistributionDonutCard logs={[]} liftLogs={[]} />);
    expect(screen.getByTestId('donut-empty-state')).toBeTruthy();
  });

  it('renders real muscle group distribution when liftLogs exist', () => {
    render(
      <TrainingDistributionDonutCard
        logs={[]}
        liftLogs={[
          {
            id: 'l1',
            userId: 'user-1',
            dateKey: '2026-12-01',
            exerciseName: 'Press banca',
            muscleGroup: 'Pecho',
            weightKg: 80,
            reps: 8,
            sets: 4,
          },
          {
            id: 'l2',
            userId: 'user-1',
            dateKey: '2026-12-02',
            exerciseName: 'Sentadilla',
            muscleGroup: 'Piernas',
            weightKg: 110,
            reps: 5,
            sets: 5,
          },
        ]}
      />
    );
    expect(screen.queryByTestId('donut-empty-state')).toBeNull();
    expect(screen.getByText(/Series por grupo muscular/i)).toBeTruthy();
    expect(screen.getByText(/Piernas/i)).toBeTruthy();
  });
});

describe('Point 4: Workout Finish Live Pill Anchored to Streak', () => {
  it('renders celebratory Live Pill with streak days and dismisses cleanly', () => {
    const onDismiss = vi.fn();
    render(
      <WorkoutStreakLivePill
        payload={{
          id: 'pill-1',
          routineTitle: 'Empuje Hipertrofia',
          streakDays: 9,
          elapsedMinutes: 48,
        }}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByTestId('workout-streak-live-pill')).toBeTruthy();
    expect(screen.getByTestId('live-pill-streak-count').textContent).toContain('9');
    expect(screen.getByText(/Empuje Hipertrofia/i)).toBeTruthy();

    fireEvent.click(screen.getByLabelText(/Cerrar notificación/i));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('Point 10: Hamburger Menu Chevron Sections, Profile Hub & Bottom Logout', () => {
  it('routes #/menu and #/configuracion to settings_hub cleanly', () => {
    expect(parseRouteStateFromHash('#/menu')?.activeTab).toBe('settings_hub');
    expect(parseRouteStateFromHash('#/configuracion')?.activeTab).toBe('settings_hub');
    expect(
      buildHashFromRouteState({ ...DEFAULT_ALBA_ROUTE, activeTab: 'settings_hub' })
    ).toBe('#/menu');
  });

  it('organizes profile & settings in Chevron collapsible tabs and saves real changes', async () => {
    const onSaveProfile = vi.fn().mockResolvedValue(undefined);
    const onUpdateAppPrefs = vi.fn().mockResolvedValue(undefined);

    render(
      <HamburgerSettingsView
        profile={MOCK_PROFILE}
        userEmail="athlete@albafitness.test"
        isCurrentVerified={true}
        isAdmin={false}
        userAppPrefs={MOCK_PREFS}
        themePreference="auto"
        onChangeThemePreference={vi.fn()}
        onSaveProfile={onSaveProfile}
        onUpdateAppPrefs={onUpdateAppPrefs}
        onOpenFullProfile={vi.fn()}
        onOpenNotifications={vi.fn()}
        onOpenMembership={vi.fn()}
        onBack={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    // All 6 Chevron collapsible tabs exist and are accessible
    const profileChevron = screen.getByTestId('chevron-tab-profile');
    const notificationsChevron = screen.getByTestId('chevron-tab-notifications');
    const appearanceChevron = screen.getByTestId('chevron-tab-appearance');
    const privacyChevron = screen.getByTestId('chevron-tab-privacy');
    const securityChevron = screen.getByTestId('chevron-tab-security');
    const accountChevron = screen.getByTestId('chevron-tab-account');

    expect(profileChevron.getAttribute('aria-expanded')).toBe('true');
    expect(notificationsChevron.getAttribute('aria-expanded')).toBe('false');
    expect(appearanceChevron.getAttribute('aria-expanded')).toBe('false');
    expect(privacyChevron.getAttribute('aria-expanded')).toBe('false');
    expect(securityChevron.getAttribute('aria-expanded')).toBe('false');
    expect(accountChevron.getAttribute('aria-expanded')).toBe('false');

    // Edit profile inside the first Chevron section
    const nameInput = screen.getByTestId('hub-profile-name-input') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Alba Champion' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('hub-save-profile-btn'));
    });
    expect(onSaveProfile).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: 'Alba Champion' })
    );

    // Expand Apariencia, idioma y unidades Chevron tab and toggle reducedMotion
    fireEvent.click(appearanceChevron);
    expect(appearanceChevron.getAttribute('aria-expanded')).toBe('true');
    await act(async () => {
      fireEvent.click(screen.getByTestId('hub-toggle-reducedMotion'));
    });
    expect(onUpdateAppPrefs).toHaveBeenCalledWith({ reducedMotion: true });
  });

  it('renders functional Cerrar sesión button at the end of HamburgerSettingsView and prevents double-click', async () => {
    let resolveLogout: () => void = () => {};
    const onLogout = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveLogout = resolve;
        })
    );

    render(
      <HamburgerSettingsView
        profile={MOCK_PROFILE}
        userEmail="athlete@albafitness.test"
        isCurrentVerified={true}
        isAdmin={false}
        userAppPrefs={MOCK_PREFS}
        themePreference="auto"
        onChangeThemePreference={vi.fn()}
        onSaveProfile={vi.fn().mockResolvedValue(undefined)}
        onUpdateAppPrefs={vi.fn().mockResolvedValue(undefined)}
        onOpenFullProfile={vi.fn()}
        onOpenMembership={vi.fn()}
        onBack={vi.fn()}
        onLogout={onLogout}
      />
    );

    const logoutBtn = screen.getByTestId('hamburger-logout-btn') as HTMLButtonElement;
    expect(logoutBtn.textContent).toContain('Cerrar sesión');

    // Verify logout button is placed after the last Chevron section in DOM order
    const accountChevron = screen.getByTestId('chevron-tab-account');
    expect(
      Boolean(accountChevron.compareDocumentPosition(logoutBtn) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);

    // Double-click while logout is in progress only triggers onLogout once
    fireEvent.click(logoutBtn);
    fireEvent.click(logoutBtn);
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(logoutBtn.disabled).toBe(true);
    expect(logoutBtn.textContent).toContain('Cerrando sesión');

    await act(async () => {
      resolveLogout();
    });
  });

  it('shows clear Spanish error message when logout fails and re-enables the button', async () => {
    const onLogout = vi.fn().mockRejectedValue(new Error('network-request-failed'));

    render(
      <HamburgerSettingsView
        profile={MOCK_PROFILE}
        userEmail="athlete@albafitness.test"
        isCurrentVerified={false}
        isAdmin={false}
        userAppPrefs={MOCK_PREFS}
        themePreference="auto"
        onChangeThemePreference={vi.fn()}
        onSaveProfile={vi.fn().mockResolvedValue(undefined)}
        onUpdateAppPrefs={vi.fn().mockResolvedValue(undefined)}
        onOpenFullProfile={vi.fn()}
        onOpenMembership={vi.fn()}
        onBack={vi.fn()}
        onLogout={onLogout}
      />
    );

    const logoutBtn = screen.getByTestId('hamburger-logout-btn') as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(logoutBtn);
    });

    expect(screen.getByRole('alert').textContent).toMatch(/conexión/i);
    expect(logoutBtn.disabled).toBe(false);
  });
});

describe('Alba Social Main View: No Redundant Section Switcher Above Historias 24h', () => {
  it('renders Historias 24h directly on the wall without the redundant 5-tab community bar', () => {
    render(
      <CommunityView
        userEmail="athlete@albafitness.test"
        profile={MOCK_PROFILE}
        logs={[]}
        liftLogs={[]}
        settings={DEFAULT_MONETIZATION_SETTINGS}
        userAppPrefs={MOCK_PREFS}
        allPublicProfiles={[]}
        follows={[]}
        stories={[]}
        myHighlights={[]}
        posts={[]}
        loadingPosts={false}
        myReactions={new Map()}
        reactingPostId={null}
        blockedUsers={[]}
        onBlockUser={vi.fn().mockResolvedValue(undefined)}
        onUnblockUser={vi.fn().mockResolvedValue(undefined)}
        onReactToPost={vi.fn()}
        activeSection="wall"
        onSectionChange={vi.fn()}
        onOpenMembership={vi.fn()}
        onOpenUserProfile={vi.fn()}
        onOpenChatWithUser={vi.fn()}
      />
    );

    // Redundant section tab bar is gone
    expect(screen.queryByRole('tablist', { name: /Secciones de la comunidad/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Estudios Pro/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Estadísticas/i })).toBeNull();

    // Historias 24h renders directly on the main Alba Social screen
    expect(screen.getByText(/Historias 24h/i)).toBeTruthy();
  });
});

describe('Profile Action Row: No Redundant "Editar perfil y ajustes" Button', () => {
  it('omits "Editar perfil y ajustes" while preserving Alertas, Compartir, and quick camera shortcuts', () => {
    const onOpenNotifications = vi.fn();
    const onOpenSettingsHub = vi.fn();

    render(
      <InstagramProfileView
        userEmail="athlete@albafitness.test"
        currentProfile={MOCK_PROFILE}
        targetUid={MOCK_PROFILE.uid}
        userAppPrefs={MOCK_PREFS}
        allPublicProfiles={[]}
        follows={[]}
        posts={[]}
        stories={[]}
        myReactions={new Map()}
        reactingPostId={null}
        logs={[]}
        weights={[]}
        liftLogs={[]}
        routines={[]}
        monetizationSettings={DEFAULT_MONETIZATION_SETTINGS}
        mfaConfig={{
          userId: MOCK_PROFILE.uid,
          enabled: false,
          totpEnabled: false,
          biometricEnabled: false,
          requireOnSensitiveActions: false,
        }}
        unreadNotificationsCount={2}
        themeMode="dark"
        isDark={true}
        onChangeThemeMode={vi.fn()}
        onBackToOwnProfile={vi.fn()}
        onOpenUserProfile={vi.fn()}
        onOpenChatWithUser={vi.fn()}
        onOpenNotifications={onOpenNotifications}
        onOpenMembership={vi.fn()}
        onShareToCommunity={vi.fn()}
        onReactToPost={vi.fn()}
        onDeletePost={vi.fn()}
        onSaveWeight={vi.fn().mockResolvedValue(undefined)}
        onDeleteWeight={vi.fn().mockResolvedValue(undefined)}
        onSaveLift={vi.fn().mockResolvedValue(undefined)}
        onDeleteLift={vi.fn().mockResolvedValue(undefined)}
        onSaveProfile={vi.fn().mockResolvedValue(undefined)}
        onOpenSettingsHub={onOpenSettingsHub}
      />
    );

    expect(screen.queryByRole('button', { name: /Editar perfil y ajustes/i })).toBeNull();

    const alertasBtn = screen.getByRole('button', { name: /Alertas \(2\)/i });
    expect(alertasBtn).toBeTruthy();
    fireEvent.click(alertasBtn);
    expect(onOpenNotifications).toHaveBeenCalledTimes(1);

    expect(screen.getByRole('button', { name: /Compartir/i })).toBeTruthy();

    // Quick camera shortcuts stay functional and open profile section in menu
    fireEvent.click(screen.getByRole('button', { name: /Cambiar portada/i }));
    fireEvent.click(screen.getByRole('button', { name: /Cambiar foto de perfil/i }));
    expect(onOpenSettingsHub).toHaveBeenCalledWith('profile');
    expect(onOpenSettingsHub).toHaveBeenCalledTimes(2);
  });
});

describe('Hamburger Menu Exclusive to Own Profile & Replaces "Registrar hoy"', () => {
  it('hides hamburger menu and shows "Registrar hoy" on non-profile views and other users profiles', () => {
    const onQuickCheckIn = vi.fn();
    const onOpenSettingsHub = vi.fn();

    const { rerender } = render(
      <>
        <AppDesktopSidebar
          appMode="fitness"
          activeTab="home"
          communitySection="wall"
          profile={MOCK_PROFILE}
          effectiveTier="pro"
          currentStreak={5}
          unreadCount={0}
          isDark={true}
          showHamburgerMenu={false}
          onToggleTheme={vi.fn()}
          onSelectMode={vi.fn()}
          onSelectTab={vi.fn()}
          onSelectSocialSection={vi.fn()}
          onSetTabDirect={vi.fn()}
          onOpenSettingsHub={onOpenSettingsHub}
        />
        <AppTopHeader
          appMode="fitness"
          activeTab="home"
          unreadCount={0}
          quickCheckInBusy={false}
          isDark={true}
          showHamburgerMenu={false}
          onSelectTab={vi.fn()}
          onSetTabDirect={vi.fn()}
          onOpenSettingsHub={onOpenSettingsHub}
          onQuickCheckIn={onQuickCheckIn}
        />
      </>
    );

    expect(screen.queryByTestId('hamburger-menu-trigger')).toBeNull();
    expect(screen.queryByTestId('sidebar-hamburger-menu-trigger')).toBeNull();

    const checkInBtn = screen.getByRole('button', { name: /Registrar hoy/i });
    expect(checkInBtn).toBeTruthy();
    fireEvent.click(checkInBtn);
    expect(onQuickCheckIn).toHaveBeenCalledTimes(1);

    // Viewing another athlete's profile (activeTab='profile', showHamburgerMenu=false)
    rerender(
      <AppTopHeader
        appMode="social"
        activeTab="profile"
        unreadCount={0}
        quickCheckInBusy={false}
        isDark={true}
        showHamburgerMenu={false}
        onSelectTab={vi.fn()}
        onSetTabDirect={vi.fn()}
        onOpenSettingsHub={onOpenSettingsHub}
        onQuickCheckIn={onQuickCheckIn}
      />
    );
    expect(screen.queryByTestId('hamburger-menu-trigger')).toBeNull();
    expect(screen.getByRole('button', { name: /Registrar hoy/i })).toBeTruthy();
  });

  it('replaces "Registrar hoy" with the hamburger menu on own profile and opens the menu', () => {
    const onOpenSettingsHub = vi.fn();

    const { rerender } = render(
      <>
        <AppDesktopSidebar
          appMode="fitness"
          activeTab="profile"
          communitySection="wall"
          profile={MOCK_PROFILE}
          effectiveTier="pro"
          currentStreak={5}
          unreadCount={0}
          isDark={true}
          showHamburgerMenu={true}
          onToggleTheme={vi.fn()}
          onSelectMode={vi.fn()}
          onSelectTab={vi.fn()}
          onSelectSocialSection={vi.fn()}
          onSetTabDirect={vi.fn()}
          onOpenSettingsHub={onOpenSettingsHub}
        />
        <AppTopHeader
          appMode="fitness"
          activeTab="profile"
          unreadCount={0}
          quickCheckInBusy={false}
          isDark={true}
          showHamburgerMenu={true}
          onSelectTab={vi.fn()}
          onSetTabDirect={vi.fn()}
          onOpenSettingsHub={onOpenSettingsHub}
          onQuickCheckIn={vi.fn()}
        />
      </>
    );

    expect(screen.queryByRole('button', { name: /Registrar hoy/i })).toBeNull();

    const hamburgerTrigger = screen.getByTestId('hamburger-menu-trigger');
    expect(hamburgerTrigger).toBeTruthy();
    fireEvent.click(hamburgerTrigger);
    expect(onOpenSettingsHub).toHaveBeenCalledTimes(1);

    const sidebarMenuTrigger = screen.getByTestId('sidebar-hamburger-menu-trigger');
    fireEvent.click(sidebarMenuTrigger);
    expect(onOpenSettingsHub).toHaveBeenCalledTimes(2);

    // Also replaces "Registrar hoy" in Social mode when viewing own profile
    rerender(
      <AppTopHeader
        appMode="social"
        activeTab="profile"
        unreadCount={0}
        quickCheckInBusy={false}
        isDark={true}
        showHamburgerMenu={true}
        onSelectTab={vi.fn()}
        onSetTabDirect={vi.fn()}
        onOpenSettingsHub={onOpenSettingsHub}
        onQuickCheckIn={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: /Registrar hoy/i })).toBeNull();
    expect(screen.getByTestId('hamburger-menu-trigger')).toBeTruthy();
  });
});

describe('Historias 24h: Single Alba Fitness Gradient Ring (No Double Ring or Purple/Pink)', () => {
  it('renders subtle neutral ring on Tu historia when inactive and single Alba gradient ring when active', () => {
    const { rerender } = render(
      <StoriesBarAndViewer
        currentUser={MOCK_PROFILE}
        isCurrentVerified={true}
        stories={[]}
        myHighlights={[]}
        userAppPrefs={MOCK_PREFS}
        onOpenUserProfile={vi.fn()}
      />
    );

    const inactiveMyRing = screen.getByTestId('my-story-ring');
    expect(inactiveMyRing.getAttribute('data-story-ring')).toBe('neutral');
    expect(inactiveMyRing.className).not.toMatch(/ring-2|fuchsia|purple|pink|violet/i);
    expect(inactiveMyRing.querySelector('[data-testid="social-avatar-story-ring"]')).toBeNull();
    expect(screen.getByTitle('Crear nueva historia')).toBeTruthy();

    rerender(
      <StoriesBarAndViewer
        currentUser={MOCK_PROFILE}
        isCurrentVerified={true}
        stories={[
          {
            id: 'story-own',
            authorId: MOCK_PROFILE.uid,
            authorName: MOCK_PROFILE.displayName,
            authorUsername: MOCK_PROFILE.username || 'alba_athlete',
            authorPhotoUrl: '',
            authorVerified: true,
            mediaType: 'text',
            mediaUrl: '',
            caption: 'Entreno completado',
            bgGradient: 'ember',
            audience: 'all',
            createdAt: { seconds: 200 },
          },
          {
            id: 'story-peer',
            authorId: 'user-2',
            authorName: 'Camila Rojas',
            authorUsername: 'camila_fit',
            authorPhotoUrl: '',
            authorVerified: false,
            mediaType: 'text',
            mediaUrl: '',
            caption: 'PR en sentadilla',
            bgGradient: 'ember',
            audience: 'all',
            createdAt: { seconds: 250 },
          },
        ]}
        myHighlights={[]}
        userAppPrefs={MOCK_PREFS}
        onOpenUserProfile={vi.fn()}
      />
    );

    const activeMyRing = screen.getByTestId('my-story-ring');
    expect(activeMyRing.getAttribute('data-story-ring')).toBe('alba-gradient');
    expect(activeMyRing.className).toContain('from-[#F04E23]');
    expect(activeMyRing.className).not.toMatch(/ring-2|fuchsia|purple|pink|violet/i);
    expect(activeMyRing.querySelector('[data-testid="social-avatar-story-ring"]')).toBeNull();

    const peerRing = screen.getByTestId('story-ring-user-2');
    expect(peerRing.getAttribute('data-story-ring')).toBe('alba-gradient');
    expect(peerRing.className).toContain('from-[#F04E23]');
    expect(peerRing.className).not.toMatch(/ring-2|fuchsia|purple|pink|violet/i);
    expect(peerRing.querySelector('[data-testid="social-avatar-story-ring"]')).toBeNull();
  });

  it('renders SocialAvatar active story ring solely with Alba warm orange/amber gradient', () => {
    render(<SocialAvatar name="Alba Test" hasActiveStory={true} />);
    const ring = screen.getByTestId('social-avatar-story-ring');
    expect(ring.getAttribute('data-story-ring')).toBe('alba-gradient');
    expect(ring.className).toContain('from-[#F04E23]');
    expect(ring.className).not.toMatch(/fuchsia|purple|pink|violet/i);
  });
});

describe('Point 11: 5s Countdown Progress Ring & Exact Audio Choreography', () => {
  it('evaluates exact prep 5s -> start -> halfway -> final 3-2-1 -> finish double beep cues', () => {
    expect(evaluatePrepCountdownCue(5).audio).toBeNull();
    expect(evaluatePrepCountdownCue(4).audio).toBeNull();
    expect(evaluatePrepCountdownCue(3).audio).toBe('sound1');
    expect(evaluatePrepCountdownCue(2).audio).toBe('sound1');
    expect(evaluatePrepCountdownCue(1).audio).toBe('sound1');
    const startCue = evaluatePrepCountdownCue(0);
    expect(startCue.audio).toBe('sound2');
    expect(startCue.voice).toBe('comienza');

    const halfway = evaluateActiveSecondCue(6, 12, false);
    expect(halfway.audio).toBe('sound2');
    expect(halfway.marksHalfwayFired).toBe(true);
    expect(evaluateActiveSecondCue(6, 12, true).audio).toBeNull();

    expect(evaluateActiveSecondCue(3, 12, true).audio).toBe('sound1');
    expect(evaluateActiveSecondCue(2, 12, true).audio).toBe('sound1');
    expect(evaluateActiveSecondCue(1, 12, true).audio).toBe('sound1');

    const finish = evaluateActiveSecondCue(0, 12, true);
    expect(finish.audio).toBe('sound2_double');
    expect(finish.voice).toBe('felicidades');
  });

  it('respects mute without throwing even when Web Audio is unavailable', () => {
    expect(playTimerSound1(true)).toBe(false);
    expect(playTimerSound2(true)).toBe(false);
    expect(playTimerFinishDoubleBeep(true)).toBe(false);
  });

  it('runs full 5s prep -> active -> completion lifecycle on TimedCountdownProgressRing', async () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    render(
      <TimedCountdownProgressRing
        title="Plancha frontal"
        durationSeconds={10}
        prepSeconds={5}
        onComplete={onComplete}
      />
    );

    const ring = screen.getByTestId('timed-progress-ring');
    expect(ring.getAttribute('data-phase')).toBe('idle');

    await act(async () => {
      fireEvent.click(screen.getByTestId('ring-start-btn'));
    });
    expect(ring.getAttribute('data-phase')).toBe('prep');

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(ring.getAttribute('data-phase')).toBe('active');
    expect(screen.getByTestId('ring-visual-cue').textContent).toContain('Comienza');

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('ring-visual-cue').textContent).toContain('Mitad');

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(ring.getAttribute('data-phase')).toBe('completed');
    expect(screen.getByTestId('ring-cue-text').textContent).toContain('Felicidades');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('starts SmartWodTimersPanel with 5s prep Progress Ring on manual click', async () => {
    render(<SmartWodTimersPanel />);
    expect(screen.getByTestId('wod-progress-ring')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByTestId('wod-start-btn'));
    });
    expect(screen.getByTestId('wod-primary-clock').textContent).toBe('5');
  });
});
