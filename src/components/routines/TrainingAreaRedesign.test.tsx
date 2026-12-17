// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LiftLog, UserProfile, WorkoutRoutine } from '../../types';
import { ExerciseHeroVisual } from './ExerciseHeroVisual';
import { ExerciseProgressAndRanksModal } from './ExerciseProgressAndRanksModal';
import { MuscleMapSvg, resolveAutoMuscleView } from './MuscleMapSvg';
import {
  buildTrainingExplorerItems,
  TrainingExplorerPillNav,
} from './TrainingExplorerPillNav';
import { RoutinesView } from '../RoutinesView';

afterEach(() => {
  cleanup();
});

const TEST_PROFILE: UserProfile = {
  uid: 'u-redesign-1',
  displayName: 'Atleta Alba',
  goal: 'strength',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '09:00',
  lastAttendanceDate: '',
};

const SAMPLE_LIFT_LOGS: LiftLog[] = [
  {
    id: 'l-1',
    userId: 'u-redesign-1',
    exerciseName: 'Press de banca plano',
    muscleGroup: 'Pecho',
    weightKg: 65,
    sets: 3,
    reps: 6,
    setLogs: [
      { setIndex: 0, weightKg: 65, reps: 6, completed: true },
      { setIndex: 1, weightKg: 65, reps: 6, completed: true },
    ],
    dateKey: '2025-03-18',
  },
  {
    id: 'l-2',
    userId: 'u-redesign-1',
    exerciseName: 'Press de banca plano',
    muscleGroup: 'Pecho',
    weightKg: 80,
    sets: 3,
    reps: 5,
    setLogs: [
      { setIndex: 0, weightKg: 75, reps: 6, completed: true },
      { setIndex: 1, weightKg: 80, reps: 5, completed: true },
      { setIndex: 2, weightKg: 80, reps: 5, completed: true },
    ],
    dateKey: '2025-03-25',
  },
];

const SAMPLE_ROUTINES: WorkoutRoutine[] = [
  {
    id: 'rt-1',
    userId: 'u-redesign-1',
    title: 'Pecho Fuerza',
    focus: 'strength',
    level: 'intermediate',
    scheduledDays: ['lun'],
    estimatedMinutes: 50,
    assignedByCoach: false,
    exercises: [
      {
        id: 'ex-1',
        name: 'Press de banca plano',
        muscleGroup: 'Pecho',
        sets: 3,
        reps: '6-8',
        weightKg: 80,
        restSeconds: 120,
      },
    ],
  },
];

