import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, requireVerifiedSession } from '../firebase';
import { mfaApiRequest } from './gym/accountAndMfaClientService';
import { createAiPerfTracker } from '../utils/perf';
import {
  ADMIN_EMAIL,
  type AdminMonetizationOverviewPayload,
  type AdRewardClaim,
  type AlbaCoachResponse,
  type AppRole,
  type AuditLogEntry,
  type CoachAthleteLink,
  type CoachInvite,
  type CommunityPost,
  type CreatorDashboardPayload,
  type CreatorMonetizationStats,
  DEFAULT_GYM_ID,
  type GymEntity,
  type MembershipTier,
  type MonetizationPeriodKey,
  type MonetizationSettings,
  SCHEMA_BOUNDS,
  type StaffPermissions,
  type SubscriptionRecord,
  type UserControlStaffMember,
} from '../types';
import {
  buildViewDedupeId,
  computeBlockSettlementBreakdown,
  evaluateMonetizableVideoView,
  resolveEffectiveMonetization,
} from '../utils/creatorEngine';
import { getTodayKey } from '../utils/fitnessUtils';
import { toTimestampMs } from './gymService';

const SAFE_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;

function cleanLine(raw: unknown, maxLen: number, fallback = ''): string {
  const s = typeof raw === 'string' ? raw : fallback;
  return s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function randomShort(len = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

// --- Multi-Gym Registry (Bootstrapped with Alba Fitness HQ) ---
export async function ensureDefaultAlbaGym(ownerEmail: string): Promise<void> {
  if (ownerEmail.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) return;
  const ref = doc(db, 'gyms', DEFAULT_GYM_ID);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: DEFAULT_GYM_ID,
        name: 'Alba Fitness',
        city: 'Sede Principal',
        country: 'Global',
        active: true,
        eliteMonthlyPriceUsd: SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
        ownerEmail: ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal if rules reject non-admin bootstrap attempt
  }
}

export function subscribeGyms(onData: (gyms: GymEntity[]) => void): () => void {
  const q = query(collection(db, 'gyms'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: GymEntity[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          name: cleanLine(raw.name, SCHEMA_BOUNDS.MAX_GYM_NAME, 'Alba Fitness') || 'Alba Fitness',
          city: cleanLine(raw.city, 60, 'Sede Principal'),
          country: cleanLine(raw.country, 60, 'Global'),
          active: typeof raw.active === 'boolean' ? raw.active : true,
          eliteMonthlyPriceUsd:
            typeof raw.eliteMonthlyPriceUsd === 'number' && Number.isFinite(raw.eliteMonthlyPriceUsd)
              ? Math.max(5, Math.min(250, raw.eliteMonthlyPriceUsd))
              : SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
          ownerEmail: cleanLine(raw.ownerEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL, ADMIN_EMAIL),
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        };
      });
      if (list.length === 0) {
        onData([
          {
            id: DEFAULT_GYM_ID,
            name: 'Alba Fitness',
            city: 'Sede Principal',
            country: 'Global',
            active: true,
            eliteMonthlyPriceUsd: SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
            ownerEmail: ADMIN_EMAIL,
          },
        ]);
        return;
      }
      onData(list);
    },
    () => {
      onData([
        {
          id: DEFAULT_GYM_ID,
          name: 'Alba Fitness',
          city: 'Sede Principal',
          country: 'Global',
          active: true,
          eliteMonthlyPriceUsd: SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
          ownerEmail: ADMIN_EMAIL,
        },
      ]);
    }
  );
}

export async function saveGymEntity(payload: {
  id?: string;
  name: string;
  city: string;
  country: string;
  eliteMonthlyPriceUsd: number;
  active: boolean;
}): Promise<GymEntity> {
  requireVerifiedSession();
  const cleanName = cleanLine(payload.name, SCHEMA_BOUNDS.MAX_GYM_NAME);
  if (!cleanName) throw new Error('Ingresa el nombre del gimnasio o sede.');
  const res = await mfaApiRequest<{ ok: true; gym: GymEntity }>('/api/admin/gyms', {
    method: 'POST',
    body: {
      id: payload.id,
      name: cleanName,
      city: cleanLine(payload.city, 60, 'Ciudad'),
      country: cleanLine(payload.country, 60, 'País'),
      eliteMonthlyPriceUsd: Number(payload.eliteMonthlyPriceUsd) || SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
      active: Boolean(payload.active),
    },
  });
  return res.gym;
}

