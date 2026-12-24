import {
  AttendanceLog,
  DailyCheckInLog,
  HydrationLog,
  MembershipTier,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import {
  calculateCurrentStreak,
  calculateLongestStreak,
  DAY_LABELS,
  FOCUS_LABELS,
  formatReadableDateEs,
  GOAL_LABELS,
  LEVEL_LABELS,
  MONTH_NAMES_ES,
  parseDateKey,
} from './fitnessUtils';

export interface MonthlyReportInput {
  monthKey: string; // YYYY-MM
  userEmail: string;
  profile: UserProfile;
  tier: MembershipTier;
  isAdmin: boolean;
  logs: AttendanceLog[];
  weights: WeightLog[];
  routines: WorkoutRoutine[];
  hydrationLogs?: HydrationLog[];
  checkIns?: DailyCheckInLog[];
  trainerNote?: string;
}

export interface MonthlyReportSummary {
  monthKey: string;
  monthLabel: string;
  monthLogs: AttendanceLog[];
  monthWeights: WeightLog[];
  sessionsCount: number;
  monthlyTargetSessions: number | null;
  adherencePct: number | null;
  totalMinutes: number;
  avgMinutes: number;
  currentStreak: number;
  longestStreak: number;
  latestWeightKg: number | null;
  latestWeightDateKey: string;
  startMonthWeightKg: number | null;
  endMonthWeightKg: number | null;
  weightDeltaKg: number | null;
  minMonthWeightKg: number | null;
  maxMonthWeightKg: number | null;
  bmi: number | null;
  bmiLabel: string;
  healthyRangeText: string;
  topRoutines: Array<{ name: string; count: number; minutes: number }>;
  avgHydrationMl: number | null;
  hydrationDaysCount: number;
  avgSleepHours: number | null;
  avgEnergy: number | null;
  checkInsCount: number;
}

const WEEKDAY_NAMES_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

function cleanPdfText(raw: string): string {
  // Built-in Helvetica supports Latin-1 / Windows-1252 Spanish chars; strip emojis/non-Latin1 glyphs cleanly
  return (raw || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2022]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatMonthLabelEs(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES_ES[m - 1]} ${y}`;
}

export function getAvailableReportMonths(
  logs: AttendanceLog[],
  weights: WeightLog[]
): string[] {
  const set = new Set<string>();
  const now = new Date();
  for (let i = 0; i < 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    set.add(key);
  }
  for (const log of logs) {
    if (log.dateKey && log.dateKey.length >= 7) {
      set.add(log.dateKey.slice(0, 7));
    }
  }
  for (const w of weights) {
    if (w.dateKey && w.dateKey.length >= 7) {
      set.add(w.dateKey.slice(0, 7));
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

function classifyBmiLabel(bmi: number): string {
  if (bmi < 18.5) return 'Bajo peso';
  if (bmi < 25) return 'Peso normal';
  if (bmi < 30) return 'Sobrepeso';
  return 'Obesidad';
}

export function computeMonthlyReportSummary(
  input: MonthlyReportInput
): MonthlyReportSummary {
  const { monthKey, profile, logs, weights } = input;
  const [yearNum, monthNum] = monthKey.split('-').map(Number);
  const daysInMonth =
    yearNum && monthNum ? new Date(yearNum, monthNum, 0).getDate() : 30;
  const weeksRatio = daysInMonth / 7;
  const validWeeklyTarget =
    typeof profile.weeklyTargetDays === 'number' &&
    Number.isFinite(profile.weeklyTargetDays) &&
    profile.weeklyTargetDays >= 1
      ? Math.min(7, Math.round(profile.weeklyTargetDays))
      : null;
  const monthlyTargetSessions =
    validWeeklyTarget !== null ? Math.max(1, Math.round(validWeeklyTarget * weeksRatio)) : null;

  const monthLogs = logs
    .filter((l) => l.dateKey.startsWith(monthKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const monthWeights = weights
    .filter((w) => w.dateKey.startsWith(monthKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const allSortedWeights = [...weights].sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );

  const sessionsCount = monthLogs.length;
  const adherencePct =
    monthlyTargetSessions !== null
      ? Math.min(100, Math.round((sessionsCount / monthlyTargetSessions) * 100))
      : null;
  const totalMinutes = monthLogs.reduce(
    (acc, item) => acc + (Number(item.durationMinutes) || 0),
    0
  );
  const avgMinutes =
    sessionsCount > 0 ? Math.round(totalMinutes / sessionsCount) : 0;

  const currentStreak = calculateCurrentStreak(logs);
  const longestStreak = calculateLongestStreak(logs);

  const startMonthWeightKg =
    monthWeights.length > 0 ? monthWeights[0].weightKg : null;
  const endMonthWeightKg =
    monthWeights.length > 0
      ? monthWeights[monthWeights.length - 1].weightKg
      : null;
  const weightDeltaKg =
    monthWeights.length >= 2 &&
    startMonthWeightKg !== null &&
    endMonthWeightKg !== null
      ? Number((endMonthWeightKg - startMonthWeightKg).toFixed(1))
      : null;
  const minMonthWeightKg =
    monthWeights.length > 0
      ? Math.min(...monthWeights.map((w) => w.weightKg))
      : null;
  const maxMonthWeightKg =
    monthWeights.length > 0
      ? Math.max(...monthWeights.map((w) => w.weightKg))
      : null;

  const referenceWeight =
    monthWeights.length > 0
      ? monthWeights[monthWeights.length - 1]
      : allSortedWeights.length > 0
      ? allSortedWeights[allSortedWeights.length - 1]
      : null;

  const latestWeightKg = referenceWeight ? referenceWeight.weightKg : null;
  const latestWeightDateKey = referenceWeight ? referenceWeight.dateKey : '';

  let bmi: number | null = null;
  let bmiLabel = 'Sin calcular';
  let healthyRangeText = 'Estatura no registrada';

  if (profile.heightCm && profile.heightCm > 0) {
    const heightM = profile.heightCm / 100;
    const minHealthy = (18.5 * heightM * heightM).toFixed(1);
    const maxHealthy = (24.9 * heightM * heightM).toFixed(1);
    healthyRangeText = `${minHealthy} kg - ${maxHealthy} kg`;
    if (latestWeightKg !== null) {
      bmi = Number((latestWeightKg / (heightM * heightM)).toFixed(1));
      bmiLabel = classifyBmiLabel(bmi);
    }
  }

  const routineMap = new Map<string, { count: number; minutes: number }>();
  for (const log of monthLogs) {
    const key = (log.routineName || 'Sesión general').trim();
    const prev = routineMap.get(key) || { count: 0, minutes: 0 };
    routineMap.set(key, {
      count: prev.count + 1,
      minutes: prev.minutes + (Number(log.durationMinutes) || 0),
    });
  }
  const topRoutines = Array.from(routineMap.entries())
    .map(([name, stat]) => ({ name, ...stat }))
    .sort((a, b) => b.count - a.count || b.minutes - a.minutes)
    .slice(0, 5);

  const monthHydration = (input.hydrationLogs || []).filter(
    (h) => h.dateKey.startsWith(monthKey) && h.waterMl > 0
  );
  const avgHydrationMl =
    monthHydration.length > 0
      ? Math.round(
          monthHydration.reduce((acc, h) => acc + h.waterMl, 0) / monthHydration.length
        )
      : null;

  const monthCheckIns = (input.checkIns || []).filter((c) =>
    c.dateKey.startsWith(monthKey)
  );
  const sleepList = monthCheckIns
    .map((c) => c.sleepHours)
    .filter((h): h is number => typeof h === 'number' && Number.isFinite(h) && h > 0);
  const avgSleepHours =
    sleepList.length > 0
      ? Number((sleepList.reduce((a, b) => a + b, 0) / sleepList.length).toFixed(1))
      : null;
  const avgEnergy =
    monthCheckIns.length > 0
      ? Number(
          (
            monthCheckIns.reduce((acc, c) => acc + c.energy, 0) / monthCheckIns.length
          ).toFixed(1)
        )
      : null;

  return {
    monthKey,
    monthLabel: formatMonthLabelEs(monthKey),
    monthLogs,
    monthWeights,
    sessionsCount,
    monthlyTargetSessions,
    adherencePct,
    totalMinutes,
    avgMinutes,
    currentStreak,
    longestStreak,
    latestWeightKg,
    latestWeightDateKey,
    startMonthWeightKg,
    endMonthWeightKg,
    weightDeltaKg,
    minMonthWeightKg,
    maxMonthWeightKg,
    bmi,
    bmiLabel,
    healthyRangeText,
    topRoutines,
    avgHydrationMl,
    hydrationDaysCount: monthHydration.length,
    avgSleepHours,
    avgEnergy,
    checkInsCount: monthCheckIns.length,
  };
}

export async function generateMonthlyProgressPdf(
  input: MonthlyReportInput
): Promise<{ blob: Blob; filename: string; summary: MonthlyReportSummary }> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const summary = computeMonthlyReportSummary(input);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Color tokens matching Alba Fitness
  const charcoal: [number, number, number] = [17, 19, 21];
  const flameOrange: [number, number, number] = [240, 78, 35];
  const mutedGray: [number, number, number] = [100, 105, 114];
  const softSurface: [number, number, number] = [244, 244, 242];
  const borderGray: [number, number, number] = [224, 226, 230];

  // Top dark editorial banner
  doc.setFillColor(...charcoal);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...flameOrange);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  doc.setTextColor(...flameOrange);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('ALBA FITNESS · REPORTE MENSUAL PARA ENTRENADOR PERSONAL', margin, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(cleanPdfText(summary.monthLabel), margin, 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(200, 204, 210);
  const generatedLabel = new Date().toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.text(`Generado el ${generatedLabel}`, pageWidth - margin, 21, {
    align: 'right',
  });
  doc.text(
    cleanPdfText(
      `Atleta: ${input.profile.displayName} (${
        input.isAdmin
          ? 'Coach Alba'
          : input.tier === 'elite'
          ? 'Miembro Elite'
          : 'Miembro Pro'
      })`
    ),
    margin,
    28
  );

  // Athlete Profile Details Band
  let cursorY = 42;
  doc.setFillColor(...softSurface);
  doc.setDrawColor(...borderGray);
  doc.roundedRect(margin, cursorY, contentWidth, 22, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...charcoal);
  doc.text('DATOS DEL ATLETA', margin + 4, cursorY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedGray);
  const col2X = margin + contentWidth * 0.52;
  doc.text(
    cleanPdfText(`Nombre: ${input.profile.displayName}`),
    margin + 4,
    cursorY + 12
  );
  doc.text(
    cleanPdfText(`Correo: ${input.userEmail || 'Cuenta privada'}`),
    margin + 4,
    cursorY + 17.5
  );
  doc.text(
    cleanPdfText(
      `Objetivo: ${GOAL_LABELS[input.profile.goal]} · Nivel: ${LEVEL_LABELS[input.profile.level]}`
    ),
    col2X,
    cursorY + 12
  );
  doc.text(
    cleanPdfText(
      `Meta semanal: ${
        typeof input.profile.weeklyTargetDays === 'number' &&
        Number.isFinite(input.profile.weeklyTargetDays) &&
        input.profile.weeklyTargetDays >= 1
          ? `${Math.min(7, Math.round(input.profile.weeklyTargetDays))} días`
          : 'Sin definir'
      } · Estatura: ${
        input.profile.heightCm ? `${input.profile.heightCm} cm` : 'No registrada'
      }`
    ),
    col2X,
    cursorY + 17.5
  );

  // KPI 4-column Strip
  cursorY += 27;
  const gap = 3;
  const cardW = (contentWidth - gap * 3) / 4;
  const kpiCards = [
    {
      label: 'SESIONES DEL MES',
      value:
        summary.monthlyTargetSessions !== null
          ? `${summary.sessionsCount} / ${summary.monthlyTargetSessions}`
          : `${summary.sessionsCount}`,
      sub:
        summary.adherencePct !== null
          ? `${summary.adherencePct}% cumplimiento`
          : 'Sin meta semanal',
    },
    {
      label: 'TIEMPO ENTRENADO',
      value: `${summary.totalMinutes} min`,
      sub:
        summary.sessionsCount > 0
          ? `Prom. ${summary.avgMinutes} min/sesión`
          : 'Sin sesiones este mes',
    },
    {
      label: 'PESO CORPORAL',
      value:
        summary.latestWeightKg !== null
          ? `${summary.latestWeightKg.toFixed(1)} kg`
          : 'Sin datos',
      sub:
        summary.weightDeltaKg !== null
          ? `Cambio mes: ${summary.weightDeltaKg > 0 ? '+' : ''}${summary.weightDeltaKg} kg`
          : summary.latestWeightDateKey
          ? `Último: ${formatReadableDateEs(summary.latestWeightDateKey)}`
          : 'Registra tu peso',
    },
    {
      label: 'IMC Y RACHA',
      value: summary.bmi !== null ? `IMC ${summary.bmi.toFixed(1)}` : 'IMC N/D',
      sub: `${summary.bmi !== null ? summary.bmiLabel : 'Falta estatura'} · Racha ${summary.currentStreak}d`,
    },
  ];

  kpiCards.forEach((card, idx) => {
    const x = margin + idx * (cardW + gap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...borderGray);
    doc.roundedRect(x, cursorY, cardW, 21, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...mutedGray);
    doc.text(card.label, x + 3, cursorY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...charcoal);
    doc.text(cleanPdfText(card.value), x + 3, cursorY + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...flameOrange);
    doc.text(cleanPdfText(card.sub), x + 3, cursorY + 18);
  });

  cursorY += 27;

  if (summary.hydrationDaysCount > 0 || summary.checkInsCount > 0) {
    doc.setFillColor(...softSurface);
    doc.setDrawColor(...borderGray);
    doc.roundedRect(margin, cursorY, contentWidth, 14, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...charcoal);
    doc.text('HIDRATACIÓN SINCRONIZADA Y RECUPERACIÓN DEL MES', margin + 4, cursorY + 5.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...mutedGray);
    const hydrationLine =
      summary.avgHydrationMl !== null
        ? `Hidratación media: ${(summary.avgHydrationMl / 1000).toFixed(2)} L/día (${summary.hydrationDaysCount} días)`
        : 'Hidratación: Sin registros este mes';
    const wellnessLine =
      summary.checkInsCount > 0
        ? `Chequeos diarios: ${summary.checkInsCount} · Energía ${summary.avgEnergy ?? 'N/D'}/5${
            summary.avgSleepHours !== null ? ` · Sueño ${summary.avgSleepHours} h` : ''
          }`
        : 'Chequeo diario: Sin registros este mes';
    doc.text(cleanPdfText(`${hydrationLine}  |  ${wellnessLine}`), margin + 4, cursorY + 10.6);
    cursorY += 18;
  }

  // Optional Athlete Note to Personal Trainer
  const cleanTrainerNote = cleanPdfText(input.trainerNote || '');
  if (cleanTrainerNote) {
    const wrappedNote = doc.splitTextToSize(cleanTrainerNote, contentWidth - 10);
    const boxHeight = Math.max(14, 9 + wrappedNote.length * 4.2);
    doc.setFillColor(255, 248, 245);
    doc.setDrawColor(...flameOrange);
    doc.roundedRect(margin, cursorY, contentWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...flameOrange);
    doc.text('NOTA DEL ATLETA PARA SU ENTRENADOR PERSONAL', margin + 4, cursorY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...charcoal);
    doc.text(wrappedNote, margin + 4, cursorY + 10.5);

    cursorY += boxHeight + 6;
  }

  // Helper to get finalY after autoTable
  const getLastFinalY = (fallbackY: number): number => {
    const last = (doc as unknown as { lastAutoTable?: { finalY?: number } })
      .lastAutoTable;
    return typeof last?.finalY === 'number' ? last.finalY : fallbackY;
  };

  // Section 1: Physical Progress & Weight Logs
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...charcoal);
  doc.text('1. Avance físico y control de peso corporal', margin, cursorY);
  cursorY += 2.5;

  const weightRows: Array<[string, string, string, string]> =
    summary.monthWeights.length > 0
      ? summary.monthWeights.map((w) => {
          const bmiVal =
            input.profile.heightCm && input.profile.heightCm > 0
              ? (
                  w.weightKg /
                  Math.pow(input.profile.heightCm / 100, 2)
                ).toFixed(1)
              : 'N/D';
          return [
            formatReadableDateEs(w.dateKey),
            `${w.weightKg.toFixed(1)} kg`,
            bmiVal,
            cleanPdfText(w.notes || 'Sin notas'),
          ];
        })
      : [
          [
            summary.latestWeightDateKey
              ? `Ref: ${formatReadableDateEs(summary.latestWeightDateKey)}`
              : 'Sin registros',
            summary.latestWeightKg !== null
              ? `${summary.latestWeightKg.toFixed(1)} kg`
              : 'N/D',
            summary.bmi !== null ? summary.bmi.toFixed(1) : 'N/D',
            cleanPdfText(
              `Sin pesajes registrados en ${summary.monthLabel}. Rango saludable: ${summary.healthyRangeText}.`
            ),
          ],
        ];

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [['Fecha', 'Peso', 'IMC', 'Observaciones']],
    body: weightRows,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: charcoal,
      lineColor: borderGray,
    },
    headStyles: {
      fillColor: charcoal,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [250, 250, 249],
    },
  });

  cursorY = getLastFinalY(cursorY + 20) + 7;

  // Section 2: Monthly Training Sessions Log
  if (cursorY > pageHeight - 40) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...charcoal);
  doc.text(
    cleanPdfText(`2. Registro de entrenamientos (${summary.sessionsCount} sesiones)`),
    margin,
    cursorY
  );
  cursorY += 2.5;

  const sessionRows: Array<[string, string, string, string, string]> =
    summary.monthLogs.length > 0
      ? summary.monthLogs.map((l) => {
          const dayIdx = parseDateKey(l.dateKey).getDay();
          return [
            formatReadableDateEs(l.dateKey),
            WEEKDAY_NAMES_ES[dayIdx] || '',
            cleanPdfText(l.routineName || 'Sesión libre'),
            `${l.durationMinutes || 0} min`,
            cleanPdfText(l.notes || '-'),
          ];
        })
      : [
          [
            '-',
            '-',
            `Sin asistencias registradas en ${summary.monthLabel}`,
            '0 min',
            '-',
          ],
        ];

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [['Fecha', 'Día', 'Rutina / Sesión', 'Duración', 'Notas']],
    body: sessionRows,
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.4,
      textColor: charcoal,
      lineColor: borderGray,
    },
    headStyles: {
      fillColor: charcoal,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [250, 250, 249],
    },
  });

  cursorY = getLastFinalY(cursorY + 20) + 7;

  // Section 3: Active Routines & Prescribed Loads
  if (input.routines.length > 0) {
    if (cursorY > pageHeight - 45) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...charcoal);
    doc.text('3. Rutinas activas y cargas actuales de referencia', margin, cursorY);
    cursorY += 2.5;

    const routineRows = input.routines.map((r) => {
      const daysText = (r.scheduledDays || [])
        .map((d) => DAY_LABELS[d] || d)
        .join(', ');
      const exText = (r.exercises || [])
        .map((ex) => {
          const loadPart = ex.weightKg > 0 ? ` (${ex.weightKg} kg)` : '';
          return `${ex.name}: ${ex.sets}x${ex.reps}${loadPart}`;
        })
        .join(' | ');
      return [
        cleanPdfText(r.title),
        cleanPdfText(FOCUS_LABELS[r.focus] || r.focus),
        cleanPdfText(daysText || 'Flexible'),
        cleanPdfText(exText || 'Sin ejercicios asignados'),
      ];
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['Rutina', 'Enfoque', 'Días', 'Ejercicios y cargas']],
      body: routineRows,
      theme: 'grid',
      styles: {
        fontSize: 7.8,
        cellPadding: 2.3,
        textColor: charcoal,
        lineColor: borderGray,
      },
      headStyles: {
        fillColor: flameOrange,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 36, fontStyle: 'bold' },
        1: { cellWidth: 24 },
        2: { cellWidth: 24 },
        3: { cellWidth: 'auto' },
      },
    });
  }

  // Page footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...mutedGray);
    doc.text(
      `Alba Fitness · Reporte mensual para entrenador personal · Página ${p} de ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const safeSlug = cleanPdfText(input.profile.displayName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'atleta';
  const filename = `alba-fitness-reporte-${safeSlug}-${input.monthKey}.pdf`;
  const blob = doc.output('blob');

  return { blob, filename, summary };
}
