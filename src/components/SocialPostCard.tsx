import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SectionSkeleton } from './ui';
import {
  Ban,
  Bookmark,
  Check,
  EyeOff,
  Film,
  Flag,
  Image as ImageIcon,
  Info,
  MessageCircle,
  Pin,
  Play,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  addCommunityComment,
  deleteCommunityComment,
  submitContentReport,
  subscribePostComments,
} from '../services/gymService';
import {
  recordCreatorVideoView,
  reportMonetizationAdEvent,
} from '../services/platformEvolutionService';
import {
  CommentMediaType,
  COMMUNITY_BOUNDS,
  CommunityAuthorTier,
  CommunityCategory,
  CommunityComment,
  CommunityPost,
  MembershipTier,
  MonetizationSettings,
  ReactionKind,
  ReportReason,
  SCHEMA_BOUNDS,
  UserProfile,
} from '../types';
import { resolveEffectiveMonetization } from '../utils/creatorEngine';
import {
  compressImageFile,
  getVideoPreviewThumbnail,
  parseEmbedVideoUrl,
  resolveMediaSrc,
} from '../utils/mediaUtils';
import { ShareActionMenu } from './ShareActionMenu';
import { SocialAvatar, VerifiedBadge } from './VerifiedBadge';
import { VoiceRecorderButton } from './VoiceRecorderButton';

const ALLOWED_COMMENT_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const REPORT_REASON_OPTIONS: { id: ReportReason; label: string }[] = [
  { id: 'spam', label: 'Spam o publicidad' },
  { id: 'contenido_inapropiado', label: 'Contenido inapropiado' },
  { id: 'acoso', label: 'Acoso o falta de respeto' },
];

export const CATEGORY_LABELS: Record<CommunityCategory, string> = {
  entrenamiento: 'Entreno',
  logro: 'Logro',
  pregunta: 'Pregunta',
  anuncio: 'Aviso Coach',
};

export const TIER_BADGE_TEXT: Record<CommunityAuthorTier, string> = {
  coach: 'Coach Alba',
  elite: 'Elite',
  pro: 'Pro',
  promedio: 'Atleta',
};

export function formatRelativeTimeEs(ts: unknown): string {
  if (!ts || typeof ts !== 'object' || !('seconds' in ts)) {
    return 'Ahora';
  }
  const seconds = (ts as { seconds: number }).seconds;
  const diffSec = Math.max(0, Math.floor(Date.now() / 1000 - seconds));
  if (diffSec < 60) return 'Hace un momento';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return new Date(seconds * 1000).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
}

interface PostCommentsDrawerProps {
  postId: string;
  currentUser: UserProfile;
  isAdmin: boolean;
  myAuthorTier: CommunityAuthorTier;
  isCurrentVerified: boolean;
  blockedUidSet?: Set<string>;
  onOpenUserProfile: (uid: string) => void;
  onOpenMembership?: (tab: 'qr' | 'pro') => void;
}

