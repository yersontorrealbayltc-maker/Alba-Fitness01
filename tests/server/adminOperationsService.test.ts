import { describe, expect, it, vi } from 'vitest';
import {
  adminAssignCoachAthleteOnServer,
  adminCreateCoachInviteOnServer,
  adminCreateGymPassOnServer,
  adminCreditCreatorLedgerOnServer,
  adminDeactivateExpiredProMembersOnServer,
  adminGrantStaffAccessOnServer,
  adminListGymPassesOnServer,
  adminMutateMemberTierOnServer,
  adminRevokeCoachAthleteOnServer,
  adminRevokeCoachInviteOnServer,
  adminRevokeStaffAccessOnServer,
  adminReviewLegacyPayoutOnServer,
  adminSaveGymEntityOnServer,
  adminSaveMonetizationSettingsOnServer,
  adminToggleGymPassOnServer,
  adminToggleStaffAccessOnServer,
  authorizeMemberManager,
  authorizeQrGenerator,
  type AdminAuditWriteInput,
  type AdminOperationsAdapter,
  type AdminStaffRecord,
  type AdminTargetUserSnapshot,
} from '../../server/adminOperationsService.js';
import {
  ADMIN_EMAIL,
  DEFAULT_GYM_ID,
  type AuditLogEntry,
  type CoachAthleteLink,
  type CoachInvite,
  type CreatorLedgerEntry,
  type CreatorPayoutRequest,
  type GymEntity,
  type GymPass,
  type MonetizationSettings,
} from '../../src/types.js';

vi.mock('../../src/firebase', () => ({
  db: {},
  handleFirestoreError: vi.fn(),
  OperationType: { CREATE: 'create', UPDATE: 'update', LIST: 'list', GET: 'get', DELETE: 'delete' },
  requireVerifiedSession: vi.fn(),
}));

import { validateStripeCheckoutUrl } from '../../src/services/gym/membershipAndAdminService.js';

