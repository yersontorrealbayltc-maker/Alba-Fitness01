// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import {
  clearPerfRecords,
  createAiPerfTracker,
  finishPerfMark,
  getPerfRecords,
  markAppBootStart,
  markPerfStart,
  MAX_PERF_RECORDS,
  measurePerfSync,
  parseServerTimingHeader,
  PERF_BUDGETS_MS,
  recordAppOpenComplete,
  recordPerfSample,
  resetPerfStateForTests,
  summarizePerfRecords,
} from './perf';

const perfChunksMock = vi.fn();

vi.mock('../services/platformEvolutionService', () => ({
  fetchAdminPerfChunks: () => perfChunksMock(),
}));

import { AdminPerfDiagnosticsModal } from '../components/AdminPerfDiagnosticsModal';

describe('Prompt 2A — src/utils/perf.ts y pantalla oculta de diagnóstico admin', () => {
  beforeEach(() => {
    resetPerfStateForTests();
    perfChunksMock.mockReset();
  });

  it('respeta presupuestos oficiales, limita el historial a 50 registros y calcula p50/p95', () => {
    expect(PERF_BUDGETS_MS.app_open).toBe(3000);
    expect(PERF_BUDGETS_MS.tab_switch).toBe(300);
    expect(PERF_BUDGETS_MS.local_calc).toBe(200);
    expect(PERF_BUDGETS_MS.ai_first_token).toBe(4000);

    for (let i = 1; i <= 65; i += 1) {
      recordPerfSample('tab_switch', i * 10, { label: `Tab ${i}` });
    }

    const records = getPerfRecords();
    expect(records).toHaveLength(MAX_PERF_RECORDS);
    expect(records[0].label).toBe('Tab 16');
    expect(records[records.length - 1].label).toBe('Tab 65');

    const summary = summarizePerfRecords(records).find((s) => s.kind === 'tab_switch');
    expect(summary).toBeDefined();
    expect(summary!.count).toBe(50);
    expect(summary!.p50Ms).toBeGreaterThanOrEqual(350);
    expect(summary!.p95Ms).toBeGreaterThanOrEqual(600);
    expect(summary!.overBudgetCount).toBeGreaterThan(0);

    clearPerfRecords();
    expect(getPerfRecords()).toHaveLength(0);
  });

  it('mide apertura de app, biblioteca, serie síncrona y flujo IA (primer texto + total + Server-Timing)', () => {
    markAppBootStart();
    const bootRec = recordAppOpenComplete({ tab: 'home' });
    expect(bootRec?.kind).toBe('app_open');
    expect(recordAppOpenComplete()).toBeNull();

    markPerfStart('library_open');
    const libRec = finishPerfMark('library_open', 'library_open', {
      label: 'Abrir biblioteca',
    });
    expect(libRec?.kind).toBe('library_open');

    const value = measurePerfSync('workout_set_log', 'Registrar serie', () => 42);
    expect(value).toBe(42);

    const parsedTiming = parseServerTimingHeader(
      'cuota;dur=8.4;desc="Cuota IA", contexto;dur=3.1, fuentes;dur=420.5, web;dur=0, modelo;dur=1650.2, total;dur=2082.2'
    );
    expect(parsedTiming).toEqual({
      cuota: 8.4,
      contexto: 3.1,
      fuentes: 420.5,
      web: 0,
      modelo: 1650.2,
      total: 2082.2,
    });

    const aiTracker = createAiPerfTracker('/api/ai/coach-chat-stream');
    aiTracker.attachServerTiming('cuota;dur=5.2, modelo;dur=1200.0, total;dur=1210.5');
    const first = aiTracker.markFirstText({ meta: { mode: 'stream' } });
    const total = aiTracker.finish({ meta: { ok: true } });

    expect(first?.kind).toBe('ai_first_token');
    expect(total?.kind).toBe('ai_total');
    expect(total?.serverTiming?.modelo).toBe(1200);
  });

  it('oculta por completo la pantalla de diagnóstico para usuarios no admin y muestra tiempos + chunks para admin', async () => {
    recordPerfSample('ai_first_token', 1850, {
      label: '/api/ai/coach-chat-stream · primer texto',
      serverTiming: { cuota: 10, contexto: 5, fuentes: 300, web: 0, modelo: 1500, total: 1815 },
    });

    const { rerender } = render(
      <AdminPerfDiagnosticsModal isOpen={true} isAdmin={false} onClose={() => {}} />
    );
    expect(screen.queryByTestId('admin-perf-diagnostics-modal')).toBeNull();
    expect(perfChunksMock).not.toHaveBeenCalled();

    perfChunksMock.mockResolvedValueOnce({
      available: true,
      generatedAt: '2026-12-13T16:00:00.000Z',
      totalJsBytes: 1_500_000,
      totalJsGzipBytes: 420_000,
      totalCssBytes: 120_000,
      totalCssGzipBytes: 22_000,
      jsCount: 2,
      cssCount: 1,
      chunks: [
        { file: 'assets/three-vendor-abc.js', kind: 'js', rawBytes: 600_000, gzipBytes: 160_000 },
        { file: 'assets/index-xyz.js', kind: 'js', rawBytes: 400_000, gzipBytes: 110_000 },
      ],
    });

    rerender(<AdminPerfDiagnosticsModal isOpen={true} isAdmin={true} onClose={() => {}} />);

    expect(screen.getByTestId('admin-perf-diagnostics-modal')).toBeTruthy();
    expect(screen.getByText(/\/api\/ai\/coach-chat-stream · primer texto/)).toBeTruthy();
    expect(screen.getByText(/Server-Timing:/)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText(/assets\/three-vendor-abc\.js/)).toBeTruthy();
    });
  });

  it('registra training_open (Abrir Entrenamiento) y lo incluye en el resumen de presupuestos', () => {
    expect(PERF_BUDGETS_MS.training_open).toBe(300);

    markPerfStart('training_open');
    const trainingRec = finishPerfMark('training_open', 'training_open', {
      label: 'Abrir Entrenamiento',
      meta: { routinesCount: 4 },
    });

    expect(trainingRec).not.toBeNull();
    expect(trainingRec?.kind).toBe('training_open');
    expect(trainingRec?.label).toBe('Abrir Entrenamiento');
    expect(trainingRec?.budgetMs).toBe(300);

    const summary = summarizePerfRecords().find((s) => s.kind === 'training_open');
    expect(summary).toBeDefined();
    expect(summary?.label).toBe('Abrir Entrenamiento');
    expect(summary?.count).toBe(1);
  });

  it('genera cabecera W3C Server-Timing con contexto, fuentes, modelo y total y la interpreta en cliente', async () => {
    const { createServerTimingTracker } = await import('../../server/gemini/serverTiming');
    const tracker = createServerTimingTracker();
    tracker.set('contexto', 4.2, 'Contexto');
    tracker.set('fuentes', 18.5, 'Fuentes cientificas');
    tracker.set('modelo', 640.3, 'Modelo Gemini');

    const headers: Record<string, string> = {};
    const fakeRes = {
      headersSent: false,
      setHeader(name: string, value: string) {
        headers[name] = value;
      },
    } as unknown as Parameters<typeof tracker.applyHeader>[0];

    const headerValue = tracker.applyHeader(fakeRes, true);
    expect(headers['Server-Timing']).toBe(headerValue);

    const parsed = parseServerTimingHeader(headerValue);
    expect(parsed.contexto).toBe(4.2);
    expect(parsed.fuentes).toBe(18.5);
    expect(parsed.modelo).toBe(640.3);
    expect(typeof parsed.total).toBe('number');
    expect(parsed.total).toBeGreaterThanOrEqual(0);
  });
});
