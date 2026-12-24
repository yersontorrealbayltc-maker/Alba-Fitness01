import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import * as firebaseModule from '../firebase';
import {
  applyCalendarOverridesTransactional,
  loadCalendarOverrides,
  pruneOverridesAtomicallyByDecision,
  revertCalendarOverridesByDecision,
  saveCalendarOverrides,
  type CalendarInstanceOverride,
} from '../coachDecisionEngine/calendarRescheduler';

export const CALENDAR_OVERRIDES_DOC_ID = 'calendar_overrides_state';
export const CALENDAR_OVERRIDES_SYNC_EVENT = 'alba:calendar-overrides-updated';
export const MAX_CONTENT_JSON_BYTES = 3800;
const MAX_TOMBSTONES = 24;
const META_STORAGE_PREFIX = 'alba_calendar_overrides_meta_v2_';

interface SerializedOverridesEnvelope {
  v: 2;
  revision: number;
  updatedAtMs: number;
  updatedAtIso: string;
  revertedDecisionIds: string[];
  overrides: CalendarInstanceOverride[];
}

export interface CalendarOverrideSyncState {
  revision: number;
  updatedAtMs: number;
  overrides: CalendarInstanceOverride[];
  revertedDecisionIds: string[];
}

export interface CalendarOverrideMutationInput {
  kind: 'apply' | 'revert';
  incomingOverrides?: CalendarInstanceOverride[];
  revertedDecisionId?: string;
  localOverrides: CalendarInstanceOverride[];
  localRevision: number;
  localRevertedDecisionIds: string[];
  updatedAtMs: number;
}

export interface CalendarOverrideWriteResult {
  synced: boolean;
  revision: number;
  updatedAtMs: number;
  overrides: CalendarInstanceOverride[];
  revertedDecisionIds: string[];
  reason?: string;
}

export interface CalendarOverrideRemoteAdapter {
  read(uid: string): Promise<CalendarOverrideSyncState | null>;
  write(
    uid: string,
    mutation: CalendarOverrideMutationInput
  ): Promise<CalendarOverrideWriteResult>;
  subscribe(
    uid: string,
    onRemote: (state: CalendarOverrideSyncState) => void
  ): () => void;
}

interface LocalSyncMeta {
  revision: number;
  updatedAtMs: number;
  revertedDecisionIds: string[];
}

const syncMetaByUid = new Map<string, LocalSyncMeta>();

/**
 * Counts exact UTF-8 byte length (matching Firestore `string.size()` rules semantics,
 * rather than JS UTF-16 `.length`).
 */
export function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.byteLength(text, 'utf8');
  }
  return unescape(encodeURIComponent(text)).length;
}

function getFirebaseHandles(): {
  db: typeof firebaseModule.db | null;
  auth: typeof firebaseModule.auth | null;
} {
  try {
    const dbRef = 'db' in firebaseModule ? firebaseModule.db : null;
    const authRef = 'auth' in firebaseModule ? firebaseModule.auth : null;
    return { db: dbRef ?? null, auth: authRef ?? null };
  } catch {
    return { db: null, auth: null };
  }
}

function canUseFirestoreForUid(uid: string): boolean {
  const { db, auth } = getFirebaseHandles();
  if (!uid || !db) return false;
  const current = auth?.currentUser;
  if (!current || current.uid !== uid) return false;
  return Boolean(current.emailVerified);
}

function sanitizeTombstones(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const unique = new Set<string>();
  for (const item of ids) {
    if (typeof item === 'string' && item.trim()) {
      unique.add(item.trim().slice(0, 80));
    }
  }
  return Array.from(unique).slice(-MAX_TOMBSTONES);
}