function createMemoryAdminOpsAdapter(seed?: {
  users?: Record<string, AdminTargetUserSnapshot>;
  staff?: Record<string, AdminStaffRecord>;
  passes?: Record<string, GymPass>;
  invites?: Record<string, CoachInvite>;
  payouts?: Record<string, CreatorPayoutRequest>;
}) {
  const users = new Map<string, AdminTargetUserSnapshot>(Object.entries(seed?.users || {}));
  const staff = new Map<string, AdminStaffRecord>(Object.entries(seed?.staff || {}));
  const passes = new Map<string, GymPass>(Object.entries(seed?.passes || {}));
  const gyms = new Map<string, Omit<GymEntity, 'createdAt' | 'updatedAt'>>();
  const invites = new Map<string, CoachInvite>(Object.entries(seed?.invites || {}));
  const coachAthletes = new Map<string, Omit<CoachAthleteLink, 'createdAt' | 'updatedAt'>>();
  const ledger = new Map<string, Omit<CreatorLedgerEntry, 'createdAt'>>();
  const payouts = new Map<string, CreatorPayoutRequest>(Object.entries(seed?.payouts || {}));
  const audits: Array<AdminAuditWriteInput & { id: string }> = [];
  const notifications: Array<{ targetUid: string; title: string; message: string }> = [];
  let savedSettings: Omit<MonetizationSettings, 'updatedAt'> | null = null;

  const adapter: AdminOperationsAdapter = {
    getStaffByEmail: async (emailLower) => staff.get(emailLower) ?? null,
    getUserById: async (uid) => users.get(uid) ?? null,
    listProUsers: async () => Array.from(users.values()).filter((u) => u.membershipTier === 'pro'),
    applyMemberTierChange: async (params) => {
      const existing = users.get(params.targetUid);
      if (!existing) throw new Error('NOT_FOUND: user missing');
      users.set(params.targetUid, {
        ...existing,
        membershipTier: params.membershipTier,
        proStatus: params.proStatus,
        proExpiresAtMs: params.proExpiresAtMs,
      });
      if (params.notification) {
        notifications.push({
          targetUid: params.targetUid,
          title: params.notification.title,
          message: params.notification.message,
        });
      }
    },
    saveMonetizationSettings: async (settings) => {
      savedSettings = settings;
    },
    listGymPasses: async () => Array.from(passes.values()),
    createGymPass: async (pass) => {
      passes.set(pass.code, {
        code: pass.code,
        label: pass.label,
        active: pass.active,
        gymId: pass.gymId,
        singleUse: pass.singleUse,
        status: pass.status,
        createdBy: pass.createdBy,
        expiresAt: pass.expiresAtMs,
      });
    },
    getGymPassByCode: async (code) => passes.get(code) ?? null,
    toggleGymPass: async ({ code, active, status }) => {
      const cur = passes.get(code);
      if (cur) {
        passes.set(code, { ...cur, active, status });
      }
    },
    upsertStaffMember: async (rec) => {
      staff.set(rec.email, {
        email: rec.email,
        label: rec.label,
        active: rec.active,
        gymId: rec.gymId,
        permissions: rec.permissions,
        expiresAtMs: rec.expiresAtMs,
        status: rec.status,
        grantedByEmail: rec.grantedByEmail,
      });
    },
    updateStaffActive: async ({ email, active, status }) => {
      const cur = staff.get(email);
      if (!cur) return false;
      staff.set(email, { ...cur, active, status });
      return true;
    },
    deleteStaffMember: async (email) => {
      staff.delete(email);
    },
    saveGymEntity: async (gym) => {
      gyms.set(gym.id, gym);
    },
    createCoachInvite: async (inv) => {
      invites.set(inv.code, {
        code: inv.code,
        email: inv.email,
        label: inv.label,
        gymId: inv.gymId,
        status: inv.status,
        invitedByEmail: inv.invitedByEmail,
        expiresAt: inv.expiresAtMs,
      });
    },
    getCoachInvite: async (code) => invites.get(code) ?? null,
    revokeCoachInvite: async (code) => {
      const cur = invites.get(code);
      if (cur) invites.set(code, { ...cur, status: 'revoked' });
    },
    assignCoachAthlete: async (link) => {
      coachAthletes.set(link.athleteUid, link);
    },
    revokeCoachAthlete: async (athleteUid) => {
      coachAthletes.delete(athleteUid);
    },
    createCreatorLedgerEntry: async (entry) => {
      ledger.set(entry.id, entry);
    },
    listLegacyPayoutRequests: async () => Array.from(payouts.values()),
    getLegacyPayoutRequest: async (requestId) => payouts.get(requestId) ?? null,
    updateLegacyPayoutRequest: async ({ requestId, status, adminNote }) => {
      const cur = payouts.get(requestId);
      if (cur) payouts.set(requestId, { ...cur, status, adminNote });
    },
    recordAuditLog: async (entry) => {
      audits.push({ ...entry, id: `aud-${audits.length + 1}` });
    },
    listAuditLogs: async (): Promise<AuditLogEntry[]> =>
      audits.map((a) => ({
        id: a.id,
        actorUid: a.actorUid,
        actorEmail: a.actorEmail,
        actorRole: a.actorRole,
        action: a.action,
        targetCollection: a.targetCollection,
        targetId: a.targetId,
        summary: a.summary,
      })),
  };

  return {
    adapter,
    users,
    staff,
    passes,
    gyms,
    invites,
    coachAthletes,
    ledger,
    payouts,
    audits,
    notifications,
    getSavedSettings: () => savedSettings,
  };
}

describe('validateStripeCheckoutUrl', () => {
  it('acepta URLs HTTPS de checkout.stripe.com o subdominios .stripe.com y rechaza hosts inseguros', () => {
    expect(validateStripeCheckoutUrl('https://checkout.stripe.com/c/pay/cs_test_123')).toBe(
      'https://checkout.stripe.com/c/pay/cs_test_123'
    );
    expect(validateStripeCheckoutUrl('https://billing.stripe.com/p/session/abc')).toBe(
      'https://billing.stripe.com/p/session/abc'
    );

    expect(() => validateStripeCheckoutUrl('')).toThrow();
    expect(() => validateStripeCheckoutUrl('http://checkout.stripe.com/c/pay/cs_123')).toThrow();
    expect(() => validateStripeCheckoutUrl('https://user:pass@checkout.stripe.com/c/pay')).toThrow();
    expect(() => validateStripeCheckoutUrl('https://checkout.stripe.com.evil.com/pay')).toThrow();
    expect(() => validateStripeCheckoutUrl('https://evil.com/stripe')).toThrow();
  });
});

