import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, requireVerifiedSession } from '../../firebase';
import {
  ADMIN_EMAIL,
  BlockedUserRecord,
  CommentMediaType,
  COMMUNITY_BOUNDS,
  CommunityAuthorTier,
  CommunityCategory,
  CommunityComment,
  CommunityPost,
  CommunityStudy,
  ContentReport,
  PostMediaType,
  ReactionKind,
  ReportReason,
  ReportTargetType,
  SCHEMA_BOUNDS,
  STUDY_BOUNDS,
  StudyEvidenceLevel,
  StudyTopic,
  UserProfile,
  VideoFormat,
} from '../../types';
import { sanitizeStoredMediaUrl } from '../../utils/mediaUtils';
import {
  assertAllowedEnum,
  assertValidDocId,
  generateShortId,
  getEffectiveTier,
  normalizeUsername,
  projectCommunityComment,
  projectCommunityPost,
  projectCommunityStudy,
  SAFE_ID_PATTERN,
  sanitizeHttpsUrl,
  sanitizeMultilineText,
  sanitizeSingleLineText,
  toTimestampSeconds,
  VALID_AUTHOR_TIERS,
  VALID_COMMENT_MEDIA_TYPES,
  VALID_COMMUNITY_CATEGORIES,
  VALID_EVIDENCE_LEVELS,
  VALID_POST_MEDIA_TYPES,
  VALID_REPORT_REASONS,
  VALID_REPORT_TARGET_TYPES,
  VALID_STUDY_TOPICS,
  VALID_VIDEO_FORMATS,
} from './validatorsAndNormalizers';

// --- Community, Pro Verification & Social Feed Functions ---
export function canAccessCommunity(profile: UserProfile, userEmail: string): boolean {
  if (userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase()) return true;
  const tier = getEffectiveTier(profile);
  return tier === 'pro' || tier === 'elite';
}

export function resolveCommunityAuthorTier(
  profile: UserProfile,
  userEmail: string
): CommunityAuthorTier {
  if (userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase()) return 'coach';
  const tier = getEffectiveTier(profile);
  if (tier === 'elite') return 'elite';
  if (tier === 'pro') return 'pro';
  return 'promedio';
}

