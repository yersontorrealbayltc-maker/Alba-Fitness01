import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, requireVerifiedSession } from '../../firebase';
import { subscribeSharedChannel } from '../sharedFirestoreSubscriptions';
import {
  CallStatus,
  CallType,
  DirectConversation,
  DirectMessage,
  DirectMessageMediaType,
  PublicProfile,
  SCHEMA_BOUNDS,
  StoryAudience,
  StoryHighlight,
  StoryHighlightItem,
  StoryInteraction,
  StoryInteractionKind,
  StoryMediaType,
  StoryPollOption,
  STREAK_CELEBRATION_MILESTONES,
  UserFollow,
  UserProfile,
  UserStory,
  WebRtcCallSession,
  WebRtcIceCandidateDoc,
} from '../../types';
import { getTodayKey } from '../../utils/fitnessUtils';
import { sanitizeStoredMediaUrl } from '../../utils/mediaUtils';
import {
  assertAllowedEnum,
  assertValidDocId,
  DATE_KEY_PATTERN,
  generateShortId,
  normalizeUsername,
  projectPublicProfile,
  sanitizeMultilineText,
  sanitizeSafeId,
  sanitizeSingleLineText,
  toTimestampMs,
  toTimestampSeconds,
  VALID_CALL_STATUSES,
  VALID_CALL_TYPES,
  VALID_DM_MEDIA_TYPES,
  VALID_STORY_MEDIA_TYPES,
} from './validatorsAndNormalizers';

