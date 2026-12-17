import { AttendanceLog, LiftLog, PublicProfile, WorkoutRoutine, CommunityStudy } from '../types';
import { FEELING_LABELS, GOAL_LABELS, LEVEL_LABELS } from './fitnessUtils';

function isTemporaryPreviewHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower.startsWith('ais-pre-') ||
    lower.startsWith('ais-dev-') ||
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '[::1]'
  );
}

function normalizeShareUrlCandidate(raw?: string, requireHttps = false): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const validProto = requireHttps
      ? parsed.protocol === 'https:'
      : parsed.protocol === 'https:' || parsed.protocol === 'http:';
    if (!validProto || isTemporaryPreviewHost(parsed.hostname)) {
      return '';
    }
    const pathClean =
      parsed.pathname && parsed.pathname !== '/'
        ? parsed.pathname.replace(/\/+$/, '')
        : '';
    return `${parsed.origin}${pathClean}`;
  } catch {
    return '';
  }
}

function readConfiguredShareEnv(): string {
  const viteVal =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_APP_URL === 'string'
      ? import.meta.env.VITE_APP_URL
      : '';
  if (viteVal && viteVal.trim()) return viteVal;
  if (typeof process !== 'undefined' && process.env && typeof process.env.VITE_APP_URL === 'string') {
    return process.env.VITE_APP_URL;
  }
  return '';
}

export function resolveOfficialAppShareUrl(
  configuredUrl?: string,
  runtimeOrigin?: string
): string {
  const fromEnv = normalizeShareUrlCandidate(
    configuredUrl !== undefined ? configuredUrl : readConfiguredShareEnv(),
    false
  );
  if (fromEnv) return fromEnv;

  const fallbackOrigin =
    runtimeOrigin !== undefined
      ? runtimeOrigin
      : typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
  return normalizeShareUrlCandidate(fallbackOrigin, true);
}

export function getOfficialAppShareUrl(): string {
  return resolveOfficialAppShareUrl();
}

export const OFFICIAL_APP_SHARE_URL = resolveOfficialAppShareUrl();

export interface SharePayload {
  title: string;
  text: string;
  communityText: string;
  url?: string;
}

