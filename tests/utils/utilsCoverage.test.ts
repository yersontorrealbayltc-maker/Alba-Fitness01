import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type {
  AttendanceLog,
  CommunityStudy,
  LiftLog,
  PublicProfile,
  TrainingProgramRecord,
  UserProfile,
  WorkoutRoutine,
} from '../../src/types';

// Mocks for securityMfaUtils & notifications & coachVoiceAdapter
const webauthnMocks = vi.hoisted(() => ({
  platformAuthenticatorIsAvailable: vi.fn(async () => true),
  startRegistration: vi.fn(async () => ({ id: 'cred-1', rawId: 'cred-1', type: 'public-key' })),
  startAuthentication: vi.fn(async () => ({ id: 'cred-1', rawId: 'cred-1', type: 'public-key' })),
}));

vi.mock('@simplewebauthn/browser', () => {
  class WebAuthnError extends Error {
    code: string;
    constructor({ message, code = 'ERROR_CEREMONY_ABORTED' }: { message: string; code?: string }) {
      super(message);
      this.name = 'WebAuthnError';
      this.code = code;
    }
  }
  return {
    platformAuthenticatorIsAvailable: webauthnMocks.platformAuthenticatorIsAvailable,
    startRegistration: webauthnMocks.startRegistration,
    startAuthentication: webauthnMocks.startAuthentication,
    WebAuthnError,
  };
});

import { WebAuthnError } from '@simplewebauthn/browser';
import { computeUserAchievements } from '../../src/utils/achievements';
import { computeMotivationSnapshot } from '../../src/utils/motivation';
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendDeviceNotification,
} from '../../src/utils/notifications';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  clearMfaSessionUnlock,
  detectDeviceBiometricLabel,
  formatTotpSecretForDisplay,
  generateTotpQrDataUrl,
  isMfaSessionUnlocked,
  isPlatformBiometricSupported,
  mapWebAuthnErrorToSpanish,
  markMfaSessionUnlocked,
  startWebAuthnBiometricAuthentication,
  startWebAuthnBiometricRegistration,
} from '../../src/utils/securityMfaUtils';
import { CURATED_SCIENCE_STUDIES } from '../../src/utils/scienceStudies';
import {
  OFFICIAL_APP_SHARE_URL,
  buildAchievementsSharePayload,
  buildAnalyticsSharePayload,
  buildAttendanceSharePayload,
  buildLiftSharePayload,
  buildProfileSharePayload,
  buildRoutineSharePayload,
  buildStudySharePayload,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  copyShareText,
  getOfficialAppShareUrl,
  resolveOfficialAppShareUrl,
  triggerNativeShare,
} from '../../src/utils/shareUtils';
import {
  buildPersonalizedStarterRoutines,
  calculateCurrentStreak,
  calculateDaysSinceLastVisit,
  calculateLongestStreak,
  comparePeriodAttendanceAndVolume,
  computeExecutedWeeklyMuscleVolume,
  computeExerciseLiftStats,
  computeWeeklyMuscleVolume,
  daysBetween,
  formatLiftMetricLabel,
  formatReadableDateEs,
  getCurrentWeekDates,
  getMonthCalendarCells,
  getTodayDayCode,
  getTodayKey,
  normalizeExerciseKey,
  toDateKey,
} from '../../src/utils/fitnessUtils';
import { resolveVerifiedExerciseAnimation } from '../../src/utils/albaExerciseAnimations';
import {
  computeContextTrainingStats,
  computeSkillProgressMetrics,
  resolveTrainingStatsDomain,
} from '../../src/utils/trainingContextStats';
import {
  buildWorkoutHistoryEntries,
  filterWorkoutHistoryEntries,
  formatHistoryDuration,
  getQuickTestStorageKey,
  readLocalQuickTestSessions,
  saveLocalQuickTestSession,
} from '../../src/utils/workoutHistory';
import {
  detectBrowserVoiceSupport,
  speakCoachText,
  startCoachVoiceDictation,
  stopCoachSpeech,
} from '../../src/utils/coachVoiceAdapter';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'u1',
    displayName: 'Alba Atleta',
    username: 'alba_atleta',
    bio: 'Constancia',
    photoUrl: '',
    coverUrl: '',
    goal: 'hypertrophy',
    level: 'intermediate',
    weeklyTargetDays: 3,
    inactivityThresholdDays: 4,
    notificationsEnabled: true,
    reminderHour: '18:00',
    lastAttendanceDate: '',
    membershipTier: 'pro',
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  };
}

