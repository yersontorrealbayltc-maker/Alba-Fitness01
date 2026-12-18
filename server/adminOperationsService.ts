import crypto from 'node:crypto';
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import {
  ADMIN_EMAIL,
  type AppRole,
  type AuditLogEntry,
  type CoachAthleteLink,
  type CoachInvite,
  type CreatorLedgerEntry,
  type CreatorLedgerKind,
  type CreatorPayoutRequest,
  type CreatorPayoutStatus,
  DEFAULT_GYM_ID,
  type GymEntity,
  type GymPass,
  isQrGeneratorOwnerEmail,
  type MembershipTier,
  type MonetizationSettings,
  type ProStatus,
  SCHEMA_BOUNDS,
  type StaffPermissions,
  type UserControlStaffMember,
} from '../src/types.js';
import { computeCommissionBreakdown, resolveEffectiveMonetization } from '../src/utils/creatorEngine.js';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const EMAIL_RE = /^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/;

const VALID_TIERS = new Set<MembershipTier>(['promedio', 'pro', 'elite']);
const VALID_PRO_STATUSES = new Set<ProStatus>(['none', 'pending', 'active', 'expired']);
const VALID_LEDGER_KINDS = new Set<CreatorLedgerKind>([
  'video_views',
  'sponsorship_pool',
  'bonus',
  'adjustment',
  'invalid_traffic_adjustment',
  'tax_withholding',
  'refund',
  'chargeback',
]);
const VALID_LEGACY_PAYOUT_REVIEW_STATUSES = new Set<
  Extract<CreatorPayoutStatus, 'in_review' | 'approved' | 'processing' | 'paid' | 'rejected'>
>(['in_review', 'approved', 'processing', 'paid', 'rejected']);

const DEFAULT_AD_TITLE = 'Alba Fitness Pro · Entrena sin anuncios';
const DEFAULT_AD_DESCRIPTION =
  'Desbloquea experiencias sin interrupciones, escaneo nutricional avanzado y comunidad privada Pro/Elite.';
const DEFAULT_AD_CTA = 'Conocer Pro';

export interface AdminTargetUserSnapshot {
  uid: string;
  email: string;
  displayName: string;
  role: AppRole;
  membershipTier: MembershipTier;
  proStatus: ProStatus;
  proExpiresAtMs: number | null;
}

export interface AdminStaffRecord {
  email: string;
  label: string;
  active: boolean;
  gymId: string;
  permissions: StaffPermissions;
  expiresAtMs: number | null;
  status: 'active' | 'revoked' | 'expired';
  grantedByEmail: string;
}

export interface AdminAuditWriteInput {
  actorUid: string;
  actorEmail: string;
  actorRole: AppRole;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
}

export interface AdminOperationsAdapter {
  getStaffByEmail: (emailLower: string) => Promise<AdminStaffRecord | null>;
  getUserById: (uid: string) => Promise<AdminTargetUserSnapshot | null>;
  listProUsers: () => Promise<AdminTargetUserSnapshot[]>;
  applyMemberTierChange: (params: {
    targetUid: string;
    membershipTier: MembershipTier;
    proStatus: ProStatus;
    subscriptionStatus: 'active' | 'inactive' | 'canceled' | 'expired';
    proExpiresAtMs: number | null;
    clearElitePassCode: boolean;
    notification?: { title: string; message: string };
  }) => Promise<void>;
  saveMonetizationSettings: (settings: Omit<MonetizationSettings, 'updatedAt'>) => Promise<void>;
  listGymPasses: () => Promise<GymPass[]>;
  createGymPass: (pass: Omit<GymPass, 'createdAt' | 'updatedAt' | 'expiresAt'> & { expiresAtMs: number }) => Promise<void>;
  getGymPassByCode: (code: string) => Promise<GymPass | null>;
  toggleGymPass: (params: { code: string; active: boolean; status: 'disponible' | 'revocado' }) => Promise<void>;
  upsertStaffMember: (staff: AdminStaffRecord & { updatedAtMs: number }) => Promise<void>;
  updateStaffActive: (params: { email: string; active: boolean; status: 'active' | 'revoked' }) => Promise<boolean>;
  deleteStaffMember: (email: string) => Promise<void>;
  saveGymEntity: (gym: Omit<GymEntity, 'createdAt' | 'updatedAt'>) => Promise<void>;
  createCoachInvite: (
    invite: Omit<CoachInvite, 'createdAt' | 'updatedAt' | 'expiresAt'> & { expiresAtMs: number }
  ) => Promise<void>;
  getCoachInvite: (code: string) => Promise<CoachInvite | null>;
  revokeCoachInvite: (code: string) => Promise<void>;
  assignCoachAthlete: (link: Omit<CoachAthleteLink, 'createdAt' | 'updatedAt'>) => Promise<void>;
  revokeCoachAthlete: (athleteUid: string) => Promise<void>;
  createCreatorLedgerEntry: (entry: Omit<CreatorLedgerEntry, 'createdAt'>) => Promise<void>;
  listLegacyPayoutRequests: () => Promise<CreatorPayoutRequest[]>;
  getLegacyPayoutRequest: (requestId: string) => Promise<CreatorPayoutRequest | null>;
  updateLegacyPayoutRequest: (params: {
    requestId: string;
    status: CreatorPayoutStatus;
    adminNote: string;
  }) => Promise<void>;
  recordAuditLog: (entry: AdminAuditWriteInput) => Promise<void>;
  listAuditLogs: () => Promise<AuditLogEntry[]>;
}

function cleanLine(raw: unknown, maxLen: number, fallback = ''): string {
  const s = typeof raw === 'string' ? raw : fallback;
  return s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanMultiline(raw: unknown, maxLen: number, fallback = ''): string {
  const s = typeof raw === 'string' ? raw : fallback;
  return s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeOptionalHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 600);
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('INVALID_INPUT: Las URLs configuradas deben ser direcciones https:// válidas.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error('INVALID_INPUT: Solo se permiten URLs https:// sin credenciales incrustadas.');
  }
  return parsed.toString();
}

function assertValidDocId(raw: unknown, label: string): string {
  const id = typeof raw === 'string' ? raw.trim() : '';
  if (!id || !SAFE_ID_RE.test(id)) {
    throw new Error(`INVALID_INPUT: Identificador de ${label} inválido.`);
  }
  return id;
}

