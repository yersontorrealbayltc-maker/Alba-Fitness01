import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getAdminFirestore } from '../firebaseAdmin.js';
import {
  MAX_REQUESTS_PER_DAY,
  MAX_REQUESTS_PER_MINUTE,
  RATE_WINDOW_MS,
} from './typesAndConfig.js';

interface PersistedQuotaRecord {
  uid: string;
  windowStartMs: number;
  windowCount: number;
  dayKey: string;
  dayCount: number;
  updatedAtMs: number;
}

// Per-user in-process mutex prevents race conditions on parallel quota updates
const userLocks = new Map<string, Promise<unknown>>();
// Per-user+feature in-flight deduplication prevents accidental double-tap cost spikes
const inFlightAiRequests = new Map<string, number>();

export async function withInFlightGuard<T>(
  uid: string,
  feature: string,
  fn: () => Promise<T>
): Promise<T> {
  const key = `${uid}:${feature}`;
  const activeSince = inFlightAiRequests.get(key);
  if (activeSince && Date.now() - activeSince < 45_000) {
    throw new Error(
      'IN_FLIGHT_DUPLICATE: Ya hay una consulta en proceso para tu cuenta. Espera unos segundos.'
    );
  }
  inFlightAiRequests.set(key, Date.now());
  try {
    return await fn();
  } finally {
    inFlightAiRequests.delete(key);
  }
}

export async function withUserLock<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  const prev = userLocks.get(uid) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queuedTail = prev.then(() => current, () => current);
  userLocks.set(uid, queuedTail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (userLocks.get(uid) === queuedTail) {
      userLocks.delete(uid);
    }
  }
}

export function getActiveUserLockCount(): number {
  return userLocks.size;
}

function getQuotaFilePath(): string {
  const custom = (process.env.ALBA_QUOTA_STORE_PATH || '').trim();
  if (custom) return custom;
  return path.join(os.tmpdir(), 'alba-fitness-state', 'ai-quotas.json');
}

function readLocalQuotaStore(): Record<string, PersistedQuotaRecord> {
  const filePath = getQuotaFilePath();
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PersistedQuotaRecord>) : {};
  } catch {
    return {};
  }
}

function writeLocalQuotaStore(store: Record<string, PersistedQuotaRecord>): void {
  const filePath = getQuotaFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(dir, 0o700);
    } catch {
      // Best-effort on filesystems without POSIX permissions
    }
  }
  const tmpFile = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(tmpFile, 0o600);
  } catch {
    // Best-effort on filesystems without POSIX permissions
  }
  fs.renameSync(tmpFile, filePath);
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Best-effort on filesystems without POSIX permissions
  }
}

function getTodayUtcKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  return new Date(nextMidnight).toISOString();
}

export function computeImageHash(cleanBase64: string): string {
  return crypto.createHash('sha256').update(cleanBase64).digest('hex');
}

export async function getUserAiQuotaStatus(uid: string, nowMs = Date.now()): Promise<{
  dailyUsed: number;
  dailyLimit: number;
  remainingToday: number;
  minuteUsed: number;
  minuteLimit: number;
  resetsAtIso: string;
}> {
  const dayKey = getTodayUtcKey(nowMs);
  const resetsAtIso = getNextUtcMidnightIso(nowMs);
  let existing: PersistedQuotaRecord | null = null;

  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      const snap = await adminDb.collection('aiQuotaState').doc(uid).get();
      if (snap.exists) {
        existing = snap.data() as PersistedQuotaRecord;
      }
    } catch {
      existing = readLocalQuotaStore()[uid] || null;
    }
  } else {
    existing = readLocalQuotaStore()[uid] || null;
  }

  if (!existing) {
    return {
      dailyUsed: 0,
      dailyLimit: MAX_REQUESTS_PER_DAY,
      remainingToday: MAX_REQUESTS_PER_DAY,
      minuteUsed: 0,
      minuteLimit: MAX_REQUESTS_PER_MINUTE,
      resetsAtIso,
    };
  }
  const dailyUsed = existing.dayKey === dayKey ? Math.max(0, existing.dayCount) : 0;
  const minuteUsed =
    nowMs - existing.windowStartMs < RATE_WINDOW_MS ? Math.max(0, existing.windowCount) : 0;
  return {
    dailyUsed,
    dailyLimit: MAX_REQUESTS_PER_DAY,
    remainingToday: Math.max(0, MAX_REQUESTS_PER_DAY - dailyUsed),
    minuteUsed,
    minuteLimit: MAX_REQUESTS_PER_MINUTE,
    resetsAtIso,
  };
}