// --- Coach Invites & Strict Pair Isolation ---
export async function createCoachInvite(payload: {
  email: string;
  label: string;
  gymId?: string;
  expiryDays?: number;
}): Promise<CoachInvite> {
  requireVerifiedSession();
  const cleanEmail = cleanLine(payload.email, SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase();
  if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(cleanEmail)) {
    throw new Error('Ingresa un correo electrónico válido para el entrenador.');
  }
  const res = await mfaApiRequest<{ ok: true; invite: CoachInvite }>('/api/admin/coach-invites', {
    method: 'POST',
    body: {
      email: cleanEmail,
      label: cleanLine(payload.label, SCHEMA_BOUNDS.MAX_STAFF_LABEL, 'Coach Certificado'),
      gymId: payload.gymId && SAFE_ID_RE.test(payload.gymId) ? payload.gymId : DEFAULT_GYM_ID,
      expiryDays: Math.max(1, Math.min(30, Math.round(payload.expiryDays || 7))),
    },
  });
  return res.invite;
}

export function subscribeCoachInvites(onData: (invites: CoachInvite[]) => void): () => void {
  const q = query(collection(db, 'coachInvites'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: CoachInvite[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          code: d.id,
          email: cleanLine(raw.email, SCHEMA_BOUNDS.MAX_STAFF_EMAIL),
          label: cleanLine(raw.label, SCHEMA_BOUNDS.MAX_STAFF_LABEL),
          gymId: cleanLine(raw.gymId, 64, DEFAULT_GYM_ID),
          status:
            raw.status === 'accepted' || raw.status === 'revoked' || raw.status === 'expired'
              ? raw.status
              : 'pending',
          invitedByEmail: cleanLine(raw.invitedByEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL, ADMIN_EMAIL),
          acceptedByUid: typeof raw.acceptedByUid === 'string' ? raw.acceptedByUid : undefined,
          expiresAt: raw.expiresAt,
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        };
      });
      onData(list);
    },
    () => onData([])
  );
}

export async function revokeCoachInvite(code: string): Promise<void> {
  requireVerifiedSession();
  if (!SAFE_ID_RE.test(code)) throw new Error('Código de invitación inválido.');
  await mfaApiRequest('/api/admin/coach-invites/revoke', {
    method: 'POST',
    body: { code },
  });
}

export async function redeemCoachInvite(
  uid: string,
  userEmail: string,
  rawCode: string
): Promise<CoachInvite> {
  requireVerifiedSession(uid);
  const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '');
  if (!SAFE_ID_RE.test(cleanCode)) throw new Error('Código de invitación inválido.');
  const inviteRef = doc(db, 'coachInvites', cleanCode);
  const snap = await getDoc(inviteRef);
  if (!snap.exists()) {
    throw new Error('Invitación de entrenador no encontrada.');
  }
  const raw = snap.data() as Record<string, unknown>;
  const targetEmail = String(raw.email || '').trim().toLowerCase();
  if (targetEmail !== userEmail.trim().toLowerCase()) {
    throw new Error('Esta invitación pertenece a otro correo electrónico.');
  }
  if (raw.status !== 'pending') {
    throw new Error('Esta invitación ya fue utilizada o revocada.');
  }
  const expiresMs = toTimestampMs(raw.expiresAt);
  if (expiresMs !== null && Date.now() > expiresMs) {
    throw new Error('Esta invitación ha expirado. Solicita una nueva al dueño.');
  }

  const gymId = typeof raw.gymId === 'string' && raw.gymId ? raw.gymId : DEFAULT_GYM_ID;
  const batch = writeBatch(db);
  batch.update(inviteRef, {
    status: 'accepted',
    acceptedByUid: uid,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid), {
    role: 'coach',
    homeGymId: gymId,
    coachInviteCode: cleanCode,
    updatedAt: serverTimestamp(),
  });
  const pubRef = doc(db, 'publicProfiles', uid);
  const pubSnap = await getDoc(pubRef);
  if (pubSnap.exists()) {
    batch.update(pubRef, { isCoach: true, updatedAt: serverTimestamp() });
  }
  await batch.commit();

  return {
    code: cleanCode,
    email: targetEmail,
    label: cleanLine(raw.label, SCHEMA_BOUNDS.MAX_STAFF_LABEL),
    gymId,
    status: 'accepted',
    invitedByEmail: cleanLine(raw.invitedByEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL, ADMIN_EMAIL),
    acceptedByUid: uid,
  };
}

