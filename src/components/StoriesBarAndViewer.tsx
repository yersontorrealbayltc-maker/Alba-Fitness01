import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart2,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Eye,
  Film,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Type,
  Users,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import {
  createUserStory,
  deleteUserStory,
  recordStoryInteraction,
  saveStoryToHighlight,
  subscribeStoryInteractions,
} from '../services/gymService';
import {
  SCHEMA_BOUNDS,
  StoryAudience,
  StoryHighlight,
  StoryInteraction,
  StoryMediaType,
  UserAppPreferences,
  UserProfile,
  UserStory,
} from '../types';
import {
  compressImageFile,
  getStoryGradientClass,
  parseEmbedVideoUrl,
  prepareVideoUpload,
  resolveMediaSrc,
  STORY_GRADIENTS,
} from '../utils/mediaUtils';
import { SocialAvatar, VerifiedBadge } from './VerifiedBadge';

const STORY_QUICK_REACTIONS = ['🔥', '💪', '👏', '❤️'] as const;

interface StoriesBarAndViewerProps {
  currentUser: UserProfile;
  isCurrentVerified: boolean;
  canUploadMedia?: boolean;
  stories: UserStory[];
  myHighlights: StoryHighlight[];
  userAppPrefs?: UserAppPreferences;
  onUpdateAppPrefs?: (patch: Partial<UserAppPreferences>) => Promise<unknown>;
  onOpenMembership?: (tab: 'qr' | 'pro') => void;
  onOpenUserProfile: (uid: string) => void;
}

