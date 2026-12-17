import { describe, expect, it } from 'vitest';
import {
  buildPeriodizationPlan,
  buildWeeklyExecutionSchedule,
  resolveThreeLayerArchitecture,
} from '../trainingEngine/periodizationEngine';
import { computeDomainProgressionAdvice } from './progressiveOverloadEngine';
import {
  buildDisciplineStarterRoutine,
  buildRoutinesFromPresetProgram,
  filterPresetPrograms,
  PRESET_TRAINING_PROGRAMS,
} from './disciplineEngine';
import {
  buildUnifiedExercisePickerList,
  convertCustomExerciseToEngineEntry,
} from './routineBuilderUtils';
import { rankCommunityFeed } from './socialFeedRanking';
import { verifyChallengeProgressFromLogs } from '../services/socialCommunityService';
import type {
  AttendanceLog,
  CommunityPost,
  CustomExerciseRecord,
  LiftLog,
} from '../types';
import type {
  InitialCapacityAssessment,
  PrerequisiteCheckResult,
} from '../trainingEngine/types';
import type { VolumeIntensityPrescription } from '../trainingEngine/volumeIntensityEngine';

const BASE_ASSESSMENT: InitialCapacityAssessment = {
  selfReportedLevel: 'intermediate',
  yearsTraining: 2,
  maxStrictPullUps: 10,
  maxStrictPushUps: 30,
  maxStrictDips: 15,
  lSitHoldSeconds: 20,
  hollowBodySeconds: 45,
  plancheLeanSeconds: 25,
  tuckPlancheSeconds: 15,
  advTuckPlancheSeconds: 0,
  straddlePlancheSeconds: 0,
  tuckFrontLeverSeconds: 15,
  advTuckFrontLeverSeconds: 0,
  straddleFrontLeverSeconds: 0,
  wallHandstandSeconds: 40,
  freestandingHandstandSeconds: 0,
  ringSupportHoldSeconds: 30,
  weightedPullUpMaxAddedKg: 10,
  weightedDipMaxAddedKg: 15,
  wristComfortScore: 4,
  shoulderFlexionScore: 4,
  pikeCompressionScore: 4,
  fatigueStatus: 'normal',
  limitations: [],
  priorityMuscles: ['Pecho', 'Espalda'],
};

const BASE_PREREQ: PrerequisiteCheckResult = {
  allowedTargetSkill: true,
  assignedPhaseLabel: 'Acumulación técnica',
  missingPrerequisites: [],
  anatomicalGuidance: [],
};

const BASE_VOLUME: VolumeIntensityPrescription = {
  weeklySetsPerMuscle: { Pecho: 12, Espalda: 14, Piernas: 12 },
  primarySetsPerExercise: 4,
  accessorySetsPerExercise: 3,
  primaryRepRange: '6-10',
  accessoryRepRange: '10-14',
  primaryRestSeconds: 150,
  accessoryRestSeconds: 90,
  targetRpe: 8,
  targetRir: 2,
  isometricHoldSeconds: 15,
  loadPercentageNote: '75-82% 1RM',
  deloadApplied: false,
  intensificationRecommendation: {
    protocol: 'none',
    label: 'Series tradicionales',
    allowed: false,
    maxWeeklyAcceleratedSets: 0,
    applicableTo: 'none',
    safetyLimitNote: 'Mantener calidad técnica.',
    excludedReasons: [],
  },
};