function normalizeStaffEmailStrict(raw: unknown): string {
  const clean = cleanLine(raw, SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase();
  if (clean.length < 5 || clean.length > SCHEMA_BOUNDS.MAX_STAFF_EMAIL || !EMAIL_RE.test(clean)) {
    throw new Error('INVALID_INPUT: Ingresa un correo electrónico válido.');
  }
  if (clean === ADMIN_EMAIL.toLowerCase()) {
    throw new Error('INVALID_INPUT: El correo del propietario principal ya tiene acceso total.');
  }
  return clean;
}

function randomCodeSegment(length: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function toMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const maybe = raw as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return null;
}

export interface AuthorizedMemberActor {
  uid: string;
  email: string;
  role: 'admin' | 'staff';
}

export async function authorizeMemberManager(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  nowMs: number = Date.now()
): Promise<AuthorizedMemberActor> {
  const emailLower = (actor.email || '').trim().toLowerCase();
  if (emailLower === ADMIN_EMAIL.toLowerCase()) {
    return { uid: actor.uid, email: emailLower, role: 'admin' };
  }
  if (!emailLower || !EMAIL_RE.test(emailLower)) {
    throw new Error('FORBIDDEN: Acceso restringido al propietario o personal autorizado.');
  }
  const staff = await adapter.getStaffByEmail(emailLower);
  if (!staff || !staff.active || staff.status === 'revoked') {
    throw new Error('FORBIDDEN: Tu cuenta no tiene acceso delegado activo para gestionar miembros.');
  }
  if (staff.expiresAtMs !== null && nowMs > staff.expiresAtMs) {
    throw new Error('FORBIDDEN: Tu acceso delegado de personal ha expirado.');
  }
  if (!staff.permissions.canManageMembers) {
    throw new Error('FORBIDDEN: Tu rol de personal no incluye permiso para gestionar membresías.');
  }
  return { uid: actor.uid, email: emailLower, role: 'staff' };
}

export async function authorizeQrGenerator(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  nowMs: number = Date.now()
): Promise<AuthorizedMemberActor> {
  const emailLower = (actor.email || '').trim().toLowerCase();
  if (isQrGeneratorOwnerEmail(emailLower)) {
    return { uid: actor.uid, email: emailLower, role: 'admin' };
  }
  if (!emailLower || !EMAIL_RE.test(emailLower)) {
    throw new Error(
      'FORBIDDEN: Solo las cuentas propietarias o el personal autorizado pueden generar códigos QR.'
    );
  }
  const staff = await adapter.getStaffByEmail(emailLower);
  if (!staff || !staff.active || staff.status === 'revoked') {
    throw new Error(
      'FORBIDDEN: Tu cuenta no tiene autorización activa para generar códigos QR.'
    );
  }
  if (staff.expiresAtMs !== null && nowMs > staff.expiresAtMs) {
    throw new Error('FORBIDDEN: Tu autorización de personal para generar códigos QR ha expirado.');
  }
  if (!staff.permissions.canGenerateQr) {
    throw new Error(
      'FORBIDDEN: Tu rol de personal autorizado no incluye el permiso para generar códigos QR.'
    );
  }
  return { uid: actor.uid, email: emailLower, role: 'staff' };
}

export async function adminMutateMemberTierOnServer(
  adapter: AdminOperationsAdapter,
  params: {
    actor: { uid: string; email: string };
    targetUid: string;
    mode: 'update_tier' | 'deactivate_unpaid_pro' | 'deactivate_elite';
    tier?: MembershipTier;
    proStatus?: ProStatus;
    durationDays?: number;
    nowMs?: number;
  }
): Promise<{
  ok: true;
  uid: string;
  membershipTier: MembershipTier;
  proStatus: ProStatus;
  proExpiresAtMs: number | null;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const authActor = await authorizeMemberManager(adapter, params.actor, nowMs);
  const safeTargetUid = assertValidDocId(params.targetUid, 'atleta');

  if (authActor.role === 'staff' && safeTargetUid === authActor.uid) {
    throw new Error('FORBIDDEN: El personal delegado no puede modificar su propia membresía.');
  }

  const targetUser = await adapter.getUserById(safeTargetUid);
  if (!targetUser) {
    throw new Error('NOT_FOUND: No encontramos el perfil del miembro especificado.');
  }
  if (
    authActor.role === 'staff' &&
    (targetUser.role === 'admin' || targetUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase())
  ) {
    throw new Error('FORBIDDEN: El personal delegado no puede modificar la cuenta del propietario.');
  }

  if (params.mode === 'deactivate_unpaid_pro') {
    await adapter.applyMemberTierChange({
      targetUid: safeTargetUid,
      membershipTier: 'promedio',
      proStatus: 'expired',
      subscriptionStatus: 'expired',
      proExpiresAtMs: nowMs,
      clearElitePassCode: true,
      notification: {
        title: 'Membresía Pro desactivada por falta de pago',
        message:
          'Tu mensualidad Pro venció o no se registró el pago del mes. Tu cuenta pasó a Usuario Promedio. Puedes enviar tu nuevo comprobante cuando desees reactivarla.',
      },
    });
    await adapter.recordAuditLog({
      actorUid: authActor.uid,
      actorEmail: authActor.email,
      actorRole: authActor.role,
      action: 'deactivate_unpaid_pro',
      targetCollection: 'users',
      targetId: safeTargetUid,
      summary: `Pro desactivado por falta de pago a ${targetUser.displayName}`,
    });
    return {
      ok: true,
      uid: safeTargetUid,
      membershipTier: 'promedio',
      proStatus: 'expired',
      proExpiresAtMs: nowMs,
    };
  }

  if (params.mode === 'deactivate_elite') {
    const hasValidProFallback =
      targetUser.proStatus === 'active' &&
      targetUser.proExpiresAtMs !== null &&
      targetUser.proExpiresAtMs > nowMs;

    if (hasValidProFallback) {
      await adapter.applyMemberTierChange({
        targetUid: safeTargetUid,
        membershipTier: 'pro',
        proStatus: 'active',
        subscriptionStatus: 'active',
        proExpiresAtMs: targetUser.proExpiresAtMs,
        clearElitePassCode: true,
        notification: {
          title: 'Membresía Elite desactivada (respaldo Pro activo)',
          message:
            'Tu pase Elite de gimnasio fue desactivado, pero conservas tu suscripción Alba Fitness Pro vigente hasta su fecha de vencimiento.',
        },
      });
      await adapter.recordAuditLog({
        actorUid: authActor.uid,
        actorEmail: authActor.email,
        actorRole: authActor.role,
        action: 'deactivate_elite',
        targetCollection: 'users',
        targetId: safeTargetUid,
        summary: `Membresía Elite desactivada (conservó respaldo Pro) a ${targetUser.displayName}`,
      });
      return {
        ok: true,
        uid: safeTargetUid,
        membershipTier: 'pro',
        proStatus: 'active',
        proExpiresAtMs: targetUser.proExpiresAtMs,
      };
    }

    await adapter.applyMemberTierChange({
      targetUid: safeTargetUid,
      membershipTier: 'promedio',
      proStatus: 'none',
      subscriptionStatus: 'inactive',
      proExpiresAtMs: null,
      clearElitePassCode: true,
      notification: {
        title: 'Membresía Elite desactivada',
        message:
          'Tu membresía Elite de Alba Fitness fue desactivada porque ya no formas parte activa del gimnasio. Tu cuenta volvió a Usuario Promedio.',
      },
    });
    await adapter.recordAuditLog({
      actorUid: authActor.uid,
      actorEmail: authActor.email,
      actorRole: authActor.role,
      action: 'deactivate_elite',
      targetCollection: 'users',
      targetId: safeTargetUid,
      summary: `Membresía Elite desactivada a ${targetUser.displayName}`,
    });
    return {
      ok: true,
      uid: safeTargetUid,
      membershipTier: 'promedio',
      proStatus: 'none',
      proExpiresAtMs: null,
    };
  }

  // Standard tier update mode
  const nextTier = params.tier;
  if (!nextTier || !VALID_TIERS.has(nextTier)) {
    throw new Error('INVALID_INPUT: Nivel de membresía inválido.');
  }
  const nextProStatus: ProStatus =
    params.proStatus && VALID_PRO_STATUSES.has(params.proStatus)
      ? params.proStatus
      : nextTier === 'pro'
      ? 'active'
      : 'none';
  const rawDuration = Number(params.durationDays);
  const safeDays = Number.isFinite(rawDuration)
    ? Math.min(365, Math.max(1, Math.round(rawDuration)))
    : SCHEMA_BOUNDS.PRO_MONTHLY_DURATION_DAYS;
  const nextProExpiresAtMs =
    nextTier === 'pro'
      ? nowMs + safeDays * 86_400_000
      : nextTier === 'promedio' && nextProStatus === 'expired'
      ? nowMs
      : null;

  await adapter.applyMemberTierChange({
    targetUid: safeTargetUid,
    membershipTier: nextTier,
    proStatus: nextProStatus,
    subscriptionStatus:
      nextTier === 'elite' || (nextTier === 'pro' && nextProStatus === 'active')
        ? 'active'
        : nextProStatus === 'expired'
        ? 'expired'
        : 'inactive',
    proExpiresAtMs: nextProExpiresAtMs,
    clearElitePassCode: nextTier !== 'elite',
  });

  await adapter.recordAuditLog({
    actorUid: authActor.uid,
    actorEmail: authActor.email,
    actorRole: authActor.role,
    action: `member_tier_${nextTier}`,
    targetCollection: 'users',
    targetId: safeTargetUid,
    summary: `${targetUser.displayName} actualizado a ${nextTier}`,
  });

  return {
    ok: true,
    uid: safeTargetUid,
    membershipTier: nextTier,
    proStatus: nextProStatus,
    proExpiresAtMs: nextProExpiresAtMs,
  };
}

export async function adminDeactivateExpiredProMembersOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  nowMs: number = Date.now()
): Promise<{ ok: true; updatedCount: number }> {
  const authActor = await authorizeMemberManager(adapter, actor, nowMs);
  const proUsers = await adapter.listProUsers();
  const expiredUsers = proUsers.filter((u) => {
    if (u.membershipTier !== 'pro') return false;
    if (authActor.role === 'staff') {
      if (u.uid === authActor.uid) return false;
      if (u.role === 'admin' || u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) return false;
    }
    return u.proExpiresAtMs !== null && u.proExpiresAtMs <= nowMs;
  });

  let updatedCount = 0;
  for (const member of expiredUsers) {
    await adapter.applyMemberTierChange({
      targetUid: member.uid,
      membershipTier: 'promedio',
      proStatus: 'expired',
      subscriptionStatus: 'expired',
      proExpiresAtMs: nowMs,
      clearElitePassCode: true,
      notification: {
        title: 'Membresía Pro vencida',
        message:
          'Tu mensualidad Pro venció y no se registró la renovación mensual. Tu cuenta pasó a Usuario Promedio conservando tu historial.',
      },
    });
    updatedCount++;
  }

  if (updatedCount > 0) {
    await adapter.recordAuditLog({
      actorUid: authActor.uid,
      actorEmail: authActor.email,
      actorRole: authActor.role,
      action: 'batch_deactivate_expired_pro',
      targetCollection: 'users',
      targetId: 'batch',
      summary: `Desactivadas ${updatedCount} membresías Pro vencidas`,
    });
  }

  return { ok: true, updatedCount };
}

export async function adminSaveMonetizationSettingsOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  rawSettings: Partial<MonetizationSettings>
): Promise<{ ok: true; settings: Omit<MonetizationSettings, 'updatedAt'> }> {
  const resolved = resolveEffectiveMonetization(rawSettings);
  const cleanSettings: Omit<MonetizationSettings, 'updatedAt'> = {
    adsEnabled: typeof rawSettings.adsEnabled === 'boolean' ? rawSettings.adsEnabled : true,
    adTitle: cleanLine(rawSettings.adTitle, SCHEMA_BOUNDS.MAX_AD_TITLE) || DEFAULT_AD_TITLE,
    adDescription:
      cleanMultiline(rawSettings.adDescription, SCHEMA_BOUNDS.MAX_AD_DESC) || DEFAULT_AD_DESCRIPTION,
    adCtaText: cleanLine(rawSettings.adCtaText, SCHEMA_BOUNDS.MAX_AD_CTA) || DEFAULT_AD_CTA,
    adTargetUrl: sanitizeOptionalHttpsUrl(rawSettings.adTargetUrl),
    proPriceUsd: resolved.proPriceUsd,
    eliteMonthlyPriceUsd: resolved.eliteMonthlyPriceUsd,
    proCheckoutUrl: sanitizeOptionalHttpsUrl(rawSettings.proCheckoutUrl),
    interstitialEnabled: resolved.interstitialEnabled,
    interstitialSkipSeconds: resolved.interstitialSkipSeconds,
    interstitialCooldownSeconds: resolved.interstitialCooldownSeconds,
    proPromoEveryNAds: resolved.proPromoEveryNAds,
    rewardedUnlockEnabled: resolved.rewardedUnlockEnabled,
    creatorProgramEnabled: resolved.creatorProgramEnabled,
    creatorMinFollowers: resolved.creatorMinFollowers,
    creatorMinAccountDays: resolved.creatorMinAccountDays,
    creatorMinActivityCount: resolved.creatorMinActivityCount,
    creatorMinEngagements: resolved.creatorMinEngagements,
    platformCommissionPct: resolved.platformCommissionPct,
    creatorMinPayoutUsd: resolved.creatorMinPayoutUsd,
    minVideoWatchSeconds: resolved.minVideoWatchSeconds,
    creatorViewsBlockSize: resolved.creatorViewsBlockSize,
    creatorGrossUsdPerBlock: resolved.creatorGrossUsdPerBlock,
  };

  await adapter.saveMonetizationSettings(cleanSettings);
  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: 'update_monetization_settings',
    targetCollection: 'gymSettings',
    targetId: 'monetization',
    summary: `Pro $${cleanSettings.proPriceUsd.toFixed(2)} · Elite $${resolved.eliteMonthlyPriceUsd.toFixed(2)}`,
  });

  return { ok: true, settings: cleanSettings };
}

