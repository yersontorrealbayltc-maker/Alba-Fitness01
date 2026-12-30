import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAlbaApp } from '../../server.js';
import {
  CLIENT_ERROR_MAX_BYTES,
  CLIENT_ERROR_RATE_LIMIT_MAX,
  CLIENT_ERROR_RETENTION_MS,
  listGroupedClientErrors,
  resetDiagnosticsStoreForTests,
} from '../../server/diagnosticsStore.js';
import { ADMIN_EMAIL } from '../../server/stripeWebhook.js';

interface TestServerHandle {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startTestServer(
  options?: Parameters<typeof createAlbaApp>[0]
): Promise<TestServerHandle> {
  const adminSessionStamp = 1760000000;
  const verifiedAtMs = Date.now() - 1_000;
  const app = await createAlbaApp({
    skipFrontendMiddleware: true,
    mfaStoreOverride: {
      get: async (uid: string) => {
        if (uid === 'admin-uid-1') {
          return {
            userId: 'admin-uid-1',
            enabled: true,
            totpEnabled: true,
            totpCipherB64: 'dGVzdA==',
            totpIvB64: 'dGVzdA==',
            totpTagB64: 'dGVzdA==',
            biometricEnabled: false,
            requireOnSensitiveActions: true,
            lastVerifiedAtMs: verifiedAtMs,
            lastVerifiedSessionStamp: adminSessionStamp,
            updatedAtMs: verifiedAtMs,
          };
        }
        return null;
      },
      set: async () => {},
      delete: async () => {},
    },
    verifyBearerTokenOverride: async (token: string) => {
      if (token === 'admin-token') {
        return {
          uid: 'admin-uid-1',
          email: ADMIN_EMAIL,
          emailVerified: true,
          authTimeSec: adminSessionStamp,
          verifiedVia: 'admin_sdk',
        };
      }
      if (token === 'member-token') {
        return {
          uid: 'member-uid-1',
          email: 'miembro@albafitness.es',
          emailVerified: true,
          authTimeSec: adminSessionStamp,
          verifiedVia: 'admin_sdk',
        };
      }
      throw new Error('Token inválido.');
    },
    ...options,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('No se pudo obtener el puerto temporal de prueba.');
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

describe('Sección E — Endpoints de salud booleana, errores de cliente, reportes y diagnóstico admin', () => {
  const testStorePath = path.join(
    os.tmpdir(),
    `alba-sec-e-test-${process.pid}-${Date.now()}.json`
  );
  const originalEnv = { ...process.env };
  const activeServers: TestServerHandle[] = [];

  beforeEach(() => {
    process.env.ALBA_DIAGNOSTICS_STORE_PATH = testStorePath;
    resetDiagnosticsStoreForTests();
  });

  afterEach(async () => {
    while (activeServers.length > 0) {
      const srv = activeServers.pop();
      if (srv) await srv.close();
    }
    resetDiagnosticsStoreForTests();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env.ALBA_DIAGNOSTICS_STORE_PATH = testStorePath;
    resetDiagnosticsStoreForTests();
    process.env = { ...originalEnv };
  });

  it('GET /api/health devuelve estrictamente solo booleanos y nunca expone valores de secretos', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyFakeSecretValueForHealthCheck123456789';
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake_secret_value_for_health_check_12345';
    process.env.USDA_FDC_API_KEY = 'usda_secret_value_9999';
    process.env.MFA_ENCRYPTION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    const srv = await startTestServer();
    activeServers.push(srv);

    const res = await fetch(`${srv.baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const rawText = await res.text();
    const json = JSON.parse(rawText) as Record<string, unknown>;

    expect(Object.keys(json).length).toBeGreaterThanOrEqual(8);
    for (const [key, value] of Object.entries(json)) {
      expect(typeof value, `El campo /api/health.${key} debe ser booleano`).toBe('boolean');
    }

    expect(json.ok).toBe(true);
    expect(json.geminiConfigured).toBe(true);
    expect(json.stripeSecretConfigured).toBe(true);
    expect(json.usdaConfigured).toBe(true);
    expect(json.mfaEncryptionConfigured).toBe(true);

    // Ningún secreto real puede aparecer en el cuerpo
    expect(rawText).not.toContain('AIzaSyFakeSecret');
    expect(rawText).not.toContain('sk_test_fake_secret');
    expect(rawText).not.toContain('usda_secret_value');
    expect(rawText).not.toContain('0123456789abcdef');
  });

  it('POST /api/client-errors elimina PII (correos, tokens, parámetros URL), agrupa por huella con contador y aplica retención de 14 días', async () => {
    const srv = await startTestServer();
    activeServers.push(srv);

    const payload = {
      errorName: 'TypeError',
      message:
        'Error para juan@ejemplo.com Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1aWQiOiI1In0.sig999 en https://alba.fitness/app?token=abc&user=juan clave AIzaSyA12345678901234567890',
      stackLines: [
        'at view1 (https://alba.fitness/a.js?auth_token=xyz:10:2)',
        'at view2 (https://alba.fitness/b.js?email=juan@ejemplo.com:20:3)',
        'at view3 (https://alba.fitness/c.js:30:4)',
        'at view4 (https://alba.fitness/d.js:40:5)',
        'at view5 (https://alba.fitness/e.js:50:6)',
        'at view6 (https://alba.fitness/f.js:60:7)',
      ],
      activeTab: 'progress',
      appVersion: '1.0.0',
      deviceType: 'movil',
      memoryBucket: '3-4GB',
      lightModeActive: true,
    };

    const r1 = await fetch(`${srv.baseUrl}/api/client-errors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.10',
      },
      body: JSON.stringify(payload),
    });
    expect(r1.status).toBe(202);
    const b1 = (await r1.json()) as { ok: boolean; fingerprint: string; count: number };
    expect(b1.ok).toBe(true);
    expect(b1.count).toBe(1);

    // Segundo envío idéntico: misma huella, contador sube a 2 (sin duplicar documento)
    const r2 = await fetch(`${srv.baseUrl}/api/client-errors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.10',
      },
      body: JSON.stringify(payload),
    });
    expect(r2.status).toBe(202);
    const b2 = (await r2.json()) as { ok: boolean; fingerprint: string; count: number };
    expect(b2.fingerprint).toBe(b1.fingerprint);
    expect(b2.count).toBe(2);

    const groups = await listGroupedClientErrors(10);
    expect(groups).toHaveLength(1);
    const saved = groups[0];
    expect(saved.count).toBe(2);
    expect(saved.stackLines).toHaveLength(5);
    expect(saved.message).not.toContain('juan@ejemplo.com');
    expect(saved.message).not.toContain('eyJhbGciOi');
    expect(saved.message).not.toContain('token=abc');
    expect(saved.message).not.toContain('AIzaSyA1234567890');
    expect(saved.stackLines[0]).not.toContain('auth_token=xyz');
    expect(saved.stackLines[1]).not.toContain('juan@ejemplo.com');
    expect(saved.expiresAtMs - saved.lastSeenAtMs).toBe(CLIENT_ERROR_RETENTION_MS);
  });

  it('POST /api/client-errors rechaza payloads mayores a 4 KB (413) y limita a 20 peticiones por minuto por IP (429)', async () => {
    const srv = await startTestServer();
    activeServers.push(srv);

    const oversized = JSON.stringify({
      errorName: 'Error',
      message: 'x'.repeat(CLIENT_ERROR_MAX_BYTES + 256),
      activeTab: 'home',
    });

    const tooBigRes = await fetch(`${srv.baseUrl}/api/client-errors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.7',
      },
      body: oversized,
    });
    expect(tooBigRes.status).toBe(413);

    // 20 peticiones válidas desde la misma IP pasan (202)
    for (let i = 0; i < CLIENT_ERROR_RATE_LIMIT_MAX; i += 1) {
      const res = await fetch(`${srv.baseUrl}/api/client-errors`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.25',
        },
        body: JSON.stringify({
          errorName: 'Error',
          message: `Error controlado ${i}`,
          activeTab: 'training',
        }),
      });
      expect(res.status).toBe(202);
    }

