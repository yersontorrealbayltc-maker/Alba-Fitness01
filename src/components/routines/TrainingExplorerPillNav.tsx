import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  motion,
  MotionValue,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  FolderKanban,
  History,
  Play,
  Plus,
  Timer,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import { Card } from '../ui';

import imgToday from '../../assets/images/explorer_today_1797086284882.jpg';
import imgRoutines from '../../assets/images/explorer_routines_1797086287438.jpg';
import imgPrograms from '../../assets/images/explorer_programs_1797086290067.jpg';
import imgCreate from '../../assets/images/explorer_create_1797086287038.jpg';
import imgLibrary from '../../assets/images/explorer_library_1797086290814.jpg';
import imgTimers from '../../assets/images/explorer_timers_1797086288778.jpg';
import imgHistory from '../../assets/images/explorer_history_art.svg';
import imgMyTraining from '../../assets/images/explorer_my_training_art.svg';

export type TrainingExplorerPillId =
  | 'today'
  | 'routines'
  | 'programs'
  | 'create'
  | 'library'
  | 'timers'
  | 'history'
  | 'my_training';

export interface TrainingExplorerPillMeta {
  id: TrainingExplorerPillId;
  label: string;
  displayLabel: string;
  shortHint: string;
  sectionTitle: string;
  sectionSubtitle: string;
  metaText?: string;
  imageSrc: string;
  imageAlt: string;
  icon: React.ReactNode;
}

interface BuildExplorerItemsParams {
  routinesCount: number;
  programsCount: number;
  sessionsCount: number;
  streakDays: number;
  todaySummary: string;
}

export function buildTrainingExplorerItems(
  params: BuildExplorerItemsParams
): TrainingExplorerPillMeta[] {
  const { routinesCount, programsCount, sessionsCount, streakDays, todaySummary } = params;

  return [
    {
      id: 'today',
      label: 'Hoy',
      displayLabel: 'Hoy',
      shortHint: 'Sesión del día y coach',
      sectionTitle: 'Entrenamiento de hoy',
      sectionSubtitle: todaySummary,
      metaText: streakDays > 0 ? `Racha actual · ${streakDays} días` : 'Listo para entrenar',
      imageSrc: imgToday,
      imageAlt: 'Guía visual de la sesión de hoy',
      icon: <Play className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'routines',
      label: 'Mis rutinas',
      displayLabel: `Mis rutinas (${routinesCount})`,
      shortHint: 'Catálogo y carpetas',
      sectionTitle: 'Mis rutinas',
      sectionSubtitle: 'Organiza tus sesiones guardadas, carpetas y orden de entrenamiento.',
      metaText: `${routinesCount} ${routinesCount === 1 ? 'rutina' : 'rutinas'}`,
      imageSrc: imgRoutines,
      imageAlt: 'Guía visual de Mis rutinas',
      icon: <Dumbbell className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'programs',
      label: 'Mis programas',
      displayLabel: `Mis programas (${programsCount})`,
      shortHint: 'Planes por bloques',
      sectionTitle: 'Mis programas',
      sectionSubtitle: 'Planes estructurados por bloques y días vinculados a tus sesiones.',
      metaText: `${programsCount} ${programsCount === 1 ? 'programa activo' : 'programas activos'}`,
      imageSrc: imgPrograms,
      imageAlt: 'Guía visual de Mis programas',
      icon: <FolderKanban className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'create',
      label: 'Crear rutina',
      displayLabel: 'Crear rutina',
      shortHint: 'Manual o guiado',
      sectionTitle: 'Crear rutina',
      sectionSubtitle: 'Diseña una rutina manual desde cero o genera un plan personalizado.',
      imageSrc: imgCreate,
      imageAlt: 'Guía visual de Crear rutina',
      icon: <Plus className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'library',
      label: 'Biblioteca',
      displayLabel: 'Biblioteca',
      shortHint: 'Ejercicios 2D/3D y guías',
      sectionTitle: 'Biblioteca y fichas técnicas',
      sectionSubtitle: 'Explora ejercicios 2D/3D, músculos objetivo y programas prediseñados.',
      imageSrc: imgLibrary,
      imageAlt: 'Guía visual de Biblioteca de ejercicios',
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'timers',
      label: 'Temporizadores',
      displayLabel: 'Temporizadores',
      shortHint: 'AMRAP · EMOM · Tabata',
      sectionTitle: 'Temporizadores de entrenamiento',
      sectionSubtitle: 'Cronómetros inteligentes AMRAP, EMOM, Tabata y For Time con audio.',
      metaText: 'AMRAP · EMOM · Tabata',
      imageSrc: imgTimers,
      imageAlt: 'Guía visual de Temporizadores',
      icon: <Timer className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'history',
      label: 'Historial',
      displayLabel: 'Historial',
      shortHint:
        sessionsCount > 0
          ? `${sessionsCount} ${sessionsCount === 1 ? 'sesión' : 'sesiones'}`
          : 'Registro de sesiones',
      sectionTitle: 'Historial de entrenamientos',
      sectionSubtitle: 'Consulta tus sesiones completadas, cargas reales y pruebas rápidas.',
      metaText:
        sessionsCount > 0
          ? `${sessionsCount} ${sessionsCount === 1 ? 'sesión registrada' : 'sesiones registradas'}`
          : 'Sin sesiones aún',
      imageSrc: imgHistory,
      imageAlt: 'Guía visual de Historial de entrenamientos',
      icon: <History className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'my_training',
      label: 'Mi entrenamiento',
      displayLabel: 'Mi entrenamiento',
      shortHint: 'Métricas y plan semanal',
      sectionTitle: 'Mi entrenamiento',
      sectionSubtitle: 'Estadísticas por disciplina, planificador semanal y metas de hidratación.',
      metaText: 'Estadísticas · Planificador · Hidratación',
      imageSrc: imgMyTraining,
      imageAlt: 'Guía visual de Mi entrenamiento',
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
    },
  ];
}

