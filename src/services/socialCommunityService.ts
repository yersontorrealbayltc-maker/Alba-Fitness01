import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, requireVerifiedSession } from '../firebase';
import type { AttendanceLog, FitnessGoal, FitnessLevel, LiftLog } from '../types';

export type SportGroupVisibility = 'public' | 'private';
export type SportGroupRole = 'owner' | 'moderator' | 'member';
export type SportGroupMemberStatus = 'active' | 'pending';

export interface SportGroupRecord {
  id: string;
  name: string;
  discipline: string;
  description: string;
  rules?: string;
  visibility: SportGroupVisibility;
  creatorId: string;
  creatorName: string;
  memberCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SportGroupMemberRecord {
  id: string;
  groupId: string;
  userId: string;
  displayName: string;
  photoUrl?: string;
  role: SportGroupRole;
  status: SportGroupMemberStatus;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface SportGroupPostRecord {
  id: string;
  groupId: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  content: string;
  workoutSummary?: string;
  createdAt?: unknown;
}

export type ChallengeMetricType = 'sessions_count' | 'total_minutes' | 'lift_logs_count';

export interface CommunityChallengeRecord {
  id: string;
  title: string;
  description: string;
  discipline: string;
  metricType: ChallengeMetricType;
  targetValue: number;
  startDateKey: string;
  endDateKey: string;
  creatorId: string;
  creatorName: string;
  visibility: 'public' | 'group';
  groupId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityChallengeParticipantRecord {
  id: string;
  challengeId: string;
  userId: string;
  displayName: string;
  photoUrl?: string;
  verifiedProgressValue: number;
  verifiedLogsCount: number;
  completed: boolean;
  lastSyncedAt?: unknown;
}

export type PartnerModality = 'presencial' | 'online' | 'hibrido';

export interface TrainingPartnerProfileRecord {
  userId: string;
  enabled: boolean;
  displayName: string;
  photoUrl?: string;
  discipline: string;
  level: FitnessLevel;
  goal: FitnessGoal;
  modality: PartnerModality;
  availabilityLabel: string;
  cityOrArea?: string;
  bioShort?: string;
  updatedAt?: unknown;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function verifyChallengeProgressFromLogs(params: {
  challenge: Pick<CommunityChallengeRecord, 'metricType' | 'startDateKey' | 'endDateKey' | 'targetValue'>;
  attendanceLogs: AttendanceLog[];
  liftLogs: LiftLog[];
}): { verifiedProgressValue: number; verifiedLogsCount: number; completed: boolean } {
  const { challenge, attendanceLogs, liftLogs } = params;
  const inRangeAttendance = attendanceLogs.filter(
    (log) => log.dateKey >= challenge.startDateKey && log.dateKey <= challenge.endDateKey
  );
  const inRangeLifts = liftLogs.filter(
    (log) => log.dateKey >= challenge.startDateKey && log.dateKey <= challenge.endDateKey
  );

  let verifiedProgressValue = 0;
  let verifiedLogsCount = 0;

  if (challenge.metricType === 'sessions_count') {
    verifiedProgressValue = inRangeAttendance.length;
    verifiedLogsCount = inRangeAttendance.length;
  } else if (challenge.metricType === 'total_minutes') {
    verifiedProgressValue = inRangeAttendance.reduce(
      (sum, l) => sum + Math.max(0, Math.round(Number(l.durationMinutes) || 0)),
      0
    );
    verifiedLogsCount = inRangeAttendance.length;
  } else {
    verifiedProgressValue = inRangeLifts.length;
    verifiedLogsCount = inRangeLifts.length;
  }

  return {
    verifiedProgressValue,
    verifiedLogsCount,
    completed: verifiedProgressValue >= Math.max(1, challenge.targetValue),
  };
}

// --- Sport Groups CRUD ---

export async function listSportGroups(maxItems = 30): Promise<SportGroupRecord[]> {
  const path = 'sportGroups';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SportGroupRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSportGroup(params: {
  userId: string;
  creatorName: string;
  creatorPhoto?: string;
  name: string;
  discipline: string;
  description: string;
  rules?: string;
  visibility: SportGroupVisibility;
}): Promise<SportGroupRecord> {
  requireVerifiedSession(params.userId);
  const groupId = makeDocId('grp');
  const groupPath = `sportGroups/${groupId}`;
  const memberPath = `sportGroups/${groupId}/members/${params.userId}`;

  const payload = {
    name: params.name.trim().slice(0, 80),
    discipline: params.discipline.trim().slice(0, 40),
    description: params.description.trim().slice(0, 400),
    ...(params.rules?.trim() ? { rules: params.rules.trim().slice(0, 600) } : {}),
    visibility: params.visibility,
    creatorId: params.userId,
    creatorName: params.creatorName.trim().slice(0, 80) || 'Atleta Alba',
    memberCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, groupPath), payload);
    await setDoc(doc(db, memberPath), {
      groupId,
      userId: params.userId,
      displayName: payload.creatorName,
      ...(params.creatorPhoto ? { photoUrl: params.creatorPhoto } : {}),
      role: 'owner',
      status: 'active',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: groupId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, groupPath);
  }
}

export async function getMySportGroupMembership(
  groupId: string,
  userId: string
): Promise<SportGroupMemberRecord | null> {
  const path = `sportGroups/${groupId}/members/${userId}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<SportGroupMemberRecord, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinOrRequestSportGroup(params: {
  group: SportGroupRecord;
  userId: string;
  displayName: string;
  photoUrl?: string;
}): Promise<SportGroupMemberStatus> {
  requireVerifiedSession(params.userId);
  const memberPath = `sportGroups/${params.group.id}/members/${params.userId}`;
  const status: SportGroupMemberStatus =
    params.group.visibility === 'public' ? 'active' : 'pending';

  try {
    await setDoc(doc(db, memberPath), {
      groupId: params.group.id,
      userId: params.userId,
      displayName: params.displayName.trim().slice(0, 80) || 'Atleta Alba',
      ...(params.photoUrl ? { photoUrl: params.photoUrl } : {}),
      role: 'member',
      status,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (status === 'active') {
      await updateDoc(doc(db, `sportGroups/${params.group.id}`), {
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return status;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }
}

export async function leaveSportGroup(groupId: string, userId: string): Promise<void> {
  requireVerifiedSession(userId);
  const memberPath = `sportGroups/${groupId}/members/${userId}`;
  try {
    await deleteDoc(doc(db, memberPath));
    await updateDoc(doc(db, `sportGroups/${groupId}`), {
      memberCount: increment(-1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export async function listSportGroupMembers(
  groupId: string,
  maxItems = 40
): Promise<SportGroupMemberRecord[]> {
  const path = `sportGroups/${groupId}/members`;
  try {
    const q = query(collection(db, path), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SportGroupMemberRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveSportGroupMember(
  groupId: string,
  memberId: string
): Promise<void> {
  requireVerifiedSession();
  const path = `sportGroups/${groupId}/members/${memberId}`;
  try {
    await updateDoc(doc(db, path), {
      status: 'active',
      role: 'member',
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, `sportGroups/${groupId}`), {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listSportGroupPosts(
  groupId: string,
  maxItems = 25
): Promise<SportGroupPostRecord[]> {
  const path = `sportGroups/${groupId}/posts`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SportGroupPostRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSportGroupPost(params: {
  groupId: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  content: string;
  workoutSummary?: string;
}): Promise<SportGroupPostRecord> {
  requireVerifiedSession(params.authorId);
  const postId = makeDocId('gpost');
  const path = `sportGroups/${params.groupId}/posts/${postId}`;
  const payload = {
    groupId: params.groupId,
    authorId: params.authorId,
    authorName: params.authorName.trim().slice(0, 80) || 'Atleta Alba',
    ...(params.authorPhoto ? { authorPhoto: params.authorPhoto } : {}),
    content: params.content.trim().slice(0, 800),
    ...(params.workoutSummary?.trim()
      ? { workoutSummary: params.workoutSummary.trim().slice(0, 220) }
      : {}),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, path), payload);
    return { id: postId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Verifiable Community Challenges ---

export async function listCommunityChallenges(
  maxItems = 25
): Promise<CommunityChallengeRecord[]> {
  const path = 'communityChallenges';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CommunityChallengeRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCommunityChallenge(params: {
  userId: string;
  creatorName: string;
  title: string;
  description: string;
  discipline: string;
  metricType: ChallengeMetricType;
  targetValue: number;
  startDateKey: string;
  endDateKey: string;
  visibility?: 'public' | 'group';
  groupId?: string;
}): Promise<CommunityChallengeRecord> {
  requireVerifiedSession(params.userId);
  const challengeId = makeDocId('chl');
  const path = `communityChallenges/${challengeId}`;
  const payload = {
    title: params.title.trim().slice(0, 90),
    description: params.description.trim().slice(0, 400),
    discipline: params.discipline.trim().slice(0, 40),
    metricType: params.metricType,
    targetValue: Math.max(1, Math.min(100000, Math.round(params.targetValue))),
    startDateKey: params.startDateKey,
    endDateKey: params.endDateKey,
    creatorId: params.userId,
    creatorName: params.creatorName.trim().slice(0, 80) || 'Atleta Alba',
    visibility: params.visibility || 'public',
    ...(params.groupId ? { groupId: params.groupId } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, path), payload);
    return { id: challengeId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listChallengeParticipants(
  challengeId: string,
  maxItems = 30
): Promise<CommunityChallengeParticipantRecord[]> {
  const path = `communityChallenges/${challengeId}/participants`;
  try {
    const q = query(
      collection(db, path),
      orderBy('verifiedProgressValue', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CommunityChallengeParticipantRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinAndSyncChallengeProgress(params: {
  challenge: CommunityChallengeRecord;
  userId: string;
  displayName: string;
  photoUrl?: string;
  attendanceLogs: AttendanceLog[];
  liftLogs: LiftLog[];
}): Promise<CommunityChallengeParticipantRecord> {
  requireVerifiedSession(params.userId);
  const path = `communityChallenges/${params.challenge.id}/participants/${params.userId}`;
  const verified = verifyChallengeProgressFromLogs({
    challenge: params.challenge,
    attendanceLogs: params.attendanceLogs,
    liftLogs: params.liftLogs,
  });

  const payload = {
    challengeId: params.challenge.id,
    userId: params.userId,
    displayName: params.displayName.trim().slice(0, 80) || 'Atleta Alba',
    ...(params.photoUrl ? { photoUrl: params.photoUrl } : {}),
    verifiedProgressValue: verified.verifiedProgressValue,
    verifiedLogsCount: verified.verifiedLogsCount,
    completed: verified.completed,
    lastSyncedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path), payload);
    return { id: params.userId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Opt-In Training Partner Profiles ---

export async function getMyTrainingPartnerProfile(
  userId: string
): Promise<TrainingPartnerProfileRecord | null> {
  const path = `trainingPartnerProfiles/${userId}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    return snap.data() as TrainingPartnerProfileRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveMyTrainingPartnerProfile(
  payload: Omit<TrainingPartnerProfileRecord, 'updatedAt'>
): Promise<TrainingPartnerProfileRecord> {
  requireVerifiedSession(payload.userId);
  const path = `trainingPartnerProfiles/${payload.userId}`;
  const cleanPayload = {
    userId: payload.userId,
    enabled: Boolean(payload.enabled),
    displayName: payload.displayName.trim().slice(0, 80) || 'Atleta Alba',
    ...(payload.photoUrl ? { photoUrl: payload.photoUrl } : {}),
    discipline: payload.discipline.trim().slice(0, 40) || 'Hipertrofia',
    level: payload.level,
    goal: payload.goal,
    modality: payload.modality,
    availabilityLabel: payload.availabilityLabel.trim().slice(0, 80) || 'Tardes',
    ...(payload.cityOrArea?.trim()
      ? { cityOrArea: payload.cityOrArea.trim().slice(0, 60) }
      : {}),
    ...(payload.bioShort?.trim()
      ? { bioShort: payload.bioShort.trim().slice(0, 200) }
      : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path), cleanPayload);
    return cleanPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listEnabledTrainingPartners(
  maxItems = 30
): Promise<TrainingPartnerProfileRecord[]> {
  const path = 'trainingPartnerProfiles';
  try {
    const q = query(
      collection(db, path),
      where('enabled', '==', true),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TrainingPartnerProfileRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
