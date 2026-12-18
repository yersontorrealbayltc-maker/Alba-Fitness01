// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  ALBA_CHART_ANIMATION,
  ALBA_MOTION_DURATIONS_MS,
  ALBA_REEL_COMPOSITIONS,
  ALBA_SKILL_MAP,
  ALBA_SKILLS_REGISTRY,
  ALBA_UI_AUDIT_CONSTANTS,
  COMPOSITOR_SAFE_PROPERTIES,
  RP_VOLUME_LANDMARKS,
  analyzeNutritionIntake,
  buildFitnessNutritionProtocol,
  buildRpMesocyclePlan,
  buildSkillContextPrompt,
  computeRecapSceneTimeline,
  evaluateMuscleVolumeRP,
  evaluateProfileOptimization,
  evaluateSocialMediaSetup,
  evaluateWeeklyRoutineVolumeRP,
  findMatchingSkills,
  getChartAnimationProps,
  getSkillsByScope,
  interpolateFrame,
  resolveMotionTransition,
  resolveRpMuscleLandmarks,
  runAthleticAssessment,
} from './index';
import { ProfileSkillsOptimizationCard } from '../components/ProfileSkillsOptimizationCard';
import type { AttendanceLog, UserProfile, WorkoutRoutine } from '../types';

const EXPECTED_ALL_SKILLS = [
  'find-skills',
  'profile-optimization',
  'nutrition-analyzer',
  'rp-training',
  'assessment',
  'fitness-nutrition',
  'frontend-design',
  'web-design-guidelines',
  'ui-sdk',
  'chart-animation',
  'motion-design',
  'animation-principles',
  'remotion-best-practices',
  'ai-sdk',
  'social-media-setup',
] as const;

const EXPECTED_FITNESS_SKILLS = [
  'profile-optimization',
  'nutrition-analyzer',
  'rp-training',
  'assessment',
  'fitness-nutrition',
  'frontend-design',
  'web-design-guidelines',
  'ui-sdk',
  'chart-animation',
  'motion-design',
  'animation-principles',
  'remotion-best-practices',
  'ai-sdk',
] as const;

const EXPECTED_SOCIAL_SKILLS = [
  'social-media-setup',
  'profile-optimization',
  'frontend-design',
  'web-design-guidelines',
  'ui-sdk',
  'motion-design',
  'animation-principles',
  'remotion-best-practices',
] as const;

describe('Alba Project Skills Registry & SKILL.md Integrity', () => {
  it('registers all 15 unique requested skills across Principal, Alba Fitness, and Alba Social', () => {
    const ids = ALBA_SKILLS_REGISTRY.map((s) => s.id);
    expect(ids).toHaveLength(15);
    for (const expectedId of EXPECTED_ALL_SKILLS) {
      expect(ALBA_SKILL_MAP[expectedId]).toBeDefined();
    }

    const principalIds = getSkillsByScope('principal').map((s) => s.id);
    expect(principalIds).toEqual(['find-skills']);

    const fitnessIds = getSkillsByScope('alba-fitness').map((s) => s.id);
    for (const id of EXPECTED_FITNESS_SKILLS) {
      expect(fitnessIds).toContain(id);
    }

    const socialIds = getSkillsByScope('alba-social').map((s) => s.id);
    for (const id of EXPECTED_SOCIAL_SKILLS) {
      expect(socialIds).toContain(id);
    }
  });

  it('has a valid SKILL.md file with YAML frontmatter on disk for every registered skill', () => {
    const repoRoot = process.cwd();
    for (const skill of ALBA_SKILLS_REGISTRY) {
      const fullPath = path.resolve(repoRoot, skill.skillFilePath);
      expect(fs.existsSync(fullPath), `Missing ${skill.skillFilePath}`).toBe(true);
      const raw = fs.readFileSync(fullPath, 'utf8');
      expect(raw.startsWith('---'), `${skill.skillFilePath} missing YAML frontmatter`).toBe(true);
      expect(raw).toMatch(new RegExp(`^name:\\s*["']?${skill.id}["']?\\s*$`, 'm'));
      expect(raw).toMatch(/^description:\s*\S+/m);
    }
  });

  it('routes queries accurately via find-skills and builds compact AI context prompts', () => {
    const rpMatches = findMatchingSkills('Quiero ajustar mi volumen MEV y MRV en un mesociclo RP');
    expect(rpMatches[0]?.skill.id).toBe('rp-training');

    const nutritionMatches = findMatchingSkills('Analiza mis macros, proteina y fibra diaria');
    expect(nutritionMatches[0]?.skill.id).toBe('nutrition-analyzer');

    const socialMatches = findMatchingSkills('Configurar mi perfil de creador y highlights en Alba Social', {
      scope: 'alba-social',
    });
    expect(socialMatches.some((m) => m.skill.id === 'social-media-setup')).toBe(true);

    const chartMatches = findMatchingSkills('Animacion fluida de graficas Recharts de progreso');
    expect(chartMatches[0]?.skill.id).toBe('chart-animation');

    const remotionMatches = findMatchingSkills('Crear reel 9:16 determinista en remotion a 30 fps');
    expect(remotionMatches[0]?.skill.id).toBe('remotion-best-practices');

    const prompt = buildSkillContextPrompt('Necesito optimizar mi mesociclo RP y mi nutricion peri-entreno');
    expect(prompt).toContain('rp-training');
    expect(prompt).toContain('Skills activas de Alba');
  });
});