export const StoriesBarAndViewer: React.FC<StoriesBarAndViewerProps> = ({
  currentUser,
  isCurrentVerified,
  canUploadMedia,
  stories,
  myHighlights,
  userAppPrefs,
  onUpdateAppPrefs,
  onOpenMembership,
  onOpenUserProfile,
}) => {
  const mediaAllowed = canUploadMedia ?? isCurrentVerified;
  const bestFriendSet = useMemo(
    () => new Set(userAppPrefs?.bestFriendIds || []),
    [userAppPrefs?.bestFriendIds]
  );

  // Group active stories by authorId, respecting Best Friends audience
  const storyGroups = useMemo(() => {
    const map = new Map<string, UserStory[]>();
    for (const s of stories) {
      if (
        s.audience === 'best_friends' &&
        s.authorId !== currentUser.uid &&
        !bestFriendSet.has(s.authorId)
      ) {
        continue;
      }
      const list = map.get(s.authorId) || [];
      list.push(s);
      map.set(s.authorId, list);
    }
    const groups = Array.from(map.entries()).map(([authorId, list]) => {
      const sorted = [...list].sort((a, b) => {
        const as = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
        const bs = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
        return as - bs;
      });
      return {
        authorId,
        authorName: sorted[0].authorName,
        authorUsername: sorted[0].authorUsername,
        authorPhotoUrl: sorted[0].authorPhotoUrl,
        authorVerified: sorted[0].authorVerified,
        hasBestFriends: sorted.some((st) => st.audience === 'best_friends'),
        items: sorted,
      };
    });
    // Current user first if they have stories
    return groups.sort((a, b) => {
      if (a.authorId === currentUser.uid) return -1;
      if (b.authorId === currentUser.uid) return 1;
      return 0;
    });
  }, [stories, currentUser.uid, bestFriendSet]);

  // Create Story modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [mediaType, setMediaType] = useState<StoryMediaType>(mediaAllowed ? 'image' : 'text');
  const [mediaUrl, setMediaUrl] = useState('');
  const [videoLinkInput, setVideoLinkInput] = useState('');
  const [caption, setCaption] = useState('');
  const [bgGradient, setBgGradient] = useState<string>('ember');
  const [audience, setAudience] = useState<StoryAudience>('all');
  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionInputs, setPollOptionInputs] = useState<string[]>(['', '']);
  const [processingMedia, setProcessingMedia] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [composerError, setComposerError] = useState('');

  // Quick 24h Mood Note state
  const [moodModalOpen, setMoodModalOpen] = useState(false);
  const [moodNoteInput, setMoodNoteInput] = useState('');
  const [savingMood, setSavingMood] = useState(false);

  // Viewer modal state
  const [viewerGroupIdx, setViewerGroupIdx] = useState<number | null>(null);
  const [viewerItemIdx, setViewerItemIdx] = useState(0);
  const [highlightDialogOpen, setHighlightDialogOpen] = useState(false);
  const [newHighlightTitle, setNewHighlightTitle] = useState('');
  const [selectedHighlightId, setSelectedHighlightId] = useState('');
  const isOnline = useOnlineStatus();
  const reducedMotion = useReducedMotionPreference();
  const [highlightBusy, setHighlightBusy] = useState(false);
  const [highlightFeedback, setHighlightFeedback] = useState('');

  // Auto-advance progress state (Point 9)
  const [storyProgressPct, setStoryProgressPct] = useState(0);
  const [isHoldingStory, setIsHoldingStory] = useState(false);
  const [isReplyFocused, setIsReplyFocused] = useState(false);

  // Story interactions state (views, poll votes, reactions, replies)
  const [storyInteractions, setStoryInteractions] = useState<StoryInteraction[]>([]);
  const [storyReplyInput, setStoryReplyInput] = useState('');
  const [interactionBusy, setInteractionBusy] = useState(false);
  const [interactionNotice, setInteractionNotice] = useState('');
  const [storyActionError, setStoryActionError] = useState('');
  const [deletingStory, setDeletingStory] = useState(false);
  const [showAuthorInsights, setShowAuthorInsights] = useState(false);
  const recordedViewIdsRef = useRef<Set<string>>(new Set());

  const activeGroup = viewerGroupIdx !== null ? storyGroups[viewerGroupIdx] : null;
  const activeStory = activeGroup ? activeGroup.items[viewerItemIdx] || null : null;

  useEffect(() => {
    if (viewerGroupIdx === null) return;
    if (!activeGroup || !activeStory) {
      setViewerGroupIdx(null);
      setViewerItemIdx(0);
    }
  }, [viewerGroupIdx, activeGroup, activeStory]);

  useEffect(() => {
    setStoryReplyInput('');
    setInteractionNotice('');
    setStoryActionError('');
    setShowAuthorInsights(false);
    if (!activeStory) {
      setStoryInteractions([]);
      return;
    }
    const isAuthor = activeStory.authorId === currentUser.uid;
    const unsub = subscribeStoryInteractions(
      activeStory.id,
      currentUser.uid,
      isAuthor,
      setStoryInteractions
    );
    if (!isAuthor && !recordedViewIdsRef.current.has(activeStory.id)) {
      recordedViewIdsRef.current.add(activeStory.id);
      void recordStoryInteraction({
        storyId: activeStory.id,
        authorId: activeStory.authorId,
        viewerId: currentUser.uid,
        viewerName: currentUser.displayName,
        viewerPhotoUrl: currentUser.photoUrl,
        kind: 'view',
      });
    }
    return () => unsub();
  }, [activeStory, currentUser.uid, currentUser.displayName, currentUser.photoUrl]);

  const handleNextStory = useCallback(() => {
    if (viewerGroupIdx === null || !activeGroup) return;
    setStoryProgressPct(0);
    if (viewerItemIdx + 1 < activeGroup.items.length) {
      setViewerItemIdx(viewerItemIdx + 1);
    } else if (viewerGroupIdx + 1 < storyGroups.length) {
      setViewerGroupIdx(viewerGroupIdx + 1);
      setViewerItemIdx(0);
    } else {
      // Last story finished — trigger minimize exit back to main screen
      setViewerGroupIdx(null);
      setViewerItemIdx(0);
      setHighlightDialogOpen(false);
      setShowAuthorInsights(false);
    }
  }, [viewerGroupIdx, activeGroup, viewerItemIdx, storyGroups.length]);

  const isStoryAutoPaused =
    isHoldingStory ||
    isReplyFocused ||
    Boolean(storyReplyInput.trim()) ||
    highlightDialogOpen ||
    showAuthorInsights ||
    interactionBusy ||
    deletingStory;

  // Reset progress whenever active story changes
  useEffect(() => {
    setStoryProgressPct(0);
  }, [activeStory?.id]);

  // Auto-advance timer (Point 9: stories advance automatically and exit with minimize animation at end)
  const storyProgressRef = useRef(0);
  useEffect(() => {
    storyProgressRef.current = storyProgressPct;
  }, [storyProgressPct]);

  useEffect(() => {
    if (!activeStory || viewerGroupIdx === null || isStoryAutoPaused) return;
    const durationMs = activeStory.mediaType === 'video' ? 8000 : 5000;
    const TICK_MS = 50;
    const stepPct = (TICK_MS / durationMs) * 100;

    const timer = window.setInterval(() => {
      const next = storyProgressRef.current + stepPct;
      if (next >= 100) {
        storyProgressRef.current = 100;
        setStoryProgressPct(100);
        window.clearInterval(timer);
        handleNextStory();
      } else {
        storyProgressRef.current = next;
        setStoryProgressPct(next);
      }
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, [activeStory, viewerGroupIdx, isStoryAutoPaused, handleNextStory]);

  const handlePrevStory = () => {
    if (viewerGroupIdx === null) return;
    if (viewerItemIdx > 0) {
      setViewerItemIdx(viewerItemIdx - 1);
    } else if (viewerGroupIdx > 0) {
      const prevGroup = storyGroups[viewerGroupIdx - 1];
      setViewerGroupIdx(viewerGroupIdx - 1);
      setViewerItemIdx(Math.max(0, prevGroup.items.length - 1));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!mediaAllowed) {
      setComposerError('Subir fotos o videos en historias es exclusivo de Alba Fitness Pro y Elite.');
      return;
    }
    if (!file) return;
    setComposerError('');
    setProcessingMedia(true);
    try {
      if (mediaType === 'image') {
        const compressed = await compressImageFile(file, {
          maxWidth: 1080,
          maxHeight: 1440,
          maxBytes: 240_000,
        });
        setMediaUrl(compressed);
      } else if (mediaType === 'video') {
        const prepared = await prepareVideoUpload(file, 500_000);
        setMediaUrl(prepared);
        setVideoLinkInput('');
      }
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : 'No se pudo procesar el archivo.'
      );
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing || processingMedia) return;
    if (!mediaAllowed && mediaType !== 'text') {
      setComposerError('Las historias con foto o video requieren Alba Fitness Pro o Elite.');
      return;
    }
    if (!isOnline) {
      setComposerError('Sin conexión. Conéctate a internet para compartir tu historia.');
      return;
    }
    setComposerError('');
    const finalMediaUrl =
      mediaType === 'video' ? mediaUrl || videoLinkInput.trim() : mediaUrl;

    const cleanPollOptions = pollEnabled
      ? pollOptionInputs
          .map((t, idx) => ({ id: `opt-${idx + 1}`, text: t.trim() }))
          .filter((o) => Boolean(o.text))
      : [];

    if (pollEnabled && (!pollQuestion.trim() || cleanPollOptions.length < 2)) {
      setComposerError('Para incluir encuesta, escribe la pregunta y al menos 2 opciones.');
      return;
    }

    setPublishing(true);
    try {
      await createUserStory({
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorUsername: currentUser.username,
        authorPhotoUrl: currentUser.photoUrl,
        authorVerified: isCurrentVerified,
        mediaType,
        mediaUrl: finalMediaUrl,
        caption,
        bgGradient,
        audience,
        ...(pollEnabled
          ? { pollQuestion: pollQuestion.trim(), pollOptions: cleanPollOptions }
          : {}),
      });
      setComposerOpen(false);
      setMediaUrl('');
      setVideoLinkInput('');
      setCaption('');
      setAudience('all');
      setPollEnabled(false);
      setPollQuestion('');
      setPollOptionInputs(['', '']);
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : 'No se pudo publicar tu historia.'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveMoodNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateAppPrefs || savingMood) return;
    setSavingMood(true);
    try {
      const clean = moodNoteInput.trim().slice(0, 60);
      await onUpdateAppPrefs({
        quickMoodNote: clean,
        quickMoodNoteExpiresAtMs: clean ? Date.now() + 24 * 60 * 60 * 1000 : 0,
      });
      setMoodModalOpen(false);
    } finally {
      setSavingMood(false);
    }
  };

  const handleStoryPollVote = async (optionId: string) => {
    if (!activeStory || interactionBusy) return;
    setInteractionBusy(true);
    try {
      await recordStoryInteraction({
        storyId: activeStory.id,
        authorId: activeStory.authorId,
        viewerId: currentUser.uid,
        viewerName: currentUser.displayName,
        viewerPhotoUrl: currentUser.photoUrl,
        kind: 'poll_vote',
        pollOptionId: optionId,
      });
      setInteractionNotice('Voto registrado.');
    } catch {
      setInteractionNotice('No se pudo registrar tu voto.');
    } finally {
      setInteractionBusy(false);
    }
  };

  const handleStoryReaction = async (emoji: string) => {
    if (!activeStory || interactionBusy) return;
    setInteractionBusy(true);
    try {
      await recordStoryInteraction({
        storyId: activeStory.id,
        authorId: activeStory.authorId,
        viewerId: currentUser.uid,
        viewerName: currentUser.displayName,
        viewerPhotoUrl: currentUser.photoUrl,
        kind: 'reaction',
        emoji,
      });
      setInteractionNotice(`Reacción ${emoji} enviada.`);
    } catch {
      setInteractionNotice('No se pudo enviar la reacción.');
    } finally {
      setInteractionBusy(false);
    }
  };

  const handleSendStoryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStory || interactionBusy || !storyReplyInput.trim()) return;
    setInteractionBusy(true);
    try {
      await recordStoryInteraction({
        storyId: activeStory.id,
        authorId: activeStory.authorId,
        viewerId: currentUser.uid,
        viewerName: currentUser.displayName,
        viewerPhotoUrl: currentUser.photoUrl,
        kind: 'reply',
        replyText: storyReplyInput.trim(),
      });
      setStoryReplyInput('');
      setInteractionNotice('Respuesta enviada al autor.');
    } catch {
      setInteractionNotice('No se pudo enviar tu respuesta.');
    } finally {
      setInteractionBusy(false);
    }
  };

  const handleSaveToHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStory || highlightBusy) return;
    setHighlightBusy(true);
    setHighlightFeedback('');
    try {
      await saveStoryToHighlight(currentUser.uid, {
        highlightId: selectedHighlightId || undefined,
        title: selectedHighlightId ? undefined : newHighlightTitle || 'Entrenos',
        item: {
          id: activeStory.id,
          mediaType: activeStory.mediaType,
          mediaUrl: activeStory.mediaUrl,
          caption: activeStory.caption,
          bgGradient: activeStory.bgGradient,
          createdAtMs: Date.now(),
        },
      });
      setHighlightFeedback('Guardada en tus Historias Destacadas.');
      setTimeout(() => {
        setHighlightDialogOpen(false);
        setHighlightFeedback('');
        setNewHighlightTitle('');
      }, 900);
    } catch (err) {
      setHighlightFeedback(
        err instanceof Error ? err.message : 'No se pudo guardar en destacadas.'
      );
    } finally {
      setHighlightBusy(false);
    }
  };

  const myOwnGroupIndex = storyGroups.findIndex((g) => g.authorId === currentUser.uid);
  const activeMoodNote =
    userAppPrefs?.quickMoodNote &&
    (userAppPrefs.quickMoodNoteExpiresAtMs || 0) > Date.now()
      ? userAppPrefs.quickMoodNote
      : '';

  return (
    <>
      <section className="overflow-hidden rounded-[var(--alba-radius-lg)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] p-4 sm:p-5 text-[var(--alba-ink)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-[#F04E23]"
            />
            <p className="font-display text-sm font-bold text-[var(--alba-ink)] tracking-tight">
              Historias 24h
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {onUpdateAppPrefs && (
              <button
                type="button"
                onClick={() => {
                  setMoodNoteInput(activeMoodNote);
                  setMoodModalOpen(true);
                }}
                className="min-h-[44px] px-3 rounded-full border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-xs font-semibold text-[var(--alba-ink-secondary)] hover:text-[#F04E23] hover:border-[#F04E23]/40 inline-flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#F04E23]" />
                {activeMoodNote ? 'Editar nota 24 h' : 'Nota rápida 24 h'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="min-h-[44px] px-3.5 rounded-full bg-[#F04E23] bg-gradient-to-r from-[#F04E23] to-[#EA580C] text-white text-xs font-semibold hover:from-[#F97316] hover:to-[#DC4118] shadow-sm shadow-[#F04E23]/25 inline-flex items-center gap-1 transition-all active:scale-[0.98]"
            >
              <Plus className="w-3.5 h-3.5" />
              Subir historia
            </button>
          </div>
        </div>

        <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-1 pt-1">
          {/* Add My Story Tile */}
          <button
            type="button"
            onClick={() => {
              if (myOwnGroupIndex >= 0) {
                setViewerGroupIdx(myOwnGroupIndex);
                setViewerItemIdx(0);
              } else {
                setComposerOpen(true);
              }
            }}
            className="flex flex-col items-center gap-1.5 min-w-[66px] min-h-[48px] w-[66px] shrink-0 group relative"
          >
            {activeMoodNote && (
              <span
                title={activeMoodNote}
                className="max-w-[74px] truncate px-2 py-0.5 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] text-[var(--alba-ink)] text-xs font-semibold shadow-sm -mb-1 z-10"
              >
                {activeMoodNote}
              </span>
            )}
            <div
              data-testid="my-story-ring"
              data-story-ring={myOwnGroupIndex >= 0 ? 'alba-gradient' : 'neutral'}
              className={`relative p-[2.5px] rounded-full transition-transform group-hover:scale-[1.03] ${
                myOwnGroupIndex >= 0
                  ? 'bg-gradient-to-tr from-[#F04E23] via-[#FF7A1A] to-amber-400 alba-story-ring'
                  : 'border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)]'
              }`}
            >
              <div className="p-[2px] rounded-full bg-[var(--alba-surface)]">
                <SocialAvatar
                  src={currentUser.photoUrl}
                  name={currentUser.displayName}
                  sizeClass="w-14 h-14"
                  hasActiveStory={false}
                />
              </div>
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  setComposerOpen(true);
                }}
                title="Crear nueva historia"
                className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#F04E23] text-white border-2 border-[var(--alba-surface)] flex items-center justify-center shadow-sm"
              >
                <Plus className="w-3 h-3" />
              </span>
            </div>
            <span className="text-xs font-medium text-[var(--alba-ink-secondary)] truncate w-full text-center">
              {myOwnGroupIndex >= 0 ? 'Tu historia' : 'Añadir'}
            </span>
          </button>

          {/* Active Stories from other athletes */}
          {storyGroups
            .filter((g) => g.authorId !== currentUser.uid)
            .map((group) => {
              const realIdx = storyGroups.findIndex((g) => g.authorId === group.authorId);
              return (
                <button
                  key={group.authorId}
                  type="button"
                  onClick={() => {
                    setViewerGroupIdx(realIdx);
                    setViewerItemIdx(0);
                  }}
                  className="flex flex-col items-center gap-1.5 min-w-[66px] min-h-[48px] w-[66px] shrink-0 group relative"
                >
                  <div
                    data-testid={`story-ring-${group.authorId}`}
                    data-story-ring="alba-gradient"
                    className="relative p-[2.5px] rounded-full bg-gradient-to-tr from-[#F04E23] via-[#FF7A1A] to-amber-400 alba-story-ring transition-transform group-hover:scale-[1.03]"
                  >
                    <div className="p-[2px] rounded-full bg-[var(--alba-surface)]">
                      <SocialAvatar
                        src={group.authorPhotoUrl}
                        name={group.authorName}
                        sizeClass="w-14 h-14"
                        hasActiveStory={false}
                      />
                    </div>
                    {group.hasBestFriends && (
                      <span
                        title="Mejores amigos"
                        className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-500 text-white border-2 border-[var(--alba-surface)] flex items-center justify-center text-xs font-bold"
                      >
                        ★
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-medium text-[var(--alba-ink-secondary)] truncate w-full text-center inline-flex items-center justify-center gap-0.5">
                    <span className="truncate">{group.authorName.split(' ')[0]}</span>
                  </span>
                </button>
              );
            })}
        </div>
      </section>

      {/* Quick 24h Mood Note Modal */}
      {moodModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Nota rápida de 24 horas"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveMoodNote}
            className="w-full max-w-sm bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#111315] dark:text-white">
                Nota rápida (24 h)
              </h3>
              <button
                type="button"
                onClick={() => setMoodModalOpen(false)}
                aria-label="Cerrar"
                className="min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center text-zinc-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              maxLength={60}
              value={moodNoteInput}
              onChange={(e) => setMoodNoteInput(e.target.value)}
              placeholder="Ej. Hoy toca pierna pesada 🔥"
              className="w-full min-h-[42px] rounded-xl border border-black/[0.12] dark:border-white/[0.12] bg-[#F4F4F2] dark:bg-[#0A0C0F] px-3 text-sm"
            />
            <div className="flex items-center gap-2">
              {activeMoodNote && (
                <button
                  type="button"
                  disabled={savingMood}
                  onClick={async () => {
                    if (!onUpdateAppPrefs) return;
                    setSavingMood(true);
                    try {
                      await onUpdateAppPrefs({
                        quickMoodNote: '',
                        quickMoodNoteExpiresAtMs: 0,
                      });
                      setMoodModalOpen(false);
                    } finally {
                      setSavingMood(false);
                    }
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl border border-red-500/30 text-red-500 text-xs font-semibold"
                >
                  Quitar
                </button>
              )}
              <button
                type="submit"
                disabled={savingMood}
                className="flex-1 min-h-[42px] rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50"
              >
                {savingMood ? 'Guardando...' : 'Publicar nota (24 h)'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Story Modal */}
      {composerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Nueva historia de 24 horas"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <form
            onSubmit={handleCreateStory}
            className="w-full max-w-md bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#111315] dark:text-white">
                Nueva historia (24 h)
              </h3>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Cerrar"
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F4F4F2] dark:bg-[#0A0C0F]">
              {(
                [
                  ['image', 'Foto', <ImageIcon key="i" className="w-3.5 h-3.5" />],
                  ['video', 'Video', <Film key="v" className="w-3.5 h-3.5" />],
                  ['text', 'Texto', <Type key="t" className="w-3.5 h-3.5" />],
                ] as const
              ).map(([kind, label, icon]) => {
                const locked = !mediaAllowed && kind !== 'text';
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      if (locked) {
                        setMediaType('text');
                        setMediaUrl('');
                        setComposerError(
                          'Historias con foto/video exclusivas de Pro y Elite. Puedes publicar historias de texto gratis.'
                        );
                        return;
                      }
                      setMediaType(kind);
                      setMediaUrl('');
                      setComposerError('');
                    }}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                      mediaType === kind
                        ? 'bg-white dark:bg-[#1F242C] text-[#111315] dark:text-white shadow-sm'
                        : locked
                        ? 'text-zinc-400 dark:text-zinc-500'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {locked ? <Lock className="w-3 h-3" /> : icon}
                    {label}
                  </button>
                );
              })}
            </div>

            {mediaType === 'image' && mediaAllowed && (
              <div className="space-y-2.5">
                <label className="block w-full min-h-[110px] rounded-2xl border-2 border-dashed border-black/[0.15] dark:border-white/[0.15] bg-[#F4F4F2] dark:bg-[#0A0C0F] flex flex-col items-center justify-center p-4 cursor-pointer text-center hover:border-[#F04E23]">
                  <ImageIcon className="w-6 h-6 text-[#F04E23] mb-1.5" />
                  <span className="text-xs font-semibold text-[#111315] dark:text-white">
                    {processingMedia ? 'Optimizando imagen...' : 'Elegir foto de galería o cámara'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    className="sr-only"
                  />
                </label>
                {mediaUrl && (
                  <img
                  decoding="async"
                  loading="lazy"
                    src={resolveMediaSrc(mediaUrl)}
                    alt="Vista previa historia"
                    className="w-full max-h-56 object-cover rounded-2xl"
                  />
                )}
              </div>
            )}

            {mediaType === 'video' && mediaAllowed && (
              <div className="space-y-2.5">
                <label className="block w-full rounded-2xl border-2 border-dashed border-black/[0.15] dark:border-white/[0.15] bg-[#F4F4F2] dark:bg-[#0A0C0F] p-4 cursor-pointer text-center hover:border-[#F04E23]">
                  <Film className="w-6 h-6 text-[#F04E23] mx-auto mb-1" />
                  <span className="text-xs font-semibold text-[#111315] dark:text-white">
                    {processingMedia ? 'Comprimiendo clip...' : 'Subir clip corto (hasta 8s)'}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/*"
                    onChange={(e) => void handleFileChange(e)}
                    className="sr-only"
                  />
                </label>
                <input
                  type="url"
                  value={videoLinkInput}
                  onChange={(e) => setVideoLinkInput(e.target.value)}
                  placeholder="O pega enlace https:// (YouTube, Shorts o MP4)"
                  className="w-full min-h-[42px] rounded-xl border border-black/[0.12] dark:border-white/[0.12] bg-[#F4F4F2] dark:bg-[#0A0C0F] px-3 text-xs"
                />
                {mediaUrl && (
                  <div className="relative">
                    <video
                      src={resolveMediaSrc(mediaUrl)}
                      controls
                      playsInline
                      className="w-full max-h-48 rounded-2xl bg-black"
                    />
                    <button
                      type="button"
                      onClick={() => setMediaUrl('')}
                      aria-label="Quitar clip"
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {!mediaAllowed && onOpenMembership && (
              <div className="rounded-xl border border-[#F04E23]/25 bg-[#F04E23]/[0.06] px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  ¿Quieres subir fotos o clips en historias?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setComposerOpen(false);
                    onOpenMembership('pro');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#F04E23] text-white text-xs font-bold shrink-0"
                >
                  Pasar a Pro
                </button>
              </div>
            )}

            {mediaType === 'text' && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  {STORY_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setBgGradient(g.id)}
                      aria-label={g.label}
                      className={`w-8 h-8 rounded-full ${g.className} ${
                        bgGradient === g.id ? 'ring-2 ring-offset-2 ring-[#F04E23]' : ''
                      }`}
                    />
                  ))}
                </div>
                <div className={`rounded-2xl p-6 min-h-[120px] flex items-center justify-center text-center text-white font-display font-bold text-base ${getStoryGradientClass(bgGradient)}`}>
                  {caption || 'Tu mensaje aparecerá aquí'}
                </div>
              </div>
            )}

            <textarea
              rows={2}
              maxLength={SCHEMA_BOUNDS.MAX_STORY_CAPTION}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={
                mediaType === 'text'
                  ? 'Escribe el mensaje de tu historia...'
                  : 'Texto o pie de foto opcional...'
              }
              className="w-full rounded-xl border border-black/[0.12] dark:border-white/[0.12] bg-[#F4F4F2] dark:bg-[#0A0C0F] px-3 py-2 text-xs sm:text-sm"
            />

            {/* Audience & Optional Poll */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F2] dark:bg-[#0A0C0F]">
                  <button
                    type="button"
                    onClick={() => setAudience('all')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                      audience === 'all'
                        ? 'bg-white dark:bg-[#1F242C] text-[#111315] dark:text-white shadow-sm'
                        : 'text-zinc-500'
                    }`}
                  >
                    <Users className="w-3 h-3" />
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudience('best_friends')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                      audience === 'best_friends'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-zinc-500'
                    }`}
                  >
                    ★ Mejores amigos
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setPollEnabled((prev) => !prev)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
                    pollEnabled
                      ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
                      : 'border-black/[0.12] dark:border-white/[0.12] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  {pollEnabled ? 'Quitar encuesta' : '+ Encuesta'}
                </button>
              </div>

              {pollEnabled && (
                <div className="rounded-2xl bg-[#F4F4F2] dark:bg-[#0A0C0F] p-3 space-y-2 border border-black/[0.08] dark:border-white/[0.08]">
                  <input
                    type="text"
                    maxLength={120}
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Pregunta de la encuesta (ej. ¿Entrenamos mañana?)"
                    className="w-full min-h-[38px] rounded-xl border border-black/[0.1] dark:border-white/[0.1] bg-white dark:bg-[#13161B] px-3 text-xs"
                  />
                  {pollOptionInputs.map((optVal, idx) => (
                    <input
                      key={idx}
                      type="text"
                      maxLength={48}
                      value={optVal}
                      onChange={(e) =>
                        setPollOptionInputs((prev) =>
                          prev.map((v, i) => (i === idx ? e.target.value : v))
                        )
                      }
                      placeholder={`Opción ${idx + 1}`}
                      className="w-full min-h-[36px] rounded-xl border border-black/[0.1] dark:border-white/[0.1] bg-white dark:bg-[#13161B] px-3 text-xs"
                    />
                  ))}
                  {pollOptionInputs.length < 4 && (
                    <button
                      type="button"
                      onClick={() => setPollOptionInputs((prev) => [...prev, ''])}
                      className="text-xs font-semibold text-[#F04E23] hover:underline"
                    >
                      + Añadir opción
                    </button>
                  )}
                </div>
              )}
            </div>

            {composerError && (
              <p className="text-xs font-semibold text-red-500">{composerError}</p>
            )}

            <button
              type="submit"
              disabled={publishing || processingMedia}
              className="w-full min-h-[46px] rounded-xl bg-[#F04E23] text-white text-sm font-semibold hover:bg-[#D94017] disabled:opacity-50"
            >
              {publishing ? 'Publicando historia...' : 'Compartir historia (24 h)'}
            </button>
          </form>
        </div>
      )}

      {/* Full-Screen Story Viewer with Auto-Advance & Minimize Exit Animation (Point 9) */}
      <AnimatePresence>
        {activeGroup && activeStory && (
          <motion.div
            key="story-viewer-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`Historia de ${activeGroup.authorName}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.12 : 0.24 }}
            className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              key="story-viewer-card"
              data-testid="story-viewer-modal"
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.9, y: 24, borderRadius: '28px' }
              }
              animate={{ opacity: 1, scale: 1, y: 0, borderRadius: '24px' }}
              exit={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.68, y: 72, borderRadius: '40px' }
              }
              transition={
                reducedMotion
                  ? { duration: 0.12 }
                  : { type: 'spring', stiffness: 360, damping: 30, mass: 0.85 }
              }
              className="relative w-full max-w-md h-[86vh] max-h-[780px] rounded-3xl overflow-hidden bg-[#111315] text-white flex flex-col border border-white/15 shadow-2xl"
            >
              {/* Progress segments (auto-filling active bar) */}
              <div className="absolute top-3 left-3 right-3 z-20 flex gap-1">
                {activeGroup.items.map((st, idx) => {
                  const widthPct =
                    idx < viewerItemIdx
                      ? 100
                      : idx === viewerItemIdx
                      ? Math.min(100, Math.max(0, storyProgressPct))
                      : 0;
                  return (
                    <div
                      key={st.id}
                      className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden"
                    >
                      <div
                        data-testid={idx === viewerItemIdx ? 'active-story-progress' : undefined}
                        className="h-full rounded-full bg-white transition-[width] duration-75 ease-linear"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  );
                })}
              </div>

            {/* Header */}
            <div className="relative z-20 pt-7 px-4 pb-3 flex items-center justify-between gap-3 bg-gradient-to-b from-black/75 to-transparent">
              <button
                type="button"
                onClick={() => {
                  setViewerGroupIdx(null);
                  onOpenUserProfile(activeGroup.authorId);
                }}
                className="flex items-center gap-2.5 min-w-0 text-left"
              >
                <SocialAvatar
                  src={activeGroup.authorPhotoUrl}
                  name={activeGroup.authorName}
                  sizeClass="w-9 h-9"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white inline-flex items-center gap-1 truncate">
                    <span className="truncate">{activeGroup.authorName}</span>
                    <VerifiedBadge verified={activeGroup.authorVerified} />
                    {activeStory.audience === 'best_friends' && (
                      <span className="ml-1 px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-xs font-semibold">
                        Mejores amigos
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-zinc-300 truncate">
                    @{activeGroup.authorUsername || 'atleta'}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1.5">
                {activeGroup.authorId === currentUser.uid && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowAuthorInsights((prev) => !prev)}
                      title="Vistas e interacciones"
                      className="min-h-[36px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span className="font-mono-num">
                        {storyInteractions.filter((i) => i.kind === 'view').length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHighlightDialogOpen(true)}
                      title="Guardar en Destacadas"
                      className="min-h-[36px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      Destacar
                    </button>
                    <button
                      type="button"
                      disabled={deletingStory}
                      onClick={async () => {
                        setStoryActionError('');
                        setDeletingStory(true);
                        try {
                          await deleteUserStory(activeStory.id);
                          handleNextStory();
                        } catch (err) {
                          setStoryActionError(
                            err instanceof Error && err.message
                              ? err.message
                              : 'No se pudo eliminar la historia. Verifica tu conexión e intenta de nuevo.'
                          );
                        } finally {
                          setDeletingStory(false);
                        }
                      }}
                      aria-label="Eliminar historia"
                      className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-red-600/80 flex items-center justify-center disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setViewerGroupIdx(null);
                    setHighlightDialogOpen(false);
                    setStoryActionError('');
                  }}
                  aria-label="Cerrar historia"
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-white/25 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {storyActionError && (
              <div
                role="alert"
                className="mx-3 mt-2 rounded-xl bg-red-600/90 px-3 py-2 text-xs font-semibold text-white flex items-center justify-between gap-2 z-20"
              >
                <span>{storyActionError}</span>
                <button
                  type="button"
                  onClick={() => setStoryActionError('')}
                  className="shrink-0 underline font-bold"
                >
                  Cerrar
                </button>
              </div>
            )}

            {/* Media Content (hold to pause auto-advance) */}
            <div
              className="relative flex-1 flex items-center justify-center overflow-hidden select-none"
              onPointerDown={() => setIsHoldingStory(true)}
              onPointerUp={() => setIsHoldingStory(false)}
              onPointerCancel={() => setIsHoldingStory(false)}
              onPointerLeave={() => setIsHoldingStory(false)}
            >
              {activeStory.mediaType === 'image' && activeStory.mediaUrl && (
                <img
                  decoding="async"
                  loading="lazy"
                  src={resolveMediaSrc(activeStory.mediaUrl)}
                  alt={activeStory.caption || 'Historia'}
                  className="w-full h-full object-contain bg-black"
                />
              )}

              {activeStory.mediaType === 'video' && activeStory.mediaUrl && (() => {
                const parsed = parseEmbedVideoUrl(activeStory.mediaUrl);
                if (parsed?.kind === 'youtube' || parsed?.kind === 'vimeo') {
                  if (!isOnline) {
                    return (
                      <div className="p-6 text-center text-xs text-zinc-300">
                        Este video en línea requiere conexión a internet para reproducirse.
                      </div>
                    );
                  }
                  return (
                    <iframe
                      key={activeStory.id}
                      src={parsed.src}
                      title="Video historia"
                      className="w-full aspect-video"
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                    />
                  );
                }
                return (
                  <video
                    key={activeStory.id}
                    src={resolveMediaSrc(activeStory.mediaUrl)}
                    controls
                    autoPlay
                    playsInline
                    preload="metadata"
                    onEnded={() => handleNextStory()}
                    className="w-full h-full object-contain bg-black"
                  />
                );
              })()}

              {activeStory.mediaType === 'text' && (
                <div
                  className={`w-full h-full flex items-center justify-center p-8 text-center ${getStoryGradientClass(
                    activeStory.bgGradient
                  )}`}
                >
                  <p className="font-display text-2xl font-extrabold text-white leading-snug break-words">
                    {activeStory.caption}
                  </p>
                </div>
              )}

              {/* Interactive Poll Overlay */}
              {activeStory.pollQuestion &&
                activeStory.pollOptions &&
                activeStory.pollOptions.length >= 2 && (() => {
                  const pollVotes = storyInteractions.filter((i) => i.kind === 'poll_vote');
                  const myVote = pollVotes.find((v) => v.viewerId === currentUser.uid);
                  const totalVotes = pollVotes.length;
                  return (
                    <div className="absolute bottom-4 left-4 right-4 z-20 rounded-2xl bg-black/75 backdrop-blur-md border border-white/15 p-3.5 space-y-2">
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <BarChart2 className="w-3.5 h-3.5 text-[#F04E23]" />
                        {activeStory.pollQuestion}
                      </p>
                      <div className="space-y-1.5">
                        {activeStory.pollOptions.map((opt) => {
                          const count = pollVotes.filter((v) => v.pollOptionId === opt.id).length;
                          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                          const picked = myVote?.pollOptionId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={Boolean(myVote) || interactionBusy}
                              onClick={() => void handleStoryPollVote(opt.id)}
                              className={`relative w-full min-h-[36px] rounded-xl px-3 text-left text-xs font-semibold overflow-hidden border ${
                                picked
                                  ? 'border-[#F04E23] text-white'
                                  : 'border-white/20 text-zinc-100 hover:border-white/40'
                              }`}
                            >
                              {myVote && (
                                <span
                                  className="absolute inset-y-0 left-0 bg-[#F04E23]/40 transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              )}
                              <span className="relative z-10 flex items-center justify-between gap-2">
                                <span>{opt.text}</span>
                                {myVote && (
                                  <span className="font-mono-num text-xs">{pct}%</span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

              {/* Prev / Next Navigation Buttons */}
              <button
                type="button"
                onClick={handlePrevStory}
                aria-label="Historia anterior"
                className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 flex items-center justify-center"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleNextStory}
                aria-label="Siguiente historia"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 flex items-center justify-center"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {activeStory.mediaType !== 'text' && activeStory.caption && (
              <div className="px-5 py-3 bg-gradient-to-t from-black/90 to-black/30 text-center">
                <p className="text-sm text-white leading-relaxed">{activeStory.caption}</p>
              </div>
            )}

            {/* Viewer Reaction & Reply Bar OR Author Insights Footer */}
            {activeGroup.authorId !== currentUser.uid ? (
              <div className="px-4 py-3 bg-black/90 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {STORY_QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        disabled={interactionBusy}
                        onClick={() => void handleStoryReaction(emoji)}
                        className="min-h-[34px] min-w-[34px] rounded-xl bg-white/10 hover:bg-white/20 text-sm flex items-center justify-center"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  {interactionNotice && (
                    <span className="text-xs text-emerald-400 font-semibold">
                      {interactionNotice}
                    </span>
                  )}
                </div>
                <form onSubmit={handleSendStoryReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={240}
                    value={storyReplyInput}
                    onFocus={() => setIsReplyFocused(true)}
                    onBlur={() => setIsReplyFocused(false)}
                    onChange={(e) => setStoryReplyInput(e.target.value)}
                    placeholder={`Responder a ${activeGroup.authorName.split(' ')[0]}...`}
                    className="flex-1 min-h-[38px] rounded-xl bg-white/10 border border-white/15 px-3 text-xs text-white placeholder:text-zinc-400"
                  />
                  <button
                    type="submit"
                    disabled={interactionBusy || !storyReplyInput.trim()}
                    aria-label="Enviar respuesta a historia"
                    className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F04E23] text-white flex items-center justify-center disabled:opacity-45"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            ) : (
              showAuthorInsights && (
                <div className="px-4 py-3 bg-[#15181E] border-t border-white/15 max-h-44 overflow-y-auto space-y-2 text-xs">
                  <div className="flex items-center justify-between text-zinc-300 font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#F04E23]" />
                      Actividad de tu historia
                    </span>
                    <span className="font-mono-num text-xs text-zinc-400">
                      {storyInteractions.filter((i) => i.kind === 'view').length} vistas ·{' '}
                      {storyInteractions.filter((i) => i.kind === 'reaction').length} reacciones ·{' '}
                      {storyInteractions.filter((i) => i.kind === 'reply').length} respuestas
                    </span>
                  </div>
                  {storyInteractions.length === 0 ? (
                    <p className="text-xs text-zinc-400">
                      Aún no hay vistas ni respuestas registradas.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {storyInteractions.slice(0, 15).map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-zinc-200 truncate">
                            {item.viewerName || 'Atleta'}
                          </span>
                          <span className="text-zinc-400 truncate max-w-[200px]">
                            {item.kind === 'view'
                              ? 'Vio tu historia'
                              : item.kind === 'reaction'
                              ? `Reaccionó ${item.emoji || '🔥'}`
                              : item.kind === 'poll_vote'
                              ? 'Votó en encuesta'
                              : `"${item.replyText || ''}"`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}

            {/* Save to Highlight Sub-Modal */}
            {highlightDialogOpen && (
              <div className="absolute inset-0 z-30 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
                <form
                  onSubmit={handleSaveToHighlight}
                  className="w-full rounded-2xl bg-[#1A1E24] border border-white/15 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-base font-bold text-white">
                      Guardar en Destacadas
                    </h4>
                    <button
                      type="button"
                      onClick={() => setHighlightDialogOpen(false)}
                      className="text-zinc-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {myHighlights.length > 0 && (
                    <select
                      value={selectedHighlightId}
                      onChange={(e) => setSelectedHighlightId(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl bg-[#0A0C0F] border border-white/15 px-3 text-xs text-white"
                    >
                      <option value="">+ Crear nueva destacada</option>
                      {myHighlights.map((h) => (
                        <option key={h.id} value={h.id}>
                          Añadir a: {h.title} ({h.items.length})
                        </option>
                      ))}
                    </select>
                  )}

                  {!selectedHighlightId && (
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_BOUNDS.MAX_HIGHLIGHT_TITLE}
                      value={newHighlightTitle}
                      onChange={(e) => setNewHighlightTitle(e.target.value)}
                      placeholder="Nombre (ej. PRs, Pierna, Transformación)"
                      className="w-full min-h-[42px] rounded-xl bg-[#0A0C0F] border border-white/15 px-3 text-xs text-white"
                    />
                  )}

                  {highlightFeedback && (
                    <p className="text-xs font-semibold text-emerald-400">
                      {highlightFeedback}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={highlightBusy}
                    className="w-full min-h-[44px] rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50"
                  >
                    {highlightBusy ? 'Guardando...' : 'Guardar historia destacada'}
                  </button>
                </form>
              </div>
            )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
