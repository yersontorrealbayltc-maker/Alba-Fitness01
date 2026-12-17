import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from '../firebaseAdmin.js';

export type FoodVisionFailureCause =
  | 'timeout'
  | 'cuota'
  | 'json_invalido'
  | 'vacio'
  | 'bloqueado'
  | 'red';

export const FOOD_VISION_FAILURE_CAUSES: readonly FoodVisionFailureCause[] = [
  'timeout',
  'cuota',
  'json_invalido',
  'vacio',
  'bloqueado',
  'red',
] as const;

export const FOOD_VISION_FAILURE_LABELS: Record<FoodVisionFailureCause, string> = {
  timeout: 'Timeout',
  cuota: 'Cuota',
  json_invalido: 'JSON inválido',
  vacio: 'Vacío',
  bloqueado: 'Bloqueado',
  red: 'Red',
};

export interface DailyFoodVisionFailureBucket {
  dayKey: string;
  total: number;
  byCause: Record<FoodVisionFailureCause, number>;
  updatedAtMs: number;
}

export interface FoodVisionFailureStatsPayload {
  todayKey: string;
  today: DailyFoodVisionFailureBucket;
  days: DailyFoodVisionFailureBucket[];
}

function emptyByCause(): Record<FoodVisionFailureCause, number> {
  return {
    timeout: 0,
    cuota: 0,
    json_invalido: 0,
    vacio: 0,
    bloqueado: 0,
    red: 0,
  };
}

function getTodayUtcKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getMetricsFilePath(): string {
  const custom = (process.env.ALBA_FOOD_METRICS_STORE_PATH || '').trim();
  if (custom) return custom;
  return path.join(os.tmpdir(), 'alba-fitness-state', 'food-vision-failures.json');
}

const memoryDailyBuckets = new Map<string, DailyFoodVisionFailureBucket>();

function readLocalBuckets(): Record<string, DailyFoodVisionFailureBucket> {
  const filePath = getMetricsFilePath();
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, DailyFoodVisionFailureBucket>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalBuckets(store: Record<string, DailyFoodVisionFailureBucket>): void {
  const filePath = getMetricsFilePath();
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const tmpFile = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, filePath);
  } catch {
    // Non-blocking best-effort persistence
  }
}

function normalizeBucket(dayKey: string, raw?: Partial<DailyFoodVisionFailureBucket> | null): DailyFoodVisionFailureBucket {
  const byCause = emptyByCause();
  if (raw?.byCause && typeof raw.byCause === 'object') {
    for (const cause of FOOD_VISION_FAILURE_CAUSES) {
      const val = Number((raw.byCause as Record<string, unknown>)[cause]);
      byCause[cause] = Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
    }
  }
  const total = FOOD_VISION_FAILURE_CAUSES.reduce((sum, cause) => sum + byCause[cause], 0);
  return {
    dayKey,
    total,
    byCause,
    updatedAtMs: typeof raw?.updatedAtMs === 'number' ? raw.updatedAtMs : Date.now(),
  };
}

export async function recordFoodVisionFailure(params: {
  cause: FoodVisionFailureCause;
  uid?: string;
  detail?: string;
  nowMs?: number;
}): Promise<void> {
  const nowMs = params.nowMs ?? Date.now();
  const dayKey = getTodayUtcKey(nowMs);
  const cause = params.cause;

  // Update in-memory bucket synchronously for immediate reads
  const currentMem =
    memoryDailyBuckets.get(dayKey) ||
    normalizeBucket(dayKey, readLocalBuckets()[dayKey]);
  currentMem.byCause[cause] = (currentMem.byCause[cause] || 0) + 1;
  currentMem.total = FOOD_VISION_FAILURE_CAUSES.reduce(
    (sum, c) => sum + (currentMem.byCause[c] || 0),
    0
  );
  currentMem.updatedAtMs = nowMs;
  memoryDailyBuckets.set(dayKey, currentMem);

  // Persist to local atomic store
  const localStore = readLocalBuckets();
  localStore[dayKey] = currentMem;
  // Prune to last 30 days
  const keys = Object.keys(localStore).sort().slice(-30);
  const pruned: Record<string, DailyFoodVisionFailureBucket> = {};
  for (const k of keys) {
    pruned[k] = localStore[k];
  }
  writeLocalBuckets(pruned);

  // Persist to Firestore (non-blocking) using atomic transaction with nested byCause map
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      const docRef = adminDb.collection('foodScannerDailyMetrics').doc(dayKey);
      if (typeof adminDb.runTransaction === 'function') {
        await adminDb.runTransaction(async (tx) => {
          const snap = await tx.get(docRef);
          const existing = snap.exists
            ? normalizeBucket(dayKey, snap.data() as Partial<DailyFoodVisionFailureBucket>)
            : normalizeBucket(dayKey, null);
          existing.byCause[cause] = (existing.byCause[cause] || 0) + 1;
          existing.total = FOOD_VISION_FAILURE_CAUSES.reduce(
            (sum, c) => sum + (existing.byCause[c] || 0),
            0
          );
          existing.updatedAtMs = nowMs;
          tx.set(
            docRef,
            {
              dayKey,
              total: existing.total,
              byCause: existing.byCause,
              updatedAtMs: nowMs,
              updatedAt: Timestamp.now(),
            },
            { merge: true }
          );
        });
      }
    } catch {
      // Non-blocking audit telemetry
    }
  }
}

export async function getDailyFoodVisionFailureStats(
  daysCount = 7,
  nowMs = Date.now()
): Promise<FoodVisionFailureStatsPayload> {
  const clampedDays = Math.max(1, Math.min(30, Math.round(daysCount || 7)));
  const todayKey = getTodayUtcKey(nowMs);
  const targetKeys: string[] = [];
  for (let i = 0; i < clampedDays; i += 1) {
    targetKeys.push(getTodayUtcKey(nowMs - i * 86_400_000));
  }

  const localStore = readLocalBuckets();
  const adminDb = getAdminFirestore();
  const days: DailyFoodVisionFailureBucket[] = [];

  for (const dayKey of targetKeys) {
    let bucket: DailyFoodVisionFailureBucket | null = null;
    if (adminDb) {
      try {
        const snap = await adminDb.collection('foodScannerDailyMetrics').doc(dayKey).get();
        if (snap.exists) {
          bucket = normalizeBucket(dayKey, snap.data() as Partial<DailyFoodVisionFailureBucket>);
        }
      } catch {
        // fallback to memory/local
      }
    }
    if (!bucket) {
      const mem = memoryDailyBuckets.get(dayKey);
      if (mem) {
        bucket = normalizeBucket(dayKey, mem);
      } else if (localStore[dayKey]) {
        bucket = normalizeBucket(dayKey, localStore[dayKey]);
      } else {
        bucket = normalizeBucket(dayKey, null);
      }
    }
    days.push(bucket);
  }

  return {
    todayKey,
    today: days[0] || normalizeBucket(todayKey, null),
    days,
  };
}

export function resetFoodVisionTelemetryForTests(): void {
  memoryDailyBuckets.clear();
  const filePath = getMetricsFilePath();
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup errors in tests
  }
}
