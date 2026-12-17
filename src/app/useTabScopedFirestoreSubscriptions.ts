import { useEffect, useMemo } from 'react';
import { subscribeCoachLibrary, subscribeCoachThreads } from '../services/coachHistoryService';
import {
  subscribeActiveStories,
  subscribeAllFollows,
  subscribeAllPublicProfiles,
  subscribeAttendance,
  subscribeBlockedUsers,
  subscribeCoachMemory,
  subscribeCommunityPosts,
  subscribeLiftLogs,
  subscribeMonetizationSettings,
  subscribeNotifications,
  subscribeRoutines,
  subscribeSecurityMfa,
  subscribeTrainingPrograms,
  subscribeUserConversations,
  subscribeUserHighlights,
  subscribeUserProfile,
  subscribeWeights,
} from '../services/gymService';
import { subscribeNutritionLogs } from '../services/nutritionService';
import {
  ensureDefaultAlbaGym,
  subscribeMyAdRewardClaims,
} from '../services/platformEvolutionService';
import {
  ADMIN_EMAIL,
  type AdRewardClaim,
  type AlbaCoachMemory,
  type AlbaCoachThread,
  type AlbaLibraryItem,
  type AttendanceLog,
  type BlockedUserRecord,
  type CommunityPost,
  type DirectConversation,
  type LiftLog,
  type MonetizationSettings,
  type NutritionLog,
  type PublicProfile,
  type ReminderNotification,
  type StoryHighlight,
  type TrainingProgramRecord,
  type UserFollow,
  type UserProfile,
  type UserSecurityMfa,
  type UserStory,
  type WeightLog,
  type WorkoutRoutine,
} from '../types';
import { isMfaSessionUnlocked } from '../utils/securityMfaUtils';
import type { AppTab } from './lazyViews';

export type ScopedSubscriptionChannel =
  | 'userProfile'
  | 'monetizationSettings'
  | 'myAdRewardClaims'
  | 'notifications'
  | 'userConversations'
  | 'attendance'
  | 'routines'
  | 'trainingPrograms'
  | 'weights'
  | 'liftLogs'
  | 'nutritionLogs'
  | 'coachMemory'
  | 'coachThreads'
  | 'coachLibrary'
  | 'allPublicProfiles'
  | 'allFollows'
  | 'blockedUsers'
  | 'activeStories'
  | 'userHighlights'
  | 'communityPosts';

/**
 * Pure source of truth deciding which app-shell Firestore `onSnapshot`
 * listeners should be active for the current tab and active-workout state.
 *
 * Rules:
 * - Notifications and unread messages (`userConversations`) stay active via a
 *   single shared listener each.
 * - Core account/monetization docs (`userProfile`, `monetizationSettings`,
 *   `myAdRewardClaims`) stay active while signed in.
 * - Every other listener activates ONLY when the visible tab consumes it.
 * - An active workout session (`keepTrainingLive`) NEVER has its training
 *   listeners cut when switching to another tab.
 */
export function getEnabledChannelsForTab(
  activeTab: AppTab,
  keepTrainingLive: boolean
): Set<ScopedSubscriptionChannel> {
  const enabled = new Set<ScopedSubscriptionChannel>([
    'userProfile',
    'monetizationSettings',
    'myAdRewardClaims',
    'notifications',
    'userConversations',
  ]);

  const trainingLive = activeTab === 'training' || keepTrainingLive;

  if (
    trainingLive ||
    activeTab === 'home' ||
    activeTab === 'nutrition' ||
    activeTab === 'progress' ||
    activeTab === 'community' ||
    activeTab === 'notifications' ||
    activeTab === 'profile'
  ) {
    enabled.add('attendance');
  }

  if (
    trainingLive ||
    activeTab === 'home' ||
    activeTab === 'nutrition' ||
    activeTab === 'progress' ||
    activeTab === 'profile'
  ) {
    enabled.add('routines');
    enabled.add('weights');
  }

  if (trainingLive || activeTab === 'home') {
    enabled.add('trainingPrograms');
    enabled.add('coachMemory');
  }

  if (
    trainingLive ||
    activeTab === 'home' ||
    activeTab === 'progress' ||
    activeTab === 'community' ||
    activeTab === 'profile'
  ) {
    enabled.add('liftLogs');
  }

  if (
    trainingLive ||
    activeTab === 'home' ||
    activeTab === 'nutrition' ||
    activeTab === 'progress' ||
    activeTab === 'settings_hub'
  ) {
    enabled.add('nutritionLogs');
  }

  if (trainingLive) {
    enabled.add('coachThreads');
    enabled.add('coachLibrary');
  }

  if (
    activeTab === 'community' ||
    activeTab === 'messages' ||
    activeTab === 'profile' ||
    activeTab === 'settings_hub'
  ) {
    enabled.add('allPublicProfiles');
  }

  if (activeTab === 'community' || activeTab === 'messages' || activeTab === 'profile') {
    enabled.add('allFollows');
    enabled.add('blockedUsers');
  }

  if (activeTab === 'community' || activeTab === 'profile') {
    enabled.add('activeStories');
    enabled.add('communityPosts');
  }

  if (activeTab === 'community') {
    enabled.add('userHighlights');
  }

  return enabled;
}

