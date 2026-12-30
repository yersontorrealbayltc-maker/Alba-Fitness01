import { ADMIN_EMAIL, type ExerciseItem, type RoutineFocus } from '../../types.js';
import type {
  GeneratedSessionBlueprint,
  GeneratedTrainingProgram,
  ProgramGenerationRequest,
  WeeklyBlockPhase,
  WeeklyExecutionBlock,
} from '../types.js';
import {
  generatePilotGym4WeekBlock,
  type PilotGym4WeekBlock,
  type PilotGymGoalId,
  type PilotGymPlanRequest,
  type PilotGymWeeklyPlan,
} from './pilotGymGeneral.js';

export const OWNER_PILOT_GYM_STORAGE_KEY = 'alba_owner_pilot_gym_enabled';

export function readOwnerPilotGymFlag(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.localStorage.getItem(OWNER_PILOT_GYM_STORAGE_KEY) === 'true'
    );
  } catch {
    return false;
  }
}

export function isOwnerPilotGymActiveForEmail(userEmail?: string | null): boolean {
  const cleanEmail = (userEmail || '').trim().toLowerCase();
  if (!cleanEmail || cleanEmail !== ADMIN_EMAIL.toLowerCase()) return false;
  return readOwnerPilotGymFlag();
}

export function isOwnerPilotGymActive(ownerOrEmail?: boolean | string | null): boolean {
  if (typeof ownerOrEmail === 'boolean') {
    return ownerOrEmail && readOwnerPilotGymFlag();
  }
  return isOwnerPilotGymActiveForEmail(ownerOrEmail);
}

export interface OwnerPilotGymGenerationResult {
  program: GeneratedTrainingProgram;
  block: PilotGym4WeekBlock;
}

const DAY_INDEX_TO_SHORT_ID: Record<number, string> = {
  0: 'lun',
  1: 'mar',
  2: 'mie',
  3: 'jue',
  4: 'vie',
  5: 'sab',
  6: 'dom',
};

const WEEK_PHASE_MAP: Record<1 | 2 | 3 | 4, WeeklyBlockPhase> = {
  1: 'acumulacion',
  2: 'acumulacion',
  3: 'intensificacion',
  4: 'descarga',
};

function parseFirstNumber(text: string): number | undefined {
  const match = text.match(/\d+/);
  return match ? Number(match[0]) : undefined;
}

function countWeekSets(week: PilotGymWeeklyPlan): number {
  return week.sessions.reduce(
    (sum, s) => sum + s.exercises.reduce((acc, ex) => acc + ex.sets, 0),
    0
  );
}

function resolvePilotGoalIds(req: ProgramGenerationRequest): PilotGymGoalId[] {
  const goals = new Set<PilotGymGoalId>();
  const allObjIds = [req.objectiveId, ...(req.secondaryObjectiveIds || [])].map((id) =>
    (id || '').toLowerCase()
  );

  if (
    req.disciplineId === 'strength' ||
    allObjIds.some((id) => id.startsWith('str_') || id.includes('powerbuilding'))
  ) {
    goals.add('gym_general_base_strength');
  }
  if (
    req.disciplineId === 'hypertrophy' ||
    allObjIds.some((id) => id.startsWith('hyp_'))
  ) {
    goals.add('gym_general_hypertrophy');
  }
  if (goals.size === 0) {
    goals.add('gym_general_hypertrophy');
  }
  return Array.from(goals);
}

/**
 * Generates a Gym General 4-week pilot program ONLY when:
 * 1. The user is the gym owner (isAdmin / ADMIN_EMAIL),
 * 2. The owner pilot toggle is explicitly enabled in localStorage, and
 * 3. The requested discipline is general gym ('hypertrophy' or 'strength').
 *
 * Returns null in all other cases so regular users and disabled-toggle flows
 * continue using the existing engine without any change.
 */
