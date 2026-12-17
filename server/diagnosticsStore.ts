import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from './firebaseAdmin.js';

export const CLIENT_ERROR_MAX_BYTES = 4096;
export const CLIENT_ERROR_RATE_LIMIT_MAX = 20;
export const CLIENT_ERROR_RATE_LIMIT_WINDOW_MS = 60_000;
export const CLIENT_ERROR_RETENTION_DAYS = 14;
export const CLIENT_ERROR_RETENTION_MS = CLIENT_ERROR_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const ADMIN_AI_TEST_RATE_LIMIT_MAX = 5;
export const ADMIN_AI_TEST_RATE_LIMIT_WINDOW_MS = 5 * 60_000;

export const PROBLEM_REPORT_RATE_LIMIT_MAX = 5;
export const PROBLEM_REPORT_RATE_LIMIT_WINDOW_MS = 10 * 60_000;
export const PROBLEM_REPORT_MAX_BYTES = 16_384;

export type DiagnosticDeviceType = 'movil' | 'escritorio';
export type DiagnosticMemoryBucket = '<=2GB' | '3-4GB' | '5-8GB' | '>8GB' | 'desconocida';

export interface SanitizedClientErrorInput {
  message: string;
  errorName: string;
  stackLines: string[];
  activeTab: string;
  appVersion: string;
  deviceType: DiagnosticDeviceType;
  memoryBucket: DiagnosticMemoryBucket;
  lightModeActive: boolean;
  source?: 'window.onerror' | 'unhandledrejection' | 'error_boundary' | 'manual';
}

export interface ClientErrorGroupRecord {
  fingerprint: string;
  errorName: string;
  message: string;
  stackLines: string[];
  activeTab: string;
  appVersion: string;
  deviceType: DiagnosticDeviceType;
  memoryBucket: DiagnosticMemoryBucket;
  lightModeActive: boolean;
  count: number;
  deviceCounts: {
    movil: number;
    escritorio: number;
  };
  lightModeCount: number;
  firstSeenAtMs: number;
  lastSeenAtMs: number;
  expiresAtMs: number;
}

export interface SanitizedProblemReportInput {
  consent: boolean;
  note?: string;
  activeTab: string;
  appVersion: string;
  deviceType: DiagnosticDeviceType;
  memoryBucket: DiagnosticMemoryBucket;
  lightModeActive: boolean;
  recentErrors: Array<{
    errorName: string;
    message: string;
    stackLines: string[];
    activeTab: string;
    occurredAt: string;
  }>;
  recentPerf: Array<{
    kind: string;
    label: string;
    durationMs: number;
    budgetMs: number;
    withinBudget: boolean;
    recordedAt: string;
  }>;
}

export interface PersistedProblemReport {
  id: string;
  note: string;
  activeTab: string;
  appVersion: string;
  deviceType: DiagnosticDeviceType;
  memoryBucket: DiagnosticMemoryBucket;
  lightModeActive: boolean;
  recentErrors: SanitizedProblemReportInput['recentErrors'];
  recentPerf: SanitizedProblemReportInput['recentPerf'];
  createdAtMs: number;
  expiresAtMs: number;
}

const VALID_MEMORY_BUCKETS = new Set<DiagnosticMemoryBucket>([
  '<=2GB',
  '3-4GB',
  '5-8GB',
  '>8GB',
  'desconocida',
]);

const VALID_TABS = new Set([
  'home',
  'training',
  'nutrition',
  'progress',
  'community',
  'messages',
  'notifications',
  'profile',
  'settings_hub',
  'auth',
  'desconocida',
]);

/**
 * Strips emails, tokens/JWTs/API keys, and URL query strings/fragments from arbitrary text.
 */
