import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, requireVerifiedSession } from '../../firebase';
import { subscribeSharedChannel } from '../sharedFirestoreSubscriptions';
import {
  ADMIN_EMAIL,
  AppLanguageCode,
  AttendanceLog,
  BiologicalSex,
  BodyMeasurementLog,
  DEFAULT_GYM_ID,
  ExecutedSetEntry,
  ExerciseLoadType,
  FitnessGoal,
  FitnessLevel,
  LengthUnit,
  LiftLog,
  LiftMuscleGroup,
  MembershipTier,
  NotificationPreferences,
  NotificationType,
  PostWorkoutFeeling,
  ProgressPhotoPose,
  ProgressPhotoRecord,
  ReminderNotification,
  RoutineDiscipline,
  RoutineFocus,
  SCHEMA_BOUNDS,
  SocialVisibilitySetting,
  TrainingProgramRecord,
  TrainingProgramStatus,
  UserAppPreferences,
  UserProfile,
  WeightLog,
  WeightUnit,
  WorkoutRoutine,
} from '../../types';
import {
  buildPersonalizedStarterRoutines,
  calculateCurrentStreak,
  getTodayKey,
} from '../../utils/fitnessUtils';
import { sanitizeStoredMediaUrl } from '../../utils/mediaUtils';
import {
  assertAllowedEnum,
  assertValidDateKey,
  assertValidDocId,
  DATE_KEY_PATTERN,
  generateShortId,
  getEffectiveTier,
  normalizeUsername,
  projectAttendanceLog,
  projectLiftLog,
  projectReminderNotification,
  projectUserProfile,
  projectWeightLog,
  projectWorkoutRoutine,
  SAFE_ID_PATTERN,
  sanitizeExecutedSetLogs,
  sanitizeHttpsUrl,
  sanitizeMultilineText,
  sanitizeSafeId,
  sanitizeSingleLineText,
  toTimestampSeconds,
  VALID_GOALS,
  VALID_LEVELS,
  VALID_LOAD_TYPES,
  VALID_MEMBERSHIP_TIERS,
  VALID_MUSCLE_GROUPS,
  VALID_NOTIF_TYPES,
  VALID_POST_WORKOUT_FEELINGS,
  VALID_PROGRAM_STATUSES,
  VALID_ROUTINE_DISCIPLINES,
  VALID_ROUTINE_FOCUS,
  VALID_ROUTINE_PHASES,
  validateAndSanitizeExercisesStrict,
  validateIntervalConfig,
  validateScheduledDaysStrict,
} from './validatorsAndNormalizers';