describe('achievements & motivation', () => {
  it('computes achievements and daily motivation snapshots accurately', () => {
    const today = getTodayKey();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = toDateKey(yesterdayDate);
    const twoAgoDate = new Date();
    twoAgoDate.setDate(twoAgoDate.getDate() - 2);
    const twoAgo = toDateKey(twoAgoDate);

    const logs: AttendanceLog[] = [
      { id: '1', userId: 'u1', dateKey: twoAgo, routineId: 'r1', routineName: 'A', durationMinutes: 65, notes: '' },
      { id: '2', userId: 'u1', dateKey: yesterday, routineId: 'r1', routineName: 'B', durationMinutes: 60, notes: '' },
      { id: '3', userId: 'u1', dateKey: today, routineId: 'r1', routineName: 'C', durationMinutes: 50, notes: '' },
    ];
    const profile = makeProfile({ weeklyTargetDays: 3 });

    const achs = computeUserAchievements(logs, profile);
    expect(achs.find((a) => a.id === 'first-workout')?.unlocked).toBe(true);
    expect(achs.find((a) => a.id === 'streak-3')?.unlocked).toBe(true);

    const snapToday = computeMotivationSnapshot(logs, [{ id: 'w1', userId: 'u1', dateKey: today, weightKg: 72, notes: '' }], profile);
    expect(snapToday.attendedToday).toBe(true);
    expect(snapToday.headline).toContain('Racha de');
    expect(snapToday.level.totalXp).toBeGreaterThan(300);

    // One away from weekly goal (weeklyTarget=3, logs on yesterday & twoAgo)
    const snapAlmost = computeMotivationSnapshot(logs.slice(0, 2), [], makeProfile({ weeklyTargetDays: 3 }));
    expect(snapAlmost.attendedToday).toBe(false);

    // Inactive threshold branch
    const snapInactive = computeMotivationSnapshot(
      [{ id: 'old', userId: 'u1', dateKey: '2025-01-01', routineId: 'r1', routineName: 'Old', durationMinutes: 45, notes: '' }],
      [],
      makeProfile({ inactivityThresholdDays: 3 })
    );
    expect(snapInactive.headline).toContain('volver');
  });

  it('excludes short <=2 min, rapid test, and review logs from computeUserAchievements consistently with streaks', () => {
    const today = getTodayKey();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = toDateKey(yesterdayDate);
    const twoAgoDate = new Date();
    twoAgoDate.setDate(twoAgoDate.getDate() - 2);
    const twoAgo = toDateKey(twoAgoDate);

    const nonCountableLogs: AttendanceLog[] = [
      { id: 'short-2', userId: 'u1', dateKey: twoAgo, routineId: 'r1', routineName: 'Short', durationMinutes: 2, notes: '' },
      { id: 'rapid', userId: 'u1', dateKey: yesterday, routineId: 'r1', routineName: 'Test', durationMinutes: 15, notes: 'Sesión marcada como prueba rapida' },
      { id: 'review', userId: 'u1', dateKey: today, routineId: 'r1', routineName: 'Rev', durationMinutes: 25, notes: '[Estado: En revisión]' },
    ];
    const profile = makeProfile({ weeklyTargetDays: 2 });

    const noneCounted = computeUserAchievements(nonCountableLogs, profile);
    expect(noneCounted.find((a) => a.id === 'first-workout')).toMatchObject({
      unlocked: false,
      progressCurrent: 0,
    });
    expect(noneCounted.find((a) => a.id === 'sessions-12')?.progressCurrent).toBe(0);
    expect(noneCounted.find((a) => a.id === 'weekly-goal')).toMatchObject({
      unlocked: false,
      progressCurrent: 0,
    });
    expect(noneCounted.find((a) => a.id === 'streak-3')?.progressCurrent).toBe(0);
    expect(noneCounted.find((a) => a.id === 'minutes-600')?.progressCurrent).toBe(0);

    const mixedLogs: AttendanceLog[] = [
      ...nonCountableLogs,
      { id: 'valid-3', userId: 'u1', dateKey: today, routineId: 'r1', routineName: 'Movilidad', durationMinutes: 3, notes: 'Completada' },
    ];
    const withOneValid = computeUserAchievements(mixedLogs, profile);
    expect(withOneValid.find((a) => a.id === 'first-workout')).toMatchObject({
      unlocked: true,
      progressCurrent: 1,
    });
    expect(withOneValid.find((a) => a.id === 'sessions-12')?.progressCurrent).toBe(1);
    expect(withOneValid.find((a) => a.id === 'minutes-600')?.progressCurrent).toBe(3);
    expect(withOneValid.find((a) => a.id === 'streak-3')?.progressCurrent).toBe(1);
  });
});

