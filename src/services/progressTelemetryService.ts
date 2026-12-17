import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  requireVerifiedSession,
} from '../firebase';
import { subscribeSharedChannel } from './sharedFirestoreSubscriptions';
import type { DailyCheckInLog, HydrationLog } from '../types';
import { getTodayKey } from '../utils/fitnessUtils';

export const HYDRATION_SYNC_EVENT = 'alba:hydration-updated';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DOC_ID_REGEX = /^[a-zA-Z0-9_\-]{1,128}$/;

function assertUid(uid: string): string {
  const trimmed = (uid || '').trim();
  if (!DOC_ID_REGEX.test(trimmed)) {
    throw new Error('Identificador de usuario no válido.');
  }
  return trimmed;
}

function assertDateKey(dateKey: string): string {
  const trimmed = (dateKey || '').trim();
  if (!DATE_KEY_REGEX.test(trimmed)) {
    throw new Error('La fecha debe usar el formato YYYY-MM-DD.');
  }
  return trimmed;
}

function clampInt(val: number, min: number, max: number): number {
  const safe = Number.isFinite(val) ? Math.round(val) : min;
  return Math.max(min, Math.min(max, safe));
}

export function getWaterStorageKey(userId: string, dateKey: string): string {
  return `alba_water_${userId || 'local'}_${dateKey}`;
}

export function readStoredWaterMl(userId: string, dateKey: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(getWaterStorageKey(userId, dateKey));
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.min(12000, Math.round(parsed)) : 0;
  } catch {
    return 0;
  }
}

export function writeStoredWaterMl(userId: string, dateKey: string, waterMl: number): void {
  const safeMl = clampInt(waterMl, 0, 12000);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getWaterStorageKey(userId, dateKey), String(safeMl));
    window.dispatchEvent(
      new CustomEvent(HYDRATION_SYNC_EVENT, {
        detail: { userId, dateKey, ml: safeMl },
      })
    );
  } catch {
    // Ignore restricted browser storage
  }
}

// ============================================================================
// CHEQUEO DIARIO 30 SEGUNDOS (users/{uid}/dailyCheckIns/{dateKey})
// ============================================================================

export interface SaveDailyCheckInInput {
  dateKey?: string;
  energy: number;
  sleepQuality: number;
  sleepHours?: number | null;
  soreness: number;
  stress: number;
  notes?: string;
}

function projectDailyCheckIn(
  uid: string,
  docId: string,
  raw: Record<string, unknown>
): DailyCheckInLog {
  return {
    id: typeof raw.id === 'string' ? raw.id : docId,
    userId: typeof raw.userId === 'string' ? raw.userId : uid,
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : docId,
    energy: clampInt(Number(raw.energy) || 3, 1, 5),
    sleepQuality: clampInt(Number(raw.sleepQuality) || 3, 1, 5),
    sleepHours:
      typeof raw.sleepHours === 'number' && Number.isFinite(raw.sleepHours)
        ? Math.max(0, Math.min(16, Number(raw.sleepHours.toFixed(1))))
        : undefined,
    soreness: clampInt(Number(raw.soreness) || 2, 1, 5),
    stress: clampInt(Number(raw.stress) || 2, 1, 5),
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 200) : undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function subscribeDailyCheckIns(
  uid: string,
  onData: (logs: DailyCheckInLog[]) => void,
  onError?: (err: Error) => void,
  maxItems = 365
): () => void {
  const safeUid = assertUid(uid);
  const colRef = collection(db, 'users', safeUid, 'dailyCheckIns');
  const q = query(colRef, orderBy('dateKey', 'desc'), limit(Math.max(7, Math.min(400, maxItems))));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectDailyCheckIn(safeUid, d.id, d.data() as Record<string, unknown>))
        .filter((item) => DATE_KEY_REGEX.test(item.dateKey));
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error('No pudimos cargar tus chequeos diarios.'));
      }
    }
  );
}