describe('Alba Evolution — Periodization & 3-Layer Architecture', () => {
  it('separates weekly split, execution methodology, and periodization model across all 4 core models', () => {
    const models = ['block', 'skill_specific', 'weekly_undulating', 'autoregulated'] as const;

    for (const model of models) {
      const plan = buildPeriodizationPlan({
        disciplineId: model === 'skill_specific' ? 'calisthenics' : 'hypertrophy',
        subTrack: model === 'skill_specific' ? 'skills' : undefined,
        objectiveId: model === 'skill_specific' ? 'calisthenics_planche' : 'hypertrophy_general',
        model,
        methodologyId: 'upper_lower',
        methodologyLabel: 'Torso / Pierna',
        level: 'intermediate',
        daysPerWeek: 4,
        assessment: BASE_ASSESSMENT,
        prerequisiteCheck: BASE_PREREQ,
        volumePrescription: BASE_VOLUME,
      });

      expect(plan.model).toBe(model);
      expect(plan.threeLayers).toBeDefined();
      expect(plan.threeLayers?.weeklySplit.label).toBe('Torso / Pierna');
      expect(plan.threeLayers?.executionMethodology.id).toBeTruthy();
      expect(plan.threeLayers?.periodizationModel.id).toBe(model);
      expect(plan.weeklySchedule).toBeDefined();
      expect(plan.weeklySchedule?.length).toBe(plan.durationWeeks);
      expect(plan.weeklySchedule?.some((w) => w.isDeload)).toBe(true);
    }
  });

  it('produces an immediate 1-week active deload schedule when athlete is fatigued', () => {
    const schedule = buildWeeklyExecutionSchedule({
      model: 'block',
      durationWeeks: 6,
      initialPhase: 'descarga',
      baseTargetRir: 2,
      disciplineId: 'strength',
    });

    expect(schedule).toHaveLength(1);
    expect(schedule[0].isDeload).toBe(true);
    expect(schedule[0].volumeMultiplier).toBeLessThan(0.7);
  });

  it('resolves distinct execution methodology for calisthenics vs strength', () => {
    const cal = resolveThreeLayerArchitecture({
      disciplineId: 'calisthenics',
      daysPerWeek: 4,
      model: 'skill_specific',
    });
    const str = resolveThreeLayerArchitecture({
      disciplineId: 'strength',
      daysPerWeek: 4,
      model: 'block',
    });

    expect(cal.executionMethodology.id).not.toBe(str.executionMethodology.id);
    expect(cal.periodizationModel.id).toBe('skill_specific');
    expect(str.periodizationModel.id).toBe('block');
  });
});

describe('Alba Evolution — Domain-Specific Progressive Overload (Zero Fabricated Loads)', () => {
  it('refuses to fabricate loads when no history exists (dataProvenance: unknown)', () => {
    const advice = computeDomainProgressionAdvice({
      exerciseName: 'Press de banca plano con barra',
      muscleGroup: 'Pecho',
      repRange: '6-8',
      loadType: 'external_load',
      liftLogs: [],
    });

    expect(advice.dataProvenance).toBe('unknown');
    expect(advice.status).toBe('baseline_needed');
    expect(advice.suggestedWeightKg).toBeUndefined();
  });

  it('recommends +2.5 kg double progression for compound lift hitting top reps at <= RPE 8.5', () => {
    const logs: LiftLog[] = [
      {
        id: 'l-1',
        userId: 'u1',
        dateKey: '2026-04-01',
        exerciseName: 'Sentadilla trasera con barra',
        muscleGroup: 'Piernas',
        sets: 4,
        reps: 8,
        weightKg: 100,
        rpe: 8,
        createdAt: Date.now(),
      },
    ];

    const advice = computeDomainProgressionAdvice({
      exerciseName: 'Sentadilla trasera con barra',
      muscleGroup: 'Piernas',
      repRange: '6-8',
      loadType: 'external_load',
      liftLogs: logs,
    });

    expect(advice.domain).toBe('strength_hypertrophy');
    expect(advice.dataProvenance).toBe('recorded');
    expect(advice.status).toBe('progress');
    expect(advice.suggestedWeightKg).toBe(102.5);
  });

  it('recommends +2s clean hold progression for isometric skill exercises', () => {
    const logs: LiftLog[] = [
      {
        id: 'l-iso-1',
        userId: 'u1',
        dateKey: '2026-04-02',
        exerciseName: 'Tuck Front Lever isométrico',
        muscleGroup: 'Espalda',
        sets: 4,
        reps: 12,
        weightKg: 0,
        rpe: 8,
        createdAt: Date.now(),
      },
    ];

    const advice = computeDomainProgressionAdvice({
      exerciseName: 'Tuck Front Lever isométrico',
      muscleGroup: 'Espalda',
      repRange: '10-15s',
      loadType: 'isometric',
      holdSeconds: 12,
      liftLogs: logs,
    });

    expect(advice.domain).toBe('isometric_skill');
    expect(advice.status).toBe('progress');
    expect(advice.suggestedRepsOrSeconds).toBe('14s');
  });

  it('detects plateau across >=2 stalled sessions and activates protection on discomfort', () => {
    const stalledLogs: LiftLog[] = [
      {
        id: 'l-p2',
        userId: 'u1',
        dateKey: '2026-04-08',
        exerciseName: 'Press inclinado con mancuernas',
        muscleGroup: 'Pecho',
        sets: 4,
        reps: 9,
        weightKg: 30,
        rpe: 9,
        createdAt: Date.now(),
      },
      {
        id: 'l-p1',
        userId: 'u1',
        dateKey: '2026-04-01',
        exerciseName: 'Press inclinado con mancuernas',
        muscleGroup: 'Pecho',
        sets: 4,
        reps: 9,
        weightKg: 30,
        rpe: 8.5,
        createdAt: Date.now() - 86_400_000 * 7,
      },
    ];

    const plateauAdvice = computeDomainProgressionAdvice({
      exerciseName: 'Press inclinado con mancuernas',
      muscleGroup: 'Pecho',
      repRange: '8-12',
      loadType: 'external_load',
      liftLogs: stalledLogs,
    });

    expect(plateauAdvice.plateauDetected).toBe(true);
    expect(plateauAdvice.status).toBe('consolidate');

    const discomfortAdvice = computeDomainProgressionAdvice({
      exerciseName: 'Press inclinado con mancuernas',
      muscleGroup: 'Pecho',
      repRange: '8-12',
      loadType: 'external_load',
      liftLogs: stalledLogs,
      reportedDiscomfort: true,
    });

    expect(discomfortAdvice.status).toBe('deload_or_protect');
    expect(discomfortAdvice.suggestedWeightKg).toBeUndefined();
  });
});

