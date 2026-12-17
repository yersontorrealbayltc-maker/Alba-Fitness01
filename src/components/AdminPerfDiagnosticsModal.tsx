import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bug,
  Camera,
  CheckCircle2,
  Database,
  Package,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import {
  fetchAdminPerfChunks,
  type AdminPerfChunksPayload,
} from '../services/platformEvolutionService';
import {
  fetchAdminDiagnosticsOverview,
  fetchPublicHealthStatus,
  getAppVersion,
  runAdminDiagnosticsAiProbe,
  runAdminDiagnosticsFirestoreCheck,
  type AdminAiTestResult,
  type AdminDiagnosticsOverviewPayload,
  type FirestoreCheckResult,
  type HealthBooleanStatus,
} from '../utils/clientErrorReporter';
import {
  clearPerfRecords,
  getPerfRecords,
  MAX_PERF_RECORDS,
  PERF_BUDGETS_MS,
  subscribePerfRecords,
  summarizePerfRecords,
  type PerfRecord,
} from '../utils/perf';

interface AdminPerfDiagnosticsModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  onClose: () => void;
}

const FOOD_CAUSE_LABELS: Record<string, string> = {
  timeout: 'Tiempo agotado',
  cuota: 'Cuota',
  json_invalido: 'JSON inválido',
  vacio: 'Vacío',
  bloqueado: 'Bloqueado',
  red: 'Red',
};

const AI_ERROR_CATEGORY_LABELS: Record<string, string> = {
  not_configured: 'Clave no configurada',
  invalid_key: 'Clave inválida',
  quota_exhausted: 'Cuota agotada',
  timeout: 'Tiempo agotado',
  network: 'Error de red',
  model_not_found: 'Modelo no disponible',
  blocked: 'Respuesta bloqueada',
  rate_limit: 'Límite de uso alcanzado',
  unknown: 'Error desconocido',
};

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} kB`;
}

function formatMs(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${ms.toFixed(1)} ms`;
}