export async function checkUserAiQuotaAvailable(
  uid: string,
  nowMs = Date.now()
): Promise<{
  allowed: boolean;
  blockedBy?: 'minute' | 'daily';
  dailyUsed: number;
  dailyLimit: number;
  remainingToday: number;
  minuteUsed: number;
  minuteLimit: number;
  resetsAtIso: string;
}> {
  const status = await getUserAiQuotaStatus(uid, nowMs);
  if (status.minuteUsed >= status.minuteLimit) {
    return { allowed: false, blockedBy: 'minute', ...status };
  }
  if (status.dailyUsed >= status.dailyLimit) {
    return { allowed: false, blockedBy: 'daily', ...status };
  }
  return { allowed: true, ...status };
}

export async function refundUserAiQuota(
  uid: string,
  nowMs = Date.now()
): Promise<{
  dailyUsed: number;
  dailyLimit: number;
  remainingToday: number;
  resetsAtIso: string;
}> {
  return withUserLock(uid, async () => {
    const dayKey = getTodayUtcKey(nowMs);
    const resetsAtIso = getNextUtcMidnightIso(nowMs);
    const adminDb = getAdminFirestore();

    if (adminDb) {
      try {
        return await adminDb.runTransaction(async (tx) => {
          const ref = adminDb.collection('aiQuotaState').doc(uid);
          const snap = await tx.get(ref);
          if (!snap.exists) {
            return {
              dailyUsed: 0,
              dailyLimit: MAX_REQUESTS_PER_DAY,
              remainingToday: MAX_REQUESTS_PER_DAY,
              resetsAtIso,
            };
          }
          const current = snap.data() as PersistedQuotaRecord;
          if (current.dayKey === dayKey && current.dayCount > 0) {
            current.dayCount = Math.max(0, current.dayCount - 1);
          }
          if (nowMs - current.windowStartMs < RATE_WINDOW_MS && current.windowCount > 0) {
            current.windowCount = Math.max(0, current.windowCount - 1);
          }
          current.updatedAtMs = nowMs;
          tx.set(ref, current, { merge: true });
          const dailyUsed = current.dayKey === dayKey ? current.dayCount : 0;
          return {
            dailyUsed,
            dailyLimit: MAX_REQUESTS_PER_DAY,
            remainingToday: Math.max(0, MAX_REQUESTS_PER_DAY - dailyUsed),
            resetsAtIso,
          };
        });
      } catch {
        // Fallback to local atomic file
      }
    }

    const store = readLocalQuotaStore();
    const current = store[uid];
    if (!current) {
      return {
        dailyUsed: 0,
        dailyLimit: MAX_REQUESTS_PER_DAY,
        remainingToday: MAX_REQUESTS_PER_DAY,
        resetsAtIso,
      };
    }
    if (current.dayKey === dayKey && current.dayCount > 0) {
      current.dayCount = Math.max(0, current.dayCount - 1);
    }
    if (nowMs - current.windowStartMs < RATE_WINDOW_MS && current.windowCount > 0) {
      current.windowCount = Math.max(0, current.windowCount - 1);
    }
    current.updatedAtMs = nowMs;
    store[uid] = current;
    writeLocalQuotaStore(store);

    const dailyUsed = current.dayKey === dayKey ? current.dayCount : 0;
    return {
      dailyUsed,
      dailyLimit: MAX_REQUESTS_PER_DAY,
      remainingToday: Math.max(0, MAX_REQUESTS_PER_DAY - dailyUsed),
      resetsAtIso,
    };
  });
}

// 10-second per-user+imageHash double-tap deduplication + in-flight coalescing
export const IMAGE_DEDUPE_WINDOW_MS = 10_000;
const inFlightByUserImage = new Map<string, Promise<unknown>>();
const recentUserImageResults = new Map<string, { value: unknown; expiresAtMs: number }>();

