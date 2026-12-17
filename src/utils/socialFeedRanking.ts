import type {
  CommunityCategory,
  CommunityPost,
  FitnessGoal,
  ReactionKind,
} from '../types';

export type SocialFeedSortMode = 'for_you' | 'recent';

export interface VideoWatchSignal {
  watchSeconds: number;
  /** Completion ratio in [0, 1] */
  completionRate: number;
}

export interface RankCommunityFeedParams {
  posts: CommunityPost[];
  currentUserId: string;
  followingSet: ReadonlySet<string>;
  mutualFriendSet: ReadonlySet<string>;
  hiddenPostIds?: ReadonlySet<string>;
  mutedAuthorIds?: ReadonlySet<string>;
  userReactions?: ReadonlyMap<string, ReactionKind>;
  userGoal?: FitnessGoal;
  preferredCategories?: ReadonlyArray<CommunityCategory>;
  preferredAuthorIds?: ReadonlySet<string>;
  /** Real video engagement signals (watch seconds & completion ratio) */
  videoWatchMetrics?: ReadonlyMap<string, VideoWatchSignal>;
  /** Posts saved by the user (high utility signal) */
  savedPostIds?: ReadonlySet<string>;
  /** Posts shared by the user or with verified share counts */
  sharedPostIds?: ReadonlySet<string>;
  /** Count of recurring positive interactions per authorId */
  repeatedInteractionCounts?: ReadonlyMap<string, number>;
  /** User's joined sport groups or preferred disciplines (e.g. 'calistenia', 'hipertrofia') */
  userDisciplines?: ReadonlyArray<string>;
  /** Author IDs who share at least one joined sport group with the viewer */
  joinedGroupAuthorIds?: ReadonlySet<string>;
  /** Count of recent posts per author to identify emerging creators for fair exploration */
  authorTotalPostsCount?: ReadonlyMap<string, number>;
  enableCreatorDiversity?: boolean;
  mode?: SocialFeedSortMode;
  nowMs?: number;
}

const GOAL_KEYWORDS: Record<FitnessGoal, RegExp> = {
  hypertrophy: /\b(hipertrofia|volumen|m[uú]sculo|hipertrof|bombeo|pecho|espalda|pierna|serie)\b/i,
  strength: /\b(fuerza|1rm|sentadilla|peso muerto|banca|powerlifting|rpe|pesado|pr)\b/i,
  fat_loss: /\b(d[eé]ficit|definici[oó]n|grasa|calor[ií]as|pasos|cardio|nutrici[oó]n|saciedad)\b/i,
  endurance: /\b(resistencia|cardio|vo2|correr|running|zona 2|km|ritmo|intervalos)\b/i,
};

const DISCIPLINE_KEYWORDS: Record<string, RegExp> = {
  hipertrofia: /\b(hipertrofia|volumen|pecho|espalda|pierna|b[ií]ceps|tr[ií]ceps|deltoides)\b/i,
  calistenia: /\b(calistenia|planche|front lever|muscle up|handstand|pino|dominadas|fondos|l-sit)\b/i,
  fuerza: /\b(fuerza|powerlifting|1rm|sentadilla|peso muerto|banca|rpe|pr|r[eé]cord)\b/i,
  gimnasia: /\b(gimnasia|anillas|rings|iron cross|skin the cat|back lever|rto|support)\b/i,
  resistencia: /\b(resistencia|running|correr|marat[oó]n|zona 2|vo2|hiit|km|ciclismo)\b/i,
};

function normalizeContentFingerprint(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 96);
}

