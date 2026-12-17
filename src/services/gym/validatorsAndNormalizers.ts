import {
  ADMIN_EMAIL,
  AttendanceLog,
  CallStatus,
  CallType,
  CommentMediaType,
  COMMUNITY_BOUNDS,
  CommunityAuthorTier,
  CommunityCategory,
  CommunityComment,
  CommunityPost,
  CommunityStudy,
  DEFAULT_GYM_ID,
  ExecutedSetEntry,
  ExerciseLoadType,
  FitnessGoal,
  FitnessLevel,
  GymPass,
  GymPassStatus,
  IntervalConfig,
  LIFT_MUSCLE_GROUPS,
  LiftLog,
  LiftMuscleGroup,
  MembershipTier,
  MonetizationSettings,
  NotificationType,
  PostMediaType,
  PostWorkoutFeeling,
  ProStatus,
  PublicProfile,
  ReminderNotification,
  ReportReason,
  ReportTargetType,
  RoutineDiscipline,
  RoutineFocus,
  RoutinePhase,
  RoutineSetRow,
  SCHEMA_BOUNDS,
  StoryMediaType,
  STUDY_BOUNDS,
  StudyEvidenceLevel,
  StudyTopic,
  TrainingProgramStatus,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../../types';
import { getTodayKey } from '../../utils/fitnessUtils';
import { sanitizeStoredMediaUrl } from '../../utils/mediaUtils';

export const DEFAULT_MONETIZATION_SETTINGS: MonetizationSettings = {
  adsEnabled: true,
  adTitle: 'Suplementación y planes Alba Fitness',
  adDescription: `Proteína whey, creatina y evaluación física en recepción. Pasa a Pro ($${SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD.toFixed(
    2
  )}/mes) para quitar anuncios o escanea el QR Elite del gym.`,
  adCtaText: 'Quitar anuncios',
  adTargetUrl: '',
  proPriceUsd: SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD,
  eliteMonthlyPriceUsd: SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD,
  proCheckoutUrl: '',
  interstitialEnabled: true,
  interstitialSkipSeconds: SCHEMA_BOUNDS.DEFAULT_INTERSTITIAL_SKIP_SEC,
  interstitialCooldownSeconds: SCHEMA_BOUNDS.DEFAULT_INTERSTITIAL_COOLDOWN_SEC,
  proPromoEveryNAds: SCHEMA_BOUNDS.DEFAULT_PRO_PROMO_EVERY_N_ADS,
  rewardedUnlockEnabled: true,
  creatorProgramEnabled: true,
  creatorMinFollowers: SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_FOLLOWERS,
  creatorMinAccountDays: SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ACCOUNT_DAYS,
  creatorMinActivityCount: SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ACTIVITY,
  creatorMinEngagements: SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_ENGAGEMENTS,
  platformCommissionPct: SCHEMA_BOUNDS.DEFAULT_PLATFORM_COMMISSION_PCT,
  creatorMinPayoutUsd: SCHEMA_BOUNDS.DEFAULT_CREATOR_MIN_PAYOUT_USD,
  minVideoWatchSeconds: SCHEMA_BOUNDS.DEFAULT_MIN_VIDEO_WATCH_SECONDS,
  creatorViewsBlockSize: SCHEMA_BOUNDS.DEFAULT_CREATOR_VIEWS_BLOCK_SIZE,
  creatorGrossUsdPerBlock: SCHEMA_BOUNDS.DEFAULT_CREATOR_GROSS_USD_PER_BLOCK,
};

export const VALID_DAY_CODES = new Set(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']);
export const VALID_GOALS = new Set<FitnessGoal>(['hypertrophy', 'strength', 'fat_loss', 'endurance']);
export const VALID_LEVELS = new Set<FitnessLevel>(['beginner', 'intermediate', 'advanced']);
export const VALID_ROUTINE_FOCUS = new Set<RoutineFocus>([
  'strength',
  'hypertrophy',
  'cardio',
  'mobility',
  'fullbody',
]);
export const VALID_ROUTINE_DISCIPLINES = new Set<RoutineDiscipline>([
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
export const VALID_PROGRAM_STATUSES = new Set<TrainingProgramStatus>(['active', 'deload', 'archived']);
export const VALID_NOTIF_TYPES = new Set<NotificationType>([
  'inactivity_alert',
  'coach_nudge',
  'test_alert',
  'streak_milestone',
  'social_follow',
  'social_comment',
  'membership_alert',
  'creator_payout',
]);
export const VALID_MEMBERSHIP_TIERS = new Set<MembershipTier>(['promedio', 'pro', 'elite']);
export const VALID_PRO_STATUS = new Set<ProStatus>(['none', 'pending', 'active', 'expired']);
export const VALID_COMMUNITY_CATEGORIES = new Set<CommunityCategory>([
  'entrenamiento',
  'logro',
  'pregunta',
  'anuncio',
]);
export const VALID_AUTHOR_TIERS = new Set<CommunityAuthorTier>(['promedio', 'pro', 'elite', 'coach']);
export const VALID_POST_MEDIA_TYPES = new Set<PostMediaType>(['none', 'image', 'video']);
export const VALID_VIDEO_FORMATS = new Set<'short' | 'long'>(['short', 'long']);
export const VALID_CALL_TYPES = new Set<CallType>(['audio', 'video']);
export const VALID_CALL_STATUSES = new Set<CallStatus>(['ringing', 'active', 'ended', 'declined', 'missed']);
export const VALID_COMMENT_MEDIA_TYPES = new Set<CommentMediaType>(['none', 'image', 'audio']);
export const VALID_STORY_MEDIA_TYPES = new Set<StoryMediaType>(['image', 'video', 'text']);
export const VALID_DM_MEDIA_TYPES = new Set<'text' | 'image' | 'audio'>(['text', 'image', 'audio']);
export const VALID_STUDY_TOPICS = new Set<StudyTopic>([
  'hipertrofia',
  'fuerza',
  'nutricion',
  'recuperacion',
  'tecnica',
]);
export const VALID_EVIDENCE_LEVELS = new Set<StudyEvidenceLevel>([
  'meta_analisis',
  'ensayo_clinico',
  'revision_sistematica',
]);
export const VALID_MUSCLE_GROUPS = new Set<LiftMuscleGroup>(LIFT_MUSCLE_GROUPS);
export const VALID_ROUTINE_PHASES = new Set<RoutinePhase | ''>([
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
export const VALID_POST_WORKOUT_FEELINGS = new Set<PostWorkoutFeeling | ''>([
  '',
  'ligero',
  'optimo',
  'exigente',
  'fatigado',
]);
export const VALID_REPORT_REASONS = new Set<ReportReason>([
  'spam',
  'contenido_inapropiado',
  'acoso',
]);
export const VALID_REPORT_TARGET_TYPES = new Set<ReportTargetType>(['post', 'comment']);
export const VALID_LOAD_TYPES = new Set<ExerciseLoadType>([
  'external_load',
  'bodyweight',
  'weighted_bodyweight',
  'assisted_bodyweight',
  'isometric',
  'cardio_distance',
]);

export const SAFE_ID_PATTERN = /^[a-zA-Z0-9_\-]{1,128}$/;
export const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,30}$/;

export function assertValidDocId(rawId: string, label = 'identificador'): string {
  const clean = (rawId || '').trim();
  if (!SAFE_ID_PATTERN.test(clean)) {
    throw new Error(`El ${label} proporcionado no es válido.`);
  }
  return clean;
}

export function assertValidDateKey(dateKey: string): string {
  const clean = (dateKey || '').trim();
  if (!DATE_KEY_PATTERN.test(clean)) {
    throw new Error('La fecha seleccionada no es válida.');
  }
  const [y, m, d] = clean.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    throw new Error('La fecha seleccionada no corresponde a un día válido.');
  }
  return clean;
}

export function sanitizeSingleLineText(raw: string, maxLen: number): string {
  return (raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeMultilineText(raw: string, maxLen: number): string {
  return (raw || '')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function assertAllowedEnum<T extends string>(
  value: T,
  allowed: Set<T>,
  fallbackLabel: string
): T {
  if (!allowed.has(value)) {
    throw new Error(`Valor no permitido para ${fallbackLabel}.`);
  }
  return value;
}

export function sanitizeHttpsUrl(raw: string): string {
  const trimmed = sanitizeSingleLineText(raw || '', SCHEMA_BOUNDS.MAX_URL);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, SCHEMA_BOUNDS.MAX_URL);
    }
  } catch {
    return '';
  }
  return '';
}

export function normalizeUsername(raw: string, fallbackSeed = ''): string {
  const cleaned = (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, SCHEMA_BOUNDS.MAX_USERNAME);
  if (USERNAME_PATTERN.test(cleaned)) {
    return cleaned;
  }
  const suffix = (fallbackSeed || 'alba')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 6) || '01';
  const candidate = `${cleaned || 'atleta'}_${suffix}`.slice(0, SCHEMA_BOUNDS.MAX_USERNAME);
  return USERNAME_PATTERN.test(candidate) ? candidate : `atleta_${suffix}`;
}

export function extractQrPassCode(rawInput: string): string {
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

export function toTimestampMs(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts instanceof Date) return Number.isFinite(ts.getTime()) ? ts.getTime() : null;
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  return null;
}

export function toTimestampSeconds(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds: unknown }).seconds === 'number') {
    return (ts as { seconds: number }).seconds;
  }
  return Date.now() / 1000;
}

