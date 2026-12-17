// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ReportProblemModal } from '../components/ReportProblemModal';
import { AdminPerfDiagnosticsModal } from '../components/AdminPerfDiagnosticsModal';
import {
  buildClientErrorPayload,
  extractSanitizedStackLines,
  installGlobalClientErrorHandlers,
  resetClientErrorReporterForTests,
  sanitizeClientErrorText,
  setActiveClientErrorTab,
} from './clientErrorReporter';
import { clearPerfRecords, recordPerfSample } from './perf';
import {
  resetLightModePreferencesForTests,
  setLightModeSetting,
} from './lightModePreference';

vi.mock('../firebase', () => ({
  auth: {
    currentUser: {
      getIdToken: vi.fn(async () => 'test-bearer-token'),
    },
  },
}));

vi.mock('../services/platformEvolutionService', () => ({
  fetchAdminPerfChunks: vi.fn(async () => ({
    available: true,
    builtAt: '2026-04-12T10:00:00.000Z',
    totalJsBytes: 240_000,
    totalJsGzipBytes: 72_000,
    jsCount: 2,
    chunks: [
      {
        file: 'assets/index-test.js',
        kind: 'js',
        rawBytes: 180_000,
        gzipBytes: 54_000,
      },
    ],
  })),
}));

describe('Sección E — ErrorBoundary por pestaña, captura global, privacidad y UI de diagnóstico', () => {
  const originalFetch = globalThis.fetch;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetClientErrorReporterForTests();
    clearPerfRecords();
    resetLightModePreferencesForTests();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    resetClientErrorReporterForTests();
    clearPerfRecords();
    resetLightModePreferencesForTests();
    globalThis.fetch = originalFetch;
    consoleErrorSpy.mockRestore();
    vi.clearAllMocks();
  });

  it('aisla un fallo en una pestaña sin romper las demás ni perder la sesión de entrenamiento y permite reintentar solo esa pestaña', () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const CrashableProgress: React.FC<{ shouldCrash: boolean }> = ({ shouldCrash }) => {
      if (shouldCrash) {
        throw new Error('Fallo de prueba en gráfica de Progreso');
      }
      return <div data-testid="progress-healthy">Progreso funcionando</div>;
    };

    const ActiveTrainingStub: React.FC = () => {
      const [setsLogged, setSetsLogged] = useState(3);
      return (
        <div data-testid="training-alive">
          <span>Series activas: {setsLogged}</span>
          <button type="button" onClick={() => setSetsLogged((n) => n + 1)}>
            Sumar serie
          </button>
        </div>
      );
    };

    const Harness: React.FC = () => {
      const [crashProgress, setCrashProgress] = useState(true);
      return (
        <div>
          <ErrorBoundary variant="tab" tabId="training" tabName="Entrenamiento" preserveSessionHint>
            <ActiveTrainingStub />
          </ErrorBoundary>
          <ErrorBoundary
            variant="tab"
            tabId="progress"
            tabName="Progreso"
            onRetry={() => setCrashProgress(false)}
          >
            <CrashableProgress shouldCrash={crashProgress} />
          </ErrorBoundary>
        </div>
      );
    };

    render(<Harness />);

    // La pestaña Progreso muestra su fallback aislado
    expect(screen.getByTestId('tab-error-fallback-progress')).toBeTruthy();
    expect(screen.getByText('Algo falló.')).toBeTruthy();

    // La pestaña Entrenamiento sigue viva y su estado interactivo no se pierde
    expect(screen.getByTestId('training-alive').textContent).toContain('Series activas: 3');
    fireEvent.click(screen.getByText('Sumar serie'));
    expect(screen.getByTestId('training-alive').textContent).toContain('Series activas: 4');

    // Al pulsar Reintentar, solo se recupera Progreso y Entrenamiento conserva sus 4 series
    fireEvent.click(screen.getByTestId('tab-error-retry-progress'));
    expect(screen.getByTestId('progress-healthy')).toBeTruthy();
    expect(screen.getByTestId('training-alive').textContent).toContain('Series activas: 4');
  });

  it('muestra aviso de preservación de sesión cuando falla la pestaña de Entrenamiento con sesión activa', () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const BrokenTraining = () => {
      throw new Error('Error puntual de vista');
    };

    render(
      <ErrorBoundary variant="tab" tabId="training" tabName="Entrenamiento" preserveSessionHint>
        <BrokenTraining />
      </ErrorBoundary>
    );

    expect(
      screen.getByText(/Tu sesión de entrenamiento activa está guardada/i)
    ).toBeTruthy();
  });

  it('elimina correos, tokens, claves y parámetros de URL y limita la traza a 5 líneas', () => {
    const dirtyMessage =
      'Fallo para ana.perez@correo.com con Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123 en https://app.albafitness.es/perfil?token=abc123&email=ana@correo.com#sec clave AIzaSyD1234567890abcdef1234567890 sk_live_1234567890abcdef';
    const clean = sanitizeClientErrorText(dirtyMessage, 600);

    expect(clean).not.toContain('ana.perez@correo.com');
    expect(clean).not.toContain('eyJhbGciOi');
    expect(clean).not.toContain('token=abc123');
    expect(clean).not.toContain('email=ana@correo.com');
    expect(clean).not.toContain('AIzaSyD1234567890');
    expect(clean).not.toContain('sk_live_1234567890');
    expect(clean).toContain('https://app.albafitness.es/perfil');
    expect(clean).toContain('[correo-eliminado]');

    const longStack = Array.from(
      { length: 9 },
      (_, idx) =>
        `    at fn${idx} (https://app.albafitness.es/assets/index.js?session_id=xyz${idx}:10:${idx})`
    ).join('\n');
    const lines = extractSanitizedStackLines(longStack);
    expect(lines).toHaveLength(5);
    for (const line of lines) {
      expect(line).not.toContain('session_id=');
    }

    setActiveClientErrorTab('nutrition');
    setLightModeSetting('on');
    const payload = buildClientErrorPayload({
      message: dirtyMessage,
      errorName: 'TypeError',
      stack: longStack,
      source: 'manual',
    });

    expect(payload).not.toBeNull();
    expect(payload?.activeTab).toBe('nutrition');
    expect(payload?.lightModeActive).toBe(true);
    expect(payload?.stackLines).toHaveLength(5);
    expect(['movil', 'escritorio']).toContain(payload?.deviceType);
    expect(payload?.appVersion).toBeTruthy();
  });

  it('captura window.onerror y unhandledrejection enviando POST sanitizado a /api/client-errors', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        body: JSON.parse(String(init?.body || '{}')) as Record<string, unknown>,
      });
      return new Response(JSON.stringify({ ok: true, fingerprint: 'fp1', count: 1 }), {
        status: 202,
      });
    }) as unknown as typeof fetch;

    setActiveClientErrorTab('community');
    const cleanupHandlers = installGlobalClientErrorHandlers();

    const err = new TypeError('No se pudo leer perfil de usuario@demo.com');
    window.onerror?.(err.message, 'https://alba.app/main.js?token=secreto123', 12, 4, err);

    const rejectionEvent = new Event('unhandledrejection') as PromiseRejectionEvent;
    Object.defineProperty(rejectionEvent, 'reason', {
      value: new Error('Rechazo en https://alba.app/api?apikey=supersecret'),
    });
    window.dispatchEvent(rejectionEvent);

    await waitFor(() => {
      expect(calls.length).toBe(2);
    });

    expect(calls[0].url).toBe('/api/client-errors');
    expect(calls[0].body.activeTab).toBe('community');
    expect(String(calls[0].body.message)).not.toContain('usuario@demo.com');
    expect(calls[0].body.source).toBe('window.onerror');

    expect(calls[1].url).toBe('/api/client-errors');
    expect(String(calls[1].body.message)).not.toContain('apikey=supersecret');
    expect(calls[1].body.source).toBe('unhandledrejection');

    cleanupHandlers();
  });

  it('ReportProblemModal exige consentimiento explícito y envía el paquete sanitizado con nota opcional', async () => {
    const sentBodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      sentBodies.push(JSON.parse(String(init?.body || '{}')) as Record<string, unknown>);
      return new Response(JSON.stringify({ ok: true, reportId: 'rep_12345' }), { status: 201 });
    }) as unknown as typeof fetch;

    recordPerfSample('tab_switch', 42, { label: 'Pestaña → Progreso' });

    render(<ReportProblemModal isOpen={true} onClose={() => {}} />);

    const submitBtn = screen.getByTestId('report-problem-submit-btn') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    fireEvent.change(screen.getByTestId('report-problem-note-input'), {
      target: { value: 'Falló al entrar con correo test@alba.es y https://alba.app/x?token=999' },
    });
    fireEvent.click(screen.getByTestId('report-problem-consent-checkbox'));
    expect(submitBtn.disabled).toBe(false);

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByTestId('report-problem-success')).toBeTruthy();
    });

    const sentBody = sentBodies[0];
    expect(sentBody).toBeTruthy();
    expect(sentBody.consent).toBe(true);
    expect(String(sentBody.note)).not.toContain('test@alba.es');
    expect(String(sentBody.note)).not.toContain('token=999');
    expect(Array.isArray(sentBody.recentPerf)).toBe(true);
    expect((sentBody.recentPerf as unknown[]).length).toBeGreaterThan(0);
  });

  it('AdminPerfDiagnosticsModal bloquea acceso si no es admin y muestra salud, errores, Firestore, escáner y Probar IA para admin', async () => {
    const { container } = render(
      <AdminPerfDiagnosticsModal isOpen={true} isAdmin={false} onClose={() => {}} />
    );
    expect(container.firstChild).toBeNull();

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/health') {
        return new Response(
          JSON.stringify({
            ok: true,
            stripeSecretConfigured: true,
            stripeWebhookConfigured: false,
            adminSdkConfigured: true,
            adminAuthConfigured: true,
            geminiConfigured: true,
            usdaConfigured: false,
            mfaEncryptionConfigured: true,
            turnConfigured: false,
          }),
          { status: 200 }
        );
      }
      if (url.startsWith('/api/admin/diagnostics/overview')) {
        return new Response(
          JSON.stringify({
            ok: true,
            appVersion: '1.0.0',
            health: {
              ok: true,
              stripeSecretConfigured: true,
              stripeWebhookConfigured: false,
              adminSdkConfigured: true,
              adminAuthConfigured: true,
              geminiConfigured: true,
              usdaConfigured: false,
              mfaEncryptionConfigured: true,
              turnConfigured: false,
            },
            clientErrors: [
              {
                fingerprint: 'fp_abc123',
                errorName: 'TypeError',
                message: 'Error agrupado de prueba',
                stackLines: ['at Demo (https://alba.app/a.js:1:1)'],
                activeTab: 'progress',
                appVersion: '1.0.0',
                deviceType: 'movil',
                memoryBucket: '3-4GB',
                lightModeActive: true,
                count: 7,
                deviceCounts: { movil: 5, escritorio: 2 },
                lightModeCount: 4,
                firstSeenAtMs: Date.now() - 10_000,
                lastSeenAtMs: Date.now(),
                expiresAtMs: Date.now() + 86_400_000,
              },
            ],
            problemReports: [],
            foodScannerStats: {
              todayKey: '2026-04-12',
              today: {
                dayKey: '2026-04-12',
                total: 3,
                byCause: {
                  timeout: 2,
                  cuota: 0,
                  json_invalido: 1,
                  vacio: 0,
                  bloqueado: 0,
                  red: 0,
                },
                updatedAtMs: Date.now(),
              },
              days: [],
            },
            firestoreCheck: {
              configured: true,
              connected: true,
              latencyMs: 38,
              message: 'Conexión verificada con Firestore mediante Admin SDK.',
            },
            retentionDays: 14,
            checkedAt: new Date().toISOString(),
          }),
          { status: 200 }
        );
      }
      if (url === '/api/admin/diagnostics/test-ai') {
        return new Response(
          JSON.stringify({
            ok: false,
            configured: true,
            connected: false,
            latencyMs: 245,
            errorCategory: 'quota_exhausted',
            message: 'Cuota de Gemini agotada temporalmente.',
            remainingCalls: 4,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    render(<AdminPerfDiagnosticsModal isOpen={true} isAdmin={true} onClose={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('Error agrupado de prueba')).toBeTruthy();
    });

    expect(screen.getByTestId('admin-diag-app-version').textContent).toContain('v1.0.0');
    expect(screen.getByText('×7')).toBeTruthy();
    expect(screen.getAllByText('Configurada').length).toBeGreaterThan(0);
    expect(screen.getAllByText('No configurada').length).toBeGreaterThan(0);
    expect(screen.getByTestId('admin-diag-firestore-result').textContent).toContain('Conectado');
    expect(screen.getByTestId('admin-diag-food-scanner').textContent).toContain('2026-04-12');

    // Ejecutar "Probar IA" y comprobar latencia + categoría de error
    fireEvent.click(screen.getByTestId('admin-diag-test-ai-btn'));
    await waitFor(() => {
      const probe = screen.getByTestId('admin-diag-ai-probe-result');
      expect(probe.textContent).toContain('245.0 ms');
      expect(probe.textContent).toContain('Cuota agotada');
    });
  });
});