describe('RP Training Skill (MV / MEV / MAV / MRV & Mesocycle)', () => {
  it('resolves Spanish and English muscle names and evaluates volume zones accurately', () => {
    expect(RP_VOLUME_LANDMARKS.length).toBeGreaterThanOrEqual(10);
    expect(resolveRpMuscleLandmarks('Pecho')?.muscleKey).toBe('chest');
    expect(resolveRpMuscleLandmarks('cuadriceps')?.muscleKey).toBe('quads');

    const low = evaluateMuscleVolumeRP('pecho', 2, 'intermediate');
    expect(low.zone).toBe('below_mv');
    expect(low.deloadSuggested).toBe(false);

    const optimal = evaluateMuscleVolumeRP('pecho', 14, 'intermediate');
    expect(optimal.zone).toBe('mev_to_mav');
    expect(optimal.deloadSuggested).toBe(false);

    const excessive = evaluateMuscleVolumeRP('pecho', 28, 'intermediate');
    expect(excessive.zone).toBe('above_mrv');
    expect(excessive.deloadSuggested).toBe(true);
    expect(excessive.recommendedSetDelta).toBeLessThan(0);
  });

  it('builds a progressive RP mesocycle ending with a 50% deload week and audits routines', () => {
    const plan = buildRpMesocyclePlan(4, 'intermediate');
    expect(plan).toHaveLength(5);
    expect(plan[0].phase).toBe('acumulacion');
    expect(plan[3].phase).toBe('pico');
    expect(plan[4].phase).toBe('descarga');
    expect(plan[4].volumeMultiplier).toBe(0.5);

    const evaluated = evaluateWeeklyRoutineVolumeRP(
      [
        {
          scheduledDays: ['Lunes', 'Jueves'],
          exercises: [
            { muscleGroup: 'Pecho', sets: 6 },
            { muscleGroup: 'Espalda', sets: 7 },
          ],
        },
      ],
      'intermediate'
    );
    expect(evaluated).toHaveLength(2);
    expect(evaluated[0].muscleKey).toBe('back');
    expect(evaluated[0].weeklySets).toBe(14);
    expect(evaluated[1].muscleKey).toBe('chest');
    expect(evaluated[1].weeklySets).toBe(12);
  });
});

describe('Nutrition Analyzer & Fitness-Nutrition Skills', () => {
  it('detects macro math discrepancies (4P+4C+9G), protein gaps, and low fat intake', () => {
    const report = analyzeNutritionIntake({
      weightKg: 80,
      goal: 'fat_loss',
      targetCalories: 2200,
      actualCalories: 2200,
      proteinGrams: 95,
      carbsGrams: 180,
      fatGrams: 30,
      fiberGrams: 14,
      waterLiters: 1.5,
    });

    expect(report.isMacroMathPlausible).toBe(false);
    expect(report.estimatedMacroCalories).toBe(95 * 4 + 180 * 4 + 30 * 9);
    expect(report.status).toBe('atencion');
    expect(report.findingsEs.length).toBeGreaterThanOrEqual(3);
    expect(report.actionsEs.length).toBeGreaterThanOrEqual(3);

    const cleanReport = analyzeNutritionIntake({
      weightKg: 75,
      goal: 'hypertrophy',
      targetCalories: 2700,
      actualCalories: 2680,
      proteinGrams: 150,
      carbsGrams: 350,
      fatGrams: 75,
      fiberGrams: 38,
      waterLiters: 3.2,
    });
    expect(cleanReport.isMacroMathPlausible).toBe(true);
    expect(cleanReport.status).toBe('optimo');
    expect(cleanReport.score).toBeGreaterThanOrEqual(80);
  });

  it('syncs training phases with calorie targets and restores maintenance on deload weeks', () => {
    const bulk = buildFitnessNutritionProtocol({
      weightKg: 75,
      goal: 'hypertrophy',
      trainingDaysPerWeek: 4,
      maintenanceCalories: 2500,
    });
    expect(bulk.targetCalories).toBeGreaterThan(2500);
    expect(bulk.proteinGrams).toBeGreaterThanOrEqual(120);

    const deload = buildFitnessNutritionProtocol({
      weightKg: 75,
      goal: 'fat_loss',
      trainingDaysPerWeek: 4,
      maintenanceCalories: 2500,
      isDeloadWeek: true,
    });
    expect(deload.targetCalories).toBe(2500);
    expect(deload.calorieAdjustmentPct).toBe(0);
    expect(deload.phaseLabelEs.toLowerCase()).toContain('descarga');
  });
});