describe('Alba Evolution — Preset Programs & Unified Exercise Library', () => {
  it('provides filterable editable preset programs and avoids arbitrary hardcoded loads on weighted calisthenics starter', () => {
    expect(PRESET_TRAINING_PROGRAMS.length).toBeGreaterThanOrEqual(4);

    const calPresets = filterPresetPrograms({ discipline: 'calisthenics' });
    expect(calPresets.length).toBeGreaterThanOrEqual(1);

    const built = buildRoutinesFromPresetProgram('u1', calPresets[0]);
    expect(built.length).toBe(calPresets[0].sessions.length);
    expect(built[0].assignedByCoach).toBe(false);
    expect(built[0].exercises.length).toBeGreaterThan(0);

    const weightedStarter = buildDisciplineStarterRoutine(
      'u1',
      'weighted_calisthenics',
      'intermediate'
    );
    for (const ex of weightedStarter.exercises) {
      expect(ex.addedLoadKg || 0).toBe(0);
    }

    const gymnasticsStarter = buildDisciplineStarterRoutine('u1', 'gymnastics', 'intermediate');
    const names = gymnasticsStarter.exercises.map((e) => e.name);
    expect(names.some((n) => n.includes('Skin the cat') && n.includes('Progresión front lever'))).toBe(
      false
    );
    expect(names).toContain('Skin the cat en anillas');
    expect(names).toContain('Tuck Front Lever isométrico');
  });

  it('unifies custom + catalog + engine exercises with honest demo notices and adapts custom exercises for engine', () => {
    const custom: CustomExerciseRecord = {
      id: 'ce-1',
      userId: 'u1',
      name: 'Pseudo Planche Push-Up en anillas',
      muscleGroup: 'Pecho',
      secondaryMuscles: ['Hombros', 'Core'],
      equipment: 'Anillas',
      loadType: 'bodyweight',
      difficulty: 'advanced',
      notes: 'Mantén protracción escapular constante.',
      createdAt: Date.now(),
    };

    const list = buildUnifiedExercisePickerList([custom]);
    const found = list.find((e) => e.id === 'custom-ce-1');
    expect(found).toBeDefined();
    expect(found?.isCustom).toBe(true);
    expect(found?.demoStatus).toBe('not_available');
    expect(found?.demoNotice).toMatch(/no disponible/i);

    const engineEntry = convertCustomExerciseToEngineEntry(custom);
    expect(engineEntry.equipmentRequired).toContain('anillas');
    expect(engineEntry.muscleGroup).toBe('Pecho');
  });
});

