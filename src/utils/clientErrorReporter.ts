import { APP_VERSION } from '../../shared/appVersion';
import { isEffectiveLightMode } from './lightModePreference';
import { getPerfRecords } from './perf';

async function getClientApiBearerToken(): Promise<string> {
  const { auth } = await import('../firebase');
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión para continuar.');
  }
  return user.getIdToken();
}

export type ClientDeviceType = 'movil' | 'escritorio';
export type ClientMemoryBucket = '<=2GB' | '3-4GB' | '5-8GB' | '>8GB' | 'desconocida';

export interface RecentSanitizedClientError {
  errorName: string;
  message: string;
  stackLines: string[];
  activeTab: string;
  occurredAt: string;
}

export interface ClientErrorPayload {
  message: string;
  errorName: string;
  stackLines: string[];
  activeTab: string;
  appVersion: string;
  deviceType: ClientDeviceType;
  memoryBucket: ClientMemoryBucket;
  lightModeActive: boolean;
  source: 'window.onerror' | 'unhandledrejection' | 'error_boundary' | 'manual';
}

export interface HealthBooleanStatus {
  ok: boolean;
  stripeSecretConfigured: boolean;
  stripeWebhookConfigured: boolean;
  adminSdkConfigured: boolean;
  adminAuthConfigured: boolean;
  geminiConfigured: boolean;
  usdaConfigured: boolean;
  mfaEncryptionConfigured: boolean;
  turnConfigured: boolean;
}