// --- Public Social Profiles, Follows & Mutual Friends ---
export function subscribeAllPublicProfiles(
  onData: (profiles: PublicProfile[]) => void
): () => void {
  const path = 'publicProfiles';
  const q = query(collection(db, 'publicProfiles'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectPublicProfile(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePublicProfile(
  uid: string,
  onData: (profile: PublicProfile | null) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `publicProfiles/${safeUid}`;
  return onSnapshot(
    doc(db, 'publicProfiles', safeUid),
    (snap) => {
      onData(
        snap.exists()
          ? projectPublicProfile(snap.id, snap.data() as Record<string, unknown>)
          : null
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeAllFollows(
  onData: (follows: UserFollow[]) => void
): () => void {
  const path = 'follows';
  const q = query(collection(db, 'follows'), limit(1000));
  return onSnapshot(
    q,
    (snap) => {
      const items: UserFollow[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            followerId: typeof raw.followerId === 'string' ? raw.followerId : '',
            targetId: typeof raw.targetId === 'string' ? raw.targetId : '',
            createdAt: raw.createdAt,
          };
        })
        .filter((f) => Boolean(f.followerId && f.targetId));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function toggleFollowUser(
  myUid: string,
  targetUid: string,
  currentlyFollowing: boolean
): Promise<void> {
  requireVerifiedSession(myUid);
  const safeMyUid = assertValidDocId(myUid, 'usuario');
  const safeTargetUid = assertValidDocId(targetUid, 'atleta');
  if (safeMyUid === safeTargetUid) {
    throw new Error('No puedes seguirte a ti mismo.');
  }
  const followId = `${safeMyUid}__${safeTargetUid}`;
  const path = `follows/${followId}`;
  try {
    if (currentlyFollowing) {
      await deleteDoc(doc(db, 'follows', followId));
    } else {
      await setDoc(doc(db, 'follows', followId), {
        followerId: safeMyUid,
        targetId: safeTargetUid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      currentlyFollowing ? OperationType.DELETE : OperationType.CREATE,
      path
    );
  }
}

// --- 24h Ephemeral Stories & Profile Story Highlights ---
function projectUserStory(docId: string, raw: Record<string, unknown>): UserStory {
  const mediaType = VALID_STORY_MEDIA_TYPES.has(raw.mediaType as StoryMediaType)
    ? (raw.mediaType as StoryMediaType)
    : 'text';
  return {
    id: docId,
    authorId: typeof raw.authorId === 'string' ? raw.authorId : '',
    authorName:
      sanitizeSingleLineText(
        typeof raw.authorName === 'string' ? raw.authorName : 'Atleta',
        SCHEMA_BOUNDS.MAX_DISPLAY_NAME
      ) || 'Atleta',
    authorUsername:
      typeof raw.authorUsername === 'string'
        ? normalizeUsername(raw.authorUsername, String(raw.authorId || 'alba'))
        : '',
    authorPhotoUrl: sanitizeStoredMediaUrl(
      typeof raw.authorPhotoUrl === 'string' ? raw.authorPhotoUrl : '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    authorVerified: Boolean(raw.authorVerified),
    mediaType,
    mediaUrl:
      mediaType === 'text'
        ? ''
        : sanitizeStoredMediaUrl(
            typeof raw.mediaUrl === 'string' ? raw.mediaUrl : '',
            SCHEMA_BOUNDS.MAX_MEDIA_URL
          ),
    caption: sanitizeMultilineText(
      typeof raw.caption === 'string' ? raw.caption : '',
      SCHEMA_BOUNDS.MAX_STORY_CAPTION
    ),
    bgGradient:
      typeof raw.bgGradient === 'string'
        ? sanitizeSafeId(raw.bgGradient, 'ember', 40)
        : 'ember',
    audience: raw.audience === 'best_friends' ? 'best_friends' : 'all',
    pollQuestion:
      typeof raw.pollQuestion === 'string' && raw.pollQuestion.trim()
        ? sanitizeSingleLineText(raw.pollQuestion, 120)
        : undefined,
    pollOptions: Array.isArray(raw.pollOptions)
      ? raw.pollOptions
          .slice(0, 4)
          .map((opt, idx): StoryPollOption => {
            const obj = (opt || {}) as Record<string, unknown>;
            return {
              id: sanitizeSafeId(String(obj.id || ''), `opt-${idx + 1}`, 40),
              text: sanitizeSingleLineText(String(obj.text || ''), 48) || `Opción ${idx + 1}`,
            };
          })
      : undefined,
    createdAt: raw.createdAt,
    expiresAt: raw.expiresAt,
  };
}

export function subscribeActiveStories(onData: (stories: UserStory[]) => void): () => void {
  const path = 'stories';
  const q = query(collection(db, 'stories'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const items = snap.docs
        .map((d) => projectUserStory(d.id, d.data() as Record<string, unknown>))
        .filter((s) => {
          const expMs = toTimestampMs(s.expiresAt);
          return expMs === null || expMs > nowMs;
        })
        .sort((a, b) => toTimestampSeconds(b.createdAt) - toTimestampSeconds(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createUserStory(payload: {
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhotoUrl?: string;
  authorVerified: boolean;
  mediaType: StoryMediaType;
  mediaUrl?: string;
  caption?: string;
  bgGradient?: string;
  audience?: StoryAudience;
  pollQuestion?: string;
  pollOptions?: StoryPollOption[];
}): Promise<void> {
  requireVerifiedSession(payload.authorId);
  const safeAuthorId = assertValidDocId(payload.authorId, 'autor');
  const mediaType = assertAllowedEnum(
    payload.mediaType,
    VALID_STORY_MEDIA_TYPES,
    'tipo de historia'
  );
  const cleanCaption = sanitizeMultilineText(
    payload.caption || '',
    SCHEMA_BOUNDS.MAX_STORY_CAPTION
  );
  const cleanMediaUrl =
    mediaType === 'text'
      ? ''
      : sanitizeStoredMediaUrl(payload.mediaUrl || '', SCHEMA_BOUNDS.MAX_MEDIA_URL);

  if (mediaType !== 'text' && !cleanMediaUrl) {
    throw new Error('Adjunta una foto o video válido para publicar tu historia.');
  }
  if (mediaType === 'text' && !cleanCaption) {
    throw new Error('Escribe un texto para tu historia.');
  }

  const storyId = `st-${Date.now().toString(36)}-${generateShortId(6)}`;
  const path = `stories/${storyId}`;
  const cleanName =
    sanitizeSingleLineText(payload.authorName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME) || 'Atleta';

  const cleanPollQuestion = payload.pollQuestion
    ? sanitizeSingleLineText(payload.pollQuestion, 120)
    : '';
  const cleanPollOptions =
    cleanPollQuestion && Array.isArray(payload.pollOptions)
      ? payload.pollOptions
          .filter((o) => Boolean(o?.text?.trim()))
          .slice(0, 4)
          .map((o, idx) => ({
            id: sanitizeSafeId(o.id, `opt-${idx + 1}`, 40),
            text: sanitizeSingleLineText(o.text, 48),
          }))
      : [];

  try {
    await setDoc(doc(db, 'stories', storyId), {
      authorId: safeAuthorId,
      authorName: cleanName,
      authorUsername: normalizeUsername(payload.authorUsername || cleanName, safeAuthorId),
      authorPhotoUrl: sanitizeStoredMediaUrl(
        payload.authorPhotoUrl || '',
        SCHEMA_BOUNDS.MAX_PHOTO_URL
      ),
      authorVerified: Boolean(payload.authorVerified),
      mediaType,
      ...(cleanMediaUrl ? { mediaUrl: cleanMediaUrl } : {}),
      caption: cleanCaption,
      bgGradient: sanitizeSafeId(payload.bgGradient || 'ember', 'ember', 40),
      audience: payload.audience === 'best_friends' ? 'best_friends' : 'all',
      ...(cleanPollQuestion && cleanPollOptions.length >= 2
        ? { pollQuestion: cleanPollQuestion, pollOptions: cleanPollOptions }
        : {}),
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserStory(storyId: string): Promise<void> {
  requireVerifiedSession();
  const safeStoryId = assertValidDocId(storyId, 'historia');
  const path = `stories/${safeStoryId}`;
  try {
    await deleteDoc(doc(db, 'stories', safeStoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeStoryInteractions(
  storyId: string,
  viewerUid: string,
  isAuthor: boolean,
  onData: (items: StoryInteraction[]) => void
): () => void {
  const safeStoryId = assertValidDocId(storyId, 'historia');
  const safeViewerUid = assertValidDocId(viewerUid, 'usuario');
  const q = query(
    collection(db, 'stories', safeStoryId, 'interactions'),
    where(isAuthor ? 'authorId' : 'viewerId', '==', safeViewerUid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: StoryInteraction[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            storyId: typeof raw.storyId === 'string' ? raw.storyId : safeStoryId,
            authorId: typeof raw.authorId === 'string' ? raw.authorId : '',
            viewerId: typeof raw.viewerId === 'string' ? raw.viewerId : '',
            viewerName:
              typeof raw.viewerName === 'string'
                ? sanitizeSingleLineText(raw.viewerName, 80)
                : undefined,
            viewerPhotoUrl:
              typeof raw.viewerPhotoUrl === 'string'
                ? sanitizeStoredMediaUrl(raw.viewerPhotoUrl, SCHEMA_BOUNDS.MAX_PHOTO_URL)
                : undefined,
            kind: (['view', 'reaction', 'reply', 'poll_vote'].includes(String(raw.kind))
              ? raw.kind
              : 'view') as StoryInteractionKind,
            emoji: typeof raw.emoji === 'string' ? raw.emoji.slice(0, 16) : undefined,
            replyText:
              typeof raw.replyText === 'string'
                ? sanitizeMultilineText(raw.replyText, 240)
                : undefined,
            pollOptionId:
              typeof raw.pollOptionId === 'string' ? raw.pollOptionId.slice(0, 40) : undefined,
            createdAt: raw.createdAt,
          } satisfies StoryInteraction;
        })
        .sort((a, b) => toTimestampSeconds(b.createdAt) - toTimestampSeconds(a.createdAt));
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export async function recordStoryInteraction(payload: {
  storyId: string;
  authorId: string;
  viewerId: string;
  viewerName?: string;
  viewerPhotoUrl?: string;
  kind: StoryInteractionKind;
  emoji?: string;
  replyText?: string;
  pollOptionId?: string;
}): Promise<void> {
  requireVerifiedSession(payload.viewerId);
  const safeStoryId = assertValidDocId(payload.storyId, 'historia');
  const safeAuthorId = assertValidDocId(payload.authorId, 'autor');
  const safeViewerId = assertValidDocId(payload.viewerId, 'espectador');

  const docId =
    payload.kind === 'view'
      ? `view_${safeViewerId}`
      : payload.kind === 'poll_vote'
      ? `vote_${safeViewerId}`
      : `${payload.kind}_${safeViewerId}_${Date.now().toString(36)}_${generateShortId(3)}`;

  const ref = doc(db, 'stories', safeStoryId, 'interactions', docId);
  const path = `stories/${safeStoryId}/interactions/${docId}`;
  try {
    if (payload.kind === 'view' || payload.kind === 'poll_vote') {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        return;
      }
    }
    await setDoc(ref, {
      storyId: safeStoryId,
      authorId: safeAuthorId,
      viewerId: safeViewerId,
      ...(payload.viewerName
        ? { viewerName: sanitizeSingleLineText(payload.viewerName, 80) }
        : {}),
      ...(payload.viewerPhotoUrl
        ? {
            viewerPhotoUrl: sanitizeStoredMediaUrl(
              payload.viewerPhotoUrl,
              SCHEMA_BOUNDS.MAX_PHOTO_URL
            ),
          }
        : {}),
      kind: payload.kind,
      ...(payload.emoji ? { emoji: payload.emoji.slice(0, 16) } : {}),
      ...(payload.replyText
        ? { replyText: sanitizeMultilineText(payload.replyText, 240) }
        : {}),
      ...(payload.pollOptionId
        ? { pollOptionId: payload.pollOptionId.slice(0, 40) }
        : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (payload.kind !== 'view') {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

function projectStoryHighlight(
  docId: string,
  ownerId: string,
  raw: Record<string, unknown>
): StoryHighlight {
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: StoryHighlightItem[] = rawItems
    .slice(0, 12)
    .map((entry, idx) => {
      const obj = (entry || {}) as Record<string, unknown>;
      const mType = VALID_STORY_MEDIA_TYPES.has(obj.mediaType as StoryMediaType)
        ? (obj.mediaType as StoryMediaType)
        : 'text';
      return {
        id: sanitizeSafeId(String(obj.id || ''), `hi-${idx + 1}`, 64),
        mediaType: mType,
        mediaUrl:
          mType === 'text'
            ? ''
            : sanitizeStoredMediaUrl(
                typeof obj.mediaUrl === 'string' ? obj.mediaUrl : '',
                SCHEMA_BOUNDS.MAX_MEDIA_URL
              ),
        caption: sanitizeMultilineText(
          typeof obj.caption === 'string' ? obj.caption : '',
          SCHEMA_BOUNDS.MAX_STORY_CAPTION
        ),
        bgGradient: sanitizeSafeId(String(obj.bgGradient || 'ember'), 'ember', 40),
        createdAtMs:
          typeof obj.createdAtMs === 'number' && Number.isFinite(obj.createdAtMs)
            ? obj.createdAtMs
            : Date.now(),
      };
    });

  return {
    id: docId,
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : ownerId,
    title:
      sanitizeSingleLineText(
        typeof raw.title === 'string' ? raw.title : 'Destacada',
        SCHEMA_BOUNDS.MAX_HIGHLIGHT_TITLE
      ) || 'Destacada',
    coverUrl: sanitizeStoredMediaUrl(
      typeof raw.coverUrl === 'string' ? raw.coverUrl : '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    items,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function subscribeUserHighlights(
  uid: string,
  onData: (highlights: StoryHighlight[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `publicProfiles/${safeUid}/highlights`;
  return subscribeSharedChannel<StoryHighlight[]>(
    `userHighlights:${safeUid}`,
    (emit) => {
      const q = query(collection(db, 'publicProfiles', safeUid, 'highlights'), limit(24));
      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs
            .map((d) =>
              projectStoryHighlight(d.id, safeUid, d.data() as Record<string, unknown>)
            )
            .sort((a, b) => toTimestampSeconds(b.updatedAt) - toTimestampSeconds(a.updatedAt));
          emit(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      );
    },
    onData
  );
}

export async function saveStoryToHighlight(
  uid: string,
  payload: {
    highlightId?: string;
    title?: string;
    item: StoryHighlightItem;
  }
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const cleanItem: StoryHighlightItem = {
    id: sanitizeSafeId(payload.item.id, `hi-${Date.now().toString(36)}`, 64),
    mediaType: assertAllowedEnum(
      payload.item.mediaType,
      VALID_STORY_MEDIA_TYPES,
      'tipo de historia'
    ),
    mediaUrl:
      payload.item.mediaType === 'text'
        ? ''
        : sanitizeStoredMediaUrl(payload.item.mediaUrl, SCHEMA_BOUNDS.MAX_MEDIA_URL),
    caption: sanitizeMultilineText(
      payload.item.caption || '',
      SCHEMA_BOUNDS.MAX_STORY_CAPTION
    ),
    bgGradient: sanitizeSafeId(payload.item.bgGradient || 'ember', 'ember', 40),
    createdAtMs: payload.item.createdAtMs || Date.now(),
  };

  if (payload.highlightId) {
    const safeHId = assertValidDocId(payload.highlightId, 'historia destacada');
    const path = `publicProfiles/${safeUid}/highlights/${safeHId}`;
    const ref = doc(db, 'publicProfiles', safeUid, 'highlights', safeHId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error('No se encontró la historia destacada.');
      }
      const existing = projectStoryHighlight(
        snap.id,
        safeUid,
        snap.data() as Record<string, unknown>
      );
      const mergedItems = [
        ...existing.items.filter((i) => i.id !== cleanItem.id),
        cleanItem,
      ].slice(-12);
      const nextCover =
        existing.coverUrl ||
        (cleanItem.mediaType === 'image'
          ? sanitizeStoredMediaUrl(cleanItem.mediaUrl, SCHEMA_BOUNDS.MAX_PHOTO_URL)
          : '');
      await updateDoc(ref, {
        ...(nextCover ? { coverUrl: nextCover } : {}),
        items: mergedItems,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const newHId = `hl-${Date.now().toString(36)}-${generateShortId(4)}`;
  const path = `publicProfiles/${safeUid}/highlights/${newHId}`;
  const cleanTitle =
    sanitizeSingleLineText(payload.title || 'Destacada', SCHEMA_BOUNDS.MAX_HIGHLIGHT_TITLE) ||
    'Destacada';
  const coverUrl =
    cleanItem.mediaType === 'image'
      ? sanitizeStoredMediaUrl(cleanItem.mediaUrl, SCHEMA_BOUNDS.MAX_PHOTO_URL)
      : '';

  try {
    await setDoc(doc(db, 'publicProfiles', safeUid, 'highlights', newHId), {
      ownerId: safeUid,
      title: cleanTitle,
      ...(coverUrl ? { coverUrl } : {}),
      items: [cleanItem],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserHighlight(uid: string, highlightId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeHId = assertValidDocId(highlightId, 'historia destacada');
  const path = `publicProfiles/${safeUid}/highlights/${safeHId}`;
  try {
    await deleteDoc(doc(db, 'publicProfiles', safeUid, 'highlights', safeHId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Direct Messaging & 3-Day Mutual Chat Streaks ---
export function getConversationId(uidA: string, uidB: string): string {
  const safeA = assertValidDocId(uidA, 'usuario');
  const safeB = assertValidDocId(uidB, 'usuario');
  if (safeA === safeB) {
    throw new Error('No puedes abrir un chat contigo mismo.');
  }
  return safeA < safeB ? `${safeA}__${safeB}` : `${safeB}__${safeA}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeMutualChatStreak(
  user1Days: string[],
  user2Days: string[],
  todayKey = getTodayKey()
): number {
  const set1 = new Set(user1Days.filter((d) => DATE_KEY_PATTERN.test(d)));
  const set2 = new Set(user2Days.filter((d) => DATE_KEY_PATTERN.test(d)));
  const mutual = new Set<string>();
  set1.forEach((d) => {
    if (set2.has(d)) mutual.add(d);
  });
  if (mutual.size === 0) return 0;

  let cursor = mutual.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  if (!mutual.has(cursor)) return 0;

  let count = 0;
  while (mutual.has(cursor)) {
    count++;
    cursor = shiftDateKey(cursor, -1);
  }
  return count;
}

function projectDirectConversation(
  docId: string,
  raw: Record<string, unknown>
): DirectConversation {
  const user1Days = Array.isArray(raw.user1Days)
    ? raw.user1Days.filter((d): d is string => typeof d === 'string' && DATE_KEY_PATTERN.test(d))
    : [];
  const user2Days = Array.isArray(raw.user2Days)
    ? raw.user2Days.filter((d): d is string => typeof d === 'string' && DATE_KEY_PATTERN.test(d))
    : [];
  const user1Id = typeof raw.user1Id === 'string' ? raw.user1Id : '';
  const user2Id = typeof raw.user2Id === 'string' ? raw.user2Id : '';
  const liveStreak = computeMutualChatStreak(user1Days, user2Days);

  return {
    id: docId,
    participants: Array.isArray(raw.participants)
      ? raw.participants.filter((p): p is string => typeof p === 'string')
      : [user1Id, user2Id].filter(Boolean),
    user1Id,
    user2Id,
    user1Name: sanitizeSingleLineText(
      typeof raw.user1Name === 'string' ? raw.user1Name : 'Atleta',
      SCHEMA_BOUNDS.MAX_DISPLAY_NAME
    ),
    user2Name: sanitizeSingleLineText(
      typeof raw.user2Name === 'string' ? raw.user2Name : 'Atleta',
      SCHEMA_BOUNDS.MAX_DISPLAY_NAME
    ),
    user1Username:
      typeof raw.user1Username === 'string' ? raw.user1Username : '',
    user2Username:
      typeof raw.user2Username === 'string' ? raw.user2Username : '',
    user1Photo: sanitizeStoredMediaUrl(
      typeof raw.user1Photo === 'string' ? raw.user1Photo : '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    user2Photo: sanitizeStoredMediaUrl(
      typeof raw.user2Photo === 'string' ? raw.user2Photo : '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    user1Verified: Boolean(raw.user1Verified),
    user2Verified: Boolean(raw.user2Verified),
    user1Days,
    user2Days,
    lastMessageText: sanitizeSingleLineText(
      typeof raw.lastMessageText === 'string' ? raw.lastMessageText : '',
      300
    ),
    lastSenderId: typeof raw.lastSenderId === 'string' ? raw.lastSenderId : '',
    lastMessageAt: raw.lastMessageAt,
    streakCount: liveStreak,
    lastCelebratedStreak:
      typeof raw.lastCelebratedStreak === 'number' && Number.isFinite(raw.lastCelebratedStreak)
        ? Math.max(0, Math.round(raw.lastCelebratedStreak))
        : 0,
    updatedAt: raw.updatedAt,
  };
}

function projectDirectMessage(docId: string, raw: Record<string, unknown>): DirectMessage {
  const mediaType = VALID_DM_MEDIA_TYPES.has(raw.mediaType as DirectMessageMediaType)
    ? (raw.mediaType as DirectMessageMediaType)
    : 'text';
  const reactions: Record<string, string[]> = {};
  if (raw.reactions && typeof raw.reactions === 'object' && !Array.isArray(raw.reactions)) {
    for (const [emoji, list] of Object.entries(raw.reactions as Record<string, unknown>)) {
      if (Array.isArray(list)) {
        const uids = list.filter((u): u is string => typeof u === 'string');
        if (uids.length > 0) reactions[emoji.slice(0, 12)] = uids;
      }
    }
  }
  return {
    id: docId,
    conversationId: typeof raw.conversationId === 'string' ? raw.conversationId : '',
    participants: Array.isArray(raw.participants)
      ? raw.participants.filter((p): p is string => typeof p === 'string')
      : [],
    senderId: typeof raw.senderId === 'string' ? raw.senderId : '',
    text: sanitizeMultilineText(
      typeof raw.text === 'string' ? raw.text : '',
      SCHEMA_BOUNDS.MAX_DM_TEXT
    ),
    mediaType,
    mediaUrl:
      mediaType === 'text'
        ? ''
        : sanitizeStoredMediaUrl(
            typeof raw.mediaUrl === 'string' ? raw.mediaUrl : '',
            SCHEMA_BOUNDS.MAX_DM_MEDIA_URL
          ),
    ...(Object.keys(reactions).length > 0 ? { reactions } : {}),
    ...(typeof raw.replyToId === 'string' && raw.replyToId
      ? { replyToId: raw.replyToId }
      : {}),
    ...(typeof raw.replyToText === 'string' && raw.replyToText
      ? { replyToText: sanitizeSingleLineText(raw.replyToText, 160) }
      : {}),
    createdAt: raw.createdAt,
  };
}

export function subscribeUserConversations(
  uid: string,
  onData: (conversations: DirectConversation[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = 'conversations';
  return subscribeSharedChannel<DirectConversation[]>(
    `userConversations:${safeUid}`,
    (emit) => {
      const q = query(
        collection(db, 'conversations'),
        where('participants', 'array-contains', safeUid),
        limit(60)
      );
      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs
            .map((d) => projectDirectConversation(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => toTimestampSeconds(b.updatedAt) - toTimestampSeconds(a.updatedAt));
          emit(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      );
    },
    onData
  );
}

export function subscribeConversationMessages(
  convId: string,
  myUid: string,
  onData: (messages: DirectMessage[]) => void
): () => void {
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeMyUid = assertValidDocId(myUid, 'usuario');
  const path = `conversations/${safeConvId}/messages`;
  const q = query(
    collection(db, 'conversations', safeConvId, 'messages'),
    where('conversationId', '==', safeConvId),
    where('participants', 'array-contains', safeMyUid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectDirectMessage(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => toTimestampSeconds(a.createdAt) - toTimestampSeconds(b.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function sendDirectMessage(payload: {
  senderProfile: PublicProfile | UserProfile;
  senderVerified: boolean;
  recipient: PublicProfile;
  mediaType: DirectMessageMediaType;
  text?: string;
  mediaUrl?: string;
  replyToId?: string;
  replyToText?: string;
}): Promise<{ streakCount: number; celebratedMilestone: number | null }> {
  const senderUid = assertValidDocId(payload.senderProfile.uid, 'remitente');
  const recipientUid = assertValidDocId(payload.recipient.uid, 'destinatario');
  requireVerifiedSession(senderUid);

  const mediaType = assertAllowedEnum(
    payload.mediaType,
    VALID_DM_MEDIA_TYPES,
    'tipo de mensaje'
  );
  const cleanText = sanitizeMultilineText(
    payload.text || '',
    SCHEMA_BOUNDS.MAX_DM_TEXT
  );
  const cleanMediaUrl =
    mediaType === 'text'
      ? ''
      : sanitizeStoredMediaUrl(payload.mediaUrl || '', SCHEMA_BOUNDS.MAX_DM_MEDIA_URL);

  if (mediaType === 'text' && !cleanText) {
    throw new Error('Escribe un mensaje antes de enviar.');
  }
  if ((mediaType === 'image' || mediaType === 'audio') && !cleanMediaUrl) {
    throw new Error('Adjunta una foto o nota de voz válida.');
  }

  const convId = getConversationId(senderUid, recipientUid);
  const isSenderUser1 = senderUid < recipientUid;
  const user1Id = isSenderUser1 ? senderUid : recipientUid;
  const user2Id = isSenderUser1 ? recipientUid : senderUid;

  const convRef = doc(db, 'conversations', convId);
  const msgId = `msg-${Date.now().toString(36)}-${generateShortId(5)}`;
  const msgRef = doc(db, 'conversations', convId, 'messages', msgId);
  const path = `conversations/${convId}/messages/${msgId}`;
  const todayKey = getTodayKey();

  try {
    const convSnap = await getDoc(convRef);
    const existing = convSnap.exists()
      ? projectDirectConversation(convSnap.id, convSnap.data() as Record<string, unknown>)
      : null;

    const prevU1Days = existing?.user1Days || [];
    const prevU2Days = existing?.user2Days || [];

    const appendDay = (days: string[]) => {
      const next = Array.from(new Set([...days, todayKey])).sort();
      return next.slice(-60);
    };

    const nextU1Days = isSenderUser1 ? appendDay(prevU1Days) : prevU1Days;
    const nextU2Days = isSenderUser1 ? prevU2Days : appendDay(prevU2Days);
    const nextStreak = computeMutualChatStreak(nextU1Days, nextU2Days, todayKey);
    const prevCelebrated = existing?.lastCelebratedStreak || 0;

    const crossedMilestone =
      STREAK_CELEBRATION_MILESTONES.filter(
        (m) => nextStreak >= m && m > prevCelebrated
      ).pop() ?? null;

    const senderPhoto = sanitizeStoredMediaUrl(
      payload.senderProfile.photoUrl || '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    );
    const senderName =
      sanitizeSingleLineText(
        payload.senderProfile.displayName,
        SCHEMA_BOUNDS.MAX_DISPLAY_NAME
      ) || 'Atleta';
    const senderUsername = normalizeUsername(
      payload.senderProfile.username || senderName,
      senderUid
    );

    const recipientPhoto = sanitizeStoredMediaUrl(
      payload.recipient.photoUrl || '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    );
    const recipientName =
      sanitizeSingleLineText(
        payload.recipient.displayName,
        SCHEMA_BOUNDS.MAX_DISPLAY_NAME
      ) || 'Atleta';
    const recipientUsername = normalizeUsername(
      payload.recipient.username || recipientName,
      recipientUid
    );

    const lastPreview =
      mediaType === 'image'
        ? cleanText
          ? `📷 ${cleanText}`
          : '📷 Foto enviada'
        : mediaType === 'audio'
        ? '🎤 Nota de voz'
        : cleanText;

    const convBody: Record<string, unknown> = {
      participants: [user1Id, user2Id],
      user1Id,
      user2Id,
      user1Name: isSenderUser1 ? senderName : recipientName,
      user2Name: isSenderUser1 ? recipientName : senderName,
      user1Username: isSenderUser1 ? senderUsername : recipientUsername,
      user2Username: isSenderUser1 ? recipientUsername : senderUsername,
      user1Photo: isSenderUser1 ? senderPhoto : recipientPhoto,
      user2Photo: isSenderUser1 ? recipientPhoto : senderPhoto,
      user1Verified: isSenderUser1
        ? payload.senderVerified
        : payload.recipient.isVerifiedPro,
      user2Verified: isSenderUser1
        ? payload.recipient.isVerifiedPro
        : payload.senderVerified,
      user1Days: nextU1Days,
      user2Days: nextU2Days,
      lastMessageText: lastPreview.slice(0, 300),
      lastSenderId: senderUid,
      lastMessageAt: serverTimestamp(),
      streakCount: nextStreak,
      lastCelebratedStreak: crossedMilestone ?? prevCelebrated,
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    if (existing) {
      batch.update(convRef, convBody);
    } else {
      batch.set(convRef, convBody);
    }

    const cleanReplyId = payload.replyToId
      ? sanitizeSafeId(payload.replyToId, '', 128)
      : '';
    const cleanReplyText = payload.replyToText
      ? sanitizeSingleLineText(payload.replyToText, 160)
      : '';

    batch.set(msgRef, {
      conversationId: convId,
      participants: [user1Id, user2Id],
      senderId: senderUid,
      mediaType,
      ...(cleanText ? { text: cleanText } : {}),
      ...(cleanMediaUrl ? { mediaUrl: cleanMediaUrl } : {}),
      ...(cleanReplyId ? { replyToId: cleanReplyId } : {}),
      ...(cleanReplyText ? { replyToText: cleanReplyText } : {}),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      streakCount: nextStreak,
      celebratedMilestone: crossedMilestone,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDirectMessage(convId: string, messageId: string): Promise<void> {
  requireVerifiedSession();
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeMsgId = assertValidDocId(messageId, 'mensaje');
  const path = `conversations/${safeConvId}/messages/${safeMsgId}`;
  try {
    await deleteDoc(doc(db, 'conversations', safeConvId, 'messages', safeMsgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteDirectConversation(convId: string): Promise<void> {
  requireVerifiedSession();
  const safeConvId = assertValidDocId(convId, 'conversación');
  const path = `conversations/${safeConvId}`;
  try {
    await deleteDoc(doc(db, 'conversations', safeConvId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface PartnerTypingStatus {
  isTyping: boolean;
  replying: boolean;
  updatedAtMs: number | null;
}

export async function setConversationTypingStatus(
  convId: string,
  uid: string,
  isTyping: boolean,
  replying = false
): Promise<void> {
  try {
    requireVerifiedSession(uid);
    const safeConvId = assertValidDocId(convId, 'conversación');
    const safeUid = assertValidDocId(uid, 'usuario');
    await setDoc(doc(db, 'conversations', safeConvId, 'typing', safeUid), {
      conversationId: safeConvId,
      userId: safeUid,
      isTyping: Boolean(isTyping),
      replying: Boolean(isTyping && replying),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ephemeral typing indicator: fail silently when offline or before rules propagate
  }
}

export function subscribePartnerTypingStatus(
  convId: string,
  partnerUid: string,
  onData: (status: PartnerTypingStatus) => void
): () => void {
  let safeConvId = '';
  let safePartnerUid = '';
  try {
    safeConvId = assertValidDocId(convId, 'conversación');
    safePartnerUid = assertValidDocId(partnerUid, 'atleta');
  } catch {
    onData({ isTyping: false, replying: false, updatedAtMs: null });
    return () => {};
  }

  return onSnapshot(
    doc(db, 'conversations', safeConvId, 'typing', safePartnerUid),
    (snap) => {
      if (!snap.exists()) {
        onData({ isTyping: false, replying: false, updatedAtMs: null });
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      const updatedAtMs = toTimestampMs(raw.updatedAt);
      const isFresh =
        updatedAtMs === null || Date.now() - updatedAtMs <= 12_000;
      onData({
        isTyping: Boolean(raw.isTyping) && isFresh,
        replying: Boolean(raw.replying) && Boolean(raw.isTyping) && isFresh,
        updatedAtMs,
      });
    },
    () => {
      onData({ isTyping: false, replying: false, updatedAtMs: null });
    }
  );
}

export async function toggleMessageReaction(
  convId: string,
  messageId: string,
  emoji: string,
  uid: string
): Promise<void> {
  requireVerifiedSession(uid);
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeMsgId = assertValidDocId(messageId, 'mensaje');
  const safeUid = assertValidDocId(uid, 'usuario');
  const cleanEmoji = emoji.trim().slice(0, 12);
  if (!cleanEmoji) return;

  const ref = doc(db, 'conversations', safeConvId, 'messages', safeMsgId);
  const path = `conversations/${safeConvId}/messages/${safeMsgId}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const raw = snap.data() as Record<string, unknown>;
    const current =
      raw.reactions && typeof raw.reactions === 'object' && !Array.isArray(raw.reactions)
        ? ({ ...(raw.reactions as Record<string, unknown>) } as Record<string, string[]>)
        : {};

    const existingList = Array.isArray(current[cleanEmoji])
      ? current[cleanEmoji].filter((u): u is string => typeof u === 'string')
      : [];

    if (existingList.includes(safeUid)) {
      const nextList = existingList.filter((u) => u !== safeUid);
      if (nextList.length === 0) {
        delete current[cleanEmoji];
      } else {
        current[cleanEmoji] = nextList;
      }
    } else if (Object.keys(current).length < 12 || cleanEmoji in current) {
      current[cleanEmoji] = [...existingList, safeUid];
    }

    await updateDoc(ref, { reactions: current });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ==========================================
// WebRTC 1-on-1 Voice & Video Call Signaling
// ==========================================
function projectCallSession(id: string, raw: Record<string, unknown>): WebRtcCallSession {
  return {
    id,
    conversationId: typeof raw.conversationId === 'string' ? raw.conversationId : '',
    participants: Array.isArray(raw.participants)
      ? raw.participants.filter((x): x is string => typeof x === 'string')
      : [],
    callerId: typeof raw.callerId === 'string' ? raw.callerId : '',
    callerName: typeof raw.callerName === 'string' ? raw.callerName : undefined,
    callerPhoto: typeof raw.callerPhoto === 'string' ? raw.callerPhoto : undefined,
    calleeId: typeof raw.calleeId === 'string' ? raw.calleeId : '',
    calleeName: typeof raw.calleeName === 'string' ? raw.calleeName : undefined,
    callType: VALID_CALL_TYPES.has(raw.callType as CallType)
      ? (raw.callType as CallType)
      : 'audio',
    status: VALID_CALL_STATUSES.has(raw.status as CallStatus)
      ? (raw.status as CallStatus)
      : 'ended',
    offerSdp: typeof raw.offerSdp === 'string' ? raw.offerSdp : undefined,
    answerSdp: typeof raw.answerSdp === 'string' ? raw.answerSdp : undefined,
    audioOnlyFallback: typeof raw.audioOnlyFallback === 'boolean' ? raw.audioOnlyFallback : false,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export async function createCallSession(payload: {
  callerProfile: UserProfile;
  callee: PublicProfile;
  callType: CallType;
  offerSdp: string;
}): Promise<{ convId: string; callId: string }> {
  requireVerifiedSession(payload.callerProfile.uid);
  const callerId = assertValidDocId(payload.callerProfile.uid, 'usuario');
  const calleeId = assertValidDocId(payload.callee.uid, 'destinatario');
  if (callerId === calleeId) {
    throw new Error('No puedes llamarte a ti mismo.');
  }
  const convId = getConversationId(callerId, calleeId);
  const participants = callerId < calleeId ? [callerId, calleeId] : [calleeId, callerId];
  const callType = assertAllowedEnum(payload.callType, VALID_CALL_TYPES, 'tipo de llamada');
  const offerSdp = String(payload.offerSdp || '').slice(0, SCHEMA_BOUNDS.MAX_CALL_SDP);
  if (!offerSdp) {
    throw new Error('No se pudo generar la señal inicial de llamada.');
  }

  const callId = `call-${Date.now().toString(36)}-${generateShortId(4)}`;
  const path = `conversations/${convId}/calls/${callId}`;
  const cleanCallerName = sanitizeSingleLineText(
    payload.callerProfile.displayName || 'Atleta',
    SCHEMA_BOUNDS.MAX_DISPLAY_NAME
  );
  const cleanCalleeName = sanitizeSingleLineText(
    payload.callee.displayName || 'Atleta',
    SCHEMA_BOUNDS.MAX_DISPLAY_NAME
  );
  const cleanCallerPhoto = sanitizeStoredMediaUrl(
    payload.callerProfile.photoUrl || '',
    SCHEMA_BOUNDS.MAX_PHOTO_URL
  );

  try {
    await setDoc(doc(db, 'conversations', convId, 'calls', callId), {
      conversationId: convId,
      participants,
      callerId,
      ...(cleanCallerName ? { callerName: cleanCallerName } : {}),
      ...(cleanCallerPhoto ? { callerPhoto: cleanCallerPhoto } : {}),
      calleeId,
      ...(cleanCalleeName ? { calleeName: cleanCalleeName } : {}),
      callType,
      status: 'ringing',
      offerSdp,
      audioOnlyFallback: callType === 'audio',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { convId, callId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeCallSession(
  convId: string,
  callId: string,
  onData: (session: WebRtcCallSession | null) => void
): () => void {
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeCallId = assertValidDocId(callId, 'llamada');
  const path = `conversations/${safeConvId}/calls/${safeCallId}`;
  return onSnapshot(
    doc(db, 'conversations', safeConvId, 'calls', safeCallId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(projectCallSession(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeConversationCalls(
  convId: string,
  uid: string,
  onData: (calls: WebRtcCallSession[]) => void
): () => void {
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `conversations/${safeConvId}/calls`;
  const q = query(
    collection(db, 'conversations', safeConvId, 'calls'),
    where('participants', 'array-contains', safeUid),
    where('conversationId', '==', safeConvId),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => projectCallSession(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (toTimestampMs(b.updatedAt) || 0) - (toTimestampMs(a.updatedAt) || 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function acceptCallWithAnswer(
  convId: string,
  callId: string,
  answerSdp: string
): Promise<void> {
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeCallId = assertValidDocId(callId, 'llamada');
  const cleanAnswer = String(answerSdp || '').slice(0, SCHEMA_BOUNDS.MAX_CALL_SDP);
  if (!cleanAnswer) {
    throw new Error('Respuesta WebRTC vacía.');
  }
  const path = `conversations/${safeConvId}/calls/${safeCallId}`;
  try {
    await updateDoc(doc(db, 'conversations', safeConvId, 'calls', safeCallId), {
      status: 'active',
      answerSdp: cleanAnswer,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCallAudioFallback(
  convId: string,
  callId: string,
  audioOnlyFallback: boolean
): Promise<void> {
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeCallId = assertValidDocId(callId, 'llamada');
  const path = `conversations/${safeConvId}/calls/${safeCallId}`;
  try {
    await updateDoc(doc(db, 'conversations', safeConvId, 'calls', safeCallId), {
      audioOnlyFallback: Boolean(audioOnlyFallback),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endOrDeclineCallSession(
  convId: string,
  callId: string,
  status: Extract<CallStatus, 'ended' | 'declined' | 'missed'>
): Promise<void> {
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeCallId = assertValidDocId(callId, 'llamada');
  const path = `conversations/${safeConvId}/calls/${safeCallId}`;
  try {
    await updateDoc(doc(db, 'conversations', safeConvId, 'calls', safeCallId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addCallIceCandidate(payload: {
  convId: string;
  callId: string;
  participants: string[];
  senderId: string;
  candidateJson: string;
}): Promise<void> {
  requireVerifiedSession(payload.senderId);
  const safeConvId = assertValidDocId(payload.convId, 'conversación');
  const safeCallId = assertValidDocId(payload.callId, 'llamada');
  const safeSenderId = assertValidDocId(payload.senderId, 'usuario');
  const cleanCand = String(payload.candidateJson || '').slice(
    0,
    SCHEMA_BOUNDS.MAX_ICE_CANDIDATE
  );
  if (cleanCand.length < 2) return;
  const candId = `ice-${Date.now().toString(36)}-${generateShortId(4)}`;
  const path = `conversations/${safeConvId}/calls/${safeCallId}/candidates/${candId}`;
  try {
    await setDoc(
      doc(db, 'conversations', safeConvId, 'calls', safeCallId, 'candidates', candId),
      {
        conversationId: safeConvId,
        callId: safeCallId,
        participants: payload.participants,
        senderId: safeSenderId,
        candidateJson: cleanCand,
        createdAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeCallIceCandidates(
  convId: string,
  callId: string,
  uid: string,
  onData: (candidates: WebRtcIceCandidateDoc[]) => void
): () => void {
  const safeConvId = assertValidDocId(convId, 'conversación');
  const safeCallId = assertValidDocId(callId, 'llamada');
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `conversations/${safeConvId}/calls/${safeCallId}/candidates`;
  const q = query(
    collection(db, 'conversations', safeConvId, 'calls', safeCallId, 'candidates'),
    where('participants', 'array-contains', safeUid),
    where('conversationId', '==', safeConvId),
    where('callId', '==', safeCallId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: WebRtcIceCandidateDoc[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          conversationId: typeof raw.conversationId === 'string' ? raw.conversationId : '',
          callId: typeof raw.callId === 'string' ? raw.callId : '',
          participants: Array.isArray(raw.participants)
            ? raw.participants.filter((x): x is string => typeof x === 'string')
            : [],
          senderId: typeof raw.senderId === 'string' ? raw.senderId : '',
          candidateJson: typeof raw.candidateJson === 'string' ? raw.candidateJson : '',
          createdAt: raw.createdAt,
        };
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
