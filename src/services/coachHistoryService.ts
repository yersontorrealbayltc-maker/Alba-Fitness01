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
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AlbaCoachChatMessage,
  AlbaCoachThread,
  AlbaLibraryItem,
  AlbaLibraryItemKind,
  AlbaTopicId,
} from '../types';
import {
  getTopicLabel,
  stripWorkoutContextPrefix,
  VALID_ALBA_TOPIC_IDS,
} from '../utils/albaTopicMetadata';

const VALID_TOPICS = VALID_ALBA_TOPIC_IDS;

const VALID_LIBRARY_KINDS = new Set<AlbaLibraryItemKind>([
  'coach_qa',
  'exercise_guide',
  'topic_note',
]);

function safeTopicId(val: unknown): AlbaTopicId {
  return typeof val === 'string' && VALID_TOPICS.has(val as AlbaTopicId)
    ? (val as AlbaTopicId)
    : 'general_planning';
}

function sanitizeSafeDocId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
  if (cleaned.length >= 2) return cleaned;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function toTimestampMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      if (Number.isFinite(ms)) return ms;
    }
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000;
    }
  }
  return Date.now();
}

function threadsStorageKey(uid: string): string {
  return `alba_coach_threads_${uid}`;
}

function libraryStorageKey(uid: string): string {
  return `alba_coach_library_${uid}`;
}

export function readLocalCoachThreads(uid: string): AlbaCoachThread[] {
  if (typeof localStorage === 'undefined' || !uid) return [];
  try {
    const raw = localStorage.getItem(threadsStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 40) as AlbaCoachThread[];
  } catch {
    return [];
  }
}

function writeLocalCoachThreads(uid: string, items: AlbaCoachThread[]): void {
  if (typeof localStorage === 'undefined' || !uid) return;
  try {
    localStorage.setItem(threadsStorageKey(uid), JSON.stringify(items.slice(0, 40)));
  } catch {
    // Ignore storage quota issues
  }
}

export function readLocalCoachLibrary(uid: string): AlbaLibraryItem[] {
  if (typeof localStorage === 'undefined' || !uid) return [];
  try {
    const raw = localStorage.getItem(libraryStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 80) as AlbaLibraryItem[];
  } catch {
    return [];
  }
}

function writeLocalCoachLibrary(uid: string, items: AlbaLibraryItem[]): void {
  if (typeof localStorage === 'undefined' || !uid) return;
  try {
    localStorage.setItem(libraryStorageKey(uid), JSON.stringify(items.slice(0, 80)));
  } catch {
    // Ignore storage quota issues
  }
}

export function generateCoachThreadTitle(
  firstUserMessage: string,
  topicLabel?: string
): string {
  const clean = stripWorkoutContextPrefix(firstUserMessage)
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) {
    return topicLabel ? `Consulta · ${topicLabel}`.slice(0, 100) : 'Nueva conversación con Alba';
  }
  if (clean.length <= 64) return clean;
  return `${clean.slice(0, 61).trimEnd()}...`;
}

export function filterAutoPersistableMessages(
  messages: AlbaCoachChatMessage[]
): AlbaCoachChatMessage[] {
  const safe: AlbaCoachChatMessage[] = [];
  for (let i = 0; i < messages.length; i += 1) {
    const cur = messages[i];
    if (!cur) continue;
    if (cur.role === 'user') {
      const next = messages[i + 1];
      if (next?.role === 'assistant' && next.memoryConsentRequired) {
        i += 1;
        continue;
      }
      safe.push(cur);
      continue;
    }
    if (cur.memoryConsentRequired) {
      continue;
    }
    safe.push(cur);
  }
  return safe;
}

export function serializeThreadMessages(messages: AlbaCoachChatMessage[]): string {
  const compact = messages.slice(-24).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content.slice(0, 1400),
    createdAtIso: m.createdAtIso,
    ...(m.topicId ? { topicId: m.topicId } : {}),
    ...(m.topicLabel ? { topicLabel: m.topicLabel } : {}),
    ...(m.guidanceMode ? { guidanceMode: m.guidanceMode } : {}),
    ...(m.topicShift ? { topicShift: m.topicShift } : {}),
    ...(m.groundedFactsUsed ? { groundedFactsUsed: m.groundedFactsUsed.slice(0, 6) } : {}),
    ...(m.evidenceIds ? { evidenceIds: m.evidenceIds.slice(0, 6) } : {}),
    ...(m.sourceMode ? { sourceMode: m.sourceMode } : {}),
  }));
  let json = JSON.stringify(compact);
  while (json.length > 23500 && compact.length > 2) {
    compact.shift();
    json = JSON.stringify(compact);
  }
  if (json.length > 23500) {
    return JSON.stringify(compact.slice(-2)).slice(0, 23500);
  }
  return json;
}

