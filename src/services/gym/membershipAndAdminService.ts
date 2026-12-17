import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, requireVerifiedSession } from '../../firebase';
import {
  ADMIN_EMAIL,
  DEFAULT_GYM_ID,
  GymPass,
  MembershipTier,
  MonetizationSettings,
  ProStatus,
  RoutineDiscipline,
  SCHEMA_BOUNDS,
  UserControlStaffMember,
  UserProfile,
  WorkoutRoutine,
} from '../../types';
import { resolveEffectiveMonetization } from '../../utils/creatorEngine';
import { mfaApiRequest } from './accountAndMfaClientService';
import {
  assertAllowedEnum,
  assertValidDocId,
  DEFAULT_MONETIZATION_SETTINGS,
  extractQrPassCode,
  generateShortId,
  projectGymPass,
  projectUserProfile,
  SAFE_ID_PATTERN,
  sanitizeHttpsUrl,
  sanitizeMultilineText,
  sanitizeSingleLineText,
  VALID_MEMBERSHIP_TIERS,
  VALID_PRO_STATUS,
  VALID_ROUTINE_DISCIPLINES,
  VALID_ROUTINE_FOCUS,
  VALID_ROUTINE_PHASES,
  validateAndSanitizeExercisesStrict,
  validateIntervalConfig,
  validateScheduledDaysStrict,
} from './validatorsAndNormalizers';

