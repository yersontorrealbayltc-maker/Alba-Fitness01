import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createAlbaApp } from '../../server.js';
import type { AccountServiceAdapter } from '../../server/accountService.js';
import type {
  AdminOperationsAdapter,
  AdminStaffRecord,
  AdminTargetUserSnapshot,
} from '../../server/adminOperationsService.js';
import {
  computeTotpCodeServer,
  type MfaStoreAdapter,
  type PersistedUserMfaRecord,
} from '../../server/mfaService.js';
import { ADMIN_EMAIL, QR_GENERATOR_OWNER_EMAILS, type GymPass } from '../../src/types.js';

interface TestServerHandle {
  baseUrl: string;
  close: () => Promise<void>;
}

const SESSION_A = 1760000100;
const SESSION_B = 1760000900;

function createInMemoryMfaStore(
  initial: Record<string, PersistedUserMfaRecord> = {}
): {
  store: MfaStoreAdapter;
  records: Map<string, PersistedUserMfaRecord>;
} {
  const records = new Map<string, PersistedUserMfaRecord>(Object.entries(initial));
  const store: MfaStoreAdapter = {
    get: async (uid) => {
      const r = records.get(uid);
      return r ? structuredClone(r) : null;
    },
    set: async (uid, rec) => {
      records.set(uid, structuredClone(rec));
    },
    delete: async (uid) => {
      records.delete(uid);
    },
    runTransaction: async (fn) =>
      fn({
        get: async (uid) => {
          const r = records.get(uid);
          return r ? structuredClone(r) : null;
        },
        set: async (uid, rec) => {
          records.set(uid, structuredClone(rec));
        },
        delete: async (uid) => {
          records.delete(uid);
        },
      }),
  };
  return { store, records };
}