export function subscribeCoachAthletes(
  filterCoachUid: string | null,
  onData: (links: CoachAthleteLink[]) => void
): () => void {
  const q = filterCoachUid
    ? query(collection(db, 'coachAthletes'), where('coachUid', '==', filterCoachUid), limit(80))
    : query(collection(db, 'coachAthletes'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const list: CoachAthleteLink[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          coachUid: String(raw.coachUid || ''),
          coachEmail: cleanLine(raw.coachEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL),
          athleteUid: String(raw.athleteUid || d.id),
          athleteName: cleanLine(raw.athleteName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME, 'Atleta'),
          gymId: cleanLine(raw.gymId, 64, DEFAULT_GYM_ID),
          active: raw.active !== false,
          assignedByEmail: cleanLine(raw.assignedByEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL, ADMIN_EMAIL),
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        };
      });
      onData(list);
    },
    () => onData([])
  );
}

export async function assignCoachAthlete(payload: {
  coachUid: string;
  coachEmail: string;
  athleteUid: string;
  athleteName: string;
  gymId?: string;
}): Promise<void> {
  requireVerifiedSession();
  if (!SAFE_ID_RE.test(payload.athleteUid) || !SAFE_ID_RE.test(payload.coachUid)) {
    throw new Error('Identificadores de coach o atleta inválidos.');
  }
  const gymId = payload.gymId && SAFE_ID_RE.test(payload.gymId) ? payload.gymId : DEFAULT_GYM_ID;
  await mfaApiRequest('/api/admin/coach-athletes/assign', {
    method: 'POST',
    body: {
      coachUid: payload.coachUid,
      coachEmail: cleanLine(payload.coachEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase(),
      athleteUid: payload.athleteUid,
      athleteName: cleanLine(payload.athleteName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME, 'Atleta'),
      gymId,
    },
  });
}

export async function revokeCoachAthlete(athleteUid: string): Promise<void> {
  requireVerifiedSession();
  if (!SAFE_ID_RE.test(athleteUid)) return;
  await mfaApiRequest('/api/admin/coach-athletes/revoke', {
    method: 'POST',
    body: { athleteUid },
  });
}

// --- Granular Staff Permissions (RBAC) ---
export async function grantGranularStaffAccess(payload: {
  email: string;
  label: string;
  gymId: string;
  permissions: StaffPermissions;
  expiryDays?: number;
}): Promise<UserControlStaffMember> {
  requireVerifiedSession();
  const cleanEmail = cleanLine(payload.email, SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase();
  if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(cleanEmail) || cleanEmail === ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Correo de personal inválido.');
  }
  const cleanGym = payload.gymId && SAFE_ID_RE.test(payload.gymId) ? payload.gymId : DEFAULT_GYM_ID;
  const cleanLabel = cleanLine(payload.label, SCHEMA_BOUNDS.MAX_STAFF_LABEL, 'Staff');
  const res = await mfaApiRequest<{ ok: true; staff: UserControlStaffMember }>(
    '/api/admin/staff/grant',
    {
      method: 'POST',
      body: {
        email: cleanEmail,
        label: cleanLabel,
        gymId: cleanGym,
        permissions: payload.permissions,
        expiryDays: payload.expiryDays,
      },
    }
  );
  return res.staff;
}

// --- Centralized Subscriptions Ledger ---
export function subscribeMySubscriptions(
  uid: string,
  onData: (records: SubscriptionRecord[]) => void
): () => void {
  const q = query(collection(db, 'subscriptions'), where('userId', '==', uid), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const list: SubscriptionRecord[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const status: SubscriptionRecord['status'] =
            raw.status === 'canceled' || raw.status === 'expired' || raw.status === 'past_due'
              ? raw.status
              : 'active';
          const provider: SubscriptionRecord['provider'] =
            raw.provider === 'stripe_webhook' ||
            raw.provider === 'qr_gym_pass' ||
            raw.provider === 'self_downgrade'
              ? raw.provider
              : 'admin_manual';
          return {
            id: d.id,
            userId: String(raw.userId || uid),
            tier:
              raw.tier === 'elite' || raw.tier === 'pro'
                ? (raw.tier as MembershipTier)
                : 'promedio',
            status,
            provider,
            priceUsd: typeof raw.priceUsd === 'number' ? raw.priceUsd : 0,
            gymId: typeof raw.gymId === 'string' ? raw.gymId : undefined,
            passCode: typeof raw.passCode === 'string' ? raw.passCode : undefined,
            externalRef: typeof raw.externalRef === 'string' ? raw.externalRef : undefined,
            startedAtMs: typeof raw.startedAtMs === 'number' ? raw.startedAtMs : 0,
            expiresAtMs: typeof raw.expiresAtMs === 'number' ? raw.expiresAtMs : undefined,
            canceledAtMs: typeof raw.canceledAtMs === 'number' ? raw.canceledAtMs : undefined,
            updatedAt: raw.updatedAt,
          };
        })
        .sort((a, b) => b.startedAtMs - a.startedAtMs);
      onData(list);
    },
    () => onData([])
  );
}

