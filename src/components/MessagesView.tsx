import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CornerUpLeft,
  Flame,
  Image as ImageIcon,
  MessageSquare,
  Phone,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import {
  deleteDirectConversation,
  deleteDirectMessage,
  getConversationId,
  getEffectiveTier,
  sendDirectMessage,
  setConversationTypingStatus,
  subscribeConversationCalls,
  subscribeConversationMessages,
  subscribePartnerTypingStatus,
  subscribeUserConversations,
  toggleMessageReaction,
  toTimestampMs,
} from '../services/gymService';
import {
  CallType,
  DirectConversation,
  DirectMessage,
  MembershipTier,
  PublicProfile,
  SCHEMA_BOUNDS,
  UserAppPreferences,
  UserFollow,
  UserProfile,
} from '../types';
import { ALBA_CLASSES } from '../design/tokens';
import { compressImageFile, resolveMediaSrc } from '../utils/mediaUtils';
import { Button, OfflineBanner } from './ui';
import { StreakCelebrationPayload } from './StreakCelebrationModal';
import { SocialAvatar, VerifiedBadge } from './VerifiedBadge';
import { VoiceRecorderButton } from './VoiceRecorderButton';

const CallOverlayModal = lazy(() => import('./CallOverlayModal'));

const ALLOWED_DM_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const DM_QUICK_EMOJIS = ['🔥', '💪', '👏', '❤️', '😂'] as const;