export function parseThreadMessages(messagesJson: string): AlbaCoachChatMessage[] {
  try {
    const parsed = JSON.parse(messagesJson || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is AlbaCoachChatMessage =>
        Boolean(m && typeof m === 'object' && typeof m.content === 'string' && (m.role === 'user' || m.role === 'assistant'))
    );
  } catch {
    return [];
  }
}

export function searchCoachThreads(
  threads: AlbaCoachThread[],
  rawQuery: string
): AlbaCoachThread[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return threads;
  return threads.filter((t) => {
    if (t.title.toLowerCase().includes(q)) return true;
    if (t.activeTopicLabel.toLowerCase().includes(q)) return true;
    if (t.lastMessagePreview.toLowerCase().includes(q)) return true;
    return t.messagesJson.toLowerCase().includes(q);
  });
}

export function searchCoachLibrary(
  items: AlbaLibraryItem[],
  rawQuery: string,
  kindFilter: 'all' | AlbaLibraryItemKind = 'all'
): AlbaLibraryItem[] {
  const q = rawQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.topicLabel.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.content.toLowerCase().includes(q) ||
      (item.exerciseName ? item.exerciseName.toLowerCase().includes(q) : false)
    );
  });
}

function canSyncFirestore(uid: string): boolean {
  const cur = auth.currentUser;
  return Boolean(cur && cur.uid === uid && cur.emailVerified);
}

export function subscribeCoachThreads(
  uid: string,
  onData: (threads: AlbaCoachThread[]) => void
): () => void {
  const localInitial = readLocalCoachThreads(uid);
  onData(localInitial);

  if (!canSyncFirestore(uid)) {
    return () => {};
  }

  const path = `users/${uid}/coachThreads`;
  const q = query(
    collection(db, 'users', uid, 'coachThreads'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const remote: AlbaCoachThread[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const topicId = safeTopicId(raw.activeTopicId);
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : uid,
            title: typeof raw.title === 'string' ? raw.title : 'Conversación con Alba',
            activeTopicId: topicId,
            activeTopicLabel:
              typeof raw.activeTopicLabel === 'string' && raw.activeTopicLabel
                ? raw.activeTopicLabel
                : getTopicLabel(topicId),
            pausedTopicIds: Array.isArray(raw.pausedTopicIds)
              ? raw.pausedTopicIds.map((p) => safeTopicId(p)).slice(0, 10)
              : [],
            lastMessagePreview:
              typeof raw.lastMessagePreview === 'string' ? raw.lastMessagePreview : '',
            messagesCount:
              typeof raw.messagesCount === 'number' ? raw.messagesCount : 0,
            messagesJson: typeof raw.messagesJson === 'string' ? raw.messagesJson : '[]',
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
            updatedAtMs: toTimestampMs(raw.updatedAt),
          };
        })
        .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));

      writeLocalCoachThreads(uid, remote);
      onData(remote);
    },
    (error) => {
      const code = (error as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        handleFirestoreError(error, OperationType.LIST, path);
      }
      onData(readLocalCoachThreads(uid));
    }
  );
}