export async function withImageDeduplicationGuard<T>(
  uid: string,
  imageHash: string,
  fn: () => Promise<T>,
  nowMs = Date.now()
): Promise<{ value: T; deduplicated: boolean }> {
  const key = `${uid}:${imageHash}`;
  const recent = recentUserImageResults.get(key);
  if (recent && recent.expiresAtMs > nowMs) {
    return { value: recent.value as T, deduplicated: true };
  }
  if (recent) {
    recentUserImageResults.delete(key);
  }

  const active = inFlightByUserImage.get(key);
  if (active) {
    const shared = (await active) as T;
    return { value: shared, deduplicated: true };
  }

  const runPromise = fn();
  inFlightByUserImage.set(key, runPromise);
  try {
    const value = await runPromise;
    // Cache recent successful or settled outcome for 10s to absorb double-taps
    if (
      value &&
      typeof value === 'object' &&
      (value as { status?: string }).status !== 'degraded'
    ) {
      recentUserImageResults.set(key, {
        value,
        expiresAtMs: Date.now() + IMAGE_DEDUPE_WINDOW_MS,
      });
    }
    return { value, deduplicated: false };
  } finally {
    if (inFlightByUserImage.get(key) === runPromise) {
      inFlightByUserImage.delete(key);
    }
  }
}

export function resetImageDeduplicationForTests(): void {
  inFlightByUserImage.clear();
  recentUserImageResults.clear();
}

export async function consumeUserAiQuota(uid: string, nowMs = Date.now()): Promise<{
  dailyUsed: number;
  dailyLimit: number;
  remainingToday: number;
}> {
  return withUserLock(uid, async () => {
    const dayKey = getTodayUtcKey(nowMs);
    const adminDb = getAdminFirestore();

    if (adminDb) {
      try {
        return await adminDb.runTransaction(async (tx) => {
          const ref = adminDb.collection('aiQuotaState').doc(uid);
          const snap = await tx.get(ref);
          const current: PersistedQuotaRecord = snap.exists
            ? (snap.data() as PersistedQuotaRecord)
            : {
                uid,
                windowStartMs: nowMs,
                windowCount: 0,
                dayKey,
                dayCount: 0,
                updatedAtMs: nowMs,
              };

          if (nowMs - current.windowStartMs >= RATE_WINDOW_MS) {
            current.windowStartMs = nowMs;
            current.windowCount = 0;
          }
          if (current.dayKey !== dayKey) {
            current.dayKey = dayKey;
            current.dayCount = 0;
          }
          if (current.windowCount >= MAX_REQUESTS_PER_MINUTE) {
            throw new Error(
              'RATE_LIMIT_MINUTE: Has alcanzado el límite de 6 solicitudes por minuto. Espera unos segundos.'
            );
          }
          if (current.dayCount >= MAX_REQUESTS_PER_DAY) {
            throw new Error(
              'RATE_LIMIT_DAILY: Alcanzaste el límite diario de 40 consultas con IA.'
            );
          }

          current.windowCount += 1;
          current.dayCount += 1;
          current.updatedAtMs = nowMs;
          tx.set(ref, current, { merge: true });

          return {
            dailyUsed: current.dayCount,
            dailyLimit: MAX_REQUESTS_PER_DAY,
            remainingToday: Math.max(0, MAX_REQUESTS_PER_DAY - current.dayCount),
          };
        });
      } catch (err) {
        if (
          err instanceof Error &&
          (err.message.startsWith('RATE_LIMIT_') || err.message.startsWith('GEMINI_'))
        ) {
          throw err;
        }
        // Fallback to local atomic file if Firestore unavailable in unit env
      }
    }

    const store = readLocalQuotaStore();
    const current: PersistedQuotaRecord = store[uid] || {
      uid,
      windowStartMs: nowMs,
      windowCount: 0,
      dayKey,
      dayCount: 0,
      updatedAtMs: nowMs,
    };

    if (nowMs - current.windowStartMs >= RATE_WINDOW_MS) {
      current.windowStartMs = nowMs;
      current.windowCount = 0;
    }
    if (current.dayKey !== dayKey) {
      current.dayKey = dayKey;
      current.dayCount = 0;
    }

    if (current.windowCount >= MAX_REQUESTS_PER_MINUTE) {
      throw new Error(
        'RATE_LIMIT_MINUTE: Has alcanzado el límite de 6 solicitudes por minuto. Espera unos segundos.'
      );
    }
    if (current.dayCount >= MAX_REQUESTS_PER_DAY) {
      throw new Error('RATE_LIMIT_DAILY: Alcanzaste el límite diario de 40 consultas con IA.');
    }

    current.windowCount += 1;
    current.dayCount += 1;
    current.updatedAtMs = nowMs;
    store[uid] = current;
    writeLocalQuotaStore(store);

    return {
      dailyUsed: current.dayCount,
      dailyLimit: MAX_REQUESTS_PER_DAY,
      remainingToday: Math.max(0, MAX_REQUESTS_PER_DAY - current.dayCount),
    };
  });
}
