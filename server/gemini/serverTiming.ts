import { performance } from 'node:perf_hooks';
import type { Response } from 'express';

export interface ServerTimingEntry {
  name: string;
  durationMs: number;
  description?: string;
}

function roundMs(ms: number): number {
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return Math.round(ms * 10) / 10;
}

function sanitizeToken(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 40) || 'step';
}

function sanitizeDesc(raw: string): string {
  return raw.replace(/["\\\r\n]/g, '').slice(0, 60);
}

/**
 * Rastreador ligero de pasos de servidor para generar cabeceras W3C `Server-Timing`
 * en todas las rutas `/api/ai/*` (cuota, contexto, fuentes, web, modelo, total).
 */
export class ServerTimingTracker {
  private readonly startedAt = performance.now();
  private readonly active = new Map<string, { startedAt: number; description?: string }>();
  private readonly entries = new Map<string, ServerTimingEntry>();

  start(name: string, description?: string): void {
    const key = sanitizeToken(name);
    this.active.set(key, { startedAt: performance.now(), description });
  }

  end(name: string, description?: string): number {
    const key = sanitizeToken(name);
    const pending = this.active.get(key);
    if (!pending) return 0;
    this.active.delete(key);
    const elapsed = roundMs(performance.now() - pending.startedAt);
    const existing = this.entries.get(key);
    this.entries.set(key, {
      name: key,
      durationMs: roundMs((existing?.durationMs || 0) + elapsed),
      description: description || pending.description || existing?.description,
    });
    return elapsed;
  }

  set(name: string, durationMs: number, description?: string): void {
    const key = sanitizeToken(name);
    this.entries.set(key, {
      name: key,
      durationMs: roundMs(durationMs),
      description,
    });
  }

  async measure<T>(name: string, fn: () => Promise<T>, description?: string): Promise<T> {
    this.start(name, description);
    try {
      return await fn();
    } finally {
      this.end(name, description);
    }
  }

  measureSync<T>(name: string, fn: () => T, description?: string): T {
    this.start(name, description);
    try {
      return fn();
    } finally {
      this.end(name, description);
    }
  }

  elapsedTotalMs(): number {
    return roundMs(performance.now() - this.startedAt);
  }

  toEntries(includeTotal = true): ServerTimingEntry[] {
    const list = Array.from(this.entries.values());
    if (includeTotal) {
      const hasTotal = list.some((e) => e.name === 'total');
      if (!hasTotal) {
        list.push({
          name: 'total',
          durationMs: this.elapsedTotalMs(),
          description: 'Total',
        });
      }
    }
    return list;
  }

  toRecord(includeTotal = true): Record<string, number> {
    const out: Record<string, number> = {};
    for (const entry of this.toEntries(includeTotal)) {
      out[entry.name] = entry.durationMs;
    }
    return out;
  }

  toHeaderValue(includeTotal = true): string {
    return this.toEntries(includeTotal)
      .map((entry) => {
        const base = `${entry.name};dur=${entry.durationMs}`;
        return entry.description ? `${base};desc="${sanitizeDesc(entry.description)}"` : base;
      })
      .join(', ');
  }

  applyHeader(res: Response, includeTotal = true): string {
    const value = this.toHeaderValue(includeTotal);
    if (!res.headersSent && value) {
      res.setHeader('Server-Timing', value);
    }
    return value;
  }
}

export function createServerTimingTracker(): ServerTimingTracker {
  return new ServerTimingTracker();
}
