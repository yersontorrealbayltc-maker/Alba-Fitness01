import type { Auth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, type Firestore, type Query } from 'firebase-admin/firestore';
import {
  AttendanceLog,
  DEFAULT_GYM_ID,
  FitnessGoal,
  FitnessLevel,
  LiftLog,
  LiftMuscleGroup,
  MembershipTier,
  PostWorkoutFeeling,
  RoutineDiscipline,
  RoutineFocus,
  RoutinePhase,
  SCHEMA_BOUNDS,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../src/types.js';
import { buildProgressCsvBackup, buildProgressJsonBackup } from '../src/utils/progressExport.js';

export interface AccountExportData {
  profile: UserProfile;
  logs: AttendanceLog[];
  weights: WeightLog[];
  liftLogs: LiftLog[];
  routines: WorkoutRoutine[];
}

export interface AccountExportResult {
  ok: true;
  format: 'csv' | 'json';
  filename: string;
  mimeType: string;
  content: string;
  uid: string;
  exportedAtMs: number;
}

export interface AccountDeleteResult {
  ok: true;
  deleted: true;
  deletedFirestoreCollections: boolean;
  deletedAuthUser: boolean;
  uid: string;
  deletedAtMs: number;
}

export interface MembershipChangeResult {
  ok: true;
  action: 'redeem_qr' | 'request_pro' | 'cancel_membership';
  uid: string;
  membershipTier?: MembershipTier;
  passCode?: string;
  gymId?: string;
  proStatus?: string;
  proReference?: string;
  subscriptionStatus?: string;
  keptPeriodEnd?: boolean;
  updatedAtMs: number;
}

export interface AccountServiceAdapter {
  readExportData: (uid: string) => Promise<AccountExportData | null>;
  deleteAccountDataAndAuth: (uid: string) => Promise<{
    deletedFirestoreCollections: boolean;
    deletedAuthUser: boolean;
  }>;
  redeemQrPass: (params: {
    uid: string;
    passCode: string;
    nowMs: number;
  }) => Promise<{ passCode: string; gymId: string; membershipTier: 'elite' }>;
  requestProMembership: (params: {
    uid: string;
    reference: string;
    nowMs: number;
  }) => Promise<{ proReference: string; proStatus: 'pending' }>;
  cancelMembership: (params: {
    uid: string;
    keepAccessUntilPeriodEnd: boolean;
    nowMs: number;
  }) => Promise<{
    membershipTier: 'pro' | 'promedio';
    subscriptionStatus: 'canceled';
    keptPeriodEnd: boolean;
  }>;
}

const VALID_GOALS = new Set<FitnessGoal>(['hypertrophy', 'strength', 'fat_loss', 'endurance']);
const VALID_LEVELS = new Set<FitnessLevel>(['beginner', 'intermediate', 'advanced']);
const VALID_MEMBERSHIP_TIERS = new Set<MembershipTier>(['promedio', 'pro', 'elite']);
const VALID_FEELINGS = new Set<PostWorkoutFeeling | ''>([
  '',
  'ligero',
  'optimo',
  'exigente',
  'fatigado',
]);
const VALID_FOCUS = new Set<RoutineFocus>(['strength', 'hypertrophy', 'cardio', 'mobility', 'fullbody']);
const VALID_DISCIPLINES = new Set<RoutineDiscipline>([
  'hypertrophy',
  'strength',
  'cardio',
  'mobility',
  'fullbody',
  'calisthenics',
  'weighted_calisthenics',
  'gymnastics',
  'conditioning',
  'endurance',
  'hiit',
  'tabata',
  'emom',
  'speed_power',
  'sports',
]);
const VALID_PHASES = new Set<RoutinePhase | ''>([
  '',
  'adaptacion',
  'acumulacion',
  'intensificacion',
  'pico',
  'descarga',
  'volumen',
  'fuerza',
  'mantenimiento',
]);
const VALID_MUSCLE_GROUPS = new Set<LiftMuscleGroup>([
  'Pecho',
  'Espalda',
  'Piernas',
  'Hombros',
  'Brazos',
  'Core',
  'Full Body',
]);
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_\-]{1,128}$/;

