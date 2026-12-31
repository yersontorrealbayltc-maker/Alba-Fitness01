import React, { Suspense } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, QrCode, X } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import { Button, ScreenHeader } from '../ui';
import {
  AlbaIntelligenceHub,
  CommunityView,
  HamburgerSettingsView,
  HomeDashboardView,
  InstagramProfileView,
  InterstitialAdModal,
  MembershipModal,
  MessagesView,
  NotificationsView,
  NutritionMacrosCard,
  ProgressView,
  RoutinesView,
  StreakCelebrationModal,
  ViewFallback,
} from '../../app/lazyViews';
import { useAlbaAppState } from '../../app/useAlbaAppState';
import {
  deleteCoachLibraryItem,
  deleteCoachThread,
  renameCoachThread,
  saveCoachLibraryItem,
  saveCoachThread,
  togglePinCoachLibraryItem,
} from '../../services/coachHistoryService';
import {
  blockUserAccount,
  clearCoachMemory,
  createNotificationLog,
  deleteAttendanceLog,
  deleteLiftLog,
  deleteNotificationLog,
  deleteTrainingProgram,
  deleteWeightLog,
  deleteWorkoutRoutine,
  markNotificationRead,
  regeneratePersonalizedRoutines,
  saveAttendanceLog,
  saveCoachMemory,
  saveLiftLog,
  saveTrainingProgramWithRoutines,
  saveWeightLog,
  saveWorkoutRoutine,
  unblockUserAccount,
  updateTrainingProgramVersion,
  updateUserProfilePreferences,
} from '../../services/gymService';
import { PostWorkoutFeeling, RoutineDiscipline } from '../../types';
import { getTodayKey } from '../../utils/fitnessUtils';
import { AdBanner } from '../AdBanner';
import { AppWorkspaceModeBar } from './AppNavigationChrome';
import { WorkoutStreakLivePill } from '../WorkoutStreakLivePill';
import { TrainingSubscreenSkeleton } from '../routines/TrainingSubscreenSkeleton';
import { ErrorBoundary } from '../ErrorBoundary';

type AlbaState = ReturnType<typeof useAlbaAppState>;

interface AppTabContentProps {
  state: AlbaState;
}