function createInMemoryAdapters() {
  const staffByEmail = new Map<string, AdminStaffRecord>([
    [
      'qr-only@albafitness.es',
      {
        email: 'qr-only@albafitness.es',
        label: 'Recepción QR',
        active: true,
        gymId: 'alba-central',
        permissions: {
          canManageMembers: false,
          canAssignRoutines: false,
          canScanQr: true,
          canGenerateQr: true,
          canManageBilling: false,
        },
        expiresAtMs: null,
        status: 'active',
        grantedByEmail: ADMIN_EMAIL,
      },
    ],
    [
      'members-only@albafitness.es',
      {
        email: 'members-only@albafitness.es',
        label: 'Gestor Membresías',
        active: true,
        gymId: 'alba-central',
        permissions: {
          canManageMembers: true,
          canAssignRoutines: false,
          canScanQr: false,
          canGenerateQr: false,
          canManageBilling: false,
        },
        expiresAtMs: null,
        status: 'active',
        grantedByEmail: ADMIN_EMAIL,
      },
    ],
    [
      'revoked-staff@albafitness.es',
      {
        email: 'revoked-staff@albafitness.es',
        label: 'Staff Revocado',
        active: true,
        gymId: 'alba-central',
        permissions: {
          canManageMembers: true,
          canAssignRoutines: false,
          canScanQr: true,
          canGenerateQr: true,
          canManageBilling: false,
        },
        expiresAtMs: null,
        status: 'revoked',
        grantedByEmail: ADMIN_EMAIL,
      },
    ],
    [
      'expired-staff@albafitness.es',
      {
        email: 'expired-staff@albafitness.es',
        label: 'Staff Expirado',
        active: true,
        gymId: 'alba-central',
        permissions: {
          canManageMembers: true,
          canAssignRoutines: false,
          canScanQr: true,
          canGenerateQr: true,
          canManageBilling: false,
        },
        expiresAtMs: Date.now() - 60_000,
        status: 'active',
        grantedByEmail: ADMIN_EMAIL,
      },
    ],
  ]);

  const users = new Map<string, AdminTargetUserSnapshot>([
    [
      'owner-uid',
      {
        uid: 'owner-uid',
        email: ADMIN_EMAIL,
        displayName: 'Propietario',
        role: 'admin',
        membershipTier: 'elite',
        proStatus: 'none',
        proExpiresAtMs: null,
      },
    ],
    [
      'staff-members-uid',
      {
        uid: 'staff-members-uid',
        email: 'members-only@albafitness.es',
        displayName: 'Gestor Membresías',
        role: 'user',
        membershipTier: 'promedio',
        proStatus: 'none',
        proExpiresAtMs: null,
      },
    ],
    [
      'member-uid',
      {
        uid: 'member-uid',
        email: 'atleta@albafitness.es',
        displayName: 'Atleta Demo',
        role: 'user',
        membershipTier: 'promedio',
        proStatus: 'none',
        proExpiresAtMs: null,
      },
    ],
  ]);

  const passes = new Map<string, GymPass>([
    [
      'ALBA-VALID-SINGLE-001',
      {
        code: 'ALBA-VALID-SINGLE-001',
        label: 'Pase Único',
        active: true,
        gymId: 'alba-central',
        singleUse: true,
        status: 'disponible',
        expiresAt: Date.now() + 3_600_000,
        createdBy: ADMIN_EMAIL,
      },
    ],
    [
      'ALBA-REVOKED-PASS-002',
      {
        code: 'ALBA-REVOKED-PASS-002',
        label: 'Pase Revocado',
        active: false,
        gymId: 'alba-central',
        singleUse: true,
        status: 'revocado',
        expiresAt: Date.now() + 3_600_000,
        createdBy: ADMIN_EMAIL,
      },
    ],
    [
      'ALBA-EXPIRED-PASS-003',
      {
        code: 'ALBA-EXPIRED-PASS-003',
        label: 'Pase Expirado',
        active: false,
        gymId: 'alba-central',
        singleUse: true,
        status: 'revocado',
        expiresAt: Date.now() - 60_000,
        createdBy: ADMIN_EMAIL,
      },
    ],
    [
      'ALBA-USED-PASS-004',
      {
        code: 'ALBA-USED-PASS-004',
        label: 'Pase Utilizado',
        active: false,
        gymId: 'alba-central',
        singleUse: true,
        status: 'utilizado',
        expiresAt: Date.now() + 3_600_000,
        createdBy: ADMIN_EMAIL,
      },
    ],
  ]);

  const adminOpsAdapter: AdminOperationsAdapter = {
    getStaffByEmail: async (emailLower) => staffByEmail.get(emailLower) || null,
    getUserById: async (uid) => users.get(uid) || null,
    listProUsers: async () => Array.from(users.values()).filter((u) => u.membershipTier === 'pro'),
    applyMemberTierChange: async ({ targetUid, membershipTier, proStatus, proExpiresAtMs }) => {
      const existing = users.get(targetUid);
      if (existing) {
        users.set(targetUid, { ...existing, membershipTier, proStatus, proExpiresAtMs });
      }
    },
    saveMonetizationSettings: async () => {},
    listGymPasses: async () => Array.from(passes.values()),
    createGymPass: async (pass) => {
      passes.set(pass.code, {
        ...pass,
        expiresAt: pass.expiresAtMs,
      });
    },
    getGymPassByCode: async (code) => passes.get(code) || null,
    toggleGymPass: async ({ code, active, status }) => {
      const existing = passes.get(code);
      if (existing) {
        passes.set(code, { ...existing, active, status });
      }
    },
    upsertStaffMember: async () => {},
    updateStaffActive: async () => true,
    deleteStaffMember: async () => {},
    saveGymEntity: async () => {},
    createCoachInvite: async () => {},
    getCoachInvite: async () => null,
    revokeCoachInvite: async () => {},
    assignCoachAthlete: async () => {},
    revokeCoachAthlete: async () => {},
    createCreatorLedgerEntry: async () => {},
    listLegacyPayoutRequests: async () => [],
    getLegacyPayoutRequest: async () => null,
    updateLegacyPayoutRequest: async () => {},
    recordAuditLog: async () => {},
    listAuditLogs: async () => [],
  };

  const accountAdapter: AccountServiceAdapter = {
    readExportData: async () => null,
    deleteAccountDataAndAuth: async () => ({
      deletedFirestoreCollections: true,
      deletedAuthUser: true,
    }),
    redeemQrPass: async ({ uid, passCode, nowMs }) => {
      const pass = passes.get(passCode);
      if (!pass) {
        throw new Error('NOT_FOUND: Este código QR no pertenece a Alba Fitness.');
      }
      if (pass.status === 'utilizado') {
        throw new Error('CONFLICT: Este QR de acceso único ya fue canjeado anteriormente.');
      }
      if (pass.status === 'revocado' || !pass.active) {
        throw new Error('INVALID_PASS: Este código QR fue desactivado o revocado.');
      }
      const expMs = typeof pass.expiresAt === 'number' ? pass.expiresAt : null;
      if (expMs !== null && nowMs > expMs) {
        throw new Error('INVALID_PASS: Este código QR ha expirado.');
      }
      if (pass.singleUse) {
        passes.set(passCode, { ...pass, active: false, status: 'utilizado', usedBy: uid });
      }
      return { passCode, gymId: pass.gymId || 'alba-central', membershipTier: 'elite' };
    },
    requestProMembership: async ({ reference }) => ({
      proStatus: 'pending',
      proReference: reference,
    }),
    cancelMembership: async () => ({
      membershipTier: 'promedio',
      subscriptionStatus: 'canceled',
      keptPeriodEnd: false,
    }),
  };

  return { adminOpsAdapter, accountAdapter, users, passes };
}