describe('Athletic Assessment, Profile Optimization & Social Media Setup Skills', () => {
  it('evaluates readiness, safety flags, profile completeness, and Alba Social readiness', () => {
    const assessment = runAthleticAssessment({
      level: 'intermediate',
      goal: 'hypertrophy',
      weeklyTargetDays: 4,
      actualSessionsLast7Days: 4,
      sleepHoursAvg: 7.5,
      fatigueLevel1To10: 3,
      hasAnthropometrics: true,
      injuryOrPainNotes: 'Molestia leve en hombro derecho',
    });
    expect(assessment.readinessState).toBe('optimal');
    expect(assessment.adherencePct).toBe(100);
    expect(assessment.safetyFlagsEs.length).toBeGreaterThan(0);

    const incompleteProfile = evaluateProfileOptimization({
      displayName: 'Alex',
      username: 'a',
      bio: '',
    });
    expect(incompleteProfile.score).toBeLessThan(60);
    expect(incompleteProfile.nextActionsEs.length).toBeGreaterThan(0);

    const completeSocial = evaluateSocialMediaSetup({
      username: 'alex_fit',
      bio: 'Hipertrofia RP y fuerza progresiva en Alba Fitness',
      photoUrl: 'https://example.com/avatar.jpg',
      coverUrl: 'https://example.com/cover.jpg',
      postsCount: 6,
      highlightsCount: 3,
      followersCount: 18,
      hasNotificationsEnabled: true,
    });
    expect(completeSocial.readinessScore).toBe(100);
    expect(completeSocial.stageEs).toBe('Listo para crecer');
  });
});

describe('Motion Design, Animation Principles, Chart Animation, UI SDK & Remotion Skills', () => {
  it('enforces routine motion <= 200ms, GPU-only properties, and reduced-motion fallbacks', () => {
    expect(ALBA_MOTION_DURATIONS_MS.press).toBeLessThanOrEqual(100);
    expect(ALBA_MOTION_DURATIONS_MS.micro).toBeLessThanOrEqual(
      ALBA_UI_AUDIT_CONSTANTS.routineFeedbackBudgetMs
    );
    expect(ALBA_MOTION_DURATIONS_MS.panel).toBeLessThanOrEqual(
      ALBA_UI_AUDIT_CONSTANTS.routineFeedbackBudgetMs
    );
    expect(COMPOSITOR_SAFE_PROPERTIES).toEqual(['transform', 'opacity', 'filter']);

    const normal = resolveMotionTransition('micro', false);
    const reduced = resolveMotionTransition('micro', true);
    expect(normal.duration).toBeCloseTo(0.15, 2);
    expect(reduced.duration).toBeLessThanOrEqual(0.01);

    const chartNormal = getChartAnimationProps(false);
    const chartReduced = getChartAnimationProps(true);
    expect(chartNormal.isAnimationActive).toBe(true);
    expect(chartNormal.animationDuration).toBe(ALBA_CHART_ANIMATION.durationMs);
    expect(chartReduced.isAnimationActive).toBe(false);
    expect(chartReduced.animationDuration).toBe(0);
  });

  it('provides deterministic Remotion reel specs, clamped frame interpolation, and 3-beat timelines', () => {
    expect(ALBA_REEL_COMPOSITIONS.story_reel_9_16.width).toBe(1080);
    expect(ALBA_REEL_COMPOSITIONS.story_reel_9_16.height).toBe(1920);
    expect(interpolateFrame(15, [0, 30], [0, 100])).toBe(50);
    expect(interpolateFrame(60, [0, 30], [0, 100])).toBe(100);
    expect(interpolateFrame(-10, [0, 30], [0, 100])).toBe(0);

    const timeline = computeRecapSceneTimeline(30, 6);
    expect(timeline.fps).toBe(30);
    expect(timeline.durationInFrames).toBe(180);
    expect(timeline.beats).toHaveLength(3);
    const sumFrames = timeline.beats.reduce((acc, b) => acc + b.durationInFrames, 0);
    expect(sumFrames).toBe(180);
  });
});