export async function syncPublicProfileFromUser(
  profile: UserProfile,
  userEmail: string,
  streakDays = 0
): Promise<void> {
  const safeUid = assertValidDocId(profile.uid, 'usuario');
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const effectiveTier = getEffectiveTier(profile);
  const storedTier: MembershipTier = VALID_MEMBERSHIP_TIERS.has(
    profile.membershipTier as MembershipTier
  )
    ? (profile.membershipTier as MembershipTier)
    : 'promedio';
  const isVerifiedPro = isAdmin || effectiveTier === 'pro' || effectiveTier === 'elite';

  const pubPayload: Record<string, unknown> = {
    uid: safeUid,
    username: normalizeUsername(profile.username || profile.displayName, safeUid),
    displayName:
      sanitizeSingleLineText(profile.displayName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME) || 'Atleta',
    bio: sanitizeMultilineText(profile.bio || '', SCHEMA_BOUNDS.MAX_BIO),
    photoUrl: sanitizeStoredMediaUrl(profile.photoUrl || '', SCHEMA_BOUNDS.MAX_PHOTO_URL),
    coverUrl: sanitizeStoredMediaUrl(profile.coverUrl || '', SCHEMA_BOUNDS.MAX_COVER_URL),
    goal: VALID_GOALS.has(profile.goal) ? profile.goal : 'hypertrophy',
    level: VALID_LEVELS.has(profile.level) ? profile.level : 'intermediate',
    membershipTier: storedTier,
    isVerifiedPro,
    isCoach: isAdmin,
    streakDays: Math.max(0, Math.min(3650, Math.round(streakDays))),
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'publicProfiles', safeUid), pubPayload, { merge: true });
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  if (!user.emailVerified) {
    throw new Error('Tu cuenta de correo electrónico debe estar verificada para usar Alba Fitness.');
  }
  const safeUid = assertValidDocId(user.uid, 'usuario');
  const userPath = `users/${safeUid}`;
  const userRef = doc(db, 'users', safeUid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existingProfile = projectUserProfile(snap.id, snap.data() as Record<string, unknown>);
      getDocs(
        query(collection(db, 'users', safeUid, 'attendance'), where('userId', '==', safeUid))
      )
        .then((attSnap) => {
          const logs = attSnap.docs.map((d) =>
            projectAttendanceLog(d.id, d.data() as Record<string, unknown>)
          );
          const realStreak = calculateCurrentStreak(logs);
          return syncPublicProfileFromUser(existingProfile, user.email || '', realStreak);
        })
        .catch(() => {
          syncPublicProfileFromUser(existingProfile, user.email || '', 0).catch(() => {});
        });
      return existingProfile;
    }

    const displayName =
      sanitizeSingleLineText(
        user.displayName || user.email?.split('@')[0] || 'Atleta',
        SCHEMA_BOUNDS.MAX_DISPLAY_NAME
      ) || 'Atleta';
    const photoUrl = sanitizeHttpsUrl(user.photoURL || '') || 'preset:iron';
    const defaultUsername = normalizeUsername(
      user.email?.split('@')[0] || displayName,
      safeUid
    );

    const newProfile: UserProfile = {
      uid: safeUid,
      displayName,
      username: defaultUsername,
      bio: 'Entrenando constancia diaria en Alba Fitness.',
      photoUrl,
      coverUrl: 'preset:cover-club',
      goal: 'hypertrophy',
      level: 'intermediate',
      weeklyTargetDays: 4,
      inactivityThresholdDays: 3,
      notificationsEnabled: true,
      socialNotificationsEnabled: true,
      reminderHour: '18:00',
      lastAttendanceDate: '',
      membershipTier: 'promedio',
      role: user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() ? 'admin' : 'user',
      homeGymId: DEFAULT_GYM_ID,
      proStatus: 'none',
      subscriptionStatus: 'inactive',
      proReference: '',
      proExpiresAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);
    await syncPublicProfileFromUser(newProfile, user.email || '', 0).catch(() => {});

    // Seed personalized starter routines for the new user
    const starters = buildPersonalizedStarterRoutines(
      safeUid,
      newProfile.goal,
      newProfile.level
    );
    const batch = writeBatch(db);
    for (const routine of starters) {
      const safeRoutineId = assertValidDocId(routine.id, 'rutina inicial');
      const rRef = doc(db, 'users', safeUid, 'routines', safeRoutineId);
      batch.set(rRef, {
        ...routine,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}`;
  return onSnapshot(
    doc(db, 'users', safeUid),
    (snap) => {
      onData(
        snap.exists()
          ? projectUserProfile(snap.id, snap.data() as Record<string, unknown>)
          : null
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeAttendance(
  uid: string,
  onData: (logs: AttendanceLog[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/attendance`;
  const q = query(
    collection(db, 'users', safeUid, 'attendance'),
    where('userId', '==', safeUid),
    limit(1500)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectAttendanceLog(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeRoutines(
  uid: string,
  onData: (routines: WorkoutRoutine[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/routines`;
  const q = query(
    collection(db, 'users', safeUid, 'routines'),
    where('userId', '==', safeUid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        projectWorkoutRoutine(d.id, d.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeNotifications(
  uid: string,
  onData: (notifications: ReminderNotification[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/notifications`;
  return subscribeSharedChannel<ReminderNotification[]>(
    `notifications:${safeUid}`,
    (emit) => {
      const q = query(
        collection(db, 'users', safeUid, 'notifications'),
        where('userId', '==', safeUid),
        limit(100)
      );
      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs
            .map((d) => projectReminderNotification(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => b.id.localeCompare(a.id));
          emit(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      );
    },
    onData
  );
}

export function subscribeWeights(
  uid: string,
  onData: (weights: WeightLog[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/weights`;
  const q = query(
    collection(db, 'users', safeUid, 'weights'),
    where('userId', '==', safeUid),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectWeightLog(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateUserProfilePreferences(
  uid: string,
  updates: {
    displayName: string;
    username?: string;
    bio?: string;
    photoUrl?: string;
    coverUrl?: string;
    goal: FitnessGoal;
    level: FitnessLevel;
    weeklyTargetDays: number;
    inactivityThresholdDays: number;
    notificationsEnabled: boolean;
    socialNotificationsEnabled?: boolean;
    notificationPrefs?: NotificationPreferences;
    reminderHour: string;
    heightCm?: number;
    age?: number;
    sex?: BiologicalSex;
  },
  syncContext?: { userEmail: string; profile: UserProfile; streakDays?: number }
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}`;
  const cleanName =
    sanitizeSingleLineText(updates.displayName, SCHEMA_BOUNDS.MAX_DISPLAY_NAME) || 'Atleta';
  const goal = assertAllowedEnum(updates.goal, VALID_GOALS, 'objetivo');
  const level = assertAllowedEnum(updates.level, VALID_LEVELS, 'nivel');
  const weeklyTargetDays = Math.min(
    SCHEMA_BOUNDS.MAX_WEEKLY_DAYS,
    Math.max(SCHEMA_BOUNDS.MIN_WEEKLY_DAYS, Math.round(updates.weeklyTargetDays))
  );
  const inactivityThresholdDays = Math.min(
    SCHEMA_BOUNDS.MAX_INACTIVITY_DAYS,
    Math.max(SCHEMA_BOUNDS.MIN_INACTIVITY_DAYS, Math.round(updates.inactivityThresholdDays))
  );
  const reminderHour = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(updates.reminderHour)
    ? updates.reminderHour
    : '18:00';

  const payload: Record<string, unknown> = {
    displayName: cleanName,
    goal,
    level,
    weeklyTargetDays,
    inactivityThresholdDays,
    notificationsEnabled: Boolean(updates.notificationsEnabled),
    reminderHour,
    updatedAt: serverTimestamp(),
  };

  if (updates.username !== undefined) {
    payload.username = normalizeUsername(updates.username, safeUid);
  }
  if (updates.bio !== undefined) {
    payload.bio = sanitizeMultilineText(updates.bio, SCHEMA_BOUNDS.MAX_BIO);
  }
  if (updates.photoUrl !== undefined) {
    payload.photoUrl = sanitizeStoredMediaUrl(updates.photoUrl, SCHEMA_BOUNDS.MAX_PHOTO_URL);
  }
  if (updates.coverUrl !== undefined) {
    payload.coverUrl = sanitizeStoredMediaUrl(updates.coverUrl, SCHEMA_BOUNDS.MAX_COVER_URL);
  }
  if (updates.socialNotificationsEnabled !== undefined) {
    payload.socialNotificationsEnabled = Boolean(updates.socialNotificationsEnabled);
  }
  if (updates.notificationPrefs !== undefined) {
    payload.notificationPrefs = {
      workouts: Boolean(updates.notificationPrefs.workouts),
      streaks: Boolean(updates.notificationPrefs.streaks),
      social: Boolean(updates.notificationPrefs.social),
      messages: Boolean(updates.notificationPrefs.messages),
      invites: Boolean(updates.notificationPrefs.invites),
      renewals: Boolean(updates.notificationPrefs.renewals),
      creatorPayouts: Boolean(updates.notificationPrefs.creatorPayouts),
    };
  }

  if (typeof updates.heightCm === 'number' && Number.isFinite(updates.heightCm)) {
    payload.heightCm = Math.min(
      SCHEMA_BOUNDS.MAX_HEIGHT_CM,
      Math.max(SCHEMA_BOUNDS.MIN_HEIGHT_CM, Math.round(updates.heightCm))
    );
  }

  if (typeof updates.age === 'number' && Number.isFinite(updates.age)) {
    payload.age = Math.min(
      SCHEMA_BOUNDS.MAX_AGE,
      Math.max(SCHEMA_BOUNDS.MIN_AGE, Math.round(updates.age))
    );
  }

  if (updates.sex === 'male' || updates.sex === 'female') {
    payload.sex = updates.sex;
  }

  try {
    await updateDoc(doc(db, 'users', safeUid), payload);
    if (syncContext) {
      const merged: UserProfile = {
        ...syncContext.profile,
        displayName: cleanName,
        username:
          (payload.username as string | undefined) ?? syncContext.profile.username,
        bio: (payload.bio as string | undefined) ?? syncContext.profile.bio,
        photoUrl:
          (payload.photoUrl as string | undefined) ?? syncContext.profile.photoUrl,
        coverUrl:
          (payload.coverUrl as string | undefined) ?? syncContext.profile.coverUrl,
        goal,
        level,
      };
      await syncPublicProfileFromUser(
        merged,
        syncContext.userEmail,
        syncContext.streakDays || 0
      ).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAttendanceLog(
  uid: string,
  dateKey: string,
  payload: {
    routineId?: string;
    routineName: string;
    durationMinutes: number;
    notes?: string;
    feeling?: PostWorkoutFeeling | '';
  },
  allLogs: AttendanceLog[]
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeDateKey = assertValidDateKey(dateKey);
  const path = `users/${safeUid}/attendance/${safeDateKey}`;
  const ref = doc(db, 'users', safeUid, 'attendance', safeDateKey);

  const routineName =
    sanitizeSingleLineText(payload.routineName, SCHEMA_BOUNDS.MAX_ROUTINE_NAME_LOG) ||
    'Sesión libre';
  const rawDuration = Number.isFinite(payload.durationMinutes) ? payload.durationMinutes : 45;
  const durationMinutes = Math.min(
    SCHEMA_BOUNDS.MAX_DURATION_MIN,
    Math.max(SCHEMA_BOUNDS.MIN_DURATION_MIN, Math.round(rawDuration))
  );
  const notes = sanitizeMultilineText(payload.notes || '', SCHEMA_BOUNDS.MAX_NOTES);
  const routineId = (payload.routineId || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  const feeling = assertAllowedEnum(
    payload.feeling || '',
    VALID_POST_WORKOUT_FEELINGS,
    'sensación post-entreno'
  );

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        routineId,
        routineName,
        durationMinutes,
        notes,
        feeling,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: safeUid,
        dateKey: safeDateKey,
        routineId,
        routineName,
        durationMinutes,
        notes,
        feeling,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const latestKey =
      [safeDateKey, ...allLogs.map((l) => l.dateKey)]
        .filter((k) => DATE_KEY_PATTERN.test(k))
        .sort((a, b) => b.localeCompare(a))[0] || '';

    await updateDoc(doc(db, 'users', safeUid), {
      lastAttendanceDate: latestKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAttendanceLog(
  uid: string,
  dateKey: string,
  remainingLogs: AttendanceLog[]
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeDateKey = assertValidDateKey(dateKey);
  const path = `users/${safeUid}/attendance/${safeDateKey}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'attendance', safeDateKey));
    const latestKey =
      remainingLogs
        .filter((l) => l.dateKey !== safeDateKey && DATE_KEY_PATTERN.test(l.dateKey))
        .map((l) => l.dateKey)
        .sort((a, b) => b.localeCompare(a))[0] || '';

    await updateDoc(doc(db, 'users', safeUid), {
      lastAttendanceDate: latestKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkoutRoutine(
  uid: string,
  routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeRoutineId = isNew
    ? sanitizeSafeId(routine.id, `rutina-${Date.now().toString(36)}-${generateShortId(4)}`)
    : assertValidDocId(routine.id, 'rutina');
  const path = `users/${safeUid}/routines/${safeRoutineId}`;
  const cleanExercises = validateAndSanitizeExercisesStrict(routine.exercises);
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

  const cleanTitle = sanitizeSingleLineText(routine.title, SCHEMA_BOUNDS.MAX_ROUTINE_TITLE);
  if (!cleanTitle) {
    throw new Error('Ingresa un nombre válido para la rutina.');
  }
  if (
    !Number.isFinite(routine.estimatedMinutes) ||
    routine.estimatedMinutes < SCHEMA_BOUNDS.MIN_ROUTINE_MIN ||
    routine.estimatedMinutes > SCHEMA_BOUNDS.MAX_ROUTINE_MIN
  ) {
    throw new Error(
      `La duración estimada debe estar entre ${SCHEMA_BOUNDS.MIN_ROUTINE_MIN} y ${SCHEMA_BOUNDS.MAX_ROUTINE_MIN} minutos.`
    );
  }
  const estimatedMinutes = Math.round(routine.estimatedMinutes);
  const scheduledDays = validateScheduledDaysStrict(routine.scheduledDays || []);
  const cleanProgramId =
    typeof routine.programId === 'string' && routine.programId.trim()
      ? sanitizeSafeId(routine.programId, '', 128)
      : '';
  const cleanSessionRole =
    typeof routine.sessionRole === 'string'
      ? sanitizeSingleLineText(routine.sessionRole, 60)
      : '';
  const cleanSessionPurpose =
    typeof routine.sessionPurpose === 'string'
      ? sanitizeSingleLineText(routine.sessionPurpose, 220)
      : '';
  const cleanLevel =
    routine.level && VALID_LEVELS.has(routine.level) ? routine.level : undefined;
  const cleanFolderId =
    typeof routine.folderId === 'string' ? sanitizeSafeId(routine.folderId, '', 64) : undefined;
  const cleanNotes =
    typeof routine.notes === 'string'
      ? sanitizeMultilineText(routine.notes, SCHEMA_BOUNDS.MAX_ROUTINE_NOTES)
      : undefined;
  const cleanMethodologyId =
    typeof routine.methodologyId === 'string' && routine.methodologyId.trim()
      ? sanitizeSafeId(routine.methodologyId, '', 60)
      : undefined;

  try {
    if (isNew) {
      await setDoc(doc(db, 'users', safeUid, 'routines', safeRoutineId), {
        userId: safeUid,
        title: cleanTitle,
        focus,
        discipline,
        phaseLabel,
        scheduledDays,
        estimatedMinutes,
        ...(cleanIntervals ? { intervals: cleanIntervals } : {}),
        exercises: cleanExercises,
        assignedByCoach: false,
        ...(cleanProgramId ? { programId: cleanProgramId } : {}),
        ...(cleanSessionRole ? { sessionRole: cleanSessionRole } : {}),
        ...(cleanSessionPurpose ? { sessionPurpose: cleanSessionPurpose } : {}),
        ...(cleanLevel ? { level: cleanLevel } : {}),
        ...(cleanFolderId ? { folderId: cleanFolderId } : {}),
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        ...(routine.archived !== undefined ? { archived: Boolean(routine.archived) } : {}),
        ...(cleanMethodologyId ? { methodologyId: cleanMethodologyId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', safeUid, 'routines', safeRoutineId), {
        title: cleanTitle,
        focus,
        discipline,
        phaseLabel,
        scheduledDays,
        estimatedMinutes,
        ...(cleanIntervals ? { intervals: cleanIntervals } : {}),
        exercises: cleanExercises,
        ...(cleanProgramId ? { programId: cleanProgramId } : {}),
        ...(cleanSessionRole ? { sessionRole: cleanSessionRole } : {}),
        ...(cleanSessionPurpose ? { sessionPurpose: cleanSessionPurpose } : {}),
        ...(cleanLevel ? { level: cleanLevel } : {}),
        ...(cleanFolderId !== undefined ? { folderId: cleanFolderId } : {}),
        ...(cleanNotes !== undefined ? { notes: cleanNotes } : {}),
        ...(routine.archived !== undefined ? { archived: Boolean(routine.archived) } : {}),
        ...(cleanMethodologyId ? { methodologyId: cleanMethodologyId } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteWorkoutRoutine(uid: string, routineId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeRoutineId = assertValidDocId(routineId, 'rutina');
  const path = `users/${safeUid}/routines/${safeRoutineId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'routines', safeRoutineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeTrainingPrograms(
  uid: string,
  onData: (programs: TrainingProgramRecord[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/trainingPrograms`;
  const q = query(
    collection(db, 'users', safeUid, 'trainingPrograms'),
    where('userId', '==', safeUid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: TrainingProgramRecord[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const disciplineId = VALID_ROUTINE_DISCIPLINES.has(
            raw.disciplineId as RoutineDiscipline
          )
            ? (raw.disciplineId as RoutineDiscipline)
            : 'hypertrophy';
          const evaluatedLevel = VALID_LEVELS.has(raw.evaluatedLevel as FitnessLevel)
            ? (raw.evaluatedLevel as FitnessLevel)
            : 'beginner';
          const status = VALID_PROGRAM_STATUSES.has(raw.status as TrainingProgramStatus)
            ? (raw.status as TrainingProgramStatus)
            : 'active';
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : safeUid,
            title:
              sanitizeSingleLineText(
                typeof raw.title === 'string' ? raw.title : 'Programa Alba',
                100
              ) || 'Programa Alba',
            disciplineId,
            subTrack: typeof raw.subTrack === 'string' ? raw.subTrack.slice(0, 40) : '',
            objectiveId:
              typeof raw.objectiveId === 'string' ? raw.objectiveId.slice(0, 60) : 'hyp_general',
            objectiveLabel:
              typeof raw.objectiveLabel === 'string'
                ? raw.objectiveLabel.slice(0, 100)
                : 'Hipertrofia general',
            methodologyId:
              typeof raw.methodologyId === 'string'
                ? raw.methodologyId.slice(0, 60)
                : 'full_body',
            methodologyLabel:
              typeof raw.methodologyLabel === 'string'
                ? raw.methodologyLabel.slice(0, 100)
                : 'Full Body',
            evaluatedLevel,
            daysPerWeek:
              typeof raw.daysPerWeek === 'number' && Number.isFinite(raw.daysPerWeek)
                ? Math.max(1, Math.min(7, Math.round(raw.daysPerWeek)))
                : 3,
            sessionDurationMin:
              typeof raw.sessionDurationMin === 'number' &&
              Number.isFinite(raw.sessionDurationMin)
                ? Math.max(10, Math.min(180, Math.round(raw.sessionDurationMin)))
                : 50,
            status,
            currentVersion:
              typeof raw.currentVersion === 'number' && Number.isFinite(raw.currentVersion)
                ? Math.max(1, Math.min(1000, Math.round(raw.currentVersion)))
                : 1,
            equipmentProfileJson:
              typeof raw.equipmentProfileJson === 'string' ? raw.equipmentProfileJson : '{}',
            assessmentJson: typeof raw.assessmentJson === 'string' ? raw.assessmentJson : '{}',
            periodizationJson:
              typeof raw.periodizationJson === 'string' ? raw.periodizationJson : '{}',
            sessionsSummaryJson:
              typeof raw.sessionsSummaryJson === 'string' ? raw.sessionsSummaryJson : '{}',
            versionsJson: typeof raw.versionsJson === 'string' ? raw.versionsJson : '[]',
            aiExplanation: typeof raw.aiExplanation === 'string' ? raw.aiExplanation : '',
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
          };
        })
        .sort((a, b) => (b.id || '').localeCompare(a.id || ''));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveTrainingProgramWithRoutines(
  uid: string,
  program: Omit<TrainingProgramRecord, 'createdAt' | 'updatedAt'>,
  routinesToSave: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeProgramId = sanitizeSafeId(
    program.id,
    `prog-${Date.now().toString(36)}-${generateShortId(4)}`
  );
  const disciplineId = assertAllowedEnum(
    program.disciplineId,
    VALID_ROUTINE_DISCIPLINES,
    'disciplina del programa'
  );
  const evaluatedLevel = assertAllowedEnum(
    program.evaluatedLevel,
    VALID_LEVELS,
    'nivel evaluado'
  );
  const status = assertAllowedEnum(
    program.status,
    VALID_PROGRAM_STATUSES,
    'estado del programa'
  );
  const cleanTitle = sanitizeSingleLineText(program.title, 100) || 'Programa Alba';
  const path = `users/${safeUid}/trainingPrograms/${safeProgramId}`;

  try {
    const batch = writeBatch(db);
    const progRef = doc(db, 'users', safeUid, 'trainingPrograms', safeProgramId);
    batch.set(progRef, {
      userId: safeUid,
      title: cleanTitle,
      disciplineId,
      subTrack: (program.subTrack || '').slice(0, 40),
      objectiveId: sanitizeSingleLineText(program.objectiveId, 60) || 'hyp_general',
      objectiveLabel: sanitizeSingleLineText(program.objectiveLabel, 100) || 'Objetivo',
      methodologyId: sanitizeSingleLineText(program.methodologyId, 60) || 'full_body',
      methodologyLabel: sanitizeSingleLineText(program.methodologyLabel, 100) || 'Full Body',
      evaluatedLevel,
      daysPerWeek: Math.max(1, Math.min(7, Math.round(program.daysPerWeek))),
      sessionDurationMin: Math.max(10, Math.min(180, Math.round(program.sessionDurationMin))),
      status,
      currentVersion: Math.max(1, Math.min(1000, Math.round(program.currentVersion || 1))),
      equipmentProfileJson: String(program.equipmentProfileJson || '{}').slice(0, 4000),
      assessmentJson: String(program.assessmentJson || '{}').slice(0, 6000),
      periodizationJson: String(program.periodizationJson || '{}').slice(0, 6000),
      sessionsSummaryJson: String(program.sessionsSummaryJson || '{}').slice(0, 12000),
      versionsJson: String(program.versionsJson || '[]').slice(0, 16000),
      ...(program.aiExplanation
        ? { aiExplanation: sanitizeMultilineText(program.aiExplanation, 4000) }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const r of routinesToSave) {
      const safeRoutineId = sanitizeSafeId(
        r.id,
        `rt-${Date.now().toString(36)}-${generateShortId(4)}`
      );
      const cleanExercises = validateAndSanitizeExercisesStrict(r.exercises);
      const focus = assertAllowedEnum(r.focus, VALID_ROUTINE_FOCUS, 'enfoque');
      const rDiscipline = assertAllowedEnum(
        r.discipline || disciplineId,
        VALID_ROUTINE_DISCIPLINES,
        'disciplina'
      );
      const phaseLabel = assertAllowedEnum(r.phaseLabel || '', VALID_ROUTINE_PHASES, 'fase');
      const scheduledDays = validateScheduledDaysStrict(r.scheduledDays || []);
      const cleanIntervals = validateIntervalConfig(r.intervals);

      batch.set(doc(db, 'users', safeUid, 'routines', safeRoutineId), {
        userId: safeUid,
        title: sanitizeSingleLineText(r.title, SCHEMA_BOUNDS.MAX_ROUTINE_TITLE) || 'Sesión Alba',
        focus,
        discipline: rDiscipline,
        phaseLabel,
        scheduledDays,
        estimatedMinutes: Math.max(
          SCHEMA_BOUNDS.MIN_ROUTINE_MIN,
          Math.min(SCHEMA_BOUNDS.MAX_ROUTINE_MIN, Math.round(r.estimatedMinutes))
        ),
        ...(cleanIntervals ? { intervals: cleanIntervals } : {}),
        exercises: cleanExercises,
        assignedByCoach: false,
        programId: safeProgramId,
        ...(r.sessionRole ? { sessionRole: sanitizeSingleLineText(r.sessionRole, 60) } : {}),
        ...(r.sessionPurpose
          ? { sessionPurpose: sanitizeSingleLineText(r.sessionPurpose, 220) }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateTrainingProgramVersion(
  uid: string,
  programId: string,
  updates: {
    status?: TrainingProgramStatus;
    currentVersion?: number;
    versionsJson?: string;
    periodizationJson?: string;
    aiExplanation?: string;
  },
  updatedRoutines?: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeProgramId = assertValidDocId(programId, 'programa');
  const path = `users/${safeUid}/trainingPrograms/${safeProgramId}`;

  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.status) {
      payload.status = assertAllowedEnum(updates.status, VALID_PROGRAM_STATUSES, 'estado');
    }
    if (typeof updates.currentVersion === 'number' && Number.isFinite(updates.currentVersion)) {
      payload.currentVersion = Math.max(1, Math.min(1000, Math.round(updates.currentVersion)));
    }
    if (typeof updates.versionsJson === 'string') {
      payload.versionsJson = updates.versionsJson.slice(0, 16000);
    }
    if (typeof updates.periodizationJson === 'string') {
      payload.periodizationJson = updates.periodizationJson.slice(0, 6000);
    }
    if (typeof updates.aiExplanation === 'string') {
      payload.aiExplanation = sanitizeMultilineText(updates.aiExplanation, 4000);
    }

    batch.update(doc(db, 'users', safeUid, 'trainingPrograms', safeProgramId), payload);

    if (updatedRoutines && updatedRoutines.length > 0) {
      for (const r of updatedRoutines) {
        const safeRoutineId = assertValidDocId(r.id, 'rutina');
        const cleanExercises = validateAndSanitizeExercisesStrict(r.exercises);
        const phaseLabel = assertAllowedEnum(r.phaseLabel || '', VALID_ROUTINE_PHASES, 'fase');
        batch.update(doc(db, 'users', safeUid, 'routines', safeRoutineId), {
          phaseLabel,
          estimatedMinutes: Math.max(
            SCHEMA_BOUNDS.MIN_ROUTINE_MIN,
            Math.min(SCHEMA_BOUNDS.MAX_ROUTINE_MIN, Math.round(r.estimatedMinutes))
          ),
          exercises: cleanExercises,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTrainingProgram(uid: string, programId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeProgramId = assertValidDocId(programId, 'programa');
  const path = `users/${safeUid}/trainingPrograms/${safeProgramId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'trainingPrograms', safeProgramId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeCoachMemory(
  uid: string,
  onData: (memory: import('../../types').AlbaCoachMemory | null) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/coachMemory/state`;
  return onSnapshot(
    doc(db, 'users', safeUid, 'coachMemory', 'state'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      onData({
        userId: typeof raw.userId === 'string' ? raw.userId : safeUid,
        preferredDiscipline:
          typeof raw.preferredDiscipline === 'string' ? raw.preferredDiscipline.slice(0, 40) : undefined,
        preferredEquipment: Array.isArray(raw.preferredEquipment)
          ? raw.preferredEquipment.filter((x): x is string => typeof x === 'string').slice(0, 12)
          : [],
        jointLimitations: Array.isArray(raw.jointLimitations)
          ? raw.jointLimitations.filter((x): x is string => typeof x === 'string').slice(0, 10)
          : [],
        preferredExercises: Array.isArray(raw.preferredExercises)
          ? raw.preferredExercises.filter((x): x is string => typeof x === 'string').slice(0, 20)
          : [],
        avoidedExercises: Array.isArray(raw.avoidedExercises)
          ? raw.avoidedExercises.filter((x): x is string => typeof x === 'string').slice(0, 20)
          : [],
        weeklyDaysPreference:
          typeof raw.weeklyDaysPreference === 'number' && Number.isFinite(raw.weeklyDaysPreference)
            ? Math.max(1, Math.min(7, Math.round(raw.weeklyDaysPreference)))
            : undefined,
        sessionMinutesPreference:
          typeof raw.sessionMinutesPreference === 'number' &&
          Number.isFinite(raw.sessionMinutesPreference)
            ? Math.max(15, Math.min(180, Math.round(raw.sessionMinutesPreference)))
            : undefined,
        coachingNotes: typeof raw.coachingNotes === 'string' ? raw.coachingNotes.slice(0, 800) : '',
        lastSummary: typeof raw.lastSummary === 'string' ? raw.lastSummary.slice(0, 600) : '',
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveCoachMemory(
  uid: string,
  updates: Partial<import('../../types').AlbaCoachMemory>
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const ref = doc(db, 'users', safeUid, 'coachMemory', 'state');
  const path = `users/${safeUid}/coachMemory/state`;
  try {
    const existingSnap = await getDoc(ref);
    const existing = existingSnap.exists()
      ? (existingSnap.data() as Record<string, unknown>)
      : null;

    const cleanArr = (arr: unknown, maxItems: number, maxLen: number): string[] => {
      if (!Array.isArray(arr)) return [];
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of arr) {
        if (typeof item !== 'string') continue;
        const clean = sanitizeSingleLineText(item, maxLen);
        if (!clean || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        out.push(clean);
        if (out.length >= maxItems) break;
      }
      return out;
    };

    const preferredEquipment =
      updates.preferredEquipment !== undefined
        ? cleanArr(updates.preferredEquipment, 12, 40)
        : cleanArr(existing?.preferredEquipment, 12, 40);
    const jointLimitations =
      updates.jointLimitations !== undefined
        ? cleanArr(updates.jointLimitations, 10, 40)
        : cleanArr(existing?.jointLimitations, 10, 40);
    const preferredExercises =
      updates.preferredExercises !== undefined
        ? cleanArr(updates.preferredExercises, 20, 80)
        : cleanArr(existing?.preferredExercises, 20, 80);
    const avoidedExercises =
      updates.avoidedExercises !== undefined
        ? cleanArr(updates.avoidedExercises, 20, 80)
        : cleanArr(existing?.avoidedExercises, 20, 80);

    const payload: Record<string, unknown> = {
      userId: safeUid,
      preferredEquipment,
      jointLimitations,
      preferredExercises,
      avoidedExercises,
      coachingNotes: sanitizeMultilineText(
        updates.coachingNotes !== undefined
          ? updates.coachingNotes
          : String(existing?.coachingNotes || ''),
        800
      ),
      lastSummary: sanitizeMultilineText(
        updates.lastSummary !== undefined
          ? updates.lastSummary
          : String(existing?.lastSummary || ''),
        600
      ),
      updatedAt: serverTimestamp(),
      createdAt: existing?.createdAt ?? serverTimestamp(),
    };

    const prefDisc =
      updates.preferredDiscipline !== undefined
        ? updates.preferredDiscipline
        : typeof existing?.preferredDiscipline === 'string'
        ? existing.preferredDiscipline
        : '';
    if (prefDisc) {
      payload.preferredDiscipline = sanitizeSingleLineText(prefDisc, 40);
    }

    const weeklyPref =
      updates.weeklyDaysPreference !== undefined
        ? updates.weeklyDaysPreference
        : typeof existing?.weeklyDaysPreference === 'number'
        ? existing.weeklyDaysPreference
        : undefined;
    if (typeof weeklyPref === 'number' && Number.isFinite(weeklyPref)) {
      payload.weeklyDaysPreference = Math.max(1, Math.min(7, Math.round(weeklyPref)));
    }

    const minsPref =
      updates.sessionMinutesPreference !== undefined
        ? updates.sessionMinutesPreference
        : typeof existing?.sessionMinutesPreference === 'number'
        ? existing.sessionMinutesPreference
        : undefined;
    if (typeof minsPref === 'number' && Number.isFinite(minsPref)) {
      payload.sessionMinutesPreference = Math.max(15, Math.min(180, Math.round(minsPref)));
    }

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearCoachMemory(uid: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/coachMemory/state`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'coachMemory', 'state'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function regeneratePersonalizedRoutines(
  uid: string,
  goal: FitnessGoal,
  level: FitnessLevel
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const cleanGoal = assertAllowedEnum(goal, VALID_GOALS, 'objetivo');
  const cleanLevel = assertAllowedEnum(level, VALID_LEVELS, 'nivel');
  const path = `users/${safeUid}/routines`;
  try {
    const generated = buildPersonalizedStarterRoutines(safeUid, cleanGoal, cleanLevel);
    const batch = writeBatch(db);
    for (const routine of generated) {
      const safeId = assertValidDocId(routine.id, 'rutina');
      batch.set(doc(db, 'users', safeUid, 'routines', safeId), {
        ...routine,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createNotificationLog(
  uid: string,
  payload: {
    id?: string;
    title: string;
    message: string;
    daysInactive: number;
    type: NotificationType;
  }
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const type = assertAllowedEnum(payload.type, VALID_NOTIF_TYPES, 'tipo de notificación');
  const notifId = sanitizeSafeId(
    payload.id || '',
    `notif-${Date.now().toString(36)}-${generateShortId(4)}`
  );
  const path = `users/${safeUid}/notifications/${notifId}`;
  const cleanTitle =
    sanitizeSingleLineText(payload.title, SCHEMA_BOUNDS.MAX_NOTIF_TITLE) || 'Recordatorio';
  const cleanMsg =
    sanitizeMultilineText(payload.message, SCHEMA_BOUNDS.MAX_NOTIF_MESSAGE) ||
    'Es momento de retomar tu entrenamiento.';
  try {
    await setDoc(doc(db, 'users', safeUid, 'notifications', notifId), {
      userId: safeUid,
      title: cleanTitle,
      message: cleanMsg,
      daysInactive: Math.max(0, Math.min(365, Math.round(payload.daysInactive))),
      type,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeNotifId = assertValidDocId(notificationId, 'notificación');
  const path = `users/${safeUid}/notifications/${safeNotifId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'notifications', safeNotifId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotificationLog(uid: string, notificationId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeNotifId = assertValidDocId(notificationId, 'notificación');
  const path = `users/${safeUid}/notifications/${safeNotifId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'notifications', safeNotifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWeightLog(
  uid: string,
  dateKey: string,
  weightKg: number,
  notes?: string
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeDateKey = assertValidDateKey(dateKey);
  if (!Number.isFinite(weightKg)) {
    throw new Error('Ingresa un peso corporal numérico válido.');
  }
  const path = `users/${safeUid}/weights/${safeDateKey}`;
  const ref = doc(db, 'users', safeUid, 'weights', safeDateKey);
  const cleanWeight = Number(
    Math.min(
      SCHEMA_BOUNDS.MAX_WEIGHT_KG,
      Math.max(SCHEMA_BOUNDS.MIN_WEIGHT_KG, weightKg)
    ).toFixed(1)
  );
  const cleanNotes = sanitizeSingleLineText(notes || '', SCHEMA_BOUNDS.MAX_WEIGHT_NOTES);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        weightKg: cleanWeight,
        notes: cleanNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: safeUid,
        dateKey: safeDateKey,
        weightKg: cleanWeight,
        notes: cleanNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWeightLog(uid: string, dateKey: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeDateKey = assertValidDateKey(dateKey);
  const path = `users/${safeUid}/weights/${safeDateKey}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'weights', safeDateKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeLiftLogs(
  uid: string,
  onData: (logs: LiftLog[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const path = `users/${safeUid}/liftLogs`;
  const q = query(
    collection(db, 'users', safeUid, 'liftLogs'),
    where('userId', '==', safeUid),
    limit(2500)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => projectLiftLog(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          const dateDiff = b.dateKey.localeCompare(a.dateKey);
          if (dateDiff !== 0) return dateDiff;
          return toTimestampSeconds(b.updatedAt) - toTimestampSeconds(a.updatedAt);
        });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveLiftLog(
  uid: string,
  payload: {
    id?: string;
    exerciseName: string;
    muscleGroup: LiftMuscleGroup;
    loadType?: ExerciseLoadType;
    weightKg: number;
    addedLoadKg?: number;
    assistanceKg?: number;
    sets: number;
    reps: number;
    durationSeconds?: number;
    rpe?: number;
    rir?: number;
    setLogs?: ExecutedSetEntry[];
    notes?: string;
    dateKey: string;
  }
): Promise<string> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const isUpdate = Boolean(payload.id);
  const logId = payload.id
    ? assertValidDocId(payload.id, 'anotación')
    : `lift-${Date.now().toString(36)}-${generateShortId(4)}`;
  const safeDateKey = assertValidDateKey(payload.dateKey);
  const exerciseName = sanitizeSingleLineText(
    payload.exerciseName,
    SCHEMA_BOUNDS.MAX_EXERCISE_NAME
  );
  if (!exerciseName) {
    throw new Error('Ingresa el nombre del ejercicio.');
  }
  const muscleGroup = assertAllowedEnum(
    payload.muscleGroup,
    VALID_MUSCLE_GROUPS,
    'grupo muscular'
  );
  if (
    !Number.isFinite(payload.weightKg) ||
    payload.weightKg < SCHEMA_BOUNDS.MIN_LIFT_WEIGHT_KG ||
    payload.weightKg > SCHEMA_BOUNDS.MAX_LIFT_WEIGHT_KG
  ) {
    throw new Error(
      `El peso debe estar entre ${SCHEMA_BOUNDS.MIN_LIFT_WEIGHT_KG} y ${SCHEMA_BOUNDS.MAX_LIFT_WEIGHT_KG} kg.`
    );
  }
  if (
    !Number.isFinite(payload.sets) ||
    payload.sets < SCHEMA_BOUNDS.MIN_LIFT_SETS ||
    payload.sets > SCHEMA_BOUNDS.MAX_LIFT_SETS
  ) {
    throw new Error(
      `Las series deben estar entre ${SCHEMA_BOUNDS.MIN_LIFT_SETS} y ${SCHEMA_BOUNDS.MAX_LIFT_SETS}.`
    );
  }
  if (
    !Number.isFinite(payload.reps) ||
    payload.reps < SCHEMA_BOUNDS.MIN_LIFT_REPS ||
    payload.reps > SCHEMA_BOUNDS.MAX_LIFT_REPS
  ) {
    throw new Error(
      `Las repeticiones deben estar entre ${SCHEMA_BOUNDS.MIN_LIFT_REPS} y ${SCHEMA_BOUNDS.MAX_LIFT_REPS}.`
    );
  }
  const cleanNotes = sanitizeSingleLineText(payload.notes || '', SCHEMA_BOUNDS.MAX_LIFT_NOTES);
  const path = `users/${safeUid}/liftLogs/${logId}`;
  const ref = doc(db, 'users', safeUid, 'liftLogs', logId);

  const body: Record<string, unknown> = {
    exerciseName,
    muscleGroup,
    weightKg: Number(payload.weightKg.toFixed(1)),
    sets: Math.round(payload.sets),
    reps: Math.round(payload.reps),
    notes: cleanNotes,
    dateKey: safeDateKey,
    updatedAt: serverTimestamp(),
  };
  if (payload.loadType && VALID_LOAD_TYPES.has(payload.loadType)) {
    body.loadType = payload.loadType;
  }
  if (
    typeof payload.addedLoadKg === 'number' &&
    Number.isFinite(payload.addedLoadKg) &&
    payload.addedLoadKg >= 0 &&
    payload.addedLoadKg <= 250
  ) {
    body.addedLoadKg = Number(payload.addedLoadKg.toFixed(1));
  }
  if (
    typeof payload.assistanceKg === 'number' &&
    Number.isFinite(payload.assistanceKg) &&
    payload.assistanceKg >= 0 &&
    payload.assistanceKg <= 200
  ) {
    body.assistanceKg = Number(payload.assistanceKg.toFixed(1));
  }
  if (
    typeof payload.durationSeconds === 'number' &&
    Number.isFinite(payload.durationSeconds) &&
    payload.durationSeconds >= 1 &&
    payload.durationSeconds <= 3600
  ) {
    body.durationSeconds = Math.round(payload.durationSeconds);
  }
  if (typeof payload.rpe === 'number' && Number.isFinite(payload.rpe) && payload.rpe >= 1 && payload.rpe <= 10) {
    body.rpe = Number(payload.rpe.toFixed(1));
  }
  if (typeof payload.rir === 'number' && Number.isFinite(payload.rir) && payload.rir >= 0 && payload.rir <= 5) {
    body.rir = Math.round(payload.rir);
  }
  const cleanSetLogs = sanitizeExecutedSetLogs(payload.setLogs);
  if (cleanSetLogs) {
    body.setLogs = cleanSetLogs;
  }

  try {
    if (isUpdate) {
      await updateDoc(ref, body);
    } else {
      await setDoc(ref, {
        userId: safeUid,
        ...body,
        createdAt: serverTimestamp(),
      });
    }
    return logId;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteLiftLog(uid: string, logId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeLogId = assertValidDocId(logId, 'anotación');
  const path = `users/${safeUid}/liftLogs/${safeLogId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'liftLogs', safeLogId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeRoutineFolders(
  uid: string,
  onData: (folders: import('../../types').RoutineFolder[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const q = query(
    collection(db, 'users', safeUid, 'routineFolders'),
    where('userId', '==', safeUid),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : safeUid,
            name:
              sanitizeSingleLineText(
                typeof raw.name === 'string' ? raw.name : 'Carpeta',
                SCHEMA_BOUNDS.MAX_FOLDER_NAME
              ) || 'Carpeta',
            color: typeof raw.color === 'string' ? raw.color.slice(0, 20) : '#F04E23',
            order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : 0,
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
          };
        })
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export async function saveRoutineFolder(
  uid: string,
  folder: { id?: string; name: string; color?: string; order?: number },
  isNew: boolean
): Promise<string> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeId = isNew
    ? sanitizeSafeId(folder.id || '', `fld-${Date.now().toString(36)}-${generateShortId(4)}`, 64)
    : assertValidDocId(folder.id || '', 'carpeta');
  const name = sanitizeSingleLineText(folder.name, SCHEMA_BOUNDS.MAX_FOLDER_NAME);
  if (!name) throw new Error('Ingresa un nombre válido para la carpeta.');
  const ref = doc(db, 'users', safeUid, 'routineFolders', safeId);
  const payload = {
    name,
    color: sanitizeSingleLineText(folder.color || '#F04E23', 20) || '#F04E23',
    order: typeof folder.order === 'number' && Number.isFinite(folder.order) ? Math.round(folder.order) : 0,
    updatedAt: serverTimestamp(),
  };
  if (isNew) {
    await setDoc(ref, {
      userId: safeUid,
      ...payload,
      createdAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, payload);
  }
  return safeId;
}

export async function deleteRoutineFolder(uid: string, folderId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeId = assertValidDocId(folderId, 'carpeta');
  await deleteDoc(doc(db, 'users', safeUid, 'routineFolders', safeId));
}

export function subscribeCustomExercises(
  uid: string,
  onData: (items: import('../../types').CustomExerciseRecord[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const q = query(
    collection(db, 'users', safeUid, 'customExercises'),
    where('userId', '==', safeUid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const loadType = VALID_LOAD_TYPES.has(raw.loadType as import('../../types').ExerciseLoadType)
            ? (raw.loadType as import('../../types').ExerciseLoadType)
            : 'external_load';
          const difficulty = VALID_LEVELS.has(raw.difficulty as FitnessLevel)
            ? (raw.difficulty as FitnessLevel)
            : 'intermediate';
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : safeUid,
            name:
              sanitizeSingleLineText(
                typeof raw.name === 'string' ? raw.name : 'Ejercicio personalizado',
                SCHEMA_BOUNDS.MAX_EXERCISE_NAME
              ) || 'Ejercicio personalizado',
            muscleGroup:
              sanitizeSingleLineText(
                typeof raw.muscleGroup === 'string' ? raw.muscleGroup : 'General',
                50
              ) || 'General',
            secondaryMuscles: Array.isArray(raw.secondaryMuscles)
              ? raw.secondaryMuscles
                  .filter((m): m is string => typeof m === 'string')
                  .slice(0, 6)
              : [],
            equipment:
              sanitizeSingleLineText(
                typeof raw.equipment === 'string' ? raw.equipment : 'Libre',
                60
              ) || 'Libre',
            loadType,
            difficulty,
            notes:
              typeof raw.notes === 'string'
                ? sanitizeMultilineText(raw.notes, SCHEMA_BOUNDS.MAX_NOTES)
                : '',
            mediaUrl:
              typeof raw.mediaUrl === 'string'
                ? sanitizeStoredMediaUrl(raw.mediaUrl, SCHEMA_BOUNDS.MAX_MEDIA_URL)
                : '',
            mediaType:
              raw.mediaType === 'image' || raw.mediaType === 'video' ? raw.mediaType : 'none',
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
          } satisfies import('../../types').CustomExerciseRecord;
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export async function saveCustomExercise(
  uid: string,
  item: Omit<import('../../types').CustomExerciseRecord, 'userId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<string> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeId = isNew
    ? sanitizeSafeId(item.id || '', `ce-${Date.now().toString(36)}-${generateShortId(4)}`, 128)
    : assertValidDocId(item.id, 'ejercicio personalizado');
  const name = sanitizeSingleLineText(item.name, SCHEMA_BOUNDS.MAX_EXERCISE_NAME);
  if (!name) throw new Error('Ingresa un nombre para el ejercicio.');
  const loadType = assertAllowedEnum(item.loadType, VALID_LOAD_TYPES, 'tipo de carga');
  const difficulty = assertAllowedEnum(item.difficulty, VALID_LEVELS, 'dificultad');
  const ref = doc(db, 'users', safeUid, 'customExercises', safeId);
  const payload = {
    name,
    muscleGroup: sanitizeSingleLineText(String(item.muscleGroup || 'General'), 50) || 'General',
    secondaryMuscles: (item.secondaryMuscles || [])
      .map((m) => sanitizeSingleLineText(m, 40))
      .filter(Boolean)
      .slice(0, 6),
    equipment: sanitizeSingleLineText(item.equipment || 'Peso corporal', 60) || 'Peso corporal',
    loadType,
    difficulty,
    notes: sanitizeMultilineText(item.notes || '', SCHEMA_BOUNDS.MAX_NOTES),
    mediaUrl: item.mediaUrl
      ? sanitizeStoredMediaUrl(item.mediaUrl, SCHEMA_BOUNDS.MAX_MEDIA_URL)
      : '',
    mediaType: item.mediaType === 'image' || item.mediaType === 'video' ? item.mediaType : 'none',
    updatedAt: serverTimestamp(),
  };
  if (isNew) {
    await setDoc(ref, {
      userId: safeUid,
      ...payload,
      createdAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, payload);
  }
  return safeId;
}

export async function deleteCustomExercise(uid: string, exerciseId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeId = assertValidDocId(exerciseId, 'ejercicio personalizado');
  await deleteDoc(doc(db, 'users', safeUid, 'customExercises', safeId));
}

// --- Body Measurements, Strictly Private Progress Photos & App Preferences ---
const MEASUREMENT_NUMERIC_FIELDS = [
  'waistCm',
  'chestCm',
  'hipsCm',
  'armLeftCm',
  'armRightCm',
  'thighLeftCm',
  'thighRightCm',
  'calfCm',
  'neckCm',
  'shouldersCm',
] as const;

export function subscribeBodyMeasurements(
  uid: string,
  onData: (items: BodyMeasurementLog[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const q = query(
    collection(db, 'users', safeUid, 'bodyMeasurements'),
    where('userId', '==', safeUid),
    limit(400)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: BodyMeasurementLog[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const out: BodyMeasurementLog = {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : safeUid,
            dateKey:
              typeof raw.dateKey === 'string' && DATE_KEY_PATTERN.test(raw.dateKey)
                ? raw.dateKey
                : getTodayKey(),
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
          };
          for (const field of MEASUREMENT_NUMERIC_FIELDS) {
            const val = raw[field];
            if (typeof val === 'number' && Number.isFinite(val) && val >= 10 && val <= 260) {
              out[field] = Number(val.toFixed(1));
            }
          }
          if (
            typeof raw.bodyFatPct === 'number' &&
            Number.isFinite(raw.bodyFatPct) &&
            raw.bodyFatPct >= 2 &&
            raw.bodyFatPct <= 70
          ) {
            out.bodyFatPct = Number(raw.bodyFatPct.toFixed(1));
          }
          if (typeof raw.notes === 'string' && raw.notes.trim()) {
            out.notes = sanitizeMultilineText(raw.notes, 200);
          }
          return out;
        })
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export async function saveBodyMeasurementLog(
  uid: string,
  payload: Omit<BodyMeasurementLog, 'userId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<string> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeDateKey = assertValidDateKey(payload.dateKey);
  const safeId = isNew
    ? sanitizeSafeId(payload.id || '', `bm-${safeDateKey}-${generateShortId(4)}`, 128)
    : assertValidDocId(payload.id, 'registro de medidas');

  const docData: Record<string, unknown> = {
    id: safeId,
    userId: safeUid,
    dateKey: safeDateKey,
    updatedAt: serverTimestamp(),
  };

  for (const field of MEASUREMENT_NUMERIC_FIELDS) {
    const val = payload[field];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 10 && val <= 260) {
      docData[field] = Number(val.toFixed(1));
    }
  }
  if (
    typeof payload.bodyFatPct === 'number' &&
    Number.isFinite(payload.bodyFatPct) &&
    payload.bodyFatPct >= 2 &&
    payload.bodyFatPct <= 70
  ) {
    docData.bodyFatPct = Number(payload.bodyFatPct.toFixed(1));
  }
  if (typeof payload.notes === 'string' && payload.notes.trim()) {
    docData.notes = sanitizeMultilineText(payload.notes, 200);
  }

  const ref = doc(db, 'users', safeUid, 'bodyMeasurements', safeId);
  const path = `users/${safeUid}/bodyMeasurements/${safeId}`;
  try {
    if (isNew) {
      await setDoc(ref, {
        ...docData,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, docData);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
  return safeId;
}

export async function deleteBodyMeasurementLog(uid: string, logId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeId = assertValidDocId(logId, 'registro de medidas');
  const path = `users/${safeUid}/bodyMeasurements/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'bodyMeasurements', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_PHOTO_POSES = new Set<ProgressPhotoPose>(['front', 'side', 'back', 'custom']);

export function subscribeProgressPhotos(
  uid: string,
  onData: (items: ProgressPhotoRecord[]) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  const q = query(
    collection(db, 'users', safeUid, 'progressPhotos'),
    where('userId', '==', safeUid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: ProgressPhotoRecord[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const pose = VALID_PHOTO_POSES.has(raw.pose as ProgressPhotoPose)
            ? (raw.pose as ProgressPhotoPose)
            : 'front';
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : safeUid,
            dateKey:
              typeof raw.dateKey === 'string' && DATE_KEY_PATTERN.test(raw.dateKey)
                ? raw.dateKey
                : getTodayKey(),
            pose,
            photoUrl: sanitizeStoredMediaUrl(
              typeof raw.photoUrl === 'string' ? raw.photoUrl : '',
              320000
            ),
            visibility: 'private' as const,
            ...(typeof raw.weightKgSnapshot === 'number' &&
            Number.isFinite(raw.weightKgSnapshot) &&
            raw.weightKgSnapshot >= 20 &&
            raw.weightKgSnapshot <= 350
              ? { weightKgSnapshot: Number(raw.weightKgSnapshot.toFixed(1)) }
              : {}),
            ...(typeof raw.notes === 'string' && raw.notes.trim()
              ? { notes: sanitizeMultilineText(raw.notes, 200) }
              : {}),
            createdAt: raw.createdAt,
          } satisfies ProgressPhotoRecord;
        })
        .filter((p) => Boolean(p.photoUrl))
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export async function saveProgressPhotoRecord(
  uid: string,
  payload: {
    id?: string;
    dateKey: string;
    pose: ProgressPhotoPose;
    photoUrl: string;
    weightKgSnapshot?: number;
    notes?: string;
  }
): Promise<string> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeDateKey = assertValidDateKey(payload.dateKey);
  const pose = assertAllowedEnum(payload.pose, VALID_PHOTO_POSES, 'pose');
  const cleanPhotoUrl = sanitizeStoredMediaUrl(payload.photoUrl, 320000);
  if (!cleanPhotoUrl) {
    throw new Error('Adjunta una imagen válida para tu registro privado.');
  }
  const safeId = sanitizeSafeId(
    payload.id || '',
    `pp-${safeDateKey}-${generateShortId(5)}`,
    128
  );
  const path = `users/${safeUid}/progressPhotos/${safeId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'progressPhotos', safeId), {
      id: safeId,
      userId: safeUid,
      dateKey: safeDateKey,
      pose,
      photoUrl: cleanPhotoUrl,
      visibility: 'private',
      ...(typeof payload.weightKgSnapshot === 'number' &&
      Number.isFinite(payload.weightKgSnapshot) &&
      payload.weightKgSnapshot >= 20 &&
      payload.weightKgSnapshot <= 350
        ? { weightKgSnapshot: Number(payload.weightKgSnapshot.toFixed(1)) }
        : {}),
      ...(payload.notes?.trim() ? { notes: sanitizeMultilineText(payload.notes, 200) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return safeId;
}

export async function deleteProgressPhotoRecord(uid: string, photoId: string): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const safeId = assertValidDocId(photoId, 'foto privada');
  const path = `users/${safeUid}/progressPhotos/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'progressPhotos', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_LANGUAGES = new Set<AppLanguageCode>(['es', 'en', 'pt', 'fr', 'de', 'it']);
const VALID_WEIGHT_UNITS = new Set<WeightUnit>(['kg', 'lb']);
const VALID_LENGTH_UNITS = new Set<LengthUnit>(['cm', 'in']);
const VALID_VISIBILITY = new Set<SocialVisibilitySetting>(['everyone', 'following', 'none']);

export function buildDefaultUserAppPreferences(uid: string): UserAppPreferences {
  const today = getTodayKey();
  return {
    userId: uid,
    language: 'es',
    weightUnit: 'kg',
    lengthUnit: 'cm',
    largeText: false,
    highContrast: false,
    reducedMotion: false,
    isPrivateAccount: false,
    hideLikeAndViewCounts: false,
    hideActivityStatus: false,
    allowDirectMessagesFrom: 'everyone',
    allowStoryRepliesFrom: 'everyone',
    teenSafeMode: false,
    hiddenWords: [],
    mutedTags: [],
    restrictedUserIds: [],
    bestFriendIds: [],
    savedPostIds: [],
    interestTopics: [],
    quickMoodNote: '',
    quickMoodNoteExpiresAtMs: 0,
    restDaysPerWeek: 2,
    restDayCodes: ['J', 'D'],
    streakProtectorMonthKey: today.slice(0, 7),
    streakProtectorsUsedThisMonth: 0,
    streakProtectedDateKeys: [],
    vacationModeEnabled: false,
    vacationStartDateKey: '',
    vacationEndDateKey: '',
    targetWeightKg: 0,
  };
}

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function cleanDateKeyOrEmpty(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  return DATE_KEY_REGEX.test(trimmed) ? trimmed : '';
}

function cleanTargetWeightKg(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  if (val === 0) return 0;
  if (val >= 25 && val <= 300) return Number(val.toFixed(1));
  return 0;
}

function projectUserAppPreferences(uid: string, raw: Record<string, unknown>): UserAppPreferences {
  const defaults = buildDefaultUserAppPreferences(uid);
  const cleanStrList = (val: unknown, max: number) =>
    Array.isArray(val)
      ? Array.from(
          new Set(
            val
              .filter((x): x is string => typeof x === 'string')
              .map((x) => sanitizeSingleLineText(x, 60))
              .filter(Boolean)
          )
        ).slice(0, max)
      : [];

  return {
    ...defaults,
    userId: typeof raw.userId === 'string' ? raw.userId : uid,
    language: VALID_LANGUAGES.has(raw.language as AppLanguageCode)
      ? (raw.language as AppLanguageCode)
      : defaults.language,
    weightUnit: VALID_WEIGHT_UNITS.has(raw.weightUnit as WeightUnit)
      ? (raw.weightUnit as WeightUnit)
      : defaults.weightUnit,
    lengthUnit: VALID_LENGTH_UNITS.has(raw.lengthUnit as LengthUnit)
      ? (raw.lengthUnit as LengthUnit)
      : defaults.lengthUnit,
    largeText: Boolean(raw.largeText),
    highContrast: Boolean(raw.highContrast),
    reducedMotion: Boolean(raw.reducedMotion),
    isPrivateAccount: Boolean(raw.isPrivateAccount),
    hideLikeAndViewCounts: Boolean(raw.hideLikeAndViewCounts),
    hideActivityStatus: Boolean(raw.hideActivityStatus),
    allowDirectMessagesFrom: VALID_VISIBILITY.has(raw.allowDirectMessagesFrom as SocialVisibilitySetting)
      ? (raw.allowDirectMessagesFrom as SocialVisibilitySetting)
      : 'everyone',
    allowStoryRepliesFrom: VALID_VISIBILITY.has(raw.allowStoryRepliesFrom as SocialVisibilitySetting)
      ? (raw.allowStoryRepliesFrom as SocialVisibilitySetting)
      : 'everyone',
    teenSafeMode: Boolean(raw.teenSafeMode),
    hiddenWords: cleanStrList(raw.hiddenWords, 60),
    mutedTags: cleanStrList(raw.mutedTags, 60),
    restrictedUserIds: cleanStrList(raw.restrictedUserIds, 100),
    bestFriendIds: cleanStrList(raw.bestFriendIds, 100),
    savedPostIds: cleanStrList(raw.savedPostIds, 200),
    interestTopics: cleanStrList(raw.interestTopics, 50),
    quickMoodNote:
      typeof raw.quickMoodNote === 'string'
        ? sanitizeSingleLineText(raw.quickMoodNote, 80)
        : '',
    quickMoodNoteExpiresAtMs:
      typeof raw.quickMoodNoteExpiresAtMs === 'number' && Number.isFinite(raw.quickMoodNoteExpiresAtMs)
        ? raw.quickMoodNoteExpiresAtMs
        : 0,
    restDaysPerWeek:
      typeof raw.restDaysPerWeek === 'number' && Number.isFinite(raw.restDaysPerWeek)
        ? Math.max(0, Math.min(4, Math.round(raw.restDaysPerWeek)))
        : defaults.restDaysPerWeek,
    restDayCodes: cleanStrList(raw.restDayCodes, 4),
    streakProtectorMonthKey:
      typeof raw.streakProtectorMonthKey === 'string' && raw.streakProtectorMonthKey.length <= 10
        ? raw.streakProtectorMonthKey
        : defaults.streakProtectorMonthKey,
    streakProtectorsUsedThisMonth:
      typeof raw.streakProtectorsUsedThisMonth === 'number' &&
      Number.isFinite(raw.streakProtectorsUsedThisMonth)
        ? Math.max(0, Math.min(2, Math.round(raw.streakProtectorsUsedThisMonth)))
        : 0,
    streakProtectedDateKeys: cleanStrList(raw.streakProtectedDateKeys, 60),
    vacationModeEnabled: Boolean(raw.vacationModeEnabled),
    vacationStartDateKey: cleanDateKeyOrEmpty(raw.vacationStartDateKey),
    vacationEndDateKey: cleanDateKeyOrEmpty(raw.vacationEndDateKey),
    targetWeightKg: cleanTargetWeightKg(raw.targetWeightKg),
    updatedAt: raw.updatedAt,
  };
}

export function subscribeUserAppPreferences(
  uid: string,
  onData: (prefs: UserAppPreferences) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  return onSnapshot(
    doc(db, 'users', safeUid, 'preferences', 'app'),
    (snap) => {
      if (!snap.exists()) {
        onData(buildDefaultUserAppPreferences(safeUid));
        return;
      }
      onData(projectUserAppPreferences(safeUid, snap.data() as Record<string, unknown>));
    },
    () => {
      onData(buildDefaultUserAppPreferences(safeUid));
    }
  );
}

export async function saveUserAppPreferences(
  uid: string,
  prefs: UserAppPreferences
): Promise<void> {
  requireVerifiedSession(uid);
  const safeUid = assertValidDocId(uid, 'usuario');
  const clean = projectUserAppPreferences(safeUid, prefs as unknown as Record<string, unknown>);
  const payload: Record<string, unknown> = {
    userId: safeUid,
    language: clean.language,
    weightUnit: clean.weightUnit,
    lengthUnit: clean.lengthUnit,
    largeText: clean.largeText,
    highContrast: clean.highContrast,
    reducedMotion: clean.reducedMotion,
    isPrivateAccount: clean.isPrivateAccount,
    hideLikeAndViewCounts: clean.hideLikeAndViewCounts,
    hideActivityStatus: clean.hideActivityStatus,
    allowDirectMessagesFrom: clean.allowDirectMessagesFrom,
    allowStoryRepliesFrom: clean.allowStoryRepliesFrom,
    teenSafeMode: clean.teenSafeMode,
    hiddenWords: clean.hiddenWords,
    mutedTags: clean.mutedTags,
    restrictedUserIds: clean.restrictedUserIds,
    bestFriendIds: clean.bestFriendIds,
    savedPostIds: clean.savedPostIds,
    interestTopics: clean.interestTopics,
    quickMoodNote: clean.quickMoodNote || '',
    quickMoodNoteExpiresAtMs: clean.quickMoodNoteExpiresAtMs || 0,
    restDaysPerWeek: clean.restDaysPerWeek,
    restDayCodes: clean.restDayCodes,
    streakProtectorMonthKey: clean.streakProtectorMonthKey,
    streakProtectorsUsedThisMonth: clean.streakProtectorsUsedThisMonth,
    streakProtectedDateKeys: clean.streakProtectedDateKeys,
    vacationModeEnabled: Boolean(clean.vacationModeEnabled),
    vacationStartDateKey: clean.vacationStartDateKey || '',
    vacationEndDateKey: clean.vacationEndDateKey || '',
    targetWeightKg: clean.targetWeightKg || 0,
    updatedAt: serverTimestamp(),
  };

  const path = `users/${safeUid}/preferences/app`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'preferences', 'app'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