export function isProMembershipExpired(profile: UserProfile, nowMs = Date.now()): boolean {
  if (profile.membershipTier === 'pro') {
    if (profile.proStatus === 'expired' || profile.proStatus === 'none') {
      return true;
    }
    const expiresAtMs = toTimestampMs(profile.proExpiresAt);
    if (expiresAtMs !== null && nowMs > expiresAtMs) {
      return true;
    }
  }
  return false;
}

export function getProDaysRemaining(profile: UserProfile, nowMs = Date.now()): number | null {
  const expiresAtMs = toTimestampMs(profile.proExpiresAt);
  if (expiresAtMs === null) return null;
  return Math.ceil((expiresAtMs - nowMs) / 86_400_000);
}

export function getProExpirationLabel(profile: UserProfile): string {
  const expiresAtMs = toTimestampMs(profile.proExpiresAt);
  if (expiresAtMs === null) return '';
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(expiresAtMs));
}

export function getEffectiveTier(profile: UserProfile): MembershipTier {
  if (profile.membershipTier === 'elite') {
    return 'elite';
  }
  if (profile.membershipTier === 'pro' && !isProMembershipExpired(profile)) {
    return 'pro';
  }
  return 'promedio';
}

export function generateShortId(length = 6): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function sanitizeSafeId(raw: string, fallback: string, maxLen = 128): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, maxLen);
  return cleaned || fallback;
}

export function validateScheduledDaysStrict(rawDays: unknown): string[] {
  if (!Array.isArray(rawDays)) {
    throw new Error('Los días programados deben ser una lista válida.');
  }
  if (rawDays.length > 7) {
    throw new Error('No puedes programar más de 7 días por semana.');
  }
  const uniqueDays: string[] = [];
  for (let i = 0; i < rawDays.length; i++) {
    const day = rawDays[i];
    if (typeof day !== 'string' || !VALID_DAY_CODES.has(day)) {
      throw new Error(`El día programado "${String(day)}" no es válido.`);
    }
    if (!uniqueDays.includes(day)) {
      uniqueDays.push(day);
    }
  }
  return uniqueDays;
}