export function sanitizeDiagnosticText(raw: unknown, maxLen = 400): string {
  if (typeof raw !== 'string') return '';
  let text = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim();
  if (!text) return '';

  // 1. Strip URL query params & fragments while preserving protocol + host + pathname
  text = text.replace(/https?:\/\/[^\s"'<>)\]]+/gi, (match) => {
    try {
      const parsed = new URL(match);
      const safePath = parsed.pathname || '/';
      return `${parsed.protocol}//${parsed.host}${safePath}`;
    } catch {
      const cutIdx = match.search(/[?#]/);
      return cutIdx >= 0 ? match.slice(0, cutIdx) : match;
    }
  });

  // Also strip relative URL query strings like /api/foo?token=abc&email=x
  text = text.replace(/(\/[a-zA-Z0-9._~/-]+)\?[^\s"'<>)\]]+/g, '$1');

  // 2. Strip emails
  text = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[correo-eliminado]');

  // 3. Strip Bearer tokens, JWTs, API keys, Stripe keys, query-style secrets
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [token-eliminado]');
  text = text.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}\b/g, '[token-eliminado]');
  text = text.replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '[clave-eliminada]');
  text = text.replace(/\b(?:sk|pk|rk)_(?:live|test)_[0-9A-Za-z]{8,}\b/g, '[clave-eliminada]');
  text = text.replace(/\bwhsec_[0-9A-Za-z]{8,}\b/g, '[clave-eliminada]');
  text = text.replace(
    /\b(access_token|id_token|refresh_token|auth_token|token|apikey|api_key|secret|password|passwd|session_id|authorization)\s*[:=]\s*["']?[^\s"',;)}&]+["']?/gi,
    '$1=[eliminado]'
  );

  text = text.replace(/\s+/g, ' ').trim();
  if (text.length > maxLen) {
    text = `${text.slice(0, Math.max(0, maxLen - 1))}…`;
  }
  return text;
}

export function sanitizeStackLines(raw: unknown): string[] {
  let lines: string[] = [];
  if (Array.isArray(raw)) {
    lines = raw.filter((item): item is string => typeof item === 'string');
  } else if (typeof raw === 'string') {
    lines = raw.split(/\r?\n/);
  }
  return lines
    .map((line) => sanitizeDiagnosticText(line, 220))
    .filter((line) => line.length > 0)
    .slice(0, 5);
}

export function sanitizeActiveTab(raw: unknown): string {
  const clean = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (VALID_TABS.has(clean)) return clean;
  return 'desconocida';
}

export function sanitizeDeviceType(raw: unknown): DiagnosticDeviceType {
  return raw === 'movil' ? 'movil' : 'escritorio';
}

export function sanitizeMemoryBucket(raw: unknown): DiagnosticMemoryBucket {
  if (typeof raw === 'string' && VALID_MEMORY_BUCKETS.has(raw as DiagnosticMemoryBucket)) {
    return raw as DiagnosticMemoryBucket;
  }
  return 'desconocida';
}

export function sanitizeAppVersion(raw: unknown, fallback = '1.0.0'): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 24);
  return clean || fallback;
}

export function sanitizeClientErrorPayload(
  raw: unknown,
  defaultAppVersion = '1.0.0'
): SanitizedClientErrorInput | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const message = sanitizeDiagnosticText(obj.message, 320);
  const errorName = sanitizeDiagnosticText(obj.errorName || obj.name || 'Error', 80) || 'Error';
  if (!message) return null;

  const stackLines = sanitizeStackLines(obj.stackLines ?? obj.stack);
  const activeTab = sanitizeActiveTab(obj.activeTab);
  const appVersion = sanitizeAppVersion(obj.appVersion, defaultAppVersion);
  const deviceType = sanitizeDeviceType(obj.deviceType);
  const memoryBucket = sanitizeMemoryBucket(obj.memoryBucket);
  const lightModeActive = Boolean(obj.lightModeActive);
  const rawSource = obj.source;
  const source =
    rawSource === 'window.onerror' ||
    rawSource === 'unhandledrejection' ||
    rawSource === 'error_boundary' ||
    rawSource === 'manual'
      ? rawSource
      : undefined;

  return {
    message,
    errorName,
    stackLines,
    activeTab,
    appVersion,
    deviceType,
    memoryBucket,
    lightModeActive,
    ...(source ? { source } : {}),
  };
}