export const PostCommentsDrawer: React.FC<PostCommentsDrawerProps> = ({
  postId,
  currentUser,
  isAdmin,
  myAuthorTier,
  isCurrentVerified,
  blockedUidSet,
  onOpenUserProfile,
  onOpenMembership,
}) => {
  const canUploadCommentPhoto = Boolean(isAdmin || myAuthorTier !== 'promedio');
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [replyMediaType, setReplyMediaType] = useState<CommentMediaType>('none');
  const [replyMediaUrl, setReplyMediaUrl] = useState('');
  const [processingMedia, setProcessingMedia] = useState(false);
  const [replyTrap, setReplyTrap] = useState('');
  const [sending, setSending] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [commentReportReason, setCommentReportReason] = useState<ReportReason>('spam');
  const [commentReportBusy, setCommentReportBusy] = useState(false);
  const [reportedCommentIds, setReportedCommentIds] = useState<Set<string>>(() => new Set());
  const lastReplyAtRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribePostComments(postId, (items) => {
      setComments(items);
      setLoading(false);
    });
    return () => unsub();
  }, [postId]);

  const visibleComments = useMemo(
    () =>
      blockedUidSet && blockedUidSet.size > 0
        ? comments.filter((c) => !blockedUidSet.has(c.authorId))
        : comments,
    [comments, blockedUidSet]
  );

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!canUploadCommentPhoto) {
      setErrMsg('Adjuntar fotos en comentarios es exclusivo de Alba Fitness Pro y Elite.');
      return;
    }
    if (!file) return;
    if (!ALLOWED_COMMENT_IMAGE_MIMES.has(file.type)) {
      setErrMsg('Formato no permitido. Sube una imagen PNG, JPG o WebP.');
      return;
    }
    setErrMsg('');
    setProcessingMedia(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 900,
        maxHeight: 900,
        maxBytes: 220_000,
      });
      setReplyMediaType('image');
      setReplyMediaUrl(compressed);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudo adjuntar la foto.');
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (replyTrap.trim() || sending || processingMedia) return;
    if (!replyText.trim() && replyMediaType === 'none') return;

    const now = Date.now();
    if (now - lastReplyAtRef.current < 2500) {
      setErrMsg('Espera unos segundos antes de enviar otro comentario.');
      return;
    }

    setSending(true);
    setErrMsg('');
    try {
      await addCommunityComment({
        postId,
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorUsername: currentUser.username,
        authorPhotoUrl: currentUser.photoUrl,
        authorTier: myAuthorTier,
        authorVerified: isCurrentVerified,
        content: replyText,
        mediaType: replyMediaType,
        mediaUrl: replyMediaUrl,
      });
      lastReplyAtRef.current = Date.now();
      setReplyText('');
      setReplyMediaType('none');
      setReplyMediaUrl('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudo enviar el comentario.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmitCommentReport = async (comment: CommunityComment) => {
    if (commentReportBusy) return;
    setCommentReportBusy(true);
    setErrMsg('');
    try {
      await submitContentReport({
        reporterId: currentUser.uid,
        targetType: 'comment',
        postId,
        commentId: comment.id,
        reportedUserId: comment.authorId,
        reason: commentReportReason,
      });
      setReportedCommentIds((prev) => {
        const next = new Set(prev);
        next.add(comment.id);
        return next;
      });
      setReportingCommentId(null);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudo enviar el reporte.');
    } finally {
      setCommentReportBusy(false);
    }
  };

  return (
    <div className="mt-4 pt-4 border-t border-[var(--alba-hairline)] space-y-3">
      {loading ? (
        <SectionSkeleton variant="inline" count={2} label="Cargando comentarios" />
      ) : visibleComments.length === 0 ? (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Sé el primero en comentar con texto, foto o nota de voz.
        </p>
      ) : (
        <div className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
          {visibleComments.map((c) => {
            const canDelete = isAdmin || c.authorId === currentUser.uid;
            const canReport = c.authorId !== currentUser.uid;
            const isReporting = reportingCommentId === c.id;
            const alreadyReported = reportedCommentIds.has(c.id);
            const resolvedCommentMedia = c.mediaUrl ? resolveMediaSrc(c.mediaUrl) : '';
            return (
              <div key={c.id} className="py-2.5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(c.authorId)}
                      className="shrink-0"
                    >
                      <SocialAvatar
                        src={c.authorPhotoUrl}
                        name={c.authorName}
                        sizeClass="w-8 h-8"
                      />
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile(c.authorId)}
                          className="font-semibold text-[#111315] dark:text-zinc-100 hover:underline inline-flex items-center gap-1"
                        >
                          {c.authorName}
                          <VerifiedBadge
                            verified={c.authorVerified}
                            isCoach={c.authorTier === 'coach'}
                          />
                        </button>
                        <span>· {TIER_BADGE_TEXT[c.authorTier]}</span>
                        <span>· {formatRelativeTimeEs(c.createdAt)}</span>
                      </p>
                      {c.content && (
                        <p className="text-xs sm:text-sm text-[#111315] dark:text-zinc-200 leading-relaxed break-words">
                          {c.content}
                        </p>
                      )}
                      {c.mediaType === 'image' && resolvedCommentMedia && (
                        <img
                          src={resolvedCommentMedia}
                          alt="Imagen de comentario"
                          loading="lazy"
                          decoding="async"
                          className="mt-1.5 max-h-52 rounded-xl object-cover border border-[var(--alba-hairline)]"
                        />
                      )}
                      {c.mediaType === 'audio' && resolvedCommentMedia && (
                        <audio
                          src={resolvedCommentMedia}
                          controls
                          preload="metadata"
                          className="mt-1.5 w-full max-w-xs h-9"
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {canReport && !alreadyReported && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportingCommentId((prev) => (prev === c.id ? null : c.id));
                          setCommentReportReason('spam');
                        }}
                        aria-label="Reportar comentario"
                        title="Reportar comentario"
                        className={`min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center transition-colors ${
                          isReporting
                            ? 'text-amber-600 bg-amber-500/10'
                            : 'text-zinc-400 hover:text-amber-600 hover:bg-amber-500/10'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {alreadyReported && (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 px-1.5">
                        <Check className="w-3 h-3" />
                        Reportado
                      </span>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          setErrMsg('');
                          try {
                            await deleteCommunityComment(postId, c.id);
                          } catch {
                            setErrMsg('No se pudo eliminar el comentario.');
                          }
                        }}
                        aria-label="Eliminar comentario"
                        className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-500 hover:bg-red-500/10 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isReporting && (
                  <div className="ml-10 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {REPORT_REASON_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCommentReportReason(opt.id)}
                          className={`min-h-[30px] px-2.5 rounded-lg text-xs font-semibold ${
                            commentReportReason === opt.id
                              ? 'bg-amber-600 text-white'
                              : 'bg-[var(--alba-surface)] text-zinc-700 dark:text-zinc-300 border border-[var(--alba-hairline)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={commentReportBusy}
                        onClick={() => void handleSubmitCommentReport(c)}
                        className="min-h-[30px] px-2.5 rounded-lg bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold disabled:opacity-50"
                      >
                        {commentReportBusy ? 'Enviando...' : 'Reportar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportingCommentId(null)}
                        className="min-h-[30px] px-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pending attachment preview */}
      {replyMediaType !== 'none' && replyMediaUrl && (
        <div className="relative inline-flex items-center gap-2 rounded-xl bg-[var(--alba-surface-subtle)] p-2 border border-[var(--alba-hairline)]">
          {replyMediaType === 'image' ? (
            <img
                  decoding="async"
                  loading="lazy"
              src={resolveMediaSrc(replyMediaUrl)}
              alt="Foto adjunta"
              className="h-16 w-16 rounded-lg object-cover"
            />
          ) : (
            <audio src={resolveMediaSrc(replyMediaUrl)} controls className="h-9 max-w-[230px]" />
          )}
          <button
            type="button"
            onClick={() => {
              setReplyMediaType('none');
              setReplyMediaUrl('');
            }}
            aria-label="Quitar adjunto"
            className="min-h-[30px] min-w-[30px] rounded-lg bg-black/10 dark:bg-white/10 flex items-center justify-center text-zinc-600 dark:text-zinc-200 hover:text-red-500"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 pt-1">
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={replyTrap}
          onChange={(e) => setReplyTrap(e.target.value)}
          className="sr-only"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void handlePhotoPick(e)}
          className="sr-only"
        />
        <button
          type="button"
          disabled={sending || processingMedia}
          onClick={() => {
            if (!canUploadCommentPhoto) {
              setErrMsg(
                'Las fotos en comentarios son para miembros Pro y Elite. Tu cuenta Promedio incluye texto y notas de voz.'
              );
              return;
            }
            fileInputRef.current?.click();
          }}
          title={canUploadCommentPhoto ? 'Adjuntar foto en comentario' : 'Adjuntar foto (Requiere Pro)'}
          aria-label={canUploadCommentPhoto ? 'Adjuntar foto en comentario' : 'Adjuntar foto (Requiere Pro)'}
          className={`min-h-[40px] min-w-[40px] rounded-xl border border-[var(--alba-hairline-strong)] inline-flex items-center justify-center shrink-0 ${
            canUploadCommentPhoto
              ? 'text-zinc-600 dark:text-zinc-300 hover:text-[#F04E23]'
              : 'text-zinc-400 dark:text-zinc-500 opacity-75'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
        </button>

        <VoiceRecorderButton
          disabled={sending || processingMedia}
          maxBytes={COMMUNITY_BOUNDS.MAX_COMMENT_MEDIA_URL - 10_000}
          maxSeconds={15}
          onRecorded={(audioUrl) => {
            setErrMsg('');
            setReplyMediaType('audio');
            setReplyMediaUrl(audioUrl);
          }}
          onError={setErrMsg}
        />

        <input
          type="text"
          maxLength={COMMUNITY_BOUNDS.MAX_COMMENT_CONTENT}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          placeholder="Comenta con texto o nota de voz..."
          className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm text-[var(--alba-ink)]"
        />
        <button
          type="submit"
          disabled={
            sending ||
            processingMedia ||
            (!replyText.trim() && replyMediaType === 'none')
          }
          aria-label="Enviar comentario"
          className="min-h-[42px] min-w-[42px] px-3 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center justify-center hover:opacity-90 disabled:opacity-45 shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
      {errMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-red-500">
          <span>{errMsg}</span>
          {!canUploadCommentPhoto && onOpenMembership && (
            <button
              type="button"
              onClick={() => onOpenMembership('pro')}
              className="px-2.5 py-1 rounded-lg bg-[#F04E23] text-white text-xs font-bold hover:bg-[#D94017]"
            >
              Pasar a Pro
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface SocialPostCardProps {
  post: CommunityPost;
  currentUser: UserProfile;
  isAdmin: boolean;
  myAuthorTier: CommunityAuthorTier;
  isCurrentVerified: boolean;
  myReaction: ReactionKind | null;
  reacting: boolean;
  defaultExpandedComments?: boolean;
  isVideoActive?: boolean;
  onActivateVideo?: (postId: string) => void;
  blockedUidSet?: Set<string>;
  monetizationSettings?: Partial<MonetizationSettings> | null;
  adFreeActive?: boolean;
  hideCounts?: boolean;
  isSaved?: boolean;
  whySeeingReasons?: string[];
  onToggleSave?: (postId: string) => void;
  onMarkInterested?: (post: CommunityPost) => void;
  onBlockUser?: (target: { uid: string; displayName?: string; username?: string }) => Promise<void>;
  onHidePost?: (post: CommunityPost) => void;
  onReact: (postId: string, nextReaction: ReactionKind) => void;
  onTogglePin?: (postId: string, nextPinned: boolean) => void;
  onDelete?: (postId: string) => void;
  onOpenUserProfile: (uid: string) => void;
  onOpenMembership?: (tab: 'qr' | 'pro') => void;
  onShareToChat?: (prefillText: string) => void;
}

export const SocialPostCard: React.FC<SocialPostCardProps> = React.memo(({
  post,
  currentUser,
  isAdmin,
  myAuthorTier,
  isCurrentVerified,
  myReaction,
  reacting,
  defaultExpandedComments = false,
  isVideoActive,
  onActivateVideo,
  blockedUidSet,
  monetizationSettings,
  adFreeActive = false,
  hideCounts = false,
  isSaved = false,
  whySeeingReasons,
  onToggleSave,
  onMarkInterested,
  onBlockUser,
  onHidePost,
  onReact,
  onTogglePin,
  onDelete,
  onOpenUserProfile,
  onOpenMembership,
  onShareToChat,
}) => {
  const isOnline = useOnlineStatus();
  const [expanded, setExpanded] = useState(defaultExpandedComments);
  const [whyOpen, setWhyOpen] = useState(false);
  const [interestedDone, setInterestedDone] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [modFeedback, setModFeedback] = useState('');
  const [localVideoLoaded, setLocalVideoLoaded] = useState(false);
  const [videoAdCleared, setVideoAdCleared] = useState(false);
  const [videoAdCountdown, setVideoAdCountdown] = useState(0);
  const watchedSecondsRef = useRef(0);
  const viewRecordedRef = useRef(false);

  const isOwnPost = post.authorId === currentUser.uid;
  const canDelete = isAdmin || isOwnPost;
  const resolvedMedia = post.mediaUrl ? resolveMediaSrc(post.mediaUrl) : '';
  const videoLoaded = onActivateVideo ? Boolean(isVideoActive) : localVideoLoaded;

  const effectiveViewerTier: MembershipTier =
    isAdmin || myAuthorTier === 'coach' || myAuthorTier === 'elite'
      ? 'elite'
      : myAuthorTier === 'pro'
      ? 'pro'
      : 'promedio';
  const resolvedMonetization = useMemo(
    () => resolveEffectiveMonetization(monetizationSettings),
    [monetizationSettings]
  );
  const requiresPreRollAd = Boolean(
    post.mediaType === 'video' &&
      !isOwnPost &&
      effectiveViewerTier === 'promedio' &&
      (monetizationSettings?.adsEnabled ?? true) &&
      !adFreeActive &&
      isOnline
  );

  useEffect(() => {
    if (!videoLoaded || !requiresPreRollAd || videoAdCleared) return;
    const waitSeconds = Math.min(5, Math.max(3, resolvedMonetization.interstitialSkipSeconds));
    setVideoAdCountdown(waitSeconds);
    const timer = window.setInterval(() => {
      setVideoAdCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setVideoAdCleared(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    videoLoaded,
    requiresPreRollAd,
    videoAdCleared,
    resolvedMonetization.interstitialSkipSeconds,
  ]);

  useEffect(() => {
    if (
      post.mediaType !== 'video' ||
      !videoLoaded ||
      isOwnPost ||
      !isOnline ||
      viewRecordedRef.current ||
      (requiresPreRollAd && !videoAdCleared)
    ) {
      return;
    }

    const minSeconds = resolvedMonetization.minVideoWatchSeconds;
    const timer = window.setInterval(() => {
      watchedSecondsRef.current += 1;
      if (watchedSecondsRef.current >= minSeconds && !viewRecordedRef.current) {
        viewRecordedRef.current = true;
        window.clearInterval(timer);
        const adCompleted = Boolean(requiresPreRollAd && videoAdCleared);
        void recordCreatorVideoView({
          videoId: post.id,
          creatorId: post.authorId,
          creatorEligible:
            post.authorTier === 'pro' ||
            post.authorTier === 'elite' ||
            post.authorTier === 'coach',
          viewerUid: currentUser.uid,
          viewerTier: effectiveViewerTier,
          isOnline,
          adCompleted,
          watchSeconds: watchedSecondsRef.current,
          settings: monetizationSettings,
        });
        void reportMonetizationAdEvent({
          adSlot: 'creator_video_ad',
          eventType: adCompleted ? 'ad_completed' : 'organic_view',
          postId: post.id,
          creatorId: post.authorId,
          sessionId: `vid_${post.id.slice(0, 12)}_${currentUser.uid.slice(0, 8)}`,
          durationWatchedSec: watchedSecondsRef.current,
          surface: 'community_video',
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [
    post.id,
    post.mediaType,
    post.authorId,
    post.authorTier,
    videoLoaded,
    isOwnPost,
    isOnline,
    requiresPreRollAd,
    videoAdCleared,
    resolvedMonetization.minVideoWatchSeconds,
    currentUser.uid,
    effectiveViewerTier,
    monetizationSettings,
  ]);

  const handleSubmitPostReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportBusy || isOwnPost) return;
    setReportBusy(true);
    setModFeedback('');
    try {
      await submitContentReport({
        reporterId: currentUser.uid,
        targetType: 'post',
        postId: post.id,
        reportedUserId: post.authorId,
        reason: reportReason,
        details: reportDetails,
      });
      setReportSent(true);
      setReportOpen(false);
      setReportDetails('');
      setModFeedback('Reporte enviado. Revisaremos esta publicación.');
    } catch (err) {
      setModFeedback(err instanceof Error ? err.message : 'No se pudo enviar el reporte.');
    } finally {
      setReportBusy(false);
    }
  };

  const handleConfirmBlock = async () => {
    if (!onBlockUser || blockBusy || isOwnPost) return;
    setBlockBusy(true);
    setModFeedback('');
    try {
      await onBlockUser({
        uid: post.authorId,
        displayName: post.authorName,
        username: post.authorUsername,
      });
      setConfirmBlockOpen(false);
    } catch (err) {
      setModFeedback(err instanceof Error ? err.message : 'No se pudo bloquear al usuario.');
    } finally {
      setBlockBusy(false);
    }
  };

  return (
    <article className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpenUserProfile(post.authorId)}
          className="flex items-center gap-3 min-w-0 text-left group"
        >
          <SocialAvatar
            src={post.authorPhotoUrl}
            name={post.authorName}
            sizeClass="w-11 h-11"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--alba-ink)] inline-flex items-center gap-1 truncate group-hover:underline">
              <span className="truncate">{post.authorName}</span>
              <VerifiedBadge
                verified={post.authorVerified}
                isCoach={post.authorTier === 'coach'}
              />
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {post.authorUsername ? `@${post.authorUsername} · ` : ''}
              <span
                className={
                  post.authorTier === 'coach'
                    ? 'text-[#F04E23] font-semibold'
                    : post.authorTier === 'elite'
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : post.authorTier === 'pro'
                    ? 'text-sky-600 dark:text-sky-400 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 font-medium'
                }
              >
                {TIER_BADGE_TEXT[post.authorTier]}
              </span>{' '}
              · {CATEGORY_LABELS[post.category]} · {formatRelativeTimeEs(post.createdAt)}
              {post.isPinned && (
                <span className="text-[#F04E23] font-semibold"> · Fijado</span>
              )}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <span
            data-testid="post-category-pill"
            className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[#F04E23]/15 text-[#F04E23] text-xs font-bold whitespace-nowrap"
          >
            {CATEGORY_LABELS[post.category]}
          </span>
          {post.mediaType === 'video' && (
            <span className="px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-xs font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1">
              <Film className="w-3 h-3 text-[#F04E23]" />
              {post.videoFormat === 'short' ? 'Clip corto' : 'Video largo'}
            </span>
          )}
          {isAdmin && onTogglePin && (
            <button
              type="button"
              onClick={() => onTogglePin(post.id, !post.isPinned)}
              aria-label={post.isPinned ? 'Quitar fijado' : 'Fijar publicación'}
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                post.isPinned
                  ? 'text-[#F04E23] bg-[#F04E23]/10'
                  : 'text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
              }`}
            >
              <Pin className="w-4 h-4" />
            </button>
          )}
          {!isOwnPost && (
            <button
              type="button"
              onClick={() => setWhyOpen((prev) => !prev)}
              aria-label="¿Por qué lo veo?"
              title="¿Por qué lo veo?"
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                whyOpen
                  ? 'text-[#F04E23] bg-[#F04E23]/10'
                  : 'text-zinc-400 hover:text-[#111315] dark:hover:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
              }`}
            >
              <Info className="w-4 h-4" />
            </button>
          )}
          {!isOwnPost && onHidePost && (
            <button
              type="button"
              onClick={() => onHidePost(post)}
              aria-label="No me interesa (ocultar publicación)"
              title="No me interesa"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          )}
          {!isOwnPost && !reportSent && (
            <button
              type="button"
              onClick={() => {
                setReportOpen((prev) => !prev);
                setConfirmBlockOpen(false);
                setModFeedback('');
              }}
              aria-label="Reportar publicación"
              title="Reportar publicación"
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                reportOpen
                  ? 'text-amber-600 bg-amber-500/10'
                  : 'text-zinc-400 hover:text-amber-600 hover:bg-amber-500/10'
              }`}
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
          {!isOwnPost && onBlockUser && (
            <button
              type="button"
              onClick={() => {
                setConfirmBlockOpen((prev) => !prev);
                setReportOpen(false);
                setModFeedback('');
              }}
              aria-label={`Bloquear a ${post.authorName}`}
              title={`Bloquear a ${post.authorName}`}
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                confirmBlockOpen
                  ? 'text-red-500 bg-red-500/10'
                  : 'text-zinc-400 hover:text-red-500 hover:bg-red-500/10'
              }`}
            >
              <Ban className="w-4 h-4" />
            </button>
          )}
          {canDelete && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(post.id)}
              aria-label="Eliminar publicación"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Why Am I Seeing This? Info Box */}
      {whyOpen && (
        <div className="mt-3 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[var(--alba-surface-subtle)] p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#F04E23]" />
              ¿Por qué ves esta publicación?
            </p>
            <button
              type="button"
              onClick={() => setWhyOpen(false)}
              aria-label="Cerrar explicación"
              className="text-zinc-400 hover:text-zinc-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-xs text-zinc-600 dark:text-zinc-300">
            {(whySeeingReasons && whySeeingReasons.length > 0
              ? whySeeingReasons
              : [
                  `Categoría destacada: ${CATEGORY_LABELS[post.category]}.`,
                  post.isPinned
                    ? 'Fijada por entrenadores de Alba Fitness.'
                    : 'Afinidad con tu meta de entrenamiento y actividad reciente.',
                ]
            ).map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Inline Report Form */}
      {reportOpen && (
        <form
          onSubmit={handleSubmitPostReport}
          className="mt-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5 space-y-2.5"
        >
          <p className="text-xs font-bold text-[var(--alba-ink)]">
            Reportar publicación de {post.authorName}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {REPORT_REASON_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setReportReason(opt.id)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                  reportReason === opt.id
                    ? 'bg-amber-600 text-white'
                    : 'bg-[var(--alba-surface)] text-zinc-700 dark:text-zinc-300 border border-[var(--alba-hairline)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            maxLength={SCHEMA_BOUNDS.MAX_REPORT_DETAILS}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Detalle breve opcional..."
            className="w-full min-h-[38px] rounded-xl border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#0A0C0F] px-3 text-xs text-[var(--alba-ink)]"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="min-h-[36px] px-3 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={reportBusy}
              className="min-h-[36px] px-3.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-50"
            >
              {reportBusy ? 'Enviando...' : 'Enviar reporte'}
            </button>
          </div>
        </form>
      )}

      {/* Inline Block Confirmation */}
      {confirmBlockOpen && onBlockUser && (
        <div className="mt-3 rounded-2xl border border-red-500/30 bg-red-500/[0.06] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-[var(--alba-ink)]">
              ¿Bloquear a {post.authorName}?
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Dejarás de ver sus publicaciones, historias y comentarios en tu muro. Podrás desbloquearlo luego desde Explorar.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmBlockOpen(false)}
              className="min-h-[36px] px-3 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={blockBusy}
              onClick={() => void handleConfirmBlock()}
              className="min-h-[36px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
            >
              {blockBusy ? 'Bloqueando...' : 'Bloquear usuario'}
            </button>
          </div>
        </div>
      )}

      {modFeedback && (
        <p
          role="status"
          aria-live="polite"
          className="mt-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400"
        >
          {modFeedback}
        </p>
      )}

      {post.content && (
        <p className="mt-3.5 text-sm leading-relaxed text-[#111315] dark:text-zinc-100 whitespace-pre-line break-words">
          {post.content}
        </p>
      )}

      {/* Post Photo or Video */}
      {post.mediaType === 'image' && resolvedMedia && (
        <div className="mt-3.5 rounded-2xl overflow-hidden border border-[var(--alba-hairline)] bg-black/5">
          <img
            src={resolvedMedia}
            alt={post.content || 'Publicación'}
            loading="lazy"
            decoding="async"
            className="w-full max-h-[460px] object-cover"
          />
        </div>
      )}

      {post.mediaType === 'video' && resolvedMedia && (() => {
        const parsed = parseEmbedVideoUrl(post.mediaUrl || '');
        const thumbUrl = getVideoPreviewThumbnail(post.mediaUrl || '');
        const isShort = post.videoFormat === 'short';
        const isExternalEmbed = parsed?.kind === 'youtube' || parsed?.kind === 'vimeo';
        const frameClass = isShort
          ? 'mt-3.5 rounded-2xl overflow-hidden border border-[var(--alba-hairline)] bg-[#0A0C0F] aspect-[9/16] max-w-[300px] mx-auto w-full'
          : 'mt-3.5 rounded-2xl overflow-hidden border border-[var(--alba-hairline)] bg-[#0A0C0F] aspect-video w-full';

        if (!videoLoaded) {
          return (
            <button
              type="button"
              onClick={() => {
                if (onActivateVideo) {
                  onActivateVideo(post.id);
                } else {
                  setLocalVideoLoaded(true);
                }
              }}
              aria-label={`Reproducir ${isShort ? 'clip corto' : 'video largo'}`}
              className={`${frameClass} relative flex flex-col items-center justify-center gap-2.5 text-white p-4 hover:bg-[#13161B] transition-colors group`}
            >
              {thumbUrl && (
                <img
                  src={thumbUrl}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-45 group-hover:opacity-55 transition-opacity"
                />
              )}
              <span className="relative z-10 w-14 h-14 rounded-full bg-[#F04E23] text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                <Play className="w-6 h-6 ml-0.5" />
              </span>
              <span className="relative z-10 text-xs font-semibold text-white drop-shadow">
                {!isOnline && isExternalEmbed
                  ? 'Video en línea · Requiere conexión'
                  : `Tocar para reproducir ${isShort ? 'clip corto' : 'video'}`}
              </span>
              <span className="relative z-10 text-xs text-zinc-200/90 drop-shadow">
                {parsed?.kind === 'youtube'
                  ? 'Reproductor integrado · Ahorro de datos'
                  : parsed?.kind === 'vimeo'
                  ? 'Reproductor nativo · Ahorro de datos'
                  : 'Reproductor integrado Alba'}
              </span>
            </button>
          );
        }

        if (requiresPreRollAd && !videoAdCleared) {
          return (
            <div className={`${frameClass} relative flex flex-col items-center justify-center gap-3 p-5 text-center text-white`}>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-200">
                Anuncio breve · {videoAdCountdown > 0 ? `${videoAdCountdown}s` : 'Listo'}
              </span>
              <p className="text-sm font-bold text-white max-w-xs">
                {monetizationSettings?.adTitle || 'Alba Fitness Pro · Entrena sin anuncios'}
              </p>
              <p className="text-xs text-zinc-300 max-w-xs line-clamp-2">
                {monetizationSettings?.adDescription ||
                  'Los anuncios apoyan a los creadores Pro y Elite de la comunidad.'}
              </p>
              {onOpenMembership && (
                <button
                  type="button"
                  onClick={() => onOpenMembership('pro')}
                  className="min-h-[36px] px-3.5 rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017]"
                >
                  Quitar anuncios (${resolvedMonetization.proPriceUsd.toFixed(2)}/mes)
                </button>
              )}
            </div>
          );
        }

        if (isExternalEmbed && !isOnline) {
          return (
            <div className={`${frameClass} flex flex-col items-center justify-center gap-2 p-5 text-center text-zinc-200`}>
              <Film className="w-7 h-7 text-[#F04E23]" />
              <p className="text-xs font-semibold">
                Este video requiere conexión a internet para cargarse.
              </p>
            </div>
          );
        }

        if (parsed?.kind === 'youtube' || parsed?.kind === 'vimeo') {
          return (
            <div className={frameClass}>
              <iframe
                src={parsed.src}
                title="Video de entrenamiento"
                loading="lazy"
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          );
        }

        return (
          <div className={frameClass}>
            <video
              src={resolvedMedia}
              controls
              playsInline
              preload="none"
              className="w-full h-full object-contain bg-black"
            />
          </div>
        );
      })()}

      {post.workoutSummary && (
        <div
          data-testid="post-workout-spotlight"
          className="mt-3.5 rounded-2xl p-4 bg-gradient-to-br from-[#F04E23]/25 via-[#18181B] to-[#0B0D11] border border-white/10 text-white shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-[#FB923C] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Actividad verificada
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-xs font-bold text-white/90">
              {CATEGORY_LABELS[post.category]}
            </span>
          </div>
          <p className="font-display text-sm sm:text-base font-bold tracking-tight text-white">
            {post.workoutSummary}
          </p>
        </div>
      )}

      {/* Actions Bar: Like, Dislike, Comments, Interested & Save */}
      <div className="mt-4 pt-3 border-t border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={reacting}
            onClick={() => onReact(post.id, 'like')}
            aria-pressed={myReaction === 'like'}
            className={`min-h-[44px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
              myReaction === 'like'
                ? 'bg-[#F04E23]/15 text-[#F04E23]'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
            }`}
          >
            <ThumbsUp className="w-4 h-4" />
            {!hideCounts && <span className="font-mono-num">{post.likesCount || 0}</span>}
            <span>Me gusta</span>
          </button>

          <button
            type="button"
            disabled={reacting}
            onClick={() => onReact(post.id, 'dislike')}
            aria-pressed={myReaction === 'dislike'}
            className={`min-h-[44px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
              myReaction === 'dislike'
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#111315]'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
            }`}
          >
            <ThumbsDown className="w-4 h-4" />
            {!hideCounts && <span className="font-mono-num">{post.dislikesCount || 0}</span>}
            <span>No me gusta</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className={`min-h-[44px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
              expanded
                ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--alba-ink)]'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono-num">{post.commentsCount || 0}</span>
            <span>Comentarios</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {!isOwnPost && onMarkInterested && (
            <button
              type="button"
              onClick={() => {
                setInterestedDone(true);
                onMarkInterested(post);
              }}
              aria-pressed={interestedDone}
              className={`min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1 text-xs font-semibold transition-colors ${
                interestedDone
                  ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{interestedDone ? 'Priorizado' : 'Me interesa'}</span>
            </button>
          )}
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(post.id)}
              aria-pressed={isSaved}
              aria-label={isSaved ? 'Quitar de guardados' : 'Guardar publicación'}
              className={`min-h-[44px] px-3 rounded-xl inline-flex items-center gap-1 text-xs font-semibold transition-colors ${
                isSaved
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
              <span>{isSaved ? 'Guardado' : 'Guardar'}</span>
            </button>
          )}
          <ShareActionMenu
            compact
            label="Compartir publicación"
            payload={{
              title: `${post.authorName} en Alba Social`,
              text: (post.content || post.workoutSummary || 'Publicación en Alba Social').slice(0, 220),
              communityText: `${post.authorName} compartió en Alba Social: "${(
                post.content ||
                post.workoutSummary ||
                'Entrenamiento en Alba Fitness'
              ).slice(0, 180)}"`,
              url: typeof window !== 'undefined' ? window.location.href : undefined,
            }}
            onShareToChat={onShareToChat}
          />
        </div>
      </div>

      {expanded && (
        <PostCommentsDrawer
          postId={post.id}
          currentUser={currentUser}
          isAdmin={isAdmin}
          myAuthorTier={myAuthorTier}
          isCurrentVerified={isCurrentVerified}
          blockedUidSet={blockedUidSet}
          onOpenUserProfile={onOpenUserProfile}
          onOpenMembership={onOpenMembership}
        />
      )}
    </article>
  );
});