export function tryGenerateOwnerPilotGymProgram(
  req: ProgramGenerationRequest,
  ownerOrEmail?: boolean | string | null
): OwnerPilotGymGenerationResult | null {
  if (!isOwnerPilotGymActive(ownerOrEmail)) return null;
  if (req.disciplineId !== 'hypertrophy' && req.disciplineId !== 'strength') return null;

  const clampedDays: 3 | 4 | 5 =
    req.daysPerWeek <= 3 ? 3 : req.daysPerWeek === 4 ? 4 : 5;
  const sessionMinutes = Math.max(35, Math.min(90, req.sessionDurationMin || 55));
  const goalIds = resolvePilotGoalIds(req);

  const pilotReq: PilotGymPlanRequest = {
    level: req.assessment?.selfReportedLevel || 'intermediate',
    daysPerWeek: clampedDays,
    sessionMinutes,
    goalIds,
    limitations: req.assessment?.limitations || [],
    equipment: req.equipment?.length ? req.equipment : ['gym', 'home_dumbbells', 'bodyweight'],
  };

  const block = generatePilotGym4WeekBlock(pilotReq);
  const week1 = block.weeks[0];
  const w1TotalSets = Math.max(1, countWeekSets(week1));
  const nowIso = new Date().toISOString();
  const programId = `pilot-gym-${Date.now()}`;
  const routineFocus: RoutineFocus = req.disciplineId === 'strength' ? 'strength' : 'hypertrophy';

  const weeklySchedule: WeeklyExecutionBlock[] = block.weeks.map((wk) => {
    const wkSets = countWeekSets(wk);
    const mult = Number((wkSets / w1TotalSets).toFixed(2));
    const rirSample = wk.sessions[0]?.exercises[0]?.targetRir || '2';
    return {
      weekNumber: wk.weekNumber,
      phase: WEEK_PHASE_MAP[wk.weekNumber],
      phaseLabel: wk.weekPhaseLabel,
      volumeMultiplier: mult,
      targetRpeRange: wk.weekNumber === 4 ? '5-6' : '7-8.5',
      targetRirRange: rirSample,
      focusNote:
        wk.weekNumber === 4
          ? `Descarga real (${wkSets} series totales, ~40% menos volumen que Semana 1).`
          : `${wkSets} series totales · máx. ${Math.max(
              ...wk.sessions.map((s) => s.estimatedMinutes)
            )} min/sesión.`,
      isDeload: wk.weekNumber === 4,
    };
  });

  const sessions: GeneratedSessionBlueprint[] = block.weeks.flatMap((week) =>
    week.sessions.map((session, idx) => {
      const dayCode = DAY_INDEX_TO_SHORT_ID[session.dayIndex] || 'lun';
      const routinePhase =
        week.weekNumber === 4
          ? 'descarga'
          : week.weekNumber === 3
            ? 'intensificacion'
            : 'acumulacion';
      const exercises: ExerciseItem[] = session.exercises.map((ex, exIdx) => {
        const rirNum = parseFirstNumber(ex.targetRir);
        const noteParts = [
          `RIR ${ex.targetRir}`,
          ex.progressionCue,
          ex.note,
          ex.inSessionPainPrompt,
        ].filter(Boolean);

        return {
          id: `${session.id}-ex-${exIdx + 1}-${ex.exerciseId}`,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          sets: ex.sets,
          reps: ex.reps,
          weightKg: 0,
          restSeconds: ex.restSeconds,
          ...(rirNum !== undefined ? { targetRir: rirNum } : {}),
          tempoOrNotes: noteParts.join(' · '),
          targetCapability:
            ex.role === 'strength_primary'
              ? 'Fuerza básica (descanso protegido)'
              : ex.role === 'hypertrophy_compound'
                ? 'Hipertrofia compuesta'
                : 'Accesorio / estabilidad',
        };
      });

      return {
        routine: {
          id: `${programId}-w${week.weekNumber}-s${idx + 1}`,
          userId: req.userId,
          title: `[Piloto · S${week.weekNumber}] ${session.title}`,
          focus: routineFocus,
          discipline: req.disciplineId,
          phaseLabel: routinePhase,
          level: pilotReq.level,
          methodologyId: 'pilot_gym_general',
          notes: [
            `Piloto · ${week.weekPhaseLabel}`,
            week.muscleBalanceSummary,
            week.professionalReferralNotice,
          ]
            .filter(Boolean)
            .join(' | '),
          scheduledDays: [dayCode],
          estimatedMinutes: session.estimatedMinutes,
          exercises,
          assignedByCoach: false,
          programId,
          sessionRole: `pilot_w${week.weekNumber}_d${idx + 1}`,
          sessionPurpose: `Piloto · Semana ${week.weekNumber} · ${session.dayLabel} (${session.warmupMinutes} min calent.)`,
        },
        dayRole: `pilot_w${week.weekNumber}_d${idx + 1}`,
        dayRoleLabel: `Sem ${week.weekNumber} · ${session.dayLabel}`,
        sessionPurpose: `Piloto · ${week.weekPhaseLabel} · ${session.estimatedMinutes} min reales`,
        fatigueCategory: session.exercises.some((e) => e.role === 'strength_primary')
          ? 'alta'
          : 'media',
        exerciseRationales: session.exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          exerciseName: ex.name,
          targetCapability:
            ex.role === 'strength_primary'
              ? 'Fuerza principal'
              : ex.role === 'hypertrophy_compound'
                ? 'Volumen compuesto'
                : 'Accesorio',
          selectionReason: ex.note || ex.progressionCue,
          substituteFamily: ex.muscleGroup,
        })),
      };
    })
  );

  const baseTitle = req.programTitle?.trim() || block.splitName;
  const title = baseTitle.toLowerCase().includes('piloto')
    ? baseTitle
    : `Piloto · ${baseTitle}`;

  const program: GeneratedTrainingProgram = {
    programId,
    title,
    disciplineId: req.disciplineId,
    objectiveId: req.objectiveId,
    objectiveLabel: goalIds.includes('gym_general_base_strength')
      ? goalIds.includes('gym_general_hypertrophy')
        ? 'Piloto · Fuerza + Músculo (4 semanas)'
        : 'Piloto · Fuerza base (4 semanas)'
      : 'Piloto · Ganancia muscular (4 semanas)',
    methodologyId: 'pilot_gym_general',
    methodologyLabel: `Piloto · ${block.splitName}`,
    capacityEvaluation: {
      evaluatedLevel: pilotReq.level,
      confidenceNote: 'Motor Piloto Gym General (solo dueño).',
      score: pilotReq.level === 'advanced' ? 85 : pilotReq.level === 'intermediate' ? 60 : 35,
      downgradedFromSelfReport: false,
      reasons: [
        `Bloque Piloto de 4 semanas (${clampedDays} días/semana, ≤ ${sessionMinutes} min reales por sesión).`,
        week1.muscleBalanceSummary,
      ],
    },
    prerequisiteCheck: {
      allowedTargetSkill: true,
      assignedPhaseLabel: `Piloto · ${week1.weekPhaseLabel}`,
      missingPrerequisites: [],
      anatomicalGuidance: week1.professionalReferralNotice
        ? [week1.professionalReferralNotice]
        : [],
    },
    periodization: {
      model: 'linear',
      modelLabel: 'Piloto · Bloque 4 semanas (3 carga + 1 descarga ~40%)',
      macrocycleLabel: 'Piloto Gym General',
      mesocyclePhase: 'acumulacion',
      microcycleStructure: `${clampedDays} días/semana · ${block.splitName}`,
      blockGoal: week1.muscleBalanceSummary,
      durationWeeks: 4,
      priorityCapacities: goalIds,
      intensityDistribution: 'RIR 1–3 en semanas 1–3; RIR 3–4 en Semana 4 (descarga).',
      volumeDistribution: 'Equilibrio por grupo muscular respetando tiempo real y descansos S/B/D.',
      plannedProgression:
        'Sube carga solo al completar reps objetivo con el RIR previsto y sin dolor; con poco sueño, mantén.',
      deloadCriteria: 'Semana 4 fija con reducción real de ~40% de series respecto a Semana 1.',
      evaluationCriteria: 'Completar repeticiones objetivo con técnica limpia y dolor 0/10.',
      advancementOrModificationConditions:
        'Si aparece dolor >3/10 o persiste, detén el ejercicio y consulta con un profesional.',
      weeklyMuscleVolumeTarget: week1.weeklySetsByMuscle,
      weeklySchedule,
      threeLayers: {
        weeklySplit: {
          id: 'pilot_split',
          label: block.splitName,
          description: `${clampedDays} sesiones semanales reales ≤ ${sessionMinutes} min.`,
        },
        executionMethodology: {
          id: 'pilot_gym_general',
          label: 'Piloto · Motor Gym General',
          description: 'Descansos protegidos en básicos y progresión condicionada a RIR, dolor y sueño.',
        },
        periodizationModel: {
          id: 'linear',
          label: 'Bloque Piloto 4 semanas',
          description: 'Base → Acumulación → Intensificación → Descarga (~40%).',
        },
      },
    },
    validationIssues: [],
    blocked: false,
    sessions,
    deterministicExplanation: `Piloto · Motor Gym General (4 semanas). ${week1.muscleBalanceSummary}`,
    evidenceUsed: [],
    safetyDisclaimer:
      week1.professionalReferralNotice ||
      'Programa Piloto de orientación deportiva. Detén cualquier ejercicio ante dolor agudo y consulta con un profesional de salud.',
    versions: [
      {
        version: 1,
        createdAtIso: nowIso,
        reason: 'Generación Piloto Gym General (solo dueño)',
        changesSummary: `4 semanas · ${block.splitName}`,
        daysPerWeek: clampedDays,
        phase: 'acumulacion',
        sessionsCount: sessions.length,
      },
    ],
  };

  return { program, block };
}
