import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  Bookmark,
  Check,
  Crown,
  Film,
  Hash,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CommunitySectionTab } from '../app/lazyViews';
import { ALBA_CLASSES } from '../design/tokens';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import { Button, Card, ScreenHeader, SectionSkeleton } from './ui';
import {
  canAccessCommunity,
  createCommunityPost,
  deleteCommunityPost,
  getEffectiveTier,
  resolveCommunityAuthorTier,
  toggleFollowUser,
  togglePinCommunityPost,
} from '../services/gymService';
import {
  ADMIN_EMAIL,
  AttendanceLog,
  BlockedUserRecord,
  COMMUNITY_BOUNDS,
  CommunityCategory,
  CommunityPost,
  CommunityStudy,
  LiftLog,
  MonetizationSettings,
  PostMediaType,
  PublicProfile,
  ReactionKind,
  SCHEMA_BOUNDS,
  StoryHighlight,
  UserAppPreferences,
  UserFollow,
  UserProfile,
  UserStory,
  VideoFormat,
} from '../types';
import { calculateCurrentStreak, GOAL_LABELS } from '../utils/fitnessUtils';
import { filterByHiddenWords } from '../utils/i18n';
import {
  compressImageFile,
  prepareVideoUpload,
  resolveMediaSrc,
} from '../utils/mediaUtils';
import {
  rankCommunityFeed,
  type SocialFeedSortMode,
} from '../utils/socialFeedRanking';
import { CATEGORY_LABELS, SocialPostCard } from './SocialPostCard';
import { StoriesBarAndViewer } from './StoriesBarAndViewer';
import { SocialAvatar, VerifiedBadge } from './VerifiedBadge';
import { AthleticCommunityHub } from './social/AthleticCommunityHub';
import { CommunityStatusBanner } from './social/CommunityStatusBanner';

const ScienceStudiesSection = lazy(() =>
  import('./ScienceStudiesSection').then((m) => ({
    default: m.ScienceStudiesSection,
  }))
);

const TEEN_SAFE_BLOCK_WORDS = ['esteroide', 'anabol', 'doping', 'ciclo quimico', 'alcohol'];

interface CommunityViewProps {
  userEmail: string;
  profile: UserProfile;
  logs: AttendanceLog[];
  liftLogs?: LiftLog[];
  settings: MonetizationSettings;
  adFreeActive?: boolean;
  userAppPrefs?: UserAppPreferences;
  onUpdateAppPrefs?: (patch: Partial<UserAppPreferences>) => Promise<unknown>;
  allPublicProfiles: PublicProfile[];
  follows: UserFollow[];
  stories: UserStory[];
  myHighlights: StoryHighlight[];
  posts: CommunityPost[];
  loadingPosts: boolean;
  myReactions: Map<string, ReactionKind>;
  reactingPostId: string | null;
  prefillPostContent?: string;
  onClearPrefill?: () => void;
  blockedUsers: BlockedUserRecord[];
  onBlockUser: (target: { uid: string; displayName?: string; username?: string }) => Promise<void>;
  onUnblockUser: (blockedUid: string) => Promise<void>;
  onReactToPost: (postId: string, nextReaction: ReactionKind) => void;
  activeSection?: CommunitySectionTab;
  onSectionChange?: (section: CommunitySectionTab) => void;
  refreshSignal?: number;
  openComposerSignal?: number;
  onRefreshFeed?: () => Promise<number | void>;
  isRefreshingFeed?: boolean;
  onOpenMembership: (initialTab: 'qr' | 'pro') => void;
  onOpenUserProfile: (uid: string) => void;
  onOpenChatWithUser: (uid: string) => void;
  onShareToChat?: (prefillText: string) => void;
}

type FeedScopeFilter = 'all' | 'following' | 'friends' | 'saved';

const ALLOWED_POST_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function getHiddenPostsStorageKey(uid: string): string {
  return `alba_hidden_posts_${uid || 'local'}`;
}