function loadLocalSyncMeta(uid: string): LocalSyncMeta {
  const cached = syncMetaByUid.get(uid);
  if (cached) return cached;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(`${META_STORAGE_PREFIX}${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalSyncMeta>;
        const meta: LocalSyncMeta = {
          revision:
            typeof parsed.revision === 'number' && Number.isFinite(parsed.revision) && parsed.revision >= 0
              ? Math.floor(parsed.revision)
              : 0,
          updatedAtMs:
            typeof parsed.updatedAtMs === 'number' && Number.isFinite(parsed.updatedAtMs)
              ? parsed.updatedAtMs
              : 0,
          revertedDecisionIds: sanitizeTombstones(parsed.revertedDecisionIds),
        };
        syncMetaByUid.set(uid, meta);
        return meta;
      }
    } catch {
      // ignore storage errors
    }
  }
  const initial: LocalSyncMeta = { revision: 0, updatedAtMs: 0, revertedDecisionIds: [] };
  syncMetaByUid.set(uid, initial);
  return initial;
}

function saveLocalSyncMeta(uid: string, meta: LocalSyncMeta): void {
  const normalized: LocalSyncMeta = {
    revision: Math.max(0, Math.floor(meta.revision)),
    updatedAtMs: Math.max(0, Math.floor(meta.updatedAtMs)),
    revertedDecisionIds: sanitizeTombstones(meta.revertedDecisionIds),
  };
  syncMetaByUid.set(uid, normalized);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(`${META_STORAGE_PREFIX}${uid}`, JSON.stringify(normalized));
    } catch {
      // ignore quota errors
    }
  }
}

export function resetCalendarOverrideSyncMetaForTests(uid?: string): void {
  if (uid) {
    syncMetaByUid.delete(uid);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(`${META_STORAGE_PREFIX}${uid}`);
      } catch {
        // ignore
      }
    }
    return;
  }
  syncMetaByUid.clear();
}

function sanitizeOverridesForUid(
  uid: string,
  overrides: CalendarInstanceOverride[]
): CalendarInstanceOverride[] {
  const byInstance = new Map<string, CalendarInstanceOverride>();
  for (const ov of overrides) {
    if (!ov || typeof ov.instanceId !== 'string' || !ov.instanceId) continue;
    if (uid && ov.uid && ov.uid !== uid) continue;
    byInstance.set(ov.instanceId, {
      ...ov,
      uid: uid || ov.uid,
    });
  }
  return Array.from(byInstance.values()).sort((a, b) =>
    (b.createdAtIso || '').localeCompare(a.createdAtIso || '')
  );
}

/**
 * Deterministic merge between remote Firestore state and a local mutation (apply or revert).
 * Preserves non-conflicting concurrent overrides from another device while respecting
 * `revertedDecisionIds` tombstones and advancing the monotonic revision counter.
 */
export function mergeCalendarOverrideStates(
  uid: string,
  remote: CalendarOverrideSyncState,
  mutation: CalendarOverrideMutationInput
): CalendarOverrideSyncState {
  const tombstones = new Set<string>([
    ...sanitizeTombstones(remote.revertedDecisionIds),
    ...sanitizeTombstones(mutation.localRevertedDecisionIds),
  ]);

  if (mutation.kind === 'revert' && mutation.revertedDecisionId) {
    tombstones.add(mutation.revertedDecisionId);
  }
  if (mutation.kind === 'apply' && Array.isArray(mutation.incomingOverrides)) {
    for (const ov of mutation.incomingOverrides) {
      if (ov?.decisionId) {
        tombstones.delete(ov.decisionId);
      }
    }
  }

  const mergedByInstance = new Map<string, CalendarInstanceOverride>();

  // 1. Seed with remote overrides not killed by tombstones
  for (const ov of sanitizeOverridesForUid(uid, remote.overrides)) {
    if (ov.decisionId && tombstones.has(ov.decisionId)) continue;
    mergedByInstance.set(ov.instanceId, ov);
  }

  // 2. Include locally cached overrides (e.g. from offline edits) without clobbering newer remote entries
  for (const ov of sanitizeOverridesForUid(uid, mutation.localOverrides)) {
    if (ov.decisionId && tombstones.has(ov.decisionId)) continue;
    const existingRemote = mergedByInstance.get(ov.instanceId);
    if (!existingRemote || (ov.createdAtIso || '') > (existingRemote.createdAtIso || '')) {
      mergedByInstance.set(ov.instanceId, ov);
    }
  }

  // 3. Apply explicit incoming overrides for this mutation
  if (mutation.kind === 'apply' && Array.isArray(mutation.incomingOverrides)) {
    for (const ov of sanitizeOverridesForUid(uid, mutation.incomingOverrides)) {
      mergedByInstance.set(ov.instanceId, ov);
    }
  }

  // 4. Filter out any tombstoned decisionId atomically
  const surviving = Array.from(mergedByInstance.values()).filter(
    (ov) => !ov.decisionId || !tombstones.has(ov.decisionId)
  );

  const pruned = pruneOverridesAtomicallyByDecision(surviving, 60);
  const nextRevision = Math.max(remote.revision, mutation.localRevision) + 1;
  const nextUpdatedAtMs = Math.max(remote.updatedAtMs, mutation.updatedAtMs, Date.now());

  return {
    revision: nextRevision,
    updatedAtMs: nextUpdatedAtMs,
    overrides: pruned,
    revertedDecisionIds: Array.from(tombstones).slice(-MAX_TOMBSTONES),
  };
}

/**
 * Serializes overrides strictly under firestore.rules `isValidCoachLibraryItem` content limit (4000 UTF-8 bytes).
 * Counts real UTF-8 bytes (not UTF-16 `.length`) and evicts WHOLE oldest `decisionId` groups atomically
 * so multi-override decisions (e.g., Option E cancel + reschedule pair) are NEVER half-saved.
 */
export function serializeOverridesEnvelopeDetailed(
  uid: string,
  overrides: CalendarInstanceOverride[],
  meta?: { revision?: number; updatedAtMs?: number; revertedDecisionIds?: string[] }
): {
  json: string;
  utf8Bytes: number;
  overrides: CalendarInstanceOverride[];
  revertedDecisionIds: string[];
} {
  const clean = sanitizeOverridesForUid(uid, overrides);
  const updatedAtMs =
    typeof meta?.updatedAtMs === 'number' && Number.isFinite(meta.updatedAtMs)
      ? Math.floor(meta.updatedAtMs)
      : Date.now();
  const updatedAtIso = new Date(updatedAtMs).toISOString();
  const revision =
    typeof meta?.revision === 'number' && Number.isFinite(meta.revision) && meta.revision >= 0
      ? Math.floor(meta.revision)
      : 1;
  let revertedDecisionIds = sanitizeTombstones(meta?.revertedDecisionIds || []);

  // Group overrides atomically by decisionId (fallback to instanceId if decisionId missing)
  const groupsMap = new Map<string, CalendarInstanceOverride[]>();
  for (const ov of clean) {
    const key = ov.decisionId ? `dec:${ov.decisionId}` : `inst:${ov.instanceId}`;
    const list = groupsMap.get(key) || [];
    list.push(ov);
    groupsMap.set(key, list);
  }

  // Sort groups newest-first by newest createdAtIso inside each group
  const groups = Array.from(groupsMap.values())
    .map((items) => {
      let newestIso = '';
      for (const item of items) {
        if ((item.createdAtIso || '') > newestIso) newestIso = item.createdAtIso || '';
      }
      return { items, newestIso };
    })
    .sort((a, b) => b.newestIso.localeCompare(a.newestIso));

  const buildEnvelopeJson = (
    keptOverrides: CalendarInstanceOverride[],
    tombstones: string[]
  ): string =>
    JSON.stringify({
      v: 2,
      revision,
      updatedAtMs,
      updatedAtIso,
      revertedDecisionIds: tombstones,
      overrides: keptOverrides,
    } satisfies SerializedOverridesEnvelope);

  // Greedily keep whole newest decision groups while staying strictly <= MAX_CONTENT_JSON_BYTES UTF-8 bytes
  const kept: CalendarInstanceOverride[] = [];
  for (const group of groups) {
    const candidate = [...kept, ...group.items];
    const candidateJson = buildEnvelopeJson(candidate, revertedDecisionIds);
    if (getUtf8ByteLength(candidateJson) <= MAX_CONTENT_JSON_BYTES) {
      kept.push(...group.items);
    } else if (kept.length === 0 && revertedDecisionIds.length > 0) {
      // Trim older tombstones if needed so the newest single decision group can still fit whole
      const trimmedTombstones = revertedDecisionIds.slice(-6);
      const retryJson = buildEnvelopeJson(candidate, trimmedTombstones);
      if (getUtf8ByteLength(retryJson) <= MAX_CONTENT_JSON_BYTES) {
        revertedDecisionIds = trimmedTombstones;
        kept.push(...group.items);
      } else {
        break;
      }
    } else {
      // Stop here to preserve chronological coherence and never split a decision group
      break;
    }
  }

  const finalJson = buildEnvelopeJson(kept, revertedDecisionIds);
  const finalBytes = getUtf8ByteLength(finalJson);
  if (finalBytes <= MAX_CONTENT_JSON_BYTES) {
    return {
      json: finalJson,
      utf8Bytes: finalBytes,
      overrides: kept,
      revertedDecisionIds,
    };
  }

  const emptyJson = buildEnvelopeJson([], []);
  return {
    json: emptyJson,
    utf8Bytes: getUtf8ByteLength(emptyJson),
    overrides: [],
    revertedDecisionIds: [],
  };
}

export function serializeOverridesEnvelope(
  uid: string,
  overrides: CalendarInstanceOverride[],
  meta?: { revision?: number; updatedAtMs?: number; revertedDecisionIds?: string[] }
): string {
  return serializeOverridesEnvelopeDetailed(uid, overrides, meta).json;
}

export function parseOverridesEnvelopeWithMeta(
  uid: string,
  rawContent: unknown
): CalendarOverrideSyncState {
  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    return { revision: 0, updatedAtMs: 0, overrides: [], revertedDecisionIds: [] };
  }
  try {
    const parsed = JSON.parse(rawContent) as Partial<SerializedOverridesEnvelope> & {
      v?: number;
    };
    if (!parsed || !Array.isArray(parsed.overrides)) {
      return { revision: 0, updatedAtMs: 0, overrides: [], revertedDecisionIds: [] };
    }
    const updatedAtMs =
      typeof parsed.updatedAtMs === 'number' && Number.isFinite(parsed.updatedAtMs)
        ? parsed.updatedAtMs
        : typeof parsed.updatedAtIso === 'string' && !Number.isNaN(Date.parse(parsed.updatedAtIso))
        ? Date.parse(parsed.updatedAtIso)
        : 0;
    const revision =
      typeof parsed.revision === 'number' && Number.isFinite(parsed.revision) && parsed.revision >= 0
        ? Math.floor(parsed.revision)
        : parsed.overrides.length > 0
        ? 1
        : 0;
    return {
      revision,
      updatedAtMs,
      overrides: sanitizeOverridesForUid(uid, parsed.overrides),
      revertedDecisionIds: sanitizeTombstones(parsed.revertedDecisionIds),
    };
  } catch {
    return { revision: 0, updatedAtMs: 0, overrides: [], revertedDecisionIds: [] };
  }
}

export function parseOverridesEnvelope(
  uid: string,
  rawContent: unknown
): CalendarInstanceOverride[] {
  return parseOverridesEnvelopeWithMeta(uid, rawContent).overrides;
}

function isRemoteSnapshotStale(
  remote: CalendarOverrideSyncState,
  localMeta: LocalSyncMeta
): boolean {
  if (remote.revision < localMeta.revision) return true;
  if (
    remote.revision === localMeta.revision &&
    localMeta.updatedAtMs > 0 &&
    remote.updatedAtMs > 0 &&
    remote.updatedAtMs < localMeta.updatedAtMs
  ) {
    return true;
  }
  return false;
}

function dispatchLocalOverridesEvent(uid: string, overrides: CalendarInstanceOverride[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(CALENDAR_OVERRIDES_SYNC_EVENT, {
        detail: { uid, overrides },
      })
    );
  } catch {
    // ignore in non-browser environments
  }
}

export function createFirestoreCalendarOverrideAdapter(): CalendarOverrideRemoteAdapter {
  return {
    async read(uid: string): Promise<CalendarOverrideSyncState | null> {
      if (!canUseFirestoreForUid(uid)) return null;
      const { db } = getFirebaseHandles();
      if (!db) return null;
      const ref = doc(db, 'users', uid, 'coachLibrary', CALENDAR_OVERRIDES_DOC_ID);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        return { revision: 0, updatedAtMs: 0, overrides: [], revertedDecisionIds: [] };
      }
      const data = snap.data() as Record<string, unknown>;
      return parseOverridesEnvelopeWithMeta(uid, data?.content);
    },

    async write(
      uid: string,
      mutation: CalendarOverrideMutationInput
    ): Promise<CalendarOverrideWriteResult> {
      if (!canUseFirestoreForUid(uid)) {
        return {
          synced: false,
          revision: mutation.localRevision,
          updatedAtMs: mutation.updatedAtMs,
          overrides: mutation.localOverrides,
          revertedDecisionIds: mutation.localRevertedDecisionIds,
          reason: 'firestore_unavailable_or_unverified',
        };
      }
      const { db } = getFirebaseHandles();
      if (!db) {
        return {
          synced: false,
          revision: mutation.localRevision,
          updatedAtMs: mutation.updatedAtMs,
          overrides: mutation.localOverrides,
          revertedDecisionIds: mutation.localRevertedDecisionIds,
          reason: 'firestore_unavailable_or_unverified',
        };
      }

      const ref = doc(db, 'users', uid, 'coachLibrary', CALENDAR_OVERRIDES_DOC_ID);
      return await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        const remoteState: CalendarOverrideSyncState = snap.exists()
          ? parseOverridesEnvelopeWithMeta(uid, (snap.data() as Record<string, unknown>)?.content)
          : { revision: 0, updatedAtMs: 0, overrides: [], revertedDecisionIds: [] };

        const merged = mergeCalendarOverrideStates(uid, remoteState, mutation);
        const serialized = serializeOverridesEnvelopeDetailed(uid, merged.overrides, {
          revision: merged.revision,
          updatedAtMs: merged.updatedAtMs,
          revertedDecisionIds: merged.revertedDecisionIds,
        });

        const summary =
          serialized.overrides.length > 0
            ? `${serialized.overrides.length} ajuste(s) de calendario activos`
            : 'Sin ajustes de calendario activos';

        if (snap.exists()) {
          tx.update(ref, {
            title: 'Estado de calendario autónomo',
            summary,
            content: serialized.json,
            pinned: false,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(ref, {
            userId: uid,
            kind: 'topic_note',
            title: 'Estado de calendario autónomo',
            topicId: 'routine_adjustment',
            topicLabel: 'Calendario',
            summary,
            content: serialized.json,
            pinned: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        return {
          synced: true,
          revision: merged.revision,
          updatedAtMs: merged.updatedAtMs,
          overrides: serialized.overrides,
          revertedDecisionIds: serialized.revertedDecisionIds,
        };
      });
    },

    subscribe(
      uid: string,
      onRemote: (state: CalendarOverrideSyncState) => void
    ): () => void {
      if (!canUseFirestoreForUid(uid)) return () => {};
      const { db } = getFirebaseHandles();
      if (!db) return () => {};
      const ref = doc(db, 'users', uid, 'coachLibrary', CALENDAR_OVERRIDES_DOC_ID);
      return onSnapshot(
        ref,
        (snap) => {
          if (!snap.exists()) {
            onRemote({ revision: 0, updatedAtMs: 0, overrides: [], revertedDecisionIds: [] });
            return;
          }
          const data = snap.data() as Record<string, unknown>;
          onRemote(parseOverridesEnvelopeWithMeta(uid, data?.content));
        },
        (error) => {
          console.warn('[CalendarOverrideSync] Firestore listener error:', error?.message || error);
        }
      );
    },
  };
}

const defaultAdapter = createFirestoreCalendarOverrideAdapter();

export async function loadCalendarOverridesSynced(
  uid: string,
  adapter: CalendarOverrideRemoteAdapter = defaultAdapter
): Promise<CalendarInstanceOverride[]> {
  const local = loadCalendarOverrides(uid);
  const localMeta = loadLocalSyncMeta(uid);
  try {
    const remote = await adapter.read(uid);
    if (remote === null) return local;
    if (isRemoteSnapshotStale(remote, localMeta)) {
      return local;
    }
    saveLocalSyncMeta(uid, {
      revision: remote.revision,
      updatedAtMs: remote.updatedAtMs,
      revertedDecisionIds: remote.revertedDecisionIds,
    });
    const saved = saveCalendarOverrides(uid, remote.overrides);
    dispatchLocalOverridesEvent(uid, saved);
    return saved;
  } catch {
    return local;
  }
}

export async function applyCalendarOverridesSynced(
  uid: string,
  existing: CalendarInstanceOverride[],
  incoming: CalendarInstanceOverride[],
  adapter: CalendarOverrideRemoteAdapter = defaultAdapter
): Promise<{
  overrides: CalendarInstanceOverride[];
  syncedRemote: boolean;
  revision: number;
  reason?: string;
}> {
  const updated = applyCalendarOverridesTransactional(uid, existing, incoming);
  const localMeta = loadLocalSyncMeta(uid);
  const nowMs = Date.now();
  const optimisticRevision = localMeta.revision + 1;
  saveLocalSyncMeta(uid, {
    revision: optimisticRevision,
    updatedAtMs: nowMs,
    revertedDecisionIds: localMeta.revertedDecisionIds,
  });
  dispatchLocalOverridesEvent(uid, updated);

  try {
    const result = await adapter.write(uid, {
      kind: 'apply',
      incomingOverrides: incoming,
      localOverrides: updated,
      localRevision: localMeta.revision,
      localRevertedDecisionIds: localMeta.revertedDecisionIds,
      updatedAtMs: nowMs,
    });

    if (!result.synced) {
      return {
        overrides: updated,
        syncedRemote: false,
        revision: optimisticRevision,
        reason: result.reason,
      };
    }

    saveLocalSyncMeta(uid, {
      revision: Math.max(optimisticRevision, result.revision),
      updatedAtMs: Math.max(nowMs, result.updatedAtMs),
      revertedDecisionIds: result.revertedDecisionIds,
    });
    const mergedSaved = saveCalendarOverrides(uid, result.overrides);
    dispatchLocalOverridesEvent(uid, mergedSaved);
    return {
      overrides: mergedSaved,
      syncedRemote: true,
      revision: Math.max(optimisticRevision, result.revision),
    };
  } catch (err) {
    console.warn('[CalendarOverrideSync] Remote write deferred (local cache preserved):', err);
    return {
      overrides: updated,
      syncedRemote: false,
      revision: optimisticRevision,
      reason: 'remote_write_failed',
    };
  }
}

export async function revertCalendarOverridesByDecisionSynced(
  uid: string,
  existing: CalendarInstanceOverride[],
  decisionId: string,
  adapter: CalendarOverrideRemoteAdapter = defaultAdapter
): Promise<{
  overrides: CalendarInstanceOverride[];
  syncedRemote: boolean;
  revision: number;
  reason?: string;
}> {
  const updated = revertCalendarOverridesByDecision(uid, existing, decisionId);
  const localMeta = loadLocalSyncMeta(uid);
  const nowMs = Date.now();
  const optimisticRevision = localMeta.revision + 1;
  const nextTombstones = sanitizeTombstones([...localMeta.revertedDecisionIds, decisionId]);
  saveLocalSyncMeta(uid, {
    revision: optimisticRevision,
    updatedAtMs: nowMs,
    revertedDecisionIds: nextTombstones,
  });
  dispatchLocalOverridesEvent(uid, updated);

  try {
    const result = await adapter.write(uid, {
      kind: 'revert',
      revertedDecisionId: decisionId,
      localOverrides: updated,
      localRevision: localMeta.revision,
      localRevertedDecisionIds: nextTombstones,
      updatedAtMs: nowMs,
    });

    if (!result.synced) {
      return {
        overrides: updated,
        syncedRemote: false,
        revision: optimisticRevision,
        reason: result.reason,
      };
    }

    saveLocalSyncMeta(uid, {
      revision: Math.max(optimisticRevision, result.revision),
      updatedAtMs: Math.max(nowMs, result.updatedAtMs),
      revertedDecisionIds: result.revertedDecisionIds,
    });
    const mergedSaved = saveCalendarOverrides(uid, result.overrides);
    dispatchLocalOverridesEvent(uid, mergedSaved);
    return {
      overrides: mergedSaved,
      syncedRemote: true,
      revision: Math.max(optimisticRevision, result.revision),
    };
  } catch (err) {
    console.warn('[CalendarOverrideSync] Remote revert deferred (local cache preserved):', err);
    return {
      overrides: updated,
      syncedRemote: false,
      revision: optimisticRevision,
      reason: 'remote_write_failed',
    };
  }
}

export function subscribeCalendarOverridesSynced(
  uid: string,
  onChange: (overrides: CalendarInstanceOverride[]) => void,
  adapter: CalendarOverrideRemoteAdapter = defaultAdapter
): () => void {
  onChange(loadCalendarOverrides(uid));

  const handleLocalEvent = (event: Event) => {
    const detail = (event as CustomEvent<{ uid?: string; overrides?: CalendarInstanceOverride[] }>).detail;
    if (detail && detail.uid === uid && Array.isArray(detail.overrides)) {
      onChange(detail.overrides);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(CALENDAR_OVERRIDES_SYNC_EVENT, handleLocalEvent);
  }

  const unsubRemote = adapter.subscribe(uid, (remoteState) => {
    const localMeta = loadLocalSyncMeta(uid);
    if (isRemoteSnapshotStale(remoteState, localMeta)) {
      return;
    }
    saveLocalSyncMeta(uid, {
      revision: remoteState.revision,
      updatedAtMs: remoteState.updatedAtMs,
      revertedDecisionIds: remoteState.revertedDecisionIds,
    });
    const saved = saveCalendarOverrides(uid, remoteState.overrides);
    onChange(saved);
  });

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(CALENDAR_OVERRIDES_SYNC_EVENT, handleLocalEvent);
    }
    unsubRemote();
  };
}
