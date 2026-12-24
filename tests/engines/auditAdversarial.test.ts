// @vitest-environment jsdom
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import type {
  AttendanceLog,
  LiftLog,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../../src/types';
import {
  applyCalendarOverridesTransactional,
  buildCanonicalAthleteTruth,
  buildMicrocycleCalendar,
  evaluateMissedSessionReschedule,
  generateAutonomousTrainingBrief,
  materializeScheduledRoutineForInstance,
  materializeScheduledRoutineForInstanceDetailed,
  pruneOverridesAtomicallyByDecision,
  type CalendarInstanceOverride,
  type ScheduledSessionInstance,
} from '../../src/coachDecisionEngine';
import { analyzeAthleteLongitudinalProgress } from '../../src/progressEngine';
import { buildAthleteContextPayload } from '../../src/services/albaIntelligenceService';
import {
  applyCalendarOverridesSynced,
  createFirestoreCalendarOverrideAdapter,
  getUtf8ByteLength,
  loadCalendarOverridesSynced,
  MAX_CONTENT_JSON_BYTES,
  mergeCalendarOverrideStates,
  resetCalendarOverrideSyncMetaForTests,
  revertCalendarOverridesByDecisionSynced,
  serializeOverridesEnvelopeDetailed,
  subscribeCalendarOverridesSynced,
  type CalendarOverrideRemoteAdapter,
  type CalendarOverrideSyncState,
} from '../../src/services/calendarOverrideSyncService';
import {
  createCoachSpeechController,
  splitTextForServerTts,
  stopCoachSpeech,
} from '../../src/utils/coachVoiceAdapter';
import { computeMonthlyReportSummary } from '../../src/utils/monthlyPdfReport';
import { normalizeIncomingWeeklyTargetDays } from '../../server/gemini/typesAndConfig';
import {
  consumeCoachTtsQuota,
  resetCoachTtsQuotaForTests,
  TTS_MAX_CHARS_PER_DAY,
  TTS_MAX_REQUESTS_PER_DAY,
  TTS_MAX_REQUESTS_PER_MINUTE,
  withCoachTtsConcurrencyGuard,
} from '../../server/gemini/ttsService';

const LEGS_KEY_ROUTINE: WorkoutRoutine = {
  id: 'rt_legs_key',
  userId: 'u_audit',
  programId: 'prog_audit',
  title: 'Pierna Fuerza',
  discipline: 'strength',
  focus: 'strength',
  level: 'intermediate',
  scheduledDays: ['lun'],
  estimatedMinutes: 60,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex_squat',
      name: 'Sentadilla trasera',
      muscleGroup: 'Cuádriceps',
      sets: 4,
      reps: '5',
      weightKg: 110,
      restSeconds: 180,
    },
    {
      id: 'ex_rdl',
      name: 'Peso muerto rumano',
      muscleGroup: 'Isquios',
      sets: 3,
      reps: '8',
      weightKg: 90,
      restSeconds: 150,
    },
  ],
};

const UPPER_COMPATIBLE_ROUTINE: WorkoutRoutine = {
  id: 'rt_upper_compat',
  userId: 'u_audit',
  programId: 'prog_audit',
  title: 'Torso Hipertrofia',
  discipline: 'hypertrophy',
  focus: 'hypertrophy',
  level: 'intermediate',
  scheduledDays: ['mar'],
  estimatedMinutes: 50,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex_bench',
      name: 'Press de banca',
      muscleGroup: 'Pecho',
      sets: 4,
      reps: '8',
      weightKg: 80,
      restSeconds: 150,
    },
    {
      id: 'ex_row',
      name: 'Remo con barra',
      muscleGroup: 'Espalda',
      sets: 4,
      reps: '10',
      weightKg: 70,
      restSeconds: 120,
    },
    {
      id: 'ex_curl',
      name: 'Curl bíceps',
      muscleGroup: 'Bíceps',
      sets: 3,
      reps: '12',
      weightKg: 16,
      restSeconds: 90,
    },
  ],
};

const MOBILITY_SECONDARY_ROUTINE: WorkoutRoutine = {
  id: 'rt_mobility_sec',
  userId: 'u_audit',
  programId: 'prog_audit',
  title: 'Movilidad opcional y core',
  discipline: 'mobility',
  focus: 'mobility',
  level: 'intermediate',
  scheduledDays: ['jue'],
  estimatedMinutes: 25,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex_mob_hip',
      name: 'Movilidad de cadera',
      muscleGroup: 'Core',
      sets: 3,
      reps: '10',
      weightKg: 0,
      restSeconds: 45,
    },
  ],
};