export interface TabScopedSubscribersApi {
  subscribeUserProfile: typeof subscribeUserProfile;
  subscribeMonetizationSettings: typeof subscribeMonetizationSettings;
  subscribeMyAdRewardClaims: typeof subscribeMyAdRewardClaims;
  subscribeNotifications: typeof subscribeNotifications;
  subscribeUserConversations: typeof subscribeUserConversations;
  subscribeSecurityMfa: typeof subscribeSecurityMfa;
  subscribeAttendance: typeof subscribeAttendance;
  subscribeRoutines: typeof subscribeRoutines;
  subscribeTrainingPrograms: typeof subscribeTrainingPrograms;
  subscribeWeights: typeof subscribeWeights;
  subscribeLiftLogs: typeof subscribeLiftLogs;
  subscribeNutritionLogs: typeof subscribeNutritionLogs;
  subscribeCoachMemory: typeof subscribeCoachMemory;
  subscribeCoachThreads: typeof subscribeCoachThreads;
  subscribeCoachLibrary: typeof subscribeCoachLibrary;
  subscribeAllPublicProfiles: typeof subscribeAllPublicProfiles;
  subscribeAllFollows: typeof subscribeAllFollows;
  subscribeBlockedUsers: typeof subscribeBlockedUsers;
  subscribeActiveStories: typeof subscribeActiveStories;
  subscribeUserHighlights: typeof subscribeUserHighlights;
  subscribeCommunityPosts: typeof subscribeCommunityPosts;
  ensureDefaultAlbaGym: typeof ensureDefaultAlbaGym;
}

const DEFAULT_SUBSCRIBERS: TabScopedSubscribersApi = {
  subscribeUserProfile,
  subscribeMonetizationSettings,
  subscribeMyAdRewardClaims,
  subscribeNotifications,
  subscribeUserConversations,
  subscribeSecurityMfa,
  subscribeAttendance,
  subscribeRoutines,
  subscribeTrainingPrograms,
  subscribeWeights,
  subscribeLiftLogs,
  subscribeNutritionLogs,
  subscribeCoachMemory,
  subscribeCoachThreads,
  subscribeCoachLibrary,
  subscribeAllPublicProfiles,
  subscribeAllFollows,
  subscribeBlockedUsers,
  subscribeActiveStories,
  subscribeUserHighlights,
  subscribeCommunityPosts,
  ensureDefaultAlbaGym,
};