export interface GroupedClientErrorItem {
  fingerprint: string;
  errorName: string;
  message: string;
  stackLines: string[];
  activeTab: string;
  appVersion: string;
  deviceType: ClientDeviceType;
  memoryBucket: ClientMemoryBucket;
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

export interface AdminProblemReportItem {
  id: string;
  note: string;
  activeTab: string;
  appVersion: string;
  deviceType: ClientDeviceType;
  memoryBucket: ClientMemoryBucket;
  lightModeActive: boolean;
  recentErrors: RecentSanitizedClientError[];
  recentPerf: Array<{
    kind: string;
    label: string;
    durationMs: number;
    budgetMs: number;
    withinBudget: boolean;
    recordedAt: string;
  }>;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface FoodScannerDailyFailureStats {
  todayKey: string;
  today: {
    dayKey: string;
    total: number;
    byCause: {
      timeout: number;
      cuota: number;
      json_invalido: number;
      vacio: number;
      bloqueado: number;
      red: number;
    };
    updatedAtMs: number;
  };
  days: Array<{
    dayKey: string;
    total: number;
    byCause: {
      timeout: number;
      cuota: number;
      json_invalido: number;
      vacio: number;
      bloqueado: number;
      red: number;
    };
    updatedAtMs: number;
  }>;
}

export interface FirestoreCheckResult {
  configured: boolean;
  connected: boolean;
  latencyMs: number;
  errorCategory?: string;
  message: string;
}

export interface AdminDiagnosticsOverviewPayload {
  ok: boolean;
  appVersion: string;
  health: HealthBooleanStatus;
  clientErrors: GroupedClientErrorItem[];
  problemReports: AdminProblemReportItem[];
  foodScannerStats: FoodScannerDailyFailureStats;
  firestoreCheck: FirestoreCheckResult;
  retentionDays: number;
  checkedAt: string;
}

export interface AdminAiTestResult {
  ok: boolean;
  configured?: boolean;
  connected?: boolean;
  model?: string;
  latencyMs?: number;
  errorCategory?: string | null;
  message?: string;
  error?: string;
  remainingCalls?: number;
  retryAfterSeconds?: number;
}

const RECENT_ERRORS_STORAGE_KEY = 'alba_recent_client_errors_v1';
const MAX_RECENT_ERRORS = 15;
const DEDUPE_COOLDOWN_MS = 1200;

let currentActiveTab = 'home';
let handlersInstalled = false;
let cleanupHandlers: (() => void) | null = null;
const recentErrorsMemory: RecentSanitizedClientError[] = [];
const recentSendTimestamps = new Map<string, number>();

export function getAppVersion(): string {
  return APP_VERSION;
}

export function setActiveClientErrorTab(tab: string): void {
  const clean = (tab || '').trim().toLowerCase();
  if (clean) {
    currentActiveTab = clean;
  }
}

export function getActiveClientErrorTab(): string {
  return currentActiveTab;
}

/**
 * Strips emails, tokens/JWTs/API keys, and URL query strings/fragments before any text leaves the device.
 */
export function sanitizeClientErrorText(raw: unknown, maxLen = 320): string {
  if (typeof raw !== 'string') return '';
  let text = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim();
  if (!text) return '';

  // Remove URL query params and fragments while keeping origin + pathname
  text = text.replace(/https?:\/\/[^\s"'<>)\]]+/gi, (match) => {
    try {
      const parsed = new URL(match);
      return `${parsed.protocol}//${parsed.host}${parsed.pathname || '/'}`;
    } catch {
      const idx = match.search(/[?#]/);
      return idx >= 0 ? match.slice(0, idx) : match;
    }
  });
  text = text.replace(/(\/[a-zA-Z0-9._~/-]+)\?[^\s"'<>)\]]+/g, '$1');

  // Remove email addresses
  text = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[correo-eliminado]');

  // Remove Bearer tokens, JWTs, API keys and secret parameters
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [token-eliminado]');
  text = text.replace(
    /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}\b/g,
    '[token-eliminado]'
  );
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

export function extractSanitizedStackLines(stack?: string | null): string[] {
  if (!stack || typeof stack !== 'string') return [];
  return stack
    .split(/\r?\n/)
    .map((line) => sanitizeClientErrorText(line, 220))
    .filter((line) => line.length > 0)
    .slice(0, 5);
}

export function detectDeviceType(): ClientDeviceType {
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent || '';
    if (/Mobi|Android|iPhone|iPad|iPod/i.test(ua)) {
      return 'movil';
    }
  }
  if (typeof window !== 'undefined') {
    if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      return 'movil';
    }
    if (typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth < 768) {
      return 'movil';
    }
  }
  return 'escritorio';
}

export function detectMemoryBucket(): ClientMemoryBucket {
  if (typeof navigator === 'undefined') return 'desconocida';
  const dm = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (typeof dm !== 'number' || !Number.isFinite(dm) || dm <= 0) {
    return 'desconocida';
  }
  if (dm <= 2) return '<=2GB';
  if (dm <= 4) return '3-4GB';
  if (dm <= 8) return '5-8GB';
  return '>8GB';
}

function shouldIgnoreNoiseMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('resizeobserver loop') ||
    lower.includes('script error.') ||
    lower.includes('websocket closed without opened') ||
    lower.includes('vite/client')
  );
}

function persistRecentErrorLocally(entry: RecentSanitizedClientError): void {
  recentErrorsMemory.unshift(entry);
  if (recentErrorsMemory.length > MAX_RECENT_ERRORS) {
    recentErrorsMemory.length = MAX_RECENT_ERRORS;
  }
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(
        RECENT_ERRORS_STORAGE_KEY,
        JSON.stringify(recentErrorsMemory)
      );
    } catch {
      // Ignore storage restrictions
    }
  }
}