export async function adminListGymPassesOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  nowMs: number = Date.now()
): Promise<{ ok: true; passes: GymPass[] }> {
  await authorizeQrGenerator(adapter, actor, nowMs);
  const passes = await adapter.listGymPasses();
  return { ok: true, passes };
}

export async function adminCreateGymPassOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: {
    label?: unknown;
    gymId?: unknown;
    singleUse?: unknown;
    expiryHours?: unknown;
    nowMs?: number;
  }
): Promise<{ ok: true; pass: GymPass }> {
  const nowMs = params.nowMs ?? Date.now();
  const authActor = await authorizeQrGenerator(adapter, actor, nowMs);
  const code = `ALBA-${randomCodeSegment(4)}-${randomCodeSegment(4)}-${randomCodeSegment(4)}`;
  const cleanLabel =
    cleanLine(params.label, SCHEMA_BOUNDS.MAX_PASS_LABEL) || 'Pase QR Único Alba Fitness';
  const rawGymId = typeof params.gymId === 'string' ? params.gymId.trim() : '';
  const gymId = rawGymId && SAFE_ID_RE.test(rawGymId) ? rawGymId : DEFAULT_GYM_ID;
  const singleUse = params.singleUse === false ? false : true;
  const rawHours = Number(params.expiryHours);
  const expiryHours = Number.isFinite(rawHours) ? Math.max(1, Math.min(720, Math.round(rawHours))) : 72;
  const expiresAtMs = nowMs + expiryHours * 3_600_000;

  await adapter.createGymPass({
    code,
    label: cleanLabel,
    active: true,
    gymId,
    singleUse,
    status: 'disponible',
    createdBy: authActor.email,
    expiresAtMs,
  });

  await adapter.recordAuditLog({
    actorUid: authActor.uid,
    actorEmail: authActor.email,
    actorRole: authActor.role,
    action: 'create_gym_pass',
    targetCollection: 'gymPasses',
    targetId: code,
    summary: `QR ${singleUse ? 'único' : 'multi'} para sede ${gymId}`,
  });

  return {
    ok: true,
    pass: {
      code,
      label: cleanLabel,
      active: true,
      gymId,
      singleUse,
      status: 'disponible',
      expiresAt: expiresAtMs,
      createdBy: authActor.email,
    },
  };
}

export async function adminToggleGymPassOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: { code?: unknown; active?: unknown; nowMs?: number }
): Promise<{ ok: true; code: string; active: boolean; status: 'disponible' | 'revocado' }> {
  const nowMs = params.nowMs ?? Date.now();
  const authActor = await authorizeQrGenerator(adapter, actor, nowMs);
  const safeCode = assertValidDocId(params.code, 'pase QR');
  if (safeCode.length < 12 || safeCode.length > SCHEMA_BOUNDS.MAX_PASS_CODE) {
    throw new Error('INVALID_INPUT: Código de pase QR inválido.');
  }
  const existing = await adapter.getGymPassByCode(safeCode);
  if (!existing) {
    throw new Error('NOT_FOUND: Pase QR no encontrado.');
  }
  if (existing.status === 'utilizado') {
    throw new Error('CONFLICT: No se puede modificar un pase QR que ya fue utilizado.');
  }
  const nextActive = Boolean(params.active);
  const expMs = toMs(existing.expiresAt);
  if (nextActive && expMs !== null && nowMs > expMs) {
    throw new Error('CONFLICT: No se puede reactivar un pase QR que ya expiró.');
  }
  const nextStatus: 'disponible' | 'revocado' = nextActive ? 'disponible' : 'revocado';

  await adapter.toggleGymPass({ code: safeCode, active: nextActive, status: nextStatus });
  await adapter.recordAuditLog({
    actorUid: authActor.uid,
    actorEmail: authActor.email,
    actorRole: authActor.role,
    action: nextActive ? 'activate_gym_pass' : 'revoke_gym_pass',
    targetCollection: 'gymPasses',
    targetId: safeCode,
    summary: `Pase QR ${safeCode} -> ${nextStatus}`,
  });

  return { ok: true, code: safeCode, active: nextActive, status: nextStatus };
}

export async function adminGrantStaffAccessOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: {
    email: unknown;
    label?: unknown;
    gymId?: unknown;
    permissions?: Partial<StaffPermissions>;
    expiryDays?: unknown;
    nowMs?: number;
  }
): Promise<{ ok: true; staff: UserControlStaffMember }> {
  const nowMs = params.nowMs ?? Date.now();
  const cleanEmail = normalizeStaffEmailStrict(params.email);
  const cleanLabel = cleanLine(params.label, SCHEMA_BOUNDS.MAX_STAFF_LABEL, 'Staff') || 'Staff';
  const rawGym = typeof params.gymId === 'string' ? params.gymId.trim() : '';
  const cleanGym = rawGym && SAFE_ID_RE.test(rawGym) ? rawGym : DEFAULT_GYM_ID;
  const perms: StaffPermissions = {
    canManageMembers: params.permissions?.canManageMembers !== false,
    canAssignRoutines: params.permissions?.canAssignRoutines !== false,
    canScanQr: params.permissions?.canScanQr !== false,
    canGenerateQr: Boolean(params.permissions?.canGenerateQr),
    canManageBilling: Boolean(params.permissions?.canManageBilling),
  };
  const rawExpiry = Number(params.expiryDays);
  const expiryDays = Number.isFinite(rawExpiry) && rawExpiry > 0 ? Math.min(365, Math.round(rawExpiry)) : 0;
  const expiresAtMs = expiryDays > 0 ? nowMs + expiryDays * 86_400_000 : null;

  await adapter.upsertStaffMember({
    email: cleanEmail,
    label: cleanLabel,
    active: true,
    gymId: cleanGym,
    permissions: perms,
    expiresAtMs,
    status: 'active',
    grantedByEmail: ADMIN_EMAIL,
    updatedAtMs: nowMs,
  });

  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: 'grant_staff_access',
    targetCollection: 'userControlStaff',
    targetId: cleanEmail,
    summary: `Staff autorizado (${cleanGym}) para ${cleanEmail}`,
  });

  return {
    ok: true,
    staff: {
      email: cleanEmail,
      label: cleanLabel,
      active: true,
      gymId: cleanGym,
      permissions: perms,
      expiresAt: expiresAtMs ?? undefined,
      status: 'active',
      grantedByEmail: ADMIN_EMAIL,
    },
  };
}