export interface UseTabScopedFirestoreSubscriptionsParams {
  uid: string | null;
  userEmail: string;
  lastSignInTime?: string;
  ready: boolean;
  hasProfile: boolean;
  canViewProPosts: boolean;
  activeTab: AppTab;
  keepTrainingLive: boolean;
  setProfile: (profile: UserProfile | null) => void;
  setLogs: (logs: AttendanceLog[]) => void;
  setRoutines: (routines: WorkoutRoutine[]) => void;
  setTrainingPrograms: (programs: TrainingProgramRecord[]) => void;
  setCoachMemory: (memory: AlbaCoachMemory | null) => void;
  setCoachThreads: (threads: AlbaCoachThread[]) => void;
  setCoachLibrary: (items: AlbaLibraryItem[]) => void;
  setNotifications: (items: ReminderNotification[]) => void;
  setNotificationsLoaded: (loaded: boolean) => void;
  setUserConversations: (conversations: DirectConversation[]) => void;
  setWeights: (weights: WeightLog[]) => void;
  setLiftLogs: (lifts: LiftLog[]) => void;
  setNutritionLogs: (logs: NutritionLog[]) => void;
  setMfaConfig: (cfg: UserSecurityMfa) => void;
  setMfaLoaded: (loaded: boolean) => void;
  setMfaUnlocked: (unlocked: boolean) => void;
  setMonetizationSettings: (settings: MonetizationSettings) => void;
  setAllPublicProfiles: (profiles: PublicProfile[]) => void;
  setAllFollows: (follows: UserFollow[]) => void;
  setBlockedUsers: (records: BlockedUserRecord[]) => void;
  setActiveStories: (stories: UserStory[]) => void;
  setMyHighlights: (highlights: StoryHighlight[]) => void;
  setAdRewardClaims: (claims: AdRewardClaim[]) => void;
  setPosts: (posts: CommunityPost[]) => void;
  setLoadingPosts: (loading: boolean) => void;
  subscribers?: Partial<TabScopedSubscribersApi>;
}

