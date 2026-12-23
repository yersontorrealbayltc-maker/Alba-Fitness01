import React, { lazy, Suspense, useEffect, useState } from 'react';
import { LayoutGroup } from 'motion/react';
import { useAlbaAppState } from './app/useAlbaAppState';
import {
  AppBottomChrome,
  AppDesktopSidebar,
  AppTopHeader,
} from './components/app/AppNavigationChrome';
import { AppTabContent } from './components/app/AppTabContent';
import { AuthAndSecurityGates } from './components/app/AuthAndSecurityGates';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MobileInstallBanner } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { afterNextPaint, recordAppOpenComplete } from './utils/perf';
import { setActiveClientErrorTab } from './utils/clientErrorReporter';

const AdminPerfDiagnosticsModal = lazy(() =>
  import('./components/AdminPerfDiagnosticsModal').then((m) => ({
    default: m.AdminPerfDiagnosticsModal,
  }))
);

export type { ThemeMode } from './app/lazyViews';

function isHiddenDiagHash(hash: string): boolean {
  const clean = (hash || '').trim().toLowerCase();
  return clean === '#diagnostico' || clean === '#/admin/perf' || clean === '#perf';
}

function GymAppShell() {
  const state = useAlbaAppState();
  const [perfDiagOpen, setPerfDiagOpen] = useState(false);

  useEffect(() => {
    setActiveClientErrorTab(state.user ? state.activeTab : 'auth');
  }, [state.user, state.activeTab]);

  useEffect(() => {
    if (!state.authReady) return;
    return afterNextPaint(() => {
      recordAppOpenComplete({
        authenticated: Boolean(state.user),
        tab: state.activeTab,
      });
    });
  }, [state.authReady, state.user, state.activeTab]);

  useEffect(() => {
    if (!state.isAdmin) {
      setPerfDiagOpen(false);
      return;
    }
    const checkHash = () => {
      if (isHiddenDiagHash(window.location.hash)) {
        setPerfDiagOpen(true);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey || e.altKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setPerfDiagOpen((prev) => !prev);
      }
    };
    const onCustomOpen = () => setPerfDiagOpen(true);

    checkHash();
    window.addEventListener('hashchange', checkHash);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('alba:open-admin-perf-diagnostics', onCustomOpen);
    return () => {
      window.removeEventListener('hashchange', checkHash);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('alba:open-admin-perf-diagnostics', onCustomOpen);
    };
  }, [state.isAdmin]);

  const gatedScreen = (
    <AuthAndSecurityGates
      authReady={state.authReady}
      user={state.user}
      emailVerifiedFlag={state.emailVerifiedFlag}
      setEmailVerifiedFlag={state.setEmailVerifiedFlag}
      setProfileReady={state.setProfileReady}
      verificationFeedback={state.verificationFeedback}
      setVerificationFeedback={state.setVerificationFeedback}
      resendingVerification={state.resendingVerification}
      setResendingVerification={state.setResendingVerification}
      profile={state.profile}
      profileError={state.profileError}
      setProfileError={state.setProfileError}
      mfaLoaded={state.mfaLoaded}
      mfaConfig={state.mfaConfig}
      mfaUnlocked={state.mfaUnlocked}
      setMfaUnlocked={state.setMfaUnlocked}
    />
  );

  if (
    !state.authReady ||
    !state.user ||
    !state.emailVerifiedFlag ||
    !state.profile ||
    (state.mfaLoaded && state.mfaConfig.enabled && !state.mfaUnlocked)
  ) {
    return (
      <>
        {gatedScreen}
        <OfflineIndicator />
      </>
    );
  }

  const isViewingOwnProfile =
    state.activeTab === 'profile' &&
    (!state.viewedProfileUid || state.viewedProfileUid === state.user.uid);

  return (
    <LayoutGroup id="alba-workspace-shared">
      <div className="min-h-screen bg-[var(--alba-canvas)] text-[var(--alba-ink)] pb-24 md:pb-14">
        <AppDesktopSidebar
          appMode={state.appMode}
          activeTab={state.activeTab}
          communitySection={state.communitySection}
          language={state.appPrefs.language}
          profile={state.profile}
          effectiveTier={state.effectiveTier}
          currentStreak={state.currentGymStreak}
          unreadCount={state.unreadCount}
          unreadMessagesCount={state.unreadMessagesCount}
          isDark={state.isDark}
          showHamburgerMenu={isViewingOwnProfile}
          onToggleTheme={state.setThemeMode}
          onSelectMode={state.handleSelectMode}
          onSelectTab={state.handleSelectNavTab}
          onSelectSocialSection={state.handleSelectSocialSection}
          onSetTabDirect={state.setActiveTab}
          onOpenSettingsHub={state.openSettingsHub}
        />

        <div className="lg:pl-[256px] min-h-screen flex flex-col">
          <AppTopHeader
            appMode={state.appMode}
            activeTab={state.activeTab}
            communitySection={state.communitySection}
            language={state.appPrefs.language}
            profile={state.profile}
            unreadCount={state.unreadCount}
            unreadMessagesCount={state.unreadMessagesCount}
            quickCheckInBusy={state.quickCheckInBusy}
            isDark={state.isDark}
            showHamburgerMenu={isViewingOwnProfile}
            onToggleTheme={state.setThemeMode}
            onSelectTab={state.handleSelectNavTab}
            onSelectSocialSection={state.handleSelectSocialSection}
            onSetTabDirect={state.setActiveTab}
            onOpenSettingsHub={state.openSettingsHub}
            onOpenSocialComposer={state.openSocialComposer}
            onQuickCheckIn={() => void state.handleQuickTodayCheckIn()}
          />

          <MobileInstallBanner />

          <div className="flex-1">
            <AppTabContent state={state} />
          </div>
        </div>

        <AppBottomChrome
          appMode={state.appMode}
          activeTab={state.activeTab}
          communitySection={state.communitySection}
          language={state.appPrefs.language}
          isOnline={state.isOnline}
          onSelectTab={state.handleSelectNavTab}
          onSelectSocialSection={state.handleSelectSocialSection}
        />

        <OfflineIndicator />

        {state.isAdmin && perfDiagOpen && (
          <Suspense fallback={null}>
            <AdminPerfDiagnosticsModal
              isOpen={perfDiagOpen}
              isAdmin={state.isAdmin}
              onClose={() => setPerfDiagOpen(false)}
            />
          </Suspense>
        )}
      </div>
    </LayoutGroup>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GymAppShell />
    </ErrorBoundary>
  );
}
