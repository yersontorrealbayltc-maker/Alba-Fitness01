import type { FreeFormWorkoutRecord } from '../trainingEngine/freeFormWorkoutParser.js';

const MAX_STORED_FREE_WORKOUTS = 60;

export function getFreeFormWorkoutsStorageKey(uid: string): string {
  return `alba_free_form_workouts_${uid}`;
}

export function readLocalFreeFormWorkouts(uid: string): FreeFormWorkoutRecord[] {
  if (!uid || typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(getFreeFormWorkoutsStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is FreeFormWorkoutRecord =>
          Boolean(item && typeof item === 'object' && item.id && item.dateKey && item.fingerprint)
      )
      .slice(0, MAX_STORED_FREE_WORKOUTS);
  } catch {
    return [];
  }
}

export function saveLocalFreeFormWorkout(
  uid: string,
  record: FreeFormWorkoutRecord
): { saved: boolean; duplicate: boolean; records: FreeFormWorkoutRecord[] } {
  const existing = readLocalFreeFormWorkouts(uid);
  const alreadyExists = existing.some(
    (item) => item.dateKey === record.dateKey && item.fingerprint === record.fingerprint
  );
  if (alreadyExists) {
    return { saved: false, duplicate: true, records: existing };
  }

  const next = [record, ...existing].slice(0, MAX_STORED_FREE_WORKOUTS);
  if (typeof window !== 'undefined' && window.localStorage && uid) {
    try {
      window.localStorage.setItem(getFreeFormWorkoutsStorageKey(uid), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
  return { saved: true, duplicate: false, records: next };
}

export function summarizeRecentFreeFormWorkoutsForContext(
  records: FreeFormWorkoutRecord[],
  limit = 5
): string[] {
  return records.slice(0, limit).map((w) => {
    const muscles = Object.entries(w.loadEstimate.muscleLoad)
      .filter(([, val]) => val >= 1.5)
      .map(([m, val]) => `${m} (~${val} eq)`)
      .join(', ');
    const rpe = w.rpe1To10 ? `RPE ${w.rpe1To10}/10` : 'sin RPE';
    const pain = w.painScore0To10 > 0 ? `, dolor ${w.painScore0To10}/10` : '';
    return `${w.dateKey}: Entrenamiento libre ${w.formatLabel} (${w.durationMinutes} min, ${w.completedRounds} rondas, ${w.totals.totalReps} reps, ${rpe}${pain}${muscles ? `, carga orientativa: ${muscles}` : ''}, sin 1RM/PR).`;
  });
}