export function useTabScopedFirestoreSubscriptions(
  params: UseTabScopedFirestoreSubscriptionsParams
): void {
  const {
    uid,
    userEmail,
    lastSignInTime,
    ready,
    hasProfile,
    canViewProPosts,
    activeTab,
    keepTrainingLive,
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
    subscribers,
  } = params;

  const api = useMemo<TabScopedSubscribersApi>(
    () => ({ ...DEFAULT_SUBSCRIBERS, ...(subscribers || {}) }),
    [subscribers]
  );

  const enabledChannels = useMemo(
    () => getEnabledChannelsForTab(activeTab, keepTrainingLive),
    [activeTab, keepTrainingLive]
  );

  const sessionActive = Boolean(uid && ready);

  // 1. Global core listeners + shared notifications + shared unread conversations
  useEffect(() => {
    if (!sessionActive || !uid) return;
    setNotificationsLoaded(false);
    setMfaLoaded(false);
    setMfaUnlocked(isMfaSessionUnlocked(uid, lastSignInTime));

    const unsubProfile = api.subscribeUserProfile(uid, setProfile);
    const unsubMonetization = api.subscribeMonetizationSettings(setMonetizationSettings);
    const unsubAdRewards = api.subscribeMyAdRewardClaims(uid, setAdRewardClaims);
    const unsubNotifications = api.subscribeNotifications(uid, (items) => {
      setNotifications(items);
      setNotificationsLoaded(true);
    });
    const unsubConversations = api.subscribeUserConversations(uid, setUserConversations);
    const unsubMfa = api.subscribeSecurityMfa(uid, (cfg) => {
      setMfaConfig(cfg);
      setMfaLoaded(true);
    });

    if (userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
      void api.ensureDefaultAlbaGym(userEmail);
    }

    return () => {
      unsubProfile();
      unsubMonetization();
      unsubAdRewards();
      unsubNotifications();
      unsubConversations();
      unsubMfa();
    };
  }, [sessionActive, uid, userEmail, lastSignInTime, api]);

  // 2. Attendance (tab-scoped, preserved during active workout)
  const attendanceEnabled = sessionActive && enabledChannels.has('attendance');
  useEffect(() => {
    if (!attendanceEnabled || !uid) return;
    return api.subscribeAttendance(uid, setLogs);
  }, [attendanceEnabled, uid, api]);

  // 3. Routines & Weights (tab-scoped, preserved during active workout)
  const routinesAndWeightsEnabled = sessionActive && enabledChannels.has('routines');
  useEffect(() => {
    if (!routinesAndWeightsEnabled || !uid) return;
    const unsubRoutines = api.subscribeRoutines(uid, setRoutines);
    const unsubWeights = api.subscribeWeights(uid, setWeights);
    return () => {
      unsubRoutines();
      unsubWeights();
    };
  }, [routinesAndWeightsEnabled, uid, api]);

  // 4. Training Programs & Coach Memory (home + training/active workout)
  const programsAndMemoryEnabled = sessionActive && enabledChannels.has('trainingPrograms');
  useEffect(() => {
    if (!programsAndMemoryEnabled || !uid) return;
    const unsubPrograms = api.subscribeTrainingPrograms(uid, setTrainingPrograms);
    const unsubMemory = api.subscribeCoachMemory(uid, setCoachMemory);
    return () => {
      unsubPrograms();
      unsubMemory();
    };
  }, [programsAndMemoryEnabled, uid, api]);

  // 5. Lift Logs (home, training/active workout, progress, community, profile)
  const liftLogsEnabled = sessionActive && enabledChannels.has('liftLogs');
  useEffect(() => {
    if (!liftLogsEnabled || !uid) return;
    return api.subscribeLiftLogs(uid, setLiftLogs);
  }, [liftLogsEnabled, uid, api]);

  // 6. Nutrition Logs (shared across home, training/active workout, nutrition, progress, settings_hub)
  const nutritionLogsEnabled = sessionActive && enabledChannels.has('nutritionLogs');
  useEffect(() => {
    if (!nutritionLogsEnabled || !uid) return;
    return api.subscribeNutritionLogs(uid, setNutritionLogs);
  }, [nutritionLogsEnabled, uid, api]);

  // 7. Coach Threads & Library (training/active workout ONLY)
  const coachHistoryEnabled = sessionActive && enabledChannels.has('coachThreads');
  useEffect(() => {
    if (!coachHistoryEnabled || !uid) return;
    const unsubThreads = api.subscribeCoachThreads(uid, setCoachThreads);
    const unsubLibrary = api.subscribeCoachLibrary(uid, setCoachLibrary);
    return () => {
      unsubThreads();
      unsubLibrary();
    };
  }, [coachHistoryEnabled, uid, api]);

  // 8. Public Profiles (community, messages, profile, settings_hub)
  const publicProfilesEnabled = sessionActive && enabledChannels.has('allPublicProfiles');
  useEffect(() => {
    if (!publicProfilesEnabled) return;
    return api.subscribeAllPublicProfiles(setAllPublicProfiles);
  }, [publicProfilesEnabled, api]);

  // 9. Follows & Blocked Users (community, messages, profile)
  const socialGraphEnabled = sessionActive && enabledChannels.has('allFollows');
  useEffect(() => {
    if (!socialGraphEnabled || !uid) return;
    const unsubFollows = api.subscribeAllFollows(setAllFollows);
    const unsubBlocked = api.subscribeBlockedUsers(uid, setBlockedUsers);
    return () => {
      unsubFollows();
      unsubBlocked();
    };
  }, [socialGraphEnabled, uid, api]);

  // 10. Stories (community, profile)
  const storiesEnabled = sessionActive && enabledChannels.has('activeStories');
  useEffect(() => {
    if (!storiesEnabled) return;
    return api.subscribeActiveStories(setActiveStories);
  }, [storiesEnabled, api]);

  // 11. User Highlights (community only; profile shares via InstagramProfileView)
  const highlightsEnabled = sessionActive && enabledChannels.has('userHighlights');
  useEffect(() => {
    if (!highlightsEnabled || !uid) return;
    return api.subscribeUserHighlights(uid, setMyHighlights);
  }, [highlightsEnabled, uid, api]);

  // 12. Community Posts (community, profile)
  const postsEnabled = sessionActive && hasProfile && enabledChannels.has('communityPosts');
  useEffect(() => {
    if (!sessionActive || !hasProfile) {
      setPosts([]);
      setLoadingPosts(false);
      return;
    }
    if (!postsEnabled) {
      setLoadingPosts(false);
      return;
    }
    setLoadingPosts(true);
    return api.subscribeCommunityPosts(canViewProPosts, (items) => {
      setPosts(items);
      setLoadingPosts(false);
    });
  }, [sessionActive, hasProfile, postsEnabled, canViewProPosts, api]);
}