export function computeClientErrorFingerprint(input: {
  errorName: string;
  message: string;
  stackLines: string[];
  activeTab: string;
}): string {
  const normalizedMsg = input.message
    .toLowerCase()
    .replace(/\b\d+\b/g, '#')
    .replace(/\b[0-9a-f]{8,}\b/gi, '#')
    .trim();
  const topFrame = (input.stackLines[0] || '')
    .toLowerCase()
    .replace(/:\d+:\d+/g, ':#:#')
    .trim();
  const basis = `${input.errorName.toLowerCase()}|${normalizedMsg}|${topFrame}|${input.activeTab}`;
  return crypto.createHash('sha256').update(basis, 'utf8').digest('hex').slice(0, 24);
}

// --- In-memory rate limiters (IP for client-errors, UID for admin AI probe & problem reports) ---

interface RateBucket {
  timestamps: number[];
}

const ipClientErrorBuckets = new Map<string, RateBucket>();
const adminAiProbeBuckets = new Map<string, RateBucket>();
const userProblemReportBuckets = new Map<string, RateBucket>();

function pruneMapIfLarge(map: Map<string, RateBucket>, windowMs: number, nowMs: number): void {
  if (map.size < 500) return;
  for (const [k, b] of map.entries()) {
    const fresh = b.timestamps.filter((t) => nowMs - t < windowMs);
    if (fresh.length === 0) map.delete(k);
    else b.timestamps = fresh;
  }
}

function consumeSlidingWindowQuota(
  map: Map<string, RateBucket>,
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  pruneMapIfLarge(map, windowMs, nowMs);
  const existing = map.get(key) || { timestamps: [] };
  const active = existing.timestamps.filter((t) => nowMs - t < windowMs);
  if (active.length >= maxRequests) {
    existing.timestamps = active;
    map.set(key, existing);
    const oldest = active[0] ?? nowMs;
    const retryMs = Math.max(1000, windowMs - (nowMs - oldest));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryMs / 1000),
    };
  }
  active.push(nowMs);
  map.set(key, { timestamps: active });
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - active.length),
    retryAfterSeconds: 0,
  };
}

export function checkClientErrorIpRateLimit(
  ip: string,
  nowMs = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const safeIp = (ip || 'unknown').trim().slice(0, 128) || 'unknown';
  return consumeSlidingWindowQuota(
    ipClientErrorBuckets,
    safeIp,
    CLIENT_ERROR_RATE_LIMIT_MAX,
    CLIENT_ERROR_RATE_LIMIT_WINDOW_MS,
    nowMs
  );
}

export function checkAdminAiTestRateLimit(
  adminUid: string,
  nowMs = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const key = (adminUid || 'admin').trim().slice(0, 128);
  return consumeSlidingWindowQuota(
    adminAiProbeBuckets,
    key,
    ADMIN_AI_TEST_RATE_LIMIT_MAX,
    ADMIN_AI_TEST_RATE_LIMIT_WINDOW_MS,
    nowMs
  );
}

export function checkUserProblemReportRateLimit(
  uid: string,
  nowMs = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const key = (uid || 'user').trim().slice(0, 128);
  return consumeSlidingWindowQuota(
    userProblemReportBuckets,
    key,
    PROBLEM_REPORT_RATE_LIMIT_MAX,
    PROBLEM_REPORT_RATE_LIMIT_WINDOW_MS,
    nowMs
  );
}

// --- Persistence (Admin SDK Firestore with 14-day retention + dev/test local fallback) ---

const memoryErrorGroups = new Map<string, ClientErrorGroupRecord>();
const memoryProblemReports: PersistedProblemReport[] = [];