export function validateAndSanitizeExercisesStrict(
  exercises: WorkoutRoutine['exercises']
): WorkoutRoutine['exercises'] {
  if (!Array.isArray(exercises) || exercises.length === 0) {
    throw new Error('La rutina debe incluir al menos un ejercicio.');
  }
  if (exercises.length > SCHEMA_BOUNDS.MAX_EXERCISES) {
    throw new Error(`Una rutina puede tener como máximo ${SCHEMA_BOUNDS.MAX_EXERCISES} ejercicios.`);
  }

  return exercises.map((ex, i) => {
    if (!ex || typeof ex !== 'object') {
      throw new Error(`El ejercicio #${i + 1} no tiene un formato válido.`);
    }
    const cleanName = sanitizeSingleLineText(ex.name || '', SCHEMA_BOUNDS.MAX_EXERCISE_NAME);
    if (!cleanName) {
      throw new Error(`El ejercicio #${i + 1} debe tener un nombre válido.`);
    }
    if (typeof ex.sets !== 'number' || !Number.isFinite(ex.sets) || ex.sets < 1 || ex.sets > 20) {
      throw new Error(`Las series de "${cleanName}" deben estar entre 1 y 20.`);
    }
    const cleanReps = sanitizeSingleLineText(ex.reps || '', 20);
    if (!cleanReps) {
      throw new Error(`Las repeticiones de "${cleanName}" son obligatorias.`);
    }
    const weightKg = ex.weightKg ?? 0;
    if (typeof weightKg !== 'number' || !Number.isFinite(weightKg) || weightKg < 0 || weightKg > 500) {
      throw new Error(`El peso de "${cleanName}" debe estar entre 0 y 500 kg.`);
    }
    const restSeconds = ex.restSeconds ?? 60;
    if (
      typeof restSeconds !== 'number' ||
      !Number.isFinite(restSeconds) ||
      restSeconds < 0 ||
      restSeconds > 600
    ) {
      throw new Error(`El descanso de "${cleanName}" debe estar entre 0 y 600 segundos.`);
    }

    const result: WorkoutRoutine['exercises'][number] = {
      id: sanitizeSafeId(ex.id || '', `ex-${i + 1}`, 64),
      name: cleanName,
      muscleGroup: sanitizeSingleLineText(ex.muscleGroup || 'General', 50) || 'General',
      sets: Math.round(ex.sets),
      reps: cleanReps,
      weightKg: Math.round(weightKg * 10) / 10,
      restSeconds: Math.round(restSeconds),
    };

    if (ex.targetRpe !== undefined && ex.targetRpe !== null) {
      if (
        typeof ex.targetRpe !== 'number' ||
        !Number.isFinite(ex.targetRpe) ||
        ex.targetRpe < 5 ||
        ex.targetRpe > 10
      ) {
        throw new Error(`El RPE objetivo de "${cleanName}" debe estar entre 5 y 10.`);
      }
      result.targetRpe = Math.round(ex.targetRpe * 2) / 2;
    }

    if (ex.targetRir !== undefined && ex.targetRir !== null) {
      if (
        typeof ex.targetRir !== 'number' ||
        !Number.isFinite(ex.targetRir) ||
        ex.targetRir < 0 ||
        ex.targetRir > 5
      ) {
        throw new Error(`El RIR objetivo de "${cleanName}" debe estar entre 0 y 5.`);
      }
      result.targetRir = Math.round(ex.targetRir);
    }

    if (typeof ex.tempoOrNotes === 'string') {
      const cleanTempo = sanitizeSingleLineText(ex.tempoOrNotes, SCHEMA_BOUNDS.MAX_TEMPO_NOTES);
      if (cleanTempo) {
        result.tempoOrNotes = cleanTempo;
      }
    }

    if (ex.holdSeconds !== undefined && ex.holdSeconds !== null) {
      if (
        typeof ex.holdSeconds !== 'number' ||
        !Number.isFinite(ex.holdSeconds) ||
        ex.holdSeconds < 1 ||
        ex.holdSeconds > 600
      ) {
        throw new Error(`El tiempo isométrico de "${cleanName}" debe estar entre 1 y 600 s.`);
      }
      result.holdSeconds = Math.round(ex.holdSeconds);
    }

    if (ex.distanceMeters !== undefined && ex.distanceMeters !== null) {
      if (
        typeof ex.distanceMeters !== 'number' ||
        !Number.isFinite(ex.distanceMeters) ||
        ex.distanceMeters < 5 ||
        ex.distanceMeters > 50000
      ) {
        throw new Error(`La distancia de "${cleanName}" debe estar entre 5 y 50,000 m.`);
      }
      result.distanceMeters = Math.round(ex.distanceMeters);
    }

    if (typeof ex.paceOrTarget === 'string') {
      const cleanPace = sanitizeSingleLineText(ex.paceOrTarget, SCHEMA_BOUNDS.MAX_PACE_TARGET);
      if (cleanPace) {
        result.paceOrTarget = cleanPace;
      }
    }

    if (typeof ex.videoUrl === 'string' && ex.videoUrl.trim()) {
      const cleanVideo = sanitizeHttpsUrl(ex.videoUrl);
      if (!cleanVideo) {
        throw new Error(`El enlace de video de "${cleanName}" debe comenzar con https://.`);
      }
      result.videoUrl = cleanVideo;
    }

    if (ex.loadType && VALID_LOAD_TYPES.has(ex.loadType as ExerciseLoadType)) {
      result.loadType = ex.loadType;
    }

    if (ex.addedLoadKg !== undefined && ex.addedLoadKg !== null) {
      if (
        typeof ex.addedLoadKg !== 'number' ||
        !Number.isFinite(ex.addedLoadKg) ||
        ex.addedLoadKg < 0 ||
        ex.addedLoadKg > 250
      ) {
        throw new Error(`El lastre de "${cleanName}" debe estar entre 0 y 250 kg.`);
      }
      result.addedLoadKg = Math.round(ex.addedLoadKg * 10) / 10;
    }

    if (ex.assistanceKg !== undefined && ex.assistanceKg !== null) {
      if (
        typeof ex.assistanceKg !== 'number' ||
        !Number.isFinite(ex.assistanceKg) ||
        ex.assistanceKg < 0 ||
        ex.assistanceKg > 200
      ) {
        throw new Error(`La asistencia de "${cleanName}" debe estar entre 0 y 200 kg.`);
      }
      result.assistanceKg = Math.round(ex.assistanceKg * 10) / 10;
    }

    if (typeof ex.targetCapability === 'string') {
      const cleanCap = sanitizeSingleLineText(ex.targetCapability, 60);
      if (cleanCap) result.targetCapability = cleanCap;
    }

    if (typeof ex.selectionReason === 'string') {
      const cleanReason = sanitizeSingleLineText(ex.selectionReason, 140);
      if (cleanReason) result.selectionReason = cleanReason;
    }

    if (typeof ex.techniqueId === 'string') {
      const cleanTech = sanitizeSafeId(ex.techniqueId, '', 40);
      if (cleanTech) result.techniqueId = cleanTech;
    }

    if (typeof ex.setType === 'string') {
      const cleanSetType = sanitizeSafeId(ex.setType, '', 40);
      if (cleanSetType) result.setType = cleanSetType;
    }

    if (typeof ex.repRange === 'string') {
      const cleanRepRange = sanitizeSingleLineText(ex.repRange, 30);
      if (cleanRepRange) result.repRange = cleanRepRange;
    }

    if (typeof ex.supersetGroupId === 'string') {
      const cleanGroup = sanitizeSafeId(ex.supersetGroupId, '', 24);
      if (cleanGroup) result.supersetGroupId = cleanGroup;
    }

    if (typeof ex.tempo === 'string') {
      const cleanTempoCode = sanitizeSingleLineText(ex.tempo, 16);
      if (cleanTempoCode) result.tempo = cleanTempoCode;
    }

    if (typeof ex.customExerciseId === 'string') {
      const cleanCustomId = sanitizeSafeId(ex.customExerciseId, '', 128);
      if (cleanCustomId) result.customExerciseId = cleanCustomId;
    }

    const cleanSetRows = sanitizeRoutineSetRows(ex.setRows);
    if (cleanSetRows) {
      result.setRows = cleanSetRows;
    }

    return result;
  });
}

export function sanitizeRoutineSetRows(raw: unknown): RoutineSetRow[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const rows: RoutineSetRow[] = [];
  for (let i = 0; i < Math.min(20, raw.length); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const setNumber =
      typeof obj.setNumber === 'number' && Number.isFinite(obj.setNumber)
        ? Math.max(1, Math.min(20, Math.round(obj.setNumber)))
        : i + 1;
    const setType = sanitizeSafeId(typeof obj.setType === 'string' ? obj.setType : 'straight', 'straight', 40);
    const repRange =
      sanitizeSingleLineText(typeof obj.repRange === 'string' ? obj.repRange : '8-12', 30) || '8-12';
    const restSeconds =
      typeof obj.restSeconds === 'number' && Number.isFinite(obj.restSeconds)
        ? Math.max(0, Math.min(600, Math.round(obj.restSeconds)))
        : 90;
    const row: RoutineSetRow = {
      setNumber,
      setType,
      repRange,
      restSeconds,
    };
    if (typeof obj.targetLoadKg === 'number' && Number.isFinite(obj.targetLoadKg)) {
      row.targetLoadKg = Math.max(0, Math.min(500, Math.round(obj.targetLoadKg * 10) / 10));
    }
    if (
      typeof obj.targetRpe === 'number' &&
      Number.isFinite(obj.targetRpe) &&
      obj.targetRpe >= 5 &&
      obj.targetRpe <= 10
    ) {
      row.targetRpe = Math.round(obj.targetRpe * 2) / 2;
    }
    if (
      typeof obj.targetRir === 'number' &&
      Number.isFinite(obj.targetRir) &&
      obj.targetRir >= 0 &&
      obj.targetRir <= 5
    ) {
      row.targetRir = Math.round(obj.targetRir);
    }
    if (typeof obj.tempo === 'string') {
      const cleanTempo = sanitizeSingleLineText(obj.tempo, 16);
      if (cleanTempo) row.tempo = cleanTempo;
    }
    if (typeof obj.notes === 'string') {
      const cleanNotes = sanitizeSingleLineText(obj.notes, 100);
      if (cleanNotes) row.notes = cleanNotes;
    }
    rows.push(row);
  }
  return rows.length > 0 ? rows : undefined;
}