describe('adminOperationsService', () => {
  const adminActor = { uid: 'uid_admin', email: ADMIN_EMAIL };
  const nowMs = 1_800_000_000_000;

  it('autoriza al propietario y al personal delegado vigente con permiso canManageMembers', async () => {
    const { adapter } = createMemoryAdminOpsAdapter({
      staff: {
        'staff@albafitness.com': {
          email: 'staff@albafitness.com',
          label: 'Recepción',
          active: true,
          gymId: DEFAULT_GYM_ID,
          permissions: {
            canManageMembers: true,
            canAssignRoutines: true,
            canScanQr: true,
            canManageBilling: false,
          },
          expiresAtMs: nowMs + 86_400_000,
          status: 'active',
          grantedByEmail: ADMIN_EMAIL,
        },
        'expired@albafitness.com': {
          email: 'expired@albafitness.com',
          label: 'Temporal',
          active: true,
          gymId: DEFAULT_GYM_ID,
          permissions: {
            canManageMembers: true,
            canAssignRoutines: false,
            canScanQr: true,
            canManageBilling: false,
          },
          expiresAtMs: nowMs - 1000,
          status: 'active',
          grantedByEmail: ADMIN_EMAIL,
        },
        'noperm@albafitness.com': {
          email: 'noperm@albafitness.com',
          label: 'Solo QR',
          active: true,
          gymId: DEFAULT_GYM_ID,
          permissions: {
            canManageMembers: false,
            canAssignRoutines: false,
            canScanQr: true,
            canManageBilling: false,
          },
          expiresAtMs: null,
          status: 'active',
          grantedByEmail: ADMIN_EMAIL,
        },
      },
    });

    await expect(authorizeMemberManager(adapter, adminActor, nowMs)).resolves.toEqual({
      uid: 'uid_admin',
      email: ADMIN_EMAIL.toLowerCase(),
      role: 'admin',
    });

    await expect(
      authorizeMemberManager(adapter, { uid: 'uid_staff', email: 'Staff@AlbaFitness.com' }, nowMs)
    ).resolves.toEqual({
      uid: 'uid_staff',
      email: 'staff@albafitness.com',
      role: 'staff',
    });

    await expect(
      authorizeMemberManager(adapter, { uid: 'u_exp', email: 'expired@albafitness.com' }, nowMs)
    ).rejects.toThrow('FORBIDDEN:');
    await expect(
      authorizeMemberManager(adapter, { uid: 'u_noperm', email: 'noperm@albafitness.com' }, nowMs)
    ).rejects.toThrow('FORBIDDEN:');
    await expect(
      authorizeMemberManager(adapter, { uid: 'u_random', email: 'nobody@albafitness.com' }, nowMs)
    ).rejects.toThrow('FORBIDDEN:');
  });

  it('impide auto-edición o modificación del admin por staff delegado y preserva respaldo Pro al desactivar Elite', async () => {
    const { adapter, users, audits, notifications } = createMemoryAdminOpsAdapter({
      users: {
        uid_admin: {
          uid: 'uid_admin',
          email: ADMIN_EMAIL,
          displayName: 'Propietario',
          role: 'admin',
          membershipTier: 'elite',
          proStatus: 'none',
          proExpiresAtMs: null,
        },
        uid_staff: {
          uid: 'uid_staff',
          email: 'staff@albafitness.com',
          displayName: 'Staff Alba',
          role: 'staff',
          membershipTier: 'promedio',
          proStatus: 'none',
          proExpiresAtMs: null,
        },
        uid_elite_backup: {
          uid: 'uid_elite_backup',
          email: 'elite@albafitness.com',
          displayName: 'Atleta Elite',
          role: 'user',
          membershipTier: 'elite',
          proStatus: 'active',
          proExpiresAtMs: nowMs + 10 * 86_400_000,
        },
        uid_pro_expired: {
          uid: 'uid_pro_expired',
          email: 'expiredpro@albafitness.com',
          displayName: 'Pro Vencido',
          role: 'user',
          membershipTier: 'pro',
          proStatus: 'active',
          proExpiresAtMs: nowMs - 5_000,
        },
        uid_pro_valid: {
          uid: 'uid_pro_valid',
          email: 'validpro@albafitness.com',
          displayName: 'Pro Vigente',
          role: 'user',
          membershipTier: 'pro',
          proStatus: 'active',
          proExpiresAtMs: nowMs + 20 * 86_400_000,
        },
      },
      staff: {
        'staff@albafitness.com': {
          email: 'staff@albafitness.com',
          label: 'Staff',
          active: true,
          gymId: DEFAULT_GYM_ID,
          permissions: {
            canManageMembers: true,
            canAssignRoutines: true,
            canScanQr: true,
            canManageBilling: false,
          },
          expiresAtMs: null,
          status: 'active',
          grantedByEmail: ADMIN_EMAIL,
        },
      },
    });

    // Staff cannot edit self
    await expect(
      adminMutateMemberTierOnServer(adapter, {
        actor: { uid: 'uid_staff', email: 'staff@albafitness.com' },
        targetUid: 'uid_staff',
        mode: 'update_tier',
        tier: 'pro',
        nowMs,
      })
    ).rejects.toThrow('FORBIDDEN:');

    // Staff cannot edit admin
    await expect(
      adminMutateMemberTierOnServer(adapter, {
        actor: { uid: 'uid_staff', email: 'staff@albafitness.com' },
        targetUid: 'uid_admin',
        mode: 'update_tier',
        tier: 'promedio',
        nowMs,
      })
    ).rejects.toThrow('FORBIDDEN:');

    // Staff CAN deactivate Elite on 3rd party, preserving valid Pro fallback
    const eliteRes = await adminMutateMemberTierOnServer(adapter, {
      actor: { uid: 'uid_staff', email: 'staff@albafitness.com' },
      targetUid: 'uid_elite_backup',
      mode: 'deactivate_elite',
      nowMs,
    });
    expect(eliteRes.membershipTier).toBe('pro');
    expect(eliteRes.proStatus).toBe('active');
    expect(users.get('uid_elite_backup')?.membershipTier).toBe('pro');
    expect(notifications.some((n) => n.targetUid === 'uid_elite_backup')).toBe(true);

    // Batch expired Pro only downgrades expired Pro users
    const batchRes = await adminDeactivateExpiredProMembersOnServer(
      adapter,
      { uid: 'uid_staff', email: 'staff@albafitness.com' },
      nowMs
    );
    expect(batchRes.updatedCount).toBe(1);
    expect(users.get('uid_pro_expired')?.membershipTier).toBe('promedio');
    expect(users.get('uid_pro_expired')?.proStatus).toBe('expired');
    expect(users.get('uid_pro_valid')?.membershipTier).toBe('pro');
    expect(audits.length).toBe(2);
  });

  it('valida URLs HTTPS en monetización y bloquea modificar pases QR ya utilizados', async () => {
    const { adapter, passes, getSavedSettings } = createMemoryAdminOpsAdapter({
      passes: {
        'ALBA-USED-1234-5678': {
          code: 'ALBA-USED-1234-5678',
          label: 'Usado',
          active: false,
          gymId: DEFAULT_GYM_ID,
          singleUse: true,
          status: 'utilizado',
          createdBy: ADMIN_EMAIL,
        },
      },
    });

    await expect(
      adminSaveMonetizationSettingsOnServer(adapter, adminActor, {
        adTargetUrl: 'http://insecure.example.com',
      })
    ).rejects.toThrow('INVALID_INPUT:');

    await expect(
      adminSaveMonetizationSettingsOnServer(adapter, adminActor, {
        proCheckoutUrl: 'https://user:secret@checkout.stripe.com/pay',
      })
    ).rejects.toThrow('INVALID_INPUT:');

    const saved = await adminSaveMonetizationSettingsOnServer(adapter, adminActor, {
      proPriceUsd: 4.99,
      eliteMonthlyPriceUsd: 39.99,
      adTargetUrl: 'https://albafitness.com/promo',
      proCheckoutUrl: 'https://checkout.stripe.com/pay/cs_123',
      platformCommissionPct: 20,
    });
    expect(saved.settings.proPriceUsd).toBe(4.99);
    expect(getSavedSettings()?.adTargetUrl).toBe('https://albafitness.com/promo');

    const createdPass = await adminCreateGymPassOnServer(adapter, adminActor, {
      label: 'Pase VIP Sede Centro',
      gymId: 'sede-centro',
      singleUse: true,
      expiryHours: 48,
      nowMs,
    });
    expect(createdPass.pass.code).toMatch(/^ALBA-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(passes.has(createdPass.pass.code)).toBe(true);

    const toggled = await adminToggleGymPassOnServer(adapter, adminActor, {
      code: createdPass.pass.code,
      active: false,
    });
    expect(toggled.status).toBe('revocado');

    await expect(
      adminToggleGymPassOnServer(adapter, adminActor, {
        code: 'ALBA-USED-1234-5678',
        active: true,
      })
    ).rejects.toThrow('CONFLICT:');
  });

  it('gestiona personal delegado, sedes, coaches, ledger de creadores y pagos históricos con auditoría', async () => {
    const { adapter, staff, gyms, invites, coachAthletes, ledger, payouts, audits } =
      createMemoryAdminOpsAdapter({
        users: {
          coach_1: {
            uid: 'coach_1',
            email: 'coach@albafitness.com',
            displayName: 'Coach Uno',
            role: 'coach',
            membershipTier: 'elite',
            proStatus: 'none',
            proExpiresAtMs: null,
          },
          athlete_1: {
            uid: 'athlete_1',
            email: 'atleta@albafitness.com',
            displayName: 'Atleta Uno',
            role: 'user',
            membershipTier: 'pro',
            proStatus: 'active',
            proExpiresAtMs: nowMs + 1_000_000,
          },
        },
        payouts: {
          req_pending: {
            id: 'req_pending',
            userId: 'athlete_1',
            creatorName: 'Atleta Uno',
            creatorUsername: 'atletauno',
            requestedUsd: 55,
            payoutDestination: 'atleta@paypal.me',
            status: 'pending',
          },
          req_paid: {
            id: 'req_paid',
            userId: 'athlete_1',
            creatorName: 'Atleta Uno',
            creatorUsername: 'atletauno',
            requestedUsd: 40,
            payoutDestination: 'atleta@paypal.me',
            status: 'paid',
          },
        },
      });

    // Staff grant / toggle / revoke + admin email rejection
    await expect(
      adminGrantStaffAccessOnServer(adapter, adminActor, { email: ADMIN_EMAIL })
    ).rejects.toThrow('INVALID_INPUT:');

    const granted = await adminGrantStaffAccessOnServer(adapter, adminActor, {
      email: 'Coordinador@AlbaFitness.com',
      label: 'Coordinador Norte',
      gymId: 'sede-norte',
      expiryDays: 30,
      nowMs,
    });
    expect(granted.staff.email).toBe('coordinador@albafitness.com');
    expect(staff.get('coordinador@albafitness.com')?.active).toBe(true);

    await adminToggleStaffAccessOnServer(adapter, adminActor, {
      email: 'coordinador@albafitness.com',
      active: false,
    });
    expect(staff.get('coordinador@albafitness.com')?.status).toBe('revoked');

    await adminRevokeStaffAccessOnServer(adapter, adminActor, {
      email: 'coordinador@albafitness.com',
    });
    expect(staff.has('coordinador@albafitness.com')).toBe(false);

    // Gyms, coach invites & coach-athlete isolation
    const gymRes = await adminSaveGymEntityOnServer(adapter, adminActor, {
      name: 'Alba Sede Norte',
      city: 'Madrid',
      country: 'España',
      eliteMonthlyPriceUsd: 49.99,
    });
    expect(gyms.get(gymRes.gym.id)?.eliteMonthlyPriceUsd).toBe(49.99);

    const inviteRes = await adminCreateCoachInviteOnServer(adapter, adminActor, {
      email: 'nuevo-coach@albafitness.com',
      gymId: gymRes.gym.id,
      expiryDays: 7,
      nowMs,
    });
    expect(invites.get(inviteRes.invite.code)?.status).toBe('pending');

    await adminRevokeCoachInviteOnServer(adapter, adminActor, { code: inviteRes.invite.code });
    expect(invites.get(inviteRes.invite.code)?.status).toBe('revoked');

    await expect(
      adminAssignCoachAthleteOnServer(adapter, adminActor, {
        coachUid: 'coach_1',
        athleteUid: 'coach_1',
      })
    ).rejects.toThrow('INVALID_INPUT:');

    await adminAssignCoachAthleteOnServer(adapter, adminActor, {
      coachUid: 'coach_1',
      athleteUid: 'athlete_1',
      gymId: gymRes.gym.id,
    });
    expect(coachAthletes.get('athlete_1')?.coachUid).toBe('coach_1');

    await adminRevokeCoachAthleteOnServer(adapter, adminActor, { athleteUid: 'athlete_1' });
    expect(coachAthletes.has('athlete_1')).toBe(false);

    // Creator ledger 80/20 math + legacy payout finalization lock
    const ledRes = await adminCreditCreatorLedgerOnServer(adapter, adminActor, {
      targetUid: 'athlete_1',
      kind: 'video_views',
      grossUsd: 100,
      platformCommissionPct: 20,
      sourceSummary: 'Liquidación campaña mes actual',
      idempotencyKey: 'campaign_dec',
    });
    expect(ledRes.entry.commissionUsd).toBe(20);
    expect(ledRes.entry.netCreatorUsd).toBe(80);
    expect(ledger.has('led-campaign_dec')).toBe(true);

    const revRes = await adminReviewLegacyPayoutOnServer(adapter, adminActor, {
      requestId: 'req_pending',
      nextStatus: 'paid',
      adminNote: 'Transferencia #9912',
    });
    expect(revRes.status).toBe('paid');
    expect(payouts.get('req_pending')?.status).toBe('paid');

    await expect(
      adminReviewLegacyPayoutOnServer(adapter, adminActor, {
        requestId: 'req_paid',
        nextStatus: 'rejected',
      })
    ).rejects.toThrow('FINALIZED:');

    expect(audits.length).toBeGreaterThanOrEqual(9);
  });

  it('restringe generación, listado y revocación de QR Elite exclusivamente a las dos cuentas propietarias y al personal autorizado con canGenerateQr', async () => {
    const { adapter, passes, audits } = createMemoryAdminOpsAdapter({
      staff: {
        'qr-staff@albafitness.com': {
          email: 'qr-staff@albafitness.com',
          label: 'Recepción QR',
          active: true,
          gymId: DEFAULT_GYM_ID,
          permissions: {
            canManageMembers: false,
            canAssignRoutines: false,
            canScanQr: true,
            canGenerateQr: true,
            canManageBilling: false,
          },
          expiresAtMs: nowMs + 86_400_000,
          status: 'active',
          grantedByEmail: ADMIN_EMAIL,
        },
        'members-only@albafitness.com': {
          email: 'members-only@albafitness.com',
          label: 'Solo Miembros',
          active: true,
          gymId: DEFAULT_GYM_ID,
          permissions: {
            canManageMembers: true,
            canAssignRoutines: true,
            canScanQr: true,
            canGenerateQr: false,
            canManageBilling: false,
          },
          expiresAtMs: null,
          status: 'active',
          grantedByEmail: ADMIN_EMAIL,
        },
        'paused-qr@albafitness.com': {
          email: 'paused-qr@albafitness.com',
          label: 'Pausado',
          active: false,
          gymId: DEFAULT_GYM_ID,
          permissions: {
            canManageMembers: false,
            canAssignRoutines: false,
            canScanQr: true,
            canGenerateQr: true,
            canManageBilling: false,
          },
          expiresAtMs: null,
          status: 'revoked',
          grantedByEmail: ADMIN_EMAIL,
        },
        'expired-qr@albafitness.com': {
          email: 'expired-qr@albafitness.com',
          label: 'Expirado',
          active: true,
          gymId: DEFAULT_GYM_ID,
          permissions: {
            canManageMembers: false,
            canAssignRoutines: false,
            canScanQr: true,
            canGenerateQr: true,
            canManageBilling: false,
          },
          expiresAtMs: nowMs - 1_000,
          status: 'active',
          grantedByEmail: ADMIN_EMAIL,
        },
      },
    });

    const primaryOwner = { uid: 'uid_owner_1', email: 'yersontorrealbayltc@gmail.com' };
    const secondaryOwner = { uid: 'uid_owner_2', email: 'YersonLuisKeinerTorrealba@gmail.com' };
    const authorizedQrStaff = { uid: 'uid_qr_staff', email: 'qr-staff@albafitness.com' };
    const membersOnlyStaff = { uid: 'uid_members_staff', email: 'members-only@albafitness.com' };
    const pausedStaff = { uid: 'uid_paused_staff', email: 'paused-qr@albafitness.com' };
    const expiredStaff = { uid: 'uid_expired_staff', email: 'expired-qr@albafitness.com' };
    const outsider = { uid: 'uid_outsider', email: 'usuario.externo@gmail.com' };

    // Both owner accounts and active QR staff pass authorization
    await expect(authorizeQrGenerator(adapter, primaryOwner, nowMs)).resolves.toMatchObject({
      email: 'yersontorrealbayltc@gmail.com',
      role: 'admin',
    });
    await expect(authorizeQrGenerator(adapter, secondaryOwner, nowMs)).resolves.toMatchObject({
      email: 'yersonluiskeinertorrealba@gmail.com',
      role: 'admin',
    });
    await expect(authorizeQrGenerator(adapter, authorizedQrStaff, nowMs)).resolves.toMatchObject({
      email: 'qr-staff@albafitness.com',
      role: 'staff',
    });

    // Secondary owner can create, list and toggle passes
    const secondaryPass = await adminCreateGymPassOnServer(adapter, secondaryOwner, {
      label: 'Pase dueño secundario',
      nowMs,
    });
    expect(secondaryPass.pass.createdBy).toBe('yersonluiskeinertorrealba@gmail.com');
    const secondaryList = await adminListGymPassesOnServer(adapter, secondaryOwner, nowMs);
    expect(secondaryList.passes.some((p) => p.code === secondaryPass.pass.code)).toBe(true);

    // Authorized staff with canGenerateQr can create and toggle passes
    const staffPass = await adminCreateGymPassOnServer(adapter, authorizedQrStaff, {
      label: 'Pase recepción',
      nowMs,
    });
    expect(staffPass.pass.createdBy).toBe('qr-staff@albafitness.com');
    expect(passes.has(staffPass.pass.code)).toBe(true);
    const staffToggle = await adminToggleGymPassOnServer(adapter, authorizedQrStaff, {
      code: staffPass.pass.code,
      active: false,
      nowMs,
    });
    expect(staffToggle.status).toBe('revocado');
    expect(audits.some((a) => a.actorEmail === 'qr-staff@albafitness.com' && a.actorRole === 'staff')).toBe(true);

    // Default staff grant keeps canGenerateQr false unless explicitly granted
    const defaultStaffGrant = await adminGrantStaffAccessOnServer(adapter, primaryOwner, {
      email: 'nuevo-staff@albafitness.com',
      nowMs,
    });
    expect(defaultStaffGrant.staff.permissions?.canGenerateQr).toBe(false);

    // Unauthorized staff / inactive / expired / regular accounts are all blocked on list, create, toggle
    for (const blockedActor of [
      membersOnlyStaff,
      pausedStaff,
      expiredStaff,
      outsider,
      { uid: 'uid_new_default', email: 'nuevo-staff@albafitness.com' },
    ]) {
      await expect(adminListGymPassesOnServer(adapter, blockedActor, nowMs)).rejects.toThrow('FORBIDDEN:');
      await expect(
        adminCreateGymPassOnServer(adapter, blockedActor, { label: 'Intento no autorizado', nowMs })
      ).rejects.toThrow('FORBIDDEN:');
      await expect(
        adminToggleGymPassOnServer(adapter, blockedActor, {
          code: secondaryPass.pass.code,
          active: false,
          nowMs,
        })
      ).rejects.toThrow('FORBIDDEN:');
    }
  });
});