describe('ProfileSkillsOptimizationCard UI integration', () => {
  it('renders profile, Alba Social, and RP/Nutrition tabs and invokes profile edit CTA', () => {
    const onEditProfile = vi.fn();
    const mockProfile: UserProfile = {
      uid: 'user-1',
      displayName: 'María López',
      username: 'marialopez',
      bio: '',
      goal: 'hypertrophy',
      level: 'intermediate',
      weeklyTargetDays: 4,
      inactivityThresholdDays: 3,
      notificationsEnabled: true,
      reminderHour: '18:00',
      lastAttendanceDate: new Date().toISOString().slice(0, 10),
      heightCm: 168,
      age: 27,
      sex: 'female',
    };
    const mockLogs: AttendanceLog[] = [
      {
        id: 'log-1',
        userId: 'user-1',
        dateKey: new Date().toISOString().slice(0, 10),
        routineName: 'Torso A',
        durationMinutes: 55,
        createdAt: Date.now(),
      },
    ];
    const mockRoutines: WorkoutRoutine[] = [
      {
        id: 'rt-1',
        userId: 'user-1',
        title: 'Torso A',
        focus: 'hypertrophy',
        scheduledDays: ['Lunes', 'Jueves'],
        estimatedMinutes: 55,
        assignedByCoach: false,
        exercises: [
          {
            id: 'ex-1',
            name: 'Press banca',
            muscleGroup: 'Pecho',
            sets: 6,
            reps: '8-10',
            weightKg: 60,
            restSeconds: 120,
          },
        ],
      },
    ];

    render(
      <ProfileSkillsOptimizationCard
        profile={mockProfile}
        logs={mockLogs}
        routines={mockRoutines}
        postsCount={2}
        highlightsCount={1}
        followersCount={10}
        latestWeightKg={64}
        streakDays={5}
        onEditProfile={onEditProfile}
      />
    );

    const toggle = screen.getByRole('button', {
      name: /Diagnóstico de Perfil, Fitness y Alba Social/i,
    });
    fireEvent.click(toggle);

    const editBtn = screen.getByRole('button', { name: /Completar perfil ahora/i });
    fireEvent.click(editBtn);
    expect(onEditProfile).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('tab', { name: 'Alba Social' }));
    expect(screen.getByText(/Alba Social ·/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'RP y Nutrición' }));
    expect(screen.getByText(/Volumen semanal RP/i)).toBeTruthy();
    expect(screen.getByText(/Sincronía Fitness-Nutrición/i)).toBeTruthy();
  });

  it('audits all 15 .agents/skills/*/SKILL.md files for zero duplicates and zero broken repository file references', () => {
    const skillsDir = path.resolve(process.cwd(), '.agents/skills');
    const dirs = fs.readdirSync(skillsDir).sort();
    expect(dirs).toHaveLength(15);

    const seenNames = new Set<string>();
    const brokenPaths: string[] = [];

    for (const dir of dirs) {
      const filePath = path.join(skillsDir, dir, 'SKILL.md');
      expect(fs.existsSync(filePath), `Falta SKILL.md en ${dir}`).toBe(true);
      const content = fs.readFileSync(filePath, 'utf8');
      const fm = content.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
      const rawName = fm.match(/^name:\s*(.+)$/m)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? '';
      expect(rawName).toBe(dir);
      expect(seenNames.has(rawName), `Nombre duplicado: ${rawName}`).toBe(false);
      seenNames.add(rawName);
      expect(ALBA_SKILL_MAP[rawName as keyof typeof ALBA_SKILL_MAP]).toBeDefined();

      const referencedPaths =
        content.match(/`([a-zA-Z0-9_./-]+\.(?:ts|tsx|js|jsx|json|md|css|glb|rules|html))`/g) || [];
      for (const token of referencedPaths) {
        const rel = token.slice(1, -1).replace(/^\//, '');
        if (rel.includes('*') || !rel.includes('/')) continue;
        if (!fs.existsSync(path.resolve(process.cwd(), rel))) {
          brokenPaths.push(`${dir}/SKILL.md -> ${rel}`);
        }
      }
    }

    expect(brokenPaths).toEqual([]);
  });
});