export async function saveDailyCheckIn(
  uid: string,
  input: SaveDailyCheckInInput
): Promise<DailyCheckInLog> {
  requireVerifiedSession(uid);
  const safeUid = assertUid(uid);
  const dateKey = assertDateKey(input.dateKey || getTodayKey());
  const docRef = doc(db, 'users', safeUid, 'dailyCheckIns', dateKey);
  const path = `users/${safeUid}/dailyCheckIns/${dateKey}`;

  const energy = clampInt(input.energy, 1, 5);
  const sleepQuality = clampInt(input.sleepQuality, 1, 5);
  const soreness = clampInt(input.soreness, 1, 5);
  const stress = clampInt(input.stress, 1, 5);

  const cleanSleepHours =
    typeof input.sleepHours === 'number' &&
    Number.isFinite(input.sleepHours) &&
    input.sleepHours >= 0 &&
    input.sleepHours <= 16
      ? Number(input.sleepHours.toFixed(1))
      : undefined;

  const cleanNotes =
    typeof input.notes === 'string' ? input.notes.trim().slice(0, 200) : '';

  try {
    const existing = await getDoc(docRef);
    const payload: Record<string, unknown> = {
      id: dateKey,
      userId: safeUid,
      dateKey,
      energy,
      sleepQuality,
      soreness,
      stress,
      createdAt: existing.exists()
        ? existing.data().createdAt || serverTimestamp()
        : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanSleepHours !== undefined) {
      payload.sleepHours = cleanSleepHours;
    }
    if (cleanNotes) {
      payload.notes = cleanNotes;
    }

    await setDoc(docRef, payload);
    return {
      id: dateKey,
      userId: safeUid,
      dateKey,
      energy,
      sleepQuality,
      sleepHours: cleanSleepHours,
      soreness,
      stress,
      notes: cleanNotes || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDailyCheckIn(uid: string, dateKey: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertUid(uid);
  const safeDate = assertDateKey(dateKey);
  const path = `users/${safeUid}/dailyCheckIns/${safeDate}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'dailyCheckIns', safeDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// HIDRATACIÓN SINCRONIZADA EN NUBE (users/{uid}/hydrationLogs/{dateKey})
// ============================================================================

export interface SaveHydrationLogInput {
  dateKey?: string;
  waterMl: number;
  targetMl: number;
  climate?: 'templado' | 'caluroso';
}

function projectHydrationLog(
  uid: string,
  docId: string,
  raw: Record<string, unknown>
): HydrationLog {
  return {
    id: typeof raw.id === 'string' ? raw.id : docId,
    userId: typeof raw.userId === 'string' ? raw.userId : uid,
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : docId,
    waterMl: clampInt(Number(raw.waterMl) || 0, 0, 12000),
    targetMl: clampInt(Number(raw.targetMl) || 2500, 500, 10000),
    climate: raw.climate === 'caluroso' || raw.climate === 'templado' ? raw.climate : undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function subscribeHydrationLogs(
  uid: string,
  onData: (logs: HydrationLog[]) => void,
  onError?: (err: Error) => void,
  maxItems = 365
): () => void {
  const safeUid = assertUid(uid);
  const clampedMax = Math.max(7, Math.min(400, maxItems));
  const sharedLimit = Math.max(365, clampedMax);

  return subscribeSharedChannel<HydrationLog[]>(
    `hydrationLogs:${safeUid}`,
    (emit, emitError) => {
      const colRef = collection(db, 'users', safeUid, 'hydrationLogs');
      const q = query(colRef, orderBy('dateKey', 'desc'), limit(sharedLimit));
      const todayKey = getTodayKey();

      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs
            .map((d) => projectHydrationLog(safeUid, d.id, d.data() as Record<string, unknown>))
            .filter((item) => DATE_KEY_REGEX.test(item.dateKey));

          const todayCloud = items.find((item) => item.dateKey === todayKey);
          if (todayCloud) {
            const localCurrent = readStoredWaterMl(safeUid, todayKey);
            if (localCurrent !== todayCloud.waterMl) {
              writeStoredWaterMl(safeUid, todayKey, todayCloud.waterMl);
            }
          }

          emit(items);
        },
        (error) => {
          emitError(
            error instanceof Error
              ? error
              : new Error('No pudimos cargar tu historial de hidratación.')
          );
        }
      );
    },
    (items) => {
      onData(items.length > clampedMax ? items.slice(0, clampedMax) : items);
    },
    onError
  );
}

export async function saveHydrationLog(
  uid: string,
  input: SaveHydrationLogInput
): Promise<HydrationLog> {
  const safeUid = assertUid(uid);
  const dateKey = assertDateKey(input.dateKey || getTodayKey());
  const waterMl = clampInt(input.waterMl, 0, 12000);
  const targetMl = clampInt(input.targetMl, 500, 10000);
  const climate =
    input.climate === 'caluroso' || input.climate === 'templado' ? input.climate : undefined;

  // Always update local cache & event bridge immediately for responsive multi-component sync
  writeStoredWaterMl(safeUid, dateKey, waterMl);

  // If the current Firebase session isn't verified (e.g., guest or unverified local preview), keep local cache cleanly
  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== safeUid) {
    return {
      id: dateKey,
      userId: safeUid,
      dateKey,
      waterMl,
      targetMl,
      climate,
    };
  }

  requireVerifiedSession(safeUid);
  const docRef = doc(db, 'users', safeUid, 'hydrationLogs', dateKey);
  const path = `users/${safeUid}/hydrationLogs/${dateKey}`;

  try {
    const existing = await getDoc(docRef);
    const payload: Record<string, unknown> = {
      id: dateKey,
      userId: safeUid,
      dateKey,
      waterMl,
      targetMl,
      createdAt: existing.exists()
        ? existing.data().createdAt || serverTimestamp()
        : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (climate) {
      payload.climate = climate;
    }

    await setDoc(docRef, payload);
    return {
      id: dateKey,
      userId: safeUid,
      dateKey,
      waterMl,
      targetMl,
      climate,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