describe('Alba Evolution — Alba Social Community Ranking & Verifiable Challenges', () => {
  const now = 1_750_000_000_000;

  const makePost = (overrides: Partial<CommunityPost> & { id: string; authorId: string }): CommunityPost => ({
    authorName: `Atleta ${overrides.authorId}`,
    authorTier: 'promedio',
    audience: 'all_members',
    content: 'Entrenamiento de calistenia y fuerza completado.',
    category: 'entrenamiento',
    isPinned: false,
    likesCount: 3,
    dislikesCount: 0,
    commentsCount: 2,
    createdAt: now - 3_600_000,
    ...overrides,
  });

  it('boosts emerging creators and group co-members while spacing repeated authors', () => {
    const posts: CommunityPost[] = [
      makePost({ id: 'p-repeat-1', authorId: 'authorA', likesCount: 8, commentsCount: 3, createdAt: now - 1000 }),
      makePost({ id: 'p-repeat-2', authorId: 'authorA', likesCount: 8, commentsCount: 3, createdAt: now - 2000 }),
      makePost({ id: 'p-group', authorId: 'authorGroup', likesCount: 4, commentsCount: 2, createdAt: now - 3000 }),
      makePost({ id: 'p-emerging', authorId: 'authorNew', likesCount: 4, commentsCount: 2, createdAt: now - 4000 }),
    ];

    const ranked = rankCommunityFeed({
      posts,
      currentUserId: 'viewer',
      followingSet: new Set(),
      mutualFriendSet: new Set(),
      joinedGroupAuthorIds: new Set(['authorGroup']),
      authorTotalPostsCount: new Map([
        ['authorA', 25],
        ['authorGroup', 10],
        ['authorNew', 2],
      ]),
      enableCreatorDiversity: true,
      nowMs: now,
    });

    // Diversity prevents authorA from taking slots 0 and 1 consecutively
    expect(ranked[0].authorId === 'authorA' && ranked[1].authorId === 'authorA').toBe(false);
    // Both group co-member and emerging creator surface ahead of authorA's second consecutive post
    const secondAIndex = ranked.findIndex((p) => p.id === 'p-repeat-2');
    const groupIndex = ranked.findIndex((p) => p.id === 'p-group');
    const emergingIndex = ranked.findIndex((p) => p.id === 'p-emerging');
    expect(groupIndex).toBeLessThan(secondAIndex);
    expect(emergingIndex).toBeLessThan(secondAIndex);
  });

  it('verifies challenge progress strictly from real logs within the challenge date window', () => {
    const attendanceLogs: AttendanceLog[] = [
      { id: 'a1', userId: 'u1', dateKey: '2026-04-01', routineName: 'Torso A', durationMinutes: 55, feeling: 'optimo', createdAt: now },
      { id: 'a2', userId: 'u1', dateKey: '2026-04-05', routineName: 'Pierna A', durationMinutes: 65, feeling: 'exigente', createdAt: now },
      { id: 'a3', userId: 'u1', dateKey: '2026-03-20', routineName: 'Full Body', durationMinutes: 90, feeling: 'optimo', createdAt: now }, // outside window
    ];
    const liftLogs: LiftLog[] = [
      { id: 'l1', userId: 'u1', dateKey: '2026-04-02', exerciseName: 'Dominadas', muscleGroup: 'Espalda', sets: 4, reps: 8, weightKg: 0, createdAt: now },
      { id: 'l2', userId: 'u1', dateKey: '2026-04-12', exerciseName: 'Fondos', muscleGroup: 'Pecho', sets: 4, reps: 10, weightKg: 0, createdAt: now }, // outside window
    ];

    const sessionsRes = verifyChallengeProgressFromLogs({
      challenge: {
        metricType: 'sessions_count',
        startDateKey: '2026-04-01',
        endDateKey: '2026-04-10',
        targetValue: 2,
      },
      attendanceLogs,
      liftLogs,
    });
    expect(sessionsRes.verifiedProgressValue).toBe(2);
    expect(sessionsRes.completed).toBe(true);

    const minutesRes = verifyChallengeProgressFromLogs({
      challenge: {
        metricType: 'total_minutes',
        startDateKey: '2026-04-01',
        endDateKey: '2026-04-10',
        targetValue: 150,
      },
      attendanceLogs,
      liftLogs,
    });
    expect(minutesRes.verifiedProgressValue).toBe(120);
    expect(minutesRes.completed).toBe(false);

    const liftsRes = verifyChallengeProgressFromLogs({
      challenge: {
        metricType: 'lift_logs_count',
        startDateKey: '2026-04-01',
        endDateKey: '2026-04-10',
        targetValue: 1,
      },
      attendanceLogs,
      liftLogs,
    });
    expect(liftsRes.verifiedProgressValue).toBe(1);
    expect(liftsRes.completed).toBe(true);
  });
});