function getLocalDiagStorePath(): string {
  const custom = (process.env.ALBA_DIAGNOSTICS_STORE_PATH || '').trim();
  if (custom) return custom;
  return path.join(os.tmpdir(), 'alba-fitness-state', 'diagnostics-store.json');
}

interface LocalDiagFileShape {
  errorGroups: Record<string, ClientErrorGroupRecord>;
  problemReports: PersistedProblemReport[];
}

function readLocalDiagStore(): LocalDiagFileShape {
  const filePath = getLocalDiagStorePath();
  try {
    if (!fs.existsSync(filePath)) return { errorGroups: {}, problemReports: [] };
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalDiagFileShape>;
    return {
      errorGroups:
        parsed && typeof parsed.errorGroups === 'object' && parsed.errorGroups !== null
          ? (parsed.errorGroups as Record<string, ClientErrorGroupRecord>)
          : {},
      problemReports: Array.isArray(parsed?.problemReports) ? parsed.problemReports : [],
    };
  } catch {
    return { errorGroups: {}, problemReports: [] };
  }
}

function writeLocalDiagStore(data: LocalDiagFileShape): void {
  const filePath = getLocalDiagStorePath();
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const tmpFile = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, filePath);
  } catch {
    // Non-blocking dev fallback
  }
}

function mergeGroupRecord(
  existing: ClientErrorGroupRecord | null,
  fingerprint: string,
  input: SanitizedClientErrorInput,
  nowMs: number
): ClientErrorGroupRecord {
  const expiresAtMs = nowMs + CLIENT_ERROR_RETENTION_MS;
  const isExpired = existing ? existing.expiresAtMs <= nowMs : true;
  const base = existing && !isExpired ? existing : null;

  const prevMovil = base?.deviceCounts?.movil ?? 0;
  const prevEscritorio = base?.deviceCounts?.escritorio ?? 0;

  return {
    fingerprint,
    errorName: input.errorName,
    message: input.message,
    stackLines: input.stackLines,
    activeTab: input.activeTab,
    appVersion: input.appVersion,
    deviceType: input.deviceType,
    memoryBucket: input.memoryBucket,
    lightModeActive: input.lightModeActive,
    count: (base?.count ?? 0) + 1,
    deviceCounts: {
      movil: prevMovil + (input.deviceType === 'movil' ? 1 : 0),
      escritorio: prevEscritorio + (input.deviceType === 'escritorio' ? 1 : 0),
    },
    lightModeCount: (base?.lightModeCount ?? 0) + (input.lightModeActive ? 1 : 0),
    firstSeenAtMs: base?.firstSeenAtMs ?? nowMs,
    lastSeenAtMs: nowMs,
    expiresAtMs,
  };
}

export async function recordClientError(
  input: SanitizedClientErrorInput,
  nowMs = Date.now()
): Promise<{ fingerprint: string; count: number; persistedToFirestore: boolean }> {
  const fingerprint = computeClientErrorFingerprint(input);
  const adminDb = getAdminFirestore();

  if (adminDb) {
    try {
      const docRef = adminDb.collection('clientErrorGroups').doc(fingerprint);
      const saved = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const existing = snap.exists ? (snap.data() as ClientErrorGroupRecord) : null;
        const next = mergeGroupRecord(existing, fingerprint, input, nowMs);
        tx.set(docRef, {
          ...next,
          expiresAt: Timestamp.fromMillis(next.expiresAtMs),
          updatedAt: Timestamp.fromMillis(nowMs),
        });
        return next;
      });
      memoryErrorGroups.set(fingerprint, saved);
      return { fingerprint, count: saved.count, persistedToFirestore: true };
    } catch {
      // Fall through to memory/local fallback in non-production
      if (process.env.NODE_ENV === 'production') {
        throw new Error('No se pudo persistir el error de cliente en Firestore.');
      }
    }
  }

  // Dev / test fallback (non-production or when Admin SDK is not configured)
  const local = readLocalDiagStore();
  const existing = memoryErrorGroups.get(fingerprint) || local.errorGroups[fingerprint] || null;
  const next = mergeGroupRecord(existing, fingerprint, input, nowMs);
  memoryErrorGroups.set(fingerprint, next);

  // Prune expired (>14d) and cap at 200 groups
  const prunedGroups: Record<string, ClientErrorGroupRecord> = {};
  const entries = Object.values({ ...local.errorGroups, [fingerprint]: next })
    .filter((g) => g && g.expiresAtMs > nowMs)
    .sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs)
    .slice(0, 200);
  for (const entry of entries) {
    prunedGroups[entry.fingerprint] = entry;
  }
  writeLocalDiagStore({
    errorGroups: prunedGroups,
    problemReports: local.problemReports.filter((r) => r.expiresAtMs > nowMs).slice(0, 100),
  });

  return { fingerprint, count: next.count, persistedToFirestore: false };
}

