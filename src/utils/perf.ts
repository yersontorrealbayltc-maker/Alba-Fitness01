export type PerfMetricKind =
  | 'app_open'
  | 'tab_switch'
  | 'training_open'
  | 'library_open'
  | 'workout_session_open'
  | 'workout_set_log'
  | 'local_calc'
  | 'ai_first_token'
  | 'ai_total';

export const PERF_STORAGE_KEY = 'alba_perf_timings_v1';
export const MAX_PERF_RECORDS = 50;

/**
 * Presupuestos de rendimiento (ms) definidos para Alba Fitness en móvil gama media / 4G.
 */
export const PERF_BUDGETS_MS: Record<PerfMetricKind, number> = {
  app_open: 3000,
  tab_switch: 300,
  training_open: 300,
  library_open: 300,
  workout_session_open: 300,
  workout_set_log: 200,
  local_calc: 200,
  ai_first_token: 4000,
  ai_total: 12000,
};

export const PERF_METRIC_LABELS: Record<PerfMetricKind, string> = {
  app_open: 'Abrir app',
  tab_switch: 'Cambio de pestaña',
  training_open: 'Abrir Entrenamiento',
  library_open: 'Abrir biblioteca',
  workout_session_open: 'Abrir sesión',
  workout_set_log: 'Registrar serie',
  local_calc: 'Cálculo / respuesta local',
  ai_first_token: 'IA · primer texto visible',
  ai_total: 'IA · respuesta total',
};

export interface PerfRecord {
  id: string;
  kind: PerfMetricKind;
  label: string;
  durationMs: number;
  budgetMs: number;
  withinBudget: boolean;
  recordedAt: string;
  serverTiming?: Record<string, number>;
  meta?: Record<string, string | number | boolean>;
}

export interface PerfMetricSummary {
  kind: PerfMetricKind;
  label: string;
  budgetMs: number;
  count: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  overBudgetCount: number;
}

type PerfListener = () => void;

const listeners = new Set<PerfListener>();
let memoryRecords: PerfRecord[] | null = null;
let sequenceCounter = 0;
let bootStartMs: number | null = null;
let appOpenRecorded = false;
const activeMarks = new Map<string, { startMs: number; markName: string }>();

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function roundMs(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 10) / 10;
}

function safeMark(name: string): void {
  if (typeof performance === 'undefined' || typeof performance.mark !== 'function') return;
  try {
    performance.mark(name);
  } catch {
    // Ignore unsupported environments
  }
}

function safeMeasure(measureName: string, startMark: string, endMark: string): number | null {
  if (
    typeof performance === 'undefined' ||
    typeof performance.measure !== 'function' ||
    typeof performance.getEntriesByName !== 'function'
  ) {
    return null;
  }
  try {
    performance.measure(measureName, startMark, endMark);
    const entries = performance.getEntriesByName(measureName, 'measure');
    const last = entries[entries.length - 1];
    const dur = last && Number.isFinite(last.duration) ? last.duration : null;
    performance.clearMarks?.(startMark);
    performance.clearMarks?.(endMark);
    performance.clearMeasures?.(measureName);
    return dur;
  } catch {
    return null;
  }
}

function loadRecords(): PerfRecord[] {
  if (memoryRecords) return memoryRecords;
  if (typeof window === 'undefined') {
    memoryRecords = [];
    return memoryRecords;
  }
  try {
    const raw = window.localStorage.getItem(PERF_STORAGE_KEY);
    if (!raw) {
      memoryRecords = [];
      return memoryRecords;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      memoryRecords = [];
      return memoryRecords;
    }
    memoryRecords = parsed
      .filter(
        (item): item is PerfRecord =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.kind === 'string' &&
              typeof item.durationMs === 'number' &&
              typeof item.recordedAt === 'string'
          )
      )
      .slice(-MAX_PERF_RECORDS);
    return memoryRecords;
  } catch {
    memoryRecords = [];
    return memoryRecords;
  }
}