const TOO_SMOOTH_SPRING = {
  type: 'spring' as const,
  stiffness: 185,
  damping: 26,
  mass: 0.7,
};

const SCROLL_PHYSICS_SPRING = {
  stiffness: 160,
  damping: 25,
  mass: 0.45,
};

const PROGRESS_SPRING = {
  stiffness: 170,
  damping: 28,
  mass: 0.5,
};

interface ExplorerCarouselCardProps {
  item: TrainingExplorerPillMeta;
  index: number;
  totalCount: number;
  smoothIndex: MotionValue<number>;
  isCentered: boolean;
  isSelected: boolean;
  imgFailed: boolean;
  reducedMotion: boolean;
  registerCardEl: (el: HTMLDivElement | null) => void;
  registerButtonEl: (el: HTMLButtonElement | null) => void;
  onImageError: () => void;
  onSelect: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
}

const ExplorerCarouselCard: React.FC<ExplorerCarouselCardProps> = ({
  item,
  index,
  smoothIndex,
  isCentered,
  isSelected,
  imgFailed,
  reducedMotion,
  registerCardEl,
  registerButtonEl,
  onImageError,
  onSelect,
  onKeyDown,
}) => {
  // Continuous GPU-composited interpolation relative to the carousel focal center
  const distanceFromCenter = useTransform(smoothIndex, (current) => index - current);

  const cardScale = useTransform(
    distanceFromCenter,
    [-2, -1, 0, 1, 2],
    [0.88, 0.94, 1.0, 0.94, 0.88]
  );
  const cardOpacity = useTransform(
    distanceFromCenter,
    [-2, -1, 0, 1, 2],
    [0.58, 0.82, 1.0, 0.82, 0.58]
  );
  const cardY = useTransform(distanceFromCenter, [-2, -1, 0, 1, 2], [10, 4, 0, 4, 10]);
  const imageParallaxX = useTransform(distanceFromCenter, [-1.5, 0, 1.5], [14, 0, -14]);
  const imageScale = useTransform(distanceFromCenter, [-1, 0, 1], [1.08, 1.02, 1.08]);

  const highlighted = isSelected || isCentered;

  return (
    <motion.div
      ref={registerCardEl}
      initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { ...TOO_SMOOTH_SPRING, delay: Math.min(index * 0.03, 0.16) }
      }
      className="snap-center shrink-0 w-[76vw] max-w-[292px] sm:w-[272px] md:w-[288px] py-2 select-none"
    >
      <motion.div
        style={
          reducedMotion
            ? undefined
            : {
                scale: cardScale,
                opacity: cardOpacity,
                y: cardY,
              }
        }
        whileHover={reducedMotion ? undefined : { y: -3 }}
        whileTap={reducedMotion ? undefined : { scale: 0.98 }}
        transition={reducedMotion ? { duration: 0 } : TOO_SMOOTH_SPRING}
        className="will-change-transform"
      >
        <Card
          as="article"
          padding="none"
          interactive
          data-testid={`explorer-card-${item.id}`}
          data-selected={highlighted ? 'true' : 'false'}
          className={[
            'w-full flex flex-col overflow-hidden transition-[border-color,box-shadow] duration-200',
            highlighted
              ? 'border-2 border-[#F04E23] ring-1 ring-[#F04E23]/25 shadow-[0_18px_36px_-18px_rgba(240,78,35,0.34)]'
              : 'border-[var(--alba-hairline)] hover:border-[#F04E23]/55',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <button
            ref={registerButtonEl}
            type="button"
            data-testid={`explorer-pill-${item.id}`}
            data-active={isSelected ? 'true' : 'false'}
            data-centered={isCentered ? 'true' : 'false'}
            data-press-scale={reducedMotion ? '1' : '0.98'}
            aria-pressed={isSelected}
            onClick={onSelect}
            onKeyDown={onKeyDown}
            className={[
              'group w-full min-h-[212px] sm:min-h-[224px] p-3 flex flex-col items-stretch text-left',
              'focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F04E23]',
              reducedMotion ? '' : 'transition-transform duration-150 active:scale-[0.98]',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {/* Imagen guía superior con parallax suave GPU */}
            <span className="relative block aspect-[16/10] w-full rounded-[var(--alba-radius-md)] overflow-hidden bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]">
              {!imgFailed ? (
                <motion.img
                  src={item.imageSrc}
                  alt={item.imageAlt}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={onImageError}
                  style={
                    reducedMotion
                      ? undefined
                      : {
                          x: imageParallaxX,
                          scale: imageScale,
                        }
                  }
                  className="w-full h-full object-cover block will-change-transform"
                />
              ) : (
                <span
                  data-testid={`explorer-pill-fallback-${item.id}`}
                  className="w-full h-full bg-[var(--alba-surface-subtle)] flex items-center justify-center text-[#F04E23]"
                >
                  {item.icon}
                </span>
              )}

              <span
                aria-hidden="true"
                className="absolute top-2.5 left-2.5 w-8 h-8 rounded-xl bg-[var(--alba-surface)]/92 backdrop-blur-xs border border-[var(--alba-hairline-strong)] text-[#F04E23] flex items-center justify-center shadow-xs"
              >
                {item.icon}
              </span>

              {highlighted && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[3px] bg-[#F04E23]"
                />
              )}
            </span>

            {/* Título y subtítulo debajo usando tokens del tema */}
            <span className="mt-3 px-1 pb-1 flex flex-col gap-1 min-w-0">
              <span
                data-testid={`explorer-pill-label-${item.id}`}
                className={`font-display text-base sm:text-lg font-extrabold leading-snug tracking-tight ${ALBA_CLASSES.textPrimary}`}
              >
                {item.displayLabel}
              </span>
              <span
                data-testid={`explorer-pill-subtitle-${item.id}`}
                className={`text-xs sm:text-sm leading-snug line-clamp-2 ${ALBA_CLASSES.textMuted}`}
              >
                {item.shortHint}
              </span>
            </span>
          </button>
        </Card>
      </motion.div>
    </motion.div>
  );
};

interface TrainingExplorerPillNavProps {
  items: TrainingExplorerPillMeta[];
  activeId?: TrainingExplorerPillId | null;
  summaryText?: string;
  onSelect: (id: TrainingExplorerPillId) => void;
}

export const TrainingExplorerPillNav: React.FC<TrainingExplorerPillNavProps> = ({
  items,
  activeId = null,
  summaryText,
  onSelect,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const initialIndex = Math.max(
    0,
    activeId ? items.findIndex((item) => item.id === activeId) : 0
  );

  const [centeredIndex, setCenteredIndex] = useState<number>(initialIndex);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [isDragging, setIsDragging] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const glideFrameRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({ active: false, startX: 0, startScrollLeft: 0, moved: false });

  // Raw continuous index (0 .. items.length - 1) and spring-smoothed value for liquid 60/120fps feel
  const rawIndex = useMotionValue(initialIndex);
  const smoothIndex = useSpring(rawIndex, SCROLL_PHYSICS_SPRING);
  const rawProgress = useMotionValue(
    items.length > 1 ? initialIndex / (items.length - 1) : 1
  );
  const smoothProgress = useSpring(rawProgress, PROGRESS_SPRING);

  const stopGlideAnimation = useCallback(() => {
    if (glideFrameRef.current !== null) {
      cancelAnimationFrame(glideFrameRef.current);
      glideFrameRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopGlideAnimation();
  }, [stopGlideAnimation]);

  const computeNearestIndexFromTrack = useCallback(() => {
    const track = trackRef.current;
    if (!track || items.length === 0) return;

    const trackRect = track.getBoundingClientRect();
    const viewportCenter = trackRect.left + trackRect.width / 2;

    let closestIdx = 0;
    let closestDist = Number.POSITIVE_INFINITY;
    const centers: number[] = [];

    for (let i = 0; i < items.length; i++) {
      const cardEl = cardRefs.current[i];
      if (!cardEl) continue;
      const rect = cardEl.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      centers[i] = center;
      const dist = Math.abs(center - viewportCenter);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }

    // Compute continuous fractional index between neighboring cards for silky interpolation
    let fractional = closestIdx;
    if (centers.length >= 2 && trackRect.width > 0) {
      const currentCenter = centers[closestIdx];
      if (currentCenter !== undefined) {
        if (viewportCenter > currentCenter && closestIdx < items.length - 1) {
          const nextCenter = centers[closestIdx + 1];
          if (nextCenter !== undefined && nextCenter > currentCenter) {
            fractional =
              closestIdx +
              Math.min(1, Math.max(0, (viewportCenter - currentCenter) / (nextCenter - currentCenter)));
          }
        } else if (viewportCenter < currentCenter && closestIdx > 0) {
          const prevCenter = centers[closestIdx - 1];
          if (prevCenter !== undefined && currentCenter > prevCenter) {
            fractional =
              closestIdx -
              Math.min(1, Math.max(0, (currentCenter - viewportCenter) / (currentCenter - prevCenter)));
          }
        }
      }
    } else {
      const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
      if (track.scrollWidth > track.clientWidth) {
        fractional = (track.scrollLeft / maxScroll) * Math.max(1, items.length - 1);
        closestIdx = Math.round(fractional);
      }
    }

    rawIndex.set(fractional);
    rawProgress.set(
      items.length > 1 ? Math.max(0, Math.min(1, fractional / (items.length - 1))) : 1
    );
    setCenteredIndex((prev) => (prev === closestIdx ? prev : closestIdx));
  }, [items.length, rawIndex, rawProgress]);

  const glideToIndex = useCallback(
    (targetIdx: number, instant = false) => {
      const clamped = Math.max(0, Math.min(items.length - 1, targetIdx));
      setCenteredIndex(clamped);
      rawIndex.set(clamped);
      rawProgress.set(items.length > 1 ? clamped / (items.length - 1) : 1);

      const track = trackRef.current;
      const cardEl = cardRefs.current[clamped];
      if (!track || !cardEl) return;

      const targetScrollLeft = Math.max(
        0,
        cardEl.offsetLeft - (track.clientWidth - cardEl.offsetWidth) / 2
      );

      stopGlideAnimation();

      if (instant || reducedMotion || typeof window === 'undefined') {
        track.scrollLeft = targetScrollLeft;
        return;
      }

      const startLeft = track.scrollLeft;
      const delta = targetScrollLeft - startLeft;
      if (Math.abs(delta) < 1) return;

      const durationMs = Math.min(540, Math.max(300, Math.abs(delta) * 0.45));
      const startTime = performance.now();

      // Quintic ease-out for ultra-silky deceleration ("Too Smooth")
      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - t, 4);
        track.scrollLeft = startLeft + delta * eased;
        if (t < 1) {
          glideFrameRef.current = requestAnimationFrame(step);
        } else {
          glideFrameRef.current = null;
        }
      };

      glideFrameRef.current = requestAnimationFrame(step);
    },
    [items.length, rawIndex, rawProgress, reducedMotion, stopGlideAnimation]
  );

  // Sync initial centered index if activeId changes externally
  useEffect(() => {
    if (!activeId) return;
    const found = items.findIndex((item) => item.id === activeId);
    if (found >= 0) {
      glideToIndex(found, true);
    }
  }, [activeId, items, glideToIndex]);

  const handleImageError = useCallback((id: TrainingExplorerPillId) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  // Desktop mouse drag-to-scroll (touch uses native inertial scrolling)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const track = trackRef.current;
    if (!track) return;
    stopGlideAnimation();
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: track.scrollLeft,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const track = trackRef.current;
    if (!track) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 6) {
      dragStateRef.current.moved = true;
    }
    track.scrollLeft = dragStateRef.current.startScrollLeft - dx * 1.15;
    computeNearestIndexFromTrack();
  };

  const handlePointerUpOrCancel = () => {
    if (!dragStateRef.current.active) return;
    const wasMoved = dragStateRef.current.moved;
    dragStateRef.current.active = false;
    setIsDragging(false);
    if (wasMoved) {
      computeNearestIndexFromTrack();
      // Reset moved flag after click tick so drag doesn't accidentally open card
      window.setTimeout(() => {
        dragStateRef.current.moved = false;
      }, 60);
    }
  };

  // Smooth horizontal wheel translation for trackpads/mice
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && Math.abs(e.deltaY) > 4) {
      stopGlideAnimation();
      track.scrollLeft += e.deltaY * 0.9;
      computeNearestIndexFromTrack();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = items.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      glideToIndex(nextIdx);
      buttonRefs.current[nextIdx]?.focus();
    }
  };

  const activeCenteredItem = items[centeredIndex] || items[0];

  return (
    <section
      aria-label="Secciones de entrenamiento"
      data-testid="training-explorer-pill-nav"
      data-layout="carousel"
      data-motion-mode={reducedMotion ? 'reduced' : 'too-smooth'}
      className="space-y-4"
    >
      {/* Encabezado limpio con tokens del tema y controles del carrusel */}
      <header
        data-testid="training-explorer-header"
        className="flex flex-wrap items-end justify-between gap-3"
      >
        <div className="space-y-1 min-w-0">
          <h1
            className={`font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight ${ALBA_CLASSES.textPrimary}`}
          >
            Entrenamiento
          </h1>
          <p className={`text-xs sm:text-sm leading-snug ${ALBA_CLASSES.textMuted}`}>
            Desliza las tarjetas y toca cualquiera para abrir tu espacio dedicado.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {summaryText && (
            <p
              className={`hidden sm:block text-xs font-mono-num font-semibold ${ALBA_CLASSES.textMuted} mr-1`}
            >
              {summaryText}
            </p>
          )}
          <button
            type="button"
            data-testid="explorer-scroll-prev"
            aria-label="Tarjeta anterior"
            onClick={() => glideToIndex((centeredIndex - 1 + items.length) % items.length)}
            className={`min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] ${ALBA_CLASSES.textPrimary} hover:border-[#F04E23] hover:text-[#F04E23] flex items-center justify-center transition-colors ${
              reducedMotion ? '' : 'active:scale-[0.96]'
            }`}
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="explorer-scroll-next"
            aria-label="Tarjeta siguiente"
            onClick={() => glideToIndex((centeredIndex + 1) % items.length)}
            className={`min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] ${ALBA_CLASSES.textPrimary} hover:border-[#F04E23] hover:text-[#F04E23] flex items-center justify-center transition-colors ${
              reducedMotion ? '' : 'active:scale-[0.96]'
            }`}
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Carrusel horizontal fluido ("Too Smooth") sin contenedor oscuro envolvente */}
      <div className="relative -mx-4 sm:-mx-6 lg:-mx-8">
        <div
          ref={trackRef}
          role="navigation"
          aria-label="Opciones de Entrenamiento"
          data-testid="explorer-pill-scroll-track"
          onScroll={computeNearestIndexFromTrack}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onPointerLeave={handlePointerUpOrCancel}
          onWheel={handleWheel}
          className={[
            'flex items-stretch gap-3 sm:gap-4 overflow-x-auto no-scrollbar',
            'px-[12vw] sm:px-8 lg:px-10 py-2',
            isDragging ? 'cursor-grabbing snap-none' : 'cursor-grab snap-x snap-mandatory',
            reducedMotion ? '' : 'scroll-smooth',
            'touch-pan-x',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {items.map((item, idx) => (
            <ExplorerCarouselCard
              key={item.id}
              item={item}
              index={idx}
              totalCount={items.length}
              smoothIndex={smoothIndex}
              isCentered={idx === centeredIndex}
              isSelected={activeId !== null && item.id === activeId}
              imgFailed={Boolean(failedImages[item.id])}
              reducedMotion={reducedMotion}
              registerCardEl={(el) => {
                cardRefs.current[idx] = el;
              }}
              registerButtonEl={(el) => {
                buttonRefs.current[idx] = el;
              }}
              onImageError={() => handleImageError(item.id)}
              onSelect={() => {
                if (dragStateRef.current.moved) return;
                glideToIndex(idx);
                onSelect(item.id);
              }}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            />
          ))}
        </div>
      </div>

      {/* Barra de progreso líquida + puntos indicadores interactivos */}
      <div className="flex flex-col items-center gap-2.5 pt-1">
        <div className="w-full max-w-xs h-1 rounded-full bg-[var(--alba-hairline)] overflow-hidden">
          <motion.div
            data-testid="explorer-smooth-progress-bar"
            style={{
              scaleX: reducedMotion
                ? items.length > 1
                  ? (centeredIndex + 1) / items.length
                  : 1
                : smoothProgress,
              transformOrigin: '0% 50%',
            }}
            className="h-full w-full rounded-full bg-[#F04E23] will-change-transform"
          />
        </div>

        <div
          className="flex items-center justify-center gap-1 flex-wrap"
          aria-label="Indicadores del carrusel"
        >
          {items.map((item, idx) => {
            const isCurrent = idx === centeredIndex;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`explorer-dot-${item.id}`}
                aria-label={`Ir a ${item.label}`}
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => glideToIndex(idx)}
                className="min-h-[44px] min-w-[28px] px-1 flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#F04E23]"
              >
                <motion.span
                  layout={!reducedMotion}
                  transition={reducedMotion ? { duration: 0 } : TOO_SMOOTH_SPRING}
                  className={`block h-2 rounded-full transition-colors duration-200 ${
                    isCurrent
                      ? 'w-6 bg-[#F04E23]'
                      : 'w-2 bg-[var(--alba-hairline-strong)] hover:bg-[#F04E23]/60'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {activeCenteredItem && (
          <p className={`text-xs font-medium ${ALBA_CLASSES.textMuted} text-center`}>
            <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
              {activeCenteredItem.label}
            </span>
            {' · '}
            <span className="font-mono-num">
              {centeredIndex + 1}/{items.length}
            </span>
            {summaryText ? ` · ${summaryText}` : ''}
          </p>
        )}
      </div>
    </section>
  );
};

interface TrainingExclusiveAreaProps {
  activeMeta: TrainingExplorerPillMeta;
  onBack: () => void;
  children: React.ReactNode;
}

export const TrainingExclusiveArea: React.FC<TrainingExclusiveAreaProps> = ({
  activeMeta,
  onBack,
  children,
}) => {
  const reducedMotion = useReducedMotionPreference();

  return (
    <section
      data-testid="training-exclusive-area"
      data-active-section={activeMeta.id}
      aria-label={`Pantalla individual: ${activeMeta.sectionTitle}`}
      className="space-y-5"
    >
      <Card
        as="div"
        padding="none"
        data-testid="training-exclusive-header"
        className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-testid="training-back-to-explorer-btn"
            onClick={onBack}
            aria-label="Volver al menú de Entrenamiento"
            className={`min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] ${ALBA_CLASSES.textPrimary} hover:border-[#F04E23] hover:text-[#F04E23] ${
              reducedMotion ? '' : 'active:scale-[0.98] transition-all'
            } inline-flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Volver</span>
          </button>

          <div className="w-10 h-10 rounded-xl bg-[#F04E23]/12 border border-[#F04E23]/30 text-[#F04E23] hidden sm:flex items-center justify-center shrink-0">
            {activeMeta.icon}
          </div>

          <div className="min-w-0">
            <h2
              className={`font-display text-base sm:text-lg font-extrabold tracking-tight leading-tight ${ALBA_CLASSES.textPrimary}`}
            >
              {activeMeta.sectionTitle}
            </h2>
            <p className={`text-xs mt-0.5 leading-snug ${ALBA_CLASSES.textMuted}`}>
              {activeMeta.sectionSubtitle}
            </p>
          </div>
        </div>

        {activeMeta.metaText && (
          <p className={`text-xs font-mono-num font-semibold ${ALBA_CLASSES.textMuted} shrink-0`}>
            {activeMeta.metaText}
          </p>
        )}
      </Card>

      <motion.div
        key={activeMeta.id}
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reducedMotion ? { duration: 0 } : TOO_SMOOTH_SPRING}
        className="space-y-5 will-change-transform"
      >
        {children}
      </motion.div>
    </section>
  );
};