function formatTimestamp(ms: number): string {
  try {
    return new Date(ms).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export const AdminPerfDiagnosticsModal: React.FC<AdminPerfDiagnosticsModalProps> = ({
  isOpen,
  isAdmin,
  onClose,
}) => {
  const [records, setRecords] = useState<PerfRecord[]>(() => getPerfRecords());
  const [chunkData, setChunkData] = useState<AdminPerfChunksPayload | null>(null);
  const [loadingChunks, setLoadingChunks] = useState(false);
  const [chunkError, setChunkError] = useState('');

  const [overview, setOverview] = useState<AdminDiagnosticsOverviewPayload | null>(null);
  const [healthStatus, setHealthStatus] = useState<HealthBooleanStatus | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState('');

  const [aiProbeBusy, setAiProbeBusy] = useState(false);
  const [aiProbeResult, setAiProbeResult] = useState<AdminAiTestResult | null>(null);
  const [aiProbeError, setAiProbeError] = useState('');

  const [firestoreCheckBusy, setFirestoreCheckBusy] = useState(false);
  const [firestoreCheck, setFirestoreCheck] = useState<FirestoreCheckResult | null>(null);

  const [expandedFingerprint, setExpandedFingerprint] = useState<string | null>(null);

  const loadChunks = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingChunks(true);
    setChunkError('');
    try {
      const data = await fetchAdminPerfChunks();
      setChunkData(data);
    } catch (err) {
      setChunkError(
        err instanceof Error ? err.message : 'No se pudo cargar el peso de los chunks del build.'
      );
    } finally {
      setLoadingChunks(false);
    }
  }, [isAdmin]);

  const loadDiagnosticsOverview = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingOverview(true);
    setOverviewError('');
    try {
      const [healthRes, overviewRes] = await Promise.allSettled([
        fetchPublicHealthStatus(),
        fetchAdminDiagnosticsOverview(),
      ]);
      if (healthRes.status === 'fulfilled') {
        setHealthStatus(healthRes.value);
      }
      if (overviewRes.status === 'fulfilled') {
        setOverview(overviewRes.value);
        setHealthStatus(overviewRes.value.health);
        setFirestoreCheck(overviewRes.value.firestoreCheck);
      } else {
        setOverviewError(
          overviewRes.reason instanceof Error
            ? overviewRes.reason.message
            : 'No se pudo cargar el resumen de diagnóstico desde el servidor.'
        );
      }
    } catch (err) {
      setOverviewError(
        err instanceof Error ? err.message : 'No se pudo cargar el diagnóstico administrativo.'
      );
    } finally {
      setLoadingOverview(false);
    }
  }, [isAdmin]);

  const handleRunAiProbe = useCallback(async () => {
    if (!isAdmin || aiProbeBusy) return;
    setAiProbeBusy(true);
    setAiProbeError('');
    try {
      const res = await runAdminDiagnosticsAiProbe();
      setAiProbeResult(res);
    } catch (err) {
      setAiProbeError(
        err instanceof Error ? err.message : 'No se pudo ejecutar la prueba de IA.'
      );
    } finally {
      setAiProbeBusy(false);
    }
  }, [isAdmin, aiProbeBusy]);

  const handleCheckFirestore = useCallback(async () => {
    if (!isAdmin || firestoreCheckBusy) return;
    setFirestoreCheckBusy(true);
    try {
      const res = await runAdminDiagnosticsFirestoreCheck();
      setFirestoreCheck(res);
    } catch (err) {
      setFirestoreCheck({
        configured: Boolean(healthStatus?.adminSdkConfigured),
        connected: false,
        latencyMs: 0,
        errorCategory: 'error',
        message: err instanceof Error ? err.message : 'No se pudo comprobar Firestore.',
      });
    } finally {
      setFirestoreCheckBusy(false);
    }
  }, [isAdmin, firestoreCheckBusy, healthStatus?.adminSdkConfigured]);

  useEffect(() => {
    if (!isOpen || !isAdmin) return;
    setRecords(getPerfRecords());
    const unsub = subscribePerfRecords(() => {
      setRecords(getPerfRecords());
    });
    void loadChunks();
    void loadDiagnosticsOverview();
    return unsub;
  }, [isOpen, isAdmin, loadChunks, loadDiagnosticsOverview]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const summaries = useMemo(() => summarizePerfRecords(records), [records]);
  const reversedRecords = useMemo(() => [...records].reverse(), [records]);
  const jsChunks = useMemo(
    () => (chunkData?.chunks || []).filter((c) => c.kind === 'js'),
    [chunkData]
  );
  const maxChunkBytes = jsChunks[0]?.rawBytes || 1;

  if (!isOpen || !isAdmin) return null;

  const appVersion = overview?.appVersion || getAppVersion();
  const healthItems: Array<{ label: string; configured: boolean | null }> = [
    {
      label: 'Admin SDK (adminSdkConfigured)',
      configured: healthStatus ? healthStatus.adminSdkConfigured : null,
    },
    {
      label: 'Cifrado MFA (mfaEncryptionConfigured)',
      configured: healthStatus ? healthStatus.mfaEncryptionConfigured : null,
    },
    {
      label: 'Clave de Gemini',
      configured: healthStatus ? healthStatus.geminiConfigured : null,
    },
    {
      label: 'Stripe (clave secreta)',
      configured: healthStatus ? healthStatus.stripeSecretConfigured : null,
    },
    {
      label: 'Stripe (webhook)',
      configured: healthStatus ? healthStatus.stripeWebhookConfigured : null,
    },
    {
      label: 'Clave de USDA',
      configured: healthStatus ? healthStatus.usdaConfigured : null,
    },
  ];

  const groupedErrors = overview?.clientErrors || [];
  const problemReports = overview?.problemReports || [];
  const foodStats = overview?.foodScannerStats || null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Diagnóstico del sistema (solo administradores)"
      data-testid="admin-perf-diagnostics-modal"
      className="fixed inset-0 z-[95] bg-black/65 flex items-center justify-center p-2 sm:p-5"
    >
      <div className="w-full max-w-4xl max-h-[92dvh] rounded-3xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[var(--alba-hairline)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#F04E23]/15 text-[#F04E23] flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight truncate">
                  Diagnóstico del sistema · Solo Admin
                </h2>
                <span
                  data-testid="admin-diag-app-version"
                  className="px-2 py-0.5 rounded-md bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] text-xs font-mono-num font-bold"
                >
                  v{appVersion}
                </span>
              </div>
              <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
                Salud del servidor, errores agrupados, conexión IA/Firestore, escáner y rendimiento.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRecords(getPerfRecords());
                void loadChunks();
                void loadDiagnosticsOverview();
              }}
              aria-label="Actualizar diagnóstico"
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingChunks || loadingOverview ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar diagnóstico"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] inline-flex items-center justify-center hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-6">
          {overviewError && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs font-semibold text-amber-800 dark:text-amber-200"
            >
              {overviewError}
            </div>
          )}

          {/* c) Versión de la app y estado de /api/health */}
          <section className="space-y-3" data-testid="admin-diag-health-section">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold tracking-tight inline-flex items-center gap-2">
                <Server className="w-4 h-4 text-[#F04E23]" />
                Estado de servicios (/api/health)
              </h3>
              <span className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                App v{appVersion} · Solo estados booleanos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {healthItems.map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3.5 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[var(--alba-ink)] min-w-0 truncate">
                    {item.label}
                  </span>
                  {item.configured === null ? (
                    <span className={`shrink-0 ${ALBA_CLASSES.textMuted}`}>—</span>
                  ) : item.configured ? (
                    <span className="shrink-0 inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Configurada
                    </span>
                  ) : (
                    <span className="shrink-0 inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                      <XCircle className="w-3.5 h-3.5" />
                      No configurada
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* d) Botón Probar IA + e) Comprobación de Firestore */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Probar IA */}
            <div
              data-testid="admin-diag-ai-probe-section"
              className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F04E23]" />
                  <h3 className="text-sm font-bold tracking-tight">Prueba mínima de IA</h3>
                </div>
                <button
                  type="button"
                  disabled={aiProbeBusy}
                  data-testid="admin-diag-test-ai-btn"
                  onClick={() => void handleRunAiProbe()}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#F04E23] hover:bg-[#D94017] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiProbeBusy ? 'Probando...' : 'Probar IA'}</span>
                </button>
              </div>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                Envía una consulta mínima con límite de uso para medir latencia real y categoría de error.
              </p>

              {aiProbeError && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {aiProbeError}
                </p>
              )}

              {aiProbeResult && (
                <div
                  data-testid="admin-diag-ai-probe-result"
                  className={`rounded-xl border p-3 text-xs space-y-1 ${
                    aiProbeResult.connected
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                      : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                    <span>
                      {aiProbeResult.connected ? 'IA operativa' : 'Fallo en prueba de IA'}
                    </span>
                    {typeof aiProbeResult.latencyMs === 'number' && (
                      <span className="font-mono-num">{formatMs(aiProbeResult.latencyMs)}</span>
                    )}
                  </div>
                  {!aiProbeResult.connected && aiProbeResult.errorCategory && (
                    <p className="font-semibold">
                      Categoría:{' '}
                      {AI_ERROR_CATEGORY_LABELS[aiProbeResult.errorCategory] ||
                        aiProbeResult.errorCategory}
                    </p>
                  )}
                  <p>{aiProbeResult.message || aiProbeResult.error || 'Sin detalle adicional.'}</p>
                  {typeof aiProbeResult.remainingCalls === 'number' && (
                    <p className={`text-[11px] ${ALBA_CLASSES.textMuted}`}>
                      Pruebas restantes en ventana actual: {aiProbeResult.remainingCalls}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Comprobación Firestore */}
            <div
              data-testid="admin-diag-firestore-section"
              className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#F04E23]" />
                  <h3 className="text-sm font-bold tracking-tight">Conexión con Firestore</h3>
                </div>
                <button
                  type="button"
                  disabled={firestoreCheckBusy}
                  data-testid="admin-diag-check-firestore-btn"
                  onClick={() => void handleCheckFirestore()}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#F04E23]/50 disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${firestoreCheckBusy ? 'animate-spin' : ''}`} />
                  <span>{firestoreCheckBusy ? 'Comprobando...' : 'Comprobar'}</span>
                </button>
              </div>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                Verifica la lectura de diagnóstico desde el servidor usando Admin SDK.
              </p>

              {firestoreCheck ? (
                <div
                  data-testid="admin-diag-firestore-result"
                  className={`rounded-xl border p-3 text-xs space-y-1 ${
                    firestoreCheck.connected
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                    <span>
                      {firestoreCheck.connected
                        ? 'Conectado'
                        : firestoreCheck.configured
                        ? 'Sin conexión'
                        : 'Admin SDK no configurado'}
                    </span>
                    <span className="font-mono-num">{formatMs(firestoreCheck.latencyMs)}</span>
                  </div>
                  <p>{firestoreCheck.message}</p>
                </div>
              ) : (
                <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                  Sin comprobación reciente todavía.
                </p>
              )}
            </div>
          </section>

          {/* b) Últimos errores agrupados con contador */}
          <section className="space-y-3" data-testid="admin-diag-client-errors">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold tracking-tight inline-flex items-center gap-2">
                <Bug className="w-4 h-4 text-[#F04E23]" />
                Errores de cliente agrupados ({groupedErrors.length})
              </h3>
              <span className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                Retención: {overview?.retentionDays ?? 14} días · Sin datos personales
              </span>
            </div>

            {groupedErrors.length === 0 ? (
              <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 text-xs text-center">
                No hay errores de cliente registrados en los últimos 14 días.
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--alba-hairline)] divide-y divide-[var(--alba-hairline)] max-h-80 overflow-y-auto">
                {groupedErrors.map((err) => {
                  const isExpanded = expandedFingerprint === err.fingerprint;
                  return (
                    <div key={err.fingerprint} className="px-3.5 py-3 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-[#F04E23]/15 text-[#F04E23] font-mono-num font-extrabold">
                              ×{err.count}
                            </span>
                            <span className="font-bold text-[var(--alba-ink)]">{err.errorName}</span>
                            <span className={`px-2 py-0.5 rounded-md bg-[var(--alba-surface-subtle)] ${ALBA_CLASSES.textMuted}`}>
                              {err.activeTab}
                            </span>
                            <span className={`text-[11px] font-mono-num ${ALBA_CLASSES.textMuted}`}>
                              v{err.appVersion}
                            </span>
                          </div>
                          <p className="text-[var(--alba-ink)] break-words">{err.message}</p>
                        </div>
                        <span className={`text-[11px] font-mono-num shrink-0 ${ALBA_CLASSES.textMuted}`}>
                          {formatTimestamp(err.lastSeenAtMs)}
                        </span>
                      </div>

                      <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${ALBA_CLASSES.textMuted}`}>
                        <span>
                          {err.deviceType === 'movil' ? 'Móvil' : 'Escritorio'} · Memoria {err.memoryBucket} ·{' '}
                          {err.lightModeActive ? 'Modo ligero activo' : 'Modo estándar'}
                        </span>
                        {err.stackLines.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedFingerprint(isExpanded ? null : err.fingerprint)
                            }
                            className="font-semibold text-[#F04E23] hover:underline min-h-[32px] px-1"
                          >
                            {isExpanded ? 'Ocultar traza' : `Ver traza (${err.stackLines.length})`}
                          </button>
                        )}
                      </div>

                      {isExpanded && err.stackLines.length > 0 && (
                        <pre className="mt-1 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] p-2.5 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap break-words">
                          {err.stackLines.join('\n')}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {problemReports.length > 0 && (
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--alba-ink-muted)]">
                  Reportes enviados desde Ajustes ({problemReports.length})
                </h4>
                <div className="rounded-2xl border border-[var(--alba-hairline)] divide-y divide-[var(--alba-hairline)] max-h-56 overflow-y-auto">
                  {problemReports.map((rep) => (
                    <div key={rep.id} className="px-3.5 py-2.5 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-num font-bold text-[var(--alba-ink)]">
                          {rep.id}
                        </span>
                        <span className={`text-[11px] font-mono-num ${ALBA_CLASSES.textMuted}`}>
                          {formatTimestamp(rep.createdAtMs)}
                        </span>
                      </div>
                      {rep.note && <p className="text-[var(--alba-ink)] break-words">{rep.note}</p>}
                      <p className={`text-[11px] ${ALBA_CLASSES.textMuted}`}>
                        {rep.deviceType === 'movil' ? 'Móvil' : 'Escritorio'} · Memoria {rep.memoryBucket} ·{' '}
                        {rep.recentErrors.length} errores · {rep.recentPerf.length} mediciones · v{rep.appVersion}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* f) Conteo diario de fallos del escáner de comida */}
          <section className="space-y-3" data-testid="admin-diag-food-scanner">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold tracking-tight inline-flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#F04E23]" />
                Fallos diarios del escáner de comida
              </h3>
              {foodStats && (
                <span className="text-xs font-mono-num font-semibold">
                  Hoy ({foodStats.todayKey}): <strong>{foodStats.today.total}</strong>
                </span>
              )}
            </div>

            {foodStats ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {Object.entries(foodStats.today.byCause).map(([cause, count]) => (
                    <div
                      key={cause}
                      className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-2.5 text-center"
                    >
                      <p className={`text-[11px] font-semibold truncate ${ALBA_CLASSES.textMuted}`}>
                        {FOOD_CAUSE_LABELS[cause] || cause}
                      </p>
                      <p className="text-base font-extrabold font-mono-num text-[var(--alba-ink)]">
                        {count}
                      </p>
                    </div>
                  ))}
                </div>
                {foodStats.days.length > 1 && (
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono-num">
                    {foodStats.days.map((d) => (
                      <span
                        key={d.dayKey}
                        className="px-2.5 py-1 rounded-lg border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]"
                      >
                        {d.dayKey}: <strong>{d.total}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 text-xs">
                Sin datos de fallos del escáner disponibles todavía.
              </div>
            )}
          </section>

          {/* a) Presupuestos y p50 / p95 de perf.ts */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold tracking-tight">
                Presupuestos y percentiles (perf.ts · p50 / p95)
              </h3>
              <span className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                App &lt; {PERF_BUDGETS_MS.app_open / 1000}s · Pestaña &lt; {PERF_BUDGETS_MS.tab_switch}ms · Local &lt; {PERF_BUDGETS_MS.local_calc}ms · IA ≤ {PERF_BUDGETS_MS.ai_first_token / 1000}s
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {summaries.map((item) => {
                const healthy = item.count === 0 || item.overBudgetCount === 0;
                return (
                  <div
                    key={item.kind}
                    className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{item.label}</span>
                      {item.count > 0 &&
                        (healthy ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-[#F04E23] shrink-0" />
                        ))}
                    </div>
                    <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                      Meta: {item.kind === 'ai_first_token' ? '≤' : '<'} {formatMs(item.budgetMs)} · n={item.count}
                    </p>
                    <div className="flex items-baseline justify-between text-xs font-mono-num pt-1">
                      <span>p50: {item.count > 0 ? formatMs(item.p50Ms) : '—'}</span>
                      <span>p95: {item.count > 0 ? formatMs(item.p95Ms) : '—'}</span>
                    </div>
                    {item.overBudgetCount > 0 && (
                      <p className="text-xs font-semibold text-[#F04E23]">
                        {item.overBudgetCount} fuera de meta
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Últimos 50 tiempos */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold tracking-tight">
                Últimos {reversedRecords.length} tiempos registrados (máx. {MAX_PERF_RECORDS})
              </h3>
              <button
                type="button"
                onClick={() => clearPerfRecords()}
                disabled={reversedRecords.length === 0}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpiar historial
              </button>
            </div>

            {reversedRecords.length === 0 ? (
              <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 text-xs text-center">
                Aún no hay mediciones guardadas en esta sesión. Navega por pestañas, abre la biblioteca o envía una consulta de IA para ver los tiempos aquí.
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--alba-hairline)] divide-y divide-[var(--alba-hairline)] max-h-72 overflow-y-auto">
                {reversedRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[var(--alba-ink)]">{rec.label}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold text-xs ${
                            rec.withinBudget
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[#F04E23]/15 text-[#F04E23]'
                          }`}
                        >
                          {rec.withinBudget ? 'En meta' : `Sobre meta (${formatMs(rec.budgetMs)})`}
                        </span>
                      </div>
                      {rec.serverTiming && Object.keys(rec.serverTiming).length > 0 && (
                        <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                          Server-Timing:{' '}
                          {Object.entries(rec.serverTiming)
                            .map(([k, v]) => `${k}=${v}ms`)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono-num">
                      <span className="font-bold text-[var(--alba-ink)]">
                        {formatMs(rec.durationMs)}
                      </span>
                      <span className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                        {new Date(rec.recordedAt).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Peso de los chunks del build */}
          <section className="space-y-3" data-testid="admin-perf-chunks-section">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold tracking-tight inline-flex items-center gap-2">
                <Package className="w-4 h-4 text-[#F04E23]" />
                Peso de chunks del build
              </h3>
              {chunkData?.available && (
                <span className="text-xs font-mono-num font-semibold">
                  JS total: {formatKb(chunkData.totalJsBytes)} ({formatKb(chunkData.totalJsGzipBytes)} gzip) ·{' '}
                  {chunkData.jsCount} archivos JS
                </span>
              )}
            </div>

            {chunkError && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
                {chunkError}
              </div>
            )}

            {loadingChunks && !chunkData ? (
              <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 text-xs">
                Leyendo pesos reales del build...
              </div>
            ) : chunkData && chunkData.available && jsChunks.length > 0 ? (
              <div className="rounded-2xl border border-[var(--alba-hairline)] divide-y divide-[var(--alba-hairline)] max-h-80 overflow-y-auto">
                {jsChunks.map((chunk, idx) => {
                  const pct = Math.max(4, Math.round((chunk.rawBytes / maxChunkBytes) * 100));
                  return (
                    <div key={chunk.file} className="px-3.5 py-2.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num font-semibold truncate">
                          {idx + 1}. {chunk.file}
                        </span>
                        <span className="font-mono-num shrink-0">
                          <strong>{formatKb(chunk.rawBytes)}</strong>{' '}
                          <span className={ALBA_CLASSES.textMuted}>
                            ({formatKb(chunk.gzipBytes)} gzip)
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--alba-surface-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#F04E23]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 text-xs">
                Aún no se encontró un build compilado en <code>dist/</code>. Ejecuta <code>npm run build</code> para poblar los pesos de chunks.
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