export async function listGroupedClientErrors(
  limitCount = 30,
  nowMs = Date.now()
): Promise<ClientErrorGroupRecord[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.round(limitCount || 30)));
  const adminDb = getAdminFirestore();

  if (adminDb) {
    try {
      const snap = await adminDb
        .collection('clientErrorGroups')
        .orderBy('lastSeenAtMs', 'desc')
        .limit(safeLimit)
        .get();
      const rows: ClientErrorGroupRecord[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Partial<ClientErrorGroupRecord>;
        if (!data || typeof data.lastSeenAtMs !== 'number') return;
        const expiresAtMs =
          typeof data.expiresAtMs === 'number'
            ? data.expiresAtMs
            : data.lastSeenAtMs + CLIENT_ERROR_RETENTION_MS;
        if (expiresAtMs <= nowMs) return;
        rows.push({
          fingerprint: data.fingerprint || docSnap.id,
          errorName: sanitizeDiagnosticText(data.errorName || 'Error', 80) || 'Error',
          message: sanitizeDiagnosticText(data.message || '', 320),
          stackLines: sanitizeStackLines(data.stackLines),
          activeTab: sanitizeActiveTab(data.activeTab),
          appVersion: sanitizeAppVersion(data.appVersion),
          deviceType: sanitizeDeviceType(data.deviceType),
          memoryBucket: sanitizeMemoryBucket(data.memoryBucket),
          lightModeActive: Boolean(data.lightModeActive),
          count: typeof data.count === 'number' && data.count > 0 ? Math.round(data.count) : 1,
          deviceCounts: {
            movil: Number(data.deviceCounts?.movil) || 0,
            escritorio: Number(data.deviceCounts?.escritorio) || 0,
          },
          lightModeCount: Number(data.lightModeCount) || 0,
          firstSeenAtMs:
            typeof data.firstSeenAtMs === 'number' ? data.firstSeenAtMs : data.lastSeenAtMs,
          lastSeenAtMs: data.lastSeenAtMs,
          expiresAtMs,
        });
      });
      return rows;
    } catch {
      // Fallback to local/memory if Admin SDK read fails in dev
    }
  }

  const local = readLocalDiagStore();
  const merged = new Map<string, ClientErrorGroupRecord>();
  for (const item of Object.values(local.errorGroups)) {
    if (item && item.expiresAtMs > nowMs) {
      merged.set(item.fingerprint, item);
    }
  }
  for (const item of memoryErrorGroups.values()) {
    if (item && item.expiresAtMs > nowMs) {
      merged.set(item.fingerprint, item);
    }
  }

  return Array.from(merged.values())
    .sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs)
    .slice(0, safeLimit);
}