function persistRecords(records: PerfRecord[]): void {
  memoryRecords = records.slice(-MAX_PERF_RECORDS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PERF_STORAGE_KEY, JSON.stringify(memoryRecords));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribePerfRecords(listener: PerfListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPerfRecords(): PerfRecord[] {
  return [...loadRecords()];
}

export function clearPerfRecords(): void {
  persistRecords([]);
}

export function resetPerfStateForTests(): void {
  memoryRecords = [];
  sequenceCounter = 0;
  bootStartMs = null;
  appOpenRecorded = false;
  activeMarks.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(PERF_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function recordPerfSample(
  kind: PerfMetricKind,
  durationMs: number,
  options?: {
    label?: string;
    serverTiming?: Record<string, number>;
    meta?: Record<string, string | number | boolean>;
  }
): PerfRecord {
  const safeDuration = roundMs(durationMs);
  const budgetMs = PERF_BUDGETS_MS[kind];
  sequenceCounter += 1;

  const record: PerfRecord = {
    id: `perf-${Date.now()}-${sequenceCounter}`,
    kind,
    label: options?.label || PERF_METRIC_LABELS[kind],
    durationMs: safeDuration,
    budgetMs,
    withinBudget: kind === 'ai_first_token' ? safeDuration <= budgetMs : safeDuration < budgetMs,
    recordedAt: new Date().toISOString(),
    ...(options?.serverTiming && Object.keys(options.serverTiming).length > 0
      ? { serverTiming: options.serverTiming }
      : {}),
    ...(options?.meta && Object.keys(options.meta).length > 0 ? { meta: options.meta } : {}),
  };

  const next = [...loadRecords(), record].slice(-MAX_PERF_RECORDS);
  persistRecords(next);
  return record;
}

/**
 * Parsea la cabecera HTTP Server-Timing (ej: "cuota;dur=4.2;desc=\"Cuota\", modelo;dur=1420.5")
 * a un mapa limpio { cuota: 4.2, modelo: 1420.5 }.
 */
export function parseServerTimingHeader(headerValue: string | null | undefined): Record<string, number> {
  if (!headerValue || typeof headerValue !== 'string') return {};
  const result: Record<string, number> = {};
  const parts = headerValue.split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    const segments = part.split(';').map((s) => s.trim());
    const name = segments[0];
    if (!name || !/^[a-zA-Z0-9_.-]+$/.test(name)) continue;
    const durSegment = segments.find((s) => s.toLowerCase().startsWith('dur='));
    if (!durSegment) continue;
    const parsedDur = Number(durSegment.slice(4));
    if (Number.isFinite(parsedDur) && parsedDur >= 0) {
      result[name] = roundMs(parsedDur);
    }
  }
  return result;
}

/**
 * Marca el inicio de carga de la aplicación desde src/main.tsx.
 */
export function markAppBootStart(): void {
  if (bootStartMs !== null) return;
  bootStartMs = nowMs();
  safeMark('alba:app_open:start');
}

/**
 * Registra una única vez el tiempo total hasta que la app está lista para interactuar.
 */
export function recordAppOpenComplete(meta?: Record<string, string | number | boolean>): PerfRecord | null {
  if (appOpenRecorded) return null;
  appOpenRecorded = true;
  const endMark = 'alba:app_open:end';
  safeMark(endMark);

  let durationMs = nowMs();
  if (bootStartMs !== null) {
    // Usar tiempo desde navigationStart (performance.now()) si está disponible y es >= bootStartMs,
    // para reflejar carga real de arranque; en tests jsdom usamos la diferencia desde bootStartMs.
    const measured = safeMeasure('alba:app_open', 'alba:app_open:start', endMark);
    if (typeof window !== 'undefined' && typeof performance !== 'undefined') {
      const navEntries = performance.getEntriesByType?.('navigation') as
        | Array<{ domInteractive?: number }>
        | undefined;
      if (navEntries && navEntries.length > 0 && nowMs() >= bootStartMs) {
        durationMs = nowMs();
      } else if (measured !== null) {
        durationMs = measured;
      } else {
        durationMs = Math.max(0, nowMs() - bootStartMs);
      }
    } else if (measured !== null) {
      durationMs = measured;
    }
  }

  return recordPerfSample('app_open', durationMs, {
    label: PERF_METRIC_LABELS.app_open,
    meta,
  });
}

/**
 * Marca el inicio de una acción identificada por clave (ej. abrir biblioteca antes del lazy import).
 */
export function markPerfStart(key: string): void {
  const startMs = nowMs();
  const markName = `alba:${key}:start:${++sequenceCounter}`;
  safeMark(markName);
  activeMarks.set(key, { startMs, markName });
}

/**
 * Cierra una marca iniciada previamente con markPerfStart y registra la muestra.
 */
export function finishPerfMark(
  key: string,
  kind: PerfMetricKind,
  options?: {
    label?: string;
    serverTiming?: Record<string, number>;
    meta?: Record<string, string | number | boolean>;
  }
): PerfRecord | null {
  const active = activeMarks.get(key);
  if (!active) return null;
  activeMarks.delete(key);

  const endMark = `alba:${key}:end:${++sequenceCounter}`;
  safeMark(endMark);
  const measured = safeMeasure(`alba:${key}`, active.markName, endMark);
  const fallbackDur = Math.max(0, nowMs() - active.startMs);
  return recordPerfSample(kind, measured !== null ? measured : fallbackDur, options);
}

/**
 * Inicia un cronómetro puntual con performance.mark/measure.
 */
export function startPerfTimer(kind: PerfMetricKind, label?: string) {
  const id = ++sequenceCounter;
  const startMark = `alba:${kind}:start:${id}`;
  const startMs = nowMs();
  safeMark(startMark);
  let stopped = false;

  return {
    stop(options?: {
      label?: string;
      serverTiming?: Record<string, number>;
      meta?: Record<string, string | number | boolean>;
    }): PerfRecord | null {
      if (stopped) return null;
      stopped = true;
      const endMark = `alba:${kind}:end:${id}`;
      safeMark(endMark);
      const measured = safeMeasure(`alba:${kind}:${id}`, startMark, endMark);
      const fallbackDur = Math.max(0, nowMs() - startMs);
      return recordPerfSample(kind, measured !== null ? measured : fallbackDur, {
        label: options?.label || label || PERF_METRIC_LABELS[kind],
        serverTiming: options?.serverTiming,
        meta: options?.meta,
      });
    },
  };
}

/**
 * Mide una operación síncrona local (ej. registrar serie o cálculo local).
 */
export function measurePerfSync<T>(
  kind: PerfMetricKind,
  label: string,
  fn: () => T,
  meta?: Record<string, string | number | boolean>
): T {
  const timer = startPerfTimer(kind, label);
  try {
    return fn();
  } finally {
    timer.stop({ label, meta });
  }
}

/**
 * Rastreador específico para respuestas de IA (tiempo al primer texto visible + tiempo total + Server-Timing).
 */
export function createAiPerfTracker(routeLabel: string) {
  const id = ++sequenceCounter;
  const startMark = `alba:ai:${routeLabel}:start:${id}`;
  const startMs = nowMs();
  safeMark(startMark);

  let firstTokenRecorded = false;
  let finished = false;
  let capturedServerTiming: Record<string, number> = {};

  const mergeServerTiming = (timing?: Record<string, number> | string | null) => {
    if (!timing) return;
    const parsed = typeof timing === 'string' ? parseServerTimingHeader(timing) : timing;
    capturedServerTiming = { ...capturedServerTiming, ...parsed };
  };

  return {
    attachServerTiming(timing?: Record<string, number> | string | null) {
      mergeServerTiming(timing);
    },
    markFirstText(options?: {
      serverTiming?: Record<string, number> | string | null;
      meta?: Record<string, string | number | boolean>;
    }): PerfRecord | null {
      if (firstTokenRecorded) return null;
      firstTokenRecorded = true;
      mergeServerTiming(options?.serverTiming);

      const firstMark = `alba:ai:${routeLabel}:first:${id}`;
      safeMark(firstMark);
      const measured = safeMeasure(`alba:ai:${routeLabel}:first:${id}`, startMark, firstMark);
      const dur = measured !== null ? measured : Math.max(0, nowMs() - startMs);

      return recordPerfSample('ai_first_token', dur, {
        label: `${routeLabel} · primer texto`,
        serverTiming: capturedServerTiming,
        meta: options?.meta,
      });
    },
    finish(options?: {
      serverTiming?: Record<string, number> | string | null;
      meta?: Record<string, string | number | boolean>;
      recordFirstTextIfMissing?: boolean;
    }): PerfRecord | null {
      if (finished) return null;
      finished = true;
      mergeServerTiming(options?.serverTiming);

      const endMark = `alba:ai:${routeLabel}:end:${id}`;
      safeMark(endMark);
      const dur = Math.max(0, nowMs() - startMs);

      if (!firstTokenRecorded && options?.recordFirstTextIfMissing !== false) {
        firstTokenRecorded = true;
        recordPerfSample('ai_first_token', dur, {
          label: `${routeLabel} · primer texto`,
          serverTiming: capturedServerTiming,
          meta: options?.meta,
        });
      }

      const measured = safeMeasure(`alba:ai:${routeLabel}:total:${id}`, startMark, endMark);
      return recordPerfSample('ai_total', measured !== null ? measured : dur, {
        label: `${routeLabel} · total`,
        serverTiming: capturedServerTiming,
        meta: options?.meta,
      });
    },
  };
}

export function calculatePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((percentile / 100) * sorted.length) - 1;
  const idx = Math.max(0, Math.min(sorted.length - 1, rank));
  return roundMs(sorted[idx]);
}

export function summarizePerfRecords(records: PerfRecord[] = getPerfRecords()): PerfMetricSummary[] {
  const kinds: PerfMetricKind[] = [
    'app_open',
    'tab_switch',
    'training_open',
    'library_open',
    'workout_session_open',
    'workout_set_log',
    'local_calc',
    'ai_first_token',
    'ai_total',
  ];

  return kinds.map((kind) => {
    const matching = records.filter((r) => r.kind === kind);
    const durations = matching.map((r) => r.durationMs);
    const sum = durations.reduce((acc, v) => acc + v, 0);
    return {
      kind,
      label: PERF_METRIC_LABELS[kind],
      budgetMs: PERF_BUDGETS_MS[kind],
      count: matching.length,
      avgMs: matching.length > 0 ? roundMs(sum / matching.length) : 0,
      p50Ms: calculatePercentile(durations, 50),
      p95Ms: calculatePercentile(durations, 95),
      maxMs: durations.length > 0 ? roundMs(Math.max(...durations)) : 0,
      overBudgetCount: matching.filter((r) => !r.withinBudget).length,
    };
  });
}

/**
 * Ejecuta un callback después del siguiente frame pintado para medir cambios visuales reales.
 */
export function afterNextPaint(cb: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    const timer = setTimeout(cb, 0);
    return () => clearTimeout(timer);
  }
  let cancelled = false;
  const raf1 = window.requestAnimationFrame(() => {
    if (cancelled) return;
    cb();
  });
  return () => {
    cancelled = true;
    window.cancelAnimationFrame(raf1);
  };
}