// --- Rewarded Ad-Free Unlock Claims (24h sin anuncios, verificación en 2 pasos) ---
export function subscribeMyAdRewardClaims(
  uid: string,
  onData: (claims: AdRewardClaim[]) => void
): () => void {
  const q = query(collection(db, 'adRewardClaims'), where('userId', '==', uid), limit(10));
  return onSnapshot(
    q,
    (snap) => {
      const list: AdRewardClaim[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: String(raw.userId || uid),
            source: raw.source === 'promo_trial' ? ('promo_trial' as const) : ('rewarded_video' as const),
            status: raw.status === 'pending' ? ('pending' as const) : ('completed' as const),
            expiresAtMs: typeof raw.expiresAtMs === 'number' ? raw.expiresAtMs : 0,
            startedAt: raw.startedAt,
            createdAt: raw.createdAt,
          };
        })
        .filter((item) => item.status !== 'pending' && item.expiresAtMs > 0)
        .sort((a, b) => b.expiresAtMs - a.expiresAtMs);
      onData(list);
    },
    () => onData([])
  );
}

export async function startAdRewardSession(uid: string): Promise<string> {
  requireVerifiedSession(uid);
  const claimId = `rew-${uid.slice(0, 8)}-${Date.now().toString(36)}-${randomShort(3).toLowerCase()}`;
  await setDoc(doc(db, 'adRewardClaims', claimId), {
    id: claimId,
    userId: uid,
    source: 'rewarded_video',
    status: 'pending',
    expiresAtMs: 0,
    startedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  return claimId;
}

export async function completeAdRewardSession(
  uid: string,
  claimId: string,
  hours = SCHEMA_BOUNDS.DEFAULT_AD_REWARD_HOURS
): Promise<AdRewardClaim> {
  requireVerifiedSession(uid);
  if (!SAFE_ID_RE.test(claimId)) throw new Error('Sesión de recompensa inválida.');
  const safeHours = Math.max(1, Math.min(24, Math.round(hours)));
  const expiresAtMs = Date.now() + safeHours * 3_600_000;
  await updateDoc(doc(db, 'adRewardClaims', claimId), {
    status: 'completed',
    expiresAtMs,
  });
  return {
    id: claimId,
    userId: uid,
    source: 'rewarded_video',
    status: 'completed',
    expiresAtMs,
  };
}

export async function claimAdFreeReward(
  uid: string,
  hours = SCHEMA_BOUNDS.DEFAULT_AD_REWARD_HOURS,
  pendingClaimId?: string
): Promise<AdRewardClaim> {
  requireVerifiedSession(uid);
  if (pendingClaimId && SAFE_ID_RE.test(pendingClaimId)) {
    return completeAdRewardSession(uid, pendingClaimId, hours);
  }
  const claimId = await startAdRewardSession(uid);
  await new Promise((resolve) => setTimeout(resolve, 5200));
  return completeAdRewardSession(uid, claimId, hours);
}

// --- Immutable Audit Logs ---
export async function recordAuditLog(payload: {
  actorUid: string;
  actorEmail: string;
  actorRole: AppRole;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  requireVerifiedSession(payload.actorUid);
  const logId = `aud-${Date.now().toString(36)}-${randomShort(5).toLowerCase()}`;
  const path = `auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorUid: payload.actorUid,
      actorEmail: cleanLine(payload.actorEmail, SCHEMA_BOUNDS.MAX_STAFF_EMAIL).toLowerCase(),
      actorRole: payload.actorRole,
      action: cleanLine(payload.action, 60),
      targetCollection: cleanLine(payload.targetCollection, 60),
      targetId: cleanLine(payload.targetId, 128),
      summary: cleanLine(payload.summary, 220),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  requireVerifiedSession();
  const res = await mfaApiRequest<{ ok: true; logs: AuditLogEntry[] }>('/api/admin/audit-logs');
  return res.logs || [];
}

export type FoodScannerFailureCause =
  | 'timeout'
  | 'cuota'
  | 'json_invalido'
  | 'vacio'
  | 'bloqueado'
  | 'red';

export interface DailyFoodScannerFailureBucket {
  dayKey: string;
  total: number;
  byCause: Record<FoodScannerFailureCause, number>;
  updatedAtMs: number;
}

export interface AdminFoodScannerMetricsPayload {
  todayKey: string;
  today: DailyFoodScannerFailureBucket;
  days: DailyFoodScannerFailureBucket[];
}

export async function fetchAdminFoodScannerMetrics(
  days = 7
): Promise<AdminFoodScannerMetricsPayload> {
  requireVerifiedSession();
  const res = await mfaApiRequest<{ ok: true } & AdminFoodScannerMetricsPayload>(
    `/api/admin/food-scanner-metrics?days=${encodeURIComponent(String(days))}`
  );
  return {
    todayKey: res.todayKey,
    today: res.today,
    days: Array.isArray(res.days) ? res.days : [],
  };
}

export interface BuildChunkMetric {
  file: string;
  kind: 'js' | 'css';
  rawBytes: number;
  gzipBytes: number;
}

export interface AdminPerfChunksPayload {
  available: boolean;
  generatedAt: string | null;
  totalJsBytes: number;
  totalJsGzipBytes: number;
  totalCssBytes: number;
  totalCssGzipBytes: number;
  jsCount: number;
  cssCount: number;
  chunks: BuildChunkMetric[];
}

export async function fetchAdminPerfChunks(): Promise<AdminPerfChunksPayload> {
  requireVerifiedSession();
  const res = await mfaApiRequest<{ ok: true } & AdminPerfChunksPayload>('/api/admin/perf-chunks');
  return {
    available: Boolean(res.available),
    generatedAt: res.generatedAt ?? null,
    totalJsBytes: Number(res.totalJsBytes) || 0,
    totalJsGzipBytes: Number(res.totalJsGzipBytes) || 0,
    totalCssBytes: Number(res.totalCssBytes) || 0,
    totalCssGzipBytes: Number(res.totalCssGzipBytes) || 0,
    jsCount: Number(res.jsCount) || 0,
    cssCount: Number(res.cssCount) || 0,
    chunks: Array.isArray(res.chunks) ? res.chunks : [],
  };
}

// --- Cursor Pagination Helper for Social Feed ---
export async function fetchCommunityPostsPage(params: {
  canViewProElite: boolean;
  pageSize?: number;
  cursorDoc?: QueryDocumentSnapshot | null;
}): Promise<{
  docs: QueryDocumentSnapshot[];
  posts: Partial<CommunityPost>[];
  hasMore: boolean;
}> {
  const pageSize = Math.min(60, Math.max(10, params.pageSize || 30));
  const constraints = [
    params.canViewProElite
      ? where('audience', 'in', ['all_members', 'pro_elite'])
      : where('audience', '==', 'all_members'),
    orderBy('createdAt', 'desc'),
    ...(params.cursorDoc ? [startAfter(params.cursorDoc)] : []),
    limit(pageSize + 1),
  ];
  const snap = await getDocs(query(collection(db, 'communityPosts'), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const sliced = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  return {
    docs: sliced,
    posts: sliced.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Partial<CommunityPost>),
    hasMore,
  };
}

// --- Creator 80/20 View-Block Stats & Anti-Fraud 24h View Log ---
export function subscribeCreatorMonetizationStats(
  creatorId: string,
  onData: (stats: CreatorMonetizationStats) => void
): () => void {
  if (!SAFE_ID_RE.test(creatorId)) {
    onData({
      userId: creatorId,
      unsettledValidViews: 0,
      totalValidAdViews: 0,
      totalOrganicViews: 0,
      settledBlocksCount: 0,
    });
    return () => {};
  }
  const ref = doc(db, 'users', creatorId, 'creatorStats', 'monetization');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({
          userId: creatorId,
          unsettledValidViews: 0,
          totalValidAdViews: 0,
          totalOrganicViews: 0,
          settledBlocksCount: 0,
        });
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      onData({
        userId: creatorId,
        unsettledValidViews: Math.max(0, Math.floor(Number(raw.unsettledValidViews) || 0)),
        totalValidAdViews: Math.max(0, Math.floor(Number(raw.totalValidAdViews) || 0)),
        totalOrganicViews: Math.max(0, Math.floor(Number(raw.totalOrganicViews) || 0)),
        settledBlocksCount: Math.max(0, Math.floor(Number(raw.settledBlocksCount) || 0)),
        updatedAt: raw.updatedAt,
      });
    },
    () => {
      onData({
        userId: creatorId,
        unsettledValidViews: 0,
        totalValidAdViews: 0,
        totalOrganicViews: 0,
        settledBlocksCount: 0,
      });
    }
  );
}

/**
 * Records a verified 24h-deduplicated video watch event in `creatorVideoViews/{dedupeId}`.
 * Note: Client code never writes to `creatorLedger` or increments payout balances directly;
 * settlement requires an Admin settlement action or trusted Cloud Function trigger on `creatorVideoViews`.
 */
export async function recordCreatorVideoView(payload: {
  videoId: string;
  creatorId: string;
  creatorEligible: boolean;
  viewerUid: string;
  viewerTier: MembershipTier;
  isOnline: boolean;
  adCompleted: boolean;
  watchSeconds: number;
  settings?: Partial<MonetizationSettings> | null;
}): Promise<{ recorded: boolean; monetizable: boolean; dedupeId?: string }> {
  requireVerifiedSession(payload.viewerUid);
  const evaluation = evaluateMonetizableVideoView(payload);
  if (!evaluation.countedAsView) {
    return { recorded: false, monetizable: false };
  }
  if (!SAFE_ID_RE.test(payload.videoId) || !SAFE_ID_RE.test(payload.creatorId)) {
    return { recorded: false, monetizable: false };
  }

  const dateKey = getTodayKey();
  const dedupeId = buildViewDedupeId(payload.videoId, payload.viewerUid, dateKey);
  if (!SAFE_ID_RE.test(dedupeId)) {
    return { recorded: false, monetizable: false };
  }

  const ref = doc(db, 'creatorVideoViews', dedupeId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      return { recorded: false, monetizable: false, dedupeId };
    }
    await setDoc(ref, {
      dedupeId,
      videoId: payload.videoId.slice(0, 72),
      creatorId: payload.creatorId,
      viewerUid: payload.viewerUid,
      viewerTier: payload.viewerTier,
      dateKey,
      watchSeconds: Math.max(1, Math.min(3600, Math.round(payload.watchSeconds))),
      adCompleted: Boolean(payload.adCompleted),
      monetizable: evaluation.monetizable,
      createdAt: serverTimestamp(),
    });
    return { recorded: true, monetizable: evaluation.monetizable, dedupeId };
  } catch {
    // Expected on duplicate 24h view (`permission-denied` / `already-exists` on immutable doc)
    return { recorded: false, monetizable: false, dedupeId };
  }
}

export async function adminSettleCreatorViewBlock(payload: {
  creatorId: string;
  unsettledValidViews: number;
  settledBlocksCount: number;
  totalValidAdViews: number;
  totalOrganicViews: number;
  settings?: Partial<MonetizationSettings> | null;
}): Promise<{ blockNumber: number; netCreatorUsd: number; commissionUsd: number }> {
  requireVerifiedSession();
  if (!SAFE_ID_RE.test(payload.creatorId)) {
    throw new Error('Identificador de creador inválido.');
  }
  const config = resolveEffectiveMonetization(payload.settings);
  const blockSize = config.creatorViewsBlockSize;
  const breakdown = computeBlockSettlementBreakdown(config);
  const statsRef = doc(db, 'users', payload.creatorId, 'creatorStats', 'monetization');

  return runTransaction(db, async (tx) => {
    const statsSnap = await tx.get(statsRef);
    const statsData = statsSnap.exists() ? statsSnap.data() : null;

    const currentUnsettled = statsData
      ? Math.max(0, Math.floor(Number(statsData.unsettledValidViews) || 0))
      : Math.max(0, Math.floor(payload.unsettledValidViews));
    const currentSettledBlocks = statsData
      ? Math.max(0, Math.floor(Number(statsData.settledBlocksCount) || 0))
      : Math.max(0, Math.floor(payload.settledBlocksCount));
    const currentTotalAdViews = statsData
      ? Math.max(currentUnsettled, Math.floor(Number(statsData.totalValidAdViews) || 0))
      : Math.max(currentUnsettled, Math.floor(payload.totalValidAdViews));
    const currentTotalOrganicViews = statsData
      ? Math.max(0, Math.floor(Number(statsData.totalOrganicViews) || 0))
      : Math.max(0, Math.floor(payload.totalOrganicViews));

    if (currentUnsettled < blockSize) {
      throw new Error(
        `El creador necesita al menos ${blockSize} vistas válidas pendientes para liquidar un bloque (actual en base de datos: ${currentUnsettled}).`
      );
    }

    const nextBlockNumber = currentSettledBlocks + 1;
    const ledgerId = `block_${payload.creatorId.slice(0, 24)}_${nextBlockNumber}`;
    const ledgerRef = doc(db, 'users', payload.creatorId, 'creatorLedger', ledgerId);
    const existingLedger = await tx.get(ledgerRef);
    if (existingLedger.exists()) {
      throw new Error(
        `El bloque #${nextBlockNumber} ya fue liquidado anteriormente (protección contra doble cobro).`
      );
    }

    const remainingUnsettled = currentUnsettled - blockSize;

    tx.set(ledgerRef, {
      userId: payload.creatorId,
      kind: 'video_views',
      grossUsd: breakdown.grossUsd,
      platformCommissionPct: config.platformCommissionPct,
      commissionUsd: breakdown.commissionUsd,
      netCreatorUsd: breakdown.netCreatorUsd,
      sourceSummary: `Bloque #${nextBlockNumber} (${blockSize} vistas válidas con anuncio · ${config.creatorSharePct}/${config.platformCommissionPct})`,
      blockNumber: nextBlockNumber,
      viewsCounted: blockSize,
      idempotencyKey: ledgerId,
      createdByAdminEmail: ADMIN_EMAIL,
      createdAt: serverTimestamp(),
    });

    tx.set(
      statsRef,
      {
        userId: payload.creatorId,
        unsettledValidViews: remainingUnsettled,
        totalValidAdViews: currentTotalAdViews,
        totalOrganicViews: currentTotalOrganicViews,
        settledBlocksCount: nextBlockNumber,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return {
      blockNumber: nextBlockNumber,
      netCreatorUsd: breakdown.netCreatorUsd,
      commissionUsd: breakdown.commissionUsd,
    };
  });
}

// --- Authoritative Backend Monetization & AI Coach APIs ---

async function getApiBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión para continuar.');
  }
  return user.getIdToken();
}

