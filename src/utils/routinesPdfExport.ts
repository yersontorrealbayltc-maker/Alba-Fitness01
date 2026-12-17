import { UserProfile, WorkoutRoutine } from '../types';
import { DAY_LABELS, FOCUS_LABELS, GOAL_LABELS, LEVEL_LABELS } from './fitnessUtils';

export interface RoutinesPdfExportOptions {
  profile: UserProfile;
  routines: WorkoutRoutine[];
  filterLabel?: string;
}

function cleanPdfText(raw: string): string {
  return (raw || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2022]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function generateRoutinesPdf(
  options: RoutinesPdfExportOptions
): Promise<{ blob: Blob; filename: string }> {
  const { profile, routines, filterLabel } = options;
  if (routines.length === 0) {
    throw new Error('No hay rutinas disponibles para exportar a PDF.');
  }

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const charcoal: [number, number, number] = [17, 19, 21];
  const flameOrange: [number, number, number] = [240, 78, 35];
  const mutedGray: [number, number, number] = [100, 105, 114];
  const softSurface: [number, number, number] = [244, 244, 242];
  const borderGray: [number, number, number] = [224, 226, 230];

  // Header Banner
  doc.setFillColor(...charcoal);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...flameOrange);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  doc.setTextColor(...flameOrange);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('ALBA FITNESS · PLAN DE RUTINAS PERSONALIZADAS', margin, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(cleanPdfText(profile.displayName || 'Atleta Alba Fitness'), margin, 21);

  const generatedLabel = new Date().toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(200, 204, 210);
  doc.text(`Generado el ${generatedLabel}`, pageWidth - margin, 21, { align: 'right' });
  doc.text(
    cleanPdfText(
      `Objetivo: ${GOAL_LABELS[profile.goal]} · Nivel: ${LEVEL_LABELS[profile.level]}${
        filterLabel ? ` · Filtro: ${filterLabel}` : ''
      }`
    ),
    margin,
    28
  );

  // Summary Band
  let cursorY = 42;
  const totalExercises = routines.reduce((sum, r) => sum + r.exercises.length, 0);
  const totalEstimatedMinutes = routines.reduce(
    (sum, r) => sum + (Number(r.estimatedMinutes) || 0),
    0
  );

  doc.setFillColor(...softSurface);
  doc.setDrawColor(...borderGray);
  doc.roundedRect(margin, cursorY, contentWidth, 18, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...charcoal);
  doc.text('RESUMEN DEL PROGRAMA', margin + 4, cursorY + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedGray);
  doc.text(
    cleanPdfText(
      `${routines.length} ${routines.length === 1 ? 'rutina' : 'rutinas'} · ${totalExercises} ejercicios totales · ${totalEstimatedMinutes} min acumulados · Meta: ${profile.weeklyTargetDays} días/semana`
    ),
    margin + 4,
    cursorY + 13
  );

  cursorY += 25;

  const getLastFinalY = (fallbackY: number): number => {
    const last = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
    return typeof last?.finalY === 'number' ? last.finalY : fallbackY;
  };

  routines.forEach((routine, idx) => {
    if (cursorY > pageHeight - 52) {
      doc.addPage();
      cursorY = 18;
    }

    const daysLabel =
      routine.scheduledDays && routine.scheduledDays.length > 0
        ? routine.scheduledDays.map((d) => DAY_LABELS[d] || d).join(', ')
        : 'Flexible';
    const focusLabel = FOCUS_LABELS[routine.focus] || routine.focus;

    // Routine Header Strip
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...borderGray);
    doc.roundedRect(margin, cursorY, contentWidth, 14, 2, 2, 'FD');

    doc.setFillColor(...flameOrange);
    doc.rect(margin, cursorY, 2.5, 14, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...charcoal);
    doc.text(
      cleanPdfText(`${String(idx + 1).padStart(2, '0')}. ${routine.title}`),
      margin + 5.5,
      cursorY + 6
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...mutedGray);
    doc.text(
      cleanPdfText(
        `Enfoque: ${focusLabel} · Duración: ${routine.estimatedMinutes} min · Días: ${daysLabel}${
          routine.assignedByCoach ? ' · Asignada por Coach' : ''
        }`
      ),
      margin + 5.5,
      cursorY + 11.2
    );

    cursorY += 16.5;

    const exerciseRows: Array<[string, string, string, string, string, string, string]> =
      routine.exercises.length > 0
        ? routine.exercises.map((ex, exIdx) => [
            String(exIdx + 1),
            cleanPdfText(ex.name),
            cleanPdfText(ex.muscleGroup || 'General'),
            String(ex.sets),
            cleanPdfText(ex.reps || '10'),
            ex.weightKg > 0 ? `${ex.weightKg} kg` : 'Corporal',
            `${ex.restSeconds} s`,
          ])
        : [['-', 'Sin ejercicios asignados', '-', '-', '-', '-', '-']];

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['#', 'Ejercicio', 'Grupo muscular', 'Series', 'Reps', 'Carga', 'Descanso']],
      body: exerciseRows,
      theme: 'grid',
      styles: {
        fontSize: 8.2,
        cellPadding: 2.3,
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
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 'auto', fontStyle: 'bold' },
        2: { cellWidth: 28 },
        3: { cellWidth: 15, halign: 'center' },
        4: { cellWidth: 18, halign: 'center' },
        5: { cellWidth: 22, halign: 'right' },
        6: { cellWidth: 20, halign: 'right' },
      },
    });

    cursorY = getLastFinalY(cursorY + 20) + 8;
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...mutedGray);
    doc.text(
      `Alba Fitness · Rutinas personalizadas · Página ${p} de ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const slug =
    cleanPdfText(profile.displayName || 'atleta')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'atleta';
  const todayStamp = new Date().toISOString().slice(0, 10);
  const filename = `alba-fitness-rutinas-${slug}-${todayStamp}.pdf`;
  const blob = doc.output('blob');

  return { blob, filename };
}
