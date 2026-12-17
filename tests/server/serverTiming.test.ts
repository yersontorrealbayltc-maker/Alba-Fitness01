import { describe, expect, it } from 'vitest';
import type { Response } from 'express';
import { createServerTimingTracker } from '../../server/gemini/serverTiming.js';

describe('Prompt 2A — ServerTimingTracker para rutas /api/ai/*', () => {
  it('mide pasos (cuota, contexto, fuentes, web, modelo, total) y emite cabecera Server-Timing válida', async () => {
    const tracker = createServerTimingTracker();

    await tracker.measure('cuota', async () => {
      await new Promise((r) => setTimeout(r, 5));
    }, 'Cuota IA');
    tracker.measureSync('contexto', () => 1 + 1, 'Contexto');
    tracker.set('fuentes', 412.6, 'Fuentes cientificas');
    tracker.set('web', 0, 'Busqueda web');
    tracker.set('modelo', 1320.4, 'Modelo Gemini');

    const headers: Record<string, string> = {};
    const fakeRes = {
      headersSent: false,
      setHeader(name: string, val: string) {
        headers[name] = val;
      },
    } as unknown as Response;

    const headerVal = tracker.applyHeader(fakeRes);

    expect(headers['Server-Timing']).toBe(headerVal);
    expect(headerVal).toContain('cuota;dur=');
    expect(headerVal).toContain('contexto;dur=');
    expect(headerVal).toContain('fuentes;dur=412.6;desc="Fuentes cientificas"');
    expect(headerVal).toContain('web;dur=0;desc="Busqueda web"');
    expect(headerVal).toContain('modelo;dur=1320.4;desc="Modelo Gemini"');
    expect(headerVal).toContain('total;dur=');

    const rec = tracker.toRecord();
    expect(rec.fuentes).toBe(412.6);
    expect(rec.web).toBe(0);
    expect(rec.modelo).toBe(1320.4);
    expect(rec.total).toBeGreaterThanOrEqual(0);
  });

  it('no intenta escribir la cabecera si headersSent ya es true', () => {
    const tracker = createServerTimingTracker();
    tracker.set('cuota', 3.5);
    let called = false;
    const fakeRes = {
      headersSent: true,
      setHeader() {
        called = true;
      },
    } as unknown as Response;

    tracker.applyHeader(fakeRes);
    expect(called).toBe(false);
  });
});