// --- Coach / Admin Functions ---
export async function fetchAllMembersForCoach(): Promise<UserProfile[]> {
  requireVerifiedSession();
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs.map((d) =>
      projectUserProfile(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendCoachNudgeToMember(
  targetUid: string,
  title: string,
  message: string,
  daysInactive: number
): Promise<void> {
  requireVerifiedSession(targetUid);
  const safeTargetUid = assertValidDocId(targetUid, 'atleta');
  const notifId = `coach-${Date.now().toString(36)}-${generateShortId(4)}`;
  const path = `users/${safeTargetUid}/notifications/${notifId}`;
  const cleanTitle =
    sanitizeSingleLineText(title, SCHEMA_BOUNDS.MAX_NOTIF_TITLE) || 'Mensaje de tu Coach';
  const cleanMessage =
    sanitizeMultilineText(message, SCHEMA_BOUNDS.MAX_NOTIF_MESSAGE) ||
    'Tu entrenador te espera hoy en el gimnasio.';
  try {
    await setDoc(doc(db, 'users', safeTargetUid, 'notifications', notifId), {
      userId: safeTargetUid,
      title: cleanTitle,
      message: cleanMessage,
      daysInactive: Math.max(0, Math.min(365, Math.round(daysInactive))),
      type: 'coach_nudge',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function assignCoachRoutineToMember(
  targetUid: string,
  routine: Omit<WorkoutRoutine, 'id' | 'userId' | 'assignedByCoach' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  requireVerifiedSession(targetUid);
  const safeTargetUid = assertValidDocId(targetUid, 'atleta');
  const focus = assertAllowedEnum(routine.focus, VALID_ROUTINE_FOCUS, 'enfoque');
  const discipline = assertAllowedEnum(
    routine.discipline || (focus as RoutineDiscipline),
    VALID_ROUTINE_DISCIPLINES,
    'disciplina'
  );
  const phaseLabel = assertAllowedEnum(
    routine.phaseLabel || '',
    VALID_ROUTINE_PHASES,
    'fase de rutina'
  );
  const cleanIntervals = validateIntervalConfig(routine.intervals);
  const routineId = `coach-rt-${Date.now().toString(36)}-${generateShortId(4)}`;
  const path = `users/${safeTargetUid}/routines/${routineId}`;
  const cleanExercises = validateAndSanitizeExercisesStrict(routine.exercises);
  const scheduledDays = validateScheduledDaysStrict(routine.scheduledDays || []);
  const rawMinutes = Number.isFinite(routine.estimatedMinutes) ? routine.estimatedMinutes : 45;
  try {
    await setDoc(doc(db, 'users', safeTargetUid, 'routines', routineId), {
      userId: safeTargetUid,
      title:
        sanitizeSingleLineText(routine.title, SCHEMA_BOUNDS.MAX_ROUTINE_TITLE) ||
        'Rutina Coach',
      focus,
      discipline,
      phaseLabel,
      scheduledDays,
      estimatedMinutes: Math.min(
        SCHEMA_BOUNDS.MAX_ROUTINE_MIN,
        Math.max(SCHEMA_BOUNDS.MIN_ROUTINE_MIN, Math.round(rawMinutes))
      ),
      ...(cleanIntervals ? { intervals: cleanIntervals } : {}),
      exercises: cleanExercises,
      assignedByCoach: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Monetization, Dynamic Pro Pricing, Creator Program & Exclusive QR Elite Functions ---
export function subscribeMonetizationSettings(
  onData: (settings: MonetizationSettings) => void
): () => void {
  const ref = doc(db, 'gymSettings', 'monetization');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_MONETIZATION_SETTINGS);
        return;
      }
      const data = snap.data() as Partial<MonetizationSettings>;
      const resolved = resolveEffectiveMonetization(data);
      onData({
        adsEnabled: typeof data.adsEnabled === 'boolean' ? data.adsEnabled : true,
        adTitle:
          sanitizeSingleLineText(data.adTitle || '', SCHEMA_BOUNDS.MAX_AD_TITLE) ||
          DEFAULT_MONETIZATION_SETTINGS.adTitle,
        adDescription:
          sanitizeMultilineText(data.adDescription || '', SCHEMA_BOUNDS.MAX_AD_DESC) ||
          DEFAULT_MONETIZATION_SETTINGS.adDescription,
        adCtaText:
          sanitizeSingleLineText(data.adCtaText || '', SCHEMA_BOUNDS.MAX_AD_CTA) ||
          DEFAULT_MONETIZATION_SETTINGS.adCtaText,
        adTargetUrl: sanitizeHttpsUrl(data.adTargetUrl || ''),
        proPriceUsd: resolved.proPriceUsd,
        eliteMonthlyPriceUsd: resolved.eliteMonthlyPriceUsd,
        proCheckoutUrl: sanitizeHttpsUrl(data.proCheckoutUrl || ''),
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
        updatedAt: data.updatedAt,
      });
    },
    () => {
      onData(DEFAULT_MONETIZATION_SETTINGS);
    }
  );
}

export async function saveMonetizationSettings(
  settings: Omit<MonetizationSettings, 'updatedAt'>
): Promise<void> {
  requireVerifiedSession();
  const resolved = resolveEffectiveMonetization(settings);
  await mfaApiRequest('/api/admin/monetization/settings', {
    method: 'POST',
    body: {
      adsEnabled: Boolean(settings.adsEnabled),
      adTitle:
        sanitizeSingleLineText(settings.adTitle, SCHEMA_BOUNDS.MAX_AD_TITLE) ||
        DEFAULT_MONETIZATION_SETTINGS.adTitle,
      adDescription:
        sanitizeMultilineText(settings.adDescription, SCHEMA_BOUNDS.MAX_AD_DESC) ||
        DEFAULT_MONETIZATION_SETTINGS.adDescription,
      adCtaText:
        sanitizeSingleLineText(settings.adCtaText, SCHEMA_BOUNDS.MAX_AD_CTA) ||
        DEFAULT_MONETIZATION_SETTINGS.adCtaText,
      adTargetUrl: sanitizeHttpsUrl(settings.adTargetUrl),
      proPriceUsd: resolved.proPriceUsd,
      eliteMonthlyPriceUsd: resolved.eliteMonthlyPriceUsd,
      proCheckoutUrl: sanitizeHttpsUrl(settings.proCheckoutUrl),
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
    },
  });
}

export async function redeemEliteQrPass(uid: string, rawQrText: string): Promise<string> {
  requireVerifiedSession(uid);
  assertValidDocId(uid, 'usuario');
  const code = extractQrPassCode(rawQrText);
  if (code.length < 12 || !SAFE_ID_PATTERN.test(code)) {
    throw new Error('Código QR inválido. Escanea el código oficial entregado por el dueño del gym.');
  }
  const res = await mfaApiRequest<{ ok: true; passCode?: string }>('/api/membership/change', {
    method: 'POST',
    body: {
      action: 'redeem_qr',
      qrCode: code,
    },
  });
  return res.passCode || code;
}

export async function requestProSubscription(
  uid: string,
  reference: string,
  expectedPriceUsd: number = SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD
): Promise<void> {
  requireVerifiedSession(uid);
  assertValidDocId(uid, 'usuario');
  const cleanRef = sanitizeSingleLineText(reference, SCHEMA_BOUNDS.MAX_PRO_REFERENCE);
  const priceText = (
    Number.isFinite(expectedPriceUsd) && expectedPriceUsd >= 1
      ? expectedPriceUsd
      : SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD
  ).toFixed(2);
  if (!cleanRef) {
    throw new Error(`Ingresa el número de comprobante o referencia de pago ($${priceText}/mes).`);
  }
  await mfaApiRequest('/api/membership/change', {
    method: 'POST',
    body: {
      action: 'request_pro',
      reference: cleanRef,
    },
  });
}

export function validateStripeCheckoutUrl(rawUrl: string): string {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    throw new Error('Stripe no devolvió una URL de pago válida.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('URL de pago de Stripe inválida.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    !(host === 'checkout.stripe.com' || host.endsWith('.stripe.com'))
  ) {
    throw new Error('El destino de pago devuelto no corresponde a un dominio seguro de Stripe.');
  }
  return parsed.toString();
}

export async function createStripeProCheckoutSession(): Promise<{
  sessionId: string;
  url: string;
}> {
  requireVerifiedSession();
  const res = await mfaApiRequest<{ ok: true; sessionId?: string; url?: string }>(
    '/api/payments/create-checkout-session',
    { method: 'POST' }
  );
  const safeUrl = validateStripeCheckoutUrl(res.url || '');
  return {
    sessionId: typeof res.sessionId === 'string' ? res.sessionId : '',
    url: safeUrl,
  };
}

export async function expireOwnProMembership(uid: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const userPath = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      membershipTier: 'promedio',
      proStatus: 'expired',
      subscriptionStatus: 'expired',
      updatedAt: serverTimestamp(),
    });
    const pubRef = doc(db, 'publicProfiles', safeUid);
    const pubSnap = await getDoc(pubRef);
    if (pubSnap.exists()) {
      await updateDoc(pubRef, {
        membershipTier: 'promedio',
        isVerifiedPro: false,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function cancelOwnProOrEliteMembership(
  uid: string,
  options?: { keepAccessUntilPeriodEnd?: boolean }
): Promise<void> {
  requireVerifiedSession(uid);
  assertValidDocId(uid, 'usuario');
  await mfaApiRequest('/api/membership/change', {
    method: 'POST',
    body: {
      action: 'cancel_membership',
      keepAccessUntilPeriodEnd: options?.keepAccessUntilPeriodEnd !== false,
    },
  });
}

export async function adminUpdateMemberTier(
  targetUid: string,
  tier: MembershipTier,
  proStatus: ProStatus,
  durationDays: number = SCHEMA_BOUNDS.PRO_MONTHLY_DURATION_DAYS
): Promise<{ proExpiresAt: Timestamp | null }> {
  requireVerifiedSession(targetUid);
  const safeTargetUid = assertValidDocId(targetUid, 'atleta');
  const cleanTier = assertAllowedEnum(tier, VALID_MEMBERSHIP_TIERS, 'nivel de membresía');
  const cleanProStatus = assertAllowedEnum(proStatus, VALID_PRO_STATUS, 'estado Pro');
  const safeDays = Math.min(365, Math.max(1, Math.round(durationDays)));
  const res = await mfaApiRequest<{ ok: true; proExpiresAtMs: number | null }>(
    '/api/admin/members/tier',
    {
      method: 'POST',
      body: {
        targetUid: safeTargetUid,
        mode: 'update_tier',
        tier: cleanTier,
        proStatus: cleanProStatus,
        durationDays: safeDays,
      },
    }
  );
  return {
    proExpiresAt: res.proExpiresAtMs !== null ? Timestamp.fromMillis(res.proExpiresAtMs) : null,
  };
}

export async function adminDeactivateUnpaidProMember(member: UserProfile): Promise<Timestamp> {
  requireVerifiedSession(member.uid);
  const safeTargetUid = assertValidDocId(member.uid, 'atleta');
  const res = await mfaApiRequest<{ ok: true; proExpiresAtMs: number | null }>(
    '/api/admin/members/tier',
    {
      method: 'POST',
      body: {
        targetUid: safeTargetUid,
        mode: 'deactivate_unpaid_pro',
      },
    }
  );
  return res.proExpiresAtMs !== null ? Timestamp.fromMillis(res.proExpiresAtMs) : Timestamp.now();
}

export async function adminDeactivateEliteMember(
  member: UserProfile
): Promise<{ membershipTier: MembershipTier; proStatus: ProStatus; proExpiresAt: Timestamp | null }> {
  requireVerifiedSession(member.uid);
  const safeTargetUid = assertValidDocId(member.uid, 'atleta');
  const res = await mfaApiRequest<{
    ok: true;
    membershipTier: MembershipTier;
    proStatus: ProStatus;
    proExpiresAtMs: number | null;
  }>('/api/admin/members/tier', {
    method: 'POST',
    body: {
      targetUid: safeTargetUid,
      mode: 'deactivate_elite',
    },
  });
  return {
    membershipTier: res.membershipTier,
    proStatus: res.proStatus,
    proExpiresAt: res.proExpiresAtMs !== null ? Timestamp.fromMillis(res.proExpiresAtMs) : null,
  };
}

export async function adminDeactivateExpiredProMembers(
  _members?: UserProfile[]
): Promise<number> {
  requireVerifiedSession();
  const res = await mfaApiRequest<{ ok: true; updatedCount: number }>(
    '/api/admin/members/deactivate-expired-pro',
    { method: 'POST' }
  );
  return Number(res.updatedCount) || 0;
}

export async function fetchAdminGymPasses(): Promise<GymPass[]> {
  requireVerifiedSession();
  const res = await mfaApiRequest<{ ok: true; passes: Record<string, unknown>[] }>(
    '/api/admin/gym-passes'
  );
  return (res.passes || []).map((p) =>
    projectGymPass(typeof p.code === 'string' ? p.code : '', p)
  );
}

export async function createAdminGymPass(
  label: string,
  options?: { gymId?: string; singleUse?: boolean; expiryHours?: number }
): Promise<GymPass> {
  requireVerifiedSession();
  const cleanLabel =
    sanitizeSingleLineText(label, SCHEMA_BOUNDS.MAX_PASS_LABEL) ||
    'Pase QR Único Alba Fitness';
  const gymId =
    options?.gymId && SAFE_ID_PATTERN.test(options.gymId) ? options.gymId : DEFAULT_GYM_ID;
  const singleUse = options?.singleUse ?? true;
  const expiryHours = Math.max(1, Math.min(720, Math.round(options?.expiryHours || 72)));
  const res = await mfaApiRequest<{ ok: true; pass: Record<string, unknown> }>(
    '/api/admin/gym-passes',
    {
      method: 'POST',
      body: {
        label: cleanLabel,
        gymId,
        singleUse,
        expiryHours,
      },
    }
  );
  const raw = res.pass || {};
  return projectGymPass(typeof raw.code === 'string' ? raw.code : '', raw);
}

export async function toggleAdminGymPass(code: string, active: boolean): Promise<void> {
  requireVerifiedSession();
  const safeCode = assertValidDocId(code, 'pase QR');
  if (safeCode.length < 12 || safeCode.length > SCHEMA_BOUNDS.MAX_PASS_CODE) {
    throw new Error('Código de pase QR inválido.');
  }
  await mfaApiRequest('/api/admin/gym-passes/toggle', {
    method: 'POST',
    body: { code: safeCode, active: Boolean(active) },
  });
}

// --- Owner-Managed User Control Staff Delegation ---
const STAFF_EMAIL_PATTERN = /^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/;

export function normalizeStaffEmail(rawEmail: string): string {
  const clean = sanitizeSingleLineText(rawEmail || '', SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase();
  if (
    clean.length < 5 ||
    clean.length > SCHEMA_BOUNDS.MAX_STAFF_EMAIL ||
    !STAFF_EMAIL_PATTERN.test(clean)
  ) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  if (clean === ADMIN_EMAIL.toLowerCase()) {
    throw new Error('El correo del propietario principal ya tiene acceso total.');
  }
  return clean;
}

function projectUserControlStaff(
  docId: string,
  raw: Record<string, unknown>
): UserControlStaffMember {
  const perms =
    raw.permissions && typeof raw.permissions === 'object'
      ? (raw.permissions as Record<string, unknown>)
      : {};
  return {
    email: typeof raw.email === 'string' ? raw.email.toLowerCase() : docId.toLowerCase(),
    label: sanitizeSingleLineText(
      typeof raw.label === 'string' ? raw.label : '',
      SCHEMA_BOUNDS.MAX_STAFF_LABEL
    ),
    active: Boolean(raw.active),
    gymId:
      typeof raw.gymId === 'string' && SAFE_ID_PATTERN.test(raw.gymId)
        ? raw.gymId
        : DEFAULT_GYM_ID,
    permissions: {
      canManageMembers: perms.canManageMembers !== false,
      canAssignRoutines: perms.canAssignRoutines !== false,
      canScanQr: perms.canScanQr !== false,
      canGenerateQr: Boolean(perms.canGenerateQr),
      canManageBilling: Boolean(perms.canManageBilling),
    },
    expiresAt: raw.expiresAt,
    status:
      raw.status === 'revoked' || raw.status === 'expired'
        ? raw.status
        : raw.active
        ? 'active'
        : 'revoked',
    grantedByEmail:
      typeof raw.grantedByEmail === 'string' ? raw.grantedByEmail : ADMIN_EMAIL,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function isStaffAccessCurrentlyActive(staff: UserControlStaffMember): boolean {
  if (!staff.active || staff.status === 'revoked') return false;
  const rawExp = staff.expiresAt;
  if (rawExp === null || rawExp === undefined) return true;
  if (typeof rawExp === 'number' && Number.isFinite(rawExp)) {
    return Date.now() <= rawExp;
  }
  if (typeof rawExp === 'object') {
    const maybe = rawExp as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      return Date.now() <= maybe.toMillis();
    }
    if (typeof maybe.seconds === 'number') {
      return Date.now() <= maybe.seconds * 1000;
    }
  }
  return true;
}

export function subscribeOwnUserControlAccess(
  userEmail: string,
  onChange: (hasAccess: boolean) => void,
  onStaffRecord?: (staff: UserControlStaffMember | null) => void
): () => void {
  const clean = (userEmail || '').trim().toLowerCase();
  if (!clean) {
    onChange(false);
    onStaffRecord?.(null);
    return () => {};
  }
  if (clean === ADMIN_EMAIL.toLowerCase()) {
    onChange(true);
    onStaffRecord?.(null);
    return () => {};
  }
  if (
    clean.length < 5 ||
    clean.length > SCHEMA_BOUNDS.MAX_STAFF_EMAIL ||
    !STAFF_EMAIL_PATTERN.test(clean)
  ) {
    onChange(false);
    onStaffRecord?.(null);
    return () => {};
  }

  return onSnapshot(
    doc(db, 'userControlStaff', clean),
    (snap) => {
      if (!snap.exists()) {
        onChange(false);
        onStaffRecord?.(null);
        return;
      }
      const staff = projectUserControlStaff(snap.id, snap.data() as Record<string, unknown>);
      const active = isStaffAccessCurrentlyActive(staff);
      onChange(active);
      onStaffRecord?.(active ? staff : null);
    },
    () => {
      onChange(false);
      onStaffRecord?.(null);
    }
  );
}

export function subscribeAuthorizedStaff(
  onData: (staff: UserControlStaffMember[]) => void
): () => void {
  const path = 'userControlStaff';
  const q = query(collection(db, 'userControlStaff'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectUserControlStaff(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          if (a.active !== b.active) return a.active ? -1 : 1;
          return a.email.localeCompare(b.email);
        });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function grantUserControlAccess(
  rawEmail: string,
  rawLabel = ''
): Promise<UserControlStaffMember> {
  requireVerifiedSession();
  const cleanEmail = normalizeStaffEmail(rawEmail);
  const cleanLabel = sanitizeSingleLineText(rawLabel, SCHEMA_BOUNDS.MAX_STAFF_LABEL);
  const res = await mfaApiRequest<{ ok: true; staff: UserControlStaffMember }>(
    '/api/admin/staff/grant',
    {
      method: 'POST',
      body: {
        email: cleanEmail,
        label: cleanLabel,
        gymId: DEFAULT_GYM_ID,
      },
    }
  );
  return res.staff;
}

export async function toggleUserControlAccess(
  rawEmail: string,
  nextActive: boolean
): Promise<void> {
  requireVerifiedSession();
  const cleanEmail = normalizeStaffEmail(rawEmail);
  await mfaApiRequest('/api/admin/staff/toggle', {
    method: 'POST',
    body: { email: cleanEmail, active: Boolean(nextActive) },
  });
}

export async function revokeUserControlAccess(rawEmail: string): Promise<void> {
  requireVerifiedSession();
  const cleanEmail = normalizeStaffEmail(rawEmail);
  await mfaApiRequest('/api/admin/staff/revoke', {
    method: 'POST',
    body: { email: cleanEmail },
  });
}