export async function saveCoachThread(
  uid: string,
  payload: {
    id?: string;
    title?: string;
    activeTopicId: AlbaTopicId;
    pausedTopicIds: AlbaTopicId[];
    messages: AlbaCoachChatMessage[];
  }
): Promise<AlbaCoachThread> {
  const safeMessages = filterAutoPersistableMessages(payload.messages);
  const threadId = sanitizeSafeDocId(payload.id || '', 'thr');
  const lastSafeTopic = [...safeMessages]
    .reverse()
    .find((m) => m.role === 'assistant' && m.topicId)?.topicId;
  const topicId = safeTopicId(lastSafeTopic || payload.activeTopicId);
  const topicLabel = getTopicLabel(topicId).slice(0, 60);
  const nowMs = Date.now();

  if (safeMessages.length === 0) {
    return {
      id: threadId,
      userId: uid,
      title: 'Consulta privada',
      activeTopicId: topicId,
      activeTopicLabel: topicLabel,
      pausedTopicIds: [],
      lastMessagePreview: '',
      messagesCount: 0,
      messagesJson: '[]',
      updatedAtMs: nowMs,
    };
  }

  const firstUserMsg = safeMessages.find((m) => m.role === 'user')?.content || '';
  const cleanTitle = (
    payload.title?.trim() || generateCoachThreadTitle(firstUserMsg, topicLabel)
  ).slice(0, 100);
  const lastMsg = safeMessages[safeMessages.length - 1];
  const lastPreview = (lastMsg?.content || cleanTitle)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
  const messagesJson = serializeThreadMessages(safeMessages);
  const paused = Array.from(new Set(payload.pausedTopicIds.map((p) => safeTopicId(p)))).slice(
    0,
    10
  );

  const localThread: AlbaCoachThread = {
    id: threadId,
    userId: uid,
    title: cleanTitle,
    activeTopicId: topicId,
    activeTopicLabel: topicLabel,
    pausedTopicIds: paused,
    lastMessagePreview: lastPreview,
    messagesCount: Math.min(100, safeMessages.length),
    messagesJson,
    updatedAtMs: nowMs,
  };

  const existingLocal = readLocalCoachThreads(uid).filter((t) => t.id !== threadId);
  writeLocalCoachThreads(uid, [localThread, ...existingLocal]);

  if (!canSyncFirestore(uid)) {
    return localThread;
  }

  const ref = doc(db, 'users', uid, 'coachThreads', threadId);
  const path = `users/${uid}/coachThreads/${threadId}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        title: cleanTitle,
        activeTopicId: topicId,
        activeTopicLabel: topicLabel,
        pausedTopicIds: paused,
        lastMessagePreview: lastPreview,
        messagesCount: Math.min(100, safeMessages.length),
        messagesJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        title: cleanTitle,
        activeTopicId: topicId,
        activeTopicLabel: topicLabel,
        pausedTopicIds: paused,
        lastMessagePreview: lastPreview,
        messagesCount: Math.min(100, safeMessages.length),
        messagesJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  return localThread;
}

export async function renameCoachThread(
  uid: string,
  threadId: string,
  newTitle: string
): Promise<void> {
  const safeId = sanitizeSafeDocId(threadId, 'thr');
  const cleanTitle = newTitle.replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!cleanTitle) return;

  const updatedLocal = readLocalCoachThreads(uid).map((t) =>
    t.id === safeId ? { ...t, title: cleanTitle, updatedAtMs: Date.now() } : t
  );
  writeLocalCoachThreads(uid, updatedLocal);

  if (!canSyncFirestore(uid)) return;
  const path = `users/${uid}/coachThreads/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'coachThreads', safeId), {
      title: cleanTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function deleteCoachThread(uid: string, threadId: string): Promise<void> {
  const safeId = sanitizeSafeDocId(threadId, 'thr');
  writeLocalCoachThreads(
    uid,
    readLocalCoachThreads(uid).filter((t) => t.id !== safeId)
  );

  if (!canSyncFirestore(uid)) return;
  const path = `users/${uid}/coachThreads/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'coachThreads', safeId));
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}

export function subscribeCoachLibrary(
  uid: string,
  onData: (items: AlbaLibraryItem[]) => void
): () => void {
  const localInitial = readLocalCoachLibrary(uid);
  onData(localInitial);

  if (!canSyncFirestore(uid)) {
    return () => {};
  }

  const path = `users/${uid}/coachLibrary`;
  const q = query(
    collection(db, 'users', uid, 'coachLibrary'),
    where('userId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const remote: AlbaLibraryItem[] = snap.docs
        .filter((d) => d.id !== 'calendar_overrides_state')
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const topicId = safeTopicId(raw.topicId);
          const kind = VALID_LIBRARY_KINDS.has(raw.kind as AlbaLibraryItemKind)
            ? (raw.kind as AlbaLibraryItemKind)
            : 'coach_qa';
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : uid,
            kind,
            title: typeof raw.title === 'string' ? raw.title : 'Recurso guardado',
            topicId,
            topicLabel:
              typeof raw.topicLabel === 'string' && raw.topicLabel
                ? raw.topicLabel
                : getTopicLabel(topicId),
            summary: typeof raw.summary === 'string' ? raw.summary : '',
            content: typeof raw.content === 'string' ? raw.content : '',
            exerciseName:
              typeof raw.exerciseName === 'string' ? raw.exerciseName : undefined,
            muscleGroup:
              typeof raw.muscleGroup === 'string' ? raw.muscleGroup : undefined,
            evidenceIds: Array.isArray(raw.evidenceIds)
              ? raw.evidenceIds.filter((x): x is string => typeof x === 'string').slice(0, 8)
              : undefined,
            pinned: Boolean(raw.pinned),
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
            updatedAtMs: toTimestampMs(raw.updatedAt),
          };
        })
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
        });

      writeLocalCoachLibrary(uid, remote);
      onData(remote);
    },
    (error) => {
      const code = (error as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        handleFirestoreError(error, OperationType.LIST, path);
      }
      onData(readLocalCoachLibrary(uid));
    }
  );
}

export async function saveCoachLibraryItem(
  uid: string,
  payload: {
    id?: string;
    kind: AlbaLibraryItemKind;
    title: string;
    topicId?: AlbaTopicId;
    topicLabel?: string;
    summary: string;
    content: string;
    exerciseName?: string;
    muscleGroup?: string;
    evidenceIds?: string[];
    pinned?: boolean;
  }
): Promise<AlbaLibraryItem> {
  const itemId = sanitizeSafeDocId(payload.id || '', 'lib');
  const topicId = safeTopicId(payload.topicId);
  const topicLabel = (payload.topicLabel || getTopicLabel(topicId)).slice(0, 60);
  const cleanKind = VALID_LIBRARY_KINDS.has(payload.kind) ? payload.kind : 'coach_qa';
  const cleanTitle = (payload.title || 'Recurso Alba').replace(/\s+/g, ' ').trim().slice(0, 120);
  const cleanSummary = payload.summary.replace(/\s+/g, ' ').trim().slice(0, 260);
  const cleanContent = payload.content.trim().slice(0, 4000) || cleanTitle;
  const cleanExerciseName = payload.exerciseName?.trim().slice(0, 80);
  const cleanMuscleGroup = payload.muscleGroup?.trim().slice(0, 40);
  const cleanEvidence = (payload.evidenceIds || [])
    .filter((x) => typeof x === 'string' && x.trim().length > 0)
    .slice(0, 8)
    .map((x) => x.trim().slice(0, 64));

  const localItem: AlbaLibraryItem = {
    id: itemId,
    userId: uid,
    kind: cleanKind,
    title: cleanTitle,
    topicId,
    topicLabel,
    summary: cleanSummary,
    content: cleanContent,
    ...(cleanExerciseName ? { exerciseName: cleanExerciseName } : {}),
    ...(cleanMuscleGroup ? { muscleGroup: cleanMuscleGroup } : {}),
    ...(cleanEvidence.length > 0 ? { evidenceIds: cleanEvidence } : {}),
    pinned: Boolean(payload.pinned),
    updatedAtMs: Date.now(),
  };

  const existingLocal = readLocalCoachLibrary(uid).filter((i) => i.id !== itemId);
  const merged = [localItem, ...existingLocal].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
  });
  writeLocalCoachLibrary(uid, merged);

  if (!canSyncFirestore(uid)) {
    return localItem;
  }

  const ref = doc(db, 'users', uid, 'coachLibrary', itemId);
  const path = `users/${uid}/coachLibrary/${itemId}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        title: cleanTitle,
        summary: cleanSummary,
        content: cleanContent,
        pinned: Boolean(payload.pinned),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        kind: cleanKind,
        title: cleanTitle,
        topicId,
        topicLabel,
        summary: cleanSummary,
        content: cleanContent,
        ...(cleanExerciseName ? { exerciseName: cleanExerciseName } : {}),
        ...(cleanMuscleGroup ? { muscleGroup: cleanMuscleGroup } : {}),
        ...(cleanEvidence.length > 0 ? { evidenceIds: cleanEvidence } : {}),
        pinned: Boolean(payload.pinned),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  return localItem;
}

export async function togglePinCoachLibraryItem(
  uid: string,
  itemId: string,
  pinned: boolean
): Promise<void> {
  const safeId = sanitizeSafeDocId(itemId, 'lib');
  const updated = readLocalCoachLibrary(uid)
    .map((item) => (item.id === safeId ? { ...item, pinned, updatedAtMs: Date.now() } : item))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
    });
  writeLocalCoachLibrary(uid, updated);

  if (!canSyncFirestore(uid)) return;
  const path = `users/${uid}/coachLibrary/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'coachLibrary', safeId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function deleteCoachLibraryItem(uid: string, itemId: string): Promise<void> {
  const safeId = sanitizeSafeDocId(itemId, 'lib');
  writeLocalCoachLibrary(
    uid,
    readLocalCoachLibrary(uid).filter((i) => i.id !== safeId)
  );

  if (!canSyncFirestore(uid)) return;
  const path = `users/${uid}/coachLibrary/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'coachLibrary', safeId));
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}