export const AppTabContent: React.FC<AppTabContentProps> = ({ state }) => {
  const {
    user,
    appPrefs,
    updateAppPrefs,
    activateMonthlyStreakProtector,
    profile,
    logs,
    routines,
    trainingPrograms,
    coachMemory,
    coachThreads,
    coachLibrary,
    notifications,
    weights,
    liftLogs,
    nutritionLogs,
    mfaConfig,
    monetizationSettings,
    allPublicProfiles,
    allFollows,
    blockedUsers,
    activeStories,
    myHighlights,
    posts,
    loadingPosts,
    myReactions,
    reactingPostId,
    viewedProfileUid,
    setViewedProfileUid,
    activeChatPartnerUid,
    setActiveChatPartnerUid,
    activeCelebration,
    setActiveCelebration,
    workoutFinishPill,
    triggerWorkoutFinishPill,
    dismissWorkoutFinishPill,
    socialRefreshSignal,
    isRefreshingSocialFeed,
    handleRefreshSocialFeed,
    prefillSharePost,
    setPrefillSharePost,
    prefillChatDraft,
    setPrefillChatDraft,
    membershipModalOpen,
    setMembershipModalOpen,
    membershipModalTab,
    checkoutNotice,
    clearCheckoutNotice,
    quickCheckInBusy,
    quickCheckInError,
    setQuickCheckInError,
    appMode,
    communitySection,
    setCommunitySection,
    trainingSection,
    setTrainingSection,
    selectedProgramId,
    setSelectedProgramId,
    myTrainingSubTab,
    setMyTrainingSubTab,
    trainingExplorerResetSignal,
    trainingExplorerHubOpen,
    setTrainingExplorerHubOpen,
    savedTrainingScrollY,
    currentBreadcrumbLabel,
    streakOptions,
    activeTab,
    setActiveTab,
    foodScannerTrigger,
    themeMode,
    setThemeMode,
    isDark,
    setActiveWorkoutActive,
    backgroundWorkoutSummary,
    setBackgroundWorkoutSummary,
    recoveredSessionNotice,
    dismissRecoveredSessionNotice,
    expiredWorkoutSnapshot,
    savingExpiredSession,
    handleSaveExpiredSession,
    dismissExpiredSession,
    handleExpiredSessionFromTraining,
    resumeActiveWorkoutTrigger,
    resumeBackgroundWorkout,
    openTrainingPrograms,
    isOnline,
    hasActiveAdReward,
    rewardClaimBusy,
    interstitialState,
    setInterstitialState,
    unreadCount,
    blockedUidSet,
    effectiveTier,
    isAdmin,
    resolvedMonetization,
    showAds,
    currentGymStreak,
    isCurrentVerified,
    latestWeightKg,
    handleQuickTodayCheckIn,
    handleReactToPost,
    handleDeletePost,
    openUserProfile,
    openChatWithUser,
    openChatWithShareText,
    handleSelectMode,
    openSettingsHubSection,
    settingsHubSection,
    closeSettingsHub,
    handleSaveOwnProfilePatch,
    handleLogout,
    handleClaimReward24h,
    openMembershipModal,
    openNutritionScanner,
    scannerReturnLabel,
    handleReturnFromNutritionScanner,
    handleSaveNutritionParams,
    aiCoachModalOpen,
    openAiCoach,
    closeAiCoach,
    socialComposerTrigger,
    progressTabRequest,
    openProgressSection,
  } = state;

  const reducedMotion = useReducedMotionPreference();
  const hasActiveSessionInBackground = Boolean(backgroundWorkoutSummary);
  const shouldKeepTrainingMounted = activeTab === 'training' || hasActiveSessionInBackground;
  const trainingSkeletonVariant = trainingExplorerHubOpen ? 'hub' : trainingSection;
  const wasTrainingMountedRef = React.useRef<boolean>(shouldKeepTrainingMounted);
  const [showBriefTrainingSkeleton, setShowBriefTrainingSkeleton] = React.useState(false);

  React.useEffect(() => {
    if (!aiCoachModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAiCoach();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [aiCoachModalOpen, closeAiCoach]);

  React.useEffect(() => {
    const wasMounted = wasTrainingMountedRef.current;
    wasTrainingMountedRef.current = shouldKeepTrainingMounted;

    if (activeTab === 'training' && !wasMounted) {
      if (reducedMotion) {
        setShowBriefTrainingSkeleton(false);
        return;
      }
      setShowBriefTrainingSkeleton(true);
      let cancelled = false;
      const fallbackTimer = window.setTimeout(() => {
        if (!cancelled) setShowBriefTrainingSkeleton(false);
      }, 280);
      const rafId = window.requestAnimationFrame(() => {
        if (!cancelled) setShowBriefTrainingSkeleton(false);
      });
      return () => {
        cancelled = true;
        window.clearTimeout(fallbackTimer);
        window.cancelAnimationFrame(rafId);
      };
    }

    if (activeTab !== 'training') {
      setShowBriefTrainingSkeleton(false);
    }
  }, [activeTab, shouldKeepTrainingMounted, reducedMotion]);

  if (!user || !profile) return null;

  const formatCompactClock = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
  };

  return (
    <>
      <main className="max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 lg:pt-7 space-y-6">
        <AppWorkspaceModeBar
          appMode={appMode}
          language={appPrefs.language}
          onSelectMode={handleSelectMode}
          className="lg:hidden"
        />

        {recoveredSessionNotice && backgroundWorkoutSummary && (
          <div
            role="status"
            aria-live="polite"
            data-testid="recovered-session-notice"
            className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-[var(--alba-ink)] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Sesión en curso recuperada
              </p>
              <p className="text-xs sm:text-sm font-semibold truncate">
                {backgroundWorkoutSummary.routineTitle} · {backgroundWorkoutSummary.doneSets}/
                {backgroundWorkoutSummary.totalSets} series ·{' '}
                <span className="font-mono-num">
                  {formatCompactClock(backgroundWorkoutSummary.effectiveSeconds)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="primary"
                onClick={() => {
                  dismissRecoveredSessionNotice();
                  resumeBackgroundWorkout();
                }}
                className="min-h-[44px]"
              >
                Reanudar sesión
              </Button>
              <button
                type="button"
                onClick={dismissRecoveredSessionNotice}
                aria-label="Cerrar aviso de sesión recuperada"
                className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        {expiredWorkoutSnapshot && !backgroundWorkoutSummary && (
          <div
            role="status"
            aria-live="polite"
            data-testid="expired-session-notice"
            className="rounded-2xl border border-amber-500/45 bg-amber-500/10 text-[var(--alba-ink)] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Tu sesión anterior caducó
              </p>
              <p className="text-xs sm:text-sm font-semibold truncate">
                {expiredWorkoutSnapshot.routineTitle} · {expiredWorkoutSnapshot.doneSets}/
                {expiredWorkoutSnapshot.totalSets} series registradas
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="primary"
                disabled={savingExpiredSession}
                data-testid="save-expired-session-btn"
                onClick={() => {
                  void handleSaveExpiredSession();
                }}
                className="min-h-[44px]"
              >
                {savingExpiredSession ? 'Guardando...' : 'Guardar lo registrado'}
              </Button>
              <button
                type="button"
                disabled={savingExpiredSession}
                onClick={dismissExpiredSession}
                aria-label="Descartar sesión anterior caducada"
                className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]"
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        {backgroundWorkoutSummary && activeTab !== 'training' && !recoveredSessionNotice && (
          <div
            role="region"
            aria-label="Sesión de entrenamiento en segundo plano"
            className="rounded-2xl border border-[#F04E23]/45 bg-[var(--alba-surface)] text-[var(--alba-ink)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#F04E23]">
                {backgroundWorkoutSummary.isPaused ? 'Entrenamiento en pausa' : 'Entrenamiento activo'} ·{' '}
                <span className="font-mono-num">
                  {formatCompactClock(backgroundWorkoutSummary.effectiveSeconds)}
                </span>
              </p>
              <p className="text-xs sm:text-sm font-semibold truncate">
                {backgroundWorkoutSummary.routineTitle} · {backgroundWorkoutSummary.doneSets}/
                {backgroundWorkoutSummary.totalSets} series
              </p>
            </div>
            <Button
              variant="primary"
              onClick={resumeBackgroundWorkout}
              className="shrink-0"
            >
              Volver a sesión
            </Button>
          </div>
        )}

        {activeTab !== 'home' && (
          <div
            aria-label="Ruta actual"
            className={`hidden sm:flex items-center justify-between text-xs font-semibold ${ALBA_CLASSES.textMuted} px-1 -mb-3`}
          >
            <span>{currentBreadcrumbLabel}</span>
          </div>
        )}

        {quickCheckInError && (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-red-600 dark:text-red-400"
          >
            <span>{quickCheckInError}</span>
            <button
              type="button"
              onClick={() => setQuickCheckInError('')}
              className="underline shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}
        {effectiveTier === 'promedio' && activeTab === 'progress' && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-2 border-b border-[var(--alba-hairline)]">
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Cuenta Promedio · ¿Entrenas presencialmente en Alba Fitness o quieres verificación Pro?
            </p>
            <Button
              variant="ghost"
              leftIcon={<QrCode className="w-4 h-4 text-[#F04E23]" />}
              onClick={() => openMembershipModal('qr')}
              className="text-[#F04E23] shrink-0"
            >
              Activar QR Elite o Pro
            </Button>
          </div>
        )}

        {/* Shared-Element Stage Accent Bar linking Fitness <-> Social */}
        <motion.div
          layoutId="alba-workspace-stage-accent"
          data-testid="workspace-shared-stage"
          data-workspace-mode={appMode}
          transition={
            reducedMotion
              ? { duration: 0.08 }
              : { type: 'spring', stiffness: 360, damping: 30 }
          }
          className={`h-0.5 rounded-full transition-colors ${
            appMode === 'social'
              ? 'bg-gradient-to-r from-[#0F1115] via-[#F04E23] to-transparent dark:from-white dark:via-[#F04E23]'
              : 'bg-gradient-to-r from-[#F04E23] via-[#FF7A4D] to-transparent'
          }`}
        />

        {/* Desmonta Entrenamiento por completo sin sesión activa; la mantiene solo durante sesión vigente (con 3D apagado en segundo plano) */}
        {shouldKeepTrainingMounted && (
          <div
            data-testid="training-tab-container"
            className={activeTab === 'training' ? '' : 'hidden'}
          >
            <ErrorBoundary
              variant="tab"
              tabId="training"
              tabName="Entrenamiento"
              preserveSessionHint={hasActiveSessionInBackground}
            >
              {activeTab === 'training' && showBriefTrainingSkeleton ? (
                <TrainingSubscreenSkeleton variant={trainingSkeletonVariant} />
              ) : (
                <Suspense
                  fallback={<TrainingSubscreenSkeleton variant={trainingSkeletonVariant} />}
                >
                  <RoutinesView
                  profile={profile}
                  userAppPrefs={appPrefs}
                  routines={routines}
                  trainingPrograms={trainingPrograms}
                  logs={logs}
                  liftLogs={liftLogs}
                  weights={weights}
                  nutritionLogs={nutritionLogs}
                  isOnline={isOnline}
                  isActiveTab={activeTab === 'training'}
                  initialExplorerHubOpen={trainingExplorerHubOpen}
                  onExplorerHubOpenChange={setTrainingExplorerHubOpen}
                  savedScrollY={savedTrainingScrollY}
                  controlledTrainingSection={trainingSection}
                  onChangeTrainingSection={setTrainingSection}
                  selectedProgramId={selectedProgramId}
                  onSelectProgramId={setSelectedProgramId}
                  controlledMyTrainingSubTab={myTrainingSubTab}
                  onChangeMyTrainingSubTab={setMyTrainingSubTab}
                  onActiveWorkoutSummaryChange={setBackgroundWorkoutSummary}
                  onWorkoutSessionExpired={handleExpiredSessionFromTraining}
                  resumeActiveWorkoutTrigger={resumeActiveWorkoutTrigger}
                  explorerResetSignal={trainingExplorerResetSignal}
              coachMemory={coachMemory}
              coachThreads={coachThreads}
              coachLibrary={coachLibrary}
              latestWeightKg={latestWeightKg}
              effectiveTier={effectiveTier}
              isAdmin={isAdmin}
              onSaveCoachMemory={async (updates) => {
                await saveCoachMemory(user.uid, updates);
              }}
              onClearCoachMemory={async () => {
                await clearCoachMemory(user.uid);
              }}
              onSaveCoachThread={(payload) => saveCoachThread(user.uid, payload)}
              onRenameCoachThread={(threadId, newTitle) =>
                renameCoachThread(user.uid, threadId, newTitle)
              }
              onDeleteCoachThread={(threadId) => deleteCoachThread(user.uid, threadId)}
              onSaveLibraryItem={(payload) => saveCoachLibraryItem(user.uid, payload)}
              onTogglePinLibraryItem={(itemId, pinned) =>
                togglePinCoachLibraryItem(user.uid, itemId, pinned)
              }
              onDeleteLibraryItem={(itemId) => deleteCoachLibraryItem(user.uid, itemId)}
              onGoToProgress={() => setActiveTab('progress')}
              onOpenNutritionScanner={openNutritionScanner}
              onSaveRoutine={async (routine, isNew) => {
                await saveWorkoutRoutine(user.uid, routine, isNew);
              }}
              onDeleteRoutine={async (routineId) => {
                await deleteWorkoutRoutine(user.uid, routineId);
              }}
              onSaveTrainingProgram={async (programRecord, routinesToSave) => {
                await saveTrainingProgramWithRoutines(user.uid, programRecord, routinesToSave);
              }}
              onApplyProgramAdaptation={async (programId, updates, updatedRoutines) => {
                await updateTrainingProgramVersion(user.uid, programId, updates, updatedRoutines);
              }}
              onDeleteTrainingProgram={async (programId) => {
                await deleteTrainingProgram(user.uid, programId);
              }}
              onRegenerateRoutines={async () => {
                await regeneratePersonalizedRoutines(user.uid, profile.goal, profile.level);
              }}
              onSaveLift={async (payload) => {
                await saveLiftLog(user.uid, payload);
              }}
              onShareToCommunity={(text) => {
                setPrefillSharePost(text);
                setActiveTab('community');
              }}
              onShareToChat={openChatWithShareText}
              onActiveWorkoutChange={setActiveWorkoutActive}
              onCompleteWorkoutAttendance={async (
                routine,
                elapsedMinutes,
                feeling?: PostWorkoutFeeling | '',
                customNotes?: string
              ) => {
                await saveAttendanceLog(
                  user.uid,
                  getTodayKey(),
                  {
                    routineId: routine.id,
                    routineName: routine.title,
                    durationMinutes: elapsedMinutes,
                    notes: customNotes || 'Completada desde modo entrenamiento',
                    feeling: feeling || '',
                  },
                  logs
                );
                triggerWorkoutFinishPill(routine.title, elapsedMinutes);
              }}
                />
              </Suspense>
              )}
            </ErrorBoundary>
          </div>
        )}

        {/* Shared-Element Mode Stage Transition (Alba Fitness <-> Alba Social) */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`workspace-stage-${appMode}-${activeTab === 'settings_hub' ? 'menu' : 'main'}`}
            initial={
              reducedMotion
                ? { opacity: 1 }
                : {
                    opacity: 0,
                    x: appMode === 'social' ? 18 : -18,
                    scale: 0.99,
                  }
            }
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    x: appMode === 'social' ? -14 : 14,
                    scale: 0.99,
                  }
            }
            transition={
              reducedMotion
                ? { duration: 0.08 }
                : { type: 'spring', stiffness: 340, damping: 32, mass: 0.8 }
            }
            className="space-y-6"
          >
            {activeTab === 'home' && (
              <ErrorBoundary variant="tab" tabId="home" tabName="Inicio">
                <Suspense fallback={<ViewFallback />}>
                  <div className="alba-view-enter">
                    <HomeDashboardView
                      profile={profile}
                      effectiveTier={effectiveTier}
                      proPriceUsd={resolvedMonetization.proPriceUsd}
                      logs={logs}
                      routines={routines}
                      trainingPrograms={trainingPrograms}
                      liftLogs={liftLogs}
                      nutritionLogs={nutritionLogs}
                      weights={weights}
                      coachMemory={coachMemory}
                      language={appPrefs.language}
                      weightUnit={appPrefs.weightUnit}
                      streakOptions={streakOptions}
                      quickCheckInBusy={quickCheckInBusy}
                      onQuickCheckIn={handleQuickTodayCheckIn}
                      onGoToTraining={() => setActiveTab('training')}
                      onGoToPrograms={() => openTrainingPrograms(null)}
                      onGoToProgress={() => setActiveTab('progress')}
                      onGoToProgressSection={openProgressSection}
                      onOpenAiCoach={openAiCoach}
                      onOpenNutritionScanner={openNutritionScanner}
                      onGoToCommunity={() => setActiveTab('community')}
                      onOpenMembership={openMembershipModal}
                    />
                  </div>
                </Suspense>
              </ErrorBoundary>
            )}

        {activeTab === 'nutrition' && (
          <ErrorBoundary variant="tab" tabId="nutrition" tabName="Nutrición">
          <Suspense fallback={<ViewFallback />}>
            <div className="alba-view-enter space-y-6">
              <ScreenHeader
                testId="nutrition-screen-header"
                title="Nutrición"
                subtitle="Resumen diario, macros, menú sugerido y escáner de comidas."
                action={
                  <Button variant="secondary" onClick={() => setActiveTab('progress')}>
                    Ver progreso
                  </Button>
                }
              />
              <NutritionMacrosCard
                userEmail={user.email || ''}
                profile={profile}
                weights={weights}
                routines={routines}
                attendanceLogs={logs}
                nutritionLogs={nutritionLogs}
                monetizationSettings={monetizationSettings}
                openScannerSignal={foodScannerTrigger}
                scannerReturnLabel={scannerReturnLabel}
                onReturnFromScanner={handleReturnFromNutritionScanner}
                onOpenMembership={openMembershipModal}
                onOpenNutritionSettings={() => openSettingsHubSection('nutrition')}
                onSaveNutritionParams={handleSaveNutritionParams}
              />
            </div>
          </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'progress' && (
          <ErrorBoundary variant="tab" tabId="progress" tabName="Progreso">
          <Suspense fallback={<ViewFallback />}>
            <ProgressView
              userEmail={user.email || ''}
              profile={profile}
              userAppPrefs={appPrefs}
              requestedTab={progressTabRequest}
              onUpdateRestDays={async (codes) => {
                await updateAppPrefs({ restDayCodes: codes });
              }}
              onActivateStreakProtector={activateMonthlyStreakProtector}
              onUpdateVacationMode={async ({ enabled, startDateKey, endDateKey }) => {
                await updateAppPrefs({
                  vacationModeEnabled: enabled,
                  vacationStartDateKey: startDateKey,
                  vacationEndDateKey: endDateKey,
                });
              }}
              onUpdateTargetWeight={async (targetWeightKg) => {
                await updateAppPrefs({ targetWeightKg });
              }}
              logs={logs}
              weights={weights}
              liftLogs={liftLogs}
              nutritionLogs={nutritionLogs}
              routines={routines}
              trainingPrograms={trainingPrograms}
              monetizationSettings={monetizationSettings}
              onSaveAttendance={async (dateKey, payload) => {
                await saveAttendanceLog(user.uid, dateKey, payload, logs);
              }}
              onDeleteAttendance={async (dateKey) => {
                await deleteAttendanceLog(user.uid, dateKey, logs);
              }}
              onSaveWeight={async (dateKey, weightKg, notes) => {
                await saveWeightLog(user.uid, dateKey, weightKg, notes);
              }}
              onDeleteWeight={async (dateKey) => {
                await deleteWeightLog(user.uid, dateKey);
              }}
              onSaveLift={async (payload) => {
                await saveLiftLog(user.uid, payload);
              }}
              onDeleteLift={async (logId) => {
                await deleteLiftLog(user.uid, logId);
              }}
              onSaveHeight={async (newHeightCm) => {
                await updateUserProfilePreferences(
                  user.uid,
                  {
                    displayName: profile.displayName,
                    goal: profile.goal,
                    level: profile.level,
                    weeklyTargetDays: profile.weeklyTargetDays,
                    heightCm: newHeightCm,
                    age: profile.age,
                    sex: profile.sex,
                    photoUrl: profile.photoUrl,
                    coverUrl: profile.coverUrl,
                    username: profile.username,
                    bio: profile.bio,
                    inactivityThresholdDays: profile.inactivityThresholdDays,
                    notificationsEnabled: profile.notificationsEnabled,
                    socialNotificationsEnabled: profile.socialNotificationsEnabled,
                    reminderHour: profile.reminderHour,
                  },
                  {
                    userEmail: user.email || '',
                    profile,
                    streakDays: currentGymStreak,
                  }
                );
              }}
              onSaveNutritionParams={handleSaveNutritionParams}
              onOpenMembership={openMembershipModal}
              onGoToTraining={() => setActiveTab('training')}
              onGoToNotifications={() => setActiveTab('notifications')}
              onShareToCommunity={(text) => {
                setPrefillSharePost(text);
                setActiveTab('community');
              }}
              onShareToChat={openChatWithShareText}
            />
          </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'community' && (
          <ErrorBoundary variant="tab" tabId="community" tabName="Comunidad">
          <Suspense fallback={<ViewFallback />}>
            <CommunityView
              userEmail={user.email || ''}
              profile={profile}
              logs={logs}
              liftLogs={liftLogs}
              settings={monetizationSettings}
              adFreeActive={hasActiveAdReward}
              userAppPrefs={appPrefs}
              onUpdateAppPrefs={updateAppPrefs}
              allPublicProfiles={allPublicProfiles}
              follows={allFollows}
              blockedUsers={blockedUsers}
              stories={activeStories}
              myHighlights={myHighlights}
              posts={posts}
              loadingPosts={loadingPosts}
              myReactions={myReactions}
              reactingPostId={reactingPostId}
              prefillPostContent={prefillSharePost}
              onClearPrefill={() => setPrefillSharePost('')}
              onReactToPost={handleReactToPost}
              activeSection={communitySection}
              onSectionChange={setCommunitySection}
              refreshSignal={socialRefreshSignal}
              openComposerSignal={socialComposerTrigger}
              onRefreshFeed={handleRefreshSocialFeed}
              isRefreshingFeed={isRefreshingSocialFeed}
              onBlockUser={(target) => blockUserAccount(user.uid, target)}
              onUnblockUser={(blockedUid) => unblockUserAccount(user.uid, blockedUid)}
              onOpenMembership={openMembershipModal}
              onOpenUserProfile={openUserProfile}
              onOpenChatWithUser={openChatWithUser}
              onShareToChat={openChatWithShareText}
            />
          </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'messages' && (
          <ErrorBoundary variant="tab" tabId="messages" tabName="Mensajes">
          <Suspense fallback={<ViewFallback />}>
            <MessagesView
              currentUser={profile}
              isCurrentVerified={isCurrentVerified}
              effectiveTier={effectiveTier}
              isAdmin={isAdmin}
              userAppPrefs={appPrefs}
              allProfiles={allPublicProfiles}
              follows={allFollows}
              blockedUidSet={blockedUidSet}
              initialPartnerUid={activeChatPartnerUid}
              onClearInitialPartner={() => setActiveChatPartnerUid(null)}
              initialDraftText={prefillChatDraft}
              onClearInitialDraft={() => setPrefillChatDraft('')}
              onOpenUserProfile={openUserProfile}
              onOpenMembership={openMembershipModal}
              onTriggerStreakCelebration={setActiveCelebration}
            />
          </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'notifications' && (
          <ErrorBoundary variant="tab" tabId="notifications" tabName="Notificaciones">
          <Suspense fallback={<ViewFallback />}>
            <NotificationsView
              profile={profile}
              logs={logs}
              notifications={notifications}
              onUpdateReminderSettings={async (updates) => {
                await updateUserProfilePreferences(
                  user.uid,
                  {
                    displayName: profile.displayName,
                    username: profile.username,
                    bio: profile.bio,
                    photoUrl: profile.photoUrl,
                    coverUrl: profile.coverUrl,
                    goal: profile.goal,
                    level: profile.level,
                    weeklyTargetDays: profile.weeklyTargetDays,
                    socialNotificationsEnabled: profile.socialNotificationsEnabled,
                    heightCm: profile.heightCm,
                    age: profile.age,
                    sex: profile.sex,
                    ...updates,
                  },
                  {
                    userEmail: user.email || '',
                    profile,
                    streakDays: currentGymStreak,
                  }
                );
              }}
              onCreateNotification={async (payload) => {
                await createNotificationLog(user.uid, payload);
              }}
              onMarkRead={async (id) => {
                await markNotificationRead(user.uid, id);
              }}
              onDeleteNotification={async (id) => {
                await deleteNotificationLog(user.uid, id);
              }}
              onGoToCalendar={() => setActiveTab('progress')}
            />
          </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'profile' && (
          <ErrorBoundary variant="tab" tabId="profile" tabName="Perfil">
          <Suspense fallback={<ViewFallback />}>
            <InstagramProfileView
              userEmail={user.email || ''}
              currentProfile={profile}
              targetUid={viewedProfileUid || user.uid}
              userAppPrefs={appPrefs}
              onUpdateAppPrefs={updateAppPrefs}
              onActivateStreakProtector={activateMonthlyStreakProtector}
              allPublicProfiles={allPublicProfiles}
              follows={allFollows}
              posts={posts}
              stories={activeStories}
              myReactions={myReactions}
              reactingPostId={reactingPostId}
              logs={logs}
              weights={weights}
              liftLogs={liftLogs}
              routines={routines}
              monetizationSettings={monetizationSettings}
              mfaConfig={mfaConfig}
              signInTime={user.metadata.lastSignInTime}
              unreadNotificationsCount={unreadCount}
              themeMode={themeMode}
              isDark={isDark}
              onChangeThemeMode={setThemeMode}
              onBackToOwnProfile={() => setViewedProfileUid(null)}
              onOpenUserProfile={openUserProfile}
              onOpenChatWithUser={openChatWithUser}
              onOpenNotifications={() => setActiveTab('notifications')}
              onOpenMembership={openMembershipModal}
              onShareToCommunity={(text) => {
                setPrefillSharePost(text);
                setActiveTab('community');
              }}
              onShareToChat={openChatWithShareText}
              blockedUidSet={blockedUidSet}
              onBlockUser={(target) => blockUserAccount(user.uid, target)}
              onReactToPost={handleReactToPost}
              onDeletePost={handleDeletePost}
              onSaveWeight={async (dateKey, weightKg, notes) => {
                await saveWeightLog(user.uid, dateKey, weightKg, notes);
              }}
              onDeleteWeight={async (dateKey) => {
                await deleteWeightLog(user.uid, dateKey);
              }}
              onSaveLift={async (payload) => {
                await saveLiftLog(user.uid, payload);
              }}
              onDeleteLift={async (logId) => {
                await deleteLiftLog(user.uid, logId);
              }}
              onSaveProfile={async (updates) => {
                await updateUserProfilePreferences(
                  user.uid,
                  {
                    ...updates,
                    heightCm: updates.heightCm ?? profile.heightCm,
                    age: updates.age ?? profile.age,
                    sex: updates.sex ?? profile.sex,
                    photoUrl: updates.photoUrl ?? profile.photoUrl,
                    coverUrl: updates.coverUrl ?? profile.coverUrl,
                    username: updates.username ?? profile.username,
                    bio: updates.bio ?? profile.bio,
                    inactivityThresholdDays:
                      updates.inactivityThresholdDays ?? profile.inactivityThresholdDays,
                    notificationsEnabled:
                      updates.notificationsEnabled ?? profile.notificationsEnabled,
                    socialNotificationsEnabled:
                      updates.socialNotificationsEnabled ?? profile.socialNotificationsEnabled,
                    reminderHour: updates.reminderHour ?? profile.reminderHour,
                  },
                  {
                    userEmail: user.email || '',
                    profile,
                    streakDays: currentGymStreak,
                  }
                );
              }}
              onOpenSettingsHub={openSettingsHubSection}
              onActivateDisciplineRoutine={async (disciplineId: RoutineDiscipline) => {
                const { buildDisciplineStarterRoutine } = await import(
                  '../../utils/disciplineEngine'
                );
                const starter = buildDisciplineStarterRoutine(
                  user.uid,
                  disciplineId,
                  profile.level
                );
                await saveWorkoutRoutine(user.uid, starter, true);
              }}
            />
          </Suspense>
          </ErrorBoundary>
        )}

            {activeTab === 'settings_hub' && (
              <ErrorBoundary variant="tab" tabId="settings_hub" tabName="Ajustes">
              <Suspense fallback={<ViewFallback />}>
                <HamburgerSettingsView
                  profile={profile}
                  userEmail={user.email || ''}
                  isCurrentVerified={isCurrentVerified}
                  isAdmin={isAdmin}
                  userAppPrefs={appPrefs}
                  themePreference={themeMode}
                  isDark={isDark}
                  allPublicProfiles={allPublicProfiles}
                  monetizationSettings={monetizationSettings}
                  mfaConfig={mfaConfig}
                  nutritionLogs={nutritionLogs}
                  signInTime={user.metadata.lastSignInTime}
                  initialSection={settingsHubSection}
                  onChangeThemePreference={setThemeMode}
                  onSaveProfile={handleSaveOwnProfilePatch}
                  onUpdateAppPrefs={updateAppPrefs}
                  onOpenFullProfile={() => {
                    setViewedProfileUid(null);
                    setActiveTab('profile');
                  }}
                  onOpenNotifications={() => setActiveTab('notifications')}
                  onOpenMembership={openMembershipModal}
                  onBack={closeSettingsHub}
                  onLogout={handleLogout}
                />
              </Suspense>
              </ErrorBoundary>
            )}
          </motion.div>
        </AnimatePresence>

        {showAds && (
          <AdBanner
            settings={monetizationSettings}
            viewerTier={effectiveTier}
            onOpenMembership={openMembershipModal}
            rewardBusy={rewardClaimBusy}
            onClaimReward24h={() => {
              void handleClaimReward24h();
            }}
          />
        )}
      </main>

      {interstitialState.open && (
        <Suspense fallback={null}>
          <InterstitialAdModal
            isOpen={interstitialState.open}
            mode={interstitialState.mode}
            viewerTier={effectiveTier}
            settings={monetizationSettings}
            onClose={() => setInterstitialState((prev) => ({ ...prev, open: false }))}
            onOpenProUpgrade={() => openMembershipModal('pro')}
            onClaimReward24h={handleClaimReward24h}
          />
        </Suspense>
      )}

      {membershipModalOpen && (
        <Suspense fallback={null}>
          <MembershipModal
            isOpen={membershipModalOpen}
            initialTab={membershipModalTab}
            profile={profile}
            settings={monetizationSettings}
            mfaConfig={mfaConfig}
            checkoutNotice={checkoutNotice}
            onClearCheckoutNotice={clearCheckoutNotice}
            onClose={() => {
              clearCheckoutNotice();
              setMembershipModalOpen(false);
            }}
          />
        </Suspense>
      )}

      {/* Global Alba Intelligence Hub Modal (accesible desde el botón flotante e Inicio sin perder el contexto) */}
      {aiCoachModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Alba Intelligence Coach IA"
          data-testid="global-ai-coach-modal"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAiCoach();
          }}
        >
          <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-t-[24px] sm:rounded-[24px] bg-[var(--alba-canvas)] border border-[var(--alba-hairline-strong)] shadow-2xl overflow-hidden">
            <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-[var(--alba-hairline)] bg-[var(--alba-surface)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#F04E23]/15 text-[#F04E23] flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className={`font-display text-base font-extrabold truncate ${ALBA_CLASSES.textPrimary}`}>
                    Alba Intelligence Coach
                  </h2>
                  <p className={`text-xs truncate ${ALBA_CLASSES.textMuted}`}>
                    Entrenamiento, ciencia deportiva, nutrición y programas adaptados
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="close-global-ai-coach-btn"
                onClick={closeAiCoach}
                aria-label="Cerrar Alba Intelligence Coach"
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23] hover:text-[#F04E23] inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Cerrar</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 sm:p-5">
              <Suspense fallback={<ViewFallback />}>
                <AlbaIntelligenceHub
                  profile={profile}
                  routines={routines}
                  trainingPrograms={trainingPrograms}
                  logs={logs}
                  liftLogs={liftLogs}
                  weights={weights}
                  nutritionLogs={nutritionLogs}
                  coachMemory={coachMemory}
                  coachThreads={coachThreads}
                  coachLibrary={coachLibrary}
                  onOpenWizard={() => {
                    closeAiCoach();
                    setTrainingSection('create');
                    setTrainingExplorerHubOpen(false);
                    setActiveTab('training');
                  }}
                  onOpenAlbaForm={() => {
                    closeAiCoach();
                    setTrainingSection('today');
                    setTrainingExplorerHubOpen(false);
                    setActiveTab('training');
                  }}
                  onGoToProgress={() => {
                    closeAiCoach();
                    setActiveTab('progress');
                  }}
                  onOpenNutritionScanner={() => {
                    closeAiCoach();
                    openNutritionScanner();
                  }}
                  onGoToTraining={() => {
                    closeAiCoach();
                    setTrainingSection('routines');
                    setTrainingExplorerHubOpen(false);
                    setActiveTab('training');
                  }}
                  onStartActiveRoutine={() => {
                    closeAiCoach();
                    setTrainingSection('today');
                    setTrainingExplorerHubOpen(false);
                    setActiveTab('training');
                  }}
                  onUpdateRoutine={async (updated) => {
                    await saveWorkoutRoutine(user.uid, updated, false);
                  }}
                  onSaveTrainingProgram={async (programRecord, routinesToSave) => {
                    await saveTrainingProgramWithRoutines(user.uid, programRecord, routinesToSave);
                  }}
                  onApplyAdaptation={async (programId, updates, updatedRoutines) => {
                    await updateTrainingProgramVersion(user.uid, programId, updates, updatedRoutines);
                  }}
                  onDeleteProgram={async (programId) => {
                    await deleteTrainingProgram(user.uid, programId);
                  }}
                  onSaveCoachMemory={async (updates) => {
                    await saveCoachMemory(user.uid, updates);
                  }}
                  onClearCoachMemory={async () => {
                    await clearCoachMemory(user.uid);
                  }}
                  onSaveCoachThread={(payload) => saveCoachThread(user.uid, payload)}
                  onRenameCoachThread={(threadId, newTitle) =>
                    renameCoachThread(user.uid, threadId, newTitle)
                  }
                  onDeleteCoachThread={(threadId) => deleteCoachThread(user.uid, threadId)}
                  onSaveLibraryItem={(payload) => saveCoachLibraryItem(user.uid, payload)}
                  onTogglePinLibraryItem={(itemId, pinned) =>
                    togglePinCoachLibraryItem(user.uid, itemId, pinned)
                  }
                  onDeleteLibraryItem={(itemId) => deleteCoachLibraryItem(user.uid, itemId)}
                />
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* Floating Alba Intelligence Coach Quick Trigger (abre el Hub IA real desde cualquier vista principal) */}
      {activeTab !== 'messages' &&
        activeTab !== 'settings_hub' &&
        !aiCoachModalOpen &&
        !membershipModalOpen &&
        !interstitialState.open &&
        !activeCelebration && (
          <button
            type="button"
            data-testid="floating-ai-coach-btn"
            aria-label="Abrir Alba Intelligence Coach"
            title="Alba Intelligence Coach"
            onClick={openAiCoach}
            className="fixed right-4 bottom-24 md:bottom-6 z-30 min-w-[52px] min-h-[52px] w-[52px] h-[52px] rounded-2xl bg-[#F04E23] bg-gradient-to-br from-[#F04E23] to-[#EA580C] text-white shadow-xl shadow-[#F04E23]/35 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F04E23] focus-visible:ring-offset-2"
          >
            {!reducedMotion && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-2xl bg-[#F04E23]/40 alba-pulse-ring"
              />
            )}
            <Bot className="relative z-10 w-6 h-6" aria-hidden="true" />
          </button>
        )}

      {/* Workout Finish & Active Rest Live Pill (reutilizado en modo descanso fuera de Entrenamiento) */}
      <WorkoutStreakLivePill
        payload={workoutFinishPill}
        onDismiss={dismissWorkoutFinishPill}
        onInspectStreak={() => {
          dismissWorkoutFinishPill();
          setActiveTab('home');
        }}
        restSummary={activeTab !== 'training' ? backgroundWorkoutSummary : null}
        onResumeSession={resumeBackgroundWorkout}
      />

      {activeCelebration && (
        <Suspense fallback={null}>
          <StreakCelebrationModal
            celebration={activeCelebration}
            onClose={() => setActiveCelebration(null)}
            onShareToFeed={(celebration) => {
              const text =
                celebration.kind === 'chat'
                  ? `¡Celebrando ${celebration.days} días seguidos chateando y motivándonos con ${
                      celebration.partnerName || 'mi compañero'
                    } en Alba Fitness! 🔥🤝`
                  : `¡Nueva meta cumplida: ${celebration.days} días consecutivos entrenando en Alba Fitness! 🔥💪`;
              setPrefillSharePost(text);
              setActiveTab('community');
            }}
            onShareToChat={(celebration) => {
              const text =
                celebration.kind === 'chat'
                  ? `¡Celebrando ${celebration.days} días seguidos chateando y motivándonos con ${
                      celebration.partnerName || 'mi compañero'
                    } en Alba Fitness! 🔥🤝`
                  : `¡Nueva meta cumplida: ${celebration.days} días consecutivos entrenando en Alba Fitness! 🔥💪`;
              openChatWithShareText(text);
            }}
          />
        </Suspense>
      )}
    </>
  );
};