export async function adminToggleStaffAccessOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: { email?: unknown; active?: unknown }
): Promise<{ ok: true; email: string; active: boolean }> {
  const cleanEmail = normalizeStaffEmailStrict(params.email);
  const nextActive = Boolean(params.active);
  const updated = await adapter.updateStaffActive({
    email: cleanEmail,
    active: nextActive,
    status: nextActive ? 'active' : 'revoked',
  });
  if (!updated) {
    throw new Error('NOT_FOUND: El integrante de personal especificado no existe.');
  }
  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: nextActive ? 'reactivate_staff_access' : 'pause_staff_access',
    targetCollection: 'userControlStaff',
    targetId: cleanEmail,
    summary: `${cleanEmail} -> ${nextActive ? 'activo' : 'pausado'}`,
  });
  return { ok: true, email: cleanEmail, active: nextActive };
}

export async function adminRevokeStaffAccessOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: { email?: unknown }
): Promise<{ ok: true; email: string; revoked: true }> {
  const cleanEmail = normalizeStaffEmailStrict(params.email);
  await adapter.deleteStaffMember(cleanEmail);
  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: 'revoke_staff_access',
    targetCollection: 'userControlStaff',
    targetId: cleanEmail,
    summary: `Acceso revocado para ${cleanEmail}`,
  });
  return { ok: true, email: cleanEmail, revoked: true };
}

export async function adminSaveGymEntityOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: {
    id?: unknown;
    name: unknown;
    city?: unknown;
    country?: unknown;
    eliteMonthlyPriceUsd?: unknown;
    active?: unknown;
  }
): Promise<{ ok: true; gym: GymEntity }> {
  const cleanName = cleanLine(params.name, SCHEMA_BOUNDS.MAX_GYM_NAME);
  if (!cleanName) {
    throw new Error('INVALID_INPUT: Ingresa el nombre del gimnasio o sede.');
  }
  const rawSlug = cleanName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const rawId = typeof params.id === 'string' ? params.id.trim() : '';
  const gymId = rawId && SAFE_ID_RE.test(rawId) ? rawId : rawSlug || `gym-${randomCodeSegment(6).toLowerCase()}`;
  const rawPrice = Number(params.eliteMonthlyPriceUsd);
  const price = Math.round(
    (Math.max(5, Math.min(250, Number.isFinite(rawPrice) ? rawPrice : SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD)) +
      Number.EPSILON) *
      100
  ) / 100;

  const gym: Omit<GymEntity, 'createdAt' | 'updatedAt'> = {
    id: gymId,
    name: cleanName,
    city: cleanLine(params.city, 60, 'Ciudad') || 'Ciudad',
    country: cleanLine(params.country, 60, 'País') || 'Global',
    active: params.active === false ? false : true,
    eliteMonthlyPriceUsd: price,
    ownerEmail: ADMIN_EMAIL,
  };

  await adapter.saveGymEntity(gym);
  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: 'save_gym',
    targetCollection: 'gyms',
    targetId: gymId,
    summary: `Sede ${gym.name} ($${gym.eliteMonthlyPriceUsd}/mes)`,
  });

  return { ok: true, gym };
}

export async function adminCreateCoachInviteOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: { email?: unknown; label?: unknown; gymId?: unknown; expiryDays?: unknown; nowMs?: number }
): Promise<{ ok: true; invite: CoachInvite }> {
  const nowMs = params.nowMs ?? Date.now();
  const cleanEmail = cleanLine(params.email, SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) {
    throw new Error('INVALID_INPUT: Ingresa un correo electrónico válido para el entrenador.');
  }
  const code = `COACH-${randomCodeSegment(4)}-${randomCodeSegment(4)}`;
  const rawGym = typeof params.gymId === 'string' ? params.gymId.trim() : '';
  const gymId = rawGym && SAFE_ID_RE.test(rawGym) ? rawGym : DEFAULT_GYM_ID;
  const rawExp = Number(params.expiryDays);
  const expiryDays = Number.isFinite(rawExp) ? Math.max(1, Math.min(30, Math.round(rawExp))) : 7;
  const expiresAtMs = nowMs + expiryDays * 86_400_000;
  const cleanLabel = cleanLine(params.label, SCHEMA_BOUNDS.MAX_STAFF_LABEL, 'Coach Certificado') || 'Coach Certificado';

  await adapter.createCoachInvite({
    code,
    email: cleanEmail,
    label: cleanLabel,
    gymId,
    status: 'pending',
    invitedByEmail: ADMIN_EMAIL,
    expiresAtMs,
  });

  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: 'create_coach_invite',
    targetCollection: 'coachInvites',
    targetId: code,
    summary: `Invitación coach ${cleanEmail} (${gymId})`,
  });

  return {
    ok: true,
    invite: {
      code,
      email: cleanEmail,
      label: cleanLabel,
      gymId,
      status: 'pending',
      invitedByEmail: ADMIN_EMAIL,
      expiresAt: expiresAtMs,
    },
  };
}

export async function adminRevokeCoachInviteOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: { code?: unknown }
): Promise<{ ok: true; code: string; status: 'revoked' }> {
  const safeCode = assertValidDocId(params.code, 'invitación de coach');
  const existing = await adapter.getCoachInvite(safeCode);
  if (!existing) {
    throw new Error('NOT_FOUND: Invitación de entrenador no encontrada.');
  }
  await adapter.revokeCoachInvite(safeCode);
  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: 'revoke_coach_invite',
    targetCollection: 'coachInvites',
    targetId: safeCode,
    summary: `Invitación coach revocada (${safeCode})`,
  });
  return { ok: true, code: safeCode, status: 'revoked' };
}

export async function adminAssignCoachAthleteOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: {
    coachUid?: unknown;
    coachEmail?: unknown;
    athleteUid?: unknown;
    athleteName?: unknown;
    gymId?: unknown;
  }
): Promise<{ ok: true; link: CoachAthleteLink }> {
  const coachUid = assertValidDocId(params.coachUid, 'coach');
  const athleteUid = assertValidDocId(params.athleteUid, 'atleta');
  if (coachUid === athleteUid) {
    throw new Error('INVALID_INPUT: Un entrenador no puede asignarse a sí mismo como atleta.');
  }
  const [coachUser, athleteUser] = await Promise.all([
    adapter.getUserById(coachUid),
    adapter.getUserById(athleteUid),
  ]);
  if (!coachUser) {
    throw new Error('NOT_FOUND: No encontramos el perfil del coach.');
  }
  if (!athleteUser) {
    throw new Error('NOT_FOUND: No encontramos el perfil del atleta.');
  }
  const rawGym = typeof params.gymId === 'string' ? params.gymId.trim() : '';
  const gymId = rawGym && SAFE_ID_RE.test(rawGym) ? rawGym : DEFAULT_GYM_ID;
  const link: Omit<CoachAthleteLink, 'createdAt' | 'updatedAt'> = {
    id: athleteUid,
    coachUid,
    coachEmail:
      cleanLine(params.coachEmail || coachUser.email, SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase() ||
      coachUid,
    athleteUid,
    athleteName:
      cleanLine(params.athleteName || athleteUser.displayName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME, 'Atleta') ||
      'Atleta',
    gymId,
    active: true,
    assignedByEmail: ADMIN_EMAIL,
  };

  await adapter.assignCoachAthlete(link);
  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: 'assign_coach_athlete',
    targetCollection: 'coachAthletes',
    targetId: athleteUid,
    summary: `Atleta ${link.athleteName} asignado al coach ${coachUser.displayName}`,
  });

  return { ok: true, link };
}

export async function adminRevokeCoachAthleteOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: { athleteUid?: unknown }
): Promise<{ ok: true; athleteUid: string }> {
  const athleteUid = assertValidDocId(params.athleteUid, 'atleta');
  await adapter.revokeCoachAthlete(athleteUid);
  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: 'revoke_coach_athlete',
    targetCollection: 'coachAthletes',
    targetId: athleteUid,
    summary: `Vínculo coach-atleta revocado (${athleteUid})`,
  });
  return { ok: true, athleteUid };
}

export async function adminCreditCreatorLedgerOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: {
    targetUid: unknown;
    kind: unknown;
    grossUsd: unknown;
    platformCommissionPct?: unknown;
    sourceSummary: unknown;
    idempotencyKey?: unknown;
  }
): Promise<{ ok: true; entry: CreatorLedgerEntry }> {
  const safeTargetUid = assertValidDocId(params.targetUid, 'creador');
  const kind = params.kind as CreatorLedgerKind;
  if (!VALID_LEDGER_KINDS.has(kind)) {
    throw new Error('INVALID_INPUT: Tipo de movimiento del ledger inválido.');
  }
  const cleanSummary = cleanLine(params.sourceSummary, SCHEMA_BOUNDS.MAX_CREATOR_LEDGER_NOTE);
  if (!cleanSummary) {
    throw new Error('INVALID_INPUT: Describe el concepto de la asignación o reverso.');
  }
  const rawGross = Number(params.grossUsd);
  if (!Number.isFinite(rawGross) || rawGross < 0.01 || rawGross > 50000) {
    throw new Error('INVALID_INPUT: El monto bruto debe estar entre $0.01 y $50,000 USD.');
  }
  const targetUser = await adapter.getUserById(safeTargetUid);
  if (!targetUser) {
    throw new Error('NOT_FOUND: Creador destino no encontrado.');
  }

  const rawPct = Number(params.platformCommissionPct);
  const cleanPct = Number.isFinite(rawPct) ? Math.min(50, Math.max(5, rawPct)) : 20;
  const roundedPct = Math.round((cleanPct + Number.EPSILON) * 100) / 100;
  const breakdown = computeCommissionBreakdown(rawGross, roundedPct);

  const rawKey = typeof params.idempotencyKey === 'string' ? params.idempotencyKey.trim() : '';
  const cleanKey =
    rawKey && SAFE_ID_RE.test(rawKey)
      ? rawKey.slice(0, 64)
      : `led-${Date.now().toString(36)}-${randomCodeSegment(4).toLowerCase()}`;
  const entryId = cleanKey.startsWith('led-') ? cleanKey : `led-${cleanKey}`;

  const entry: Omit<CreatorLedgerEntry, 'createdAt'> = {
    id: entryId,
    userId: safeTargetUid,
    kind,
    grossUsd: breakdown.grossUsd,
    platformCommissionPct: roundedPct,
    commissionUsd: breakdown.commissionUsd,
    netCreatorUsd: breakdown.netCreatorUsd,
    sourceSummary: cleanSummary,
    idempotencyKey: cleanKey,
    createdByAdminEmail: ADMIN_EMAIL,
  };

  await adapter.createCreatorLedgerEntry(entry);
  const isDebit =
    kind === 'refund' ||
    kind === 'chargeback' ||
    kind === 'invalid_traffic_adjustment' ||
    kind === 'tax_withholding';

  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: `creator_ledger_${kind}`,
    targetCollection: `users/${safeTargetUid}/creatorLedger`,
    targetId: entryId,
    summary: `${isDebit ? '-' : '+'}$${entry.netCreatorUsd.toFixed(2)} USD a ${targetUser.displayName}`,
  });

  return { ok: true, entry };
}

export async function adminReviewLegacyPayoutOnServer(
  adapter: AdminOperationsAdapter,
  actor: { uid: string; email: string },
  params: { requestId?: unknown; nextStatus?: unknown; adminNote?: unknown }
): Promise<{
  ok: true;
  requestId: string;
  status: Extract<CreatorPayoutStatus, 'in_review' | 'approved' | 'processing' | 'paid' | 'rejected'>;
  adminNote: string;
}> {
  const safeReqId = assertValidDocId(params.requestId, 'solicitud');
  const nextStatus = params.nextStatus as Extract<
    CreatorPayoutStatus,
    'in_review' | 'approved' | 'processing' | 'paid' | 'rejected'
  >;
  if (!VALID_LEGACY_PAYOUT_REVIEW_STATUSES.has(nextStatus)) {
    throw new Error('INVALID_INPUT: Estado de revisión de pago inválido.');
  }
  const existing = await adapter.getLegacyPayoutRequest(safeReqId);
  if (!existing) {
    throw new Error('NOT_FOUND: Solicitud de liquidación no encontrada.');
  }
  if (existing.status === 'paid' || existing.status === 'rejected') {
    throw new Error('FINALIZED: Esta solicitud ya fue cerrada y no puede reabrirse.');
  }
  const cleanNote = cleanLine(params.adminNote, SCHEMA_BOUNDS.MAX_CREATOR_LEDGER_NOTE);
  await adapter.updateLegacyPayoutRequest({
    requestId: safeReqId,
    status: nextStatus,
    adminNote: cleanNote,
  });
  await adapter.recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorRole: 'admin',
    action: `legacy_payout_${nextStatus}`,
    targetCollection: 'creatorPayoutRequests',
    targetId: safeReqId,
    summary: `Solicitud histórica ${safeReqId} (${existing.creatorName}) -> ${nextStatus}`,
  });

  return { ok: true, requestId: safeReqId, status: nextStatus, adminNote: cleanNote };
}

function projectUserSnapshot(uid: string, raw: Record<string, unknown>): AdminTargetUserSnapshot {
  const tier = VALID_TIERS.has(raw.membershipTier as MembershipTier)
    ? (raw.membershipTier as MembershipTier)
    : 'promedio';
  const proStatus = VALID_PRO_STATUSES.has(raw.proStatus as ProStatus)
    ? (raw.proStatus as ProStatus)
    : 'none';
  const role: AppRole =
    raw.role === 'admin' || raw.role === 'staff' || raw.role === 'coach' ? raw.role : 'user';
  return {
    uid,
    email: typeof raw.email === 'string' ? raw.email : '',
    displayName: cleanLine(raw.displayName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME, 'Atleta') || 'Atleta',
    role,
    membershipTier: tier,
    proStatus,
    proExpiresAtMs: toMs(raw.proExpiresAt),
  };
}

