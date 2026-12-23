import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { StreakCelebrationPayload } from '../components/StreakCelebrationModal';
import type { WorkoutFinishLivePillPayload } from '../components/WorkoutStreakLivePill';
import type {
  HamburgerProfileSavePatch,
  HamburgerSettingsSectionId,
} from '../components/app/HamburgerSettingsView';
import type { ProgressTabId } from '../components/progress/progressTypes';
import { auth, completeGmailRedirect } from '../firebase';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useUserAppPreferences } from '../hooks/useUserAppPreferences';
import {
  canAccessCommunity,
  createNotificationLog,
  DEFAULT_MONETIZATION_SETTINGS,
  deleteCommunityPost,
  ensureUserProfile,
  expireOwnProMembership,
  fetchLatestCommunityPosts,
  fetchUserPostReactions,
  getEffectiveTier,
  isProMembershipExpired,
  saveAttendanceLog,
  saveLiftLog,
  syncPublicProfileFromUser,
  toggleCommunityReaction,
  updateUserProfilePreferences,
} from '../services/gymService';
import { claimAdFreeReward } from '../services/platformEvolutionService';
import {
  ADMIN_EMAIL,
  type AdRewardClaim,
  AlbaCoachMemory,
  AlbaCoachThread,
  AlbaLibraryItem,
  AttendanceLog,
  BlockedUserRecord,
  CommunityPost,
  DirectConversation,
  LiftLog,
  MonetizationSettings,
  NutritionLog,
  PublicProfile,
  ReactionKind,
  ReminderNotification,
  SCHEMA_BOUNDS,
  StoryHighlight,
  STREAK_CELEBRATION_MILESTONES,
  TrainingProgramRecord,
  UserFollow,
  UserProfile,
  UserSecurityMfa,
  UserStory,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import { resolveEffectiveMonetization } from '../utils/creatorEngine';
import {
  calculateCurrentStreak,
  calculateDaysSinceLastVisit,
  getTodayKey,
} from '../utils/fitnessUtils';
import { sendDeviceNotification } from '../utils/notifications';
import {
  buildHashFromRouteState,
  DEFAULT_ALBA_ROUTE,
  getRouteBreadcrumbLabel,
  type MyTrainingSubTabId,
  parseRouteStateFromHash,
  type TrainingSectionId,
} from '../utils/appHashRouter';
import {
  buildPartialWorkoutSaveFromExpiredSnapshot,
  clearPersistedActiveWorkoutSession,
  isWorkoutSessionExpired,
  readPersistedActiveWorkoutSession,
  reconcileRestCountdownFromWallClock,
  subscribeActiveWorkoutStorageSync,
  tryVibrateIfVisible,
  type ActiveWorkoutBackgroundSummary,
  type ExpiredActiveWorkoutSnapshot,
} from '../utils/activeWorkoutSessionStorage';
import { afterNextPaint, markPerfStart, startPerfTimer } from '../utils/perf';
import { AppMode, AppTab, CommunitySectionTab, ThemeMode } from './lazyViews';
import { useTabScopedFirestoreSubscriptions } from './useTabScopedFirestoreSubscriptions';

export function useAlbaAppState() {
  const [user, setUser] = useState<User | null>(null);
  const {
    prefs: appPrefs,
    savingPrefs: savingAppPrefs,
    updatePrefs: updateAppPrefs,
    activateMonthlyStreakProtector,
  } = useUserAppPreferences(user?.uid);
  const [authReady, setAuthReady] = useState(false);
  const [emailVerifiedFlag, setEmailVerifiedFlag] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [verificationFeedback, setVerificationFeedback] = useState('');
  const [resendingVerification, setResendingVerification] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [trainingPrograms, setTrainingPrograms] = useState<TrainingProgramRecord[]>([]);
  const [coachMemory, setCoachMemory] = useState<AlbaCoachMemory | null>(null);
  const [coachThreads, setCoachThreads] = useState<AlbaCoachThread[]>([]);
  const [coachLibrary, setCoachLibrary] = useState<AlbaLibraryItem[]>([]);
  const [notifications, setNotifications] = useState<ReminderNotification[]>([]);
  const [userConversations, setUserConversations] = useState<DirectConversation[]>([]);
  const [weights, setWeights] = useState<WeightLog[]>([]);
  const [liftLogs, setLiftLogs] = useState<LiftLog[]>([]);
  const [nutritionLogs, setNutritionLogs] = useState<NutritionLog[]>([]);
  const [mfaConfig, setMfaConfig] = useState<UserSecurityMfa>({
    userId: '',
    enabled: false,
    totpEnabled: false,
    biometricEnabled: false,
    recoveryCodesRemaining: 0,
    requireOnSensitiveActions: true,
  });
  const [mfaLoaded, setMfaLoaded] = useState(false);
  const [mfaUnlocked, setMfaUnlocked] = useState(false);
  const [monetizationSettings, setMonetizationSettings] = useState<MonetizationSettings>(
    DEFAULT_MONETIZATION_SETTINGS
  );

  const [allPublicProfiles, setAllPublicProfiles] = useState<PublicProfile[]>([]);
  const [allFollows, setAllFollows] = useState<UserFollow[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [activeStories, setActiveStories] = useState<UserStory[]>([]);
  const [myHighlights, setMyHighlights] = useState<StoryHighlight[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [myReactions, setMyReactions] = useState<Map<string, ReactionKind>>(new Map());
  const [reactingPostId, setReactingPostId] = useState<string | null>(null);

  const initialRoute = useMemo(() => {
    if (typeof window === 'undefined') return DEFAULT_ALBA_ROUTE;
    return parseRouteStateFromHash(window.location.hash) || DEFAULT_ALBA_ROUTE;
  }, []);

  const [viewedProfileUid, setViewedProfileUid] = useState<string | null>(
    initialRoute.viewedProfileUid
  );
  const [activeChatPartnerUid, setActiveChatPartnerUid] = useState<string | null>(null);
  const [activeCelebration, setActiveCelebration] =
    useState<StreakCelebrationPayload | null>(null);
  const [workoutFinishPill, setWorkoutFinishPill] =
    useState<WorkoutFinishLivePillPayload | null>(null);
  const [socialRefreshSignal, setSocialRefreshSignal] = useState(0);
  const [isRefreshingSocialFeed, setIsRefreshingSocialFeed] = useState(false);
  const [prefillSharePost, setPrefillSharePost] = useState('');
  const [prefillChatDraft, setPrefillChatDraft] = useState('');

  const [membershipModalOpen, setMembershipModalOpen] = useState(false);
  const [membershipModalTab, setMembershipModalTab] = useState<'qr' | 'pro'>('qr');
  const [checkoutNotice, setCheckoutNotice] = useState<'success' | 'cancel' | null>(null);
  const [profileError, setProfileError] = useState('');
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const [quickCheckInBusy, setQuickCheckInBusy] = useState(false);
  const [quickCheckInError, setQuickCheckInError] = useState('');

  const [appMode, setAppMode] = useState<AppMode>(initialRoute.appMode);
  const [communitySection, setCommunitySection] = useState<CommunitySectionTab>(
    initialRoute.communitySection
  );
  const [activeTab, setActiveTabState] = useState<AppTab>(initialRoute.activeTab);
  const [settingsHubSection, setSettingsHubSection] =
    useState<HamburgerSettingsSectionId>('profile');
  const logoutBusyRef = useRef(false);
  const [trainingSection, setTrainingSection] = useState<TrainingSectionId>(
    initialRoute.trainingSection
  );
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(
    initialRoute.selectedProgramId
  );
  const [myTrainingSubTab, setMyTrainingSubTab] = useState<MyTrainingSubTabId>(
    initialRoute.myTrainingSubTab
  );
  const [trainingExplorerResetSignal, setTrainingExplorerResetSignal] = useState(0);
  const [trainingExplorerHubOpen, setTrainingExplorerHubOpen] = useState<boolean>(
    () => !initialRoute.selectedProgramId
  );
  const [savedTrainingScrollY, setSavedTrainingScrollY] = useState<number>(0);
  const [foodScannerTrigger, setFoodScannerTrigger] = useState(0);
  const [scannerReturnTab, setScannerReturnTab] = useState<AppTab | null>(null);
  const [aiCoachModalOpen, setAiCoachModalOpen] = useState(false);
  const [socialComposerTrigger, setSocialComposerTrigger] = useState(0);
  const [progressTabRequest, setProgressTabRequest] = useState<{
    tab: ProgressTabId;
    token: number;
  } | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'auto';
    const saved = localStorage.getItem('alba_theme') || localStorage.getItem('forja_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
    return 'auto';
  });
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [activeWorkoutActive, setActiveWorkoutActive] = useState(false);
  const [backgroundWorkoutSummary, setBackgroundWorkoutSummaryState] =
    useState<ActiveWorkoutBackgroundSummary | null>(null);
  const [recoveredSessionNotice, setRecoveredSessionNotice] = useState(false);
  const [expiredWorkoutSnapshot, setExpiredWorkoutSnapshot] =
    useState<ExpiredActiveWorkoutSnapshot | null>(null);
  const [savingExpiredSession, setSavingExpiredSession] = useState(false);
  const [resumeActiveWorkoutTrigger, setResumeActiveWorkoutTrigger] = useState(0);
  const lastSignedInUidRef = useRef<string | null>(null);
  const [adRewardClaims, setAdRewardClaims] = useState<AdRewardClaim[]>([]);
  const [rewardClaimBusy, setRewardClaimBusy] = useState(false);
  const [interstitialState, setInterstitialState] = useState<{
    open: boolean;
    mode: 'ad' | 'pro_promo';
  }>({ open: false, mode: 'ad' });

  const isOnline = useOnlineStatus();
  const suppressNextHashPushRef = useRef(false);
  const autoCheckedInactivityRef = useRef(false);
  const autoExpiredProRef = useRef(false);
  const lastSyncedStreakRef = useRef<number | null>(null);
  const lastInterstitialAtRef = useRef<number>(0);
  const interstitialCountRef = useRef<number>(0);
  const lastHomeTapAtRef = useRef<number>(0);
  const previousTabBeforeMenuRef = useRef<AppTab>('home');
  const pendingTabSwitchTimerRef = useRef<ReturnType<typeof startPerfTimer> | null>(null);
  const postsRef = useRef<CommunityPost[]>([]);
  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  useEffect(() => {
    const timer = pendingTabSwitchTimerRef.current;
    if (!timer) return;
    pendingTabSwitchTimerRef.current = null;
    return afterNextPaint(() => {
      timer.stop({ label: `Cambio a pestaña: ${activeTab}`, meta: { tab: activeTab } });
    });
  }, [activeTab]);

  const handleExpiredSessionFromTraining = useCallback(
    (snapshot: ExpiredActiveWorkoutSnapshot | null) => {
      setBackgroundWorkoutSummaryState(null);
      setRecoveredSessionNotice(false);
      setActiveWorkoutActive(false);
      if (snapshot && snapshot.doneSets > 0) {
        setExpiredWorkoutSnapshot(snapshot);
      }
    },
    []
  );

  const dismissExpiredSession = useCallback(() => {
    setExpiredWorkoutSnapshot(null);
  }, []);

  const handleSaveExpiredSession = useCallback(async () => {
    if (!user || !expiredWorkoutSnapshot || savingExpiredSession) return;
    setSavingExpiredSession(true);
    try {
      const { dateKey, elapsedMinutes, attendancePayload, liftPayloads } =
        buildPartialWorkoutSaveFromExpiredSnapshot(expiredWorkoutSnapshot, routines);
      await saveAttendanceLog(user.uid, dateKey, attendancePayload, logs);
      for (const lift of liftPayloads) {
        await saveLiftLog(user.uid, lift);
      }
      setExpiredWorkoutSnapshot(null);
      triggerWorkoutFinishPill(attendancePayload.routineName, elapsedMinutes);
    } finally {
      setSavingExpiredSession(false);
    }
  }, [user, expiredWorkoutSnapshot, savingExpiredSession, routines, logs]);

  const setBackgroundWorkoutSummary = useCallback(
    (next: ActiveWorkoutBackgroundSummary | null) => {
      if (!next) {
        setBackgroundWorkoutSummaryState(null);
        setRecoveredSessionNotice(false);
        return;
      }
      if (isWorkoutSessionExpired(next.lastActivityAtMs)) {
        if (user?.uid) {
          const { expiredSnapshot } = readPersistedActiveWorkoutSession(user.uid);
          if (expiredSnapshot) {
            setExpiredWorkoutSnapshot(expiredSnapshot);
          }
          clearPersistedActiveWorkoutSession(user.uid);
        }
        setBackgroundWorkoutSummaryState(null);
        setRecoveredSessionNotice(false);
        return;
      }
      setExpiredWorkoutSnapshot(null);
      setBackgroundWorkoutSummaryState(next);
    },
    [user?.uid]
  );

  // Hidrata activeSessionSummary versionado al abrir/recargar la app, captura snapshot si caducó con series
  // y sincroniza cambios entre pestañas mediante evento nativo `storage`.
  useEffect(() => {
    if (!user?.uid) {
      setBackgroundWorkoutSummaryState(null);
      setRecoveredSessionNotice(false);
      setExpiredWorkoutSnapshot(null);
      return;
    }
    const { session, expired, expiredSnapshot } = readPersistedActiveWorkoutSession(user.uid);
    if (session && !expired) {
      setBackgroundWorkoutSummaryState(session.activeSessionSummary);
      setRecoveredSessionNotice(true);
      setExpiredWorkoutSnapshot(null);
    } else {
      setBackgroundWorkoutSummaryState(null);
      setRecoveredSessionNotice(false);
      setExpiredWorkoutSnapshot(expired && expiredSnapshot ? expiredSnapshot : null);
    }

    const unsubscribeStorage = subscribeActiveWorkoutStorageSync(
      user.uid,
      ({ session: syncedSession, expired: syncedExpired, expiredSnapshot: syncedSnapshot }) => {
        if (syncedSession && !syncedExpired) {
          setBackgroundWorkoutSummaryState(syncedSession.activeSessionSummary);
          setExpiredWorkoutSnapshot(null);
        } else {
          setBackgroundWorkoutSummaryState(null);
          setRecoveredSessionNotice(false);
          setActiveWorkoutActive(false);
          if (syncedExpired && syncedSnapshot) {
            setExpiredWorkoutSnapshot(syncedSnapshot);
          }
        }
      }
    );
    return unsubscribeStorage;
  }, [user?.uid]);

  // Recalcula descanso real y caducidad de 6 h al volver a pantalla (visibilitychange / focus / pageshow)
  useEffect(() => {
    if (!backgroundWorkoutSummary) return;
    const syncFromWallClock = () => {
      const now = Date.now();
      setBackgroundWorkoutSummaryState((prev) => {
        if (!prev) return null;
        const { summary, justFinished, expired } = reconcileRestCountdownFromWallClock(prev, now);
        if (expired) {
          if (user?.uid) {
            const { expiredSnapshot } = readPersistedActiveWorkoutSession(user.uid, now);
            if (expiredSnapshot) {
              setExpiredWorkoutSnapshot(expiredSnapshot);
            }
            clearPersistedActiveWorkoutSession(user.uid);
          }
          setRecoveredSessionNotice(false);
          setActiveWorkoutActive(false);
          return null;
        }
        if (justFinished) {
          tryVibrateIfVisible(180);
        }
        return summary;
      });
    };

    const onVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncFromWallClock();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', syncFromWallClock);
      window.addEventListener('pageshow', syncFromWallClock);
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', syncFromWallClock);
        window.removeEventListener('pageshow', syncFromWallClock);
      }
    };
  }, [Boolean(backgroundWorkoutSummary), user?.uid]);

  const currentRouteState = useMemo(
    () => ({
      appMode,
      activeTab,
      communitySection,
      trainingSection,
      selectedProgramId,
      myTrainingSubTab,
      viewedProfileUid,
    }),
    [
      appMode,
      activeTab,
      communitySection,
      trainingSection,
      selectedProgramId,
      myTrainingSubTab,
      viewedProfileUid,
    ]
  );

  const currentBreadcrumbLabel = useMemo(
    () => getRouteBreadcrumbLabel(currentRouteState),
    [currentRouteState]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextHash = buildHashFromRouteState(currentRouteState);
    if (suppressNextHashPushRef.current) {
      suppressNextHashPushRef.current = false;
      return;
    }
    if (window.location.hash !== nextHash) {
      try {
        window.history.pushState(null, '', nextHash);
      } catch {
        window.location.hash = nextHash;
      }
    }
  }, [currentRouteState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applyHashRoute = () => {
      const parsed = parseRouteStateFromHash(window.location.hash);
      if (!parsed) return;
      suppressNextHashPushRef.current = true;
      setAppMode(parsed.appMode);
      setActiveTabState(parsed.activeTab);
      setCommunitySection(parsed.communitySection);
      setTrainingSection(parsed.trainingSection);
      setSelectedProgramId(parsed.selectedProgramId);
      setMyTrainingSubTab(parsed.myTrainingSubTab);
      setViewedProfileUid(parsed.viewedProfileUid);
    };
    window.addEventListener('hashchange', applyHashRoute);
    window.addEventListener('popstate', applyHashRoute);
    return () => {
      window.removeEventListener('hashchange', applyHashRoute);
      window.removeEventListener('popstate', applyHashRoute);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(media.matches);
    const handleChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const status = params.get('pro_checkout');
    if (status === 'success' || status === 'cancel') {
      setCheckoutNotice(status);
      setMembershipModalTab('pro');
      setMembershipModalOpen(true);
      params.delete('pro_checkout');
      const nextQuery = params.toString();
      const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const isDark = themeMode === 'auto' ? systemPrefersDark : themeMode === 'dark';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('alba_theme', themeMode);
  }, [isDark, themeMode]);

  useEffect(() => {
    completeGmailRedirect().catch(() => {
      // Redirect errors handled cleanly on AuthScreen
    });

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerifiedFlag(Boolean(firebaseUser?.emailVerified));
      setProfileReady(false);
      setAuthReady(true);
      setProfileError('');
      setVerificationFeedback('');

      if (firebaseUser) {
        lastSignedInUidRef.current = firebaseUser.uid;
        if (!firebaseUser.emailVerified) {
          return;
        }
        try {
          await ensureUserProfile(firebaseUser);
          setProfileReady(true);
        } catch {
          setProfileError(
            'No pudimos cargar tu perfil con esta cuenta. Verifica tu conexión o vuelve a iniciar sesión.'
          );
        }
      } else {
        if (lastSignedInUidRef.current) {
          clearPersistedActiveWorkoutSession(lastSignedInUidRef.current);
          lastSignedInUidRef.current = null;
        }
        setProfile(null);
        setLogs([]);
        setRoutines([]);
        setTrainingPrograms([]);
        setCoachMemory(null);
        setCoachThreads([]);
        setCoachLibrary([]);
        setNotifications([]);
        setUserConversations([]);
        setNotificationsLoaded(false);
        setWeights([]);
        setLiftLogs([]);
        setNutritionLogs([]);
        setMfaConfig({
          userId: '',
          enabled: false,
          totpEnabled: false,
          biometricEnabled: false,
          recoveryCodesRemaining: 0,
          requireOnSensitiveActions: true,
        });
        setMfaLoaded(false);
        setMfaUnlocked(false);
        setAllPublicProfiles([]);
        setAllFollows([]);
        setBlockedUsers([]);
        setActiveStories([]);
        setMyHighlights([]);
        setPosts([]);
        setMyReactions(new Map());
        setViewedProfileUid(null);
        setActiveChatPartnerUid(null);
        setPrefillSharePost('');
        setPrefillChatDraft('');
        setActiveWorkoutActive(false);
        setBackgroundWorkoutSummary(null);
        setExpiredWorkoutSnapshot(null);
        setFoodScannerTrigger(0);
        setScannerReturnTab(null);
        setAdRewardClaims([]);
        setInterstitialState({ open: false, mode: 'ad' });
        autoCheckedInactivityRef.current = false;
        autoExpiredProRef.current = false;
        lastSyncedStreakRef.current = null;
        lastInterstitialAtRef.current = 0;
        interstitialCountRef.current = 0;
      }
    });
    return () => unsub();
  }, []);

  const canViewProPosts = Boolean(
    user && profile && canAccessCommunity(profile, user.email || '')
  );

  const keepTrainingListenersLive =
    activeWorkoutActive || Boolean(backgroundWorkoutSummary);

  useTabScopedFirestoreSubscriptions({
    uid: user?.uid || null,
    userEmail: user?.email || '',
    lastSignInTime: user?.metadata.lastSignInTime,
    ready: Boolean(user && emailVerifiedFlag && profileReady),
    hasProfile: Boolean(profile),
    canViewProPosts,
    activeTab,
    keepTrainingLive: keepTrainingListenersLive,
    setProfile,
    setLogs,
    setRoutines,
    setTrainingPrograms,
    setCoachMemory,
    setCoachThreads,
    setCoachLibrary,
    setNotifications,
    setNotificationsLoaded,
    setUserConversations,
    setWeights,
    setLiftLogs,
    setNutritionLogs,
    setMfaConfig,
    setMfaLoaded,
    setMfaUnlocked,
    setMonetizationSettings,
    setAllPublicProfiles,
    setAllFollows,
    setBlockedUsers,
    setActiveStories,
    setMyHighlights,
    setAdRewardClaims,
    setPosts,
    setLoadingPosts,
  });

  const unreadMessagesCount = useMemo(() => {
    if (!user?.uid) return 0;
    return userConversations.filter(
      (conv) => Boolean(conv.lastSenderId && conv.lastSenderId !== user.uid && conv.lastMessageText)
    ).length;
  }, [user?.uid, userConversations]);

  const fetchedReactionPostIdsRef = useRef<Set<string>>(new Set());

  const postIdsKey = useMemo(
    () => posts.map((p) => p.id).slice(0, 60).join(','),
    [posts]
  );

  useEffect(() => {
    fetchedReactionPostIdsRef.current.clear();
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !emailVerifiedFlag || posts.length === 0) {
      fetchedReactionPostIdsRef.current.clear();
      setMyReactions(new Map());
      return;
    }
    const candidateIds = posts.map((p) => p.id).slice(0, 60);
    const missingIds = candidateIds.filter((id) => !fetchedReactionPostIdsRef.current.has(id));
    if (missingIds.length === 0) return;

    let cancelled = false;
    fetchUserPostReactions(missingIds, user.uid).then((reactionMap) => {
      if (cancelled) return;
      missingIds.forEach((id) => fetchedReactionPostIdsRef.current.add(id));
      setMyReactions((prev) => {
        const merged = new Map(prev);
        reactionMap.forEach((val, key) => merged.set(key, val));
        return merged;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [user, emailVerifiedFlag, postIdsKey]);

  const streakOptions = useMemo(
    () => ({
      protectedDateKeys: appPrefs.streakProtectedDateKeys,
      restDayCodes: appPrefs.restDayCodes,
    }),
    [appPrefs.streakProtectedDateKeys, appPrefs.restDayCodes]
  );

  useEffect(() => {
    if (!user || !emailVerifiedFlag || !profile) return;
    const streak = calculateCurrentStreak(logs, streakOptions);
    if (lastSyncedStreakRef.current === streak) return;
    lastSyncedStreakRef.current = streak;
    syncPublicProfileFromUser(profile, user.email || '', streak).catch(() => {});
  }, [user, emailVerifiedFlag, profile, logs, streakOptions]);

  useEffect(() => {
    if (!user || !profile || !profile.notificationsEnabled || !notificationsLoaded) return;
    if (autoCheckedInactivityRef.current) return;

    const daysInactive = calculateDaysSinceLastVisit(logs, profile.lastAttendanceDate);
    if (daysInactive !== null && daysInactive >= profile.inactivityThresholdDays) {
      autoCheckedInactivityRef.current = true;
      const todayKey = getTodayKey();
      const autoNotifId = `auto-${todayKey}`;
      const alreadyLoggedToday = notifications.some((n) => n.id === autoNotifId);

      if (!alreadyLoggedToday) {
        const title = `Llevas ${daysInactive} días sin ir al gimnasio`;
        const message = `Han pasado ${daysInactive} días desde tu última sesión. Elige una de tus rutinas personalizadas para retomar hoy.`;
        sendDeviceNotification(title, message, autoNotifId);
        createNotificationLog(user.uid, {
          id: autoNotifId,
          title,
          message,
          daysInactive,
          type: 'inactivity_alert',
        }).catch(() => {});
      }
    }
  }, [user, profile, logs, notifications, notificationsLoaded]);

  useEffect(() => {
    if (!user || !profile || !notificationsLoaded || logs.length === 0) return;
    const streak = calculateCurrentStreak(logs, streakOptions);
    if (
      !(STREAK_CELEBRATION_MILESTONES as readonly number[]).includes(streak)
    ) {
      return;
    }

    const milestoneId = `milestone-${streak}d`;
    const alreadyCelebrated = notifications.some((n) => n.id === milestoneId);
    if (!alreadyCelebrated) {
      const title = `¡Racha desbloqueada: ${streak} días seguidos!`;
      const message = `Llevas ${streak} días consecutivos cumpliendo en Alba Fitness. Sigue sumando XP y mantén el impulso.`;
      if (profile.notificationsEnabled) {
        sendDeviceNotification(title, message, milestoneId);
      }
      setActiveCelebration({ kind: 'gym', days: streak });
      createNotificationLog(user.uid, {
        id: milestoneId,
        title,
        message,
        daysInactive: 0,
        type: 'streak_milestone',
      }).catch(() => {});
    }
  }, [user, profile, logs, notifications, notificationsLoaded, streakOptions]);

  useEffect(() => {
    if (!user || !profile || !notificationsLoaded) return;
    if (profile.membershipTier !== 'pro' || !isProMembershipExpired(profile)) return;
    if (autoExpiredProRef.current) return;

    autoExpiredProRef.current = true;
    const todayKey = getTodayKey();
    const expiredNotifId = `pro-expired-${todayKey}`;
    const alreadyNotified = notifications.some((n) => n.id === expiredNotifId);

    expireOwnProMembership(user.uid)
      .then(() => {
        if (!alreadyNotified) {
          const activePrice = (
            monetizationSettings.proPriceUsd || SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD
          ).toFixed(2);
          const title = 'Tu membresía Pro venció';
          const message = `No registramos la renovación mensual de tu plan Pro ($${activePrice}/mes), por lo que tu cuenta volvió a Usuario Promedio. Puedes renovar cuando quieras.`;
          if (profile.notificationsEnabled) {
            sendDeviceNotification(title, message, expiredNotifId);
          }
          return createNotificationLog(user.uid, {
            id: expiredNotifId,
            title,
            message,
            daysInactive: 0,
            type: 'inactivity_alert',
          });
        }
        return undefined;
      })
      .catch(() => {
        autoExpiredProRef.current = false;
      });
  }, [user, profile, notifications, notificationsLoaded, monetizationSettings.proPriceUsd]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const blockedUidSet = useMemo(
    () => new Set(blockedUsers.map((b) => b.blockedId)),
    [blockedUsers]
  );

  const effectiveTier = profile ? getEffectiveTier(profile) : 'promedio';
  const isAdmin = (user?.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const hasActiveAdReward = adRewardClaims.some((c) => c.expiresAtMs > Date.now());
  const resolvedMonetization = resolveEffectiveMonetization(monetizationSettings);
  const showAds =
    !isAdmin &&
    monetizationSettings.adsEnabled &&
    effectiveTier === 'promedio' &&
    isOnline &&
    !activeWorkoutActive &&
    !hasActiveAdReward;

  const currentGymStreak = calculateCurrentStreak(logs, streakOptions);
  const isCurrentVerified =
    isAdmin || effectiveTier === 'pro' || effectiveTier === 'elite';
  const latestWeightKg =
    weights.length > 0
      ? weights.reduce((latest, cur) =>
          cur.dateKey.localeCompare(latest.dateKey) > 0 ? cur : latest
        ).weightKg
      : undefined;

  const triggerWorkoutFinishPill = useCallback(
    (routineTitle: string, durationMinutes?: number, streakOverride?: number) => {
      const todayKey = getTodayKey();
      const hasToday = logs.some((l) => l.dateKey === todayKey);
      const nextLogs = hasToday
        ? logs
        : [
            ...logs,
            {
              id: todayKey,
              userId: user?.uid || '',
              dateKey: todayKey,
              completed: true,
              routineName: routineTitle,
              durationMinutes: durationMinutes || 0,
            } as AttendanceLog,
          ];
      const computedStreak =
        typeof streakOverride === 'number'
          ? streakOverride
          : calculateCurrentStreak(nextLogs, streakOptions);
      setWorkoutFinishPill({
        id: `pill-${Date.now()}`,
        routineTitle: routineTitle || 'Entrenamiento completado',
        streakDays: Math.max(1, computedStreak),
        elapsedMinutes: durationMinutes || 0,
      });
    },
    [logs, streakOptions]
  );

  const dismissWorkoutFinishPill = useCallback(() => {
    setWorkoutFinishPill(null);
  }, []);

  const handleRefreshSocialFeed = useCallback(async (): Promise<number> => {
    if (!user || !profile || isRefreshingSocialFeed) return 0;
    setIsRefreshingSocialFeed(true);
    try {
      const prevIds = new Set(postsRef.current.map((p) => p.id));
      const latest = await fetchLatestCommunityPosts(canViewProPosts);
      if (latest.length > 0) {
        setPosts(latest);
      }
      return latest.filter((p) => !prevIds.has(p.id)).length;
    } catch {
      return 0;
    } finally {
      setIsRefreshingSocialFeed(false);
    }
  }, [user, profile, canViewProPosts, isRefreshingSocialFeed]);

  const handleQuickTodayCheckIn = async () => {
    if (!user || quickCheckInBusy) return;
    setQuickCheckInBusy(true);
    setQuickCheckInError('');
    try {
      const todayKey = getTodayKey();
      const defaultRoutine = routines[0];
      const routineTitle = defaultRoutine?.title || 'Sesión de gimnasio';
      const durationMinutes = defaultRoutine?.estimatedMinutes || 50;
      await saveAttendanceLog(
        user.uid,
        todayKey,
        {
          routineId: defaultRoutine?.id || '',
          routineName: routineTitle,
          durationMinutes,
          notes: '',
        },
        logs
      );
      triggerWorkoutFinishPill(routineTitle, durationMinutes);
      setActiveTab('progress');
    } catch {
      setQuickCheckInError('No se pudo registrar la asistencia de hoy. Verifica tu conexión.');
    } finally {
      setQuickCheckInBusy(false);
    }
  };

  const handleReactToPost = async (postId: string, nextReaction: ReactionKind) => {
    if (!user || reactingPostId === postId) return;
    const prevReaction = myReactions.get(postId) || null;
    setReactingPostId(postId);

    setMyReactions((prev) => {
      const next = new Map(prev);
      if (prevReaction === nextReaction) next.delete(postId);
      else next.set(postId, nextReaction);
      return next;
    });

    try {
      await toggleCommunityReaction(postId, user.uid, prevReaction, nextReaction);
    } catch {
      setMyReactions((prev) => {
        const next = new Map(prev);
        if (prevReaction === null) next.delete(postId);
        else next.set(postId, prevReaction);
        return next;
      });
    } finally {
      setReactingPostId(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await deleteCommunityPost(postId);
    } catch {
      // Handled via live feed snapshot
    }
  };

  const openUserProfile = (uid: string) => {
    if (!user) return;
    setViewedProfileUid(uid === user.uid ? null : uid);
    setActiveTab('profile');
  };

  const openChatWithUser = (uid: string) => {
    if (!user || uid === user.uid) return;
    setActiveChatPartnerUid(uid);
    setActiveTab('messages');
  };

  const openChatWithShareText = (text: string) => {
    setPrefillChatDraft(text);
    setActiveTab('messages');
  };

  const setActiveTab = (tab: AppTab) => {
    if (tab !== activeTab) {
      if (activeTab === 'training' && typeof window !== 'undefined') {
        setSavedTrainingScrollY(Math.max(0, Math.round(window.scrollY || 0)));
      }
      if (
        backgroundWorkoutSummary &&
        isWorkoutSessionExpired(backgroundWorkoutSummary.lastActivityAtMs)
      ) {
        if (user?.uid) {
          const { expiredSnapshot } = readPersistedActiveWorkoutSession(user.uid);
          if (expiredSnapshot) {
            setExpiredWorkoutSnapshot(expiredSnapshot);
          }
          clearPersistedActiveWorkoutSession(user.uid);
        }
        setBackgroundWorkoutSummaryState(null);
        setRecoveredSessionNotice(false);
        setActiveWorkoutActive(false);
      }
      pendingTabSwitchTimerRef.current = startPerfTimer(
        'tab_switch',
        `Cambio a pestaña: ${tab}`
      );
      if (tab === 'training') {
        markPerfStart('training_open');
        setBackgroundWorkoutSummaryState((prev) =>
          prev && prev.restFinishedAtMs !== null
            ? { ...prev, restFinishedAtMs: null }
            : prev
        );
      }
    }
    if (tab === 'community') {
      setAppMode('social');
    } else if (tab === 'home' || tab === 'training' || tab === 'nutrition' || tab === 'progress') {
      setAppMode('fitness');
    }
    setActiveTabState(tab);
  };

  const maybeTriggerInterstitial = (changingView: boolean) => {
    if (!changingView || !showAds || !resolvedMonetization.interstitialEnabled) return;
    const now = Date.now();
    if (
      now - lastInterstitialAtRef.current >=
      resolvedMonetization.interstitialCooldownSeconds * 1000
    ) {
      interstitialCountRef.current += 1;
      lastInterstitialAtRef.current = now;
      const isPromo =
        interstitialCountRef.current % Math.max(2, resolvedMonetization.proPromoEveryNAds) === 0;
      setInterstitialState({ open: true, mode: isPromo ? 'pro_promo' : 'ad' });
    }
  };

  const handleSelectNavTab = (tab: AppTab) => {
    if (tab === 'home') {
      const now = Date.now();
      if (now - lastHomeTapAtRef.current <= 380) {
        lastHomeTapAtRef.current = 0;
        setSocialRefreshSignal((n) => n + 1);
        void handleRefreshSocialFeed();
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          try {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } catch {
            // ignore in non-browser test envs
          }
        }
      } else {
        lastHomeTapAtRef.current = now;
      }
    }
    if (tab === 'profile') {
      setViewedProfileUid(null);
    }
    if (tab === 'training') {
      setTrainingExplorerResetSignal((n) => n + 1);
    }
    maybeTriggerInterstitial(tab !== activeTab);
    setActiveTab(tab);
  };

  const handleSelectMode = (mode: AppMode) => {
    if (mode === appMode) {
      if (mode === 'fitness' && activeTab !== 'home') {
        setActiveTabState('home');
      } else if (mode === 'social' && activeTab !== 'community') {
        setActiveTabState('community');
      }
      return;
    }
    setAppMode(mode);
    if (mode === 'social') {
      if (
        activeTab === 'home' ||
        activeTab === 'training' ||
        activeTab === 'nutrition' ||
        activeTab === 'progress' ||
        activeTab === 'settings_hub'
      ) {
        maybeTriggerInterstitial(true);
        setActiveTabState('community');
      }
    } else if (
      activeTab === 'community' ||
      activeTab === 'messages' ||
      activeTab === 'settings_hub'
    ) {
      maybeTriggerInterstitial(true);
      setActiveTabState('home');
    }
  };

  const handleSelectSocialSection = (section: CommunitySectionTab) => {
    if (section === 'wall') {
      const now = Date.now();
      if (now - lastHomeTapAtRef.current <= 380) {
        lastHomeTapAtRef.current = 0;
        setSocialRefreshSignal((n) => n + 1);
        void handleRefreshSocialFeed();
      } else {
        lastHomeTapAtRef.current = now;
      }
    }
    const changingTab = activeTab !== 'community';
    setAppMode('social');
    setCommunitySection(section);
    if (changingTab) {
      maybeTriggerInterstitial(true);
    }
    setActiveTabState('community');
  };

  const openSettingsHub = () => {
    if (activeTab === 'settings_hub') {
      setActiveTabState(previousTabBeforeMenuRef.current || 'home');
      return;
    }
    previousTabBeforeMenuRef.current = activeTab;
    setSettingsHubSection('profile');
    setActiveTabState('settings_hub');
  };

  const openSettingsHubSection = (section: HamburgerSettingsSectionId = 'profile') => {
    if (activeTab !== 'settings_hub') {
      previousTabBeforeMenuRef.current = activeTab;
    }
    setSettingsHubSection(section);
    setActiveTabState('settings_hub');
  };

  const closeSettingsHub = () => {
    const target = previousTabBeforeMenuRef.current;
    setActiveTabState(target && target !== 'settings_hub' ? target : appMode === 'social' ? 'community' : 'home');
  };

  const handleSaveOwnProfilePatch = async (patch: HamburgerProfileSavePatch) => {
    if (!user || !profile) {
      throw new Error('No hay sesión activa para guardar tu perfil.');
    }
    await updateUserProfilePreferences(
      user.uid,
      {
        displayName: patch.displayName,
        username: patch.username,
        bio: patch.bio,
        photoUrl: patch.photoUrl ?? profile.photoUrl,
        coverUrl: patch.coverUrl ?? profile.coverUrl,
        goal: patch.goal,
        level: patch.level,
        weeklyTargetDays: patch.weeklyTargetDays,
        heightCm: patch.heightCm ?? profile.heightCm,
        age: patch.age ?? profile.age,
        sex: patch.sex ?? profile.sex,
        inactivityThresholdDays:
          patch.inactivityThresholdDays ?? profile.inactivityThresholdDays,
        notificationsEnabled:
          patch.notificationsEnabled ?? profile.notificationsEnabled,
        socialNotificationsEnabled:
          patch.socialNotificationsEnabled ?? profile.socialNotificationsEnabled,
        reminderHour: patch.reminderHour ?? profile.reminderHour,
      },
      {
        userEmail: user.email || '',
        profile,
        streakDays: currentGymStreak,
      }
    );
  };

  const handleLogout = async () => {
    if (logoutBusyRef.current) return;
    logoutBusyRef.current = true;
    try {
      const activeUid = user?.uid || lastSignedInUidRef.current;
      if (activeUid) {
        clearPersistedActiveWorkoutSession(activeUid);
      }
      lastSignedInUidRef.current = null;
      await signOut(auth);
      setMembershipModalOpen(false);
      setAiCoachModalOpen(false);
      setWorkoutFinishPill(null);
      setActiveCelebration(null);
      setBackgroundWorkoutSummary(null);
      setExpiredWorkoutSnapshot(null);
      setActiveWorkoutActive(false);
      setViewedProfileUid(null);
      setActiveChatPartnerUid(null);
      setAppMode('fitness');
      setActiveTabState('home');
      setSettingsHubSection('profile');
      if (typeof window !== 'undefined') {
        try {
          window.history.replaceState(null, '', '#/inicio');
        } catch {
          window.location.hash = '#/inicio';
        }
      }
    } finally {
      logoutBusyRef.current = false;
    }
  };

  const handleClaimReward24h = async () => {
    if (!user || rewardClaimBusy) return;
    setRewardClaimBusy(true);
    try {
      await claimAdFreeReward(user.uid, SCHEMA_BOUNDS.DEFAULT_AD_REWARD_HOURS);
    } finally {
      setRewardClaimBusy(false);
    }
  };

  const openMembershipModal = (tab: 'qr' | 'pro') => {
    setMembershipModalTab(tab);
    setMembershipModalOpen(true);
  };

  const openNutritionScanner = () => {
    setScannerReturnTab(activeTab !== 'nutrition' ? activeTab : null);
    setActiveTab('nutrition');
    setFoodScannerTrigger((n) => n + 1);
  };

  const handleReturnFromNutritionScanner = () => {
    if (scannerReturnTab && scannerReturnTab !== 'nutrition') {
      setActiveTab(scannerReturnTab);
    }
    setScannerReturnTab(null);
  };

  const scannerReturnLabel = (() => {
    switch (scannerReturnTab) {
      case 'home':
        return 'Inicio';
      case 'training':
        return 'Entrenar';
      case 'progress':
        return 'Progreso';
      case 'community':
        return 'Comunidad';
      case 'messages':
        return 'Mensajes';
      case 'notifications':
        return 'Notificaciones';
      case 'profile':
        return 'Perfil';
      case 'settings_hub':
        return 'Ajustes';
      default:
        return 'Nutrición';
    }
  })();

  const openTrainingPrograms = (programId: string | null = null) => {
    setSelectedProgramId(programId);
    setTrainingSection('programs');
    setActiveTab('training');
  };

  const openAiCoach = useCallback(() => {
    setAiCoachModalOpen(true);
  }, []);

  const closeAiCoach = useCallback(() => {
    setAiCoachModalOpen(false);
  }, []);

  const openSocialComposer = useCallback(() => {
    setAppMode('social');
    setCommunitySection('wall');
    setActiveTab('community');
    setSocialComposerTrigger((n) => n + 1);
  }, []);

  const openProgressSection = useCallback((tab: ProgressTabId) => {
    setAppMode('fitness');
    setProgressTabRequest({ tab, token: Date.now() });
    setActiveTab('progress');
  }, []);

  const resumeBackgroundWorkout = () => {
    setActiveTab('training');
    setResumeActiveWorkoutTrigger((n) => n + 1);
  };

  const handleSaveNutritionParams = async (updates: {
    age?: number;
    sex?: UserProfile['sex'];
  }) => {
    if (!user || !profile) return;
    await updateUserProfilePreferences(
      user.uid,
      {
        displayName: profile.displayName,
        goal: profile.goal,
        level: profile.level,
        weeklyTargetDays: profile.weeklyTargetDays,
        heightCm: profile.heightCm,
        age: updates.age ?? profile.age,
        sex: updates.sex ?? profile.sex,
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
  };

  return {
    user,
    appPrefs,
    savingAppPrefs,
    updateAppPrefs,
    activateMonthlyStreakProtector,
    authReady,
    emailVerifiedFlag,
    setEmailVerifiedFlag,
    setProfileReady,
    verificationFeedback,
    setVerificationFeedback,
    resendingVerification,
    setResendingVerification,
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
    mfaLoaded,
    mfaUnlocked,
    setMfaUnlocked,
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
    clearCheckoutNotice: () => setCheckoutNotice(null),
    profileError,
    setProfileError,
    quickCheckInBusy,
    quickCheckInError,
    setQuickCheckInError,
    appMode,
    setAppMode,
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
    dismissRecoveredSessionNotice: () => setRecoveredSessionNotice(false),
    expiredWorkoutSnapshot,
    savingExpiredSession,
    handleSaveExpiredSession,
    dismissExpiredSession,
    handleExpiredSessionFromTraining,
    resumeActiveWorkoutTrigger,
    resumeBackgroundWorkout,
    openTrainingPrograms,
    hasActiveAdReward,
    rewardClaimBusy,
    interstitialState,
    setInterstitialState,
    isOnline,
    unreadCount,
    unreadMessagesCount,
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
    handleSelectNavTab,
    handleSelectMode,
    handleSelectSocialSection,
    openSettingsHub,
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
    openSocialComposer,
    progressTabRequest,
    openProgressSection,
  };
}