const AUDIT_PROGRAM: TrainingProgramRecord = {
  id: 'prog_audit',
  userId: 'u_audit',
  title: 'Programa Fuerza Auditado',
  disciplineId: 'strength',
  objectiveId: 'strength_max',
  objectiveLabel: 'Fuerza',
  methodologyId: 'upper_lower',
  methodologyLabel: 'Torso-Pierna',
  evaluatedLevel: 'intermediate',
  daysPerWeek: 3,
  sessionDurationMin: 55,
  status: 'active',
  currentVersion: 1,
  equipmentProfileJson: '{}',
  assessmentJson: '{}',
  periodizationJson: '{}',
  sessionsSummaryJson: '[]',
  versionsJson: '[]',
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

let testTtsStoreFile = '';

beforeEach(() => {
  localStorage.clear();
  resetCalendarOverrideSyncMetaForTests();
  stopCoachSpeech();
  testTtsStoreFile = path.join(
    os.tmpdir(),
    `alba-audit-tts-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`
  );
  process.env.ALBA_TTS_QUOTA_STORE_PATH = testTtsStoreFile;
  resetCoachTtsQuotaForTests();
  vi.clearAllMocks();
});

afterEach(() => {
  resetCoachTtsQuotaForTests();
  delete process.env.ALBA_TTS_QUOTA_STORE_PATH;
  if (testTtsStoreFile && fs.existsSync(testTtsStoreFile)) {
    try {
      fs.unlinkSync(testTtsStoreFile);
    } catch {
      // ignore
    }
  }
});

describe('Adversarial Audit Verification — All 8 Concrete Breaches Closed', () => {
  it('1) Unrelated attendance on the same day NEVER marks the scheduled routine as completed (even with only 1 scheduled routine)', () => {
    const unrelatedById: AttendanceLog = {
      id: 'att_other_1',
      userId: 'u_audit',
      dateKey: '2026-05-04', // Monday (Pierna Fuerza scheduled)
      routineId: 'rt_other_cardio',
      routineName: 'Cardio Zona 2',
      durationMinutes: 35,
      feeling: 'optimo',
    };
    const unrelatedByNameNoId: AttendanceLog = {
      id: 'att_other_2',
      userId: 'u_audit',
      dateKey: '2026-05-04',
      routineName: 'Estiramientos rápidos',
      durationMinutes: 20,
      feeling: 'ligero',
    };

    const calendar = buildMicrocycleCalendar({
      activeProgram: AUDIT_PROGRAM,
      routines: [LEGS_KEY_ROUTINE, UPPER_COMPATIBLE_ROUTINE],
      attendanceLogs: [unrelatedById, unrelatedByNameNoId],
      referenceDateKey: '2026-05-05', // Tuesday
    });

    const mondayLegs = calendar.instances.find((i) => i.routineId === LEGS_KEY_ROUTINE.id);
    expect(mondayLegs).toBeDefined();
    expect(mondayLegs!.status).toBe('skipped'); // STILL missed, NOT falsely completed!
    expect(mondayLegs!.executedAttendanceId).toBeUndefined();
    expect(calendar.missedCount).toBe(1);

    // Even if routineId disagrees while title happens to match, routineId takes strict precedence
    const mismatchedIdSameTitle: AttendanceLog = {
      id: 'att_wrong_id',
      userId: 'u_audit',
      dateKey: '2026-05-04',
      routineId: 'rt_different_routine',
      routineName: 'Pierna Fuerza',
      durationMinutes: 45,
      feeling: 'optimo',
    };
    const cal2 = buildMicrocycleCalendar({
      activeProgram: AUDIT_PROGRAM,
      routines: [LEGS_KEY_ROUTINE],
      attendanceLogs: [mismatchedIdSameTitle],
      referenceDateKey: '2026-05-05',
    });
    expect(cal2.instances[0].status).toBe('skipped');
  });

  it('2) Executing Option E cancels the secondary session AND actually reschedules the priority session to the freed date', () => {
    // Monday Pierna (key) missed, Tuesday Torso (key) planned, Thursday Movilidad (complementary) planned
    const initialCal = buildMicrocycleCalendar({
      activeProgram: AUDIT_PROGRAM,
      routines: [LEGS_KEY_ROUTINE, UPPER_COMPATIBLE_ROUTINE, MOBILITY_SECONDARY_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-05', // Tuesday
    });

    const plan = evaluateMissedSessionReschedule({
      uid: 'u_audit',
      calendar: initialCal,
      currentPhase: 'acumulacion',
      remainingAvailableDaysThisWeek: 1, // Forces Option E as recommended
    });

    expect(plan.recommendedOption?.code).toBe('E_drop_secondary_keep_priority');
    expect(plan.recommendedOption?.proposedOverrides).toHaveLength(2);

    const applied = applyCalendarOverridesTransactional(
      'u_audit',
      [],
      plan.recommendedOption!.proposedOverrides
    );

    // Rebuild calendar on Thursday (2026-05-07) — the freed slot
    const thursdayCal = buildMicrocycleCalendar({
      activeProgram: AUDIT_PROGRAM,
      routines: [LEGS_KEY_ROUTINE, UPPER_COMPATIBLE_ROUTINE, MOBILITY_SECONDARY_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-07', // Thursday
      overrides: applied,
    });

    const mobilityInst = thursdayCal.instances.find((i) => i.routineId === MOBILITY_SECONDARY_ROUTINE.id);
    const legsInst = thursdayCal.instances.find((i) => i.routineId === LEGS_KEY_ROUTINE.id);

    expect(mobilityInst?.status).toBe('cancelled');
    expect(legsInst?.status).toBe('rescheduled');
    expect(legsInst?.dateKey).toBe('2026-05-07');
    expect(thursdayCal.todayResolution.kind).toBe('rescheduled_today');
    expect(thursdayCal.todayResolution.routine?.id).toBe(LEGS_KEY_ROUTINE.id);
  });

  it('3) Executing Options C and D ACTUALLY materializes modified exercises and adjusted sets in the executable routine without mutating templates', () => {
    // Use moderate-fatigue compatible routine so Option C is allowed when available days are tight
    const legsModerate: WorkoutRoutine = {
      ...LEGS_KEY_ROUTINE,
      exercises: [
        {
          id: 'ex_split_squat',
          name: 'Zancadas búlgaras',
          muscleGroup: 'Cuádriceps',
          sets: 3,
          reps: '10',
          weightKg: 30,
          restSeconds: 90,
        },
        {
          id: 'ex_leg_curl',
          name: 'Curl femoral',
          muscleGroup: 'Isquios',
          sets: 3,
          reps: '12',
          weightKg: 40,
          restSeconds: 75,
        },
      ],
    };

    const initialCal = buildMicrocycleCalendar({
      activeProgram: AUDIT_PROGRAM,
      routines: [legsModerate, UPPER_COMPATIBLE_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-05', // Tuesday
    });

    const plan = evaluateMissedSessionReschedule({
      uid: 'u_audit',
      calendar: initialCal,
      currentPhase: 'acumulacion',
      remainingAvailableDaysThisWeek: 1,
    });

    const optionC = [plan.recommendedOption, ...plan.alternatives].find(
      (o) => o?.code === 'C_combine_compatible_reduced'
    );
    const optionD = [plan.recommendedOption, ...plan.alternatives].find(
      (o) => o?.code === 'D_distribute_pending_work'
    );

    expect(optionC?.allowed).toBe(true);
    expect(optionD?.allowed).toBe(true);

    // Execute Option C and verify real executable routine exercises & trimmed sets
    const calWithC = buildMicrocycleCalendar({
      activeProgram: AUDIT_PROGRAM,
      routines: [legsModerate, UPPER_COMPATIBLE_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-05',
      overrides: optionC!.proposedOverrides,
    });

    const execRoutineC = calWithC.todayResolution.routine!;
    expect(execRoutineC).not.toBeNull();
    // Accessory curl sets trimmed from 3 down, and primary leg exercise injected
    const curlInC = execRoutineC.exercises.find((e) => e.name === 'Curl bíceps');
    const injectedLegInC = execRoutineC.exercises.find((e) => e.name === 'Zancadas búlgaras');
    expect(curlInC!.sets).toBeLessThan(3);
    expect(injectedLegInC).toBeDefined();
    expect(injectedLegInC!.sets).toBeGreaterThanOrEqual(2);
    // Original template untouched
    expect(UPPER_COMPATIBLE_ROUTINE.exercises).toHaveLength(3);
    expect(UPPER_COMPATIBLE_ROUTINE.exercises[2].sets).toBe(3);

    // Execute Option D and verify +2 key sets of missed routine are really added
    const calWithD = buildMicrocycleCalendar({
      activeProgram: AUDIT_PROGRAM,
      routines: [legsModerate, UPPER_COMPATIBLE_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-05',
      overrides: optionD!.proposedOverrides,
    });

    const execRoutineD = calWithD.todayResolution.routine!;
    const distributedEx = execRoutineD.exercises.find((e) => e.name === 'Zancadas búlgaras');
    expect(distributedEx).toBeDefined();
    expect(distributedEx!.sets).toBe(2);
    expect(distributedEx!.selectionReason).toContain('Opción D');

    // Direct helper consistency check
    const materializedDirect = materializeScheduledRoutineForInstance(
      UPPER_COMPATIBLE_ROUTINE,
      calWithD.todayResolution.instance!,
      [legsModerate, UPPER_COMPATIBLE_ROUTINE]
    );
    expect(materializedDirect.exercises.some((e) => e.name === 'Zancadas búlgaras')).toBe(true);
  });

  it('4) Cross-device Firestore sync: reschedule applied on Device A appears identically on Device B and reverts cleanly on both', async () => {
    // Simulated shared transactional Firestore document store across two independent devices
    const remoteStore = new Map<string, CalendarOverrideSyncState>();
    const listeners = new Map<string, Set<(state: CalendarOverrideSyncState) => void>>();

    const sharedFirestoreAdapter: CalendarOverrideRemoteAdapter = {
      async read(uid) {
        return (
          remoteStore.get(uid) ?? {
            revision: 0,
            updatedAtMs: 0,
            overrides: [],
            revertedDecisionIds: [],
          }
        );
      },
      async write(uid, mutation) {
        const current = remoteStore.get(uid) ?? {
          revision: 0,
          updatedAtMs: 0,
          overrides: [],
          revertedDecisionIds: [],
        };
        const merged = mergeCalendarOverrideStates(uid, current, mutation);
        remoteStore.set(uid, merged);
        listeners.get(uid)?.forEach((cb) => cb(merged));
        return {
          synced: true,
          ...merged,
        };
      },
      subscribe(uid, onRemote) {
        if (!listeners.has(uid)) listeners.set(uid, new Set());
        listeners.get(uid)!.add(onRemote);
        return () => {
          listeners.get(uid)?.delete(onRemote);
        };
      },
    };

    const decisionId = 'dec_sync_001';
    const override: CalendarInstanceOverride = {
      id: 'ov_shift_inst_prog_audit_rt_legs_key_2026-05-04',
      uid: 'u_audit',
      instanceId: 'inst_prog_audit_rt_legs_key_2026-05-04',
      routineId: LEGS_KEY_ROUTINE.id,
      originalDateKey: '2026-05-04',
      newDateKey: '2026-05-06',
      status: 'rescheduled',
      optionCode: 'A_shift_forward',
      decisionId,
      programVersion: 1,
      createdAtIso: '2026-05-05T10:00:00.000Z',
    };

    // Device A applies reschedule
    const appliedA = await applyCalendarOverridesSynced(
      'u_audit',
      [],
      [override],
      sharedFirestoreAdapter
    );
    expect(appliedA.syncedRemote).toBe(true);
    expect(appliedA.overrides).toHaveLength(1);

    // Device B starts with empty localStorage (fresh browser/device) and loads from Firestore
    localStorage.clear();
    resetCalendarOverrideSyncMetaForTests('u_audit');
    const loadedOnDeviceB = await loadCalendarOverridesSynced('u_audit', sharedFirestoreAdapter);
    expect(loadedOnDeviceB).toHaveLength(1);
    expect(loadedOnDeviceB[0].newDateKey).toBe('2026-05-06');

    const deviceBCal = buildMicrocycleCalendar({
      activeProgram: AUDIT_PROGRAM,
      routines: [LEGS_KEY_ROUTINE, UPPER_COMPATIBLE_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-06',
      overrides: loadedOnDeviceB,
    });
    expect(deviceBCal.todayResolution.kind).toBe('rescheduled_today');
    expect(deviceBCal.todayResolution.routine?.id).toBe(LEGS_KEY_ROUTINE.id);

    // Device A reverts decision -> Device B reloads and sees restored original schedule
    const revertedA = await revertCalendarOverridesByDecisionSynced(
      'u_audit',
      appliedA.overrides,
      decisionId,
      sharedFirestoreAdapter
    );
    expect(revertedA.syncedRemote).toBe(true);
    expect(revertedA.overrides).toHaveLength(0);

    localStorage.clear();
    resetCalendarOverrideSyncMetaForTests('u_audit');
    const deviceBAfterRevert = await loadCalendarOverridesSynced('u_audit', sharedFirestoreAdapter);
    expect(deviceBAfterRevert).toHaveLength(0);
  });

  it('5) Profile without weeklyTargetDays NEVER invents 4 days/week across CanonicalTruth, ProgressEngine, CoachDecisionEngine, or AlbaIntelligenceService', () => {
    const profileWithoutFreq: Partial<UserProfile> = {
      uid: 'u_no_freq',
      displayName: 'Carlos',
      level: 'intermediate',
      // weeklyTargetDays intentionally omitted!
    };
    const logs: AttendanceLog[] = [
      { id: 'a1', userId: 'u_no_freq', dateKey: '2026-04-06', routineName: 'Fullbody', durationMinutes: 50, feeling: 'optimo' },
      { id: 'a2', userId: 'u_no_freq', dateKey: '2026-04-13', routineName: 'Fullbody', durationMinutes: 50, feeling: 'optimo' },
      { id: 'a3', userId: 'u_no_freq', dateKey: '2026-04-20', routineName: 'Fullbody', durationMinutes: 50, feeling: 'optimo' },
    ];

    const truth = buildCanonicalAthleteTruth({
      uid: 'u_no_freq',
      profile: profileWithoutFreq,
      attendanceLogs: logs,
      referenceDateKey: '2026-04-21',
    });
    expect(truth.profile.weeklyTargetDays).toBeNull();

    const longitudinal = analyzeAthleteLongitudinalProgress({
      profile: profileWithoutFreq,
      logs,
      liftLogs: [],
      referenceDateKey: '2026-04-21',
    });
    expect(longitudinal.window8Weeks.weeklyTargetDays).toBeNull();
    expect(longitudinal.window8Weeks.weeklyTargetConfigured).toBe(false);
    expect(longitudinal.window8Weeks.expectedSessions).toBeNull();
    expect(longitudinal.window8Weeks.adherencePct).toBeNull();
    expect(longitudinal.overallState).not.toBe('low_adherence'); // Must NOT judge against invented 4/wk!
    expect(longitudinal.observedSummary).toContain('sin meta semanal definida');

    const brief = generateAutonomousTrainingBrief({
      uid: 'u_no_freq',
      profile: profileWithoutFreq,
      routines: [],
      logs,
      liftLogs: [],
      referenceDateKey: '2026-04-21',
    });
    expect(brief.longitudinal.window8Weeks.weeklyTargetDays).toBeNull();
    expect(brief.decisions.some((d) => d.action === 'adjust_frequency')).toBe(false);

    const bundle = buildAthleteContextPayload({
      profile: {
        uid: 'u_no_freq',
        displayName: 'Carlos',
        goal: 'strength',
        level: 'intermediate',
        weeklyTargetDays: 0, // unset/missing numeric
        inactivityThresholdDays: 3,
        notificationsEnabled: false,
        reminderHour: '09:00',
        lastAttendanceDate: '',
      },
      logs,
      liftLogs: [],
      routines: [],
      trainingPrograms: [],
      weights: [],
      nutritionLogs: [],
      coachMemory: null,
    });
    expect(bundle.knownContext.weeklyTargetDays).toBeNull();
    expect(bundle.chatContext.weeklyTargetDays).toBeNull();
  });

  it('6) Records WITHOUT userId (missing or empty) are strictly REJECTED when expected athlete UID is known', () => {
    const validAtt: AttendanceLog = {
      id: 'att_ok',
      userId: 'u_strict',
      dateKey: '2026-04-20',
      routineName: 'Pierna',
      durationMinutes: 50,
    };
    const missingUidAtt = {
      id: 'att_missing_uid',
      userId: '',
      dateKey: '2026-04-21',
      routineName: 'Torso',
      durationMinutes: 50,
    } as AttendanceLog;
    const undefinedUidLift = {
      id: 'lift_no_uid',
      exerciseName: 'Press de banca',
      muscleGroup: 'Pecho',
      weightKg: 80,
      sets: 4,
      reps: 8,
      dateKey: '2026-04-21',
    } as unknown as LiftLog;
    const missingUidWeight = {
      id: 'w_no_uid',
      dateKey: '2026-04-21',
      weightKg: 78,
    } as unknown as WeightLog;

    const truth = buildCanonicalAthleteTruth({
      uid: 'u_strict',
      profile: { uid: 'u_strict', displayName: 'Strict', level: 'intermediate' },
      attendanceLogs: [validAtt, missingUidAtt],
      liftLogs: [undefinedUidLift],
      weightLogs: [missingUidWeight],
      referenceDateKey: '2026-04-22',
    });

    expect(truth.chronologicalAttendanceLogs).toHaveLength(1);
    expect(truth.chronologicalAttendanceLogs[0].id).toBe('att_ok');
    expect(truth.chronologicalLiftLogs).toHaveLength(0);
    expect(truth.chronologicalWeightLogs).toHaveLength(0);
    expect(truth.dataIntegrity.invalidRecordsDroppedCount).toBeGreaterThanOrEqual(3);
  });

  it('7) Server TTS fallback reproduces a >2,500-char response across sequential chunks without truncating a single word', async () => {
    // Uninstall browser SpeechSynthesis to force Layer 2 Server TTS
    Object.defineProperty(window, 'speechSynthesis', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    const createdAudios: Array<{ onended: (() => void) | null }> = [];
    class MockSequentialAudio {
      src: string;
      duration = 5;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeupdate: (() => void) | null = null;
      play = vi.fn().mockResolvedValue(undefined);
      pause = vi.fn();
      constructor(src: string) {
        this.src = src;
        createdAudios.push(this);
      }
    }
    Object.defineProperty(globalThis, 'Audio', {
      value: MockSequentialAudio,
      configurable: true,
      writable: true,
    });

    const sentence =
      'Mantén una técnica controlada en sentadilla trasera con dos segundos de bajada y pausa breve abajo. ';
    const finalMarker = 'CONCLUSION FINAL COMPLETA SIN CORTES.';
    const longResponse = sentence.repeat(40) + finalMarker; // ~3,990 chars (> 2,500!)
    expect(longResponse.length).toBeGreaterThan(3500);

    const chunks = splitTextForServerTts(longResponse);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.every((c) => c.length <= 1800)).toBe(true);
    expect(chunks.join(' ')).toContain(finalMarker);

    const requestedChunks: string[] = [];
    const requestServerTts = vi.fn(async (chunk: string) => {
      requestedChunks.push(chunk);
      return {
        mimeType: 'audio/wav',
        audioBase64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=',
      };
    });

    const ctrl = createCoachSpeechController();
    const started = ctrl.speak(longResponse, {
      messageId: 'msg_long_server_tts',
      allowServerFallback: true,
      requestServerTts,
    });
    expect(started).toBe(true);

    // Step through each chunk sequentially via onended
    for (let i = 0; i < chunks.length; i += 1) {
      await waitFor(() => {
        expect(createdAudios.length).toBe(i + 1);
        expect(ctrl.getSnapshot().status).toBe('playing');
      });
      if (i < chunks.length - 1) {
        expect(ctrl.getSnapshot().status).not.toBe('completed');
      }
      createdAudios[i].onended?.();
    }

    expect(ctrl.getSnapshot().status).toBe('completed');
    expect(ctrl.getSnapshot().progressPct).toBe(100);
    expect(requestedChunks).toHaveLength(chunks.length);
    expect(requestedChunks.join(' ')).toContain(finalMarker);
  });

  it('8) Server TTS enforces per-user minute rate limit, daily request cap, and daily character budget before calling Gemini', async () => {
    const baseTime = Date.UTC(2026, 4, 5, 12, 0, 0);

    // 1. Minute burst limit (12 requests/min allowed, 13th blocked with retryAfterSeconds)
    for (let i = 0; i < TTS_MAX_REQUESTS_PER_MINUTE; i += 1) {
      const res = await consumeCoachTtsQuota('u_burst', 500, baseTime + i * 1000);
      expect(res.allowed).toBe(true);
    }
    const blockedMinute = await consumeCoachTtsQuota('u_burst', 500, baseTime + 15_000);
    expect(blockedMinute.allowed).toBe(false);
    expect(blockedMinute.blockedBy).toBe('minute');
    expect(blockedMinute.retryAfterSeconds).toBeGreaterThan(0);

    // Another user is isolated and still allowed
    expect((await consumeCoachTtsQuota('u_other', 500, baseTime + 15_000)).allowed).toBe(true);

    // 2. Daily character ceiling (60,000 chars/day across spaced minutes)
    let t = baseTime;
    let totalSent = 0;
    while (totalSent + 2000 <= TTS_MAX_CHARS_PER_DAY) {
      const r = await consumeCoachTtsQuota('u_chars', 2000, t);
      expect(r.allowed).toBe(true);
      totalSent += 2000;
      t += 70_000; // > 1 minute apart so minute limiter never trips
    }
    const blockedChars = await consumeCoachTtsQuota('u_chars', 2000, t);
    expect(blockedChars.allowed).toBe(false);
    expect(blockedChars.blockedBy).toBe('daily_chars');

    // 3. Daily request count ceiling (60 requests/day across spaced minutes with short texts)
    let td = baseTime;
    for (let i = 0; i < TTS_MAX_REQUESTS_PER_DAY; i += 1) {
      const r = await consumeCoachTtsQuota('u_daily', 100, td);
      expect(r.allowed).toBe(true);
      td += 70_000;
    }
    const blockedDaily = await consumeCoachTtsQuota('u_daily', 100, td);
    expect(blockedDaily.allowed).toBe(false);
    expect(blockedDaily.blockedBy).toBe('daily');
  });

  it('9) Options C and D FAIL SAFELY (returning baseRoutine untouched) when sourceRoutine is missing or has zero exercises', () => {
    const missingSourceInstanceC: ScheduledSessionInstance = {
      id: 'inst_c_missing',
      programId: 'prog_audit',
      programVersion: 1,
      routineId: UPPER_COMPATIBLE_ROUTINE.id,
      routineTitle: UPPER_COMPATIBLE_ROUTINE.title,
      dateKey: '2026-05-05',
      dayCode: 'mar',
      timeZone: 'UTC',
      microcycleOrder: 2,
      status: 'planned',
      priority: 'key',
      isSkillOrderSensitive: false,
      muscleGroups: ['Pecho', 'Espalda', 'Bíceps'],
      movementPatterns: ['push', 'pull'],
      estimatedSets: 11,
      fatigueProfile: 'moderate',
      optionCode: 'C_combine_compatible_reduced',
      combinedFromRoutineId: 'rt_deleted_routine_xyz',
      combinedFromRoutineTitle: 'Rutina eliminada',
      adjustedSetsDelta: -2,
    };

    const resC = materializeScheduledRoutineForInstanceDetailed(
      UPPER_COMPATIBLE_ROUTINE,
      missingSourceInstanceC,
      [UPPER_COMPATIBLE_ROUTINE]
    );
    expect(resC.materialized).toBe(false);
    expect(resC.skippedReason).toBe('source_routine_missing');
    expect(resC.routine).toBe(UPPER_COMPATIBLE_ROUTINE);
    // Must NEVER trim baseRoutine sets when source routine cannot be injected
    expect(resC.routine.exercises[2].sets).toBe(3);

    const missingSourceInstanceD: ScheduledSessionInstance = {
      ...missingSourceInstanceC,
      id: 'inst_d_missing',
      optionCode: 'D_distribute_pending_work',
      adjustedSetsDelta: 2,
    };

    const resD = materializeScheduledRoutineForInstanceDetailed(
      UPPER_COMPATIBLE_ROUTINE,
      missingSourceInstanceD,
      [UPPER_COMPATIBLE_ROUTINE]
    );
    expect(resD.materialized).toBe(false);
    expect(resD.skippedReason).toBe('source_routine_missing');
    expect(resD.routine).toBe(UPPER_COMPATIBLE_ROUTINE);
    // Must NEVER inflate clonedExercises[0] (Press de banca) when missed routine is missing!
    expect(resD.routine.exercises[0].sets).toBe(4);

    // Also verify empty sourceRoutine (0 exercises) fails safely
    const emptySourceRoutine: WorkoutRoutine = {
      ...LEGS_KEY_ROUTINE,
      id: 'rt_empty_legs',
      exercises: [],
    };
    const resEmpty = materializeScheduledRoutineForInstanceDetailed(
      UPPER_COMPATIBLE_ROUTINE,
      { ...missingSourceInstanceD, combinedFromRoutineId: 'rt_empty_legs' },
      [UPPER_COMPATIBLE_ROUTINE, emptySourceRoutine]
    );
    expect(resEmpty.materialized).toBe(false);
    expect(resEmpty.skippedReason).toBe('source_routine_empty');
    expect(resEmpty.routine).toBe(UPPER_COMPATIBLE_ROUTINE);
  });

  it('10) Transactional Firestore merge preserves concurrent changes from two devices, rejects stale snapshots, and enforces revert tombstones', async () => {
    const remoteStore = new Map<string, CalendarOverrideSyncState>();
    const listeners = new Map<string, Set<(state: CalendarOverrideSyncState) => void>>();

    const adapter: CalendarOverrideRemoteAdapter = {
      async read(uid) {
        return (
          remoteStore.get(uid) ?? {
            revision: 0,
            updatedAtMs: 0,
            overrides: [],
            revertedDecisionIds: [],
          }
        );
      },
      async write(uid, mutation) {
        const current = remoteStore.get(uid) ?? {
          revision: 0,
          updatedAtMs: 0,
          overrides: [],
          revertedDecisionIds: [],
        };
        const merged = mergeCalendarOverrideStates(uid, current, mutation);
        remoteStore.set(uid, merged);
        listeners.get(uid)?.forEach((cb) => cb(merged));
        return { synced: true, ...merged };
      },
      subscribe(uid, onRemote) {
        if (!listeners.has(uid)) listeners.set(uid, new Set());
        listeners.get(uid)!.add(onRemote);
        return () => {
          listeners.get(uid)?.delete(onRemote);
        };
      },
    };

    const ovDeviceA: CalendarInstanceOverride = {
      id: 'ov_a',
      uid: 'u_merge',
      instanceId: 'inst_mon',
      routineId: LEGS_KEY_ROUTINE.id,
      originalDateKey: '2026-05-04',
      newDateKey: '2026-05-06',
      status: 'rescheduled',
      optionCode: 'A_shift_forward',
      decisionId: 'dec_dev_a',
      programVersion: 1,
      createdAtIso: '2026-05-05T10:00:00.000Z',
    };
    const ovDeviceB: CalendarInstanceOverride = {
      id: 'ov_b',
      uid: 'u_merge',
      instanceId: 'inst_thu',
      routineId: MOBILITY_SECONDARY_ROUTINE.id,
      originalDateKey: '2026-05-07',
      status: 'cancelled',
      optionCode: 'B_keep_today_skip_missed',
      decisionId: 'dec_dev_b',
      programVersion: 1,
      createdAtIso: '2026-05-05T10:01:00.000Z',
    };

    // Device A writes first (revision -> 1)
    const resA = await applyCalendarOverridesSynced('u_merge', [], [ovDeviceA], adapter);
    expect(resA.syncedRemote).toBe(true);
    expect(resA.revision).toBe(1);

    // Device B has stale local cache (empty, revision 0) and concurrently applies ovDeviceB
    resetCalendarOverrideSyncMetaForTests('u_merge');
    localStorage.clear();
    const resB = await applyCalendarOverridesSynced('u_merge', [], [ovDeviceB], adapter);
    expect(resB.syncedRemote).toBe(true);
    expect(resB.revision).toBe(2);
    // BOTH devices' overrides survived the transactional merge!
    expect(resB.overrides.map((o) => o.instanceId).sort()).toEqual(['inst_mon', 'inst_thu']);

    // Subscribe and emit a STALE remote snapshot (revision 1) -> MUST BE IGNORED
    const observed: CalendarInstanceOverride[][] = [];
    const unsub = subscribeCalendarOverridesSynced(
      'u_merge',
      (list) => observed.push(list),
      adapter
    );
    listeners.get('u_merge')?.forEach((cb) =>
      cb({
        revision: 1,
        updatedAtMs: 1000,
        overrides: [ovDeviceA],
        revertedDecisionIds: [],
      })
    );
    // Latest observed list still has both overrides from revision 2
    expect(observed[observed.length - 1].map((o) => o.instanceId).sort()).toEqual([
      'inst_mon',
      'inst_thu',
    ]);
    unsub();

    // Device A reverts dec_dev_a -> tombstone prevents resurrection even if stale device writes with old cache
    const revA = await revertCalendarOverridesByDecisionSynced(
      'u_merge',
      resB.overrides,
      'dec_dev_a',
      adapter
    );
    expect(revA.overrides.map((o) => o.instanceId)).toEqual(['inst_thu']);

    // Stale Device C still holds ovDeviceA in its localOverrides and applies another override
    const ovDeviceC: CalendarInstanceOverride = {
      ...ovDeviceB,
      id: 'ov_c',
      instanceId: 'inst_fri',
      decisionId: 'dec_dev_c',
    };
    const resC = await applyCalendarOverridesSynced(
      'u_merge',
      [ovDeviceA, ovDeviceB],
      [ovDeviceC],
      adapter
    );
    expect(resC.overrides.some((o) => o.decisionId === 'dec_dev_a')).toBe(false);
    expect(resC.overrides.map((o) => o.instanceId).sort()).toEqual(['inst_fri', 'inst_thu']);
  });

  it('11) Default Firestore adapter NEVER reports syncedRemote: true when user is unauthenticated/unverified', async () => {
    const defaultFirestoreAdapter = createFirestoreCalendarOverrideAdapter();
    const override: CalendarInstanceOverride = {
      id: 'ov_unauth',
      uid: 'u_unauth_device',
      instanceId: 'inst_unauth',
      routineId: LEGS_KEY_ROUTINE.id,
      originalDateKey: '2026-05-04',
      newDateKey: '2026-05-06',
      status: 'rescheduled',
      optionCode: 'A_shift_forward',
      decisionId: 'dec_unauth_1',
      programVersion: 1,
      createdAtIso: '2026-05-05T10:00:00.000Z',
    };

    const applied = await applyCalendarOverridesSynced(
      'u_unauth_device',
      [],
      [override],
      defaultFirestoreAdapter
    );
    expect(applied.syncedRemote).toBe(false);
    expect(applied.reason).toBe('firestore_unavailable_or_unverified');
    expect(applied.overrides).toHaveLength(1);

    const reverted = await revertCalendarOverridesByDecisionSynced(
      'u_unauth_device',
      applied.overrides,
      'dec_unauth_1',
      defaultFirestoreAdapter
    );
    expect(reverted.syncedRemote).toBe(false);
    expect(reverted.reason).toBe('firestore_unavailable_or_unverified');
    expect(reverted.overrides).toHaveLength(0);
  });

  it('12) Multi-byte UTF-8 envelope sizing stays <= 3800 UTF-8 bytes and NEVER splits Option E decisionId pairs in serialization or local pruning', () => {
    const pairs: CalendarInstanceOverride[] = [];
    for (let i = 0; i < 35; i += 1) {
      const decId = `dec_optE_${String(i).padStart(2, '0')}`;
      const ts = new Date(Date.UTC(2026, 4, 1, 8, i, 0)).toISOString();
      // Multi-byte Spanish accents & em-dashes so UTF-8 byte length > UTF-16 .length
      const accentedTitle = `Sesión de recuperación neuromuscular y técnica específica — bloque ${i} (óptimo)`;
      pairs.push(
        {
          id: `ov_cancel_${i}`,
          uid: 'u_utf8',
          instanceId: `inst_sec_${i}`,
          routineId: MOBILITY_SECONDARY_ROUTINE.id,
          originalDateKey: '2026-05-07',
          status: 'cancelled',
          optionCode: 'E_drop_secondary_keep_priority',
          decisionId: decId,
          programVersion: 1,
          createdAtIso: ts,
          combinedFromRoutineTitle: accentedTitle,
        },
        {
          id: `ov_resched_${i}`,
          uid: 'u_utf8',
          instanceId: `inst_pri_${i}`,
          routineId: LEGS_KEY_ROUTINE.id,
          originalDateKey: '2026-05-04',
          newDateKey: '2026-05-07',
          status: 'rescheduled',
          optionCode: 'E_drop_secondary_keep_priority',
          decisionId: decId,
          programVersion: 1,
          createdAtIso: ts,
          combinedFromRoutineTitle: accentedTitle,
        }
      );
    }

    // 1. Envelope serialization respects real UTF-8 bytes (not UTF-16 length) and keeps every Option E pair whole
    const serialized = serializeOverridesEnvelopeDetailed('u_utf8', pairs, {
      revision: 4,
      updatedAtMs: Date.now(),
    });
    expect(serialized.utf8Bytes).toBeLessThanOrEqual(MAX_CONTENT_JSON_BYTES);
    expect(getUtf8ByteLength(serialized.json)).toBe(serialized.utf8Bytes);
    expect(serialized.utf8Bytes).toBeGreaterThan(serialized.json.length); // proves multi-byte UTF-8 measured!
    expect(serialized.overrides.length).toBeGreaterThan(0);

    const countsByDecisionEnv = new Map<string, number>();
    for (const ov of serialized.overrides) {
      const decKey = ov.decisionId || ov.instanceId;
      countsByDecisionEnv.set(decKey, (countsByDecisionEnv.get(decKey) || 0) + 1);
    }
    for (const [, count] of countsByDecisionEnv) {
      expect(count).toBe(2); // ZERO half-applied Option E decisions!
    }

    // 2. Local 60-item pruning ALSO keeps every Option E pair whole (70 -> 60 items = 30 complete pairs)
    const prunedLocal = pruneOverridesAtomicallyByDecision(pairs, 60);
    expect(prunedLocal.length).toBeLessThanOrEqual(60);
    expect(prunedLocal.length).toBe(60);
    const countsByDecisionLocal = new Map<string, number>();
    for (const ov of prunedLocal) {
      const decKey = ov.decisionId || ov.instanceId;
      countsByDecisionLocal.set(decKey, (countsByDecisionLocal.get(decKey) || 0) + 1);
    }
    for (const [, count] of countsByDecisionLocal) {
      expect(count).toBe(2);
    }
  });

  it('13) Persistent TTS quota survives restarts/shared store and concurrency guard blocks overlapping same-user calls', async () => {
    const baseTime = Date.UTC(2026, 4, 6, 15, 0, 0);

    // Fill minute quota (12 requests)
    for (let i = 0; i < TTS_MAX_REQUESTS_PER_MINUTE; i += 1) {
      const r = await consumeCoachTtsQuota('u_persist_tts', 200, baseTime + i * 1000);
      expect(r.allowed).toBe(true);
    }

    // Verify persistent file exists on disk with the recorded state (survives process restart / shared store)
    expect(fs.existsSync(testTtsStoreFile)).toBe(true);
    const rawOnDisk = JSON.parse(fs.readFileSync(testTtsStoreFile, 'utf8'));
    expect(rawOnDisk.u_persist_tts.dayRequests).toBe(TTS_MAX_REQUESTS_PER_MINUTE);

    // Subsequent call reads persisted state and still blocks
    const blocked = await consumeCoachTtsQuota('u_persist_tts', 200, baseTime + 20_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.blockedBy).toBe('minute');

    // Concurrency guard: simultaneous call for same UID is rejected while different UID succeeds
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const firstCall = withCoachTtsConcurrencyGuard('u_conc_tts', async () => {
      await firstGate;
      return 'ok_first';
    });

    await expect(
      withCoachTtsConcurrencyGuard('u_conc_tts', async () => 'should_not_run')
    ).rejects.toThrow(/IN_FLIGHT_DUPLICATE/);

    const otherUserResult = await withCoachTtsConcurrencyGuard('u_other_conc', async () => 'ok_other');
    expect(otherUserResult).toBe('ok_other');

    releaseFirst();
    expect(await firstCall).toBe('ok_first');

    // After completion, same UID can call again cleanly
    const secondCall = await withCoachTtsConcurrencyGuard('u_conc_tts', async () => 'ok_second');
    expect(secondCall).toBe('ok_second');
  });

  it('14) Server weeklyTargetDays normalizer and monthly PDF report NEVER invent 4 when profile target is missing', () => {
    expect(normalizeIncomingWeeklyTargetDays(undefined)).toBeNull();
    expect(normalizeIncomingWeeklyTargetDays(null)).toBeNull();
    expect(normalizeIncomingWeeklyTargetDays('')).toBeNull();
    expect(normalizeIncomingWeeklyTargetDays(0)).toBeNull();
    expect(normalizeIncomingWeeklyTargetDays(-2)).toBeNull();
    expect(normalizeIncomingWeeklyTargetDays('invalid')).toBeNull();
    expect(normalizeIncomingWeeklyTargetDays(5)).toBe(5);
    expect(normalizeIncomingWeeklyTargetDays(9)).toBe(7);

    const summaryNoTarget = computeMonthlyReportSummary({
      monthKey: '2026-05',
      userEmail: 'test@example.com',
      profile: {
        uid: 'u_no_meta',
        displayName: 'Ana',
        goal: 'strength',
        level: 'intermediate',
        weeklyTargetDays: 0,
        inactivityThresholdDays: 3,
        notificationsEnabled: false,
        reminderHour: '18:00',
        lastAttendanceDate: '',
      },
      tier: 'pro',
      isAdmin: false,
      logs: [
        {
          id: 'l1',
          userId: 'u_no_meta',
          dateKey: '2026-05-03',
          routineName: 'Fuerza',
          durationMinutes: 45,
        },
      ],
      weights: [],
      routines: [],
    });

    expect(summaryNoTarget.sessionsCount).toBe(1);
    expect(summaryNoTarget.monthlyTargetSessions).toBeNull();
    expect(summaryNoTarget.adherencePct).toBeNull();
  });
});