export async function reportMonetizationAdEvent(payload: {
  adSlot: 'platform_ad' | 'creator_video_ad';
  eventType: 'organic_view' | 'ad_impression' | 'ad_completed';
  postId?: string;
  creatorId?: string;
  sessionId?: string;
  durationWatchedSec?: number;
  surface?: string;
}): Promise<{
  ok: boolean;
  recorded?: boolean;
  fraudFlagged?: boolean;
  status?: string;
  creatorNetEstimatedUsd?: number;
  platformGrossEstimatedUsd?: number;
}> {
  try {
    const token = await getApiBearerToken();
    const res = await fetch('/api/monetization/ad-event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      recorded?: boolean;
      fraudFlagged?: boolean;
      status?: string;
      creatorNetEstimatedUsd?: number;
      platformGrossEstimatedUsd?: number;
    };
    return { ok: Boolean(res.ok && data.ok), ...data };
  } catch {
    return { ok: false };
  }
}

export async function fetchCreatorDashboard(
  period: MonetizationPeriodKey = '30d',
  creatorId?: string
): Promise<CreatorDashboardPayload> {
  const token = await getApiBearerToken();
  const params = new URLSearchParams({ period });
  if (creatorId) params.set('creatorId', creatorId);
  const res = await fetch(`/api/creator/dashboard?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as CreatorDashboardPayload & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'No se pudo cargar el panel de creador.');
  }
  return data;
}

export async function requestVerifiedCreatorPayout(payload: {
  destinationLabel: string;
  method?: string;
  requestedAmountUsd?: number;
  idempotencyKey?: string;
}): Promise<{ ok: boolean; payoutId: string; amountUsd: number; status: string }> {
  const token = await getApiBearerToken();
  const res = await fetch('/api/creator/payouts/request', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    payoutId?: string;
    amountUsd?: number;
    status?: string;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.payoutId) {
    throw new Error(data.error || 'No se pudo procesar la solicitud de retiro.');
  }
  return {
    ok: true,
    payoutId: data.payoutId,
    amountUsd: data.amountUsd ?? 0,
    status: data.status || 'pending_review',
  };
}

export async function reviewVerifiedCreatorPayout(payload: {
  payoutId: string;
  decision: 'in_review' | 'approved' | 'paid' | 'rejected';
  adminNote?: string;
}): Promise<{ ok: boolean; payoutId: string; status: string; amountUsd: number }> {
  const data = await mfaApiRequest<{
    ok: true;
    payoutId?: string;
    status?: string;
    amountUsd?: number;
  }>('/api/creator/payouts/review', {
    method: 'POST',
    body: payload,
  });
  return {
    ok: true,
    payoutId: data.payoutId || payload.payoutId,
    status: data.status || payload.decision,
    amountUsd: data.amountUsd ?? 0,
  };
}

export async function fetchAdminMonetizationOverview(): Promise<AdminMonetizationOverviewPayload> {
  return mfaApiRequest<AdminMonetizationOverviewPayload>('/api/admin/monetization/overview');
}

export async function reconcileCreatorEarnings(payload: {
  creatorId: string;
  invalidateIds?: string[];
}): Promise<{
  reconciledCount: number;
  invalidatedCount: number;
  creatorNetConfirmedUsd: number;
  platformCommissionUsd: number;
}> {
  const data = await mfaApiRequest<{
    ok: true;
    reconciledCount?: number;
    invalidatedCount?: number;
    creatorNetConfirmedUsd?: number;
    platformCommissionUsd?: number;
  }>('/api/admin/monetization/reconcile', {
    method: 'POST',
    body: payload,
  });
  return {
    reconciledCount: data.reconciledCount ?? 0,
    invalidatedCount: data.invalidatedCount ?? 0,
    creatorNetConfirmedUsd: data.creatorNetConfirmedUsd ?? 0,
    platformCommissionUsd: data.platformCommissionUsd ?? 0,
  };
}

export async function reviewAdFraudAlert(payload: {
  alertId: string;
  decision: 'dismissed' | 'confirmed_fraud';
  note?: string;
}): Promise<void> {
  await mfaApiRequest('/api/admin/monetization/review-alert', {
    method: 'POST',
    body: payload,
  });
}

export async function askAlbaCoach(payload: {
  question: string;
  context: {
    displayName?: string;
    goalLabel?: string;
    attendanceCount: number;
    recentSessionDates: string[];
    weeklyTargetDays: number;
    liftLogsCount: number;
    topLifts: Array<{
      exerciseName: string;
      weightKg: number;
      reps: number;
      dateKey: string;
    }>;
    routinesCount: number;
    routineNames: string[];
    bodyWeightsCount: number;
    latestBodyWeightKg: number | null;
    nutritionLogsCount: number;
    avgDailyCaloriesKcal: number | null;
  };
}): Promise<AlbaCoachResponse> {
  const perf = createAiPerfTracker('/api/ai/coach');
  const token = await getApiBearerToken();
  const res = await fetch('/api/ai/coach', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const serverTiming = res.headers?.get?.('Server-Timing') || null;
  const data = (await res.json()) as AlbaCoachResponse & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    perf.finish({ serverTiming, meta: { ok: false, status: res.status }, recordFirstTextIfMissing: false });
    throw new Error(data.error || 'No se pudo consultar a Alba Intelligence.');
  }
  perf.finish({ serverTiming, meta: { ok: true } });
  return data;
}