    // La petición #21 desde la misma IP recibe 429 con Retry-After
    const blocked = await fetch(`${srv.baseUrl}/api/client-errors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.25',
      },
      body: JSON.stringify({
        errorName: 'Error',
        message: 'Error 21 bloqueado',
        activeTab: 'training',
      }),
    });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('los endpoints de diagnóstico solo permiten acceso al administrador (401/403/200) y Probar IA aplica límite de tasa', async () => {
    const srv = await startTestServer({
      verifyGeminiConnectionOverride: async () => ({
        configured: true,
        connected: false,
        model: 'gemini-2.5-flash',
        modelSwitched: false,
        fallbackEnabled: false,
        latencyMs: 132,
        errorCategory: 'timeout',
        message: 'Tiempo de espera agotado al contactar Gemini.',
      }),
    });
    activeServers.push(srv);

    // Sin token -> 401
    expect((await fetch(`${srv.baseUrl}/api/admin/diagnostics/overview`)).status).toBe(401);
    expect(
      (await fetch(`${srv.baseUrl}/api/admin/diagnostics/test-ai`, { method: 'POST' })).status
    ).toBe(401);
    expect(
      (await fetch(`${srv.baseUrl}/api/admin/diagnostics/check-firestore`, { method: 'POST' }))
        .status
    ).toBe(401);

    // Usuario normal -> 403
    const memberHeaders = { Authorization: 'Bearer member-token' };
    expect(
      (await fetch(`${srv.baseUrl}/api/admin/diagnostics/overview`, { headers: memberHeaders }))
        .status
    ).toBe(403);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/admin/diagnostics/test-ai`, {
          method: 'POST',
          headers: memberHeaders,
        })
      ).status
    ).toBe(403);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/admin/diagnostics/check-firestore`, {
          method: 'POST',
          headers: memberHeaders,
        })
      ).status
    ).toBe(403);

    // Admin -> 200 en overview, firestore y test-ai (con rate limit)
    const adminHeaders = { Authorization: 'Bearer admin-token' };
    const overviewRes = await fetch(`${srv.baseUrl}/api/admin/diagnostics/overview`, {
      headers: adminHeaders,
    });
    expect(overviewRes.status).toBe(200);
    const overviewBody = (await overviewRes.json()) as {
      ok: boolean;
      appVersion: string;
      health: Record<string, unknown>;
      clientErrors: unknown[];
      foodScannerStats: { todayKey: string; today: { total: number } };
      firestoreCheck: { configured: boolean; connected: boolean };
    };
    expect(overviewBody.ok).toBe(true);
    expect(overviewBody.appVersion).toBeTruthy();
    expect(Object.values(overviewBody.health).every((v) => typeof v === 'boolean')).toBe(true);
    expect(overviewBody.foodScannerStats.todayKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof overviewBody.firestoreCheck.connected).toBe('boolean');

    const fsRes = await fetch(`${srv.baseUrl}/api/admin/diagnostics/check-firestore`, {
      method: 'POST',
      headers: adminHeaders,
    });
    expect(fsRes.status).toBe(200);

    // 5 pruebas de IA pasan y reportan latencia + errorCategory; la 6ª recibe 429
    for (let i = 0; i < 5; i += 1) {
      const aiRes = await fetch(`${srv.baseUrl}/api/admin/diagnostics/test-ai`, {
        method: 'POST',
        headers: adminHeaders,
      });
      expect(aiRes.status).toBe(200);
      const aiBody = (await aiRes.json()) as {
        connected: boolean;
        latencyMs: number;
        errorCategory: string;
      };
      expect(aiBody.connected).toBe(false);
      expect(aiBody.latencyMs).toBe(132);
      expect(aiBody.errorCategory).toBe('timeout');
    }

    const aiRateLimited = await fetch(`${srv.baseUrl}/api/admin/diagnostics/test-ai`, {
      method: 'POST',
      headers: adminHeaders,
    });
    expect(aiRateLimited.status).toBe(429);
  });

  it('POST /api/client-problem-reports exige autenticación y consentimiento explícito, limpia PII y aparece en el diagnóstico admin', async () => {
    const srv = await startTestServer();
    activeServers.push(srv);

    // Sin auth -> 401
    const unauth = await fetch(`${srv.baseUrl}/api/client-problem-reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consent: true, note: 'Hola' }),
    });
    expect(unauth.status).toBe(401);

    // Sin consentimiento -> 400
    const noConsent = await fetch(`${srv.baseUrl}/api/client-problem-reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer member-token',
      },
      body: JSON.stringify({ consent: false, note: 'Sin consentimiento' }),
    });
    expect(noConsent.status).toBe(400);

    // Con consentimiento -> 201 y sanitizado
    const created = await fetch(`${srv.baseUrl}/api/client-problem-reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer member-token',
      },
      body: JSON.stringify({
        consent: true,
        note: 'Contacto soporte@miembro.com en https://alba.fitness/nutricion?token=secreto',
        activeTab: 'nutrition',
        appVersion: '1.0.0',
        deviceType: 'movil',
        memoryBucket: '5-8GB',
        lightModeActive: false,
        recentErrors: [
          {
            errorName: 'Error',
            message: 'Error con correo privado@demo.com',
            stackLines: ['at Nutricion (https://alba.fitness/n.js?apikey=123:1:1)'],
            activeTab: 'nutrition',
            occurredAt: new Date().toISOString(),
          },
        ],
        recentPerf: [
          {
            kind: 'tab_switch',
            label: 'Pestaña → Nutrición',
            durationMs: 65,
            budgetMs: 250,
            withinBudget: true,
            recordedAt: new Date().toISOString(),
          },
        ],
      }),
    });
    expect(created.status).toBe(201);
    const createdJson = (await created.json()) as { ok: boolean; reportId: string };
    expect(createdJson.ok).toBe(true);
    expect(createdJson.reportId).toMatch(/^rep_/);

    // Verificar en overview del admin que no contiene PII
    const overviewRes = await fetch(`${srv.baseUrl}/api/admin/diagnostics/overview`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    const overview = (await overviewRes.json()) as {
      problemReports: Array<{ id: string; note: string; recentErrors: Array<{ message: string }> }>;
    };
    const found = overview.problemReports.find((r) => r.id === createdJson.reportId);
    expect(found).toBeTruthy();
    expect(found?.note).not.toContain('soporte@miembro.com');
    expect(found?.note).not.toContain('token=secreto');
    expect(found?.recentErrors[0]?.message).not.toContain('privado@demo.com');
  });
});