function resolvePostCreatedMs(ts: unknown, fallbackNowMs: number): number {
  if (!ts) return fallbackNowMs;
  if (typeof ts === 'number' && Number.isFinite(ts)) {
    return ts > 1e12 ? ts : ts * 1000;
  }
  if (typeof ts === 'object' && ts !== null) {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      return maybe.toMillis();
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  return fallbackNowMs;
}

/**
 * Deterministic community-first ranking for Alba Social Feed combining:
 * - Positive quality signals: pinned status, conversation utility (Q&A & healthy comment ratio),
 *   video watch-time/completion, saves/shares, recurring athletic interactions, social proximity,
 *   verified/coach credibility, and recency decay.
 * - Community & discipline relevance: user goal, joined sport groups/disciplines, and discovery
 *   of helpful unfollowed athletes.
 * - Negative & antifraud signals: hidden posts, muted/blocked authors, dislike volume & ratio,
 *   user's own dislike reaction, rapid multi-post spam, repetitive copy-paste posts, and inorganic
 *   zero-discussion like bursts.
 * - Creator diversity: spacing penalty so no single creator monopolizes consecutive feed slots.
 */
export function rankCommunityFeed(params: RankCommunityFeedParams): CommunityPost[] {
  const {
    posts,
    currentUserId,
    followingSet,
    mutualFriendSet,
    hiddenPostIds,
    mutedAuthorIds,
    userReactions,
    userGoal,
    preferredCategories,
    preferredAuthorIds,
    videoWatchMetrics,
    savedPostIds,
    sharedPostIds,
    repeatedInteractionCounts,
    userDisciplines,
    joinedGroupAuthorIds,
    authorTotalPostsCount,
    enableCreatorDiversity = true,
    mode = 'for_you',
    nowMs = Date.now(),
  } = params;

  const visible = posts.filter((p) => {
    if (hiddenPostIds?.has(p.id)) return false;
    if (mutedAuthorIds?.has(p.authorId)) return false;
    return true;
  });

  if (mode === 'recent') {
    return [...visible].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return resolvePostCreatedMs(b.createdAt, nowMs) - resolvePostCreatedMs(a.createdAt, nowMs);
    });
  }

  const preferredCategorySet = new Set(preferredCategories || []);
  const normalizedDisciplines = (userDisciplines || [])
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  // Sort chronologically first so author burst & duplicate content tracking is deterministic
  const newestFirst = [...visible].sort(
    (a, b) => resolvePostCreatedMs(b.createdAt, nowMs) - resolvePostCreatedMs(a.createdAt, nowMs)
  );

  const authorRecentBurstMap = new Map<string, number>();
  const authorFingerprintSeen = new Map<string, number>();

  const scored = newestFirst.map((post) => {
    const createdMs = resolvePostCreatedMs(post.createdAt, nowMs);
    const ageHours = Math.max(0, (nowMs - createdMs) / 3_600_000);

    // Track burst count per author within 6h to dampen multi-post spam
    const recentCount = authorRecentBurstMap.get(post.authorId) || 0;
    if (ageHours <= 6) {
      authorRecentBurstMap.set(post.authorId, recentCount + 1);
    }

    // Track repetitive copy-paste content by same author
    const fp = normalizeContentFingerprint(post.content);
    const fpKey = `${post.authorId}::${fp}`;
    const priorSameContentCount = fp.length >= 16 ? authorFingerprintSeen.get(fpKey) || 0 : 0;
    if (fp.length >= 16) {
      authorFingerprintSeen.set(fpKey, priorSameContentCount + 1);
    }

    const likes = Math.max(0, Number(post.likesCount) || 0);
    const dislikes = Math.max(0, Number(post.dislikesCount) || 0);
    const comments = Math.max(0, Number(post.commentsCount) || 0);

    // Artificial interaction protection: sudden high like count without comments or discussion
    const isInorganicBurst =
      post.authorTier !== 'coach' &&
      ((likes >= 15 && comments === 0 && ageHours < 1.5) ||
        (likes >= 25 && comments === 0 && dislikes === 0 && post.mediaType !== 'video'));

    const effectiveLikes = isInorganicBurst ? Math.min(likes, 4) : likes;
    // Value discussion (comments) higher than passive likes so quality community beats pure popularity
    const engagementScore = Math.log1p(effectiveLikes * 1.8 + comments * 4.0) * 6.5;
    const artificialPenalty = isInorganicBurst ? 14 : 0;

    // Conversation utility bonus (useful Q&A and active discussion threads)
    let conversationQualityBonus = 0;
    if (!isInorganicBurst && comments >= 2) {
      const discussionRatio = comments / Math.max(1, effectiveLikes + comments);
      if (post.category === 'pregunta') {
        conversationQualityBonus += 4.5;
      } else if (discussionRatio >= 0.25) {
        conversationQualityBonus += 3.0;
      }
    }

    // Video retention signal (watch seconds + completion rate)
    let videoRetentionBonus = 0;
    const watchSignal = videoWatchMetrics?.get(post.id);
    if (post.mediaType === 'video' && watchSignal) {
      const clampedCompletion = Math.max(0, Math.min(1, Number(watchSignal.completionRate) || 0));
      const cappedWatchSec = Math.max(0, Math.min(120, Number(watchSignal.watchSeconds) || 0));
      videoRetentionBonus = clampedCompletion * 6.5 + Math.log1p(cappedWatchSec) * 1.2;
    }

    // Save & share usefulness signals
    let utilitySignalsBonus = 0;
    if (savedPostIds?.has(post.id)) utilitySignalsBonus += 4.0;
    if (sharedPostIds?.has(post.id)) utilitySignalsBonus += 4.5;

    // Positive signals
    const pinnedBoost = post.isPinned ? 500 : 0;
    const recencyScore = 24 * Math.exp(-ageHours / 18);

    const isFriendOrFollowed =
      mutualFriendSet.has(post.authorId) ||
      followingSet.has(post.authorId) ||
      post.authorId === currentUserId;

    let affinityScore = 0;
    if (mutualFriendSet.has(post.authorId)) {
      affinityScore = 10;
    } else if (followingSet.has(post.authorId)) {
      affinityScore = 6;
    } else if (post.authorId === currentUserId) {
      affinityScore = 3;
    }
    if (preferredAuthorIds?.has(post.authorId) && userReactions?.get(post.id) !== 'dislike') {
      affinityScore += 3.5;
    }
    const repeatCount = repeatedInteractionCounts?.get(post.authorId) || 0;
    if (repeatCount > 0 && userReactions?.get(post.id) !== 'dislike') {
      affinityScore += Math.min(6, Math.log1p(repeatCount) * 2.8);
    }

    // User preferences alignment (goal keywords, liked categories, joined sport groups/disciplines)
    let preferenceScore = 0;
    const searchableText = `${post.content || ''} ${post.workoutSummary || ''}`;
    if (preferredCategorySet.has(post.category)) {
      preferenceScore += 4.5;
    }
    if (userGoal && GOAL_KEYWORDS[userGoal].test(searchableText)) {
      preferenceScore += 4;
    }
    if (normalizedDisciplines.length > 0) {
      let disciplineMatched = false;
      for (const disc of normalizedDisciplines) {
        const re = DISCIPLINE_KEYWORDS[disc];
        if ((re && re.test(searchableText)) || searchableText.toLowerCase().includes(disc)) {
          disciplineMatched = true;
          break;
        }
      }
      if (disciplineMatched) {
        preferenceScore += 5.5;
      }
    }

    let credibilityScore = 0;
    if (post.authorTier === 'coach') credibilityScore += 6;
    else if (post.authorTier === 'elite') credibilityScore += 3;
    else if (post.authorTier === 'pro') credibilityScore += 2;
    if (post.authorVerified) credibilityScore += 1.5;

    // Group community co-membership affinity
    if (joinedGroupAuthorIds?.has(post.authorId) && userReactions?.get(post.id) !== 'dislike') {
      affinityScore += 3.5;
    }

    // Controlled exploration bonus for clean unfollowed creators & emerging creators
    let explorationBonus = 0;
    const cleanRatio = dislikes === 0 || dislikes <= likes * 0.2;
    if (!isFriendOrFollowed && !isInorganicBurst && cleanRatio && (likes >= 1 || comments >= 1)) {
      if (post.authorTier === 'elite' || post.authorTier === 'pro' || post.authorTier === 'coach') {
        explorationBonus += 3.5;
      } else if (post.authorVerified) {
        explorationBonus += 2;
      }
      const authorPostsCount = authorTotalPostsCount?.get(post.authorId);
      if (typeof authorPostsCount === 'number' && authorPostsCount <= 3 && comments >= 1) {
        explorationBonus += 4.0;
      }
    }

    const mediaBonus = post.mediaType === 'video' ? 3 : post.mediaType === 'image' ? 2 : 0;

    // Negative signals
    const dislikeRatio = dislikes / Math.max(1, likes + dislikes);
    let negativePenalty = dislikes * 3.2;
    if (dislikes >= 3 && dislikeRatio >= 0.45) {
      negativePenalty += 22 * dislikeRatio;
    }
    if (userReactions?.get(post.id) === 'dislike') {
      negativePenalty += 24;
    } else if (userReactions?.get(post.id) === 'like') {
      affinityScore += 2;
    }

    // Dampen rapid consecutive posts or repetitive copy-paste spam by the same non-coach author
    const spamPenalty =
      (post.authorTier !== 'coach' && recentCount >= 2 ? (recentCount - 1) * 14 : 0) +
      (priorSameContentCount > 0 ? priorSameContentCount * 18 : 0);

    const totalScore =
      pinnedBoost +
      engagementScore +
      conversationQualityBonus +
      videoRetentionBonus +
      utilitySignalsBonus +
      recencyScore +
      affinityScore +
      preferenceScore +
      credibilityScore +
      explorationBonus +
      mediaBonus -
      negativePenalty -
      spamPenalty -
      artificialPenalty;

    return { post, score: totalScore, createdMs };
  });

  scored.sort((a, b) => {
    if (a.post.isPinned !== b.post.isPinned) return a.post.isPinned ? -1 : 1;
    if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
    return b.createdMs - a.createdMs;
  });

  if (!enableCreatorDiversity || scored.length <= 2) {
    return scored.map((s) => s.post);
  }

  // Greedy creator diversity pass: keep pinned posts first, then apply a spacing penalty per repeated author
  const pinnedItems = scored.filter((s) => s.post.isPinned);
  const remaining = scored.filter((s) => !s.post.isPinned);
  const diverseOrdered: typeof scored = [...pinnedItems];
  const authorShownCount = new Map<string, number>();

  while (remaining.length > 0) {
    const lastPickedAuthor =
      diverseOrdered.length > 0 ? diverseOrdered[diverseOrdered.length - 1].post.authorId : null;
    let bestIdx = 0;
    let bestAdjusted = -Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i];
      const priorShown = authorShownCount.get(candidate.post.authorId) || 0;
      const consecutivePenalty =
        lastPickedAuthor && candidate.post.authorId === lastPickedAuthor ? 8 : 0;
      const diversityPenalty = priorShown * 12 + consecutivePenalty;
      const adjusted = candidate.score - diversityPenalty;
      if (adjusted > bestAdjusted + 0.001) {
        bestAdjusted = adjusted;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    diverseOrdered.push(picked);
    authorShownCount.set(
      picked.post.authorId,
      (authorShownCount.get(picked.post.authorId) || 0) + 1
    );
  }

  return diverseOrdered.map((s) => s.post);
}