function sanitizeSingleLine(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMultiline(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

export function extractQrPassCodeServer(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('code=')) {
    try {
      const normalizedUrl = trimmed.startsWith('http')
        ? trimmed
        : `https://albafitness.local/?${trimmed.split('?')[1] || trimmed}`;
      const url = new URL(normalizedUrl);
      const param = url.searchParams.get('code')?.trim() || '';
      return param.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, SCHEMA_BOUNDS.MAX_PASS_CODE);
    } catch {
      // Fallback below
    }
  }
  return trimmed.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, SCHEMA_BOUNDS.MAX_PASS_CODE);
}

function toTimestampMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'object' && val !== null) {
    if ('toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in val && typeof (val as { seconds?: unknown }).seconds === 'number') {
      return (val as { seconds: number }).seconds * 1000;
    }
  }
  return null;
}

function projectAdminProfile(uid: string, raw: Record<string, unknown>): UserProfile {
  const goal = VALID_GOALS.has(raw.goal as FitnessGoal) ? (raw.goal as FitnessGoal) : 'hypertrophy';
  const level = VALID_LEVELS.has(raw.level as FitnessLevel)
    ? (raw.level as FitnessLevel)
    : 'intermediate';
  const membershipTier = VALID_MEMBERSHIP_TIERS.has(raw.membershipTier as MembershipTier)
    ? (raw.membershipTier as MembershipTier)
    : 'promedio';
  const displayName =
    sanitizeSingleLine(raw.displayName || 'Atleta', SCHEMA_BOUNDS.MAX_DISPLAY_NAME) || 'Atleta';

  const profile: UserProfile = {
    uid,
    displayName,
    username: sanitizeSingleLine(raw.username || '', 32),
    bio: sanitizeMultiline(raw.bio || '', SCHEMA_BOUNDS.MAX_BIO),
    photoUrl:
      typeof raw.photoUrl === 'string' ? raw.photoUrl.slice(0, SCHEMA_BOUNDS.MAX_PHOTO_URL) : '',
    coverUrl:
      typeof raw.coverUrl === 'string' ? raw.coverUrl.slice(0, SCHEMA_BOUNDS.MAX_COVER_URL) : '',
    goal,
    level,
    weeklyTargetDays:
      typeof raw.weeklyTargetDays === 'number' && Number.isFinite(raw.weeklyTargetDays)
        ? Math.min(7, Math.max(1, Math.round(raw.weeklyTargetDays)))
        : 4,
    inactivityThresholdDays:
      typeof raw.inactivityThresholdDays === 'number' && Number.isFinite(raw.inactivityThresholdDays)
        ? Math.min(30, Math.max(1, Math.round(raw.inactivityThresholdDays)))
        : 3,
    notificationsEnabled:
      typeof raw.notificationsEnabled === 'boolean' ? raw.notificationsEnabled : true,
    reminderHour: typeof raw.reminderHour === 'string' ? raw.reminderHour : '18:00',
    lastAttendanceDate:
      typeof raw.lastAttendanceDate === 'string' ? raw.lastAttendanceDate : '',
    membershipTier,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };

  if (typeof raw.heightCm === 'number' && Number.isFinite(raw.heightCm)) {
    profile.heightCm = Math.round(raw.heightCm);
  }
  return profile;
}

