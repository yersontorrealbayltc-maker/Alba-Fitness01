import { auth } from '../firebase';
import { createAiPerfTracker } from '../utils/perf';
import type { GeneratedTrainingProgram } from './types';

export interface TrainingAiExplanationResult {
  explanation: string;
  usedLiveGemini: boolean;
  modelUsed: string;
  honestStatusNote: string;
}

export function buildDeterministicTrainingExplanation(
  program: GeneratedTrainingProgram
): string {
  const lines: string[] = [
    program.deterministicExplanation,
    `Objetivo de bloque: ${program.periodization.blockGoal}`,
    `Criterio de progresión: ${program.periodization.plannedProgression}`,
    `Criterio de descarga: ${program.periodization.deloadCriteria}`,
  ];
  if (program.evidenceUsed.length > 0) {
    lines.push(
      `Base científica / técnica: ${program.evidenceUsed
        .map((e) => `${e.authors} (${e.year}) [${e.confidenceLevel.replace(/_/g, ' ')}]`)
        .join(' · ')}.`
    );
  }
  lines.push(program.safetyDisclaimer);
  return lines.join('\n\n');
}

export async function requestTrainingProgramExplanation(
  program: GeneratedTrainingProgram
): Promise<TrainingAiExplanationResult> {
  const deterministic = buildDeterministicTrainingExplanation(program);
  const user = auth.currentUser;
  if (!user) {
    return {
      explanation: deterministic,
      usedLiveGemini: false,
      modelUsed: 'deterministic_engine',
      honestStatusNote: 'Explicación generada directamente por el motor determinístico local.',
    };
  }

  const perf = createAiPerfTracker('/api/ai/training-explain');
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/ai/training-explain', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        programTitle: program.title,
        disciplineId: program.disciplineId,
        subTrack: program.subTrack || '',
        objectiveLabel: program.objectiveLabel,
        methodologyLabel: program.methodologyLabel,
        evaluatedLevel: program.capacityEvaluation.evaluatedLevel,
        periodization: program.periodization,
        prerequisiteSummary: program.prerequisiteCheck.assignedPhaseLabel,
        missingPrerequisites: program.prerequisiteCheck.missingPrerequisites.slice(0, 5),
        sessions: program.sessions.map((s) => ({
          title: s.routine.title,
          dayRoleLabel: s.dayRoleLabel,
          exercises: s.routine.exercises.map((ex) => `${ex.name} (${ex.sets}x${ex.reps})`),
        })),
        evidenceSummaries: program.evidenceUsed.map((e) => ({
          title: e.title,
          authors: e.authors,
          year: e.year,
          confidenceLevel: e.confidenceLevel,
          limitations: e.limitations,
        })),
      }),
    });

    perf.attachServerTiming(res.headers?.get?.('Server-Timing'));

    const data = (await res.json()) as {
      ok?: boolean;
      explanation?: string;
      modelUsed?: string;
      error?: string;
    };

    if (!res.ok || !data.ok || !data.explanation) {
      perf.finish({ meta: { status: res.status, usedLiveGemini: false } });
      return {
        explanation: deterministic,
        usedLiveGemini: false,
        modelUsed: 'deterministic_engine',
        honestStatusNote:
          data.error ||
          'Servicio Gemini no configurado en el servidor; se muestra la explicación verificada del motor determinístico.',
      };
    }

    perf.markFirstText({ meta: { status: res.status, usedLiveGemini: true } });
    perf.finish({ meta: { status: res.status, usedLiveGemini: true } });
    return {
      explanation: data.explanation,
      usedLiveGemini: true,
      modelUsed: data.modelUsed || 'gemini-4-hydrogen',
      honestStatusNote: 'Explicación redactada sobre los datos exactos del motor determinístico.',
    };
  } catch {
    perf.finish({ meta: { ok: false, error: true } });
    return {
      explanation: deterministic,
      usedLiveGemini: false,
      modelUsed: 'deterministic_engine',
      honestStatusNote: 'Modo sin conexión / servidor no disponible: explicación determinística local.',
    };
  }
}