export function sanitizeProblemReportPayload(
  raw: unknown,
  defaultAppVersion = '1.0.0'
): SanitizedProblemReportInput | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.consent !== true) return null;

  const note = sanitizeDiagnosticText(obj.note || '', 600);
  const activeTab = sanitizeActiveTab(obj.activeTab);
  const appVersion = sanitizeAppVersion(obj.appVersion, defaultAppVersion);
  const deviceType = sanitizeDeviceType(obj.deviceType);
  const memoryBucket = sanitizeMemoryBucket(obj.memoryBucket);
  const lightModeActive = Boolean(obj.lightModeActive);

  const rawErrors = Array.isArray(obj.recentErrors) ? obj.recentErrors.slice(0, 10) : [];
  const recentErrors: SanitizedProblemReportInput['recentErrors'] = [];
  for (const entry of rawErrors) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const message = sanitizeDiagnosticText(e.message, 240);
    if (!message) continue;
    recentErrors.push({
      errorName: sanitizeDiagnosticText(e.errorName || 'Error', 60) || 'Error',
      message,
      stackLines: sanitizeStackLines(e.stackLines),
      activeTab: sanitizeActiveTab(e.activeTab),
      occurredAt:
        typeof e.occurredAt === 'string' && !Number.isNaN(Date.parse(e.occurredAt))
          ? e.occurredAt
          : new Date().toISOString(),
    });
  }

  const rawPerf = Array.isArray(obj.recentPerf) ? obj.recentPerf.slice(0, 20) : [];
  const recentPerf: SanitizedProblemReportInput['recentPerf'] = [];
  for (const entry of rawPerf) {
    if (!entry || typeof entry !== 'object') continue;
    const p = entry as Record<string, unknown>;
    const durationMs = Number(p.durationMs);
    const budgetMs = Number(p.budgetMs);
    if (!Number.isFinite(durationMs) || durationMs < 0) continue;
    recentPerf.push({
      kind: sanitizeDiagnosticText(p.kind || 'desconocida', 40) || 'desconocida',
      label: sanitizeDiagnosticText(p.label || '', 80),
      durationMs: Math.round(durationMs * 10) / 10,
      budgetMs: Number.isFinite(budgetMs) && budgetMs >= 0 ? Math.round(budgetMs) : 0,
      withinBudget: Boolean(p.withinBudget),
      recordedAt:
        typeof p.recordedAt === 'string' && !Number.isNaN(Date.parse(p.recordedAt))
          ? p.recordedAt
          : new Date().toISOString(),
    });
  }

  return {
    consent: true,
    note,
    activeTab,
    appVersion,
    deviceType,
    memoryBucket,
    lightModeActive,
    recentErrors,
    recentPerf,
  };
}