export function subscribeCommunityPosts(
  canViewProElite: boolean,
  onData: (posts: CommunityPost[]) => void
): () => void {
  const path = 'communityPosts';
  const q = canViewProElite
    ? query(
        collection(db, 'communityPosts'),
        where('audience', 'in', ['all_members', 'pro_elite']),
        limit(80)
      )
    : query(
        collection(db, 'communityPosts'),
        where('audience', '==', 'all_members'),
        limit(80)
      );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectCommunityPost(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return toTimestampSeconds(b.createdAt) - toTimestampSeconds(a.createdAt);
        });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchLatestCommunityPosts(
  canViewProElite: boolean
): Promise<CommunityPost[]> {
  const path = 'communityPosts';
  const q = canViewProElite
    ? query(
        collection(db, 'communityPosts'),
        where('audience', 'in', ['all_members', 'pro_elite']),
        limit(80)
      )
    : query(
        collection(db, 'communityPosts'),
        where('audience', '==', 'all_members'),
        limit(80)
      );
  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => projectCommunityPost(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return toTimestampSeconds(b.createdAt) - toTimestampSeconds(a.createdAt);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function createCommunityPost(payload: {
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhotoUrl?: string;
  authorTier: CommunityAuthorTier;
  authorVerified: boolean;
  audience?: 'all_members' | 'pro_elite';
  category: CommunityCategory;
  mediaType?: PostMediaType;
  videoFormat?: VideoFormat;
  mediaUrl?: string;
  content: string;
  workoutSummary?: string;
}): Promise<void> {
  requireVerifiedSession(payload.authorId);
  const safeAuthorId = assertValidDocId(payload.authorId, 'autor');
  const category = assertAllowedEnum(
    payload.category,
    VALID_COMMUNITY_CATEGORIES,
    'categoría'
  );
  const authorTier = assertAllowedEnum(
    payload.authorTier,
    VALID_AUTHOR_TIERS,
    'nivel de autor'
  );
  const mediaType = assertAllowedEnum(
    payload.mediaType || 'none',
    VALID_POST_MEDIA_TYPES,
    'tipo multimedia'
  );

  const postId = `post-${Date.now().toString(36)}-${generateShortId(6)}`;
  const path = `communityPosts/${postId}`;

  const cleanContent = sanitizeMultilineText(
    payload.content,
    COMMUNITY_BOUNDS.MAX_POST_CONTENT
  );
  const rawMediaUrl = (payload.mediaUrl || '').trim();
  if (mediaType === 'video' && rawMediaUrl && !rawMediaUrl.startsWith('data:video/')) {
    if (!sanitizeHttpsUrl(rawMediaUrl)) {
      throw new Error('El enlace de video debe comenzar estrictamente con https:// y ser válido.');
    }
  }
  const cleanMediaUrl =
    mediaType === 'none'
      ? ''
      : sanitizeStoredMediaUrl(rawMediaUrl, SCHEMA_BOUNDS.MAX_MEDIA_URL);

  if (mediaType !== 'none' && !cleanMediaUrl) {
    throw new Error('Adjunta una imagen o video válido (https:// o archivo compatible).');
  }
  if (!cleanContent && mediaType === 'none') {
    throw new Error('Escribe un mensaje o adjunta una foto/video para publicar.');
  }

  const videoFormat =
    mediaType === 'video'
      ? assertAllowedEnum(payload.videoFormat || 'long', VALID_VIDEO_FORMATS, 'formato de video')
      : undefined;

  const cleanSummary = sanitizeSingleLineText(
    payload.workoutSummary || '',
    COMMUNITY_BOUNDS.MAX_WORKOUT_SUMMARY
  );
  const safePhoto = sanitizeStoredMediaUrl(
    payload.authorPhotoUrl || '',
    SCHEMA_BOUNDS.MAX_PHOTO_URL
  );
  const cleanName =
    sanitizeSingleLineText(payload.authorName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME) || 'Atleta';
  const cleanUsername = normalizeUsername(payload.authorUsername || cleanName, safeAuthorId);

  const docBody: Record<string, unknown> = {
    authorId: safeAuthorId,
    authorName: cleanName,
    authorUsername: cleanUsername,
    authorPhotoUrl: safePhoto,
    authorTier,
    authorVerified: Boolean(payload.authorVerified),
    audience: payload.audience === 'pro_elite' ? 'pro_elite' : 'all_members',
    category,
    mediaType,
    ...(videoFormat ? { videoFormat } : {}),
    ...(cleanMediaUrl ? { mediaUrl: cleanMediaUrl } : {}),
    content: cleanContent,
    isPinned: false,
    likesCount: 0,
    dislikesCount: 0,
    commentsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanSummary) {
    docBody.workoutSummary = cleanSummary;
  }

  try {
    await setDoc(doc(db, 'communityPosts', postId), docBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function togglePinCommunityPost(
  postId: string,
  nextPinned: boolean
): Promise<void> {
  requireVerifiedSession();
  const safePostId = assertValidDocId(postId, 'publicación');
  const path = `communityPosts/${safePostId}`;
  try {
    await updateDoc(doc(db, 'communityPosts', safePostId), {
      isPinned: Boolean(nextPinned),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  requireVerifiedSession();
  const safePostId = assertValidDocId(postId, 'publicación');
  const path = `communityPosts/${safePostId}`;
  try {
    await deleteDoc(doc(db, 'communityPosts', safePostId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserPostReactions(
  postIds: string[],
  uid: string
): Promise<Map<string, ReactionKind>> {
  const safeUid = assertValidDocId(uid, 'usuario');
  const reactions = new Map<string, ReactionKind>();
  const slice = postIds.filter((id) => SAFE_ID_PATTERN.test(id)).slice(0, 60);
  await Promise.all(
    slice.map(async (postId) => {
      try {
        const snap = await getDoc(doc(db, 'communityPosts', postId, 'reactions', safeUid));
        if (snap.exists()) {
          const rawType = snap.data()?.type;
          reactions.set(postId, rawType === 'dislike' ? 'dislike' : 'like');
        }
      } catch {
        // Ignore individual reaction lookup failure
      }
    })
  );
  return reactions;
}

export async function toggleCommunityReaction(
  postId: string,
  uid: string,
  currentReaction: ReactionKind | null,
  nextReaction: ReactionKind
): Promise<void> {
  requireVerifiedSession(uid);
  const safePostId = assertValidDocId(postId, 'publicación');
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `communityPosts/${safePostId}/reactions/${safeUid}`;
  const reactionRef = doc(db, 'communityPosts', safePostId, 'reactions', safeUid);
  const postRef = doc(db, 'communityPosts', safePostId);
  const batch = writeBatch(db);

  let opType = OperationType.CREATE;

  if (currentReaction === null) {
    batch.set(reactionRef, {
      postId: safePostId,
      userId: safeUid,
      type: nextReaction,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      ...(nextReaction === 'like'
        ? { likesCount: increment(1) }
        : { dislikesCount: increment(1) }),
      updatedAt: serverTimestamp(),
    });
    opType = OperationType.CREATE;
  } else if (currentReaction === nextReaction) {
    batch.delete(reactionRef);
    batch.update(postRef, {
      ...(nextReaction === 'like'
        ? { likesCount: increment(-1) }
        : { dislikesCount: increment(-1) }),
      updatedAt: serverTimestamp(),
    });
    opType = OperationType.DELETE;
  } else {
    batch.update(reactionRef, { type: nextReaction });
    batch.update(postRef, {
      likesCount: increment(nextReaction === 'like' ? 1 : -1),
      dislikesCount: increment(nextReaction === 'dislike' ? 1 : -1),
      updatedAt: serverTimestamp(),
    });
    opType = OperationType.UPDATE;
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, opType, path);
  }
}

export function subscribePostComments(
  postId: string,
  onData: (comments: CommunityComment[]) => void
): () => void {
  const safePostId = assertValidDocId(postId, 'publicación');
  const path = `communityPosts/${safePostId}/comments`;
  const q = query(
    collection(db, 'communityPosts', safePostId, 'comments'),
    where('postId', '==', safePostId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectCommunityComment(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => toTimestampSeconds(a.createdAt) - toTimestampSeconds(b.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addCommunityComment(payload: {
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhotoUrl?: string;
  authorTier: CommunityAuthorTier;
  authorVerified: boolean;
  content: string;
  mediaType?: CommentMediaType;
  mediaUrl?: string;
}): Promise<void> {
  requireVerifiedSession(payload.authorId);
  const safePostId = assertValidDocId(payload.postId, 'publicación');
  const safeAuthorId = assertValidDocId(payload.authorId, 'autor');
  const authorTier = assertAllowedEnum(
    payload.authorTier,
    VALID_AUTHOR_TIERS,
    'nivel de autor'
  );
  const mediaType = assertAllowedEnum(
    payload.mediaType || 'none',
    VALID_COMMENT_MEDIA_TYPES,
    'tipo de comentario'
  );
  const cleanContent = sanitizeMultilineText(
    payload.content,
    COMMUNITY_BOUNDS.MAX_COMMENT_CONTENT
  );
  const cleanMediaUrl =
    mediaType === 'none'
      ? ''
      : sanitizeStoredMediaUrl(payload.mediaUrl || '', COMMUNITY_BOUNDS.MAX_COMMENT_MEDIA_URL);

  if (!cleanContent && (mediaType === 'none' || !cleanMediaUrl)) {
    throw new Error('Escribe un comentario o adjunta una foto o audio antes de enviar.');
  }

  const commentId = `cmt-${Date.now().toString(36)}-${generateShortId(6)}`;
  const path = `communityPosts/${safePostId}/comments/${commentId}`;

  const commentRef = doc(db, 'communityPosts', safePostId, 'comments', commentId);
  const postRef = doc(db, 'communityPosts', safePostId);
  const batch = writeBatch(db);
  const cleanName =
    sanitizeSingleLineText(payload.authorName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME) || 'Atleta';

  batch.set(commentRef, {
    postId: safePostId,
    authorId: safeAuthorId,
    authorName: cleanName,
    authorUsername: normalizeUsername(payload.authorUsername || cleanName, safeAuthorId),
    authorPhotoUrl: sanitizeStoredMediaUrl(
      payload.authorPhotoUrl || '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    authorTier,
    authorVerified: Boolean(payload.authorVerified),
    content: cleanContent,
    mediaType,
    ...(cleanMediaUrl ? { mediaUrl: cleanMediaUrl } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(postRef, {
    commentsCount: increment(1),
    syncCommentId: commentId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommunityComment(
  postId: string,
  commentId: string
): Promise<void> {
  requireVerifiedSession();
  const safePostId = assertValidDocId(postId, 'publicación');
  const safeCommentId = assertValidDocId(commentId, 'comentario');
  const path = `communityPosts/${safePostId}/comments/${safeCommentId}`;
  const commentRef = doc(db, 'communityPosts', safePostId, 'comments', safeCommentId);
  const postRef = doc(db, 'communityPosts', safePostId);
  const batch = writeBatch(db);

  batch.delete(commentRef);
  batch.update(postRef, {
    commentsCount: increment(-1),
    syncCommentId: safeCommentId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Scientific Training Studies (Pro & Elite Exclusive) ---
export function subscribeCommunityStudies(
  onData: (studies: CommunityStudy[]) => void
): () => void {
  const path = 'communityStudies';
  const q = query(
    collection(db, 'communityStudies'),
    where('audience', '==', 'pro_elite'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectCommunityStudy(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => toTimestampSeconds(b.createdAt) - toTimestampSeconds(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCommunityStudy(payload: {
  title: string;
  authors: string;
  journal: string;
  year: number;
  topic: StudyTopic;
  evidenceLevel: StudyEvidenceLevel;
  summary: string;
  practicalTakeaway: string;
  sourceUrl?: string;
}): Promise<void> {
  requireVerifiedSession();
  const topic = assertAllowedEnum(payload.topic, VALID_STUDY_TOPICS, 'tema');
  const evidenceLevel = assertAllowedEnum(
    payload.evidenceLevel,
    VALID_EVIDENCE_LEVELS,
    'nivel de evidencia'
  );
  const studyId = `study-${Date.now().toString(36)}-${generateShortId(6)}`;
  const path = `communityStudies/${studyId}`;

  const cleanTitle = sanitizeSingleLineText(payload.title, STUDY_BOUNDS.MAX_TITLE);
  const cleanAuthors = sanitizeSingleLineText(payload.authors, STUDY_BOUNDS.MAX_AUTHORS);
  const cleanJournal = sanitizeSingleLineText(payload.journal, STUDY_BOUNDS.MAX_JOURNAL);
  const cleanSummary = sanitizeMultilineText(payload.summary, STUDY_BOUNDS.MAX_SUMMARY);
  const cleanTakeaway = sanitizeMultilineText(
    payload.practicalTakeaway,
    STUDY_BOUNDS.MAX_TAKEAWAY
  );
  const cleanYear = Math.min(
    STUDY_BOUNDS.MAX_YEAR,
    Math.max(STUDY_BOUNDS.MIN_YEAR, Math.round(payload.year || new Date().getFullYear()))
  );
  const safeUrl = sanitizeHttpsUrl(payload.sourceUrl || '');

  if (!cleanTitle || !cleanAuthors || !cleanJournal || !cleanSummary || !cleanTakeaway) {
    throw new Error('Completa todos los campos requeridos del estudio científico.');
  }

  try {
    await setDoc(doc(db, 'communityStudies', studyId), {
      title: cleanTitle,
      authors: cleanAuthors,
      journal: cleanJournal,
      year: cleanYear,
      topic,
      evidenceLevel,
      audience: 'pro_elite',
      summary: cleanSummary,
      practicalTakeaway: cleanTakeaway,
      sourceUrl: safeUrl,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommunityStudy(studyId: string): Promise<void> {
  requireVerifiedSession();
  const safeStudyId = assertValidDocId(studyId, 'estudio');
  const path = `communityStudies/${safeStudyId}`;
  try {
    await deleteDoc(doc(db, 'communityStudies', safeStudyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Basic Community Moderation: Block Users & Submit Reports ---
export function subscribeBlockedUsers(
  uid: string,
  onData: (records: BlockedUserRecord[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/blockedUsers`;
  const q = query(
    collection(db, 'users', safeUid, 'blockedUsers'),
    where('userId', '==', safeUid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const records: BlockedUserRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: typeof data.userId === 'string' ? data.userId : safeUid,
            blockedId: typeof data.blockedId === 'string' ? data.blockedId : d.id,
            blockedName: sanitizeSingleLineText(
              typeof data.blockedName === 'string' ? data.blockedName : 'Usuario',
              SCHEMA_BOUNDS.MAX_DISPLAY_NAME
            ),
            blockedUsername: sanitizeSingleLineText(
              typeof data.blockedUsername === 'string' ? data.blockedUsername : '',
              SCHEMA_BOUNDS.MAX_USERNAME
            ),
            createdAt: data.createdAt,
          };
        })
        .sort((a, b) => toTimestampSeconds(b.createdAt) - toTimestampSeconds(a.createdAt));
      onData(records);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function blockUserAccount(
  uid: string,
  target: { uid: string; displayName?: string; username?: string }
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeTargetUid = assertValidDocId(target.uid, 'usuario a bloquear');
  if (safeUid === safeTargetUid) {
    throw new Error('No puedes bloquear tu propia cuenta.');
  }
  const path = `users/${safeUid}/blockedUsers/${safeTargetUid}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'blockedUsers', safeTargetUid), {
      userId: safeUid,
      blockedId: safeTargetUid,
      blockedName:
        sanitizeSingleLineText(target.displayName || 'Atleta', SCHEMA_BOUNDS.MAX_DISPLAY_NAME) ||
        'Atleta',
      blockedUsername: sanitizeSingleLineText(
        target.username || '',
        SCHEMA_BOUNDS.MAX_USERNAME
      ),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unblockUserAccount(uid: string, blockedUid: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeTargetUid = assertValidDocId(blockedUid, 'usuario bloqueado');
  const path = `users/${safeUid}/blockedUsers/${safeTargetUid}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'blockedUsers', safeTargetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitContentReport(payload: {
  reporterId: string;
  targetType: ReportTargetType;
  postId: string;
  commentId?: string;
  reportedUserId: string;
  reason: ReportReason;
  details?: string;
}): Promise<string> {
  requireVerifiedSession(payload.reporterId);
  const safeReporterId = assertValidDocId(payload.reporterId, 'reportante');
  const safePostId = assertValidDocId(payload.postId, 'publicación');
  const safeReportedUid = assertValidDocId(payload.reportedUserId, 'autor reportado');
  if (safeReporterId === safeReportedUid) {
    throw new Error('No puedes reportar tu propio contenido.');
  }
  const targetType = assertAllowedEnum(
    payload.targetType,
    VALID_REPORT_TARGET_TYPES,
    'tipo de contenido'
  );
  const reason = assertAllowedEnum(payload.reason, VALID_REPORT_REASONS, 'motivo del reporte');
  const safeCommentId = payload.commentId
    ? assertValidDocId(payload.commentId, 'comentario')
    : '';
  if (targetType === 'comment' && !safeCommentId) {
    throw new Error('Falta el identificador del comentario.');
  }
  const details = sanitizeSingleLineText(
    payload.details || '',
    SCHEMA_BOUNDS.MAX_REPORT_DETAILS
  );
  const reportId = `rep-${Date.now().toString(36)}-${generateShortId(5)}`;
  const path = `contentReports/${reportId}`;
  const docBody: Record<string, unknown> = {
    reporterId: safeReporterId,
    targetType,
    postId: safePostId,
    reportedUserId: safeReportedUid,
    reason,
    details,
    status: 'open',
    createdAt: serverTimestamp(),
  };
  if (safeCommentId) {
    docBody.commentId = safeCommentId;
  }
  try {
    await setDoc(doc(db, 'contentReports', reportId), docBody as Omit<ContentReport, 'id'>);
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