export function sanitizeExecutedSetLogs(raw: unknown): ExecutedSetEntry[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const cleaned: ExecutedSetEntry[] = [];
  for (let i = 0; i < Math.min(20, raw.length); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const setIndex =
      typeof obj.setIndex === 'number' && Number.isFinite(obj.setIndex)
        ? Math.max(1, Math.min(20, Math.round(obj.setIndex)))
        : i + 1;
    const weightKg =
      typeof obj.weightKg === 'number' && Number.isFinite(obj.weightKg)
        ? Number(Math.max(0, Math.min(500, obj.weightKg)).toFixed(1))
        : 0;
    const reps =
      typeof obj.reps === 'number' && Number.isFinite(obj.reps)
        ? Math.max(1, Math.min(200, Math.round(obj.reps)))
        : 1;
    const entry: ExecutedSetEntry = {
      setIndex,
      weightKg,
      reps,
      completed: obj.completed !== false,
    };
    if (
      typeof obj.addedLoadKg === 'number' &&
      Number.isFinite(obj.addedLoadKg) &&
      obj.addedLoadKg >= 0 &&
      obj.addedLoadKg <= 250
    ) {
      entry.addedLoadKg = Number(obj.addedLoadKg.toFixed(1));
    }
    if (
      typeof obj.assistanceKg === 'number' &&
      Number.isFinite(obj.assistanceKg) &&
      obj.assistanceKg >= 0 &&
      obj.assistanceKg <= 200
    ) {
      entry.assistanceKg = Number(obj.assistanceKg.toFixed(1));
    }
    if (
      typeof obj.durationSeconds === 'number' &&
      Number.isFinite(obj.durationSeconds) &&
      obj.durationSeconds >= 1 &&
      obj.durationSeconds <= 3600
    ) {
      entry.durationSeconds = Math.round(obj.durationSeconds);
    }
    if (
      typeof obj.rpe === 'number' &&
      Number.isFinite(obj.rpe) &&
      obj.rpe >= 1 &&
      obj.rpe <= 10
    ) {
      entry.rpe = Number(obj.rpe.toFixed(1));
    }
    if (
      typeof obj.rir === 'number' &&
      Number.isFinite(obj.rir) &&
      obj.rir >= 0 &&
      obj.rir <= 5
    ) {
      entry.rir = Math.round(obj.rir);
    }
    cleaned.push(entry);
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

export function validateIntervalConfig(raw: IntervalConfig | undefined): IntervalConfig | undefined {
  if (!raw) return undefined;
  const workSeconds = Number(raw.workSeconds);
  const restSeconds = Number(raw.restSeconds);
  const rounds = Number(raw.rounds);
  if (!Number.isFinite(workSeconds) || workSeconds < 5 || workSeconds > 300) {
    throw new Error('El tiempo de trabajo por intervalo debe estar entre 5 y 300 segundos.');
  }
  if (!Number.isFinite(restSeconds) || restSeconds < 0 || restSeconds > 300) {
    throw new Error('El descanso por intervalo debe estar entre 0 y 300 segundos.');
  }
  if (!Number.isFinite(rounds) || rounds < 1 || rounds > 40) {
    throw new Error('Las rondas del intervalo deben estar entre 1 y 40.');
  }
  return {
    workSeconds: Math.round(workSeconds),
    restSeconds: Math.round(restSeconds),
    rounds: Math.round(rounds),
  };
}

export function sanitizeExercises(exercises: WorkoutRoutine['exercises']): WorkoutRoutine['exercises'] {
  const cleanExercises = (exercises || [])
    .slice(0, SCHEMA_BOUNDS.MAX_EXERCISES)
    .map((ex, i) => {
      const base: WorkoutRoutine['exercises'][number] = {
        id: sanitizeSafeId(ex.id || '', `ex-${i + 1}`, 64),
        name:
          sanitizeSingleLineText(ex.name || '', SCHEMA_BOUNDS.MAX_EXERCISE_NAME) ||
          'Ejercicio',
        muscleGroup: sanitizeSingleLineText(ex.muscleGroup || 'General', 50) || 'General',
        sets:
          typeof ex.sets === 'number' && Number.isFinite(ex.sets)
            ? Math.min(20, Math.max(1, Math.round(ex.sets)))
            : 3,
        reps: sanitizeSingleLineText(ex.reps || '10', 20) || '10',
        weightKg:
          typeof ex.weightKg === 'number' && Number.isFinite(ex.weightKg)
            ? Math.max(0, Math.min(500, ex.weightKg))
            : 0,
        restSeconds:
          typeof ex.restSeconds === 'number' && Number.isFinite(ex.restSeconds)
            ? Math.max(0, Math.min(600, Math.round(ex.restSeconds)))
            : 60,
      };
      if (
        typeof ex.targetRpe === 'number' &&
        Number.isFinite(ex.targetRpe) &&
        ex.targetRpe >= 5 &&
        ex.targetRpe <= 10
      ) {
        base.targetRpe = Math.round(ex.targetRpe * 2) / 2;
      }
      if (
        typeof ex.targetRir === 'number' &&
        Number.isFinite(ex.targetRir) &&
        ex.targetRir >= 0 &&
        ex.targetRir <= 5
      ) {
        base.targetRir = Math.round(ex.targetRir);
      }
      if (typeof ex.tempoOrNotes === 'string') {
        const cleanTempo = sanitizeSingleLineText(ex.tempoOrNotes, SCHEMA_BOUNDS.MAX_TEMPO_NOTES);
        if (cleanTempo) {
          base.tempoOrNotes = cleanTempo;
        }
      }
      if (
        typeof ex.holdSeconds === 'number' &&
        Number.isFinite(ex.holdSeconds) &&
        ex.holdSeconds >= 1 &&
        ex.holdSeconds <= 600
      ) {
        base.holdSeconds = Math.round(ex.holdSeconds);
      }
      if (
        typeof ex.distanceMeters === 'number' &&
        Number.isFinite(ex.distanceMeters) &&
        ex.distanceMeters >= 5 &&
        ex.distanceMeters <= 50000
      ) {
        base.distanceMeters = Math.round(ex.distanceMeters);
      }
      if (typeof ex.paceOrTarget === 'string') {
        const cleanPace = sanitizeSingleLineText(ex.paceOrTarget, SCHEMA_BOUNDS.MAX_PACE_TARGET);
        if (cleanPace) {
          base.paceOrTarget = cleanPace;
        }
      }
      if (typeof ex.videoUrl === 'string' && ex.videoUrl.trim()) {
        const cleanVideo = sanitizeHttpsUrl(ex.videoUrl);
        if (cleanVideo) {
          base.videoUrl = cleanVideo;
        }
      }
      if (ex.loadType && VALID_LOAD_TYPES.has(ex.loadType as ExerciseLoadType)) {
        base.loadType = ex.loadType;
      }
      if (
        typeof ex.addedLoadKg === 'number' &&
        Number.isFinite(ex.addedLoadKg) &&
        ex.addedLoadKg >= 0 &&
        ex.addedLoadKg <= 250
      ) {
        base.addedLoadKg = Math.round(ex.addedLoadKg * 10) / 10;
      }
      if (
        typeof ex.assistanceKg === 'number' &&
        Number.isFinite(ex.assistanceKg) &&
        ex.assistanceKg >= 0 &&
        ex.assistanceKg <= 200
      ) {
        base.assistanceKg = Math.round(ex.assistanceKg * 10) / 10;
      }
      if (typeof ex.targetCapability === 'string') {
        const cleanCap = sanitizeSingleLineText(ex.targetCapability, 60);
        if (cleanCap) base.targetCapability = cleanCap;
      }
      if (typeof ex.selectionReason === 'string') {
        const cleanReason = sanitizeSingleLineText(ex.selectionReason, 140);
        if (cleanReason) base.selectionReason = cleanReason;
      }
      if (typeof ex.techniqueId === 'string') {
        const cleanTech = sanitizeSafeId(ex.techniqueId, '', 40);
        if (cleanTech) base.techniqueId = cleanTech;
      }
      if (typeof ex.setType === 'string') {
        const cleanSetType = sanitizeSafeId(ex.setType, '', 40);
        if (cleanSetType) base.setType = cleanSetType;
      }
      if (typeof ex.repRange === 'string') {
        const cleanRepRange = sanitizeSingleLineText(ex.repRange, 30);
        if (cleanRepRange) base.repRange = cleanRepRange;
      }
      if (typeof ex.supersetGroupId === 'string') {
        const cleanGroup = sanitizeSafeId(ex.supersetGroupId, '', 24);
        if (cleanGroup) base.supersetGroupId = cleanGroup;
      }
      if (typeof ex.tempo === 'string') {
        const cleanTempoCode = sanitizeSingleLineText(ex.tempo, 16);
        if (cleanTempoCode) base.tempo = cleanTempoCode;
      }
      if (typeof ex.customExerciseId === 'string') {
        const cleanCustomId = sanitizeSafeId(ex.customExerciseId, '', 128);
        if (cleanCustomId) base.customExerciseId = cleanCustomId;
      }
      const cleanSetRows = sanitizeRoutineSetRows(ex.setRows);
      if (cleanSetRows) {
        base.setRows = cleanSetRows;
      }
      return base;
    });

  if (cleanExercises.length === 0) {
    cleanExercises.push({
      id: 'ex-1',
      name: 'Sentadilla libre',
      muscleGroup: 'Piernas',
      sets: 3,
      reps: '10',
      weightKg: 20,
      restSeconds: 60,
    });
  }
  return cleanExercises;
}

export function projectUserProfile(docId: string, raw: Record<string, unknown>): UserProfile {
  const goal = VALID_GOALS.has(raw.goal as FitnessGoal)
    ? (raw.goal as FitnessGoal)
    : 'hypertrophy';
  const level = VALID_LEVELS.has(raw.level as FitnessLevel)
    ? (raw.level as FitnessLevel)
    : 'intermediate';
  const membershipTier = VALID_MEMBERSHIP_TIERS.has(raw.membershipTier as MembershipTier)
    ? (raw.membershipTier as MembershipTier)
    : 'promedio';
  const proStatus = VALID_PRO_STATUS.has(raw.proStatus as ProStatus)
    ? (raw.proStatus as ProStatus)
    : 'none';
  const cleanDisplayName =
    sanitizeSingleLineText(
      typeof raw.displayName === 'string' ? raw.displayName : 'Atleta',
      SCHEMA_BOUNDS.MAX_DISPLAY_NAME
    ) || 'Atleta';
  const uid = typeof raw.uid === 'string' ? raw.uid : docId;

  const projected: UserProfile = {
    uid,
    displayName: cleanDisplayName,
    username: normalizeUsername(
      typeof raw.username === 'string' ? raw.username : cleanDisplayName,
      uid
    ),
    bio:
      typeof raw.bio === 'string'
        ? sanitizeMultilineText(raw.bio, SCHEMA_BOUNDS.MAX_BIO)
        : '',
    photoUrl: sanitizeStoredMediaUrl(
      typeof raw.photoUrl === 'string' ? raw.photoUrl : '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    coverUrl: sanitizeStoredMediaUrl(
      typeof raw.coverUrl === 'string' ? raw.coverUrl : '',
      SCHEMA_BOUNDS.MAX_COVER_URL
    ),
    goal,
    level,
    weeklyTargetDays:
      typeof raw.weeklyTargetDays === 'number' && Number.isFinite(raw.weeklyTargetDays)
        ? Math.min(
            SCHEMA_BOUNDS.MAX_WEEKLY_DAYS,
            Math.max(SCHEMA_BOUNDS.MIN_WEEKLY_DAYS, Math.round(raw.weeklyTargetDays))
          )
        : 4,
    inactivityThresholdDays:
      typeof raw.inactivityThresholdDays === 'number' &&
      Number.isFinite(raw.inactivityThresholdDays)
        ? Math.min(
            SCHEMA_BOUNDS.MAX_INACTIVITY_DAYS,
            Math.max(
              SCHEMA_BOUNDS.MIN_INACTIVITY_DAYS,
              Math.round(raw.inactivityThresholdDays)
            )
          )
        : 3,
    notificationsEnabled:
      typeof raw.notificationsEnabled === 'boolean' ? raw.notificationsEnabled : true,
    socialNotificationsEnabled:
      typeof raw.socialNotificationsEnabled === 'boolean'
        ? raw.socialNotificationsEnabled
        : true,
    reminderHour:
      typeof raw.reminderHour === 'string' &&
      /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(raw.reminderHour)
        ? raw.reminderHour
        : '18:00',
    lastAttendanceDate:
      typeof raw.lastAttendanceDate === 'string' &&
      DATE_KEY_PATTERN.test(raw.lastAttendanceDate)
        ? raw.lastAttendanceDate
        : '',
    membershipTier,
    role:
      raw.role === 'admin' || raw.role === 'coach' || raw.role === 'staff'
        ? raw.role
        : 'user',
    homeGymId:
      typeof raw.homeGymId === 'string' && SAFE_ID_PATTERN.test(raw.homeGymId)
        ? raw.homeGymId
        : DEFAULT_GYM_ID,
    elitePassCode:
      typeof raw.elitePassCode === 'string'
        ? raw.elitePassCode.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, SCHEMA_BOUNDS.MAX_PASS_CODE)
        : '',
    proStatus,
    subscriptionStatus:
      raw.subscriptionStatus === 'active' ||
      raw.subscriptionStatus === 'canceled' ||
      raw.subscriptionStatus === 'expired'
        ? raw.subscriptionStatus
        : 'inactive',
    canceledAt: raw.canceledAt ?? null,
    proReference:
      typeof raw.proReference === 'string'
        ? sanitizeSingleLineText(raw.proReference, SCHEMA_BOUNDS.MAX_PRO_REFERENCE)
        : '',
    proExpiresAt: raw.proExpiresAt ?? null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };

  if (
    typeof raw.heightCm === 'number' &&
    Number.isFinite(raw.heightCm) &&
    raw.heightCm >= SCHEMA_BOUNDS.MIN_HEIGHT_CM &&
    raw.heightCm <= SCHEMA_BOUNDS.MAX_HEIGHT_CM
  ) {
    projected.heightCm = Math.round(raw.heightCm);
  }
  if (
    typeof raw.age === 'number' &&
    Number.isFinite(raw.age) &&
    raw.age >= SCHEMA_BOUNDS.MIN_AGE &&
    raw.age <= SCHEMA_BOUNDS.MAX_AGE
  ) {
    projected.age = Math.round(raw.age);
  }
  if (raw.sex === 'male' || raw.sex === 'female') {
    projected.sex = raw.sex;
  }
  if (raw.notificationPrefs && typeof raw.notificationPrefs === 'object') {
    const np = raw.notificationPrefs as Record<string, unknown>;
    projected.notificationPrefs = {
      workouts: typeof np.workouts === 'boolean' ? np.workouts : projected.notificationsEnabled,
      streaks: typeof np.streaks === 'boolean' ? np.streaks : projected.notificationsEnabled,
      social: typeof np.social === 'boolean' ? np.social : projected.socialNotificationsEnabled !== false,
      messages: typeof np.messages === 'boolean' ? np.messages : projected.socialNotificationsEnabled !== false,
      invites: typeof np.invites === 'boolean' ? np.invites : true,
      renewals: typeof np.renewals === 'boolean' ? np.renewals : true,
      creatorPayouts: typeof np.creatorPayouts === 'boolean' ? np.creatorPayouts : true,
    };
  }

  return projected;
}

export function projectPublicProfile(docId: string, raw: Record<string, unknown>): PublicProfile {
  const goal = VALID_GOALS.has(raw.goal as FitnessGoal)
    ? (raw.goal as FitnessGoal)
    : 'hypertrophy';
  const level = VALID_LEVELS.has(raw.level as FitnessLevel)
    ? (raw.level as FitnessLevel)
    : 'intermediate';
  const membershipTier = VALID_MEMBERSHIP_TIERS.has(raw.membershipTier as MembershipTier)
    ? (raw.membershipTier as MembershipTier)
    : 'promedio';
  const displayName =
    sanitizeSingleLineText(
      typeof raw.displayName === 'string' ? raw.displayName : 'Atleta',
      SCHEMA_BOUNDS.MAX_DISPLAY_NAME
    ) || 'Atleta';
  const uid = typeof raw.uid === 'string' ? raw.uid : docId;
  return {
    uid,
    username: normalizeUsername(
      typeof raw.username === 'string' ? raw.username : displayName,
      uid
    ),
    displayName,
    bio:
      typeof raw.bio === 'string'
        ? sanitizeMultilineText(raw.bio, SCHEMA_BOUNDS.MAX_BIO)
        : '',
    photoUrl: sanitizeStoredMediaUrl(
      typeof raw.photoUrl === 'string' ? raw.photoUrl : '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    coverUrl: sanitizeStoredMediaUrl(
      typeof raw.coverUrl === 'string' ? raw.coverUrl : '',
      SCHEMA_BOUNDS.MAX_COVER_URL
    ),
    goal,
    level,
    membershipTier,
    isVerifiedPro: Boolean(raw.isVerifiedPro),
    isCoach: Boolean(raw.isCoach),
    streakDays:
      typeof raw.streakDays === 'number' && Number.isFinite(raw.streakDays)
        ? Math.max(0, Math.min(3650, Math.round(raw.streakDays)))
        : 0,
    updatedAt: raw.updatedAt,
  };
}

export function projectAttendanceLog(docId: string, raw: Record<string, unknown>): AttendanceLog {
  const rawFeeling = typeof raw.feeling === 'string' ? raw.feeling : '';
  const feeling = VALID_POST_WORKOUT_FEELINGS.has(rawFeeling as PostWorkoutFeeling | '')
    ? (rawFeeling as PostWorkoutFeeling | '')
    : '';
  return {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : '',
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : docId,
    routineId: typeof raw.routineId === 'string' ? raw.routineId : '',
    routineName:
      sanitizeSingleLineText(
        typeof raw.routineName === 'string' ? raw.routineName : 'Sesión libre',
        SCHEMA_BOUNDS.MAX_ROUTINE_NAME_LOG
      ) || 'Sesión libre',
    durationMinutes:
      typeof raw.durationMinutes === 'number' && Number.isFinite(raw.durationMinutes)
        ? Math.min(
            SCHEMA_BOUNDS.MAX_DURATION_MIN,
            Math.max(SCHEMA_BOUNDS.MIN_DURATION_MIN, Math.round(raw.durationMinutes))
          )
        : 45,
    notes:
      typeof raw.notes === 'string'
        ? sanitizeMultilineText(raw.notes, SCHEMA_BOUNDS.MAX_NOTES)
        : '',
    feeling,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function projectWorkoutRoutine(docId: string, raw: Record<string, unknown>): WorkoutRoutine {
  const focus = VALID_ROUTINE_FOCUS.has(raw.focus as RoutineFocus)
    ? (raw.focus as RoutineFocus)
    : 'fullbody';
  const discipline = VALID_ROUTINE_DISCIPLINES.has(raw.discipline as RoutineDiscipline)
    ? (raw.discipline as RoutineDiscipline)
    : (focus as RoutineDiscipline);
  const rawPhase = typeof raw.phaseLabel === 'string' ? raw.phaseLabel : '';
  const phaseLabel = VALID_ROUTINE_PHASES.has(rawPhase as RoutinePhase | '')
    ? (rawPhase as RoutinePhase | '')
    : '';
  const rawDays = Array.isArray(raw.scheduledDays) ? raw.scheduledDays : [];
  const rawExercises = Array.isArray(raw.exercises)
    ? (raw.exercises as WorkoutRoutine['exercises'])
    : [];

  let intervals: IntervalConfig | undefined;
  if (raw.intervals && typeof raw.intervals === 'object') {
    const iv = raw.intervals as Record<string, unknown>;
    if (
      typeof iv.workSeconds === 'number' &&
      typeof iv.restSeconds === 'number' &&
      typeof iv.rounds === 'number'
    ) {
      intervals = {
        workSeconds: Math.min(300, Math.max(5, Math.round(iv.workSeconds))),
        restSeconds: Math.min(300, Math.max(0, Math.round(iv.restSeconds))),
        rounds: Math.min(40, Math.max(1, Math.round(iv.rounds))),
      };
    }
  }

  const projected: WorkoutRoutine = {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : '',
    title:
      sanitizeSingleLineText(
        typeof raw.title === 'string' ? raw.title : 'Rutina',
        SCHEMA_BOUNDS.MAX_ROUTINE_TITLE
      ) || 'Rutina',
    focus,
    discipline,
    phaseLabel,
    scheduledDays: rawDays
      .filter((d): d is string => typeof d === 'string' && VALID_DAY_CODES.has(d))
      .slice(0, 7),
    estimatedMinutes:
      typeof raw.estimatedMinutes === 'number' && Number.isFinite(raw.estimatedMinutes)
        ? Math.min(
            SCHEMA_BOUNDS.MAX_ROUTINE_MIN,
            Math.max(SCHEMA_BOUNDS.MIN_ROUTINE_MIN, Math.round(raw.estimatedMinutes))
          )
        : 45,
    exercises: sanitizeExercises(rawExercises),
    assignedByCoach: Boolean(raw.assignedByCoach),
    ...(typeof raw.programId === 'string' && raw.programId.trim()
      ? { programId: sanitizeSafeId(raw.programId, '', 128) }
      : {}),
    ...(typeof raw.sessionRole === 'string' && raw.sessionRole.trim()
      ? { sessionRole: sanitizeSingleLineText(raw.sessionRole, 60) }
      : {}),
    ...(typeof raw.sessionPurpose === 'string' && raw.sessionPurpose.trim()
      ? { sessionPurpose: sanitizeSingleLineText(raw.sessionPurpose, 220) }
      : {}),
    ...(VALID_LEVELS.has(raw.level as FitnessLevel) ? { level: raw.level as FitnessLevel } : {}),
    ...(typeof raw.folderId === 'string' && raw.folderId.trim()
      ? { folderId: sanitizeSafeId(raw.folderId, '', 64) }
      : {}),
    ...(typeof raw.notes === 'string' && raw.notes.trim()
      ? { notes: sanitizeMultilineText(raw.notes, SCHEMA_BOUNDS.MAX_ROUTINE_NOTES) }
      : {}),
    ...(typeof raw.archived === 'boolean' ? { archived: raw.archived } : {}),
    ...(typeof raw.methodologyId === 'string' && raw.methodologyId.trim()
      ? { methodologyId: sanitizeSafeId(raw.methodologyId, '', 60) }
      : {}),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
  if (intervals) {
    projected.intervals = intervals;
  }
  return projected;
}

export function projectReminderNotification(
  docId: string,
  raw: Record<string, unknown>
): ReminderNotification {
  const type = VALID_NOTIF_TYPES.has(raw.type as NotificationType)
    ? (raw.type as NotificationType)
    : 'inactivity_alert';
  return {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : '',
    title: sanitizeSingleLineText(
      typeof raw.title === 'string' ? raw.title : '',
      SCHEMA_BOUNDS.MAX_NOTIF_TITLE
    ),
    message: sanitizeMultilineText(
      typeof raw.message === 'string' ? raw.message : '',
      SCHEMA_BOUNDS.MAX_NOTIF_MESSAGE
    ),
    daysInactive:
      typeof raw.daysInactive === 'number' && Number.isFinite(raw.daysInactive)
        ? Math.max(0, Math.min(365, Math.round(raw.daysInactive)))
        : 0,
    type,
    read: Boolean(raw.read),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function projectWeightLog(docId: string, raw: Record<string, unknown>): WeightLog {
  return {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : '',
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : docId,
    weightKg:
      typeof raw.weightKg === 'number' && Number.isFinite(raw.weightKg)
        ? Number(
            Math.min(
              SCHEMA_BOUNDS.MAX_WEIGHT_KG,
              Math.max(SCHEMA_BOUNDS.MIN_WEIGHT_KG, raw.weightKg)
            ).toFixed(1)
          )
        : 70,
    notes:
      typeof raw.notes === 'string'
        ? sanitizeSingleLineText(raw.notes, SCHEMA_BOUNDS.MAX_WEIGHT_NOTES)
        : '',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function projectLiftLog(docId: string, raw: Record<string, unknown>): LiftLog {
  const muscleGroup = VALID_MUSCLE_GROUPS.has(raw.muscleGroup as LiftMuscleGroup)
    ? (raw.muscleGroup as LiftMuscleGroup)
    : 'Full Body';
  const weightKg =
    typeof raw.weightKg === 'number' && Number.isFinite(raw.weightKg)
      ? Number(
          Math.min(
            SCHEMA_BOUNDS.MAX_LIFT_WEIGHT_KG,
            Math.max(SCHEMA_BOUNDS.MIN_LIFT_WEIGHT_KG, raw.weightKg)
          ).toFixed(1)
        )
      : 0;
  const sets =
    typeof raw.sets === 'number' && Number.isFinite(raw.sets)
      ? Math.min(SCHEMA_BOUNDS.MAX_LIFT_SETS, Math.max(SCHEMA_BOUNDS.MIN_LIFT_SETS, Math.round(raw.sets)))
      : 3;
  const reps =
    typeof raw.reps === 'number' && Number.isFinite(raw.reps)
      ? Math.min(SCHEMA_BOUNDS.MAX_LIFT_REPS, Math.max(SCHEMA_BOUNDS.MIN_LIFT_REPS, Math.round(raw.reps)))
      : 10;
  const projected: LiftLog = {
    id: docId,
    userId: typeof raw.userId === 'string' ? raw.userId : '',
    exerciseName:
      sanitizeSingleLineText(
        typeof raw.exerciseName === 'string' ? raw.exerciseName : 'Ejercicio',
        SCHEMA_BOUNDS.MAX_EXERCISE_NAME
      ) || 'Ejercicio',
    muscleGroup,
    weightKg,
    sets,
    reps,
    notes:
      typeof raw.notes === 'string'
        ? sanitizeSingleLineText(raw.notes, SCHEMA_BOUNDS.MAX_LIFT_NOTES)
        : '',
    dateKey:
      typeof raw.dateKey === 'string' && DATE_KEY_PATTERN.test(raw.dateKey)
        ? raw.dateKey
        : getTodayKey(),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
  if (typeof raw.rpe === 'number' && Number.isFinite(raw.rpe) && raw.rpe >= 1 && raw.rpe <= 10) {
    projected.rpe = Number(raw.rpe.toFixed(1));
  }
  if (typeof raw.rir === 'number' && Number.isFinite(raw.rir) && raw.rir >= 0 && raw.rir <= 5) {
    projected.rir = Math.round(raw.rir);
  }
  if (raw.loadType && VALID_LOAD_TYPES.has(raw.loadType as ExerciseLoadType)) {
    projected.loadType = raw.loadType as ExerciseLoadType;
  }
  if (
    typeof raw.addedLoadKg === 'number' &&
    Number.isFinite(raw.addedLoadKg) &&
    raw.addedLoadKg >= 0 &&
    raw.addedLoadKg <= 250
  ) {
    projected.addedLoadKg = Number(raw.addedLoadKg.toFixed(1));
  }
  if (
    typeof raw.assistanceKg === 'number' &&
    Number.isFinite(raw.assistanceKg) &&
    raw.assistanceKg >= 0 &&
    raw.assistanceKg <= 200
  ) {
    projected.assistanceKg = Number(raw.assistanceKg.toFixed(1));
  }
  if (
    typeof raw.durationSeconds === 'number' &&
    Number.isFinite(raw.durationSeconds) &&
    raw.durationSeconds >= 1 &&
    raw.durationSeconds <= 3600
  ) {
    projected.durationSeconds = Math.round(raw.durationSeconds);
  }
  const cleanSetLogs = sanitizeExecutedSetLogs(raw.setLogs);
  if (cleanSetLogs) {
    projected.setLogs = cleanSetLogs;
  }
  return projected;
}

export function projectGymPass(docId: string, raw: Record<string, unknown>): GymPass {
  const rawStatus = typeof raw.status === 'string' ? raw.status : '';
  const status: GymPassStatus =
    rawStatus === 'utilizado' || rawStatus === 'expirado' || rawStatus === 'revocado'
      ? rawStatus
      : raw.active === false
      ? 'revocado'
      : 'disponible';
  return {
    code: typeof raw.code === 'string' ? raw.code : docId,
    label:
      sanitizeSingleLineText(
        typeof raw.label === 'string' ? raw.label : 'Pase QR Alba Fitness',
        SCHEMA_BOUNDS.MAX_PASS_LABEL
      ) || 'Pase QR Alba Fitness',
    active: Boolean(raw.active) && status === 'disponible',
    gymId:
      typeof raw.gymId === 'string' && SAFE_ID_PATTERN.test(raw.gymId)
        ? raw.gymId
        : DEFAULT_GYM_ID,
    singleUse: typeof raw.singleUse === 'boolean' ? raw.singleUse : true,
    status,
    expiresAt: raw.expiresAt ?? null,
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : ADMIN_EMAIL,
    usedBy: typeof raw.usedBy === 'string' ? raw.usedBy : undefined,
    usedAt: raw.usedAt ?? null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function projectCommunityPost(docId: string, raw: Record<string, unknown>): CommunityPost {
  const authorTier = VALID_AUTHOR_TIERS.has(raw.authorTier as CommunityAuthorTier)
    ? (raw.authorTier as CommunityAuthorTier)
    : 'promedio';
  const category = VALID_COMMUNITY_CATEGORIES.has(raw.category as CommunityCategory)
    ? (raw.category as CommunityCategory)
    : 'entrenamiento';
  const mediaType = VALID_POST_MEDIA_TYPES.has(raw.mediaType as PostMediaType)
    ? (raw.mediaType as PostMediaType)
    : 'none';
  const cleanMediaUrl =
    mediaType === 'none'
      ? ''
      : sanitizeStoredMediaUrl(
          typeof raw.mediaUrl === 'string' ? raw.mediaUrl : '',
          SCHEMA_BOUNDS.MAX_MEDIA_URL
        );
  const rawVideoFormat = typeof raw.videoFormat === 'string' ? raw.videoFormat : '';
  const inferredVideoFormat: 'short' | 'long' | undefined =
    mediaType === 'video'
      ? VALID_VIDEO_FORMATS.has(rawVideoFormat as 'short' | 'long')
        ? (rawVideoFormat as 'short' | 'long')
        : cleanMediaUrl.includes('/shorts/') || cleanMediaUrl.includes('tiktok.com') || cleanMediaUrl.includes('reels')
        ? 'short'
        : 'long'
      : undefined;

  return {
    id: docId,
    authorId: typeof raw.authorId === 'string' ? raw.authorId : '',
    authorName:
      sanitizeSingleLineText(
        typeof raw.authorName === 'string' ? raw.authorName : 'Atleta',
        SCHEMA_BOUNDS.MAX_DISPLAY_NAME
      ) || 'Atleta',
    authorUsername:
      typeof raw.authorUsername === 'string'
        ? normalizeUsername(raw.authorUsername, String(raw.authorId || 'alba'))
        : '',
    authorPhotoUrl: sanitizeStoredMediaUrl(
      typeof raw.authorPhotoUrl === 'string' ? raw.authorPhotoUrl : '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    authorTier,
    authorVerified:
      typeof raw.authorVerified === 'boolean'
        ? raw.authorVerified
        : authorTier !== 'promedio',
    audience: raw.audience === 'all_members' ? 'all_members' : 'pro_elite',
    category,
    mediaType,
    ...(inferredVideoFormat ? { videoFormat: inferredVideoFormat } : {}),
    mediaUrl: cleanMediaUrl,
    content: sanitizeMultilineText(
      typeof raw.content === 'string' ? raw.content : '',
      COMMUNITY_BOUNDS.MAX_POST_CONTENT
    ),
    workoutSummary:
      typeof raw.workoutSummary === 'string'
        ? sanitizeSingleLineText(raw.workoutSummary, COMMUNITY_BOUNDS.MAX_WORKOUT_SUMMARY)
        : '',
    isPinned: Boolean(raw.isPinned),
    likesCount:
      typeof raw.likesCount === 'number' && Number.isFinite(raw.likesCount)
        ? Math.max(0, Math.min(100000, Math.round(raw.likesCount)))
        : 0,
    dislikesCount:
      typeof raw.dislikesCount === 'number' && Number.isFinite(raw.dislikesCount)
        ? Math.max(0, Math.min(100000, Math.round(raw.dislikesCount)))
        : 0,
    commentsCount:
      typeof raw.commentsCount === 'number' && Number.isFinite(raw.commentsCount)
        ? Math.max(0, Math.min(100000, Math.round(raw.commentsCount)))
        : 0,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function projectCommunityComment(docId: string, raw: Record<string, unknown>): CommunityComment {
  const authorTier = VALID_AUTHOR_TIERS.has(raw.authorTier as CommunityAuthorTier)
    ? (raw.authorTier as CommunityAuthorTier)
    : 'promedio';
  const mediaType = VALID_COMMENT_MEDIA_TYPES.has(raw.mediaType as CommentMediaType)
    ? (raw.mediaType as CommentMediaType)
    : 'none';
  return {
    id: docId,
    postId: typeof raw.postId === 'string' ? raw.postId : '',
    authorId: typeof raw.authorId === 'string' ? raw.authorId : '',
    authorName:
      sanitizeSingleLineText(
        typeof raw.authorName === 'string' ? raw.authorName : 'Atleta',
        SCHEMA_BOUNDS.MAX_DISPLAY_NAME
      ) || 'Atleta',
    authorUsername:
      typeof raw.authorUsername === 'string'
        ? normalizeUsername(raw.authorUsername, String(raw.authorId || 'alba'))
        : '',
    authorPhotoUrl: sanitizeStoredMediaUrl(
      typeof raw.authorPhotoUrl === 'string' ? raw.authorPhotoUrl : '',
      SCHEMA_BOUNDS.MAX_PHOTO_URL
    ),
    authorTier,
    authorVerified:
      typeof raw.authorVerified === 'boolean'
        ? raw.authorVerified
        : authorTier !== 'promedio',
    content: sanitizeMultilineText(
      typeof raw.content === 'string' ? raw.content : '',
      COMMUNITY_BOUNDS.MAX_COMMENT_CONTENT
    ),
    mediaType,
    mediaUrl:
      mediaType === 'none'
        ? ''
        : sanitizeStoredMediaUrl(
            typeof raw.mediaUrl === 'string' ? raw.mediaUrl : '',
            COMMUNITY_BOUNDS.MAX_COMMENT_MEDIA_URL
          ),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function projectCommunityStudy(docId: string, raw: Record<string, unknown>): CommunityStudy {
  const topic = VALID_STUDY_TOPICS.has(raw.topic as StudyTopic)
    ? (raw.topic as StudyTopic)
    : 'hipertrofia';
  const evidenceLevel = VALID_EVIDENCE_LEVELS.has(raw.evidenceLevel as StudyEvidenceLevel)
    ? (raw.evidenceLevel as StudyEvidenceLevel)
    : 'meta_analisis';

  return {
    id: docId,
    title: sanitizeSingleLineText(
      typeof raw.title === 'string' ? raw.title : '',
      STUDY_BOUNDS.MAX_TITLE
    ),
    authors: sanitizeSingleLineText(
      typeof raw.authors === 'string' ? raw.authors : '',
      STUDY_BOUNDS.MAX_AUTHORS
    ),
    journal: sanitizeSingleLineText(
      typeof raw.journal === 'string' ? raw.journal : '',
      STUDY_BOUNDS.MAX_JOURNAL
    ),
    year:
      typeof raw.year === 'number' && Number.isFinite(raw.year)
        ? Math.min(STUDY_BOUNDS.MAX_YEAR, Math.max(STUDY_BOUNDS.MIN_YEAR, Math.round(raw.year)))
        : new Date().getFullYear(),
    topic,
    evidenceLevel,
    audience: 'pro_elite',
    summary: sanitizeMultilineText(
      typeof raw.summary === 'string' ? raw.summary : '',
      STUDY_BOUNDS.MAX_SUMMARY
    ),
    practicalTakeaway: sanitizeMultilineText(
      typeof raw.practicalTakeaway === 'string' ? raw.practicalTakeaway : '',
      STUDY_BOUNDS.MAX_TAKEAWAY
    ),
    sourceUrl: sanitizeHttpsUrl(typeof raw.sourceUrl === 'string' ? raw.sourceUrl : ''),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}