function cleanText(raw: string, maxLen = 480): string {
  return (raw || '')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function buildProfileSharePayload(params: {
  profile: PublicProfile;
  streakDays: number;
  sessionsCount: number;
  followersCount: number;
}): SharePayload {
  const { profile, streakDays, sessionsCount, followersCount } = params;
  const shareUrl = getOfficialAppShareUrl();
  const communityText = cleanText(
    `Perfil de ${profile.displayName} (@${profile.username}) en Alba Fitness · Objetivo: ${GOAL_LABELS[profile.goal]} (${LEVEL_LABELS[profile.level]}) · Racha: ${streakDays} días · ${sessionsCount} sesiones · ${followersCount} seguidores.`
  );
  return {
    title: `${profile.displayName} en Alba Fitness`,
    text: shareUrl
      ? `${communityText}\nEntrena conmigo en Alba Fitness:`
      : `${communityText}\nEntrena conmigo en Alba Fitness.`,
    communityText,
    ...(shareUrl ? { url: shareUrl } : {}),
  };
}

export function buildAnalyticsSharePayload(params: {
  displayName: string;
  windowLabel: string;
  totalSessions: number;
  avgWeeklySessions: string;
  latestWeightKg: number | null;
  weightDeltaLabel: string;
}): SharePayload {
  const shareUrl = getOfficialAppShareUrl();
  const weightSnippet =
    params.latestWeightKg !== null
      ? `Peso actual: ${params.latestWeightKg.toFixed(1)} kg (${params.weightDeltaLabel})`
      : 'Seguimiento constante de asistencia';
  const communityText = cleanText(
    `Mi resumen de progreso (${params.windowLabel}) en Alba Fitness: ${params.totalSessions} sesiones (${params.avgWeeklySessions}/sem) · ${weightSnippet}. ¡Seguimos sumando! 💪`
  );
  return {
    title: `Progreso de ${params.displayName} — Alba Fitness`,
    text: `${communityText}\n`,
    communityText,
    ...(shareUrl ? { url: shareUrl } : {}),
  };
}

export function buildLiftSharePayload(lift: LiftLog): SharePayload {
  const shareUrl = getOfficialAppShareUrl();
  const volume = Math.round(lift.weightKg * lift.sets * lift.reps);
  const est1Rm =
    lift.reps > 1
      ? Math.round(lift.weightKg * (1 + lift.reps / 30))
      : Math.round(lift.weightKg);
  const communityText = cleanText(
    `Marca anotada en ${lift.exerciseName} (${lift.muscleGroup}): ${lift.weightKg} kg × ${lift.sets} series × ${lift.reps} reps (Volumen ${volume} kg · 1RM est. ${est1Rm} kg)${
      lift.rpe ? ` · RPE ${lift.rpe}` : ''
    }. 💪`
  );
  return {
    title: `Marca en ${lift.exerciseName} — Alba Fitness`,
    text: shareUrl
      ? `${communityText}\nRegistrado en Alba Fitness:`
      : `${communityText}\nRegistrado en Alba Fitness.`,
    communityText,
    ...(shareUrl ? { url: shareUrl } : {}),
  };
}

export function buildRoutineSharePayload(routine: WorkoutRoutine): SharePayload {
  const shareUrl = getOfficialAppShareUrl();
  const topExercises = routine.exercises
    .slice(0, 4)
    .map((ex) => `${ex.name} (${ex.sets}×${ex.reps})`)
    .join(', ');
  const communityText = cleanText(
    `Comparto mi rutina "${routine.title}" (~${routine.estimatedMinutes} min): ${topExercises}${
      routine.exercises.length > 4 ? ` +${routine.exercises.length - 4} más` : ''
    }. 🏋️`
  );
  return {
    title: `Rutina: ${routine.title} — Alba Fitness`,
    text: shareUrl
      ? `${communityText}\nÁrmala en Alba Fitness:`
      : `${communityText}\nÁrmala en Alba Fitness.`,
    communityText,
    ...(shareUrl ? { url: shareUrl } : {}),
  };
}

export function buildAttendanceSharePayload(
  log: Pick<AttendanceLog, 'routineName' | 'durationMinutes' | 'dateKey' | 'feeling'>,
  streakDays?: number
): SharePayload {
  const shareUrl = getOfficialAppShareUrl();
  const feelingLabel =
    log.feeling && log.feeling in FEELING_LABELS
      ? ` · Sensación: ${FEELING_LABELS[log.feeling]}`
      : '';
  const streakSnippet =
    typeof streakDays === 'number' && streakDays > 1 ? ` · Racha de ${streakDays} días 🔥` : '';
  const communityText = cleanText(
    `¡Entreno completado! "${log.routineName}" (${log.durationMinutes} min · ${log.dateKey})${feelingLabel}${streakSnippet} en Alba Fitness. 💪`
  );
  return {
    title: `Sesión: ${log.routineName} — Alba Fitness`,
    text: `${communityText}\n`,
    communityText,
    ...(shareUrl ? { url: shareUrl } : {}),
  };
}

export function buildStudySharePayload(study: CommunityStudy): SharePayload {
  const shareUrl = getOfficialAppShareUrl();
  const communityText = cleanText(
    `Estudio destacado (${study.year}): "${study.title}" — ${study.authors}. Aplicación en el gym: ${study.practicalTakeaway}`
  );
  return {
    title: `${study.title} — Alba Fitness`,
    text: shareUrl
      ? `${communityText}\nExplora evidencia científica en Alba Fitness:`
      : `${communityText}\nExplora evidencia científica en Alba Fitness.`,
    communityText,
    ...(shareUrl ? { url: shareUrl } : {}),
  };
}

export function buildAchievementsSharePayload(params: {
  displayName: string;
  unlockedCount: number;
  totalCount: number;
  streakDays: number;
  totalSessions: number;
}): SharePayload {
  const shareUrl = getOfficialAppShareUrl();
  const communityText = cleanText(
    `${params.displayName} lleva ${params.unlockedCount}/${params.totalCount} medallas desbloqueadas en Alba Fitness · Racha de ${params.streakDays} días y ${params.totalSessions} entrenamientos completados. 🏅🔥`
  );
  return {
    title: `Logros de ${params.displayName} — Alba Fitness`,
    text: `${communityText}\n`,
    communityText,
    ...(shareUrl ? { url: shareUrl } : {}),
  };
}

export function buildWhatsAppShareUrl(payload: SharePayload): string {
  const shareUrl = payload.url || getOfficialAppShareUrl();
  const full = shareUrl ? `${payload.text} ${shareUrl}`.trim() : payload.text.trim();
  return `https://wa.me/?text=${encodeURIComponent(full)}`;
}

export function buildXShareUrl(payload: SharePayload): string {
  const shareUrl = payload.url || getOfficialAppShareUrl();
  const params = new URLSearchParams({
    text: payload.communityText.slice(0, 240),
    ...(shareUrl ? { url: shareUrl } : {}),
  });
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}

export async function copyShareText(payload: SharePayload): Promise<boolean> {
  const shareUrl = payload.url || getOfficialAppShareUrl();
  const full = shareUrl ? `${payload.text} ${shareUrl}`.trim() : payload.text.trim();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(full);
    return true;
  }
  return false;
}

export async function triggerNativeShare(
  payload: SharePayload
): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = payload.url || getOfficialAppShareUrl();
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        ...(url ? { url } : {}),
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }
  const ok = await copyShareText(payload);
  return ok ? 'copied' : 'cancelled';
}