describe('Rediseño Área de Entrenamiento Alba', () => {
  it('MuscleMapSvg auto-selecciona vista frontal, posterior y pierna manteniendo acento #F04E23', () => {
    expect(resolveAutoMuscleView(['pecho'])).toBe('front');
    expect(resolveAutoMuscleView(['dorsal', 'trapecio'])).toBe('back');
    expect(resolveAutoMuscleView(['cuadriceps'])).toBe('legs_front');
    expect(resolveAutoMuscleView(['isquios', 'gluteo'])).toBe('legs_back');

    const { container } = render(
      <MuscleMapSvg viewMode="auto" primaryMuscles={['dorsal']} secondaryMuscles={['biceps']} />
    );
    expect(container.querySelector('[data-view-mode="back"]')).toBeTruthy();
    expect(container.querySelector('[data-muscle="dorsal"]')?.getAttribute('fill')).toBe('#F04E23');
  });

  it('ExerciseHeroVisual muestra silueta anatómica, esquema técnico y botón Ver técnica', () => {
    const onOpenTechnique = vi.fn();
    render(
      <ExerciseHeroVisual
        exerciseName="Press de banca plano"
        muscleGroup="Pecho"
        onOpenTechnique={onOpenTechnique}
      />
    );

    expect(screen.getByTestId('exercise-hero-visual')).toBeTruthy();
    expect(screen.getByTestId('exercise-schematic-svg')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Ver técnica/i }));
    expect(onOpenTechnique).toHaveBeenCalledTimes(1);
  });

  it('ExerciseProgressAndRanksModal preselecciona ejercicio, grafica curva con delta y muestra los 3 récords personales con tooltips', () => {
    render(
      <ExerciseProgressAndRanksModal
        profile={TEST_PROFILE}
        liftLogs={SAMPLE_LIFT_LOGS}
        routines={SAMPLE_ROUTINES}
        latestWeightKg={75}
        initialTab="progress"
        initialExercise="Press de banca plano"
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText(/Visualiza tu progreso/i)).toBeTruthy();
    const exSelect = screen.getByLabelText(/^Ejercicio$/i) as HTMLSelectElement;
    expect(exSelect.value).toBe('Press de banca plano');

    // Delta badge & metric selector
    expect(screen.getByTestId('progress-delta-badge')).toBeTruthy();
    const metricSelect = screen.getByLabelText(/^Métrica$/i) as HTMLSelectElement;
    fireEvent.change(metricSelect, { target: { value: 'estimated1RmKg' } });
    expect(metricSelect.value).toBe('estimated1RmKg');

    // 3 Personal records labels
    expect(screen.getByText('Serie de volumen')).toBeTruthy();
    expect(screen.getByText('Sesión de volumen')).toBeTruthy();
    expect(screen.getByText('1 repetición máxima')).toBeTruthy();

    // Interactive ? tooltip
    fireEvent.click(screen.getByRole('button', { name: /Explicación de Serie de volumen/i }));
    expect(screen.getByRole('note').textContent).toMatch(/Serie individual con mayor tonelaje/i);
  });

  it('TrainingExplorerPillNav ofrece un carrusel súper fluido (Too Smooth) con Cards del tema, controles, dots, barra de progreso y sin colores oscuros fijos', () => {
    const onSelect = vi.fn();
    const items = buildTrainingExplorerItems({
      routinesCount: 3,
      programsCount: 2,
      sessionsCount: 7,
      streakDays: 5,
      todaySummary: 'Lunes: Pecho Fuerza',
    });

    const { container } = render(
      <TrainingExplorerPillNav
        items={items}
        activeId="routines"
        summaryText="3 rutinas · 2 programas"
        onSelect={onSelect}
      />
    );

    expect(items).toHaveLength(8);
    const nav = screen.getByTestId('training-explorer-pill-nav');
    expect(nav.getAttribute('data-layout')).toBe('carousel');
    expect(nav.getAttribute('data-motion-mode')).toBe('too-smooth');
    // Sin contenedor envolvente oscuro
    expect(nav.className).not.toContain('bg-[#0A0C0F]');
    expect(nav.className).not.toContain('bg-[#13161B]');
    expect(nav.className).not.toContain('border-white');

    // Cabecera legible con tokens del tema
    const header = screen.getByTestId('training-explorer-header');
    expect(header.innerHTML).toContain('text-[var(--alba-ink)]');
    expect(header.innerHTML).not.toContain('text-white');

    // Carrusel horizontal con scroll suave y barra de progreso líquida
    const track = screen.getByTestId('explorer-pill-scroll-track');
    expect(track.className).toContain('overflow-x-auto');
    expect(track.className).toContain('scroll-smooth');
    expect(track.className).toContain('snap-x');
    expect(screen.getByTestId('explorer-smooth-progress-bar')).toBeTruthy();

    // Ningún color fijo oscuro #0A0C0F, #13161B o text-white fijo
    const renderedHtml = container.innerHTML;
    expect(renderedHtml).not.toContain('bg-[#0A0C0F]');
    expect(renderedHtml).not.toContain('bg-[#13161B]');
    expect(renderedHtml).not.toContain('border-white/');
    expect(renderedHtml).not.toMatch(/\btext-white\b/);

    for (const item of items) {
      const card = screen.getByTestId(`explorer-card-${item.id}`);
      const pill = screen.getByTestId(`explorer-pill-${item.id}`);
      const img = pill.querySelector('img') as HTMLImageElement | null;
      const label = screen.getByTestId(`explorer-pill-label-${item.id}`);
      const subtitle = screen.getByTestId(`explorer-pill-subtitle-${item.id}`);

      expect(card.className).toContain('bg-[var(--alba-surface)]');
      expect(pill.className).toContain('active:scale-[0.98]');
      expect(pill.getAttribute('data-press-scale')).toBe('0.98');
      expect(img).toBeTruthy();
      expect(img?.className).toContain('object-cover');
      expect(img?.getAttribute('alt')).toBeTruthy();
      expect(label.textContent).toBe(item.displayLabel);
      expect(subtitle.textContent).toBe(item.shortHint);
      // Título aparece después de la imagen en el DOM
      expect(
        Boolean(img && img.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING)
      ).toBe(true);
    }

    // Estado activo/centrado con borde naranja de acento #F04E23
    const activeCard = screen.getByTestId('explorer-card-routines');
    const activePill = screen.getByTestId('explorer-pill-routines');
    expect(activeCard.getAttribute('data-selected')).toBe('true');
    expect(activeCard.className).toContain('border-[#F04E23]');
    expect(activePill.getAttribute('data-active')).toBe('true');
    expect(activePill.getAttribute('data-centered')).toBe('true');
    expect(activePill.getAttribute('aria-pressed')).toBe('true');

    // Fallback elegante si falla una imagen
    const timersImg = screen.getByTestId('explorer-pill-timers').querySelector('img')!;
    fireEvent.error(timersImg);
    expect(screen.getByTestId('explorer-pill-fallback-timers')).toBeTruthy();

    // Flecha siguiente avanza suavemente de routines -> programs
    fireEvent.click(screen.getByTestId('explorer-scroll-next'));
    expect(screen.getByTestId('explorer-pill-programs').getAttribute('data-centered')).toBe('true');

    // Punto indicador centra Temporizadores
    fireEvent.click(screen.getByTestId('explorer-dot-timers'));
    expect(screen.getByTestId('explorer-pill-timers').getAttribute('data-centered')).toBe('true');

    // Navegación por teclado (ArrowRight) mueve foco a Historial y click la abre
    fireEvent.keyDown(screen.getByTestId('explorer-pill-timers'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByTestId('explorer-pill-history'));
    fireEvent.click(screen.getByTestId('explorer-pill-history'));
    expect(onSelect).toHaveBeenCalledWith('history');
  });

  it('TrainingExplorerPillNav respeta prefers-reduced-motion desactivando el escalado 0.98 y el modo too-smooth', () => {
    document.documentElement.classList.add('alba-reduced-motion');

    try {
      const items = buildTrainingExplorerItems({
        routinesCount: 1,
        programsCount: 1,
        sessionsCount: 2,
        streakDays: 2,
        todaySummary: 'Hoy',
      });
      render(
        <TrainingExplorerPillNav
          items={items}
          activeId="today"
          onSelect={vi.fn()}
        />
      );
      const nav = screen.getByTestId('training-explorer-pill-nav');
      const pill = screen.getByTestId('explorer-pill-today');
      expect(nav.getAttribute('data-motion-mode')).toBe('reduced');
      expect(pill.getAttribute('data-press-scale')).toBe('1');
      expect(pill.className).not.toContain('active:scale-[0.98]');
    } finally {
      document.documentElement.classList.remove('alba-reduced-motion');
    }
  });

  it('RoutinesView permite deslizar el carrusel, abrir cualquier tarjeta como pantalla única y volver al menú de Entrenamiento', () => {
    const baseProps = {
      profile: TEST_PROFILE,
      routines: SAMPLE_ROUTINES,
      trainingPrograms: [],
      logs: [],
      liftLogs: SAMPLE_LIFT_LOGS,
      onSaveRoutine: vi.fn().mockResolvedValue(undefined),
      onDeleteRoutine: vi.fn().mockResolvedValue(undefined),
      onRegenerateRoutines: vi.fn().mockResolvedValue(undefined),
      onCompleteWorkoutAttendance: vi.fn().mockResolvedValue(undefined),
      onSaveLift: vi.fn().mockResolvedValue(undefined),
    };

    const { rerender } = render(<RoutinesView {...baseProps} explorerResetSignal={0} />);

    // Vista inicial: carrusel fluido SIN renderizar Hoy ni otras secciones debajo
    expect(screen.getByTestId('training-explorer-pill-nav')).toBeTruthy();
    expect(screen.getByTestId('explorer-pill-scroll-track')).toBeTruthy();
    expect(screen.queryByTestId('training-exclusive-area')).toBeNull();
    expect(screen.queryByTestId('wod-progress-ring')).toBeNull();

    // Centrar Temporizadores usando el indicador y abrir su pantalla individual
    fireEvent.click(screen.getByTestId('explorer-dot-timers'));
    expect(screen.getByTestId('explorer-pill-timers').getAttribute('data-centered')).toBe('true');
    fireEvent.click(screen.getByTestId('explorer-pill-timers'));
    expect(screen.queryByTestId('training-explorer-pill-nav')).toBeNull();
    expect(screen.getByTestId('training-exclusive-area').getAttribute('data-active-section')).toBe(
      'timers'
    );
    expect(screen.getByTestId('training-exclusive-header').textContent).toMatch(
      /Temporizadores de entrenamiento/i
    );
    expect(screen.getByTestId('wod-progress-ring')).toBeTruthy();
    expect(screen.queryByText(/Biblioteca de ejercicios y fichas técnicas/i)).toBeNull();

    // Volver al carrusel desde la pantalla individual
    fireEvent.click(screen.getByTestId('training-back-to-explorer-btn'));
    expect(screen.getByTestId('training-explorer-pill-nav')).toBeTruthy();
    expect(screen.queryByTestId('training-exclusive-area')).toBeNull();
    expect(screen.queryByTestId('wod-progress-ring')).toBeNull();

    // Seleccionar Historial -> pantalla individual de Historial y retorno limpio
    fireEvent.click(screen.getByTestId('explorer-pill-history'));
    expect(screen.queryByTestId('training-explorer-pill-nav')).toBeNull();
    expect(screen.getByTestId('training-exclusive-area').getAttribute('data-active-section')).toBe(
      'history'
    );
    expect(screen.getByTestId('training-exclusive-header').textContent).toMatch(
      /Historial de entrenamientos/i
    );
    fireEvent.click(screen.getByTestId('training-back-to-explorer-btn'));
    expect(screen.getByTestId('training-explorer-pill-nav')).toBeTruthy();

    // Seleccionar Biblioteca -> pantalla individual de Biblioteca
    fireEvent.click(screen.getByTestId('explorer-pill-library'));
    expect(screen.getByTestId('training-exclusive-area').getAttribute('data-active-section')).toBe(
      'library'
    );
    expect(screen.getByText(/Biblioteca de ejercicios y fichas técnicas/i)).toBeTruthy();

    // Señal de reinicio al volver a pulsar pestaña Entrenar -> regresa al carrusel
    rerender(<RoutinesView {...baseProps} explorerResetSignal={1} />);
    expect(screen.getByTestId('training-explorer-pill-nav')).toBeTruthy();
    expect(screen.queryByTestId('training-exclusive-area')).toBeNull();

    // Seleccionar Mi entrenamiento -> pantalla individual con Estadísticas, Planificador e Hidratación
    fireEvent.click(screen.getByTestId('explorer-pill-my_training'));
    expect(screen.getByTestId('training-exclusive-area').getAttribute('data-active-section')).toBe(
      'my_training'
    );
    expect(screen.getByRole('button', { name: /Estadísticas/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Planificador/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Hidratación/i })).toBeTruthy();
  });
});