interface MessagesViewProps {
  currentUser: UserProfile;
  isCurrentVerified: boolean;
  effectiveTier?: MembershipTier;
  isAdmin?: boolean;
  userAppPrefs?: UserAppPreferences;
  allProfiles: PublicProfile[];
  follows: UserFollow[];
  initialPartnerUid?: string | null;
  onClearInitialPartner?: () => void;
  initialDraftText?: string;
  onClearInitialDraft?: () => void;
  blockedUidSet?: Set<string>;
  onOpenUserProfile: (uid: string) => void;
  onOpenMembership?: (tab: 'qr' | 'pro') => void;
  onTriggerStreakCelebration: (payload: StreakCelebrationPayload) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUser,
  isCurrentVerified,
  effectiveTier,
  isAdmin,
  userAppPrefs,
  allProfiles,
  follows,
  initialPartnerUid,
  onClearInitialPartner,
  initialDraftText,
  onClearInitialDraft,
  blockedUidSet,
  onOpenUserProfile,
  onOpenMembership,
  onTriggerStreakCelebration,
}) => {
  const canUploadPhoto = Boolean(
    isAdmin || (effectiveTier ?? getEffectiveTier(currentUser)) !== 'promedio'
  );
  const [conversations, setConversations] = useState<DirectConversation[]>([]);
  const [activePartnerUid, setActivePartnerUid] = useState<string | null>(
    initialPartnerUid || null
  );
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [inboxFilter, setInboxFilter] = useState<'chats' | 'friends' | 'all'>('chats');
  const [queuedShareDraft, setQueuedShareDraft] = useState('');
  const [textInput, setTextInput] = useState('');
  const [replyingTo, setReplyingTo] = useState<DirectMessage | null>(null);
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState('');
  const [pendingAudioUrl, setPendingAudioUrl] = useState('');
  const [processingMedia, setProcessingMedia] = useState(false);
  const [sending, setSending] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState('');
  const [visiblePeopleLimit, setVisiblePeopleLimit] = useState(20);
  const [visibleMessagesLimit, setVisibleMessagesLimit] = useState(20);
  const [activeCallState, setActiveCallState] = useState<{
    convId: string;
    partner: PublicProfile;
    direction: 'outgoing' | 'incoming';
    callType: CallType;
    callId?: string;
  } | null>(null);
  const [partnerTyping, setPartnerTyping] = useState<{
    isTyping: boolean;
    replying: boolean;
    updatedAtMs: number | null;
  }>({ isTyping: false, replying: false, updatedAtMs: null });
  const [pendingDeletedMsgIds, setPendingDeletedMsgIds] = useState<Set<string>>(new Set());
  const [pendingDeletedConvIds, setPendingDeletedConvIds] = useState<Set<string>>(new Set());
  const [undoToast, setUndoToast] = useState<{
    id: string;
    kind: 'message' | 'conversation';
    convId: string;
    itemId: string;
    label: string;
  } | null>(null);

  const isOnline = useOnlineStatus();
  const reducedMotion = useReducedMotionPreference(userAppPrefs?.reducedMotion);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastSentAtRef = useRef(0);
  const queuedShareRef = useRef('');
  const dismissedCallIdsRef = useRef<Set<string>>(new Set());
  const activeCallOpenRef = useRef(false);
  activeCallOpenRef.current = Boolean(activeCallState);
  const pendingDeleteTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const typingBroadcastAtRef = useRef(0);
  const typingIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingActiveRef = useRef(false);

  useEffect(() => {
    if (initialPartnerUid && initialPartnerUid !== currentUser.uid) {
      setActivePartnerUid(initialPartnerUid);
      onClearInitialPartner?.();
    }
  }, [initialPartnerUid, currentUser.uid, onClearInitialPartner]);

  useEffect(() => {
    const cleanDraft = (initialDraftText || '').trim().slice(0, SCHEMA_BOUNDS.MAX_DM_TEXT);
    if (!cleanDraft) return;
    if (activePartnerUid) {
      setTextInput(cleanDraft);
      queuedShareRef.current = '';
      setQueuedShareDraft('');
    } else {
      queuedShareRef.current = cleanDraft;
      setQueuedShareDraft(cleanDraft);
    }
    onClearInitialDraft?.();
  }, [initialDraftText, activePartnerUid, onClearInitialDraft]);

  useEffect(() => {
    const unsub = subscribeUserConversations(currentUser.uid, setConversations);
    return () => unsub();
  }, [currentUser.uid]);

  const activeConvId = useMemo(() => {
    if (!activePartnerUid || activePartnerUid === currentUser.uid) return null;
    try {
      return getConversationId(currentUser.uid, activePartnerUid);
    } catch {
      return null;
    }
  }, [currentUser.uid, activePartnerUid]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeConversationMessages(
      activeConvId,
      currentUser.uid,
      setMessages
    );
    return () => unsub();
  }, [activeConvId, currentUser.uid]);

  useEffect(() => {
    if (activePartnerUid && queuedShareRef.current) {
      setTextInput(queuedShareRef.current);
      queuedShareRef.current = '';
      setQueuedShareDraft('');
    } else {
      setTextInput('');
    }
    setPendingPhotoUrl('');
    setPendingAudioUrl('');
    setReplyingTo(null);
    setErrMsg('');
    setPreviewPhotoUrl('');
    setVisibleMessagesLimit(20);
  }, [activePartnerUid]);

  useEffect(() => {
    if (!previewPhotoUrl) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewPhotoUrl('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewPhotoUrl]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConvId, partnerTyping.isTyping]);

  // Real-time typing subscription (partner only, strictly real Firestore state)
  useEffect(() => {
    if (!activeConvId || !activePartnerUid) {
      setPartnerTyping({ isTyping: false, replying: false, updatedAtMs: null });
      return;
    }
    const unsub = subscribePartnerTypingStatus(activeConvId, activePartnerUid, setPartnerTyping);
    return () => unsub();
  }, [activeConvId, activePartnerUid]);

  // Auto-expire stale partner typing status locally if partner drops offline mid-keystroke
  useEffect(() => {
    if (!partnerTyping.isTyping) return;
    const staleTimer = window.setTimeout(() => {
      setPartnerTyping((prev) =>
        prev.isTyping ? { isTyping: false, replying: false, updatedAtMs: prev.updatedAtMs } : prev
      );
    }, 10_500);
    return () => window.clearTimeout(staleTimer);
  }, [partnerTyping.isTyping, partnerTyping.updatedAtMs]);

  const broadcastTyping = useCallback(
    (isTypingNow: boolean, isReplyingNow: boolean, force = false) => {
      if (!activeConvId || userAppPrefs?.hideActivityStatus) return;
      const now = Date.now();
      if (isTypingNow) {
        if (!force && lastTypingActiveRef.current && now - typingBroadcastAtRef.current < 2400) {
          return;
        }
        typingBroadcastAtRef.current = now;
        lastTypingActiveRef.current = true;
        void setConversationTypingStatus(activeConvId, currentUser.uid, true, isReplyingNow);
      } else if (lastTypingActiveRef.current || force) {
        lastTypingActiveRef.current = false;
        typingBroadcastAtRef.current = 0;
        void setConversationTypingStatus(activeConvId, currentUser.uid, false, false);
      }
    },
    [activeConvId, currentUser.uid, userAppPrefs?.hideActivityStatus]
  );

  // Sync typing/replying state cleanly with debounced idle auto-clear
  useEffect(() => {
    if (typingIdleTimerRef.current) {
      clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    const hasDraft = textInput.trim().length > 0;
    const isComposing = hasDraft || Boolean(replyingTo);
    if (!activeConvId || !isComposing) {
      broadcastTyping(false, false);
      return;
    }
    broadcastTyping(true, Boolean(replyingTo));
    typingIdleTimerRef.current = setTimeout(() => {
      broadcastTyping(false, false);
      typingIdleTimerRef.current = null;
    }, 3500);
    return () => {
      if (typingIdleTimerRef.current) {
        clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
    };
  }, [activeConvId, textInput, replyingTo, broadcastTyping]);

  // Clear typing indicator on unmount or chat switch
  useEffect(() => {
    return () => {
      if (activeConvId && lastTypingActiveRef.current) {
        lastTypingActiveRef.current = false;
        void setConversationTypingStatus(activeConvId, currentUser.uid, false, false);
      }
    };
  }, [activeConvId, currentUser.uid]);

  // Clean up any pending undo timers on unmount
  useEffect(() => {
    const timersMap = pendingDeleteTimersRef.current;
    return () => {
      timersMap.forEach((timer) => clearTimeout(timer));
      timersMap.clear();
    };
  }, []);

  const profileMap = useMemo(() => {
    const map = new Map<string, PublicProfile>();
    for (const p of allProfiles) {
      map.set(p.uid, p);
    }
    return map;
  }, [allProfiles]);

  // Mutual friends: I follow them AND they follow me
  const mutualFriendIds = useMemo(() => {
    const followingSet = new Set(
      follows.filter((f) => f.followerId === currentUser.uid).map((f) => f.targetId)
    );
    const mutual = new Set<string>();
    for (const f of follows) {
      if (f.targetId === currentUser.uid && followingSet.has(f.followerId)) {
        mutual.add(f.followerId);
      }
    }
    return mutual;
  }, [follows, currentUser.uid]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const activePartnerProfile: PublicProfile | null = useMemo(() => {
    if (!activePartnerUid) return null;
    const found = profileMap.get(activePartnerUid);
    if (found) return found;
    if (activeConversation) {
      const isU1 = activeConversation.user1Id === activePartnerUid;
      return {
        uid: activePartnerUid,
        username: isU1
          ? activeConversation.user1Username
          : activeConversation.user2Username,
        displayName: isU1
          ? activeConversation.user1Name
          : activeConversation.user2Name,
        bio: '',
        photoUrl: isU1
          ? activeConversation.user1Photo
          : activeConversation.user2Photo,
        coverUrl: '',
        goal: 'hypertrophy',
        level: 'intermediate',
        membershipTier: 'promedio',
        isVerifiedPro: isU1
          ? activeConversation.user1Verified
          : activeConversation.user2Verified,
        streakDays: 0,
      };
    }
    return null;
  }, [activePartnerUid, profileMap, activeConversation]);

  const conversationListItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (inboxFilter === 'chats' && !q) {
      return conversations
        .filter((c) => {
          const partnerId = c.user1Id === currentUser.uid ? c.user2Id : c.user1Id;
          return !blockedUidSet?.has(partnerId) && !pendingDeletedConvIds.has(c.id);
        })
        .map((c) => {
          const partnerId = c.user1Id === currentUser.uid ? c.user2Id : c.user1Id;
          const p = profileMap.get(partnerId);
          return {
            convId: c.id,
            uid: partnerId,
            displayName:
              p?.displayName ||
              (c.user1Id === partnerId ? c.user1Name : c.user2Name) ||
              'Atleta',
            username:
              p?.username ||
              (c.user1Id === partnerId ? c.user1Username : c.user2Username) ||
              'atleta',
            photoUrl:
              p?.photoUrl ||
              (c.user1Id === partnerId ? c.user1Photo : c.user2Photo) ||
              '',
            verified:
              p?.isVerifiedPro ??
              (c.user1Id === partnerId ? c.user1Verified : c.user2Verified),
            isCoach: p?.isCoach,
            lastText: c.lastMessageText,
            streakCount: c.streakCount,
            isFriend: mutualFriendIds.has(partnerId),
          };
        });
    }

    const convByPartner = new Map<string, DirectConversation>();
    for (const c of conversations) {
      const pid = c.user1Id === currentUser.uid ? c.user2Id : c.user1Id;
      convByPartner.set(pid, c);
    }

    return allProfiles
      .filter((p) => p.uid !== currentUser.uid && !blockedUidSet?.has(p.uid))
      .filter((p) => {
        if (inboxFilter === 'friends' && !q) {
          return mutualFriendIds.has(p.uid);
        }
        return true;
      })
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q)
        );
      })
      .map((p) => {
        const c = convByPartner.get(p.uid);
        return {
          convId: c?.id || '',
          uid: p.uid,
          displayName: p.displayName,
          username: p.username,
          photoUrl: p.photoUrl,
          verified: p.isVerifiedPro,
          isCoach: p.isCoach,
          lastText: c?.lastMessageText || 'Toca para iniciar conversación',
          streakCount: c?.streakCount || 0,
          isFriend: mutualFriendIds.has(p.uid),
        };
      });
  }, [
    allProfiles,
    blockedUidSet,
    conversations,
    currentUser.uid,
    inboxFilter,
    mutualFriendIds,
    pendingDeletedConvIds,
    profileMap,
    searchTerm,
  ]);

  const paginatedPeople = useMemo(
    () => conversationListItems.slice(0, visiblePeopleLimit),
    [conversationListItems, visiblePeopleLimit]
  );

  const visibleMessages = useMemo(
    () =>
      messages
        .filter((m) => !pendingDeletedMsgIds.has(m.id))
        .slice(-visibleMessagesLimit),
    [messages, pendingDeletedMsgIds, visibleMessagesLimit]
  );

  const activePartnerRef = useRef<PublicProfile | null>(null);
  activePartnerRef.current = activePartnerProfile;
  const activePartnerSafeUid = activePartnerProfile?.uid || '';
  const isPartnerBlocked = Boolean(activePartnerSafeUid && blockedUidSet?.has(activePartnerSafeUid));

  useEffect(() => {
    if (!activeConvId || !activePartnerSafeUid || isPartnerBlocked) {
      return;
    }
    const unsub = subscribeConversationCalls(activeConvId, currentUser.uid, (calls) => {
      const incoming = calls.find(
        (c) =>
          c.status === 'ringing' &&
          c.calleeId === currentUser.uid &&
          !dismissedCallIdsRef.current.has(c.id)
      );
      if (incoming && !activeCallOpenRef.current && activePartnerRef.current) {
        setActiveCallState({
          convId: activeConvId,
          partner: activePartnerRef.current,
          direction: 'incoming',
          callType: incoming.callType,
          callId: incoming.id,
        });
      }
    });
    return () => unsub();
  }, [activeConvId, activePartnerSafeUid, isPartnerBlocked, currentUser.uid]);

  const startCall = (callType: CallType) => {
    if (!activeConvId || !activePartnerProfile) return;
    if (blockedUidSet?.has(activePartnerProfile.uid)) {
      setErrMsg('No puedes llamar a un usuario bloqueado.');
      return;
    }
    if (!isOnline) {
      setErrMsg('Necesitas conexión a internet para iniciar una llamada.');
      return;
    }
    setErrMsg('');
    setActiveCallState({
      convId: activeConvId,
      partner: activePartnerProfile,
      direction: 'outgoing',
      callType,
    });
  };

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!canUploadPhoto) {
      setErrMsg('Las fotos en mensajes directos son exclusivas de Alba Fitness Pro y Elite.');
      return;
    }
    if (!file) return;
    if (!ALLOWED_DM_IMAGE_MIMES.has(file.type)) {
      setErrMsg('Formato no permitido. Sube una imagen PNG, JPG o WebP.');
      return;
    }
    setErrMsg('');
    setProcessingMedia(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1080,
        maxHeight: 1080,
        maxBytes: 240_000,
      });
      setPendingPhotoUrl(compressed);
      setPendingAudioUrl('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePartnerProfile || sending || processingMedia) return;
    const hasPhoto = Boolean(pendingPhotoUrl);
    const hasAudio = Boolean(pendingAudioUrl);
    if (!textInput.trim() && !hasPhoto && !hasAudio) return;

    const now = Date.now();
    if (now - lastSentAtRef.current < 1200) {
      setErrMsg('Espera un instante antes de enviar otro mensaje.');
      return;
    }

    setSending(true);
    setErrMsg('');
    try {
      const result = await sendDirectMessage({
        senderProfile: currentUser,
        senderVerified: isCurrentVerified,
        recipient: activePartnerProfile,
        mediaType: hasPhoto ? 'image' : hasAudio ? 'audio' : 'text',
        text: textInput,
        mediaUrl: hasPhoto ? pendingPhotoUrl : hasAudio ? pendingAudioUrl : '',
        ...(replyingTo
          ? {
              replyToId: replyingTo.id,
              replyToText:
                replyingTo.text ||
                (replyingTo.mediaType === 'image' ? '📷 Foto' : '🎤 Nota de voz'),
            }
          : {}),
      });
      lastSentAtRef.current = Date.now();
      broadcastTyping(false, false, true);
      setTextInput('');
      setPendingPhotoUrl('');
      setPendingAudioUrl('');
      setReplyingTo(null);

      if (result.celebratedMilestone !== null) {
        onTriggerStreakCelebration({
          kind: 'chat',
          days: result.celebratedMilestone,
          partnerName: activePartnerProfile.displayName,
        });
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudo enviar el mensaje.');
    } finally {
      setSending(false);
    }
  };

  const handleToggleDmReaction = async (messageId: string, emoji: string) => {
    if (!activeConvId) return;
    try {
      await toggleMessageReaction(activeConvId, messageId, emoji, currentUser.uid);
    } catch {
      setErrMsg('No se pudo actualizar la reacción.');
    }
  };

  const UNDO_WINDOW_MS = 6500;

  const scheduleSwipeDeleteMessage = (messageId: string) => {
    if (!activeConvId) return;
    const key = `msg:${messageId}`;
    const existingTimer = pendingDeleteTimersRef.current.get(key);
    if (existingTimer) clearTimeout(existingTimer);

    setPendingDeletedMsgIds((prev) => {
      const next = new Set(prev);
      next.add(messageId);
      return next;
    });

    const toastId = `${key}-${Date.now()}`;
    setUndoToast({
      id: toastId,
      kind: 'message',
      convId: activeConvId,
      itemId: messageId,
      label: 'Mensaje eliminado',
    });

    const convIdSnapshot = activeConvId;
    const timer = setTimeout(async () => {
      pendingDeleteTimersRef.current.delete(key);
      setUndoToast((cur) => (cur?.id === toastId ? null : cur));
      try {
        await deleteDirectMessage(convIdSnapshot, messageId);
      } catch {
        setPendingDeletedMsgIds((prev) => {
          const next = new Set(prev);
          next.delete(messageId);
          return next;
        });
        setErrMsg('No se pudo eliminar el mensaje.');
      }
    }, UNDO_WINDOW_MS);

    pendingDeleteTimersRef.current.set(key, timer);
  };

  const scheduleSwipeDeleteConversation = (convId: string, partnerName: string) => {
    if (!convId) return;
    const key = `conv:${convId}`;
    const existingTimer = pendingDeleteTimersRef.current.get(key);
    if (existingTimer) clearTimeout(existingTimer);

    setPendingDeletedConvIds((prev) => {
      const next = new Set(prev);
      next.add(convId);
      return next;
    });

    if (activeConvId === convId) {
      setActivePartnerUid(null);
    }

    const toastId = `${key}-${Date.now()}`;
    setUndoToast({
      id: toastId,
      kind: 'conversation',
      convId,
      itemId: convId,
      label: `Chat con ${partnerName.split(' ')[0]} eliminado`,
    });

    const timer = setTimeout(async () => {
      pendingDeleteTimersRef.current.delete(key);
      setUndoToast((cur) => (cur?.id === toastId ? null : cur));
      try {
        await deleteDirectConversation(convId);
      } catch {
        setPendingDeletedConvIds((prev) => {
          const next = new Set(prev);
          next.delete(convId);
          return next;
        });
        setErrMsg('No se pudo eliminar la conversación.');
      }
    }, UNDO_WINDOW_MS);

    pendingDeleteTimersRef.current.set(key, timer);
  };

  const handleUndoPendingDelete = () => {
    if (!undoToast) return;
    const key =
      undoToast.kind === 'message'
        ? `msg:${undoToast.itemId}`
        : `conv:${undoToast.itemId}`;
    const timer = pendingDeleteTimersRef.current.get(key);
    if (timer) {
      clearTimeout(timer);
      pendingDeleteTimersRef.current.delete(key);
    }
    if (undoToast.kind === 'message') {
      setPendingDeletedMsgIds((prev) => {
        const next = new Set(prev);
        next.delete(undoToast.itemId);
        return next;
      });
    } else {
      setPendingDeletedConvIds((prev) => {
        const next = new Set(prev);
        next.delete(undoToast.itemId);
        return next;
      });
    }
    setUndoToast(null);
  };

  const currentChatStreak = activeConversation?.streakCount || 0;

  return (
    <div className="alba-view-enter space-y-4">
      <OfflineBanner
        isOnline={isOnline}
        testId="messages-offline-banner"
        message="Estás sin conexión. Puedes leer conversaciones cargadas; enviar mensajes, audios o fotos requiere internet."
      />
      <div className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[620px]">
      {/* Left Conversations & Athlete Search Pane */}
      <aside
        className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--alba-hairline)] flex flex-col ${
          activePartnerUid ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 sm:p-5 border-b border-[var(--alba-hairline)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-lg font-extrabold text-[var(--alba-ink)]">
              Mensajes directos
            </h1>
            <span className="font-mono-num text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              Racha desde {SCHEMA_BOUNDS.CHAT_STREAK_ACTIVATION_DAYS}d
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setVisiblePeopleLimit(20);
              }}
              placeholder="Buscar atleta o @usuario..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs"
            />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)]">
            {(
              [
                ['chats', `Chats (${conversations.length})`],
                ['friends', `Amigos (${mutualFriendIds.size})`],
                ['all', 'Todos'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setInboxFilter(k);
                  setVisiblePeopleLimit(20);
                }}
                className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                  inboxFilter === k
                    ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {queuedShareDraft && !activePartnerUid && (
            <div className="rounded-xl border border-[#F04E23]/30 bg-[#F04E23]/10 p-2.5 flex items-start justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-[#F04E23]">
                  Selecciona un atleta para enviar tu logro:
                </p>
                <p className="text-zinc-700 dark:text-zinc-200 line-clamp-2 mt-0.5">
                  {queuedShareDraft}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  queuedShareRef.current = '';
                  setQueuedShareDraft('');
                }}
                aria-label="Cancelar envío compartido"
                className="text-zinc-500 hover:text-zinc-800 dark:hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.05]">
          {conversationListItems.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Users className="w-7 h-7 mx-auto text-zinc-300 dark:text-zinc-700" />
              <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                {inboxFilter === 'chats'
                  ? 'Aún no tienes chats activos'
                  : 'No hay atletas en esta lista'}
              </p>
              <button
                type="button"
                onClick={() => setInboxFilter('all')}
                className="text-xs font-semibold text-[#F04E23] hover:underline"
              >
                Explorar atletas para escribir
              </button>
            </div>
          ) : (
            <>
              {paginatedPeople.map((item) => {
                const selected = activePartnerUid === item.uid;
                const canDeleteConv = Boolean(item.convId && inboxFilter === 'chats');
                return (
                  <div key={item.uid} className="relative overflow-hidden">
                    {canDeleteConv && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-y-0 right-0 w-24 bg-red-600/95 text-white flex items-center justify-end pr-4 gap-1 text-xs font-bold"
                      >
                        <Trash2 className="w-4 h-4" />
                      </div>
                    )}
                    <motion.div
                      drag={canDeleteConv ? 'x' : false}
                      dragDirectionLock
                      dragConstraints={{ left: -96, right: 0 }}
                      dragElastic={0.12}
                      dragSnapToOrigin
                      onDragEnd={(_, info) => {
                        if (canDeleteConv && (info.offset.x <= -64 || info.velocity.x < -380)) {
                          scheduleSwipeDeleteConversation(item.convId, item.displayName);
                        }
                      }}
                      className={`relative z-10 flex items-center bg-[var(--alba-surface)] ${
                        selected
                          ? 'bg-[#F04E23]/10'
                          : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActivePartnerUid(item.uid);
                          setErrMsg('');
                        }}
                        className="flex-1 min-w-0 px-4 py-3.5 flex items-center gap-3 text-left transition-colors"
                      >
                        <SocialAvatar
                          src={item.photoUrl}
                          name={item.displayName}
                          sizeClass="w-11 h-11"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-[var(--alba-ink)] inline-flex items-center gap-1 truncate">
                              <span className="truncate">{item.displayName}</span>
                              <VerifiedBadge verified={item.verified} isCoach={item.isCoach} />
                            </p>
                            {item.streakCount >= SCHEMA_BOUNDS.CHAT_STREAK_ACTIVATION_DAYS && (
                              <span className="px-2 py-0.5 rounded-lg bg-[#F04E23]/15 text-[#F04E23] font-mono-num text-xs font-bold inline-flex items-center gap-0.5 shrink-0">
                                <Flame className="w-3 h-3" />
                                {item.streakCount}d
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {item.lastText}
                          </p>
                        </div>
                      </button>
                      {canDeleteConv && (
                        <button
                          type="button"
                          onClick={() =>
                            scheduleSwipeDeleteConversation(item.convId, item.displayName)
                          }
                          aria-label={`Eliminar chat con ${item.displayName}`}
                          title="Desliza o toca para eliminar chat"
                          className="mr-2 min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-500 hover:bg-red-500/10 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </motion.div>
                  </div>
                );
              })}

              {conversationListItems.length > visiblePeopleLimit && (
                <div className="p-3 text-center">
                  <button
                    type="button"
                    onClick={() => setVisiblePeopleLimit((prev) => prev + 20)}
                    className="min-h-[38px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                  >
                    Cargar más ({conversationListItems.length - visiblePeopleLimit} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      {/* Right Chat Thread */}
      <section
        className={`lg:col-span-8 flex flex-col ${
          activePartnerUid ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {!activePartnerProfile ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <MessageSquare className="w-10 h-10 text-zinc-300 dark:text-zinc-700" />
            <p className="font-display text-base font-bold text-[var(--alba-ink)]">
              Selecciona una conversación o busca a un atleta
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
              Envía texto, fotos o notas de voz. Si ambos chatean durante{' '}
              {SCHEMA_BOUNDS.CHAT_STREAK_ACTIVATION_DAYS} días seguidos activarán una racha 🔥 con festejos por cada meta.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header — responsive layout so action buttons never overlap names at 360px */}
            <header
              data-testid="chat-thread-header"
              className="px-4 sm:px-5 py-3.5 border-b border-[var(--alba-hairline)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[var(--alba-surface)]"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1 w-full overflow-hidden">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setActivePartnerUid(null)}
                  aria-label="Volver a conversaciones"
                  className="lg:hidden shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </Button>
                <button
                  type="button"
                  onClick={() => onOpenUserProfile(activePartnerProfile.uid)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden text-left group min-h-[48px]"
                >
                  <span className="relative shrink-0">
                    <SocialAvatar
                      src={activePartnerProfile.photoUrl}
                      name={activePartnerProfile.displayName}
                      sizeClass="w-10 h-10 shrink-0"
                    />
                    {isOnline && !userAppPrefs?.hideActivityStatus && (
                      <span
                        data-testid="chat-online-dot"
                        aria-hidden="true"
                        className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--alba-surface)]"
                      />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-bold flex items-center gap-1 min-w-0 group-hover:underline ${ALBA_CLASSES.textPrimary}`}>
                      <span className="truncate">{activePartnerProfile.displayName}</span>
                      <span className="shrink-0">
                        <VerifiedBadge
                          verified={activePartnerProfile.isVerifiedPro}
                          isCoach={activePartnerProfile.isCoach}
                        />
                      </span>
                    </p>
                    <p className={`text-xs truncate ${partnerTyping.isTyping ? 'text-[#F04E23] font-semibold' : isOnline && !userAppPrefs?.hideActivityStatus ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ALBA_CLASSES.textMuted}`}>
                      @{activePartnerProfile.username || 'atleta'} ·{' '}
                      {partnerTyping.isTyping
                        ? partnerTyping.replying
                          ? 'Respondiendo...'
                          : 'Escribiendo...'
                        : sending
                        ? 'Enviando...'
                        : userAppPrefs?.hideActivityStatus
                        ? 'Estado oculto'
                        : isOnline
                        ? 'En línea'
                        : 'Sin conexión'}
                    </p>
                  </div>
                </button>
              </div>

              {/* Call Controls + Chat Streak Status — cleanly separated from name */}
              <div className="flex items-center justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t border-[var(--alba-hairline)] sm:border-t-0">
                <Button
                  variant="secondary"
                  size="icon"
                  disabled={!isOnline || Boolean(blockedUidSet?.has(activePartnerProfile.uid))}
                  onClick={() => startCall('audio')}
                  aria-label={`Llamada de voz con ${activePartnerProfile.displayName}`}
                  title="Llamada de voz"
                  className="hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400"
                >
                  <Phone className="w-4 h-4" />
                </Button>
                <Button
                  variant="secondary"
                  size="icon"
                  disabled={!isOnline || Boolean(blockedUidSet?.has(activePartnerProfile.uid))}
                  onClick={() => startCall('video')}
                  aria-label={`Videollamada con ${activePartnerProfile.displayName}`}
                  title="Videollamada"
                  className="hover:border-[#F04E23]/55 hover:text-[#F04E23]"
                >
                  <Video className="w-4 h-4" />
                </Button>
                {currentChatStreak >= SCHEMA_BOUNDS.CHAT_STREAK_ACTIVATION_DAYS ? (
                  <div className="min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] bg-[#F04E23]/15 text-[#F04E23] text-xs font-bold font-mono-num inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Flame className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">Racha {currentChatStreak} días</span>
                    <span className="sm:hidden">{currentChatStreak}d</span>
                  </div>
                ) : (
                  <div className={`min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] text-xs font-semibold font-mono-num inline-flex items-center gap-1.5 whitespace-nowrap ${ALBA_CLASSES.textMuted}`}>
                    <Flame className="w-4 h-4 shrink-0" />
                    <span>
                      {currentChatStreak}/{SCHEMA_BOUNDS.CHAT_STREAK_ACTIVATION_DAYS}d
                    </span>
                  </div>
                )}
              </div>
            </header>

            {/* Prominent Warm Chat Streak Banner */}
            <div className="px-4 sm:px-5 pt-3.5 bg-[var(--alba-surface-subtle)]/50 dark:bg-[#0D1015]">
              <div className="rounded-2xl bg-[#FFF2E8] dark:bg-[#23150F] border border-[#F04E23]/25 px-4 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-[var(--alba-ink)]">
                <Flame className="w-4 h-4 text-[#F04E23] fill-current shrink-0" />
                <span>
                  {currentChatStreak >= SCHEMA_BOUNDS.CHAT_STREAK_ACTIVATION_DAYS ? (
                    <>
                      Racha de Chat:{' '}
                      <span className="font-mono-num text-[#F04E23]">
                        {currentChatStreak} {currentChatStreak === 1 ? 'día' : 'días'}
                      </span>
                    </>
                  ) : (
                    <>
                      Racha de Chat:{' '}
                      <span className="font-mono-num text-[#F04E23]">
                        {currentChatStreak}/{SCHEMA_BOUNDS.CHAT_STREAK_ACTIVATION_DAYS} días
                      </span>
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 p-4 sm:p-5 space-y-3.5 overflow-y-auto max-h-[440px] bg-[var(--alba-surface-subtle)]/50 dark:bg-[#0D1015]">
              {messages.length > visibleMessagesLimit && (
                <div className="flex justify-center pb-2">
                  <button
                    type="button"
                    onClick={() => setVisibleMessagesLimit((prev) => prev + 20)}
                    className="min-h-[36px] px-3.5 rounded-full border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink-secondary)] hover:border-[#F04E23]/40"
                  >
                    Cargar mensajes anteriores ({messages.length - visibleMessagesLimit} más)
                  </button>
                </div>
              )}

              {visibleMessages.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-xs text-[var(--alba-ink-muted)]">
                    Saluda a {activePartnerProfile.displayName} para iniciar su racha diaria de chat.
                  </p>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                {visibleMessages.map((m) => {
                  const isMine = m.senderId === currentUser.uid;
                  const resolved = m.mediaUrl ? resolveMediaSrc(m.mediaUrl) : '';
                  const createdMs = toTimestampMs(m.createdAt);
                  const timeLabel =
                    createdMs !== null && createdMs > 0
                      ? new Date(createdMs).toLocaleTimeString('es-MX', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';
                  const reactionEntries = Object.entries(m.reactions || {}).filter(
                    ([, uids]) => Array.isArray(uids) && uids.length > 0
                  );
                  const senderShort = isMine
                    ? currentUser.displayName.split(' ')[0] || 'Tú'
                    : activePartnerProfile.displayName.split(' ')[0] || 'Atleta';

                  return (
                    <motion.div
                      key={m.id}
                      layout={!reducedMotion}
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -72, height: 0, marginBottom: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="relative overflow-hidden rounded-2xl"
                    >
                      {/* Swipe-to-Delete Backdrop */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-1 right-0 w-24 rounded-2xl bg-red-600/90 text-white flex items-center justify-end pr-4 gap-1 text-xs font-bold"
                      >
                        <Trash2 className="w-4 h-4" />
                      </div>

                      <motion.div
                        drag="x"
                        dragDirectionLock
                        dragConstraints={{ left: -96, right: 0 }}
                        dragElastic={0.14}
                        dragSnapToOrigin
                        onDragEnd={(_, info) => {
                          if (info.offset.x <= -62 || info.velocity.x < -380) {
                            scheduleSwipeDeleteMessage(m.id);
                          }
                        }}
                        data-testid={`dm-message-row-${m.id}`}
                        className={`relative z-10 group flex flex-col ${isMine ? 'items-end' : 'items-start'} gap-1 bg-[var(--alba-surface-subtle)]/95 dark:bg-[#0D1015] py-0.5`}
                      >
                      <span className="px-1 text-xs font-medium text-[var(--alba-ink-muted)] font-mono-num">
                        {senderShort}
                        {timeLabel ? ` (${timeLabel})` : ''}
                      </span>

                      <div
                        className={`max-w-[84%] sm:max-w-[72%] rounded-2xl px-4 py-3 space-y-2 ${
                          isMine
                            ? 'bg-gradient-to-br from-[#F04E23] to-[#EA580C] text-white rounded-br-sm shadow-sm shadow-[#F04E23]/20'
                            : 'bg-[var(--alba-surface)] dark:bg-[#1A1F27] border border-[var(--alba-hairline)] text-[var(--alba-ink)] rounded-bl-sm shadow-xs'
                        }`}
                      >
                        {m.replyToText && (
                          <div
                            className={`rounded-xl px-2.5 py-1.5 text-xs ${
                              isMine
                                ? 'bg-black/20 text-white/90'
                                : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)]'
                            }`}
                          >
                            <p className="font-semibold opacity-80">Respuesta</p>
                            <p className="truncate">{m.replyToText}</p>
                          </div>
                        )}
                        {m.mediaType === 'image' && resolved && (
                          <button
                            type="button"
                            onClick={() => setPreviewPhotoUrl(resolved)}
                            aria-label="Ver imagen en pantalla completa"
                            className="block rounded-xl overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                          >
                            <img
                              decoding="async"
                              loading="lazy"
                              src={resolved}
                              alt="Foto enviada"
                              className="rounded-xl max-h-64 object-cover cursor-zoom-in"
                            />
                          </button>
                        )}
                        {m.mediaType === 'audio' && resolved && (
                          <div className="space-y-1.5">
                            <div
                              aria-hidden="true"
                              className="flex items-center gap-1 h-4 px-1 opacity-85"
                            >
                              {[35, 70, 50, 95, 65, 85, 45, 90, 60, 40, 75, 50].map((barH, idx) => (
                                <span
                                  key={idx}
                                  className={`w-1 rounded-full ${
                                    isMine ? 'bg-white/85' : 'bg-[#F04E23]'
                                  }`}
                                  style={{ height: `${barH}%` }}
                                />
                              ))}
                            </div>
                            <audio
                              src={resolved}
                              controls
                              preload="metadata"
                              className="h-9 max-w-[230px]"
                            />
                          </div>
                        )}
                        {m.text && (
                          <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                            {m.text}
                          </p>
                        )}
                      </div>

                      {reactionEntries.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 px-1">
                          {reactionEntries.map(([emoji, uids]) => {
                            const iReacted = uids.includes(currentUser.uid);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleToggleDmReaction(m.id, emoji)}
                                className={`px-2 py-0.5 rounded-full text-xs font-mono-num border transition-colors ${
                                  iReacted
                                    ? 'bg-[#F04E23]/15 border-[#F04E23]/40 text-[#F04E23]'
                                    : 'bg-[var(--alba-surface)] border-[var(--alba-hairline)] text-[var(--alba-ink-secondary)]'
                                }`}
                              >
                                {emoji} {uids.length}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Reply, quick emoji reactions & swipe/click delete shortcut */}
                      <div className="flex items-center gap-1 px-1 opacity-75 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => setReplyingTo(m)}
                          aria-label="Responder mensaje"
                          title="Responder"
                          className="p-1 rounded-lg text-[var(--alba-ink-muted)] hover:text-[#F04E23] text-xs inline-flex items-center gap-0.5"
                        >
                          <CornerUpLeft className="w-3 h-3" />
                        </button>
                        {DM_QUICK_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleToggleDmReaction(m.id, emoji)}
                            aria-label={`Reaccionar ${emoji}`}
                            className="p-0.5 rounded hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-xs"
                          >
                            {emoji}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => scheduleSwipeDeleteMessage(m.id)}
                          aria-label="Eliminar mensaje"
                          title="Desliza a la izquierda o toca para eliminar"
                          className="p-1 rounded-lg text-[var(--alba-ink-muted)] hover:text-red-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      </motion.div>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              )}

              {/* Real-time Typing Dots Bubble — strictly rendered ONLY when partner is actively typing/replying */}
              <AnimatePresence>
                {partnerTyping.isTyping && (
                  <motion.div
                    key="partner-typing-dots"
                    data-testid="chat-typing-dots"
                    role="status"
                    aria-live="polite"
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.94 }}
                    transition={{ duration: 0.18 }}
                    className="flex flex-col items-start gap-1"
                  >
                    <span className="px-1 text-xs font-medium text-[var(--alba-ink-muted)]">
                      {activePartnerProfile.displayName.split(' ')[0]}{' '}
                      {partnerTyping.replying ? 'está respondiendo' : 'está escribiendo'}
                    </span>
                    <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm bg-[var(--alba-surface)] dark:bg-[#1A1F27] border border-[var(--alba-hairline)] px-4 py-3 shadow-xs">
                      {[0, 1, 2].map((dotIdx) => (
                        <motion.span
                          key={dotIdx}
                          aria-hidden="true"
                          animate={
                            reducedMotion
                              ? undefined
                              : {
                                  y: [0, -5, 0],
                                  opacity: [0.45, 1, 0.45],
                                }
                          }
                          transition={
                            reducedMotion
                              ? undefined
                              : {
                                  duration: 0.9,
                                  repeat: Infinity,
                                  delay: dotIdx * 0.16,
                                  ease: 'easeInOut',
                                }
                          }
                          className="w-2 h-2 rounded-full bg-[#F04E23]"
                        />
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div ref={messagesEndRef} />
            </div>

            {/* Composer — Rounded Pill Bar with Signature Orange Action */}
            <div className="p-3 sm:p-4 border-t border-[var(--alba-hairline)] bg-[var(--alba-surface)] space-y-2">
              {blockedUidSet?.has(activePartnerProfile.uid) ? (
                <p className="text-xs font-semibold text-[var(--alba-ink-muted)] text-center py-2">
                  Bloqueaste a este usuario. Desbloquéalo en Comunidad → Atletas para volver a escribirle.
                </p>
              ) : (
                <>
                  {replyingTo && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--alba-surface-subtle)] px-3.5 py-2 border border-[#F04E23]/30 text-xs">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F04E23]">
                          Respondiendo mensaje
                        </p>
                        <p className="text-[var(--alba-ink-secondary)] truncate">
                          {replyingTo.text ||
                            (replyingTo.mediaType === 'image' ? '📷 Foto' : '🎤 Nota de voz')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        aria-label="Cancelar respuesta"
                        className="p-1 text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  {(pendingPhotoUrl || pendingAudioUrl) && (
                    <div className="inline-flex items-center gap-2 rounded-2xl bg-[var(--alba-surface-subtle)] p-2">
                      {pendingPhotoUrl ? (
                        <img
                          decoding="async"
                          loading="lazy"
                          src={resolveMediaSrc(pendingPhotoUrl)}
                          alt="Vista previa"
                          className="h-14 w-14 rounded-lg object-cover"
                        />
                      ) : (
                        <audio
                          src={resolveMediaSrc(pendingAudioUrl)}
                          controls
                          className="h-9 max-w-[220px]"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPendingPhotoUrl('');
                          setPendingAudioUrl('');
                        }}
                        aria-label="Quitar adjunto"
                        className="min-h-[30px] min-w-[30px] rounded-lg flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-red-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleSend} className="flex items-center gap-2">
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
                        if (!canUploadPhoto) {
                          setErrMsg(
                            'Las fotos en chats son para miembros Pro y Elite. Tu cuenta Promedio incluye texto, notas de voz y llamadas.'
                          );
                          return;
                        }
                        fileInputRef.current?.click();
                      }}
                      aria-label={canUploadPhoto ? 'Enviar foto' : 'Enviar foto (Requiere Pro)'}
                      className={`min-h-[48px] min-w-[48px] rounded-full border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] flex items-center justify-center shrink-0 transition-colors ${
                        canUploadPhoto
                          ? 'text-[var(--alba-ink-secondary)] hover:text-[#F04E23] hover:border-[#F04E23]/40'
                          : 'text-[var(--alba-ink-muted)] opacity-75'
                      }`}
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>

                    <VoiceRecorderButton
                      disabled={sending || processingMedia}
                      maxBytes={SCHEMA_BOUNDS.MAX_DM_MEDIA_URL - 10_000}
                      maxSeconds={15}
                      onRecorded={(audioUrl) => {
                        setPendingAudioUrl(audioUrl);
                        setPendingPhotoUrl('');
                      }}
                      onError={setErrMsg}
                    />

                    <input
                      type="text"
                      maxLength={SCHEMA_BOUNDS.MAX_DM_TEXT}
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      onBlur={() => broadcastTyping(false, false)}
                      placeholder={`Mensaje para ${activePartnerProfile.displayName.split(' ')[0]}...`}
                      className="flex-1 min-w-0 min-h-[48px] rounded-full border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-4 text-xs sm:text-sm text-[var(--alba-ink)]"
                    />
                    <button
                      type="submit"
                      disabled={
                        sending ||
                        processingMedia ||
                        (!textInput.trim() && !pendingPhotoUrl && !pendingAudioUrl)
                      }
                      aria-label="Enviar mensaje"
                      className="min-h-[48px] min-w-[48px] rounded-full bg-[#F04E23] text-white inline-flex items-center justify-center hover:bg-[#DC4118] disabled:opacity-45 shrink-0 shadow-[0_6px_16px_-6px_rgba(240,78,35,0.65)] transition-colors"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              )}
              {errMsg && (
                <div role="alert" aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-red-500">
                  <span>{errMsg}</span>
                  {!canUploadPhoto && onOpenMembership && (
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
          </>
        )}
      </section>

      {previewPhotoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa de imagen"
          onClick={() => setPreviewPhotoUrl('')}
          className="fixed inset-0 z-[95] bg-black/85 backdrop-blur-sm p-4 flex items-center justify-center"
        >
          <button
            type="button"
            onClick={() => setPreviewPhotoUrl('')}
            aria-label="Cerrar imagen"
            className="absolute top-4 right-4 min-h-[42px] min-w-[42px] rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
          <img
                  decoding="async"
                  loading="lazy"
            src={previewPhotoUrl}
            alt="Imagen ampliada del chat"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
      {activeCallState && (
        <Suspense fallback={null}>
          <CallOverlayModal
            currentUser={currentUser}
            partner={activeCallState.partner}
            convId={activeCallState.convId}
            initialCallId={activeCallState.callId}
            direction={activeCallState.direction}
            initialCallType={activeCallState.callType}
            onClose={() => {
              if (activeCallState.callId) {
                dismissedCallIdsRef.current.add(activeCallState.callId);
              }
              setActiveCallState(null);
            }}
          />
        </Suspense>
      )}
      {/* Discreet Bottom Undo Toast for Swipe-to-Delete */}
      <AnimatePresence>
        {undoToast && (
          <motion.div
            key={undoToast.id}
            role="status"
            aria-live="polite"
            data-testid="dm-undo-toast"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 lg:left-[calc(50%+128px)] z-[70] w-[min(92vw,340px)]"
          >
            <div className="relative overflow-hidden rounded-full bg-[var(--alba-surface)]/95 backdrop-blur-lg border border-[var(--alba-hairline-strong)] shadow-xl px-3.5 py-2 flex items-center justify-between gap-3 text-xs text-[var(--alba-ink)]">
              <span className="truncate font-medium">{undoToast.label}</span>
              <button
                type="button"
                data-testid="dm-undo-button"
                onClick={handleUndoPendingDelete}
                className="shrink-0 min-h-[32px] px-2.5 rounded-full bg-[#F04E23]/15 text-[#F04E23] hover:bg-[#F04E23]/25 font-bold inline-flex items-center gap-1 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Recuperar</span>
              </button>
              {!reducedMotion && (
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: UNDO_WINDOW_MS / 1000, ease: 'linear' }}
                  className="pointer-events-none absolute bottom-0 left-4 right-4 h-[2px] origin-left bg-[#F04E23]/80"
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
};