export function createFirestoreAdminOperationsAdapter(adminDb: Firestore): AdminOperationsAdapter {
  return {
    getStaffByEmail: async (emailLower) => {
      const snap = await adminDb.collection('userControlStaff').doc(emailLower).get();
      if (!snap.exists) return null;
      const raw = (snap.data() || {}) as Record<string, unknown>;
      const perms =
        raw.permissions && typeof raw.permissions === 'object'
          ? (raw.permissions as Record<string, unknown>)
          : {};
      return {
        email: typeof raw.email === 'string' ? raw.email.toLowerCase() : emailLower,
        label: cleanLine(raw.label, SCHEMA_BOUNDS.MAX_STAFF_LABEL),
        active: raw.active === true,
        gymId: typeof raw.gymId === 'string' && SAFE_ID_RE.test(raw.gymId) ? raw.gymId : DEFAULT_GYM_ID,
        permissions: {
          canManageMembers: perms.canManageMembers !== false,
          canAssignRoutines: perms.canAssignRoutines !== false,
          canScanQr: perms.canScanQr !== false,
          canGenerateQr: Boolean(perms.canGenerateQr),
          canManageBilling: Boolean(perms.canManageBilling),
        },
        expiresAtMs: toMs(raw.expiresAt),
        status:
          raw.status === 'revoked' || raw.status === 'expired'
            ? raw.status
            : raw.active === true
            ? 'active'
            : 'revoked',
        grantedByEmail: typeof raw.grantedByEmail === 'string' ? raw.grantedByEmail : ADMIN_EMAIL,
      };
    },

    getUserById: async (uid) => {
      const snap = await adminDb.collection('users').doc(uid).get();
      if (!snap.exists) return null;
      return projectUserSnapshot(snap.id, (snap.data() || {}) as Record<string, unknown>);
    },

    listProUsers: async () => {
      const snap = await adminDb.collection('users').where('membershipTier', '==', 'pro').get();
      return snap.docs.map((d) => projectUserSnapshot(d.id, (d.data() || {}) as Record<string, unknown>));
    },

    applyMemberTierChange: async ({
      targetUid,
      membershipTier,
      proStatus,
      subscriptionStatus,
      proExpiresAtMs,
      clearElitePassCode,
      notification,
    }) => {
      const userRef = adminDb.collection('users').doc(targetUid);
      const pubRef = adminDb.collection('publicProfiles').doc(targetUid);
      const batch = adminDb.batch();
      batch.update(userRef, {
        membershipTier,
        proStatus,
        subscriptionStatus,
        proExpiresAt: proExpiresAtMs !== null ? Timestamp.fromMillis(proExpiresAtMs) : null,
        ...(clearElitePassCode ? { elitePassCode: '' } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });

      const pubSnap = await pubRef.get();
      if (pubSnap.exists) {
        const nextVerified =
          membershipTier === 'elite' || (membershipTier === 'pro' && proStatus === 'active');
        batch.update(pubRef, {
          membershipTier,
          isVerifiedPro: nextVerified,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      if (notification) {
        const notifId = `admin-${Date.now().toString(36)}-${randomCodeSegment(4).toLowerCase()}`;
        batch.set(adminDb.collection('users').doc(targetUid).collection('notifications').doc(notifId), {
          userId: targetUid,
          title: cleanLine(notification.title, SCHEMA_BOUNDS.MAX_NOTIF_TITLE),
          message: cleanMultiline(notification.message, SCHEMA_BOUNDS.MAX_NOTIF_MESSAGE),
          daysInactive: 0,
          type: 'coach_nudge',
          read: false,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
    },

    saveMonetizationSettings: async (settings) => {
      await adminDb.collection('gymSettings').doc('monetization').set(
        {
          ...settings,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    },

    listGymPasses: async () => {
      const snap = await adminDb.collection('gymPasses').limit(100).get();
      return snap.docs.map((d) => {
        const raw = (d.data() || {}) as Record<string, unknown>;
        return {
          code: d.id,
          label: cleanLine(raw.label, SCHEMA_BOUNDS.MAX_PASS_LABEL, 'Pase QR Elite'),
          active: Boolean(raw.active),
          gymId: typeof raw.gymId === 'string' && raw.gymId ? raw.gymId : DEFAULT_GYM_ID,
          singleUse: raw.singleUse !== false,
          status:
            raw.status === 'utilizado' || raw.status === 'revocado' || raw.status === 'expirado'
              ? raw.status
              : raw.active
              ? 'disponible'
              : 'revocado',
          createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : ADMIN_EMAIL,
          redeemedByUid: typeof raw.redeemedByUid === 'string' ? raw.redeemedByUid : undefined,
          expiresAt: toMs(raw.expiresAt) ?? undefined,
          createdAt: toMs(raw.createdAt) ?? undefined,
          updatedAt: toMs(raw.updatedAt) ?? undefined,
        };
      });
    },

    createGymPass: async ({ expiresAtMs, ...pass }) => {
      await adminDb.collection('gymPasses').doc(pass.code).set({
        ...pass,
        expiresAt: Timestamp.fromMillis(expiresAtMs),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    },

    getGymPassByCode: async (code) => {
      const snap = await adminDb.collection('gymPasses').doc(code).get();
      if (!snap.exists) return null;
      const raw = (snap.data() || {}) as Record<string, unknown>;
      return {
        code: snap.id,
        label: cleanLine(raw.label, SCHEMA_BOUNDS.MAX_PASS_LABEL),
        active: Boolean(raw.active),
        gymId: typeof raw.gymId === 'string' ? raw.gymId : DEFAULT_GYM_ID,
        singleUse: raw.singleUse !== false,
        status:
          raw.status === 'utilizado' || raw.status === 'revocado' || raw.status === 'expirado'
            ? raw.status
            : raw.active
            ? 'disponible'
            : 'revocado',
        createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : ADMIN_EMAIL,
        redeemedByUid: typeof raw.redeemedByUid === 'string' ? raw.redeemedByUid : undefined,
      };
    },

    toggleGymPass: async ({ code, active, status }) => {
      await adminDb.collection('gymPasses').doc(code).update({
        active,
        status,
        updatedAt: FieldValue.serverTimestamp(),
      });
    },

    upsertStaffMember: async ({ expiresAtMs, updatedAtMs: _u, ...staff }) => {
      const ref = adminDb.collection('userControlStaff').doc(staff.email);
      const snap = await ref.get();
      await ref.set(
        {
          ...staff,
          ...(expiresAtMs !== null ? { expiresAt: Timestamp.fromMillis(expiresAtMs) } : { expiresAt: null }),
          ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    },

    updateStaffActive: async ({ email, active, status }) => {
      const ref = adminDb.collection('userControlStaff').doc(email);
      const snap = await ref.get();
      if (!snap.exists) return false;
      await ref.update({
        active,
        status,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    },

    deleteStaffMember: async (email) => {
      await adminDb.collection('userControlStaff').doc(email).delete();
    },

    saveGymEntity: async (gym) => {
      const ref = adminDb.collection('gyms').doc(gym.id);
      const snap = await ref.get();
      await ref.set(
        {
          ...gym,
          ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    },

    createCoachInvite: async ({ expiresAtMs, ...invite }) => {
      await adminDb.collection('coachInvites').doc(invite.code).set({
        ...invite,
        expiresAt: Timestamp.fromMillis(expiresAtMs),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    },

    getCoachInvite: async (code) => {
      const snap = await adminDb.collection('coachInvites').doc(code).get();
      if (!snap.exists) return null;
      const raw = (snap.data() || {}) as Record<string, unknown>;
      return {
        code: snap.id,
        email: cleanLine(raw.email, SCHEMA_BOUNDS.MAX_STAFF_EMAIL),
        label: cleanLine(raw.label, SCHEMA_BOUNDS.MAX_STAFF_LABEL),
        gymId: cleanLine(raw.gymId, 64, DEFAULT_GYM_ID),
        status:
          raw.status === 'accepted' || raw.status === 'revoked' || raw.status === 'expired'
            ? raw.status
            : 'pending',
        invitedByEmail: cleanLine(raw.invitedByEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL, ADMIN_EMAIL),
      };
    },

    revokeCoachInvite: async (code) => {
      await adminDb.collection('coachInvites').doc(code).update({
        status: 'revoked',
        updatedAt: FieldValue.serverTimestamp(),
      });
    },

    assignCoachAthlete: async (link) => {
      const ref = adminDb.collection('coachAthletes').doc(link.athleteUid);
      const snap = await ref.get();
      await ref.set(
        {
          ...link,
          ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    },

    revokeCoachAthlete: async (athleteUid) => {
      await adminDb.collection('coachAthletes').doc(athleteUid).delete();
    },

    createCreatorLedgerEntry: async (entry) => {
      await adminDb
        .collection('users')
        .doc(entry.userId)
        .collection('creatorLedger')
        .doc(entry.id)
        .set({
          ...entry,
          createdAt: FieldValue.serverTimestamp(),
        });
    },

    listLegacyPayoutRequests: async () => {
      const snap = await adminDb.collection('creatorPayoutRequests').limit(80).get();
      return snap.docs
        .map((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : '',
            creatorName: typeof raw.creatorName === 'string' ? raw.creatorName : 'Atleta',
            creatorUsername: typeof raw.creatorUsername === 'string' ? raw.creatorUsername : 'atleta',
            requestedUsd:
              typeof raw.requestedUsd === 'number' && Number.isFinite(raw.requestedUsd)
                ? raw.requestedUsd
                : 0,
            payoutDestination: typeof raw.payoutDestination === 'string' ? raw.payoutDestination : '',
            status:
              raw.status === 'pending' ||
              raw.status === 'pending_review' ||
              raw.status === 'in_review' ||
              raw.status === 'approved' ||
              raw.status === 'processing' ||
              raw.status === 'paid' ||
              raw.status === 'rejected'
                ? (raw.status as CreatorPayoutStatus)
                : 'pending_review',
            idempotencyKey: typeof raw.idempotencyKey === 'string' ? raw.idempotencyKey : undefined,
            adminNote: typeof raw.adminNote === 'string' ? raw.adminNote : '',
            createdAt: toMs(raw.createdAt) ?? undefined,
            updatedAt: toMs(raw.updatedAt) ?? undefined,
          };
        })
        .sort((a, b) => (toMs(b.createdAt) ?? 0) - (toMs(a.createdAt) ?? 0));
    },

    getLegacyPayoutRequest: async (requestId) => {
      const snap = await adminDb.collection('creatorPayoutRequests').doc(requestId).get();
      if (!snap.exists) return null;
      const raw = (snap.data() || {}) as Record<string, unknown>;
      return {
        id: snap.id,
        userId: typeof raw.userId === 'string' ? raw.userId : '',
        creatorName: typeof raw.creatorName === 'string' ? raw.creatorName : 'Atleta',
        creatorUsername: typeof raw.creatorUsername === 'string' ? raw.creatorUsername : 'atleta',
        requestedUsd:
          typeof raw.requestedUsd === 'number' && Number.isFinite(raw.requestedUsd)
            ? raw.requestedUsd
            : 0,
        payoutDestination: typeof raw.payoutDestination === 'string' ? raw.payoutDestination : '',
        status:
          raw.status === 'pending' ||
          raw.status === 'pending_review' ||
          raw.status === 'in_review' ||
          raw.status === 'approved' ||
          raw.status === 'processing' ||
          raw.status === 'paid' ||
          raw.status === 'rejected'
            ? (raw.status as CreatorPayoutStatus)
            : 'pending_review',
        adminNote: typeof raw.adminNote === 'string' ? raw.adminNote : '',
      };
    },

    updateLegacyPayoutRequest: async ({ requestId, status, adminNote }) => {
      await adminDb.collection('creatorPayoutRequests').doc(requestId).update({
        status,
        adminNote,
        updatedAt: FieldValue.serverTimestamp(),
      });
    },

    recordAuditLog: async (entry) => {
      const logId = `aud-${Date.now().toString(36)}-${randomCodeSegment(5).toLowerCase()}`;
      await adminDb.collection('auditLogs').doc(logId).set({
        id: logId,
        actorUid: entry.actorUid,
        actorEmail: cleanLine(entry.actorEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase(),
        actorRole: entry.actorRole,
        action: cleanLine(entry.action, 60),
        targetCollection: cleanLine(entry.targetCollection, 60),
        targetId: cleanLine(entry.targetId, 128),
        summary: cleanLine(entry.summary, 220),
        createdAt: FieldValue.serverTimestamp(),
      });
    },

    listAuditLogs: async () => {
      const snap = await adminDb
        .collection('auditLogs')
        .orderBy('createdAt', 'desc')
        .limit(80)
        .get();
      return snap.docs.map((d) => {
        const raw = (d.data() || {}) as Record<string, unknown>;
        const role: AppRole =
          raw.actorRole === 'admin' || raw.actorRole === 'coach' || raw.actorRole === 'staff'
            ? raw.actorRole
            : 'user';
        return {
          id: d.id,
          actorUid: String(raw.actorUid || ''),
          actorEmail: cleanLine(raw.actorEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL),
          actorRole: role,
          action: cleanLine(raw.action, 60),
          targetCollection: cleanLine(raw.targetCollection, 60),
          targetId: cleanLine(raw.targetId, 128),
          summary: cleanLine(raw.summary, 220),
          createdAt: toMs(raw.createdAt) ?? undefined,
        };
      });
    },
  };
}