export function getRecentSanitizedClientErrors(): RecentSanitizedClientError[] {
  if (recentErrorsMemory.length > 0) {
    return [...recentErrorsMemory];
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(RECENT_ERRORS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.slice(0, MAX_RECENT_ERRORS) as RecentSanitizedClientError[];
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return [];
}

export function buildClientErrorPayload(input: {
  error?: unknown;
  message?: string;
  errorName?: string;
  stack?: string;
  activeTab?: string;
  source: ClientErrorPayload['source'];
}): ClientErrorPayload | null {
  const errObj = input.error instanceof Error ? input.error : null;
  const rawMessage =
    input.message ||
    errObj?.message ||
    (typeof input.error === 'string' ? input.error : '') ||
    'Error inesperado en la aplicación';
  const message = sanitizeClientErrorText(rawMessage, 320);
  if (!message || shouldIgnoreNoiseMessage(message)) {
    return null;
  }

  const errorName =
    sanitizeClientErrorText(input.errorName || errObj?.name || 'Error', 80) || 'Error';
  const stackLines = extractSanitizedStackLines(input.stack || errObj?.stack || '');

  return {
    message,
    errorName,
    stackLines,
    activeTab: (input.activeTab || currentActiveTab || 'desconocida').trim().toLowerCase(),
    appVersion: APP_VERSION,
    deviceType: detectDeviceType(),
    memoryBucket: detectMemoryBucket(),
    lightModeActive: isEffectiveLightMode(),
    source: input.source,
  };
}

export async function reportClientError(input: {
  error?: unknown;
  message?: string;
  errorName?: string;
  stack?: string;
  activeTab?: string;
  source: ClientErrorPayload['source'];
}): Promise<boolean> {
  const payload = buildClientErrorPayload(input);
  if (!payload) return false;

  const dedupeKey = `${payload.errorName}|${payload.message}|${payload.activeTab}`;
  const now = Date.now();
  const lastSent = recentSendTimestamps.get(dedupeKey) ?? 0;
  if (now - lastSent < DEDUPE_COOLDOWN_MS) {
    return false;
  }
  recentSendTimestamps.set(dedupeKey, now);
  if (recentSendTimestamps.size > 100) {
    recentSendTimestamps.clear();
  }

  persistRecentErrorLocally({
    errorName: payload.errorName,
    message: payload.message,
    stackLines: payload.stackLines,
    activeTab: payload.activeTab,
    occurredAt: new Date(now).toISOString(),
  });

  if (typeof fetch !== 'function') return false;

  let serialized = JSON.stringify(payload);
  if (serialized.length > 3900) {
    const trimmedPayload: ClientErrorPayload = {
      ...payload,
      message: payload.message.slice(0, 200),
      stackLines: payload.stackLines.slice(0, 5).map((line) => line.slice(0, 140)),
    };
    serialized = JSON.stringify(trimmedPayload);
  }

  try {
    await fetch('/api/client-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: serialized,
      keepalive: true,
    });
    return true;
  } catch {
    return false;
  }
}

export function installGlobalClientErrorHandlers(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (handlersInstalled && cleanupHandlers) {
    return cleanupHandlers;
  }
  handlersInstalled = true;

  const previousOnError = window.onerror;
  window.onerror = (message, source, lineno, colno, error) => {
    const fallbackStack =
      !error?.stack && source
        ? `${sanitizeClientErrorText(String(source), 200)}:${lineno ?? 0}:${colno ?? 0}`
        : undefined;
    void reportClientError({
      error,
      message: typeof message === 'string' ? message : error?.message,
      errorName: error?.name || 'WindowError',
      stack: error?.stack || fallbackStack,
      source: 'window.onerror',
    });
    if (typeof previousOnError === 'function') {
      return previousOnError(message, source, lineno, colno, error);
    }
    return false;
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event?.reason;
    const err = reason instanceof Error ? reason : null;
    const msg =
      err?.message ||
      (typeof reason === 'string'
        ? reason
        : reason && typeof reason === 'object' && 'message' in reason
        ? String((reason as { message?: unknown }).message || '')
        : 'Promesa rechazada sin controlar');
    void reportClientError({
      error: err ?? reason,
      message: msg,
      errorName: err?.name || 'UnhandledRejection',
      stack: err?.stack,
      source: 'unhandledrejection',
    });
  };

  window.addEventListener('unhandledrejection', onUnhandledRejection);

  cleanupHandlers = () => {
    window.onerror = previousOnError;
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
    handlersInstalled = false;
    cleanupHandlers = null;
  };
  return cleanupHandlers;
}

export function resetClientErrorReporterForTests(): void {
  cleanupHandlers?.();
  handlersInstalled = false;
  cleanupHandlers = null;
  currentActiveTab = 'home';
  recentErrorsMemory.length = 0;
  recentSendTimestamps.clear();
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(RECENT_ERRORS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function buildSanitizedProblemReportPackage(note: string) {
  const perfRecords = getPerfRecords()
    .slice(-20)
    .map((rec) => ({
      kind: rec.kind,
      label: sanitizeClientErrorText(rec.label, 80),
      durationMs: rec.durationMs,
      budgetMs: rec.budgetMs,
      withinBudget: rec.withinBudget,
      recordedAt: rec.recordedAt,
    }));

  return {
    consent: true as const,
    note: sanitizeClientErrorText(note, 600),
    activeTab: currentActiveTab,
    appVersion: APP_VERSION,
    deviceType: detectDeviceType(),
    memoryBucket: detectMemoryBucket(),
    lightModeActive: isEffectiveLightMode(),
    recentErrors: getRecentSanitizedClientErrors().slice(0, 10),
    recentPerf: perfRecords,
  };
}

export async function submitSanitizedProblemReport(note: string): Promise<{ reportId: string }> {
  const token = await getClientApiBearerToken();
  const payload = buildSanitizedProblemReportPackage(note);
  const res = await fetch('/api/client-problem-reports', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { ok?: boolean; reportId?: string; error?: string };
  if (!res.ok || !data.ok || !data.reportId) {
    throw new Error(data.error || 'No se pudo enviar el reporte en este momento.');
  }
  return { reportId: data.reportId };
}

export async function fetchPublicHealthStatus(): Promise<HealthBooleanStatus> {
  const res = await fetch('/api/health');
  const data = (await res.json()) as Partial<HealthBooleanStatus>;
  return {
    ok: Boolean(data.ok),
    stripeSecretConfigured: Boolean(data.stripeSecretConfigured),
    stripeWebhookConfigured: Boolean(data.stripeWebhookConfigured),
    adminSdkConfigured: Boolean(data.adminSdkConfigured),
    adminAuthConfigured: Boolean(data.adminAuthConfigured),
    geminiConfigured: Boolean(data.geminiConfigured),
    usdaConfigured: Boolean(data.usdaConfigured),
    mfaEncryptionConfigured: Boolean(data.mfaEncryptionConfigured),
    turnConfigured: Boolean(data.turnConfigured),
  };
}

export async function fetchAdminDiagnosticsOverview(): Promise<AdminDiagnosticsOverviewPayload> {
  const token = await getClientApiBearerToken();
  const res = await fetch('/api/admin/diagnostics/overview?limit=30&days=7', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await res.json()) as AdminDiagnosticsOverviewPayload & { error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'No se pudo cargar el diagnóstico administrativo.');
  }
  return data;
}

export async function runAdminDiagnosticsAiProbe(): Promise<AdminAiTestResult> {
  const token = await getClientApiBearerToken();
  const res = await fetch('/api/admin/diagnostics/test-ai', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });
  const data = (await res.json()) as AdminAiTestResult;
  if (res.status === 429) {
    return {
      ok: false,
      connected: false,
      errorCategory: 'rate_limit',
      error: data.error || 'Límite de pruebas de IA alcanzado. Intenta en unos minutos.',
      retryAfterSeconds: data.retryAfterSeconds,
    };
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error(data.error || 'Solo el administrador autorizado puede probar la IA.');
  }
  return data;
}

export async function runAdminDiagnosticsFirestoreCheck(): Promise<FirestoreCheckResult> {
  const token = await getClientApiBearerToken();
  const res = await fetch('/api/admin/diagnostics/check-firestore', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });
  const data = (await res.json()) as FirestoreCheckResult & { error?: string };
  if (res.status === 401 || res.status === 403) {
    throw new Error(data.error || 'Solo el administrador autorizado puede comprobar Firestore.');
  }
  return {
    configured: Boolean(data.configured),
    connected: Boolean(data.connected),
    latencyMs: Number(data.latencyMs) || 0,
    errorCategory: data.errorCategory,
    message: data.message || data.error || 'Comprobación finalizada.',
  };
}