describe('Auditoría Adversarial — MFA, Autorización Administrativa y QR Elite', () => {
  const activeServers: TestServerHandle[] = [];

  afterEach(async () => {
    while (activeServers.length > 0) {
      const handle = activeServers.pop();
      if (handle) await handle.close();
    }
  });

  async function bootAdversarialServer(mfaStore: MfaStoreAdapter) {
    const { adminOpsAdapter, accountAdapter, users, passes } = createInMemoryAdapters();
    const secondaryQrOwnerEmail = QR_GENERATOR_OWNER_EMAILS[1];

    const app = await createAlbaApp({
      skipFrontendMiddleware: true,
      mfaStoreOverride: mfaStore,
      adminOpsAdapterOverride: adminOpsAdapter,
      accountAdapterOverride: accountAdapter,
      verifyBearerTokenOverride: async (token: string) => {
        switch (token) {
          case 'owner-token-verified-session':
            return {
              uid: 'owner-uid',
              email: ADMIN_EMAIL,
              emailVerified: true,
              authTimeSec: SESSION_A,
              verifiedVia: 'admin_sdk',
            };
          case 'owner-token-stolen-session':
            return {
              uid: 'owner-uid',
              email: ADMIN_EMAIL,
              emailVerified: true,
              authTimeSec: SESSION_B,
              verifiedVia: 'admin_sdk',
            };
          case 'secondary-qr-owner-token':
            return {
              uid: 'qr-owner-2-uid',
              email: secondaryQrOwnerEmail,
              emailVerified: true,
              authTimeSec: SESSION_A,
              verifiedVia: 'admin_sdk',
            };
          case 'staff-qr-only-token':
            return {
              uid: 'staff-qr-uid',
              email: 'qr-only@albafitness.es',
              emailVerified: true,
              authTimeSec: SESSION_A,
              verifiedVia: 'admin_sdk',
            };
          case 'staff-members-only-token':
            return {
              uid: 'staff-members-uid',
              email: 'members-only@albafitness.es',
              emailVerified: true,
              authTimeSec: SESSION_A,
              verifiedVia: 'admin_sdk',
            };
          case 'staff-revoked-token':
            return {
              uid: 'staff-revoked-uid',
              email: 'revoked-staff@albafitness.es',
              emailVerified: true,
              authTimeSec: SESSION_A,
              verifiedVia: 'admin_sdk',
            };
          case 'staff-expired-token':
            return {
              uid: 'staff-expired-uid',
              email: 'expired-staff@albafitness.es',
              emailVerified: true,
              authTimeSec: SESSION_A,
              verifiedVia: 'admin_sdk',
            };
          case 'member-token':
            return {
              uid: 'member-uid',
              email: 'atleta@albafitness.es',
              emailVerified: true,
              authTimeSec: SESSION_A,
              verifiedVia: 'admin_sdk',
            };
          case 'member-token-no-stamp':
            return {
              uid: 'member-uid',
              email: 'atleta@albafitness.es',
              emailVerified: true,
              verifiedVia: 'admin_sdk',
            };
          case 'member-token-session-b':
            return {
              uid: 'member-uid',
              email: 'atleta@albafitness.es',
              emailVerified: true,
              authTimeSec: SESSION_B,
              verifiedVia: 'admin_sdk',
            };
          case 'unverified-email-token':
            return {
              uid: 'unverified-uid',
              email: ADMIN_EMAIL,
              emailVerified: false,
              authTimeSec: SESSION_A,
              verifiedVia: 'admin_sdk',
            };
          default:
            throw new Error('Token inválido.');
        }
      },
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('No se pudo abrir el puerto de prueba.');
    }
    const handle: TestServerHandle = {
      baseUrl: `http://127.0.0.1:${address.port}`,
      close: () =>
        new Promise<void>((resolve, reject) => {
          server.close((err) => (err ? reject(err) : resolve()));
        }),
    };
    activeServers.push(handle);
    return { baseUrl: handle.baseUrl, users, passes };
  }

  async function reqJson(
    baseUrl: string,
    route: string,
    init: { method?: string; token?: string; body?: unknown } = {}
  ) {
    const headers: Record<string, string> = {};
    if (init.token) headers.Authorization = `Bearer ${init.token}`;
    if (init.body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${route}`, {
      method: init.method || 'GET',
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, json, headers: res.headers };
  }

  it('MFA: ninguna sesión comprometida puede desactivar, eliminar ni sobrescribir 2FA ni reutilizar códigos TOTP/recuperación', async () => {
    const { store } = createInMemoryMfaStore();
    const { baseUrl } = await bootAdversarialServer(store);

    // 1. Inscripción legítima de TOTP para member-uid en SESSION_A
    const start = await reqJson(baseUrl, '/api/security/mfa/totp/enroll/start', {
      method: 'POST',
      token: 'member-token',
      body: {},
    });
    expect(start.status).toBe(200);
    const secretBase32 = String(start.json.manualKeyFormatted || '').replace(/\s+/g, '');
    const code1 = computeTotpCodeServer(secretBase32, Math.floor(Date.now() / 30_000));

    const confirm = await reqJson(baseUrl, '/api/security/mfa/totp/enroll/confirm', {
      method: 'POST',
      token: 'member-token',
      body: { code: code1 },
    });
    expect(confirm.status).toBe(200);
    const recoveryCodes = confirm.json.recoveryCodes as string[];
    expect(Array.isArray(recoveryCodes) && recoveryCodes.length >= 4).toBe(true);

    // 2. Ataque: sesión comprometida intenta desactivar TOTP sin código TOTP ni de recuperación
    const disableNoCode = await reqJson(baseUrl, '/api/security/mfa/totp/disable', {
      method: 'POST',
      token: 'member-token',
      body: {},
    });
    expect(disableNoCode.status).toBe(403);
    expect(disableNoCode.json.code).toBe('MFA_REAUTH_REQUIRED');

    // 3. Ataque: sesión comprometida intenta DELETE /api/security/mfa sin código
    const deleteNoCode = await reqJson(baseUrl, '/api/security/mfa', {
      method: 'DELETE',
      token: 'member-token',
      body: {},
    });
    expect(deleteNoCode.status).toBe(403);
    expect(deleteNoCode.json.code).toBe('MFA_REAUTH_REQUIRED');

    // 4. Ataque: replay del mismo código TOTP ya consumido en la confirmación
    const replayTotp = await reqJson(baseUrl, '/api/security/mfa/totp/verify', {
      method: 'POST',
      token: 'member-token',
      body: { code: code1 },
    });
    expect(replayTotp.status).toBe(400);
    expect(replayTotp.json.code).toBe('MFA_CODE_REPLAYED');

    // 5. Ataque: nueva sesión (SESSION_B) intenta sobrescribir TOTP usando la ventana reciente de SESSION_A
    const hijackReplace = await reqJson(baseUrl, '/api/security/mfa/totp/enroll/start', {
      method: 'POST',
      token: 'member-token-session-b',
      body: { replaceExisting: true },
    });
    expect(hijackReplace.status).toBe(403);
    expect(hijackReplace.json.code).toBe('MFA_REAUTH_REQUIRED');

    // 6. Ataque: token sin auth_time/iat intenta secuestrar la ventana reciente de SESSION_A (fail-closed)
    const noStampHijack = await reqJson(baseUrl, '/api/security/mfa/totp/enroll/start', {
      method: 'POST',
      token: 'member-token-no-stamp',
      body: { replaceExisting: true },
    });
    expect(noStampHijack.status).toBe(403);
    expect(noStampHijack.json.code).toBe('MFA_REAUTH_REQUIRED');

    // 7. Ataque: nueva sesión (SESSION_B) intenta debilitar preferencias 2FA o desactivar biometría
    const prefAttack = await reqJson(baseUrl, '/api/security/mfa/preferences', {
      method: 'POST',
      token: 'member-token-session-b',
      body: { requireOnSensitiveActions: false },
    });
    expect(prefAttack.status).toBe(403);
    expect(prefAttack.json.code).toBe('MFA_REQUIRED');

    // 8. Ataque: reutilizar un código de recuperación de un solo uso
    const recUse1 = await reqJson(baseUrl, '/api/security/mfa/recovery/verify', {
      method: 'POST',
      token: 'member-token-session-b',
      body: { code: recoveryCodes[0] },
    });
    expect(recUse1.status).toBe(200);
    const recReplay = await reqJson(baseUrl, '/api/security/mfa/recovery/verify', {
      method: 'POST',
      token: 'member-token-session-b',
      body: { code: recoveryCodes[0] },
    });
    expect(recReplay.status).toBe(400);
    expect(recReplay.json.code).toBe('MFA_INVALID_RECOVERY');

    // 9. Ataque de fuerza bruta TOTP dispara bloqueo temporal (429)
    let hitRateLimit = false;
    for (let i = 0; i < 8; i++) {
      const brute = await reqJson(baseUrl, '/api/security/mfa/totp/verify', {
        method: 'POST',
        token: 'member-token-session-b',
        body: { code: '000000' },
      });
      if (brute.status === 429) {
        hitRateLimit = true;
        break;
      }
    }
    expect(hitRateLimit).toBe(true);
  });

  it('Autorización Administrativa y Personal Delegado: bloquea manipulación de solicitudes, sesiones sin 2FA y abuso de permisos', async () => {
    const now = Date.now();
    const { store } = createInMemoryMfaStore({
      'owner-uid': {
        userId: 'owner-uid',
        enabled: true,
        totpEnabled: true,
        totpCipherB64: 'dGVzdA==',
        totpIvB64: 'dGVzdA==',
        totpTagB64: 'dGVzdA==',
        biometricEnabled: false,
        requireOnSensitiveActions: false, // Incluso si se intenta apagar, admin exige 2FA obligatoria
        lastVerifiedAtMs: now,
        lastVerifiedSessionStamp: SESSION_A,
        updatedAtMs: now,
      },
      // Staff con 2FA habilitada y requireOnSensitiveActions=false sin verificar en esta sesión
      'staff-members-uid': {
        userId: 'staff-members-uid',
        enabled: true,
        totpEnabled: true,
        totpCipherB64: 'dGVzdA==',
        totpIvB64: 'dGVzdA==',
        totpTagB64: 'dGVzdA==',
        biometricEnabled: false,
        requireOnSensitiveActions: false,
        lastVerifiedAtMs: now - 30 * 60_000, // Expirada
        lastVerifiedSessionStamp: SESSION_B, // Otra sesión
        updatedAtMs: now,
      },
      // Staff QR sin 2FA expirado en esta prueba
      'staff-qr-uid': {
        userId: 'staff-qr-uid',
        enabled: true,
        totpEnabled: true,
        totpCipherB64: 'dGVzdA==',
        totpIvB64: 'dGVzdA==',
        totpTagB64: 'dGVzdA==',
        biometricEnabled: false,
        requireOnSensitiveActions: true,
        lastVerifiedAtMs: now,
        lastVerifiedSessionStamp: SESSION_A,
        updatedAtMs: now,
      },
    });
    const { baseUrl, users } = await bootAdversarialServer(store);

    // 1. Correo no verificado (incluso con correo de admin) es bloqueado con 403
    const unverifiedAdmin = await reqJson(baseUrl, '/api/admin/audit-logs', {
      method: 'GET',
      token: 'unverified-email-token',
    });
    expect(unverifiedAdmin.status).toBe(403);

    // 2. Usuario normal enviando campos manipulados (role/isAdmin/actorEmail) no obtiene privilegios
    const forgedGrant = await reqJson(baseUrl, '/api/admin/staff/grant', {
      method: 'POST',
      token: 'member-token',
      body: {
        email: 'atleta@albafitness.es',
        role: 'admin',
        isAdmin: true,
        actorEmail: ADMIN_EMAIL,
        permissions: { canManageMembers: true, canGenerateQr: true },
      },
    });
    expect(forgedGrant.status).toBe(403);

    const forgedAudit = await reqJson(baseUrl, '/api/admin/audit-logs', {
      method: 'GET',
      token: 'member-token',
    });
    expect(forgedAudit.status).toBe(403);

    // 3. Sesión robada del propietario (SESSION_B sin 2FA reciente) bloqueada en rutas admin
    const stolenOwnerAdmin = await reqJson(baseUrl, '/api/admin/audit-logs', {
      method: 'GET',
      token: 'owner-token-stolen-session',
    });
    expect(stolenOwnerAdmin.status).toBe(403);
    expect(stolenOwnerAdmin.json.code).toBe('MFA_REQUIRED');

    // 4. Staff con 2FA habilitado pero requireOnSensitiveActions=false NO puede omitir 2FA en /api/admin/members/tier
    const staffMfaBypass = await reqJson(baseUrl, '/api/admin/members/tier', {
      method: 'POST',
      token: 'staff-members-only-token',
      body: { targetUid: 'member-uid', tier: 'pro' },
    });
    expect(staffMfaBypass.status).toBe(403);
    expect(staffMfaBypass.json.code).toBe('MFA_REQUIRED');

    // Ahora verificamos la sesión del staff de membresías para probar los límites de autorización por rol
    const rec = await store.get('staff-members-uid');
    if (rec) {
      await store.set('staff-members-uid', {
        ...rec,
        lastVerifiedAtMs: Date.now(),
        lastVerifiedSessionStamp: SESSION_A,
      });
    }

    // 5. Staff de membresías NO puede auto-ascender su propia cuenta
    const selfUpgrade = await reqJson(baseUrl, '/api/admin/members/tier', {
      method: 'POST',
      token: 'staff-members-only-token',
      body: { targetUid: 'staff-members-uid', tier: 'elite' },
    });
    expect(selfUpgrade.status).toBe(403);

    // 6. Staff de membresías NO puede modificar la cuenta del propietario
    const touchOwner = await reqJson(baseUrl, '/api/admin/members/tier', {
      method: 'POST',
      token: 'staff-members-only-token',
      body: { targetUid: 'owner-uid', mode: 'deactivate_elite' },
    });
    expect(touchOwner.status).toBe(403);
    expect(users.get('owner-uid')?.membershipTier).toBe('elite');

    // 7. Staff de membresías SIN permiso canGenerateQr NO puede generar ni listar QR Elite
    const wrongPermQr = await reqJson(baseUrl, '/api/admin/gym-passes', {
      method: 'POST',
      token: 'staff-members-only-token',
      body: { label: 'QR ilegal', singleUse: true },
    });
    expect(wrongPermQr.status).toBe(403);

    // 8. Staff solo-QR SIN canManageMembers NO puede cambiar membresías de usuarios
    const qrStaffMemberTier = await reqJson(baseUrl, '/api/admin/members/tier', {
      method: 'POST',
      token: 'staff-qr-only-token',
      body: { targetUid: 'member-uid', tier: 'elite' },
    });
    expect(qrStaffMemberTier.status).toBe(403);

    // 9. Staff revocado o expirado es rechazado en ambos endpoints
    const revokedQr = await reqJson(baseUrl, '/api/admin/gym-passes', {
      method: 'POST',
      token: 'staff-revoked-token',
      body: { label: 'QR revocado' },
    });
    expect(revokedQr.status).toBe(403);

    const expiredTier = await reqJson(baseUrl, '/api/admin/members/tier', {
      method: 'POST',
      token: 'staff-expired-token',
      body: { targetUid: 'member-uid', tier: 'pro' },
    });
    expect(expiredTier.status).toBe(403);

    // 10. Segundo correo propietario de QR SIN 2FA inscrito es bloqueado por 2FA obligatoria
    const secondaryQrOwnerNoMfa = await reqJson(baseUrl, '/api/admin/gym-passes', {
      method: 'POST',
      token: 'secondary-qr-owner-token',
      body: { label: 'QR sin 2FA' },
    });
    expect(secondaryQrOwnerNoMfa.status).toBe(403);
    expect(secondaryQrOwnerNoMfa.json.code).toBe('MFA_REQUIRED');
  });

  it('QR Elite: bloquea reutilización, pases expirados/revocados, reactivación ilegal y fuerza bruta por tasa', async () => {
    const now = Date.now();
    const { store } = createInMemoryMfaStore({
      'owner-uid': {
        userId: 'owner-uid',
        enabled: true,
        totpEnabled: true,
        totpCipherB64: 'dGVzdA==',
        totpIvB64: 'dGVzdA==',
        totpTagB64: 'dGVzdA==',
        biometricEnabled: false,
        requireOnSensitiveActions: true,
        lastVerifiedAtMs: now,
        lastVerifiedSessionStamp: SESSION_A,
        updatedAtMs: now,
      },
    });
    const { baseUrl } = await bootAdversarialServer(store);

    // 1. Usuario normal NO puede listar ni generar pases QR Elite
    const memberListQr = await reqJson(baseUrl, '/api/admin/gym-passes', {
      method: 'GET',
      token: 'member-token',
    });
    expect(memberListQr.status).toBe(403);

    const memberCreateQr = await reqJson(baseUrl, '/api/admin/gym-passes', {
      method: 'POST',
      token: 'member-token',
      body: { label: 'QR forjado' },
    });
    expect(memberCreateQr.status).toBe(403);

    // 2. No se puede reactivar un pase ya utilizado ni uno ya expirado
    const reactivateUsed = await reqJson(baseUrl, '/api/admin/gym-passes/toggle', {
      method: 'POST',
      token: 'owner-token-verified-session',
      body: { code: 'ALBA-USED-PASS-004', active: true },
    });
    expect(reactivateUsed.status).toBe(409);

    const reactivateExpired = await reqJson(baseUrl, '/api/admin/gym-passes/toggle', {
      method: 'POST',
      token: 'owner-token-verified-session',
      body: { code: 'ALBA-EXPIRED-PASS-003', active: true },
    });
    expect(reactivateExpired.status).toBe(409);

    // 3. Canje legítimo de pase único funciona la 1ª vez y falla con 409 en el 2º intento (anti-reutilización)
    const redeem1 = await reqJson(baseUrl, '/api/membership/change', {
      method: 'POST',
      token: 'member-token',
      body: { action: 'redeem_qr', qrCode: 'ALBA-VALID-SINGLE-001' },
    });
    expect(redeem1.status).toBe(200);

    const redeem2 = await reqJson(baseUrl, '/api/membership/change', {
      method: 'POST',
      token: 'member-token',
      body: { action: 'redeem_qr', qrCode: 'ALBA-VALID-SINGLE-001' },
    });
    expect(redeem2.status).toBe(409);

    // 4. Canje de pase revocado o expirado es rechazado con 400
    const redeemRevoked = await reqJson(baseUrl, '/api/membership/change', {
      method: 'POST',
      token: 'member-token',
      body: { action: 'redeem_qr', qrCode: 'ALBA-REVOKED-PASS-002' },
    });
    expect(redeemRevoked.status).toBe(400);

    const redeemExpired = await reqJson(baseUrl, '/api/membership/change', {
      method: 'POST',
      token: 'member-token',
      body: { action: 'redeem_qr', qrCode: 'ALBA-EXPIRED-PASS-003' },
    });
    expect(redeemExpired.status).toBe(400);

    // 5. Ataque de fuerza bruta de códigos QR activa el límite por tasa (429 + Retry-After)
    let rateLimited = false;
    let retryAfter = '';
    for (let i = 0; i < 8; i++) {
      const probe = await reqJson(baseUrl, '/api/membership/change', {
        method: 'POST',
        token: 'member-token',
        body: { action: 'redeem_qr', qrCode: `ALBA-BRUTE-TEST-${String(i).padStart(4, '0')}` },
      });
      if (probe.status === 429) {
        rateLimited = true;
        retryAfter = probe.headers.get('retry-after') || '';
        expect(probe.json.code).toBe('RATE_LIMITED');
        break;
      }
    }
    expect(rateLimited).toBe(true);
    expect(Number(retryAfter)).toBeGreaterThan(0);
  });

  it('Firestore Rules: verifica cierre de bypass directo para userMfaSecrets, gymPasses y staff delegado', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

    // userMfaSecrets completamente cerrado al cliente
    expect(rules).toMatch(/match \/userMfaSecrets\/\{userId\}\s*\{\s*allow read, write: if false;/);

    // gymPasses: allow get restringido a canGenerateQrPasses() y update bloqueado si ya fue utilizado
    expect(rules).toMatch(
      /match \/gymPasses\/\{passCode\}\s*\{\s*allow get: if canGenerateQrPasses\(\)/
    );
    expect(rules).toContain("existing().status != 'utilizado'");

    // Staff delegado verifica status != revoked, permiso granular canManageMembers y protege al propietario
    expect(rules).toContain("data.status != 'revoked'");
    expect(rules).toContain('function isDelegatedMemberManager()');
    expect(rules).toContain('permissions.canManageMembers == true');
    expect(rules).toContain("(!('role' in existing()) || existing().role != 'admin')");
    expect(rules).toContain(
      "(!('email' in existing()) || existing().email.lower() != 'yersontorrealbayltc@gmail.com')"
    );
  });
});