describe('notifications & securityMfaUtils & scienceStudies', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('handles browser notification permissions and dispatch safely', async () => {
    vi.stubGlobal('window', undefined);
    expect(getNotificationPermission()).toBe('unsupported');
    expect(await requestNotificationPermission()).toBe('unsupported');
    expect(await sendDeviceNotification('T', 'B')).toBe(false);

    const NotificationCtor = vi.fn() as any;
    NotificationCtor.permission = 'granted';
    NotificationCtor.requestPermission = vi.fn(async () => 'granted');
    vi.stubGlobal('Notification', NotificationCtor);
    vi.stubGlobal('window', { Notification: NotificationCtor });
    vi.stubGlobal('navigator', {
      serviceWorker: {
        ready: Promise.resolve({ showNotification: vi.fn(async () => {}) }),
      },
    });

    expect(getNotificationPermission()).toBe('granted');
    expect(await requestNotificationPermission()).toBe('granted');
    expect(await sendDeviceNotification('Hola', 'Entrena hoy')).toBe(true);

    // Fallback to window Notification constructor when no SW
    vi.stubGlobal('navigator', {});
    expect(await sendDeviceNotification('Hola', 'Fallback')).toBe(true);

    NotificationCtor.permission = 'denied';
    expect(await sendDeviceNotification('Hola', 'Blocked')).toBe(false);
  });

  it('covers securityMfaUtils helpers, QR generation, sessionStorage, and WebAuthn wrappers', async () => {
    const raw = new Uint8Array([1, 2, 250, 255]);
    const b64 = bytesToBase64Url(raw);
    expect(Array.from(base64UrlToBytes(b64))).toEqual(Array.from(raw));
    expect(formatTotpSecretForDisplay('JBSWY3DPEHPK3PXP')).toBe('JBSW Y3DP EHPK 3PXP');

    const qrDataUrl = await generateTotpQrDataUrl('otpauth://totp/Alba:user?secret=JBSWY3DPEHPK3PXP');
    expect(qrDataUrl.startsWith('data:image/png;base64,')).toBe(true);

    const store = makeStorage();
    vi.stubGlobal('sessionStorage', store);
    vi.stubGlobal('window', { sessionStorage: store, PublicKeyCredential: function () {} });
    vi.stubGlobal('navigator', { credentials: {}, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' });

    expect(isMfaSessionUnlocked('u1', 't1')).toBe(false);
    markMfaSessionUnlocked('u1', 't1');
    expect(isMfaSessionUnlocked('u1', 't1')).toBe(true);
    clearMfaSessionUnlock('u1', 't1');
    expect(isMfaSessionUnlocked('u1', 't1')).toBe(false);

    expect(detectDeviceBiometricLabel()).toContain('iOS');
    expect(await isPlatformBiometricSupported()).toBe(true);

    const reg = await startWebAuthnBiometricRegistration({} as any);
    expect(reg.deviceLabel).toContain('iOS');
    await expect(startWebAuthnBiometricAuthentication({} as any)).resolves.toMatchObject({ id: 'cred-1' });

    expect(mapWebAuthnErrorToSpanish(new WebAuthnError({ message: 'aborted', code: 'ERROR_CEREMONY_ABORTED' } as any))).toContain('cancelada');
    expect(mapWebAuthnErrorToSpanish(new WebAuthnError({ message: 'dup', code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' } as any))).toContain('Ya existe');
    expect(mapWebAuthnErrorToSpanish(new WebAuthnError({ message: 'nosup', code: 'ERROR_AUTHENTICATOR_GENERAL_ERROR' } as any))).toContain('no dispone');
    expect(mapWebAuthnErrorToSpanish(new WebAuthnError({ message: 'sec', code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY' } as any))).toContain('No se pudo');
    expect(mapWebAuthnErrorToSpanish(new Error('publickey-credentials policy blocked'))).toContain('marcos embebidos');

    webauthnMocks.platformAuthenticatorIsAvailable.mockResolvedValueOnce(false);
    await expect(startWebAuthnBiometricRegistration({} as any)).rejects.toThrow('no reporta autenticador');
  });

  it('exposes curated scientific studies with valid metadata', () => {
    expect(CURATED_SCIENCE_STUDIES.length).toBeGreaterThanOrEqual(6);
    expect(CURATED_SCIENCE_STUDIES.every((s) => Boolean(s.sourceUrl?.startsWith('https://')))).toBe(true);
  });
});

describe('shareUtils & fitnessUtils', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('resolves OFFICIAL_APP_SHARE_URL from production env and falls back cleanly without preview URLs', () => {
    expect(OFFICIAL_APP_SHARE_URL).not.toContain('ais-pre-');
    expect(OFFICIAL_APP_SHARE_URL).not.toContain('ais-dev-');

    expect(resolveOfficialAppShareUrl('https://albafitness.ejemplo.com/', '')).toBe(
      'https://albafitness.ejemplo.com'
    );
    expect(resolveOfficialAppShareUrl('https://ais-pre-demo.us-east5.run.app', '')).toBe('');
    expect(resolveOfficialAppShareUrl('https://ais-dev-demo.us-east5.run.app', '')).toBe('');
    expect(resolveOfficialAppShareUrl('http://localhost:3000', '')).toBe('');
    expect(resolveOfficialAppShareUrl('javascript:alert(1)', '')).toBe('');
    expect(resolveOfficialAppShareUrl('', 'https://ais-pre-demo.us-east5.run.app')).toBe('');
    expect(resolveOfficialAppShareUrl('', 'https://app.albafitness.example')).toBe(
      'https://app.albafitness.example'
    );
  });

  it('builds all share payloads, social URLs, and native/clipboard share actions', async () => {
    vi.stubEnv('VITE_APP_URL', 'https://app.albafitness.example');
    expect(getOfficialAppShareUrl()).toBe('https://app.albafitness.example');

    const pubProfile: PublicProfile = {
      uid: 'u1',
      displayName: 'Alba',
      username: 'alba',
      bio: '',
      photoUrl: '',
      coverUrl: '',
      goal: 'strength',
      level: 'advanced',
      membershipTier: 'pro',
      isVerifiedPro: true,
      streakDays: 5,
    };
    const pShare = buildProfileSharePayload({ profile: pubProfile, streakDays: 5, sessionsCount: 20, followersCount: 4 });
    expect(pShare.url).toBe('https://app.albafitness.example');
    expect(buildWhatsAppShareUrl(pShare)).toContain('https://wa.me/?text=');
    expect(buildWhatsAppShareUrl(pShare)).toContain(encodeURIComponent('https://app.albafitness.example'));
    expect(buildXShareUrl(pShare)).toContain('https://twitter.com/intent/tweet?');
    expect(buildXShareUrl(pShare)).toContain('url=https%3A%2F%2Fapp.albafitness.example');

    expect(buildAnalyticsSharePayload({ displayName: 'Alba', windowLabel: '30d', totalSessions: 12, avgWeeklySessions: '3.0', latestWeightKg: 70.5, weightDeltaLabel: '-1.2 kg' }).communityText).toContain('70.5 kg');
    expect(buildLiftSharePayload({ id: 'l1', userId: 'u1', exerciseName: 'Sentadilla', muscleGroup: 'Piernas', weightKg: 120, sets: 4, reps: 5, rpe: 8, notes: '', dateKey: '2026-03-01' }).communityText).toContain('140 kg');
    expect(buildRoutineSharePayload({ id: 'r1', userId: 'u1', title: 'Full', focus: 'fullbody', scheduledDays: ['lun'], estimatedMinutes: 45, assignedByCoach: false, exercises: Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, name: `Ex${i}`, muscleGroup: 'Core', sets: 3, reps: '10', weightKg: 0, restSeconds: 60 })) }).communityText).toContain('+1 más');
    expect(buildAttendanceSharePayload({ routineName: 'Pierna', durationMinutes: 55, dateKey: '2026-03-01', feeling: 'optimo' }, 4).communityText).toContain('Racha de 4');
    expect(buildStudySharePayload(CURATED_SCIENCE_STUDIES[0] as CommunityStudy).communityText).toContain('2017');
    expect(buildAchievementsSharePayload({ displayName: 'Alba', unlockedCount: 4, totalCount: 6, streakDays: 4, totalSessions: 15 }).communityText).toContain('4/6');

    const writeText = vi.fn(async () => {});
    const shareFn = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText }, share: shareFn });
    expect(await copyShareText(pShare)).toBe(true);
    expect(await triggerNativeShare(pShare)).toBe('shared');

    shareFn.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'));
    expect(await triggerNativeShare(pShare)).toBe('cancelled');

    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await triggerNativeShare(pShare)).toBe('copied');

    // Clean fallback when VITE_APP_URL is unset
    vi.stubEnv('VITE_APP_URL', '');
    const noUrlShare = buildProfileSharePayload({ profile: pubProfile, streakDays: 5, sessionsCount: 20, followersCount: 4 });
    expect(noUrlShare.url).toBeUndefined();
    expect(buildXShareUrl(noUrlShare)).not.toContain('url=');
  });

  it('covers fitnessUtils date helpers, lift formatting, muscle volume, comparison, and starter routines', () => {
    expect(DAY_CODE_VALID(getTodayDayCode())).toBe(true);
    expect(normalizeExerciseKey('  Dominadás  Estrictas ')).toBe('dominadas estrictas');
    expect(formatReadableDateEs('')).toBe('Sin registro');
    expect(formatReadableDateEs('2026-03-15')).toContain('Marzo');
    expect(daysBetween('2026-03-01', '2026-03-10')).toBe(9);
    expect(getMonthCalendarCells(2026, 2).length % 7).toBe(0);
    expect(getCurrentWeekDates()).toHaveLength(7);

    const baseLift: LiftLog = { id: '1', userId: 'u1', exerciseName: 'Dominadas', muscleGroup: 'Espalda', weightKg: 0, sets: 3, reps: 10, notes: '', dateKey: '2026-03-01' };
    expect(formatLiftMetricLabel({ ...baseLift, loadType: 'isometric', durationSeconds: 25 })).toBe('3×25s');
    expect(formatLiftMetricLabel({ ...baseLift, loadType: 'cardio_distance', durationSeconds: 60 })).toBe('3×60s');
    expect(formatLiftMetricLabel({ ...baseLift, loadType: 'bodyweight' })).toContain('Peso corporal');
    expect(formatLiftMetricLabel({ ...baseLift, loadType: 'weighted_bodyweight', addedLoadKg: 20 })).toContain('+20 kg');
    expect(formatLiftMetricLabel({ ...baseLift, loadType: 'assisted_bodyweight', assistanceKg: 10 })).toContain('-10 kg');
    expect(formatLiftMetricLabel({ ...baseLift, loadType: 'external_load', weightKg: 80 })).toContain('80 kg');

    const liftStats = computeExerciseLiftStats([
      { ...baseLift, dateKey: '2026-03-01', reps: 8, loadType: 'bodyweight' },
      { ...baseLift, id: '2', dateKey: '2026-03-05', reps: 12, loadType: 'bodyweight' },
      { id: '3', userId: 'u1', exerciseName: 'Press', muscleGroup: 'Pecho', weightKg: 80, sets: 4, reps: 8, notes: '', dateKey: '2026-03-05' },
    ]);
    expect(liftStats.get('dominadas')?.prReps.reps).toBe(12);

    const routines: WorkoutRoutine[] = [
      {
        id: 'r1',
        userId: 'u1',
        title: 'Torso',
        focus: 'hypertrophy',
        scheduledDays: ['lun', 'jue'],
        estimatedMinutes: 50,
        assignedByCoach: false,
        exercises: [{ id: 'e1', name: 'Press', muscleGroup: 'Pecho', sets: 4, reps: '10', weightKg: 80, restSeconds: 90 }],
      },
    ];
    expect(computeWeeklyMuscleVolume(routines)[0].weeklySets).toBe(8);
    expect(computeExecutedWeeklyMuscleVolume([{ id: 'l1', userId: 'u1', exerciseName: 'Press', muscleGroup: 'Pecho', weightKg: 80, sets: 4, reps: 10, notes: '', dateKey: '2026-03-09' }], 7, '2026-03-10')[0].effectiveSets).toBe(4);

    const logs: AttendanceLog[] = [
      { id: 'a1', userId: 'u1', dateKey: '2026-03-09', routineId: 'r1', routineName: 'Torso', durationMinutes: 50, notes: '' },
      { id: 'a2', userId: 'u1', dateKey: '2026-03-08', routineId: 'r1', routineName: 'Pierna', durationMinutes: 50, notes: '' },
      { id: 'a3', userId: 'u1', dateKey: '2026-03-01', routineId: 'r1', routineName: 'Torso', durationMinutes: 50, notes: '' },
      { id: 'a_skip', userId: 'u1', dateKey: '2026-03-10', routineId: 'r1', routineName: 'Test', durationMinutes: 1, notes: 'prueba rapida' },
    ];
    expect(calculateLongestStreak(logs)).toBe(2);
    expect(calculateDaysSinceLastVisit(logs)).toBeGreaterThanOrEqual(0);
    expect(calculateCurrentStreak(logs)).toBeGreaterThanOrEqual(0);

    const comp = comparePeriodAttendanceAndVolume(logs, [], 7, '2026-03-10');
    expect(comp.currentSessions).toBe(2);
    expect(comp.previousSessions).toBe(1);

    expect(buildPersonalizedStarterRoutines('u1', 'fat_loss', 'beginner')).toHaveLength(3);
    expect(buildPersonalizedStarterRoutines('u1', 'strength', 'advanced')).toHaveLength(3);
  });
});

function DAY_CODE_VALID(code: string) {
  return ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'].includes(code);
}

describe('albaExerciseAnimations, trainingContextStats, workoutHistory, coachVoiceAdapter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves and evaluates all verified 3D biomechanical specs without inventing unverified ones', () => {
    const names = [
      'Sentadilla libre con barra',
      'Zancadas con mancuernas',
      'Flexiones estrictas (Push-ups)',
      'Dominadas pronas estrictas',
      'Fondos en paralelas profundos',
      'Peso muerto rumano',
      'Remo con barra',
      'Press militar de pie',
      'Press de banca plano',
      'Elevaciones laterales',
      'Curl de bíceps con barra Z',
      'Extensión de tríceps en polea',
      'Kettlebell Swing',
      'Plancha abdominal',
      'L-Sit',
      'Handstand',
      'Tuck Planche',
      'Front Lever',
      'Jalón al pecho en polea',
    ];
    for (const n of names) {
      const res = resolveVerifiedExerciseAnimation(n);
      expect(res.verified).toBe(true);
      if (res.verified) {
        for (const t of [0, 0.25, 0.5, 0.75, 0.96]) {
          const pose = res.spec.evaluatePose(t);
          expect(typeof pose.phaseLabel).toBe('string');
          expect(Number.isFinite(pose.rootY)).toBe(true);
        }
      }
    }

    expect(resolveVerifiedExerciseAnimation('').verified).toBe(false);
    expect(resolveVerifiedExerciseAnimation('Ejercicio Inventado XYZ').verified).toBe(false);
    expect(resolveVerifiedExerciseAnimation('Cinta de correr', 'cardio_erg').verified).toBe(true);
    expect(resolveVerifiedExerciseAnimation('Movimiento libre sin patrón', 'unverified').verified).toBe(false);
  });

  it('computes context training stats across all 8 domains cleanly', () => {
    const today = getTodayKey();
    const routines: WorkoutRoutine[] = [
      {
        id: 'rt1',
        userId: 'u1',
        title: 'Gimnasia Anillas',
        focus: 'strength',
        discipline: 'gymnastics',
        scheduledDays: ['lun'],
        estimatedMinutes: 45,
        assignedByCoach: false,
        intervals: { rounds: 6, workSeconds: 30, restSeconds: 30 },
        exercises: [{ id: 'e1', name: 'Tuck Planche', muscleGroup: 'Hombros', sets: 4, reps: '15s', weightKg: 0, restSeconds: 120 }],
      },
    ];
    const logs: AttendanceLog[] = [
      { id: '1', userId: 'u1', dateKey: today, routineId: 'rt1', routineName: 'Gimnasia Anillas', durationMinutes: 45, notes: '' },
    ];
    const lifts: LiftLog[] = [
      { id: 'l1', userId: 'u1', exerciseName: 'Tuck Planche', muscleGroup: 'Hombros', weightKg: 0, loadType: 'isometric', durationSeconds: 18, sets: 4, reps: 1, notes: 'anillas', dateKey: today },
      { id: 'l2', userId: 'u1', exerciseName: 'Dominada lastrada', muscleGroup: 'Espalda', weightKg: 20, addedLoadKg: 20, loadType: 'weighted_bodyweight', sets: 4, reps: 5, rpe: 8, notes: '', dateKey: today },
      { id: 'l3', userId: 'u1', exerciseName: 'Flexiones', muscleGroup: 'Pecho', weightKg: 0, loadType: 'bodyweight', sets: 3, reps: 20, notes: '', dateKey: today },
      { id: 'l4', userId: 'u1', exerciseName: 'Sentadilla', muscleGroup: 'Piernas', weightKg: 110, loadType: 'external_load', sets: 4, reps: 5, rpe: 8.5, setLogs: [{ setIndex: 0, setNumber: 1, weightKg: 110, reps: 5, distanceMeters: 400, completed: true }], notes: '', dateKey: today },
    ];

    expect(resolveTrainingStatsDomain('calisthenics', undefined, undefined, 'tuck planche')).toBe('calisthenics_skills');
    expect(resolveTrainingStatsDomain('calisthenics', undefined, 'basica')).toBe('calisthenics_basic');
    expect(resolveTrainingStatsDomain('hiit')).toBe('cardio_intervals');

    const domains = [
      'calisthenics_basic',
      'weighted_calisthenics',
      'strength_weighted',
      'gymnastics_skills',
      'calisthenics_skills',
      'hypertrophy',
      'cardio_intervals',
      'mobility_general',
    ] as const;

    for (const overrideDomain of domains) {
      const stats = computeContextTrainingStats({
        activeRoutine: routines[0],
        activeProgram: { id: 'p1', userId: 'u1', title: 'P', disciplineId: 'gymnastics', objectiveId: 'o', objectiveLabel: 'O', methodologyId: 'm', methodologyLabel: 'M', daysPerWeek: 3, status: 'active', currentVersion: 1, periodizationJson: '{}', versionsJson: '[]', assessmentJson: '{}' } as TrainingProgramRecord,
        routines,
        logs,
        liftLogs: lifts,
        overrideDomain,
      });
      expect(stats.domain).toBe(overrideDomain);
      expect(stats.cards.length).toBeGreaterThanOrEqual(3);
    }

    const skills = computeSkillProgressMetrics(lifts);
    expect(skills.find((s) => s.skillId === 'planche')?.bestHoldSeconds).toBe(18);
  });

  it('builds, stores, and filters workout history entries', () => {
    const store = makeStorage();
    (globalThis as any).window = { localStorage: store };

    expect(getQuickTestStorageKey('u1')).toContain('u1');
    const saved = saveLocalQuickTestSession('u1', {
      id: 'qt-1',
      userId: 'u1',
      dateKey: '2026-03-09',
      createdAtMs: 1000,
      routineId: 'r1',
      routineName: 'Tabata Express',
      status: 'exploratory_test',
      durationSeconds: 75,
      completedSetsCount: 1,
      totalPlannedSets: 6,
      reasonTitle: 'Prueba rápida',
      explanation: 'Solo prueba',
      exercisesSummary: [{ name: 'Burpees', muscleGroup: 'Full Body', plannedSets: 6, completedSets: 1, reps: '20s', weightKg: 0 }],
    });
    expect(saved).toHaveLength(1);
    expect(readLocalQuickTestSessions('u1')).toHaveLength(1);

    const entries = buildWorkoutHistoryEntries({
      logs: [
        { id: 'a1', userId: 'u1', dateKey: '2026-03-10', routineId: 'r1', routineName: 'Fuerza Torso', durationMinutes: 55, feeling: 'optimo', notes: 'Buena sesión', createdAt: new Date('2026-03-10T10:00:00Z') },
        { id: 'a2', userId: 'u1', dateKey: '2026-03-01', routineId: '', routineName: 'Calistenia Libre', durationMinutes: 30, notes: '[Estado: incompleta 2/6]', createdAt: { seconds: 1772360000 } },
      ],
      liftLogs: [{ id: 'l1', userId: 'u1', exerciseName: 'Press Banca', muscleGroup: 'Pecho', weightKg: 90, sets: 4, reps: 6, notes: 'desde rutina "Fuerza Torso"', dateKey: '2026-03-10' }],
      routines: [],
      quickTestSessions: saved,
    });
    expect(entries).toHaveLength(3);

    expect(filterWorkoutHistoryEntries(entries, { dateRange: '7d', todayKey: '2026-03-10' }).length).toBe(2);
    expect(filterWorkoutHistoryEntries(entries, { dateRange: '30d', query: 'Press Banca', todayKey: '2026-03-10' })).toHaveLength(1);
    expect(filterWorkoutHistoryEntries(entries, { dateRange: 'custom', fromDate: '2026-03-09', toDate: '2026-03-10' })).toHaveLength(2);
    expect(formatHistoryDuration(45, 1)).toBe('45 s');
    expect(formatHistoryDuration(3000, 50)).toBe('50 min');
  });

  it('covers coachVoiceAdapter dictation and TTS speech lifecycle with mocks', () => {
    delete (globalThis as any).window;
    expect(detectBrowserVoiceSupport().status).toBe('unsupported_browser');

    const speak = vi.fn();
    const cancel = vi.fn();
    let instance: any = null;
    class MockSR {
      lang = '';
      interimResults = false;
      continuous = false;
      maxAlternatives = 1;
      onresult: any = null;
      onerror: any = null;
      onend: any = null;
      constructor() {
        instance = this;
      }
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
    }
    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      onstart: any = null;
      onend: any = null;
      onerror: any = null;
      constructor(t: string) {
        this.text = t;
      }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    vi.stubGlobal('window', {
      SpeechRecognition: MockSR,
      speechSynthesis: { speak, cancel },
    });

    expect(detectBrowserVoiceSupport(false).status).toBe('ready');
    expect(detectBrowserVoiceSupport(true).status).toBe('permission_denied');

    const onTranscript = vi.fn();
    const onError = vi.fn();
    const onEnd = vi.fn();
    const stop = startCoachVoiceDictation({ onTranscript, onError, onEnd });
    expect(stop).not.toBeNull();
    instance.onresult({ results: [{ isFinal: true, 0: { transcript: 'Hola Alba' } }] });
    expect(onTranscript).toHaveBeenCalledWith('Hola Alba', true);
    instance.onerror({ error: 'not-allowed' });
    instance.onerror({ error: 'no-speech' });
    instance.onerror({ error: 'network' });
    expect(onError).toHaveBeenCalledTimes(3);
    instance.onend();
    expect(onEnd).toHaveBeenCalled();
    stop!();

    expect(speakCoachText('**Hola** atleta!')).toBe(true);
    expect(speak).toHaveBeenCalled();
    stopCoachSpeech();
    expect(cancel).toHaveBeenCalled();
  });
});
