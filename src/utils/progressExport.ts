import {
  AttendanceLog,
  LiftLog,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types.js';
import { DAY_LABELS, FOCUS_LABELS, GOAL_LABELS, LEVEL_LABELS } from './fitnessUtils.js';

export interface ProgressBackupInput {
  profile: UserProfile;
  logs: AttendanceLog[];
  weights: WeightLog[];
  liftLogs: LiftLog[];
  routines: WorkoutRoutine[];
}

function escapeCsvCell(raw: string | number | undefined | null): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  // Neutralize spreadsheet formula prefixes (=, +, -, @, tab, CR)
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

function safeSlug(name: string): string {
  return (
    (name || 'atleta')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'atleta'
  );
}

export function buildProgressJsonBackup(input: ProgressBackupInput): {
  content: string;
  filename: string;
} {
  const payload = {
    app: 'Alba Fitness',
    version: 1,
    exportedAt: new Date().toISOString(),
    athlete: {
      displayName: input.profile.displayName,
      username: input.profile.username || '',
      goal: GOAL_LABELS[input.profile.goal] || input.profile.goal,
      level: LEVEL_LABELS[input.profile.level] || input.profile.level,
      weeklyTargetDays: input.profile.weeklyTargetDays,
      heightCm: input.profile.heightCm || null,
    },
    stats: {
      totalAttendanceSessions: input.logs.length,
      totalWeightEntries: input.weights.length,
      totalLiftAnnotations: input.liftLogs.length,
      totalRoutines: input.routines.length,
    },
    attendanceLogs: input.logs.map((l) => ({
      dateKey: l.dateKey,
      routineName: l.routineName,
      durationMinutes: l.durationMinutes,
      notes: l.notes || '',
    })),
    weightLogs: input.weights.map((w) => ({
      dateKey: w.dateKey,
      weightKg: w.weightKg,
      notes: w.notes || '',
    })),
    liftLogs: input.liftLogs.map((lift) => ({
      dateKey: lift.dateKey,
      exerciseName: lift.exerciseName,
      muscleGroup: lift.muscleGroup,
      weightKg: lift.weightKg,
      sets: lift.sets,
      reps: lift.reps,
      rpe: lift.rpe ?? null,
      notes: lift.notes || '',
    })),
    routines: input.routines.map((r) => ({
      title: r.title,
      focus: r.focus,
      estimatedMinutes: r.estimatedMinutes,
      scheduledDays: r.scheduledDays,
      exercises: r.exercises,
    })),
  };

  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    content: JSON.stringify(payload, null, 2),
    filename: `alba-fitness-respaldo-${safeSlug(input.profile.displayName)}-${dateStamp}.json`,
  };
}

export function buildProgressCsvBackup(input: ProgressBackupInput): {
  content: string;
  filename: string;
} {
  const rows: string[][] = [
    ['Seccion', 'Fecha', 'Titulo o Ejercicio', 'Detalle', 'Valor principal', 'Series / Dias', 'Reps / Duracion', 'Notas'],
  ];

  const sortedLogs = [...input.logs].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  for (const log of sortedLogs) {
    rows.push([
      'Asistencia',
      log.dateKey,
      log.routineName || 'Sesion de gimnasio',
      'Check-in diario',
      `${log.durationMinutes} min`,
      '1 sesion',
      `${log.durationMinutes} min`,
      log.notes || '',
    ]);
  }

  const sortedWeights = [...input.weights].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  for (const w of sortedWeights) {
    rows.push([
      'Peso corporal',
      w.dateKey,
      'Control corporal',
      'Peso registrado',
      `${w.weightKg.toFixed(1)} kg`,
      '-',
      '-',
      w.notes || '',
    ]);
  }

  const sortedLifts = [...input.liftLogs].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  for (const lift of sortedLifts) {
    rows.push([
      'Marca de fuerza',
      lift.dateKey,
      lift.exerciseName,
      lift.muscleGroup,
      `${lift.weightKg} kg`,
      `${lift.sets} series`,
      `${lift.reps} reps${lift.rpe ? ` (RPE ${lift.rpe})` : ''}`,
      lift.notes || '',
    ]);
  }

  for (const routine of input.routines) {
    const daysText = (routine.scheduledDays || []).map((d) => DAY_LABELS[d] || d).join(', ') || 'Flexible';
    rows.push([
      'Rutina',
      '-',
      routine.title,
      FOCUS_LABELS[routine.focus] || routine.focus,
      `${routine.exercises.length} ejercicios`,
      daysText,
      `${routine.estimatedMinutes} min`,
      routine.exercises.map((e) => `${e.name} ${e.sets}x${e.reps}`).join(' | '),
    ]);
  }

  // UTF-8 BOM for clean Spanish accent rendering in Excel
  const csvBody = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    content: `\uFEFF${csvBody}`,
    filename: `alba-fitness-progreso-${safeSlug(input.profile.displayName)}-${dateStamp}.csv`,
  };
}

export function triggerTextFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