function projectAdminAttendance(
  docId: string,
  uid: string,
  raw: Record<string, unknown>
): AttendanceLog {
  const rawFeeling = typeof raw.feeling === 'string' ? raw.feeling : '';
  return {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : uid,
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : docId,
    routineId: typeof raw.routineId === 'string' ? raw.routineId : '',
    routineName:
      sanitizeSingleLine(raw.routineName || 'Sesión libre', SCHEMA_BOUNDS.MAX_ROUTINE_NAME_LOG) ||
      'Sesión libre',
    durationMinutes:
      typeof raw.durationMinutes === 'number' && Number.isFinite(raw.durationMinutes)
        ? Math.max(1, Math.round(raw.durationMinutes))
        : 45,
    notes: sanitizeMultiline(raw.notes || '', SCHEMA_BOUNDS.MAX_NOTES),
    feeling: VALID_FEELINGS.has(rawFeeling as PostWorkoutFeeling | '')
      ? (rawFeeling as PostWorkoutFeeling | '')
      : '',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function projectAdminWeight(docId: string, uid: string, raw: Record<string, unknown>): WeightLog {
  return {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : uid,
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : docId,
    weightKg:
      typeof raw.weightKg === 'number' && Number.isFinite(raw.weightKg)
        ? Number(raw.weightKg.toFixed(1))
        : 70,
    notes: sanitizeSingleLine(raw.notes || '', SCHEMA_BOUNDS.MAX_WEIGHT_NOTES),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function projectAdminLift(docId: string, uid: string, raw: Record<string, unknown>): LiftLog {
  const muscleGroup = VALID_MUSCLE_GROUPS.has(raw.muscleGroup as LiftMuscleGroup)
    ? (raw.muscleGroup as LiftMuscleGroup)
    : 'Full Body';
  const projected: LiftLog = {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : uid,
    exerciseName:
      sanitizeSingleLine(raw.exerciseName || 'Ejercicio', SCHEMA_BOUNDS.MAX_EXERCISE_NAME) ||
      'Ejercicio',
    muscleGroup,
    weightKg:
      typeof raw.weightKg === 'number' && Number.isFinite(raw.weightKg)
        ? Number(raw.weightKg.toFixed(1))
        : 0,
    sets:
      typeof raw.sets === 'number' && Number.isFinite(raw.sets)
        ? Math.max(1, Math.round(raw.sets))
        : 3,
    reps:
      typeof raw.reps === 'number' && Number.isFinite(raw.reps)
        ? Math.max(1, Math.round(raw.reps))
        : 10,
    notes: sanitizeSingleLine(raw.notes || '', SCHEMA_BOUNDS.MAX_LIFT_NOTES),
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : docId,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
  if (typeof raw.rpe === 'number' && Number.isFinite(raw.rpe)) {
    projected.rpe = Number(raw.rpe.toFixed(1));
  }
  return projected;
}

function projectAdminRoutine(
  docId: string,
  uid: string,
  raw: Record<string, unknown>
): WorkoutRoutine {
  const focus = VALID_FOCUS.has(raw.focus as RoutineFocus) ? (raw.focus as RoutineFocus) : 'fullbody';
  const discipline = VALID_DISCIPLINES.has(raw.discipline as RoutineDiscipline)
    ? (raw.discipline as RoutineDiscipline)
    : (focus as RoutineDiscipline);
  const rawPhase = typeof raw.phaseLabel === 'string' ? raw.phaseLabel : '';
  const phaseLabel = VALID_PHASES.has(rawPhase as RoutinePhase | '')
    ? (rawPhase as RoutinePhase | '')
    : '';
  const exercises = Array.isArray(raw.exercises)
    ? raw.exercises.slice(0, 40).map((ex) => {
        const rec = (ex && typeof ex === 'object' ? ex : {}) as Record<string, unknown>;
        return {
          id: sanitizeSingleLine(rec.id || 'ex', 64) || 'ex',
          name: sanitizeSingleLine(rec.name || 'Ejercicio', 80) || 'Ejercicio',
          muscleGroup: sanitizeSingleLine(rec.muscleGroup || 'Full Body', 40) || 'Full Body',
          sets:
            typeof rec.sets === 'number' && Number.isFinite(rec.sets)
              ? Math.max(1, Math.round(rec.sets))
              : 3,
          reps: sanitizeSingleLine(rec.reps || '10', 40) || '10',
          weightKg:
            typeof rec.weightKg === 'number' && Number.isFinite(rec.weightKg)
              ? Number(Math.max(0, rec.weightKg).toFixed(1))
              : 0,
          restSeconds:
            typeof rec.restSeconds === 'number' && Number.isFinite(rec.restSeconds)
              ? Math.max(0, Math.round(rec.restSeconds))
              : 90,
          tempoOrNotes: sanitizeSingleLine(rec.tempoOrNotes || rec.notes || '', 240),
        };
      })
    : [];

  return {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : uid,
    title: sanitizeSingleLine(raw.title || 'Rutina', SCHEMA_BOUNDS.MAX_ROUTINE_TITLE) || 'Rutina',
    focus,
    discipline,
    phaseLabel,
    scheduledDays: Array.isArray(raw.scheduledDays)
      ? raw.scheduledDays.filter((d): d is string => typeof d === 'string').slice(0, 7)
      : [],
    estimatedMinutes:
      typeof raw.estimatedMinutes === 'number' && Number.isFinite(raw.estimatedMinutes)
        ? Math.max(5, Math.round(raw.estimatedMinutes))
        : 45,
    exercises,
    assignedByCoach: Boolean(raw.assignedByCoach),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

async function deleteQueryDocsInBatches(adminDb: Firestore, q: Query): Promise<void> {
  const snap = await q.get();
  if (snap.empty) return;
  for (let i = 0; i < snap.docs.length; i += 400) {
    const chunk = snap.docs.slice(i, i + 400);
    const batch = adminDb.batch();
    for (const d of chunk) {
      batch.delete(d.ref);
    }
    await batch.commit();
  }
}

export function createFirestoreAccountAdapter(
  adminDb: Firestore,
  adminAuth: Auth
): AccountServiceAdapter {
  return {
    readExportData: async (uid: string) => {
      const userRef = adminDb.collection('users').doc(uid);
      const userSnap = await userRef.get();
      if (!userSnap.exists) {
        return null;
      }

      const [attSnap, weightSnap, liftSnap, routineSnap] = await Promise.all([
        userRef.collection('attendance').get(),
        userRef.collection('weights').get(),
        userRef.collection('liftLogs').get(),
        userRef.collection('routines').get(),
      ]);

      return {
        profile: projectAdminProfile(uid, (userSnap.data() || {}) as Record<string, unknown>),
        logs: attSnap.docs.map((d) =>
          projectAdminAttendance(d.id, uid, d.data() as Record<string, unknown>)
        ),
        weights: weightSnap.docs.map((d) =>
          projectAdminWeight(d.id, uid, d.data() as Record<string, unknown>)
        ),
        liftLogs: liftSnap.docs.map((d) =>
          projectAdminLift(d.id, uid, d.data() as Record<string, unknown>)
        ),
        routines: routineSnap.docs.map((d) =>
          projectAdminRoutine(d.id, uid, d.data() as Record<string, unknown>)
        ),
      };
    },

    deleteAccountDataAndAuth: async (uid: string) => {
      await deleteQueryDocsInBatches(
        adminDb,
        adminDb.collection('stories').where('authorId', '==', uid)
      );
      await deleteQueryDocsInBatches(
        adminDb,
        adminDb.collection('communityPosts').where('authorId', '==', uid)
      );
      await deleteQueryDocsInBatches(
        adminDb,
        adminDb.collection('follows').where('followerId', '==', uid)
      );
      await deleteQueryDocsInBatches(
        adminDb,
        adminDb.collection('follows').where('targetId', '==', uid)
      );
      await deleteQueryDocsInBatches(
        adminDb,
        adminDb.collection('adRewardClaims').where('userId', '==', uid)
      );

      await adminDb.recursiveDelete(adminDb.collection('publicProfiles').doc(uid));
      await adminDb.recursiveDelete(adminDb.collection('users').doc(uid));

      try {
        await adminAuth.deleteUser(uid);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code !== 'auth/user-not-found') {
          throw err;
        }
      }

      return {
        deletedFirestoreCollections: true,
        deletedAuthUser: true,
      };
    },

    redeemQrPass: async ({ uid, passCode, nowMs }) => {
      return adminDb.runTransaction(async (tx) => {
        const passRef = adminDb.collection('gymPasses').doc(passCode);
        const userRef = adminDb.collection('users').doc(uid);
        const pubRef = adminDb.collection('publicProfiles').doc(uid);

        const [passSnap, userSnap, pubSnap] = await Promise.all([
          tx.get(passRef),
          tx.get(userRef),
          tx.get(pubRef),
        ]);

        if (!passSnap.exists) {
          throw new Error('NOT_FOUND: Este código QR no pertenece a Alba Fitness.');
        }
        if (!userSnap.exists) {
          throw new Error('ACCOUNT_NOT_FOUND: No se encontró el perfil del usuario.');
        }

        const rawPass = (passSnap.data() || {}) as Record<string, unknown>;
        const rawStatus = typeof rawPass.status === 'string' ? rawPass.status : '';
        const active = Boolean(rawPass.active);
        const status =
          rawStatus === 'utilizado' || rawStatus === 'expirado' || rawStatus === 'revocado'
            ? rawStatus
            : active === false
            ? 'revocado'
            : 'disponible';

        if (status === 'utilizado') {
          throw new Error(
            'CONFLICT: Este QR de acceso único ya fue canjeado anteriormente. Solicita uno nuevo en recepción.'
          );
        }
        if (status === 'revocado' || !active) {
          throw new Error(
            'INVALID_PASS: Este código QR fue desactivado o revocado por el propietario.'
          );
        }
        const expMs = toTimestampMs(rawPass.expiresAt);
        if (expMs !== null && nowMs > expMs) {
          throw new Error(
            'INVALID_PASS: Este código QR ha expirado. Solicita un pase actualizado en recepción.'
          );
        }

        const targetGymId =
          typeof rawPass.gymId === 'string' && SAFE_ID_PATTERN.test(rawPass.gymId)
            ? rawPass.gymId
            : DEFAULT_GYM_ID;
        const singleUse = typeof rawPass.singleUse === 'boolean' ? rawPass.singleUse : true;
        const serverNow = FieldValue.serverTimestamp();

        if (singleUse) {
          tx.update(passRef, {
            active: false,
            status: 'utilizado',
            usedBy: uid,
            usedAt: serverNow,
            updatedAt: serverNow,
          });
        } else {
          tx.update(passRef, {
            usedBy: uid,
            usedAt: serverNow,
            updatedAt: serverNow,
          });
        }

        tx.update(userRef, {
          membershipTier: 'elite',
          elitePassCode: passCode,
          homeGymId: targetGymId,
          subscriptionStatus: 'active',
          proStatus: 'none',
          proExpiresAt: null,
          updatedAt: serverNow,
        });

        if (pubSnap.exists) {
          tx.update(pubRef, {
            membershipTier: 'elite',
            isVerifiedPro: true,
            updatedAt: serverNow,
          });
        }

        const subId = `qr_${passCode}_${uid.slice(0, 8)}`;
        tx.set(adminDb.collection('subscriptions').doc(subId), {
          id: subId,
          userId: uid,
          tier: 'elite',
          status: 'active',
          provider: 'qr_gym_pass',
          priceUsd: SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
          gymId: targetGymId,
          passCode,
          startedAtMs: nowMs,
          updatedAt: serverNow,
        });

        return {
          passCode,
          gymId: targetGymId,
          membershipTier: 'elite' as const,
        };
      });
    },

    requestProMembership: async ({ uid, reference, nowMs }) => {
      return adminDb.runTransaction(async (tx) => {
        const userRef = adminDb.collection('users').doc(uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) {
          throw new Error('ACCOUNT_NOT_FOUND: No se encontró el perfil del usuario.');
        }
        const userData = (userSnap.data() || {}) as Record<string, unknown>;
        const expMs = toTimestampMs(userData.proExpiresAt);
        const isActiveUnexpiredPro =
          userData.membershipTier === 'pro' &&
          userData.proStatus === 'active' &&
          (expMs === null || expMs > nowMs);
        if (userData.membershipTier === 'elite' || isActiveUnexpiredPro) {
          throw new Error('CONFLICT: Ya cuentas con una membresía activa vigente.');
        }

        tx.update(userRef, {
          membershipTier: 'promedio',
          proStatus: 'pending',
          proReference: reference,
          updatedAt: FieldValue.serverTimestamp(),
        });

        return {
          proReference: reference,
          proStatus: 'pending' as const,
        };
      });
    },

    cancelMembership: async ({ uid, keepAccessUntilPeriodEnd, nowMs }) => {
      return adminDb.runTransaction(async (tx) => {
        const userRef = adminDb.collection('users').doc(uid);
        const pubRef = adminDb.collection('publicProfiles').doc(uid);
        const [userSnap, pubSnap] = await Promise.all([tx.get(userRef), tx.get(pubRef)]);
        if (!userSnap.exists) {
          throw new Error('ACCOUNT_NOT_FOUND: No se encontró el perfil del usuario.');
        }
        const userData = (userSnap.data() || {}) as Record<string, unknown>;
        const expMs = toTimestampMs(userData.proExpiresAt);
        const canKeepPeriodEnd =
          keepAccessUntilPeriodEnd &&
          userData.membershipTier === 'pro' &&
          expMs !== null &&
          expMs > nowMs;

        const serverNow = FieldValue.serverTimestamp();
        if (canKeepPeriodEnd) {
          tx.update(userRef, {
            subscriptionStatus: 'canceled',
            canceledAt: serverNow,
            updatedAt: serverNow,
          });
          const subId = `cancel_${uid}_${nowMs.toString(36)}`;
          tx.set(adminDb.collection('subscriptions').doc(subId), {
            id: subId,
            userId: uid,
            tier: 'pro',
            status: 'canceled',
            provider: 'self_downgrade',
            priceUsd: 0,
            startedAtMs: nowMs,
            expiresAtMs: expMs,
            canceledAtMs: nowMs,
            updatedAt: serverNow,
          });
          return {
            membershipTier: 'pro' as const,
            subscriptionStatus: 'canceled' as const,
            keptPeriodEnd: true,
          };
        }

        tx.update(userRef, {
          membershipTier: 'promedio',
          proStatus: 'none',
          subscriptionStatus: 'canceled',
          canceledAt: serverNow,
          elitePassCode: '',
          proExpiresAt: null,
          updatedAt: serverNow,
        });
        if (pubSnap.exists) {
          tx.update(pubRef, {
            membershipTier: 'promedio',
            isVerifiedPro: false,
            updatedAt: serverNow,
          });
        }
        const subId = `downgrade_${uid}_${nowMs.toString(36)}`;
        tx.set(adminDb.collection('subscriptions').doc(subId), {
          id: subId,
          userId: uid,
          tier: 'promedio',
          status: 'canceled',
          provider: 'self_downgrade',
          priceUsd: 0,
          startedAtMs: nowMs,
          canceledAtMs: nowMs,
          updatedAt: serverNow,
        });
        return {
          membershipTier: 'promedio' as const,
          subscriptionStatus: 'canceled' as const,
          keptPeriodEnd: false,
        };
      });
    },
  };
}

export async function exportUserAccountData(
  adapter: AccountServiceAdapter,
  params: { uid: string; format: 'csv' | 'json'; nowMs?: number }
): Promise<AccountExportResult> {
  if (!SAFE_ID_PATTERN.test(params.uid)) {
    throw new Error('INVALID_INPUT: Identificador de usuario no válido.');
  }
  const data = await adapter.readExportData(params.uid);
  if (!data) {
    throw new Error('ACCOUNT_NOT_FOUND: No se encontró el perfil del usuario para exportar.');
  }

  const built =
    params.format === 'csv'
      ? buildProgressCsvBackup({
          profile: data.profile,
          logs: data.logs,
          weights: data.weights,
          liftLogs: data.liftLogs,
          routines: data.routines,
        })
      : buildProgressJsonBackup({
          profile: data.profile,
          logs: data.logs,
          weights: data.weights,
          liftLogs: data.liftLogs,
          routines: data.routines,
        });

  return {
    ok: true,
    format: params.format,
    filename: built.filename,
    mimeType:
      params.format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/json;charset=utf-8;',
    content: built.content,
    uid: params.uid,
    exportedAtMs: params.nowMs ?? Date.now(),
  };
}

export async function deleteUserAccountCompletions(
  adapter: AccountServiceAdapter,
  params: { uid: string; purgeMfaFn: () => Promise<void>; nowMs?: number }
): Promise<AccountDeleteResult> {
  if (!SAFE_ID_PATTERN.test(params.uid)) {
    throw new Error('INVALID_INPUT: Identificador de usuario no válido.');
  }
  const deleted = await adapter.deleteAccountDataAndAuth(params.uid);
  await params.purgeMfaFn();
  return {
    ok: true,
    deleted: true,
    deletedFirestoreCollections: deleted.deletedFirestoreCollections,
    deletedAuthUser: deleted.deletedAuthUser,
    uid: params.uid,
    deletedAtMs: params.nowMs ?? Date.now(),
  };
}

export async function changeUserMembershipOnServer(
  adapter: AccountServiceAdapter,
  params: {
    uid: string;
    action: 'redeem_qr' | 'request_pro' | 'cancel_membership';
    qrCode?: string;
    reference?: string;
    keepAccessUntilPeriodEnd?: boolean;
    nowMs?: number;
  }
): Promise<MembershipChangeResult> {
  if (!SAFE_ID_PATTERN.test(params.uid)) {
    throw new Error('INVALID_INPUT: Identificador de usuario no válido.');
  }
  const nowMs = params.nowMs ?? Date.now();

  if (params.action === 'redeem_qr') {
    const passCode = extractQrPassCodeServer(params.qrCode || '');
    if (passCode.length < 12 || !SAFE_ID_PATTERN.test(passCode)) {
      throw new Error(
        'INVALID_PASS: Código QR inválido. Escanea el código oficial entregado por el dueño del gym.'
      );
    }
    const res = await adapter.redeemQrPass({ uid: params.uid, passCode, nowMs });
    return {
      ok: true,
      action: 'redeem_qr',
      uid: params.uid,
      membershipTier: res.membershipTier,
      passCode: res.passCode,
      gymId: res.gymId,
      updatedAtMs: nowMs,
    };
  }

  if (params.action === 'request_pro') {
    const cleanRef = sanitizeSingleLine(params.reference || '', SCHEMA_BOUNDS.MAX_PRO_REFERENCE);
    if (!cleanRef) {
      throw new Error(
        'INVALID_INPUT: Ingresa el número de comprobante o referencia de pago.'
      );
    }
    const res = await adapter.requestProMembership({
      uid: params.uid,
      reference: cleanRef,
      nowMs,
    });
    return {
      ok: true,
      action: 'request_pro',
      uid: params.uid,
      proStatus: res.proStatus,
      proReference: res.proReference,
      updatedAtMs: nowMs,
    };
  }

  const res = await adapter.cancelMembership({
    uid: params.uid,
    keepAccessUntilPeriodEnd: params.keepAccessUntilPeriodEnd !== false,
    nowMs,
  });
  return {
    ok: true,
    action: 'cancel_membership',
    uid: params.uid,
    membershipTier: res.membershipTier,
    subscriptionStatus: res.subscriptionStatus,
    keptPeriodEnd: res.keptPeriodEnd,
    updatedAtMs: nowMs,
  };
}