export async function saveProblemReport(
  input: SanitizedProblemReportInput,
  nowMs = Date.now()
): Promise<{ reportId: string; persistedToFirestore: boolean }> {
  const reportId = `rep_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
  const expiresAtMs = nowMs + CLIENT_ERROR_RETENTION_MS;
  const record: PersistedProblemReport = {
    id: reportId,
    note: input.note || '',
    activeTab: input.activeTab,
    appVersion: input.appVersion,
    deviceType: input.deviceType,
    memoryBucket: input.memoryBucket,
    lightModeActive: input.lightModeActive,
    recentErrors: input.recentErrors,
    recentPerf: input.recentPerf,
    createdAtMs: nowMs,
    expiresAtMs,
  };

  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      await adminDb.collection('clientProblemReports').doc(reportId).set({
        ...record,
        createdAt: Timestamp.fromMillis(nowMs),
        expiresAt: Timestamp.fromMillis(expiresAtMs),
      });
      memoryProblemReports.unshift(record);
      if (memoryProblemReports.length > 50) memoryProblemReports.length = 50;
      return { reportId, persistedToFirestore: true };
    } catch {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('No se pudo guardar el reporte de problema en Firestore.');
      }
    }
  }

  memoryProblemReports.unshift(record);
  if (memoryProblemReports.length > 50) memoryProblemReports.length = 50;

  const local = readLocalDiagStore();
  const nextReports = [record, ...local.problemReports]
    .filter((r) => r.expiresAtMs > nowMs)
    .slice(0, 100);
  writeLocalDiagStore({
    errorGroups: local.errorGroups,
    problemReports: nextReports,
  });

  return { reportId, persistedToFirestore: false };
}

export async function listRecentProblemReports(
  limitCount = 15,
  nowMs = Date.now()
): Promise<PersistedProblemReport[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.round(limitCount || 15)));
  const adminDb = getAdminFirestore();

  if (adminDb) {
    try {
      const snap = await adminDb
        .collection('clientProblemReports')
        .orderBy('createdAtMs', 'desc')
        .limit(safeLimit)
        .get();
      const rows: PersistedProblemReport[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Partial<PersistedProblemReport>;
        if (!data || typeof data.createdAtMs !== 'number') return;
        const expiresAtMs =
          typeof data.expiresAtMs === 'number'
            ? data.expiresAtMs
            : data.createdAtMs + CLIENT_ERROR_RETENTION_MS;
        if (expiresAtMs <= nowMs) return;
        rows.push({
          id: data.id || docSnap.id,
          note: sanitizeDiagnosticText(data.note || '', 600),
          activeTab: sanitizeActiveTab(data.activeTab),
          appVersion: sanitizeAppVersion(data.appVersion),
          deviceType: sanitizeDeviceType(data.deviceType),
          memoryBucket: sanitizeMemoryBucket(data.memoryBucket),
          lightModeActive: Boolean(data.lightModeActive),
          recentErrors: Array.isArray(data.recentErrors) ? data.recentErrors.slice(0, 10) : [],
          recentPerf: Array.isArray(data.recentPerf) ? data.recentPerf.slice(0, 20) : [],
          createdAtMs: data.createdAtMs,
          expiresAtMs,
        });
      });
      return rows;
    } catch {
      // Fallback below
    }
  }

  const local = readLocalDiagStore();
  const byId = new Map<string, PersistedProblemReport>();
  for (const r of local.problemReports) {
    if (r && r.expiresAtMs > nowMs) byId.set(r.id, r);
  }
  for (const r of memoryProblemReports) {
    if (r && r.expiresAtMs > nowMs) byId.set(r.id, r);
  }
  return Array.from(byId.values())
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, safeLimit);
}

export async function checkAdminFirestoreConnection(): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs: number;
  errorCategory?: string;
  message: string;
}> {
  const adminDb = getAdminFirestore();
  if (!adminDb) {
    return {
      configured: false,
      connected: false,
      latencyMs: 0,
      errorCategory: 'not_configured',
      message: 'Admin SDK no configurado en el servidor.',
    };
  }

  const start = Date.now();
  try {
    await adminDb.collection('clientErrorGroups').limit(1).get();
    return {
      configured: true,
      connected: true,
      latencyMs: Math.max(0, Date.now() - start),
      message: 'Conexión verificada con Firestore mediante Admin SDK.',
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err || '');
    const lower = raw.toLowerCase();
    const errorCategory = lower.includes('permission')
      ? 'permission_denied'
      : lower.includes('deadline') || lower.includes('timeout')
      ? 'timeout'
      : lower.includes('unavailable') || lower.includes('network')
      ? 'network'
      : 'firestore_error';
    return {
      configured: true,
      connected: false,
      latencyMs: Math.max(0, Date.now() - start),
      errorCategory,
      message:
        errorCategory === 'permission_denied'
          ? 'Permiso denegado al consultar Firestore con Admin SDK.'
          : errorCategory === 'timeout'
          ? 'Tiempo de espera agotado al conectar con Firestore.'
          : 'No se pudo completar la consulta de prueba contra Firestore.',
    };
  }
}

export function resetDiagnosticsStoreForTests(): void {
  ipClientErrorBuckets.clear();
  adminAiProbeBuckets.clear();
  userProblemReportBuckets.clear();
  memoryErrorGroups.clear();
  memoryProblemReports.length = 0;
  const filePath = getLocalDiagStorePath();
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup errors in tests
  }
}
