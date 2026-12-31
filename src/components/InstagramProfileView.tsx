import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ALBA_CLASSES } from '../design/tokens';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Button, Card, OfflineBanner, SectionSkeleton, StatCard } from './ui';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Download,
  Film,
  Flame,
  Grid3X3,
  MessageCircle,
  Plus,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../App';
import type { HamburgerSettingsSectionId } from './app/HamburgerSettingsView';
import {
  deleteUserHighlight,
  exportAccountProgressOnServer,
  getEffectiveTier,
  getProDaysRemaining,
  getProExpirationLabel,
  isMfaRequiredError,
  isProMembershipExpired,
  normalizeUsername,
  resolveCommunityAuthorTier,
  saveStoryToHighlight,
  subscribeCreatorLedger,
  subscribeUserHighlights,
  subscribeUserPayoutRequests,
  toggleFollowUser,
} from '../services/gymService';
import { subscribeCreatorMonetizationStats } from '../services/platformEvolutionService';
import {
  ADMIN_EMAIL,
  AttendanceLog,
  BiologicalSex,
  CommunityPost,
  CreatorLedgerEntry,
  CreatorMonetizationStats,
  CreatorPayoutRequest,
  FitnessGoal,
  FitnessLevel,
  LiftLog,
  LiftMuscleGroup,
  MonetizationSettings,
  PublicProfile,
  ReactionKind,
  RoutineDiscipline,
  SCHEMA_BOUNDS,
  StoryHighlight,
  UserAppPreferences,
  UserFollow,
  UserProfile,
  UserSecurityMfa,
  UserStory,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import { recommendSportsAndDisciplines } from '../utils/disciplineEngine';
import { calculateCurrentStreak, GOAL_LABELS, LEVEL_LABELS } from '../utils/fitnessUtils';
import {
  compressImageFile,
  getStoryGradientClass,
  getVideoPreviewThumbnail,
  parseEmbedVideoUrl,
  resolveMediaSrc,
  STORY_GRADIENTS,
} from '../utils/mediaUtils';
import { buildProfileSharePayload } from '../utils/shareUtils';
import { triggerTextFileDownload } from '../utils/progressExport';
import { AchievementsSection } from './AchievementsSection';
import { BMICard } from './BMICard';
import { EliteMemberPassCard } from './EliteMemberPassCard';
import { ShareActionMenu } from './ShareActionMenu';
import { SocialPostCard } from './SocialPostCard';
import { SocialAvatar, VerifiedBadge } from './VerifiedBadge';
import { WeeklyGoalSummaryCard } from './WeeklyGoalSummaryCard';

const BodyWeightTracker = lazy(() =>
  import('./BodyWeightTracker').then((m) => ({ default: m.BodyWeightTracker }))
);
const WeeklyAttendanceChart = lazy(() =>
  import('./WeeklyAttendanceChart').then((m) => ({ default: m.WeeklyAttendanceChart }))
);
const ProfileAnalyticsChart = lazy(() =>
  import('./ProfileAnalyticsChart').then((m) => ({ default: m.ProfileAnalyticsChart }))
);
const ProfileSkillsOptimizationCard = lazy(() =>
  import('./ProfileSkillsOptimizationCard').then((m) => ({
    default: m.ProfileSkillsOptimizationCard,
  }))
);
const LiftLogbookCard = lazy(() =>
  import('./LiftLogbookCard').then((m) => ({ default: m.LiftLogbookCard }))
);
const MonthlyReportCard = lazy(() =>
  import('./MonthlyReportCard').then((m) => ({ default: m.MonthlyReportCard }))
);
const NutritionMacrosCard = lazy(() =>
  import('./NutritionMacrosCard').then((m) => ({ default: m.NutritionMacrosCard }))
);
const MfaChallengeModal = lazy(() =>
  import('./MfaChallengeModal').then((m) => ({ default: m.MfaChallengeModal }))
);
const CreatorMonetizationCard = lazy(() =>
  import('./CreatorMonetizationCard').then((m) => ({
    default: m.CreatorMonetizationCard,
  }))
);

const ChartFallback: React.FC = () => (
  <SectionSkeleton variant="card" label="Cargando módulo" />
);

interface InstagramProfileViewProps {
  userEmail: string;
  currentProfile: UserProfile;
  targetUid: string;
  userAppPrefs?: UserAppPreferences;
  onUpdateAppPrefs?: (patch: Partial<UserAppPreferences>) => Promise<unknown>;
  onActivateStreakProtector?: (dateKey?: string) => Promise<{ ok: boolean; reason?: string }>;
  allPublicProfiles: PublicProfile[];
  follows: UserFollow[];
  posts: CommunityPost[];
  stories: UserStory[];
  myReactions: Map<string, ReactionKind>;
  reactingPostId: string | null;
  logs: AttendanceLog[];
  weights: WeightLog[];
  liftLogs: LiftLog[];
  routines: WorkoutRoutine[];
  monetizationSettings: MonetizationSettings;
  mfaConfig: UserSecurityMfa;
  signInTime?: string;
  unreadNotificationsCount: number;
  themeMode: ThemeMode;
  isDark: boolean;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onBackToOwnProfile: () => void;
  onOpenUserProfile: (uid: string) => void;
  onOpenChatWithUser: (uid: string) => void;
  onOpenNotifications: () => void;
  onOpenMembership: (initialTab: 'qr' | 'pro') => void;
  onShareToCommunity: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
  blockedUidSet?: Set<string>;
  onBlockUser?: (target: { uid: string; displayName?: string; username?: string }) => Promise<void>;
  onReactToPost: (postId: string, nextReaction: ReactionKind) => void;
  onDeletePost: (postId: string) => void;
  onSaveWeight: (dateKey: string, weightKg: number, notes?: string) => Promise<void>;
  onDeleteWeight: (dateKey: string) => Promise<void>;
  onSaveLift: (payload: {
    id?: string;
    exerciseName: string;
    muscleGroup: LiftMuscleGroup;
    loadType?: import('../types').ExerciseLoadType;
    weightKg: number;
    addedLoadKg?: number;
    assistanceKg?: number;
    sets: number;
    reps: number;
    durationSeconds?: number;
    rpe?: number;
    rir?: number;
    setLogs?: import('../types').ExecutedSetEntry[];
    notes?: string;
    dateKey: string;
  }) => Promise<void>;
  onDeleteLift: (logId: string) => Promise<void>;
  onSaveProfile: (updates: {
    displayName: string;
    username?: string;
    bio?: string;
    photoUrl?: string;
    coverUrl?: string;
    goal: FitnessGoal;
    level: FitnessLevel;
    weeklyTargetDays: number;
    inactivityThresholdDays?: number;
    notificationsEnabled?: boolean;
    socialNotificationsEnabled?: boolean;
    reminderHour?: string;
    heightCm?: number;
    age?: number;
    sex?: BiologicalSex;
  }) => Promise<void>;
  onOpenSettingsHub?: (section?: HamburgerSettingsSectionId) => void;
  onActivateDisciplineRoutine?: (disciplineId: RoutineDiscipline) => Promise<void>;
}

type ProfileTab = 'posts' | 'videos' | 'fitness' | 'creator';

export const InstagramProfileView: React.FC<InstagramProfileViewProps> = ({
  userEmail,
  currentProfile,
  targetUid,
  userAppPrefs,
  onUpdateAppPrefs,
  onActivateStreakProtector,
  allPublicProfiles,
  follows,
  posts,
  stories,
  myReactions,
  reactingPostId,
  logs,
  weights,
  liftLogs,
  routines,
  monetizationSettings,
  mfaConfig,
  signInTime,
  unreadNotificationsCount,
  themeMode,
  isDark,
  onChangeThemeMode,
  onBackToOwnProfile,
  onOpenUserProfile,
  onOpenChatWithUser,
  onOpenNotifications,
  onOpenMembership,
  onShareToCommunity,
  onShareToChat,
  blockedUidSet,
  onBlockUser,
  onReactToPost,
  onDeletePost,
  onSaveWeight,
  onDeleteWeight,
  onSaveLift,
  onDeleteLift,
  onSaveProfile,
  onOpenSettingsHub,
  onActivateDisciplineRoutine,
}) => {
  const isOnline = useOnlineStatus();
  const isOwnProfile = targetUid === currentProfile.uid;
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const myEffectiveTier = getEffectiveTier(currentProfile);
  const myAuthorTier = resolveCommunityAuthorTier(currentProfile, userEmail);
  const isCurrentVerified =
    isAdmin || myEffectiveTier === 'pro' || myEffectiveTier === 'elite';

  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [highlights, setHighlights] = useState<StoryHighlight[]>([]);
  const [creatorLedger, setCreatorLedger] = useState<CreatorLedgerEntry[]>([]);
  const [creatorPayoutRequests, setCreatorPayoutRequests] = useState<CreatorPayoutRequest[]>([]);
  const [creatorStats, setCreatorStats] = useState<CreatorMonetizationStats | null>(null);
  const [activeHighlightViewer, setActiveHighlightViewer] = useState<{
    highlight: StoryHighlight;
    itemIdx: number;
  } | null>(null);
  const [selectedPostDetail, setSelectedPostDetail] = useState<CommunityPost | null>(null);
  const [followDialogTab, setFollowDialogTab] = useState<
    'followers' | 'following' | 'friends' | null
  >(null);
  const [followBusyUid, setFollowBusyUid] = useState<string | null>(null);
  const [followErr, setFollowErr] = useState('');
  const [activatingSportDisc, setActivatingSportDisc] = useState<RoutineDiscipline | null>(null);
  const [sportActionMsg, setSportActionMsg] = useState('');

  const sportRecommendations = useMemo(
    () => recommendSportsAndDisciplines(currentProfile, logs, routines, myEffectiveTier, isAdmin),
    [currentProfile, logs, routines, myEffectiveTier, isAdmin]
  );

  // Create Highlight Modal (own profile)
  const [createHighlightOpen, setCreateHighlightOpen] = useState(false);
  const [highlightTitleInput, setHighlightTitleInput] = useState('');
  const [highlightMediaUrl, setHighlightMediaUrl] = useState('');
  const [highlightCaption, setHighlightCaption] = useState('');
  const [highlightGradient, setHighlightGradient] = useState('ember');
  const [highlightSaving, setHighlightSaving] = useState(false);
  const [highlightError, setHighlightError] = useState('');

  const [processingUpload, setProcessingUpload] = useState(false);
  const [exportStatusMsg, setExportStatusMsg] = useState('');
  const [exportErrorMsg, setExportErrorMsg] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [pendingSensitiveAction, setPendingSensitiveAction] = useState<
    'export_csv' | 'export_json' | null
  >(null);

  useEffect(() => {
    setActiveTab('posts');
    setSelectedPostDetail(null);
    setFollowDialogTab(null);
    setActiveHighlightViewer(null);
    setFollowErr('');
  }, [targetUid]);

  useEffect(() => {
    const unsub = subscribeUserHighlights(targetUid, setHighlights);
    return () => unsub();
  }, [targetUid]);

  useEffect(() => {
    if (!isOwnProfile) {
      setCreatorLedger([]);
      setCreatorPayoutRequests([]);
      setCreatorStats(null);
      return;
    }
    const unsubLedger = subscribeCreatorLedger(currentProfile.uid, setCreatorLedger);
    const unsubPayouts = subscribeUserPayoutRequests(
      currentProfile.uid,
      setCreatorPayoutRequests
    );
    const unsubStats = subscribeCreatorMonetizationStats(
      currentProfile.uid,
      setCreatorStats
    );
    return () => {
      unsubLedger();
      unsubPayouts();
      unsubStats();
    };
  }, [isOwnProfile, currentProfile.uid]);

  const profileMap = useMemo(() => {
    const m = new Map<string, PublicProfile>();
    for (const p of allPublicProfiles) {
      m.set(p.uid, p);
    }
    return m;
  }, [allPublicProfiles]);

  const myGymStreak = useMemo(
    () =>
      calculateCurrentStreak(logs, {
        protectedDateKeys: userAppPrefs?.streakProtectedDateKeys,
        restDayCodes: userAppPrefs?.restDayCodes,
      }),
    [logs, userAppPrefs?.streakProtectedDateKeys, userAppPrefs?.restDayCodes]
  );

  const viewedProfile: PublicProfile = useMemo(() => {
    if (isOwnProfile) {
      return {
        uid: currentProfile.uid,
        username:
          currentProfile.username ||
          normalizeUsername(currentProfile.displayName, currentProfile.uid),
        displayName: currentProfile.displayName,
        bio: currentProfile.bio || 'Entrenando constancia diaria en Alba Fitness.',
        photoUrl: currentProfile.photoUrl || 'preset:iron',
        coverUrl: currentProfile.coverUrl || 'preset:cover-club',
        goal: currentProfile.goal,
        level: currentProfile.level,
        membershipTier: myEffectiveTier,
        isVerifiedPro: isCurrentVerified,
        isCoach: isAdmin,
        streakDays: myGymStreak,
      };
    }
    const found = profileMap.get(targetUid);
    if (found) return found;
    return {
      uid: targetUid,
      username: 'atleta',
      displayName: 'Atleta Alba',
      bio: '',
      photoUrl: 'preset:iron',
      coverUrl: 'preset:cover-club',
      goal: 'hypertrophy',
      level: 'intermediate',
      membershipTier: 'promedio',
      isVerifiedPro: false,
      streakDays: 0,
    };
  }, [
    isOwnProfile,
    currentProfile,
    myEffectiveTier,
    isCurrentVerified,
    isAdmin,
    myGymStreak,
    profileMap,
    targetUid,
  ]);

  // Followers, Following, Mutual Friends for targetUid
  const socialGraph = useMemo(() => {
    const followerIds = new Set<string>();
    const followingIds = new Set<string>();
    const myFollowingIds = new Set<string>();

    for (const f of follows) {
      if (f.targetId === targetUid) followerIds.add(f.followerId);
      if (f.followerId === targetUid) followingIds.add(f.targetId);
      if (f.followerId === currentProfile.uid) myFollowingIds.add(f.targetId);
    }

    const friendIds = new Set<string>();
    followerIds.forEach((uid) => {
      if (followingIds.has(uid)) friendIds.add(uid);
    });

    return {
      followerIds: Array.from(followerIds),
      followingIds: Array.from(followingIds),
      friendIds: Array.from(friendIds),
      isFollowingTarget: myFollowingIds.has(targetUid),
      isMutualFriend:
        myFollowingIds.has(targetUid) &&
        follows.some(
          (f) => f.followerId === targetUid && f.targetId === currentProfile.uid
        ),
      myFollowingSet: myFollowingIds,
    };
  }, [follows, targetUid, currentProfile.uid]);

  const userPosts = useMemo(
    () => posts.filter((p) => p.authorId === targetUid),
    [posts, targetUid]
  );
  const userVideos = useMemo(
    () => userPosts.filter((p) => p.mediaType === 'video'),
    [userPosts]
  );
  const hasActiveStory = useMemo(
    () => stories.some((s) => s.authorId === targetUid),
    [stories, targetUid]
  );

  const proPrice = (
    monetizationSettings.proPriceUsd || SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD
  ).toFixed(2);
  const myProExpired =
    currentProfile.proStatus === 'expired' || isProMembershipExpired(currentProfile);
  const myProExpirationLabel = getProExpirationLabel(currentProfile);
  const myProDaysRemaining = getProDaysRemaining(currentProfile);

  const handleToggleFollow = async (uidToToggle: string, currentlyFollowing: boolean) => {
    if (followBusyUid || uidToToggle === currentProfile.uid) return;
    setFollowBusyUid(uidToToggle);
    setFollowErr('');
    try {
      await toggleFollowUser(currentProfile.uid, uidToToggle, currentlyFollowing);
    } catch (err) {
      setFollowErr(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el seguimiento. Intenta de nuevo.'
      );
    } finally {
      setFollowBusyUid(null);
    }
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    _kind: 'highlight'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedMimes.includes(file.type)) {
      setHighlightError('Formato no admitido. Usa únicamente PNG, JPG o WEBP.');
      return;
    }
    setProcessingUpload(true);
    setHighlightError('');
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 800,
        maxHeight: 800,
        maxBytes: 220_000,
      });
      setHighlightMediaUrl(compressed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo procesar la imagen.';
      setHighlightError(msg);
    } finally {
      setProcessingUpload(false);
    }
  };

  const handleCreateHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (highlightSaving || processingUpload) return;
    setHighlightError('');
    setHighlightSaving(true);
    try {
      await saveStoryToHighlight(currentProfile.uid, {
        title: highlightTitleInput || 'Destacada',
        item: {
          id: `hi-${Date.now().toString(36)}`,
          mediaType: highlightMediaUrl ? 'image' : 'text',
          mediaUrl: highlightMediaUrl,
          caption: highlightCaption || highlightTitleInput,
          bgGradient: highlightGradient,
          createdAtMs: Date.now(),
        },
      });
      setCreateHighlightOpen(false);
      setHighlightTitleInput('');
      setHighlightMediaUrl('');
      setHighlightCaption('');
    } catch (err) {
      setHighlightError(
        err instanceof Error ? err.message : 'No se pudo crear la historia destacada.'
      );
    } finally {
      setHighlightSaving(false);
    }
  };

  const executeProgressExport = async (format: 'csv' | 'json') => {
    if (exportBusy) return;
    setExportBusy(true);
    setExportStatusMsg('');
    setExportErrorMsg('');
    try {
      const exported = await exportAccountProgressOnServer(format);
      triggerTextFileDownload(exported.content, exported.filename, exported.mimeType);
      setExportStatusMsg(
        format === 'csv'
          ? 'Respaldo CSV descargado correctamente.'
          : 'Respaldo JSON descargado correctamente.'
      );
    } catch (err) {
      if (isMfaRequiredError(err)) {
        setPendingSensitiveAction(format === 'csv' ? 'export_csv' : 'export_json');
      } else {
        setExportErrorMsg(
          err instanceof Error ? err.message : 'No se pudo exportar los datos de la cuenta.'
        );
      }
    } finally {
      setExportBusy(false);
    }
  };

  const coverSrc = resolveMediaSrc(viewedProfile.coverUrl || 'preset:cover-club');

  const followListUids =
    followDialogTab === 'followers'
      ? socialGraph.followerIds
      : followDialogTab === 'following'
      ? socialGraph.followingIds
      : followDialogTab === 'friends'
      ? socialGraph.friendIds
      : [];

  return (
    <div className="alba-view-enter space-y-6">
      <OfflineBanner
        isOnline={isOnline}
        testId="profile-offline-banner"
        message="Estás sin conexión. Puedes consultar tu perfil guardado; actualizar datos, seguir perfiles o exportar requiere internet."
      />
      {/* Back bar when inspecting another athlete's profile */}
      {!isOwnProfile && (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            onClick={onBackToOwnProfile}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
          >
            Volver a mi perfil
          </Button>
          <span className={`text-xs font-medium ${ALBA_CLASSES.textMuted}`}>
            @{viewedProfile.username}
          </span>
        </div>
      )}

      {followErr && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-red-700 dark:text-red-300"
        >
          <span>{followErr}</span>
          <button
            type="button"
            onClick={() => setFollowErr('')}
            aria-label="Descartar aviso"
            className="min-h-[28px] min-w-[28px] rounded-lg flex items-center justify-center hover:bg-red-500/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Profile Hero Header Card — Photo, Name & Streak */}
      <Card padding="none" className="overflow-hidden">
        {/* Cover Banner */}
        <div className="relative h-36 sm:h-48 w-full bg-[#111315]">
          {coverSrc && (
            <img
                  loading="lazy"
              src={coverSrc}
              alt={`Portada de ${viewedProfile.displayName}`}
              decoding="async"
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          {isOwnProfile && onOpenSettingsHub && (
            <button
              type="button"
              onClick={() => onOpenSettingsHub('profile')}
              className="absolute top-3 right-3 min-h-[48px] px-3.5 rounded-[var(--alba-radius-md)] bg-black/65 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/80 backdrop-blur-sm"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Cambiar portada</span>
            </button>
          )}
        </div>

        {/* Profile Identity, Streak & Actions */}
        <div className="px-5 sm:px-7 pb-6 space-y-5">
          <div className="relative -mt-12 sm:-mt-14 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-end gap-4 min-w-0">
              <div className="relative rounded-full p-1 bg-[var(--alba-surface)] shadow-md shrink-0">
                <SocialAvatar
                  src={viewedProfile.photoUrl}
                  name={viewedProfile.displayName}
                  sizeClass="w-20 h-20 sm:w-24 sm:h-24 text-2xl"
                  hasActiveStory={hasActiveStory}
                />
                {isOwnProfile && onOpenSettingsHub && (
                  <button
                    type="button"
                    onClick={() => onOpenSettingsHub('profile')}
                    aria-label="Cambiar foto de perfil"
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#F04E23] text-white border-2 border-[var(--alba-surface)] flex items-center justify-center shadow"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="pt-2 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className={`font-display text-xl sm:text-2xl font-extrabold ${ALBA_CLASSES.textPrimary} truncate`}>
                    {viewedProfile.displayName}
                  </h1>
                  <VerifiedBadge
                    verified={viewedProfile.isVerifiedPro}
                    isCoach={viewedProfile.isCoach}
                    size="md"
                  />
                </div>
                <p className={`text-xs font-medium ${ALBA_CLASSES.textMuted} truncate`}>
                  @{viewedProfile.username} ·{' '}
                  <span
                    className={
                      viewedProfile.isCoach
                        ? 'text-[#F04E23] font-semibold'
                        : viewedProfile.membershipTier === 'elite'
                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        : viewedProfile.membershipTier === 'pro'
                        ? 'text-sky-600 dark:text-sky-400 font-semibold'
                        : ''
                    }
                  >
                    {viewedProfile.isCoach
                      ? 'Coach Verificado'
                      : viewedProfile.membershipTier === 'elite'
                      ? 'Miembro Elite Verificado'
                      : viewedProfile.membershipTier === 'pro'
                      ? 'Miembro Pro Verificado'
                      : 'Atleta Alba Fitness'}
                  </span>
                </p>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold font-mono-num text-[#F04E23]">
                  <Flame className="w-4 h-4 shrink-0" />
                  <span>
                    Racha actual: {viewedProfile.streakDays}{' '}
                    {viewedProfile.streakDays === 1 ? 'día' : 'días'}
                  </span>
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div
              data-testid="profile-action-row"
              className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0"
            >
              {isOwnProfile ? (
                <>
                  <Button
                    variant="secondary"
                    className="flex-1 sm:flex-none min-h-[44px] text-xs"
                    leftIcon={<Bell className="w-4 h-4" />}
                    onClick={onOpenNotifications}
                  >
                    {unreadNotificationsCount > 0
                      ? `Alertas (${unreadNotificationsCount})`
                      : 'Alertas'}
                  </Button>
                  <ShareActionMenu
                    payload={buildProfileSharePayload({
                      profile: viewedProfile,
                      streakDays: viewedProfile.streakDays,
                      sessionsCount: logs.length,
                      followersCount: socialGraph.followerIds.length,
                    })}
                    label="Compartir"
                    onShareToCommunity={onShareToCommunity}
                    onShareToChat={onShareToChat}
                  />
                </>
              ) : (
                <>
                  <Button
                    variant={
                      socialGraph.isMutualFriend
                        ? 'dark'
                        : socialGraph.isFollowingTarget
                        ? 'secondary'
                        : 'primary'
                    }
                    disabled={followBusyUid === targetUid}
                    leftIcon={
                      socialGraph.isMutualFriend ? (
                        <UserCheck className="w-4 h-4" />
                      ) : socialGraph.isFollowingTarget ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <UserPlus className="w-4 h-4" />
                      )
                    }
                    onClick={() =>
                      void handleToggleFollow(targetUid, socialGraph.isFollowingTarget)
                    }
                  >
                    {socialGraph.isMutualFriend
                      ? 'Amigos mutuos'
                      : socialGraph.isFollowingTarget
                      ? 'Siguiendo'
                      : 'Seguir'}
                  </Button>
                  <Button
                    variant="dark"
                    leftIcon={<MessageCircle className="w-4 h-4" />}
                    onClick={() => onOpenChatWithUser(targetUid)}
                  >
                    Mensaje
                  </Button>
                  <ShareActionMenu
                    payload={buildProfileSharePayload({
                      profile: viewedProfile,
                      streakDays: viewedProfile.streakDays,
                      sessionsCount: userPosts.length,
                      followersCount: socialGraph.followerIds.length,
                    })}
                    label="Compartir"
                    compact
                    onShareToCommunity={onShareToCommunity}
                    onShareToChat={onShareToChat}
                  />
                </>
              )}
            </div>
          </div>

          {/* Bio & Goal Strip */}
          <div className="space-y-1.5">
            {viewedProfile.bio && (
              <p className={`text-sm ${ALBA_CLASSES.textPrimary} leading-relaxed whitespace-pre-line`}>
                {viewedProfile.bio}
              </p>
            )}
            <p className={`text-xs ${ALBA_CLASSES.textMuted} flex flex-wrap items-center gap-x-2.5 gap-y-1`}>
              <span>{GOAL_LABELS[viewedProfile.goal]}</span>
              <span>· {LEVEL_LABELS[viewedProfile.level]}</span>
              {isOwnProfile && <span>· {logs.length} sesiones registradas</span>}
            </p>
          </div>

          {/* Story Highlights Row */}
          {(highlights.length > 0 || isOwnProfile) && (
            <div className="pt-4 border-t border-[var(--alba-hairline)]">
              <div className="flex items-center justify-between mb-3">
                <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
                  <Bookmark className="w-4 h-4 text-[#F04E23]" />
                  <span>Historias destacadas</span>
                </p>
              </div>
              <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-1">
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => setCreateHighlightOpen(true)}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0"
                  >
                    <span className="w-14 h-14 rounded-full border-2 border-dashed border-[var(--alba-hairline-strong)] flex items-center justify-center text-[var(--alba-ink-muted)] hover:border-[#F04E23] hover:text-[#F04E23] transition-colors">
                      <Plus className="w-5 h-5" />
                    </span>
                    <span className={`text-xs font-medium ${ALBA_CLASSES.textMuted} truncate w-full text-center`}>
                      Nueva
                    </span>
                  </button>
                )}

                {highlights.map((hl) => {
                  const first = hl.items[0];
                  const thumb = hl.coverUrl || (first?.mediaType === 'image' ? first.mediaUrl : '');
                  const resolvedThumb = resolveMediaSrc(thumb);
                  return (
                    <button
                      key={hl.id}
                      type="button"
                      onClick={() => setActiveHighlightViewer({ highlight: hl, itemIdx: 0 })}
                      className="flex flex-col items-center gap-1.5 w-16 shrink-0 group"
                    >
                      <span className="p-[2px] rounded-full border-2 border-[var(--alba-hairline-strong)] group-hover:border-[#F04E23] transition-colors">
                        {resolvedThumb ? (
                          <img
                  loading="lazy"
                            src={resolvedThumb}
                            alt={hl.title}
                            decoding="async"
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        ) : (
                          <span
                            className={`w-12 h-12 rounded-full flex items-center justify-center text-white text-xs font-bold ${getStoryGradientClass(
                              first?.bgGradient
                            )}`}
                          >
                            {hl.title.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </span>
                      <span className={`text-xs font-medium ${ALBA_CLASSES.textPrimary} truncate w-full text-center`}>
                        {hl.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Membership & Access Card (Own Profile — Dark Obsidian QR Pass) */}
      {isOwnProfile && (
        <EliteMemberPassCard
          uid={currentProfile.uid}
          displayName={currentProfile.displayName}
          userEmail={userEmail}
          tier={myEffectiveTier}
          isVerified={isCurrentVerified}
          proPrice={proPrice}
          proStatus={currentProfile.proStatus}
          proReference={currentProfile.proReference}
          proExpired={myProExpired}
          proExpirationLabel={myProExpirationLabel}
          proDaysRemaining={myProDaysRemaining}
          onOpenMembership={onOpenMembership}
        />
      )}

      {/* Profile Stats in StatCard Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Publicaciones"
          value={userPosts.length}
          helper={isOwnProfile ? `${logs.length} sesiones gym` : 'Muro social'}
          onClick={() => setActiveTab('posts')}
        />
        <StatCard
          label="Seguidores"
          value={socialGraph.followerIds.length}
          helper="Ver lista"
          onClick={() => setFollowDialogTab('followers')}
        />
        <StatCard
          label="Siguiendo"
          value={socialGraph.followingIds.length}
          helper="Atletas seguidos"
          onClick={() => setFollowDialogTab('following')}
        />
        <StatCard
          label="Amigos"
          value={socialGraph.friendIds.length}
          helper={`Racha ${viewedProfile.streakDays}d`}
          highlightValue
          onClick={() => setFollowDialogTab('friends')}
        />
      </div>

      {/* Profile Content Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Secciones del perfil"
        className={`grid gap-1.5 p-1.5 bg-[var(--alba-surface)] border border-[var(--alba-hairline)] rounded-[var(--alba-radius-lg)] ${
          isOwnProfile ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'posts'}
          onClick={() => setActiveTab('posts')}
          className={`min-h-[48px] px-3 rounded-[var(--alba-radius-md)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            activeTab === 'posts'
              ? 'bg-[#0F1115] dark:bg-[#F5F7FA] text-white dark:text-[#0F1115]'
              : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
          }`}
        >
          <Grid3X3 className="w-4 h-4 shrink-0" />
          Publicaciones ({userPosts.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'videos'}
          onClick={() => setActiveTab('videos')}
          className={`min-h-[48px] px-3 rounded-[var(--alba-radius-md)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            activeTab === 'videos'
              ? 'bg-[#0F1115] dark:bg-[#F5F7FA] text-white dark:text-[#0F1115]'
              : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
          }`}
        >
          <Film className="w-4 h-4 shrink-0" />
          Videos ({userVideos.length})
        </button>

        {isOwnProfile && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fitness'}
              onClick={() => setActiveTab('fitness')}
              className={`min-h-[48px] px-3 rounded-[var(--alba-radius-md)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTab === 'fitness'
                  ? 'bg-[#0F1115] dark:bg-[#F5F7FA] text-white dark:text-[#0F1115]'
                  : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              Progreso Gym
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'creator'}
              onClick={() => setActiveTab('creator')}
              className={`min-h-[48px] px-3 rounded-[var(--alba-radius-md)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTab === 'creator'
                  ? 'bg-[#0F1115] dark:bg-[#F5F7FA] text-white dark:text-[#0F1115]'
                  : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
              }`}
            >
              <Coins className="w-4 h-4 shrink-0" />
              Creadores
            </button>
          </>
        )}
      </div>

      {/* Combined Recharts Analytics (Weekly Attendance Bars + Body Weight Trend) */}
      {isOwnProfile && (activeTab === 'posts' || activeTab === 'fitness') && (
        <Suspense fallback={<ChartFallback />}>
          <ProfileAnalyticsChart
            displayName={currentProfile.displayName}
            logs={logs}
            weights={weights}
            weeklyTargetDays={currentProfile.weeklyTargetDays}
            onShareToCommunity={onShareToCommunity}
            onShareToChat={onShareToChat}
          />
          <ProfileSkillsOptimizationCard
            profile={currentProfile}
            logs={logs}
            routines={routines}
            postsCount={userPosts.length}
            highlightsCount={highlights.length}
            followersCount={socialGraph.followerIds.length}
            latestWeightKg={
              weights.length > 0
                ? [...weights].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0].weightKg
                : null
            }
            streakDays={viewedProfile.streakDays}
            onEditProfile={onOpenSettingsHub ? () => onOpenSettingsHub('profile') : undefined}
          />
        </Suspense>
      )}

      {/* Recommended Sports & Disciplines Engine (Zero Extra Queries) */}
      {isOwnProfile &&
        (activeTab === 'posts' || activeTab === 'fitness') &&
        sportRecommendations.length > 0 && (
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Recomendador inteligente · {GOAL_LABELS[currentProfile.goal]}
                </p>
                <h2 className={`font-display text-base sm:text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
                  Deportes y disciplinas recomendadas para ti
                </h2>
              </div>
              {sportActionMsg && (
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {sportActionMsg}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {sportRecommendations.map((rec) => {
                const isBusy = activatingSportDisc === rec.disciplineId;
                return (
                  <div
                    key={rec.disciplineId}
                    className="rounded-2xl p-4 border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className={`font-display text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                          {rec.sportTitle}
                        </h3>
                        <span className="font-mono-num text-xs font-bold text-[#F04E23] shrink-0">
                          {rec.matchScore}% afinidad
                        </span>
                      </div>
                      <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                        Disciplina: {rec.disciplineLabel}
                      </p>
                      <p className={`text-xs ${ALBA_CLASSES.textSecondary} leading-relaxed`}>
                        {rec.reason}
                      </p>
                    </div>

                    {rec.unlockStatus.unlocked ? (
                      onActivateDisciplineRoutine && (
                        <Button
                          variant="dark"
                          fullWidth
                          disabled={Boolean(activatingSportDisc)}
                          leftIcon={<Plus className="w-4 h-4" />}
                          onClick={async () => {
                            setActivatingSportDisc(rec.disciplineId);
                            setSportActionMsg('');
                            try {
                              await onActivateDisciplineRoutine(rec.disciplineId);
                              setSportActionMsg(`Rutina de ${rec.disciplineLabel} activada.`);
                            } catch {
                              setSportActionMsg('No se pudo activar la rutina. Intenta de nuevo.');
                            } finally {
                              setActivatingSportDisc(null);
                            }
                          }}
                        >
                          {isBusy ? 'Activando...' : `Activar rutina ${rec.disciplineLabel}`}
                        </Button>
                      )
                    ) : (
                      <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                        Progreso para desbloquear: {rec.unlockStatus.progressText}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

      {/* TAB 1 & 2: Posts Grid & Videos Grid */}
      {(activeTab === 'posts' || activeTab === 'videos') && (() => {
        const list = activeTab === 'videos' ? userVideos : userPosts;
        if (list.length === 0) {
          return (
            <Card padding="lg" className="py-10 text-center space-y-2">
              {activeTab === 'videos' ? (
                <Film className={`w-8 h-8 mx-auto ${ALBA_CLASSES.textMuted}`} />
              ) : (
                <Grid3X3 className={`w-8 h-8 mx-auto ${ALBA_CLASSES.textMuted}`} />
              )}
              <p className={`text-sm font-semibold ${ALBA_CLASSES.textPrimary}`}>
                {activeTab === 'videos'
                  ? 'Aún no hay videos publicados'
                  : 'Aún no hay publicaciones en este perfil'}
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                {isOwnProfile
                  ? 'Publica fotos, videos o tus marcas del día desde la pestaña Comunidad.'
                  : 'Cuando este atleta publique entrenamientos o videos aparecerán aquí.'}
              </p>
            </Card>
          );
        }

        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {list.map((post) => {
              const resolved = post.mediaUrl ? resolveMediaSrc(post.mediaUrl) : '';
              const parsedYt =
                post.mediaType === 'video' && post.mediaUrl
                  ? parseEmbedVideoUrl(post.mediaUrl)
                  : null;
              const videoThumb =
                post.mediaType === 'video' && post.mediaUrl
                  ? getVideoPreviewThumbnail(post.mediaUrl)
                  : null;
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setSelectedPostDetail(post)}
                  className={`${ALBA_CLASSES.surfaceCard} overflow-hidden text-left group flex flex-col justify-between hover:border-[#F04E23]/40 transition-colors`}
                >
                  {post.mediaType === 'image' && resolved ? (
                    <div className="relative h-52 w-full bg-black/5 overflow-hidden">
                      <img
                        src={resolved}
                        alt={post.content || 'Publicación'}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                  ) : post.mediaType === 'video' ? (
                    <div className="relative h-52 w-full bg-[#111315] flex flex-col items-center justify-center text-white p-4 overflow-hidden">
                      {videoThumb && (
                        <img
                          src={videoThumb}
                          alt=""
                          aria-hidden="true"
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:opacity-55 transition-opacity"
                        />
                      )}
                      <Film className="relative z-10 w-9 h-9 text-[#F04E23] mb-2 drop-shadow" />
                      <span className="relative z-10 text-xs font-semibold drop-shadow">
                        {parsedYt?.kind === 'youtube' || parsedYt?.kind === 'vimeo'
                          ? 'Reproducir video'
                          : 'Clip de entrenamiento'}
                      </span>
                      {post.content && (
                        <p className="relative z-10 mt-1 text-xs text-zinc-200 line-clamp-2 text-center drop-shadow">
                          {post.content}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="p-5 h-52 flex flex-col justify-between bg-[var(--alba-surface-subtle)]">
                      <p className="text-xs font-semibold text-[#F04E23] uppercase tracking-wider">
                        {post.category}
                      </p>
                      <p className={`text-sm ${ALBA_CLASSES.textPrimary} line-clamp-4 leading-relaxed`}>
                        {post.content}
                      </p>
                      <span className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                        {post.workoutSummary || 'Alba Fitness'}
                      </span>
                    </div>
                  )}

                  <div className="px-4 py-3 flex items-center justify-between gap-3 border-t border-black/[0.06] dark:border-white/[0.06] text-xs font-mono-num text-zinc-600 dark:text-zinc-400">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="w-3.5 h-3.5 text-[#F04E23]" />
                        {post.likesCount || 0}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ThumbsDown className="w-3.5 h-3.5" />
                        {post.dislikesCount || 0}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3.5 h-3.5" />
                      {post.commentsCount || 0}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* TAB 3: Progreso Gym (Own Profile Fitness Trackers) */}
      {isOwnProfile && activeTab === 'fitness' && (
        <div className="space-y-6">
          <WeeklyGoalSummaryCard
            logs={logs}
            profile={currentProfile}
            restDayCodes={userAppPrefs?.restDayCodes}
            streakProtectorMonthKey={userAppPrefs?.streakProtectorMonthKey}
            streakProtectorsUsedThisMonth={userAppPrefs?.streakProtectorsUsedThisMonth}
            streakProtectedDateKeys={userAppPrefs?.streakProtectedDateKeys}
            onUpdateRestDays={
              onUpdateAppPrefs
                ? async (codes) => {
                    await onUpdateAppPrefs({ restDayCodes: codes });
                  }
                : undefined
            }
            onActivateStreakProtector={onActivateStreakProtector}
          />

          <Suspense fallback={<ChartFallback />}>
            <LiftLogbookCard
              liftLogs={liftLogs}
              onSaveLift={onSaveLift}
              onDeleteLift={onDeleteLift}
              onShareToCommunity={onShareToCommunity}
              onShareToChat={onShareToChat}
            />
          </Suspense>

          <Suspense fallback={<ChartFallback />}>
            <BodyWeightTracker
              weights={weights}
              onSaveWeight={onSaveWeight}
              onDeleteWeight={onDeleteWeight}
            />
          </Suspense>

          <div className="perf-section grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5">
              <BMICard
                profile={currentProfile}
                weights={weights}
                onSaveHeight={async (newHeightCm) => {
                  await onSaveProfile({
                    displayName: currentProfile.displayName,
                    goal: currentProfile.goal,
                    level: currentProfile.level,
                    weeklyTargetDays: currentProfile.weeklyTargetDays,
                    heightCm: newHeightCm,
                  });
                }}
              />
            </div>
            <div className="lg:col-span-7">
              <Suspense fallback={<ChartFallback />}>
                <WeeklyAttendanceChart
                  logs={logs}
                  weeklyTargetDays={currentProfile.weeklyTargetDays}
                />
              </Suspense>
            </div>
          </div>

          <div className="perf-section">
            <Suspense fallback={<ChartFallback />}>
              <NutritionMacrosCard
                userEmail={userEmail}
                profile={currentProfile}
                weights={weights}
                routines={routines}
                attendanceLogs={logs}
                monetizationSettings={monetizationSettings}
                scannerReturnLabel="Perfil"
                onOpenMembership={onOpenMembership}
                onOpenNutritionSettings={
                  onOpenSettingsHub ? () => onOpenSettingsHub('nutrition') : undefined
                }
                onSaveNutritionParams={async (updates) => {
                  await onSaveProfile({
                    displayName: currentProfile.displayName,
                    goal: currentProfile.goal,
                    level: currentProfile.level,
                    weeklyTargetDays: currentProfile.weeklyTargetDays,
                    heightCm: currentProfile.heightCm,
                    age: updates.age,
                    sex: updates.sex,
                  });
                }}
              />
            </Suspense>
          </div>

          <div className="perf-section">
            <Suspense fallback={<ChartFallback />}>
              <MonthlyReportCard
                userEmail={userEmail}
                profile={currentProfile}
                logs={logs}
                weights={weights}
                routines={routines}
                monetizationSettings={monetizationSettings}
                onOpenMembership={onOpenMembership}
              />
            </Suspense>
          </div>

          <div className="perf-section">
            <AchievementsSection
              logs={logs}
              profile={currentProfile}
              onShareToCommunity={onShareToCommunity}
              onShareToChat={onShareToChat}
            />
          </div>

          <Card padding="lg" className="perf-section flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className={`text-xs font-semibold ${ALBA_CLASSES.textAccent}`}>
                Portabilidad de datos
              </p>
              <h2 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
                Respaldo y exportación de progreso
              </h2>
              <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted}`}>
                Descarga tu historial ({logs.length} asistencias, {weights.length} pesajes, {liftLogs.length} marcas y {routines.length} rutinas) en formato CSV para Excel o respaldo JSON completo.
              </p>
              {exportStatusMsg && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 pt-1"
                >
                  {exportStatusMsg}
                </p>
              )}
              {exportErrorMsg && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-red-500 pt-1"
                >
                  {exportErrorMsg}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="dark"
                disabled={exportBusy}
                leftIcon={<Download className="w-4 h-4" />}
                onClick={() => void executeProgressExport('csv')}
              >
                Descargar CSV
              </Button>
              <Button
                variant="secondary"
                disabled={exportBusy}
                leftIcon={<Download className="w-4 h-4" />}
                onClick={() => void executeProgressExport('json')}
              >
                Descargar JSON
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB: Pro / Elite Creator Monetization Dashboard */}
      {isOwnProfile && activeTab === 'creator' && (
        <Suspense fallback={<ChartFallback />}>
          <CreatorMonetizationCard
            profile={currentProfile}
            userEmail={userEmail}
            effectiveTier={myEffectiveTier}
            monetizationSettings={monetizationSettings}
            followersCount={socialGraph.followerIds.length}
            userPosts={userPosts}
            logs={logs}
            ledgerEntries={creatorLedger}
            payoutRequests={creatorPayoutRequests}
            creatorStats={creatorStats}
            onOpenMembership={onOpenMembership}
          />
        </Suspense>
      )}

      {/* Settings & Profile Editing consolidated inside HamburgerSettingsView (#/menu) */}

      {/* Followers / Following / Friends List Modal */}
      {followDialogTab && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lista de conexiones"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <Card padding="lg" className="w-full max-w-md space-y-4 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#F04E23]" />
                <h3 className="font-display text-lg font-bold text-[#111315] dark:text-white">
                  {followDialogTab === 'followers'
                    ? 'Seguidores'
                    : followDialogTab === 'following'
                    ? 'Siguiendo'
                    : 'Amigos mutuos'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFollowDialogTab(null)}
                aria-label="Cerrar"
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {followErr && (
              <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                {followErr}
              </p>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {followListUids.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Aún no hay atletas en esta lista.
                </p>
              ) : (
                followListUids.map((uid) => {
                  const p = profileMap.get(uid);
                  const display = p?.displayName || 'Atleta Alba';
                  const username = p?.username || 'atleta';
                  const isMe = uid === currentProfile.uid;
                  const iFollow = socialGraph.myFollowingSet.has(uid);
                  return (
                    <div
                      key={uid}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setFollowDialogTab(null);
                          onOpenUserProfile(uid);
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left group"
                      >
                        <SocialAvatar src={p?.photoUrl} name={display} sizeClass="w-10 h-10" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#111315] dark:text-white inline-flex items-center gap-1 truncate group-hover:underline">
                            <span className="truncate">{display}</span>
                            <VerifiedBadge verified={p?.isVerifiedPro} isCoach={p?.isCoach} />
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            @{username}
                          </p>
                        </div>
                      </button>

                      {!isMe && (
                        <button
                          type="button"
                          disabled={followBusyUid === uid}
                          onClick={() => void handleToggleFollow(uid, iFollow)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 ${
                            iFollow
                              ? 'border border-black/[0.12] dark:border-white/[0.12]'
                              : 'bg-[#F04E23] text-white'
                          }`}
                        >
                          {iFollow ? 'Siguiendo' : 'Seguir'}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Post Detail Modal */}
      {selectedPostDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalle de publicación"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedPostDetail(null)}
                aria-label="Cerrar publicación"
                className="min-h-[38px] px-3 rounded-xl bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-white/25"
              >
                <X className="w-4 h-4" />
                Cerrar
              </button>
            </div>
            <SocialPostCard
              post={posts.find((p) => p.id === selectedPostDetail.id) || selectedPostDetail}
              currentUser={currentProfile}
              isAdmin={isAdmin}
              myAuthorTier={myAuthorTier}
              isCurrentVerified={isCurrentVerified}
              myReaction={myReactions.get(selectedPostDetail.id) || null}
              reacting={reactingPostId === selectedPostDetail.id}
              defaultExpandedComments
              blockedUidSet={blockedUidSet}
              onBlockUser={onBlockUser}
              onReact={onReactToPost}
              onDelete={(pid) => {
                onDeletePost(pid);
                setSelectedPostDetail(null);
              }}
              onOpenUserProfile={(uid) => {
                setSelectedPostDetail(null);
                onOpenUserProfile(uid);
              }}
              onShareToChat={
                onShareToChat
                  ? (text) => {
                      setSelectedPostDetail(null);
                      onShareToChat(text);
                    }
                  : undefined
              }
            />
          </div>
        </div>
      )}

      {/* Highlight Viewer Modal */}
      {activeHighlightViewer && (() => {
        const hl =
          highlights.find((h) => h.id === activeHighlightViewer.highlight.id) ||
          activeHighlightViewer.highlight;
        const item = hl.items[activeHighlightViewer.itemIdx] || hl.items[0];
        if (!item) return null;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Historia destacada ${hl.title}`}
            className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-2 sm:p-4"
          >
            <div className="relative w-full max-w-md h-[82vh] max-h-[740px] rounded-3xl overflow-hidden bg-[#111315] text-white flex flex-col border border-white/15">
              <div className="absolute top-3 left-3 right-3 z-20 flex gap-1">
                {hl.items.map((it, idx) => (
                  <div key={it.id} className="flex-1 h-1 rounded-full bg-white/25">
                    <div
                      className={`h-full rounded-full bg-white ${
                        idx <= activeHighlightViewer.itemIdx ? 'w-full' : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>

              <div className="relative z-20 pt-7 px-4 pb-3 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{hl.title}</p>
                  <p className="text-xs text-zinc-300">
                    Historia destacada · @{viewedProfile.username}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {isOwnProfile && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteUserHighlight(currentProfile.uid, hl.id);
                          setActiveHighlightViewer(null);
                        } catch (err) {
                          setFollowErr(
                            err instanceof Error
                              ? err.message
                              : 'No se pudo eliminar la historia destacada.'
                          );
                        }
                      }}
                      aria-label="Eliminar destacada"
                      className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-red-600/80 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveHighlightViewer(null)}
                    aria-label="Cerrar"
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-white/25 flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="relative flex-1 flex items-center justify-center overflow-hidden">
                {item.mediaType === 'image' && item.mediaUrl ? (
                  <img
                  decoding="async"
                  loading="lazy"
                    src={resolveMediaSrc(item.mediaUrl)}
                    alt={item.caption || hl.title}
                    className="w-full h-full object-contain bg-black"
                  />
                ) : item.mediaType === 'video' && item.mediaUrl ? (
                  <video
                    key={item.id}
                    src={resolveMediaSrc(item.mediaUrl)}
                    controls
                    autoPlay
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <div
                    className={`w-full h-full flex items-center justify-center p-8 text-center ${getStoryGradientClass(
                      item.bgGradient
                    )}`}
                  >
                    <p className="font-display text-2xl font-extrabold text-white">
                      {item.caption}
                    </p>
                  </div>
                )}

                {activeHighlightViewer.itemIdx > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveHighlightViewer((prev) =>
                        prev ? { ...prev, itemIdx: prev.itemIdx - 1 } : null
                      )
                    }
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 flex items-center justify-center"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}
                {activeHighlightViewer.itemIdx + 1 < hl.items.length && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveHighlightViewer((prev) =>
                        prev ? { ...prev, itemIdx: prev.itemIdx + 1 } : null
                      )
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 flex items-center justify-center"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>

              {item.mediaType !== 'text' && item.caption && (
                <div className="px-5 py-4 bg-black/80 text-center text-sm text-white">
                  {item.caption}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Create Highlight Modal */}
      {createHighlightOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Nueva historia destacada"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <form
            onSubmit={handleCreateHighlight}
            className={`w-full max-w-md ${ALBA_CLASSES.surfaceCard} p-5 sm:p-6 space-y-4`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#111315] dark:text-white">
                Crear historia destacada
              </h3>
              <button
                type="button"
                onClick={() => setCreateHighlightOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-zinc-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              type="text"
              required
              maxLength={SCHEMA_BOUNDS.MAX_HIGHLIGHT_TITLE}
              value={highlightTitleInput}
              onChange={(e) => setHighlightTitleInput(e.target.value)}
              placeholder="Nombre (ej. Récords, Progreso, Torneos)"
              className="w-full min-h-[42px] rounded-xl border border-black/[0.12] dark:border-white/[0.12] bg-[#F4F4F2] dark:bg-[#0A0C0F] px-3 text-sm"
            />

            <label className="block w-full rounded-2xl border-2 border-dashed border-black/[0.15] dark:border-white/[0.15] p-4 text-center cursor-pointer hover:border-[#F04E23]">
              <Camera className="w-5 h-5 mx-auto text-[#F04E23] mb-1" />
              <span className="text-xs font-semibold">
                {processingUpload
                  ? 'Procesando imagen...'
                  : highlightMediaUrl
                  ? 'Foto lista (toca para cambiar)'
                  : 'Opcional: sube una foto destacada'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleUploadImage(e, 'highlight')}
                className="sr-only"
              />
            </label>

            {!highlightMediaUrl && (
              <div className="flex items-center gap-2">
                {STORY_GRADIENTS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setHighlightGradient(g.id)}
                    aria-label={g.label}
                    className={`w-7 h-7 rounded-full ${g.className} ${
                      highlightGradient === g.id ? 'ring-2 ring-offset-2 ring-[#F04E23]' : ''
                    }`}
                  />
                ))}
              </div>
            )}

            <textarea
              rows={2}
              maxLength={SCHEMA_BOUNDS.MAX_STORY_CAPTION}
              value={highlightCaption}
              onChange={(e) => setHighlightCaption(e.target.value)}
              placeholder="Descripción o mensaje de esta historia destacada..."
              className="w-full rounded-xl border border-black/[0.12] dark:border-white/[0.12] bg-[#F4F4F2] dark:bg-[#0A0C0F] px-3 py-2 text-xs sm:text-sm"
            />

            {highlightError && (
              <p className="text-xs font-semibold text-red-500">{highlightError}</p>
            )}

            <button
              type="submit"
              disabled={highlightSaving || processingUpload}
              className="w-full min-h-[44px] rounded-xl bg-[#F04E23] text-white text-xs sm:text-sm font-semibold hover:bg-[#D94017] disabled:opacity-50"
            >
              {highlightSaving ? 'Guardando...' : 'Publicar en perfil'}
            </button>
          </form>
        </div>
      )}

      {/* Optional 2FA Verification Before Sensitive Progress Export */}
      {pendingSensitiveAction && (
        <Suspense fallback={null}>
          <MfaChallengeModal
            uid={currentProfile.uid}
            mfaConfig={mfaConfig}
            title="Confirma tu identidad para exportar tus datos"
            subtitle="Tu cuenta tiene la verificación 2FA activada para exportar respaldos de cuenta."
            onCancel={() => setPendingSensitiveAction(null)}
            onVerified={() => {
              const action = pendingSensitiveAction;
              setPendingSensitiveAction(null);
              if (action === 'export_csv') {
                void executeProgressExport('csv');
              } else if (action === 'export_json') {
                void executeProgressExport('json');
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