function readHiddenPostIds(uid: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getHiddenPostsStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface SportGroupDefinition {
  id: string;
  name: string;
  disciplineKey: string;
  description: string;
  tag: string;
}

const SPORT_GROUPS: readonly SportGroupDefinition[] = [
  {
    id: 'grp-hypertrophy',
    name: 'Hipertrofia y Estética',
    disciplineKey: 'hipertrofia',
    description: 'Volumen efectivo, técnica de aislamiento y progresión de cargas.',
    tag: '#hipertrofia',
  },
  {
    id: 'grp-calisthenics',
    name: 'Calistenia y Skills',
    disciplineKey: 'calistenia',
    description: 'Planche, Front Lever, Muscle Up, Handstand y fuerza corporal.',
    tag: '#calistenia',
  },
  {
    id: 'grp-strength',
    name: 'Fuerza y Powerlifting',
    disciplineKey: 'fuerza',
    description: 'Sentadilla, banca, peso muerto, RPE y ciclos de fuerza máxima.',
    tag: '#fuerza',
  },
  {
    id: 'grp-gymnastics',
    name: 'Gimnasia y Anillas',
    disciplineKey: 'gimnasia',
    description: 'Control escapular, anillas, preparación articular y movilidad.',
    tag: '#anillas',
  },
  {
    id: 'grp-endurance',
    name: 'Resistencia y Running',
    disciplineKey: 'resistencia',
    description: 'Zona 2, intervalos VO2 máx., carrera y acondicionamiento híbrido.',
    tag: '#resistencia',
  },
];

function readJoinedGroups(uid: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`alba_social_groups_${uid || 'local'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  userEmail,
  profile,
  logs,
  liftLogs = [],
  settings,
  adFreeActive = false,
  userAppPrefs,
  onUpdateAppPrefs,
  allPublicProfiles,
  follows,
  stories,
  myHighlights,
  posts,
  loadingPosts,
  myReactions,
  reactingPostId,
  prefillPostContent,
  onClearPrefill,
  blockedUsers,
  onBlockUser,
  onUnblockUser,
  onReactToPost,
  activeSection,
  onSectionChange,
  refreshSignal = 0,
  openComposerSignal = 0,
  onRefreshFeed,
  isRefreshingFeed = false,
  onOpenMembership,
  onOpenUserProfile,
  onOpenChatWithUser,
  onShareToChat,
}) => {
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const hasProEliteAccess = canAccessCommunity(profile, userEmail);
  const effectiveTier = getEffectiveTier(profile);
  const myAuthorTier = resolveCommunityAuthorTier(profile, userEmail);
  const isCurrentVerified =
    isAdmin || effectiveTier === 'pro' || effectiveTier === 'elite';

  const isOnline = useOnlineStatus();
  const reducedMotion = useReducedMotionPreference();
  const [internalSection, setInternalSection] =
    useState<CommunitySectionTab>(activeSection ?? 'wall');
  const communitySection = activeSection ?? internalSection;
  const setCommunitySection = (nextSection: CommunitySectionTab) => {
    setInternalSection(nextSection);
    onSectionChange?.(nextSection);
  };
  const [filterCategory, setFilterCategory] = useState<'all' | CommunityCategory>('all');
  const [feedScope, setFeedScope] = useState<FeedScopeFilter>('all');
  const [feedSortMode, setFeedSortMode] = useState<SocialFeedSortMode>('for_you');
  const [hiddenPostIdsList, setHiddenPostIdsList] = useState<string[]>(() =>
    readHiddenPostIds(profile.uid)
  );
  const [lastHiddenPost, setLastHiddenPost] = useState<{ id: string; authorName: string } | null>(
    null
  );
  const [videoSubFilter, setVideoSubFilter] = useState<'all' | VideoFormat>('all');
  const [activeVideoPostId, setActiveVideoPostId] = useState<string | null>(null);
  const [visibleFeedLimit, setVisibleFeedLimit] = useState(20);
  const [visibleAthletesLimit, setVisibleAthletesLimit] = useState(20);

  useEffect(() => {
    if (activeSection) {
      setInternalSection(activeSection);
    }
  }, [activeSection]);

  useEffect(() => {
    setHiddenPostIdsList(readHiddenPostIds(profile.uid));
    setLastHiddenPost(null);
  }, [profile.uid]);

  // Post Composer state (compact by default, expands when user interacts or prefill arrives)
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [joinedGroupIds, setJoinedGroupIds] = useState<string[]>(() =>
    readJoinedGroups(profile.uid)
  );
  const [activeGroupDiscipline, setActiveGroupDiscipline] = useState<string>('all');
  const [category, setCategory] = useState<CommunityCategory>('entrenamiento');
  const [content, setContent] = useState('');
  const [postMediaType, setPostMediaType] = useState<PostMediaType>('none');
  const [postMediaUrl, setPostMediaUrl] = useState('');
  const [videoFormatInput, setVideoFormatInput] = useState<VideoFormat>('short');
  const [videoLinkInput, setVideoLinkInput] = useState('');
  const [processingMedia, setProcessingMedia] = useState(false);
  const [postTrap, setPostTrap] = useState('');
  const [attachSummary, setAttachSummary] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [postError, setPostError] = useState('');
  const [actionError, setActionError] = useState('');

  // Explore Athletes & Topics state
  const [athleteSearch, setAthleteSearch] = useState('');
  const [selectedExploreTopic, setSelectedExploreTopic] = useState('');
  const [athleteFilter, setAthleteFilter] = useState<'all' | 'friends' | 'verified'>('all');
  const [followBusyUid, setFollowBusyUid] = useState<string | null>(null);
  const [showBlockedPanel, setShowBlockedPanel] = useState(false);
  const [unblockingUid, setUnblockingUid] = useState<string | null>(null);

  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const lastPostAtRef = useRef(0);

  const toggleJoinSportGroup = (groupId: string) => {
    setJoinedGroupIds((prev) => {
      const next = prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            `alba_social_groups_${profile.uid || 'local'}`,
            JSON.stringify(next)
          );
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  useEffect(() => {
    setJoinedGroupIds(readJoinedGroups(profile.uid));
  }, [profile.uid]);

  useEffect(() => {
    if (prefillPostContent) {
      setCommunitySection('wall');
      setCategory('logro');
      setContent(prefillPostContent.slice(0, COMMUNITY_BOUNDS.MAX_POST_CONTENT));
      setComposerExpanded(true);
      onClearPrefill?.();
      requestAnimationFrame(() => {
        composerTextareaRef.current?.focus();
        composerTextareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }, [prefillPostContent, onClearPrefill]);

  useEffect(() => {
    if (openComposerSignal > 0) {
      setCommunitySection('wall');
      setComposerExpanded(true);
      requestAnimationFrame(() => {
        composerTextareaRef.current?.focus();
        composerTextareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }, [openComposerSignal]);

  const currentStreak = useMemo(
    () =>
      calculateCurrentStreak(logs, {
        protectedDateKeys: userAppPrefs?.streakProtectedDateKeys,
        restDayCodes: userAppPrefs?.restDayCodes,
      }),
    [logs, userAppPrefs?.streakProtectedDateKeys, userAppPrefs?.restDayCodes]
  );
  const latestRoutineTitle = logs[0]?.routineName || '';
  const priceLabel = (
    settings.proPriceUsd || SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD
  ).toFixed(2);

  const myFollowingSet = useMemo(
    () => new Set(follows.filter((f) => f.followerId === profile.uid).map((f) => f.targetId)),
    [follows, profile.uid]
  );

  const mutualFriendSet = useMemo(() => {
    const followersOfMe = new Set(
      follows.filter((f) => f.targetId === profile.uid).map((f) => f.followerId)
    );
    const mutual = new Set<string>();
    myFollowingSet.forEach((uid) => {
      if (followersOfMe.has(uid)) mutual.add(uid);
    });
    return mutual;
  }, [follows, myFollowingSet, profile.uid]);

  const blockedUidSet = useMemo(() => {
    const merged = new Set(blockedUsers.map((b) => b.blockedId));
    for (const r of userAppPrefs?.restrictedUserIds || []) {
      if (r) merged.add(r);
    }
    return merged;
  }, [blockedUsers, userAppPrefs?.restrictedUserIds]);

  const savedPostIdSet = useMemo(
    () => new Set(userAppPrefs?.savedPostIds || []),
    [userAppPrefs?.savedPostIds]
  );

  const visibleStories = useMemo(
    () => stories.filter((s) => !blockedUidSet.has(s.authorId)),
    [stories, blockedUidSet]
  );

  const hiddenPostIdSet = useMemo(() => new Set(hiddenPostIdsList), [hiddenPostIdsList]);

  const preferredSignals = useMemo(() => {
    const categories = new Set<CommunityCategory>();
    const authors = new Set<string>();
    for (const p of posts) {
      if (myReactions.get(p.id) === 'like') {
        categories.add(p.category);
        if (p.authorId && p.authorId !== profile.uid) {
          authors.add(p.authorId);
        }
      }
    }
    for (const topic of userAppPrefs?.interestTopics || []) {
      const lower = topic.toLowerCase();
      if (lower.includes('entreno') || lower.includes('hipertrofia') || lower.includes('fuerza')) {
        categories.add('entrenamiento');
      } else if (lower.includes('logro')) {
        categories.add('logro');
      } else if (lower.includes('pregunta')) {
        categories.add('pregunta');
      }
    }
    return {
      preferredCategories: Array.from(categories),
      preferredAuthorIds: authors,
    };
  }, [posts, myReactions, profile.uid, userAppPrefs?.interestTopics]);

  const safeFilteredRawPosts = useMemo(() => {
    const words = [
      ...(userAppPrefs?.hiddenWords || []),
      ...(userAppPrefs?.teenSafeMode ? TEEN_SAFE_BLOCK_WORDS : []),
    ];
    const tags = userAppPrefs?.mutedTags || [];
    return filterByHiddenWords(
      posts,
      (p) => `${p.content} ${p.workoutSummary || ''} ${p.authorName}`,
      words,
      tags
    );
  }, [posts, userAppPrefs?.hiddenWords, userAppPrefs?.mutedTags, userAppPrefs?.teenSafeMode]);

  const joinedDisciplineKeys = useMemo(
    () =>
      SPORT_GROUPS.filter((g) => joinedGroupIds.includes(g.id)).map((g) => g.disciplineKey),
    [joinedGroupIds]
  );

  const visiblePosts = useMemo(
    () =>
      rankCommunityFeed({
        posts: safeFilteredRawPosts,
        currentUserId: profile.uid,
        followingSet: myFollowingSet,
        mutualFriendSet,
        hiddenPostIds: hiddenPostIdSet,
        mutedAuthorIds: blockedUidSet,
        userReactions: myReactions,
        userGoal: profile.goal,
        preferredCategories: preferredSignals.preferredCategories,
        preferredAuthorIds: preferredSignals.preferredAuthorIds,
        savedPostIds: savedPostIdSet,
        userDisciplines: joinedDisciplineKeys,
        mode: feedSortMode,
      }),
    [
      safeFilteredRawPosts,
      profile.uid,
      profile.goal,
      myFollowingSet,
      mutualFriendSet,
      hiddenPostIdSet,
      blockedUidSet,
      myReactions,
      preferredSignals,
      savedPostIdSet,
      joinedDisciplineKeys,
      feedSortMode,
    ]
  );

  const filteredPosts = useMemo(() => {
    let base =
      communitySection === 'videos'
        ? visiblePosts.filter((p) => p.mediaType === 'video')
        : visiblePosts;
    if (communitySection === 'videos' && videoSubFilter !== 'all') {
      base = base.filter((p) => (p.videoFormat || 'long') === videoSubFilter);
    }
    if (feedScope === 'following') {
      base = base.filter(
        (p) => p.authorId === profile.uid || myFollowingSet.has(p.authorId)
      );
    } else if (feedScope === 'friends') {
      base = base.filter(
        (p) => p.authorId === profile.uid || mutualFriendSet.has(p.authorId)
      );
    } else if (feedScope === 'saved') {
      base = base.filter((p) => savedPostIdSet.has(p.id));
    }
    if (activeGroupDiscipline !== 'all') {
      const needle = activeGroupDiscipline.toLowerCase();
      base = base.filter((p) =>
        `${p.content} ${p.workoutSummary || ''}`.toLowerCase().includes(needle)
      );
    }
    if (filterCategory === 'all') return base;
    return base.filter((p) => p.category === filterCategory);
  }, [
    visiblePosts,
    communitySection,
    videoSubFilter,
    feedScope,
    activeGroupDiscipline,
    filterCategory,
    profile.uid,
    myFollowingSet,
    mutualFriendSet,
    savedPostIdSet,
  ]);

  useEffect(() => {
    setVisibleFeedLimit(15);
  }, [communitySection, feedScope, filterCategory, activeGroupDiscipline]);

  const paginatedPosts = useMemo(
    () => filteredPosts.slice(0, visibleFeedLimit),
    [filteredPosts, visibleFeedLimit]
  );

  const persistHiddenPosts = (next: string[]) => {
    setHiddenPostIdsList(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(getHiddenPostsStorageKey(profile.uid), JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
  };

  const handleHidePost = (post: CommunityPost) => {
    const next = Array.from(new Set([post.id, ...hiddenPostIdsList])).slice(0, 200);
    persistHiddenPosts(next);
    setLastHiddenPost({ id: post.id, authorName: post.authorName });
  };

  const handleUndoHidePost = (postId: string) => {
    persistHiddenPosts(hiddenPostIdsList.filter((id) => id !== postId));
    setLastHiddenPost(null);
  };

  const handleToggleSavePost = (postId: string) => {
    if (!onUpdateAppPrefs) return;
    const current = userAppPrefs?.savedPostIds || [];
    const next = current.includes(postId)
      ? current.filter((id) => id !== postId)
      : [postId, ...current].slice(0, 200);
    void onUpdateAppPrefs({ savedPostIds: next });
  };

  const handleMarkInterested = (post: CommunityPost) => {
    if (!onUpdateAppPrefs) return;
    const tagMatch = post.content.match(/#[a-zA-Z0-9_áéíóúñÁÉÍÓÚÑ]+/);
    const topic = (tagMatch ? tagMatch[0] : CATEGORY_LABELS[post.category]).slice(0, 32);
    const current = userAppPrefs?.interestTopics || [];
    if (!current.includes(topic)) {
      void onUpdateAppPrefs({
        interestTopics: [topic, ...current].slice(0, 20),
      });
    }
  };

  const trendingHashtags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of visiblePosts) {
      const matches = p.content.match(/#[a-zA-Z0-9_áéíóúñÁÉÍÓÚÑ]{2,24}/g) || [];
      for (const m of matches) {
        const tag = m.toLowerCase();
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    const merged = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([tag]) => tag);
    for (const t of userAppPrefs?.interestTopics || []) {
      if (!merged.includes(t)) merged.push(t);
    }
    return merged.slice(0, 12);
  }, [visiblePosts, userAppPrefs?.interestTopics]);

  const exploreMatchingPosts = useMemo(() => {
    const term = (selectedExploreTopic || athleteSearch).trim().toLowerCase();
    if (!term || term.length < 2) return [];
    return visiblePosts
      .filter(
        (p) =>
          p.content.toLowerCase().includes(term) ||
          CATEGORY_LABELS[p.category].toLowerCase().includes(term)
      )
      .slice(0, 12);
  }, [visiblePosts, selectedExploreTopic, athleteSearch]);

  const videoPostsCount = useMemo(
    () => visiblePosts.filter((p) => p.mediaType === 'video').length,
    [visiblePosts]
  );

  const shortClipsCount = useMemo(
    () =>
      visiblePosts.filter(
        (p) => p.mediaType === 'video' && p.videoFormat === 'short'
      ).length,
    [visiblePosts]
  );

  const longVideosCount = useMemo(
    () =>
      visiblePosts.filter(
        (p) => p.mediaType === 'video' && p.videoFormat !== 'short'
      ).length,
    [visiblePosts]
  );

  const totalReactions = useMemo(
    () =>
      visiblePosts.reduce(
        (acc, p) => acc + (p.likesCount || 0) + (p.dislikesCount || 0),
        0
      ),
    [visiblePosts]
  );

  const filteredAthletes = useMemo(() => {
    const q = athleteSearch.trim().toLowerCase();
    return allPublicProfiles
      .filter((p) => p.uid !== profile.uid && !blockedUidSet.has(p.uid))
      .filter((p) => {
        if (athleteFilter === 'friends') return mutualFriendSet.has(p.uid);
        if (athleteFilter === 'verified') return p.isVerifiedPro || Boolean(p.isCoach);
        return true;
      })
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q) ||
          p.bio.toLowerCase().includes(q)
        );
      });
  }, [allPublicProfiles, profile.uid, blockedUidSet, athleteFilter, athleteSearch, mutualFriendSet]);

  const paginatedAthletes = useMemo(
    () => filteredAthletes.slice(0, visibleAthletesLimit),
    [filteredAthletes, visibleAthletesLimit]
  );

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!hasProEliteAccess) {
      setPostError('Subir fotos y videos en publicaciones es exclusivo de Alba Fitness Pro y Elite.');
      return;
    }
    if (!file) return;
    if (!ALLOWED_POST_IMAGE_MIMES.has(file.type)) {
      setPostError('Formato no permitido. Sube una imagen PNG, JPG o WebP.');
      return;
    }
    setPostError('');
    setProcessingMedia(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1200,
        maxHeight: 1200,
        maxBytes: 280_000,
      });
      setPostMediaType('image');
      setPostMediaUrl(compressed);
      setVideoLinkInput('');
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleVideoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!hasProEliteAccess) {
      setPostError('Subir fotos y videos en publicaciones es exclusivo de Alba Fitness Pro y Elite.');
      return;
    }
    if (!file) return;
    setPostError('');
    setProcessingMedia(true);
    try {
      const prepared = await prepareVideoUpload(file, 500_000);
      setPostMediaType('video');
      setPostMediaUrl(prepared);
      setVideoLinkInput('');
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'No se pudo procesar el video.');
    } finally {
      setProcessingMedia(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (postTrap.trim() || publishing || processingMedia) return;
    if (!isOnline) {
      setPostError('Estás sin conexión. Conéctate a internet para publicar en la comunidad.');
      return;
    }

    const effectiveMediaType: PostMediaType = !hasProEliteAccess
      ? 'none'
      : communitySection === 'videos' && postMediaType !== 'video'
      ? videoLinkInput.trim()
        ? 'video'
        : postMediaType
      : postMediaType;
    const effectiveMediaUrl = !hasProEliteAccess
      ? ''
      : effectiveMediaType === 'video'
      ? postMediaUrl || videoLinkInput.trim()
      : postMediaUrl;

    if (!hasProEliteAccess && (postMediaUrl || videoLinkInput.trim())) {
      setPostError('Las cuentas Promedio solo publican texto. Pásate a Pro para subir fotos o videos.');
      return;
    }

    if (!content.trim() && effectiveMediaType === 'none') {
      setPostError('Escribe un texto o adjunta una foto/video para publicar.');
      return;
    }

    if (effectiveMediaType === 'video' && !postMediaUrl && videoLinkInput.trim()) {
      try {
        const parsed = new URL(videoLinkInput.trim());
        if (parsed.protocol !== 'https:') {
          setPostError('El enlace del video debe usar protocolo https://.');
          return;
        }
      } catch {
        setPostError('El enlace del video no es una URL https:// válida.');
        return;
      }
    }

    const now = Date.now();
    if (now - lastPostAtRef.current < 4000) {
      setPostError('Espera unos segundos antes de publicar otra entrada.');
      return;
    }

    setPublishing(true);
    setPostError('');
    try {
      const summaryParts: string[] = [];
      if (attachSummary) {
        if (currentStreak > 0) {
          summaryParts.push(`Racha ${currentStreak} ${currentStreak === 1 ? 'día' : 'días'}`);
        }
        if (latestRoutineTitle) {
          summaryParts.push(latestRoutineTitle);
        }
      }

      await createCommunityPost({
        authorId: profile.uid,
        authorName: profile.displayName,
        authorUsername: profile.username,
        authorPhotoUrl: profile.photoUrl,
        authorTier: myAuthorTier,
        authorVerified: isCurrentVerified,
        audience: 'all_members',
        category,
        mediaType: effectiveMediaType,
        mediaUrl: effectiveMediaUrl,
        ...(effectiveMediaType === 'video' ? { videoFormat: videoFormatInput } : {}),
        content,
        workoutSummary: summaryParts.join(' · '),
      });
      lastPostAtRef.current = Date.now();
      setContent('');
      setPostMediaType('none');
      setPostMediaUrl('');
      setVideoLinkInput('');
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'No se pudo publicar tu mensaje.');
    } finally {
      setPublishing(false);
    }
  };

  const handleTogglePin = async (postId: string, nextPinned: boolean) => {
    if (!isOnline) {
      setActionError('Estás sin conexión. Conéctate a internet para fijar o desfijar publicaciones.');
      return;
    }
    setActionError('');
    try {
      await togglePinCommunityPost(postId, nextPinned);
    } catch {
      setActionError('No se pudo actualizar el estado fijado de la publicación.');
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!isOnline) {
      setActionError('Estás sin conexión. Conéctate a internet para eliminar la publicación.');
      return;
    }
    setActionError('');
    try {
      await deleteCommunityPost(postId);
    } catch {
      setActionError('No se pudo eliminar la publicación.');
    }
  };

  const handleToggleFollow = async (targetUid: string, currentlyFollowing: boolean) => {
    if (followBusyUid || targetUid === profile.uid) return;
    if (!isOnline) {
      setActionError('Estás sin conexión. Conéctate a internet para actualizar a quién sigues.');
      return;
    }
    setActionError('');
    setFollowBusyUid(targetUid);
    try {
      await toggleFollowUser(profile.uid, targetUid, currentlyFollowing);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el seguimiento. Intenta nuevamente.'
      );
    } finally {
      setFollowBusyUid(null);
    }
  };

  const handleDiscussStudyInWall = (study: CommunityStudy) => {
    const firstAuthor = study.authors.split(',')[0]?.trim() || study.authors;
    const prefix = `Sobre "${study.title}" (${firstAuthor}, ${study.year}): `;
    setCommunitySection('wall');
    setCategory('pregunta');
    setContent(prefix.slice(0, COMMUNITY_BOUNDS.MAX_POST_CONTENT));
    setComposerExpanded(true);
    requestAnimationFrame(() => {
      composerTextareaRef.current?.focus();
      composerTextareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const compatiblePartners = useMemo(() => {
    return allPublicProfiles
      .filter((a) => a.uid !== profile.uid && !blockedUidSet.has(a.uid))
      .map((a) => {
        let matchScore = 0;
        if (a.goal === profile.goal) matchScore += 3;
        if (a.level === profile.level) matchScore += 2;
        if (mutualFriendSet.has(a.uid)) matchScore += 1;
        return { athlete: a, matchScore };
      })
      .filter((item) => item.matchScore >= 2)
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 4);
  }, [allPublicProfiles, profile.uid, profile.goal, profile.level, blockedUidSet, mutualFriendSet]);

  // Point 8: Stretchy Pull-to-Refresh + Double-Tap Home Refresh + New Posts Pill
  const [pullDistance, setPullDistance] = useState(0);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [refreshStatusMessage, setRefreshStatusMessage] = useState('');
  const [newPostIds, setNewPostIds] = useState<string[]>([]);
  const knownPostIdsRef = useRef<Set<string> | null>(null);
  const pullStartYRef = useRef<number | null>(null);
  const pullDistanceRef = useRef<number>(0);
  const lastRefreshSignalRef = useRef<number>(refreshSignal);
  const feedTopRef = useRef<HTMLDivElement | null>(null);

  const refreshingActive = isRefreshingFeed || localRefreshing;
  const PULL_THRESHOLD = 62;
  const MAX_PULL = 112;

  // Detect newly arrived posts compared to initially seen feed
  useEffect(() => {
    if (loadingPosts) return;
    if (knownPostIdsRef.current === null) {
      knownPostIdsRef.current = new Set(posts.map((p) => p.id));
      return;
    }
    const freshIds = posts
      .map((p) => p.id)
      .filter((id) => !knownPostIdsRef.current!.has(id));
    if (freshIds.length > 0) {
      setNewPostIds((prev) => {
        const merged = new Set([...freshIds, ...prev]);
        return Array.from(merged);
      });
      for (const id of freshIds) {
        knownPostIdsRef.current.add(id);
      }
    }
  }, [posts, loadingPosts]);

  const triggerSocialFeedRefresh = useCallback(async () => {
    if (refreshingActive) return;
    setLocalRefreshing(true);
    setRefreshStatusMessage('');
    try {
      const resultCount = await onRefreshFeed?.();
      if (typeof resultCount === 'number' && resultCount > 0) {
        setRefreshStatusMessage(`+${resultCount} nueva${resultCount === 1 ? '' : 's'}`);
      } else {
        setRefreshStatusMessage('Feed actualizado');
      }
    } catch {
      setRefreshStatusMessage('Sin cambios nuevos');
    } finally {
      window.setTimeout(() => {
        setLocalRefreshing(false);
      }, reducedMotion ? 120 : 420);
      window.setTimeout(() => {
        setRefreshStatusMessage('');
      }, 2800);
    }
  }, [onRefreshFeed, refreshingActive, reducedMotion]);

  // Respond to double-tap on Home/Inicio button
  useEffect(() => {
    if (refreshSignal === lastRefreshSignalRef.current) return;
    lastRefreshSignalRef.current = refreshSignal;
    setCommunitySection('wall');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
      } catch {
        // jsdom / non-scrolling test env
      }
    }
    void triggerSocialFeedRefresh();
  }, [refreshSignal, reducedMotion, triggerSocialFeedRefresh]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshingActive) return;
    const scrollTop = typeof window !== 'undefined' ? window.scrollY : 0;
    if (scrollTop > 4) return;
    pullStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pullStartYRef.current === null || refreshingActive) return;
    const currentY = e.touches[0]?.clientY ?? pullStartYRef.current;
    const rawDelta = currentY - pullStartYRef.current;
    if (rawDelta <= 0) {
      pullDistanceRef.current = 0;
      setPullDistance(0);
      return;
    }
    // Rubber-band elastic damping
    const elastic = Math.min(MAX_PULL, Math.round(Math.pow(rawDelta, 0.82) * 1.15));
    pullDistanceRef.current = elastic;
    setPullDistance(elastic);
  };

  const handleTouchEnd = () => {
    if (pullStartYRef.current === null) return;
    const finalPull = pullDistanceRef.current;
    pullStartYRef.current = null;
    pullDistanceRef.current = 0;
    setPullDistance(0);
    if (finalPull >= PULL_THRESHOLD) {
      void triggerSocialFeedRefresh();
    }
  };

  const handleAcknowledgeNewPosts = () => {
    setNewPostIds([]);
    setVisibleFeedLimit(20);
    feedTopRef.current?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  };

  const pullProgress = Math.min(1, pullDistance / PULL_THRESHOLD);
  const newPostIdSet = useMemo(() => new Set(newPostIds), [newPostIds]);

  return (
    <div
      ref={feedTopRef}
      data-testid="community-pull-container"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="alba-view-enter space-y-5 relative"
    >
      <CommunityStatusBanner isOnline={isOnline} />
      {/* Stretchy Pull-to-Refresh Indicator (Point 8) */}
      <AnimatePresence>
        {(pullDistance > 6 || refreshingActive || refreshStatusMessage) && (
          <motion.div
            key="stretchy-pull-bar"
            data-testid="stretchy-pull-indicator"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, height: 0, scaleY: 0.7 }}
            animate={{
              opacity: 1,
              height: refreshingActive ? 54 : Math.max(40, Math.min(82, pullDistance * 0.75 + 24)),
              scaleY: refreshingActive ? 1 : 0.92 + pullProgress * 0.24,
              scaleX: refreshingActive ? 1 : 1.06 - pullProgress * 0.12,
            }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0, scaleY: 0.7 }}
            transition={
              reducedMotion
                ? { duration: 0.1 }
                : { type: 'spring', stiffness: 420, damping: 26, mass: 0.7 }
            }
            className="flex items-center justify-center overflow-hidden origin-top"
            aria-live="polite"
          >
            <div
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--alba-surface)] text-[var(--alba-ink)] border border-[#F04E23]/40 shadow-[0_8px_24px_rgba(240,78,35,0.18)]"
              style={{
                transform:
                  !reducedMotion && pullDistance > 0 && !refreshingActive
                    ? `scaleX(${(1 - pullProgress * 0.14).toFixed(3)}) scaleY(${(1 + pullProgress * 0.28).toFixed(3)})`
                    : undefined,
              }}
            >
              {refreshingActive ? (
                <RefreshCw className="w-3.5 h-3.5 text-[#F04E23] animate-spin" />
              ) : (
                <ArrowDown
                  className="w-3.5 h-3.5 text-[#F04E23] transition-transform"
                  style={{
                    transform: pullProgress >= 1 ? 'rotate(180deg)' : `rotate(${Math.round(pullProgress * 140)}deg)`,
                  }}
                />
              )}
              <span className="text-xs font-bold tracking-tight">
                {refreshingActive
                  ? 'Buscando nuevas publicaciones...'
                  : refreshStatusMessage
                  ? refreshStatusMessage
                  : pullProgress >= 1
                  ? 'Suelta para actualizar'
                  : 'Desliza para actualizar'}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Posts Pill Banner (Point 8) */}
      <AnimatePresence>
        {newPostIds.length > 0 && (
          <div className="sticky top-16 z-20 flex justify-center pointer-events-none">
            <motion.button
              type="button"
              data-testid="new-posts-pill"
              onClick={handleAcknowledgeNewPosts}
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -18, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.9 }}
              transition={
                reducedMotion
                  ? { duration: 0.1 }
                  : { type: 'spring', stiffness: 460, damping: 28 }
              }
              className="pointer-events-auto min-h-[40px] px-4 rounded-full bg-[#F04E23] text-white text-xs font-extrabold shadow-[0_12px_28px_rgba(240,78,35,0.38)] border border-white/20 inline-flex items-center gap-2 hover:bg-[#D94017] active:scale-[0.97]"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                {newPostIds.length === 1
                  ? '1 nueva publicación disponible'
                  : `${newPostIds.length} nuevas publicaciones`}
              </span>
            </motion.button>
          </div>
        )}
      </AnimatePresence>
      <ScreenHeader
        testId="community-screen-header"
        compact
        title={
          communitySection === 'videos'
            ? 'Videos'
            : communitySection === 'explore'
            ? 'Explorar'
            : communitySection === 'studies'
            ? 'Ciencia'
            : 'Comunidad'
        }
        subtitle="Historias, publicaciones, grupos y retos de atletas."
      />

      {/* 24h Ephemeral Stories Bar — Opens directly below the Alba Fitness / Alba Social switcher */}
      {communitySection === 'wall' && (
        <StoriesBarAndViewer
          currentUser={profile}
          isCurrentVerified={isCurrentVerified}
          stories={visibleStories}
          myHighlights={myHighlights}
          canUploadMedia={hasProEliteAccess}
          userAppPrefs={userAppPrefs}
          onUpdateAppPrefs={onUpdateAppPrefs}
          onOpenMembership={onOpenMembership}
          onOpenUserProfile={onOpenUserProfile}
        />
      )}

      {/* SECTION: Scientific Studies (Pro / Elite / Coach gated) */}
      {communitySection === 'studies' &&
        (hasProEliteAccess ? (
          <Suspense
            fallback={<SectionSkeleton variant="card" label="Cargando biblioteca científica" />}
          >
            <ScienceStudiesSection
              isAdmin={isAdmin}
              onDiscussStudyInWall={handleDiscussStudyInWall}
            />
          </Suspense>
        ) : (
          <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F04E23]/12 text-[#F04E23] flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-2">
              <h2 className="font-display text-xl font-bold text-[var(--alba-ink)]">
                Estudios científicos · Exclusivo Pro y Elite
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Accede a publicaciones científicas revisadas por pares sobre hipertrofia, fuerza, nutrición y recuperación, además de obtener tu insignia verificada ✓.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onOpenMembership('qr')}
                className="min-h-[44px] px-4 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <QrCode className="w-4 h-4" />
                Escanear QR Elite
              </button>
              <button
                type="button"
                onClick={() => onOpenMembership('pro')}
                className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017]"
              >
                <Sparkles className="w-4 h-4" />
                Activar Pro · ${priceLabel}/mes
              </button>
            </div>
          </section>
        ))}

      {/* SECTION: Descubrir — Real Firestore Athletic Community + Sport Groups, Partners & Athletes */}
      {communitySection === 'explore' && (
        <div className="space-y-5">
          <AthleticCommunityHub
            profile={profile}
            logs={logs}
            liftLogs={liftLogs}
            onOpenUserProfile={onOpenUserProfile}
            onOpenChatWithUser={onOpenChatWithUser}
          />

          {/* Sport Groups by Discipline */}
          <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--alba-ink)] inline-flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#F04E23]" />
                  Grupos deportivos por disciplina
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Únete a tus disciplinas para priorizar conversaciones útiles y encontrar compañeros compatibles.
                </p>
              </div>
            </div>

            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {SPORT_GROUPS.map((group) => {
                const joined = joinedGroupIds.includes(group.id);
                return (
                  <div
                    key={group.id}
                    className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-[var(--alba-ink)]">
                        {group.name}{' '}
                        <span className="text-xs font-mono-num font-normal text-[#F04E23]">
                          {group.tag}
                        </span>
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {group.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveGroupDiscipline(group.disciplineKey);
                          setCommunitySection('wall');
                        }}
                        className="min-h-[36px] px-3 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors"
                      >
                        Ver muro
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleJoinSportGroup(group.id)}
                        className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                          joined
                            ? 'bg-[#0F1115] dark:bg-white text-white dark:text-[#0F1115]'
                            : 'bg-[#F04E23]/12 text-[#F04E23] hover:bg-[#F04E23] hover:text-white'
                        }`}
                      >
                        {joined ? 'Miembro ✓' : 'Unirme'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Compatible Training Partners */}
          {compatiblePartners.length > 0 && (
            <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--alba-ink)] inline-flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#F04E23]" />
                  Compañeros de entrenamiento compatibles
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Atletas con objetivo ({GOAL_LABELS[profile.goal]}) o nivel similar al tuyo para entrenar y motivarse.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {compatiblePartners.map(({ athlete }) => {
                  const isFollowing = myFollowingSet.has(athlete.uid);
                  return (
                    <div
                      key={`partner-${athlete.uid}`}
                      className="p-3.5 rounded-2xl border border-[var(--alba-hairline)] flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile(athlete.uid)}
                        className="flex items-center gap-3 min-w-0 text-left"
                      >
                        <SocialAvatar
                          src={athlete.photoUrl}
                          name={athlete.displayName}
                          sizeClass="w-10 h-10"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--alba-ink)] truncate">
                            {athlete.displayName}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {GOAL_LABELS[athlete.goal]}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenChatWithUser(athlete.uid)}
                          className="min-h-[36px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                        >
                          Mensaje
                        </button>
                        <button
                          type="button"
                          disabled={followBusyUid === athlete.uid}
                          onClick={() => void handleToggleFollow(athlete.uid, isFollowing)}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold ${
                            isFollowing
                              ? 'bg-[#0F1115]/10 dark:bg-white/10 text-[var(--alba-ink)]'
                              : 'bg-[#F04E23] text-white'
                          }`}
                        >
                          {isFollowing ? 'Siguiendo' : 'Seguir'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                  Descubrir atletas y temas
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Sigues a {myFollowingSet.size} · {mutualFriendSet.size} amigos mutuos
                </p>
              </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)]">
              {(
                [
                  ['all', 'Todos'],
                  ['friends', `Amigos (${mutualFriendSet.size})`],
                  ['verified', 'Verificados'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAthleteFilter(k)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                    athleteFilter === k
                      ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={athleteSearch}
              onChange={(e) => {
                setAthleteSearch(e.target.value);
                if (selectedExploreTopic) setSelectedExploreTopic('');
              }}
              placeholder="Buscar atletas (@usuario) o temas (#pierna, hipertrofia)..."
              className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs sm:text-sm"
            />
          </div>

          {trendingHashtags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1 mr-1">
                <Hash className="w-3 h-3 text-[#F04E23]" />
                Temas:
              </span>
              {trendingHashtags.map((tag) => {
                const active = selectedExploreTopic === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedExploreTopic((prev) => (prev === tag ? '' : tag))}
                    className={`min-h-[30px] px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#F04E23] text-white border-[#F04E23]'
                        : 'bg-[var(--alba-surface-subtle)] border-[var(--alba-hairline)] text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          )}

          {exploreMatchingPosts.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[var(--alba-ink)]">
                  Publicaciones relacionadas ({exploreMatchingPosts.length})
                </p>
                {selectedExploreTopic && (
                  <button
                    type="button"
                    onClick={() => setSelectedExploreTopic('')}
                    className="text-xs font-semibold text-[#F04E23] hover:underline"
                  >
                    Limpiar tema
                  </button>
                )}
              </div>
              <div className="space-y-3">
                {exploreMatchingPosts.map((post) => (
                  <SocialPostCard
                    key={`exp-${post.id}`}
                    post={post}
                    currentUser={profile}
                    isAdmin={isAdmin}
                    myAuthorTier={myAuthorTier}
                    isCurrentVerified={isCurrentVerified}
                    myReaction={myReactions.get(post.id) || null}
                    reacting={reactingPostId === post.id}
                    hideCounts={Boolean(userAppPrefs?.hideLikeAndViewCounts)}
                    isSaved={savedPostIdSet.has(post.id)}
                    onToggleSave={onUpdateAppPrefs ? handleToggleSavePost : undefined}
                    onMarkInterested={onUpdateAppPrefs ? handleMarkInterested : undefined}
                    blockedUidSet={blockedUidSet}
                    monetizationSettings={settings}
                    adFreeActive={adFreeActive}
                    onHidePost={handleHidePost}
                    onReact={onReactToPost}
                    onTogglePin={handleTogglePin}
                    onDelete={handleDeletePost}
                    onOpenUserProfile={onOpenUserProfile}
                    onOpenMembership={onOpenMembership}
                    onShareToChat={onShareToChat}
                  />
                ))}
              </div>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-red-600 dark:text-red-400"
            >
              <span>{actionError}</span>
              <button type="button" onClick={() => setActionError('')} className="underline shrink-0">
                Cerrar
              </button>
            </div>
          )}

          {filteredAthletes.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No se encontraron atletas con ese filtro.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {paginatedAthletes.map((athlete) => {
                  const isFollowing = myFollowingSet.has(athlete.uid);
                  const isFriend = mutualFriendSet.has(athlete.uid);
                  return (
                    <div
                      key={athlete.uid}
                      className="p-4 rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/60 dark:bg-[#0A0C0F]/60 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile(athlete.uid)}
                        className="flex items-center gap-3 min-w-0 text-left group"
                      >
                        <SocialAvatar
                          src={athlete.photoUrl}
                          name={athlete.displayName}
                          sizeClass="w-12 h-12"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--alba-ink)] inline-flex items-center gap-1 truncate group-hover:underline">
                            <span className="truncate">{athlete.displayName}</span>
                            <VerifiedBadge
                              verified={athlete.isVerifiedPro}
                              isCoach={athlete.isCoach}
                            />
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            @{athlete.username} · {GOAL_LABELS[athlete.goal]}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={followBusyUid === athlete.uid}
                          onClick={() => void handleToggleFollow(athlete.uid, isFollowing)}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                            isFriend
                              ? 'bg-emerald-600 text-white'
                              : isFollowing
                              ? 'border border-[var(--alba-hairline-strong)]'
                              : 'bg-[#F04E23] text-white hover:bg-[#D94017]'
                          }`}
                        >
                          {isFriend ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              Amigos
                            </>
                          ) : isFollowing ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Siguiendo
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              Seguir
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenChatWithUser(athlete.uid)}
                          aria-label={`Enviar mensaje a ${athlete.displayName}`}
                          className="min-h-[36px] min-w-[36px] rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] flex items-center justify-center"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredAthletes.length > visibleAthletesLimit && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleAthletesLimit((prev) => prev + 20)}
                    className="min-h-[40px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                  >
                    Cargar más atletas ({filteredAthletes.length - visibleAthletesLimit} restantes)
                  </button>
                </div>
              )}
            </div>
          )}

          {blockedUsers.length > 0 && (
            <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2.5">
              <button
                type="button"
                onClick={() => setShowBlockedPanel((prev) => !prev)}
                className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-[#111315] dark:hover:text-white"
              >
                {showBlockedPanel ? 'Ocultar' : 'Gestionar'} usuarios bloqueados ({blockedUsers.length})
              </button>
              {showBlockedPanel && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {blockedUsers.map((b) => (
                    <div
                      key={b.blockedId}
                      className="px-3.5 py-2.5 rounded-xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--alba-ink)] truncate">
                          {b.blockedName || 'Usuario'}
                        </p>
                        {b.blockedUsername && (
                          <p className="text-xs text-zinc-500 truncate">
                            @{b.blockedUsername}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={unblockingUid === b.blockedId}
                        onClick={async () => {
                          setUnblockingUid(b.blockedId);
                          setActionError('');
                          try {
                            await onUnblockUser(b.blockedId);
                          } catch {
                            setActionError('No se pudo desbloquear al usuario.');
                          } finally {
                            setUnblockingUid(null);
                          }
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04] disabled:opacity-50 shrink-0"
                      >
                        {unblockingUid === b.blockedId ? 'Quitando...' : 'Desbloquear'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
        </div>
      )}

      {/* SECTION: Community Feed & Videos Feed */}
      {(communitySection === 'wall' || communitySection === 'videos') && (
        <>
          {/* Compact Collapsible Composer (starts lightweight, expands cleanly on interaction) */}
          {!composerExpanded && !content.trim() && !postMediaUrl && !videoLinkInput.trim() ? (
            <Card as="div" padding="sm" className="space-y-3">
              <div className="flex items-center gap-3">
                <SocialAvatar
                  src={profile.photoUrl}
                  name={profile.displayName}
                  sizeClass="w-10 h-10"
                />
                <button
                  type="button"
                  onClick={() => {
                    setComposerExpanded(true);
                    requestAnimationFrame(() => composerTextareaRef.current?.focus());
                  }}
                  className={`flex-1 min-h-[48px] rounded-full bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline-strong)] px-4 text-left text-xs sm:text-sm ${ALBA_CLASSES.textMuted} hover:border-[#F04E23]/55 hover:text-[var(--alba-ink)] transition-colors`}
                >
                  {communitySection === 'videos'
                    ? 'Comparte un clip técnico o récord en vídeo...'
                    : '¿Qué entrenaste hoy, qué lograste o qué quieres consultar?'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['entrenamiento', 'Entrenamiento'],
                    ['logro', 'Logro / PR'],
                    ['pregunta', 'Pregunta técnica'],
                  ] as const
                ).map(([catKey, catLabel]) => (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => {
                      setCategory(catKey);
                      setComposerExpanded(true);
                      requestAnimationFrame(() => composerTextareaRef.current?.focus());
                    }}
                    className={`min-h-[48px] px-4 rounded-full border border-[var(--alba-hairline)] text-xs font-semibold ${ALBA_CLASSES.textMuted} bg-[var(--alba-surface-subtle)] hover:border-[#F04E23]/45 hover:text-[#F04E23] transition-colors`}
                  >
                    {catLabel}
                  </button>
                ))}
              </div>
            </Card>
          ) : (
          <form onSubmit={handlePublish} className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SocialAvatar
                  src={profile.photoUrl}
                  name={profile.displayName}
                  sizeClass="w-9 h-9"
                />
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
                  {communitySection === 'videos'
                    ? 'Subir video de entrenamiento'
                    : 'Comparte foto, video o progreso'}
                  <VerifiedBadge verified={isCurrentVerified} isCoach={isAdmin} />
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)]">
                {(
                  [
                    'entrenamiento',
                    'logro',
                    'pregunta',
                    ...(isAdmin ? (['anuncio'] as const) : []),
                  ] as CommunityCategory[]
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      category === cat
                        ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111315] dark:hover:text-zinc-200'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={postTrap}
              onChange={(e) => setPostTrap(e.target.value)}
              className="sr-only"
            />
            <textarea
              ref={composerTextareaRef}
              rows={3}
              maxLength={COMMUNITY_BOUNDS.MAX_POST_CONTENT}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                communitySection === 'videos'
                  ? 'Describe tu técnica, serie o récord del video...'
                  : '¿Qué entrenaste hoy, qué marca superaste o qué quieres compartir?'
              }
              className="w-full rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-4 py-3 text-sm text-[var(--alba-ink)] placeholder:text-zinc-400"
            />

            {/* Media Picker Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handlePhotoPick(e)}
                className="sr-only"
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/*"
                onChange={(e) => void handleVideoPick(e)}
                className="sr-only"
              />

              <button
                type="button"
                disabled={processingMedia || publishing}
                onClick={() => {
                  if (!hasProEliteAccess) {
                    setPostError('Subir fotos es exclusivo de Pro y Elite. Tu cuenta Promedio puede publicar texto.');
                    return;
                  }
                  photoInputRef.current?.click();
                }}
                className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                  postMediaType === 'image'
                    ? 'border-[#F04E23] text-[#F04E23] bg-[#F04E23]/10'
                    : !hasProEliteAccess
                    ? 'border-[var(--alba-hairline-strong)] text-zinc-400 dark:text-zinc-500'
                    : 'border-[var(--alba-hairline-strong)] text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {hasProEliteAccess ? <ImageIcon className="w-4 h-4" /> : <Lock className="w-3.5 h-3.5" />}
                Foto
              </button>

              <button
                type="button"
                disabled={processingMedia || publishing}
                onClick={() => {
                  if (!hasProEliteAccess) {
                    setPostError('Subir videos es exclusivo de Pro y Elite. Tu cuenta Promedio puede publicar texto.');
                    return;
                  }
                  videoInputRef.current?.click();
                }}
                className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                  postMediaType === 'video' && postMediaUrl
                    ? 'border-[#F04E23] text-[#F04E23] bg-[#F04E23]/10'
                    : !hasProEliteAccess
                    ? 'border-[var(--alba-hairline-strong)] text-zinc-400 dark:text-zinc-500'
                    : 'border-[var(--alba-hairline-strong)] text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {hasProEliteAccess ? <Film className="w-4 h-4" /> : <Lock className="w-3.5 h-3.5" />}
                {processingMedia ? 'Procesando...' : 'Subir clip'}
              </button>

              {hasProEliteAccess && (
                <input
                  type="url"
                  value={videoLinkInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setVideoLinkInput(val);
                    if (postMediaType === 'image' && postMediaUrl) {
                      return;
                    }
                    if (val.trim()) {
                      if (!postMediaUrl) setPostMediaType('video');
                    } else if (!postMediaUrl) {
                      setPostMediaType('none');
                    }
                  }}
                  placeholder="O pega link https:// (YouTube, Shorts o MP4)"
                  className="flex-1 min-w-[210px] min-h-[38px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                />
              )}
            </div>

            {(postMediaType === 'video' || communitySection === 'videos') && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 p-2 border border-[var(--alba-hairline)]">
                <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 px-1">
                  Formato de video:
                </span>
                <div className="inline-flex items-center gap-1">
                  {(
                    [
                      ['short', 'Clip corto (vertical)'],
                      ['long', 'Video largo (horizontal)'],
                    ] as const
                  ).map(([fmtKey, fmtLabel]) => (
                    <button
                      key={fmtKey}
                      type="button"
                      onClick={() => setVideoFormatInput(fmtKey)}
                      className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                        videoFormatInput === fmtKey
                          ? 'bg-[#111315] dark:bg-white text-white dark:text-[#111315]'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      {fmtLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Preview selected media */}
            {postMediaUrl && (
              <div className="relative rounded-2xl overflow-hidden border border-[var(--alba-hairline-strong)] bg-black/5">
                {postMediaType === 'image' ? (
                  <img
                  decoding="async"
                  loading="lazy"
                    src={resolveMediaSrc(postMediaUrl)}
                    alt="Vista previa"
                    className="w-full max-h-64 object-cover"
                  />
                ) : (
                  <video
                    src={resolveMediaSrc(postMediaUrl)}
                    controls
                    playsInline
                    className="w-full max-h-64 bg-black"
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPostMediaType('none');
                    setPostMediaUrl('');
                  }}
                  aria-label="Quitar archivo"
                  className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-red-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={attachSummary}
                  onChange={(e) => setAttachSummary(e.target.checked)}
                  className="w-4 h-4 accent-[#F04E23]"
                />
                <span>
                  Adjuntar resumen actual
                  {(currentStreak > 0 || latestRoutineTitle) && (
                    <span className="ml-1 font-mono-num text-zinc-500">
                      ({currentStreak > 0 ? `Racha ${currentStreak}d` : ''}
                      {currentStreak > 0 && latestRoutineTitle ? ' · ' : ''}
                      {latestRoutineTitle})
                    </span>
                  )}
                </span>
              </label>

              <div className="flex items-center justify-between sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setComposerExpanded(false)}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-[#0F1115] dark:hover:text-white"
                >
                  Minimizar
                </button>
                <span className="font-mono-num text-xs text-zinc-400">
                  {content.length}/{COMMUNITY_BOUNDS.MAX_POST_CONTENT}
                </span>
                <button
                  type="submit"
                  disabled={
                    publishing ||
                    processingMedia ||
                    (!content.trim() && !postMediaUrl && !videoLinkInput.trim())
                  }
                  className="min-h-[44px] px-5 rounded-xl bg-[#F04E23] text-white text-xs sm:text-sm font-semibold hover:bg-[#D94017] active:scale-[0.98] transition-all disabled:opacity-50 whitespace-nowrap"
                >
                  {publishing ? 'Publicando...' : 'Publicar'}
                </button>
              </div>
            </div>

            {postError && (
              <div role="alert" aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-red-500">
                <span>{postError}</span>
                {!hasProEliteAccess && (
                  <button
                    type="button"
                    onClick={() => onOpenMembership('pro')}
                    className="px-3 py-1.5 rounded-xl bg-[#F04E23] text-white text-xs font-bold hover:bg-[#D94017]"
                  >
                    Pasar a Alba Fitness Pro
                  </button>
                )}
              </div>
            )}
          </form>
          )}

          {/* Video Format Sub-Filter (Clips Cortos vs Videos Largos) */}
          {communitySection === 'videos' && (
            <div className="flex items-center gap-1.5 p-1 bg-[var(--alba-surface)] border border-[var(--alba-hairline)] rounded-2xl overflow-x-auto no-scrollbar">
              {(
                [
                  ['all', `Todos los videos (${videoPostsCount})`],
                  ['short', `Clips cortos (${shortClipsCount})`],
                  ['long', `Videos largos (${longVideosCount})`],
                ] as const
              ).map(([fmtKey, fmtLabel]) => (
                <button
                  key={fmtKey}
                  type="button"
                  onClick={() => {
                    setVideoSubFilter(fmtKey);
                    setVisibleFeedLimit(20);
                  }}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    videoSubFilter === fmtKey
                      ? 'bg-[#F04E23] text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111315] dark:hover:text-white'
                  }`}
                >
                  {fmtLabel}
                </button>
              ))}
            </div>
          )}

          {/* Streamlined Pill Filter Bar (Alba Social Prototype) */}
          <Card as="div" padding="none" className="p-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {(
                [
                  ['for_you', 'Para ti'],
                  ['recent', 'Recientes'],
                ] as const
              ).map(([sortKey, sortLabel]) => (
                <button
                  key={sortKey}
                  type="button"
                  onClick={() => {
                    setFeedSortMode(sortKey);
                    setVisibleFeedLimit(20);
                  }}
                  className={`min-h-[48px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                    feedSortMode === sortKey
                      ? 'bg-[#0F1115] dark:bg-[#F5F7FA] text-white dark:text-[#0F1115] shadow-xs'
                      : `${ALBA_CLASSES.textMuted} bg-[var(--alba-surface-subtle)] hover:text-[var(--alba-ink)]`
                  }`}
                >
                  {sortLabel}
                </button>
              ))}
              <span className="hidden sm:inline-block mx-1 h-5 w-px bg-[var(--alba-hairline-strong)] shrink-0" aria-hidden="true" />
              {(
                [
                  ['all', 'Todo'],
                  ['following', 'Siguiendo'],
                  ['friends', 'Amigos'],
                  ['saved', 'Guardados'],
                ] as const
              ).map(([scopeKey, scopeLabel]) => (
                <button
                  key={scopeKey}
                  type="button"
                  onClick={() => {
                    setFeedScope(scopeKey);
                    setVisibleFeedLimit(20);
                  }}
                  className={`min-h-[48px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all inline-flex items-center gap-1.5 ${
                    feedScope === scopeKey
                      ? 'bg-[#F04E23] bg-gradient-to-r from-[#F04E23] to-[#EA580C] text-white shadow-sm shadow-[#F04E23]/25'
                      : `${ALBA_CLASSES.textMuted} bg-[var(--alba-surface-subtle)] hover:text-[var(--alba-ink)]`
                  }`}
                >
                  {scopeKey === 'saved' && <Bookmark className="w-3.5 h-3.5" />}
                  {scopeLabel}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {activeGroupDiscipline !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveGroupDiscipline('all')}
                  className="min-h-[48px] px-3.5 rounded-full bg-[#F04E23]/15 text-[#F04E23] text-xs font-semibold inline-flex items-center gap-1"
                >
                  #{activeGroupDiscipline}
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <select
                aria-label="Filtrar categoría de publicaciones"
                value={filterCategory}
                onChange={(e) => {
                  setFilterCategory(e.target.value as 'all' | CommunityCategory);
                  setVisibleFeedLimit(20);
                }}
                className="flex-1 sm:flex-initial min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
              >
                <option value="all">Todas las categorías</option>
                <option value="entrenamiento">Entrenos</option>
                <option value="logro">Logros y PRs</option>
                <option value="pregunta">Preguntas</option>
                <option value="anuncio">Avisos Coach</option>
              </select>
              <button
                type="button"
                data-testid="social-manual-refresh-btn"
                onClick={() => void triggerSocialFeedRefresh()}
                disabled={refreshingActive}
                aria-label="Actualizar publicaciones"
                title="Actualizar publicaciones"
                className="min-h-[48px] min-w-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] hover:border-[#F04E23]/50 hover:text-[#F04E23] flex items-center justify-center transition-colors disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${refreshingActive ? 'animate-spin text-[#F04E23]' : ''}`} />
              </button>
            </div>
          </Card>

          {lastHiddenPost && (
            <div className="rounded-2xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-zinc-600 dark:text-zinc-300">
                Ocultamos esa publicación de {lastHiddenPost.authorName} para mejorar tu muro.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUndoHidePost(lastHiddenPost.id)}
                  className="min-h-[36px] px-2.5 rounded-lg font-semibold text-[#F04E23] hover:underline"
                >
                  Deshacer
                </button>
                <button
                  type="button"
                  onClick={() => setLastHiddenPost(null)}
                  className="min-h-[36px] px-2 text-zinc-400 hover:text-zinc-600"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}

          {/* Feed List */}
          <div className="perf-section space-y-4">
            {actionError && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-red-600 dark:text-red-400"
              >
                <span>{actionError}</span>
                <button type="button" onClick={() => setActionError('')} className="underline shrink-0">
                  Cerrar
                </button>
              </div>
            )}

            {loadingPosts ? (
              <SectionSkeleton variant="feed" count={2} label="Cargando publicaciones" />
            ) : filteredPosts.length === 0 ? (
              <div className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-10 text-center space-y-2">
                {communitySection === 'videos' ? (
                  <Film className="w-8 h-8 mx-auto text-zinc-300 dark:text-zinc-700" />
                ) : (
                  <MessageCircle className="w-8 h-8 mx-auto text-zinc-300 dark:text-zinc-700" />
                )}
                <p className="text-sm font-semibold text-[#111315] dark:text-zinc-200">
                  {feedScope !== 'all'
                    ? 'Aún no hay publicaciones de tus seguidos o amigos aquí'
                    : communitySection === 'videos'
                    ? 'Aún no hay videos en esta categoría'
                    : 'Aún no hay publicaciones en esta categoría'}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {feedScope !== 'all'
                    ? 'Sigue a más atletas en Explorar o cambia el filtro a "Todo".'
                    : 'Sé el primero en compartir tu sesión, foto o video de entrenamiento.'}
                </p>
              </div>
            ) : (
              <>
                {paginatedPosts.map((post) => {
                  const reasons: string[] = [];
                  if (post.authorId === profile.uid) {
                    reasons.push('Es tu propia publicación.');
                  } else {
                    if (mutualFriendSet.has(post.authorId)) {
                      reasons.push(`Eres amigo mutuo de ${post.authorName}.`);
                    } else if (myFollowingSet.has(post.authorId)) {
                      reasons.push(`Sigues a ${post.authorName}.`);
                    }
                    if (preferredSignals.preferredCategories.includes(post.category)) {
                      reasons.push(`Interactúas frecuentemente con ${CATEGORY_LABELS[post.category]}.`);
                    }
                    if (post.isPinned) {
                      reasons.push('Publicación destacada del club Alba Fitness.');
                    }
                    if (reasons.length === 0) {
                      reasons.push(`Contenido de ${CATEGORY_LABELS[post.category]} relevante para tu meta.`);
                    }
                  }
                  const isFreshPost = newPostIdSet.has(post.id);
                  return (
                    <motion.div
                      key={post.id}
                      layout={!reducedMotion}
                      initial={
                        isFreshPost && !reducedMotion
                          ? { opacity: 0, y: -14, scale: 0.97 }
                          : false
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={
                        reducedMotion
                          ? { duration: 0.08 }
                          : { type: 'spring', stiffness: 360, damping: 28 }
                      }
                      className="space-y-1.5"
                    >
                      {isFreshPost && (
                        <div className="flex items-center">
                          <span
                            data-testid={`new-post-pill-${post.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F04E23]/15 text-[#F04E23] border border-[#F04E23]/30 text-xs font-bold"
                          >
                            <Sparkles className="w-3 h-3" />
                            Nueva publicación
                          </span>
                        </div>
                      )}
                      <SocialPostCard
                        post={post}
                        currentUser={profile}
                        isAdmin={isAdmin}
                        myAuthorTier={myAuthorTier}
                        isCurrentVerified={isCurrentVerified}
                        myReaction={myReactions.get(post.id) || null}
                        reacting={reactingPostId === post.id}
                        isVideoActive={activeVideoPostId === post.id}
                        onActivateVideo={(pid) =>
                          setActiveVideoPostId((prev) => (prev === pid ? null : pid))
                        }
                        blockedUidSet={blockedUidSet}
                        monetizationSettings={settings}
                        adFreeActive={adFreeActive}
                        hideCounts={Boolean(userAppPrefs?.hideLikeAndViewCounts)}
                        isSaved={savedPostIdSet.has(post.id)}
                        whySeeingReasons={reasons}
                        onToggleSave={onUpdateAppPrefs ? handleToggleSavePost : undefined}
                        onMarkInterested={onUpdateAppPrefs ? handleMarkInterested : undefined}
                        onBlockUser={async (target) => {
                          try {
                            await onBlockUser(target);
                          } catch {
                            setActionError('No se pudo bloquear al usuario. Intenta de nuevo.');
                          }
                        }}
                        onHidePost={handleHidePost}
                        onReact={onReactToPost}
                        onTogglePin={handleTogglePin}
                        onDelete={handleDeletePost}
                        onOpenUserProfile={onOpenUserProfile}
                        onOpenMembership={onOpenMembership}
                        onShareToChat={onShareToChat}
                      />
                    </motion.div>
                  );
                })}

                {filteredPosts.length > visibleFeedLimit && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleFeedLimit((prev) => prev + 20)}
                      className="min-h-[44px] px-5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                    >
                      Cargar más publicaciones ({filteredPosts.length - visibleFeedLimit} restantes)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};
