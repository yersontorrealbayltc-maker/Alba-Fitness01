import React from 'react';
import { ALBA_TOKENS } from '../../design/tokens';
import {
  MUSCLE_REGION_LABELS,
  MuscleRegionId,
} from '../../utils/routineBuilderUtils';

export type MuscleMapViewMode = 'both' | 'auto' | 'front' | 'back' | 'legs';

export interface MuscleMapSvgProps {
  primaryMuscles: MuscleRegionId[];
  secondaryMuscles?: MuscleRegionId[];
  muscleColors?: Partial<Record<MuscleRegionId, string>>;
  compact?: boolean;
  viewMode?: MuscleMapViewMode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
  selectedMuscle?: MuscleRegionId | null;
  onSelectMuscle?: (muscleId: MuscleRegionId) => void;
  className?: string;
}

const DEFAULT_INACTIVE_FILL = 'rgba(130, 138, 150, 0.24)';
const DEFAULT_BODY_OUTLINE = 'rgba(130, 138, 150, 0.14)';
const PRIMARY_FILL = ALBA_TOKENS.colors.brand.accent;
const SECONDARY_FILL = 'rgba(240, 78, 35, 0.28)';

const LEG_FRONT_MUSCLES: MuscleRegionId[] = ['cuadriceps', 'aductores'];
const LEG_BACK_MUSCLES: MuscleRegionId[] = ['gluteo', 'isquios', 'gemelos'];
const UPPER_BACK_MUSCLES: MuscleRegionId[] = ['dorsal', 'trapecio', 'lumbar', 'triceps'];

export function resolveAutoMuscleView(
  primaryMuscles: MuscleRegionId[],
  secondaryMuscles: MuscleRegionId[] = []
): 'front' | 'back' | 'legs_front' | 'legs_back' {
  const pool = primaryMuscles.length > 0 ? primaryMuscles : secondaryMuscles;
  if (pool.length === 0) return 'front';

  let legFront = 0;
  let legBack = 0;
  let upperBack = 0;
  let upperFront = 0;

  for (const m of pool) {
    if (LEG_FRONT_MUSCLES.includes(m)) legFront += 1;
    else if (LEG_BACK_MUSCLES.includes(m)) legBack += 1;
    else if (UPPER_BACK_MUSCLES.includes(m)) upperBack += 1;
    else upperFront += 1;
  }

  const totalLegs = legFront + legBack;
  const totalUpper = upperFront + upperBack;

  if (totalLegs > 0 && totalLegs >= totalUpper) {
    return legBack > legFront ? 'legs_back' : 'legs_front';
  }
  if (upperBack > upperFront) {
    return 'back';
  }
  return 'front';
}

export const MuscleMapSvg: React.FC<MuscleMapSvgProps> = ({
  primaryMuscles,
  secondaryMuscles = [],
  muscleColors,
  compact = false,
  viewMode = 'both',
  size,
  interactive = false,
  selectedMuscle = null,
  onSelectMuscle,
  className = '',
}) => {
  const primarySet = new Set(primaryMuscles);
  const secondarySet = new Set(secondaryMuscles);

  const resolvedSingleView =
    viewMode === 'auto'
      ? resolveAutoMuscleView(primaryMuscles, secondaryMuscles)
      : viewMode === 'legs'
      ? resolveAutoMuscleView(
          primaryMuscles.filter((m) => LEG_FRONT_MUSCLES.includes(m) || LEG_BACK_MUSCLES.includes(m)),
          secondaryMuscles
        ) === 'legs_back'
        ? 'legs_back'
        : 'legs_front'
      : viewMode === 'back'
      ? 'back'
      : viewMode === 'front'
      ? 'front'
      : null;

  const viewBox =
    resolvedSingleView === 'front'
      ? '14 8 92 200'
      : resolvedSingleView === 'back'
      ? '154 8 92 200'
      : resolvedSingleView === 'legs_front'
      ? '24 100 72 106'
      : resolvedSingleView === 'legs_back'
      ? '164 100 72 104'
      : '0 0 260 225';

  const getFill = (region: MuscleRegionId): string => {
    const custom = muscleColors?.[region];
    if (custom) return custom;
    if (primarySet.has(region)) return PRIMARY_FILL;
    if (secondarySet.has(region)) return SECONDARY_FILL;
    return DEFAULT_INACTIVE_FILL;
  };

  const getStroke = (region: MuscleRegionId): string => {
    if (selectedMuscle === region) return '#FFFFFF';
    if (primarySet.has(region) || muscleColors?.[region]) return 'rgba(255,255,255,0.4)';
    return 'rgba(120,128,140,0.35)';
  };

  const regionProps = (region: MuscleRegionId) => {
    const interactiveProps = interactive
      ? {
          role: 'button' as const,
          tabIndex: 0,
          'aria-label': MUSCLE_REGION_LABELS[region],
          'aria-pressed': selectedMuscle === region,
          onClick: () => onSelectMuscle?.(region),
          onKeyDown: (e: React.KeyboardEvent<SVGElement>) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectMuscle?.(region);
            }
          },
          style: { cursor: 'pointer' },
        }
      : {};

    return {
      'data-muscle': region,
      fill: getFill(region),
      stroke: getStroke(region),
      strokeWidth: selectedMuscle === region ? 1.8 : 0.9,
      className: interactive
        ? 'transition-opacity hover:opacity-90 focus-visible:outline-none'
        : undefined,
      ...interactiveProps,
    };
  };

  const svgSizeClass = (() => {
    if (size === 'xs') return 'w-11 h-11 shrink-0 select-none';
    if (size === 'sm') {
      return resolvedSingleView
        ? 'w-[86px] h-[136px] shrink-0 select-none'
        : 'w-[116px] h-[98px] shrink-0 select-none';
    }
    if (size === 'md') {
      return resolvedSingleView
        ? 'w-[112px] h-[168px] shrink-0 select-none'
        : 'w-full max-w-[240px] h-auto select-none';
    }
    if (size === 'lg') {
      return resolvedSingleView
        ? 'w-[136px] h-[196px] shrink-0 select-none'
        : 'w-full max-w-[300px] h-auto select-none';
    }
    if (resolvedSingleView) {
      return compact
        ? 'w-[88px] h-[138px] shrink-0 select-none'
        : 'w-[116px] h-[176px] shrink-0 select-none';
    }
    return compact
      ? 'w-[116px] h-[98px] shrink-0 select-none'
      : 'w-full max-w-[300px] h-auto select-none';
  })();

  const showDualLabels = !compact && !resolvedSingleView;
  const figureTranslate = compact || resolvedSingleView ? 'translate(0, -4)' : 'translate(0, 4)';

  return (
    <div
      data-view-mode={resolvedSingleView || 'both'}
      className={`inline-flex flex-col items-center justify-center ${className}`}
    >
      <svg
        viewBox={viewBox}
        role="img"
        aria-label={
          resolvedSingleView
            ? `Mapa muscular focalizado (${resolvedSingleView}) Alba Fitness`
            : 'Mapa muscular frontal y posterior Alba Fitness'
        }
        className={svgSizeClass}
      >
        {/* Subtle labels when showing both silhouettes in full mode */}
        {showDualLabels && (
          <>
            <text
              x="60"
              y="12"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="currentColor"
              opacity="0.55"
            >
              FRONTAL
            </text>
            <text
              x="200"
              y="12"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="currentColor"
              opacity="0.55"
            >
              POSTERIOR
            </text>
          </>
        )}

        {/* ==================== FRONT SILHOUETTE (center x = 60) ==================== */}
        <g transform={figureTranslate}>
          {/* Head & neck frame */}
          <circle cx="60" cy="24" r="10.5" fill={DEFAULT_BODY_OUTLINE} stroke="rgba(130,138,150,0.3)" strokeWidth="0.9" />
          <path d="M54 34 L66 34 L68 41 L52 41 Z" fill={DEFAULT_BODY_OUTLINE} />

          {/* Hombros (Front Delts) */}
          <g {...regionProps('hombros')}>
            <path d="M40 42 C32 43 29 51 31 59 L40 57 L43 44 Z" />
            <path d="M80 42 C88 43 91 51 89 59 L80 57 L77 44 Z" />
          </g>

          {/* Pecho (Pectorals) */}
          <g {...regionProps('pecho')}>
            <path d="M43 44 L59 44 L59 64 C52 65 44 63 41 57 Z" />
            <path d="M77 44 L61 44 L61 64 C68 65 76 63 79 57 Z" />
          </g>

          {/* Bíceps */}
          <g {...regionProps('biceps')}>
            <path d="M31 60 L39 59 L37 83 L28 81 Z" />
            <path d="M89 60 L81 59 L83 83 L92 81 Z" />
          </g>

          {/* Antebrazo */}
          <g {...regionProps('antebrazo')}>
            <path d="M27 84 L36 85 L31 112 L23 109 Z" />
            <path d="M93 84 L84 85 L89 112 L97 109 Z" />
          </g>

          {/* Abdomen */}
          <g {...regionProps('abdomen')}>
            <rect x="49" y="66" width="10" height="10" rx="2" />
            <rect x="61" y="66" width="10" height="10" rx="2" />
            <rect x="49" y="78" width="10" height="10" rx="2" />
            <rect x="61" y="78" width="10" height="10" rx="2" />
            <path d="M50 90 L70 90 L66 108 L54 108 Z" />
          </g>

          {/* Oblicuos */}
          <g {...regionProps('oblicuos')}>
            <path d="M41 62 L47 66 L47 103 L41 98 Z" />
            <path d="M79 62 L73 66 L73 103 L79 98 Z" />
          </g>

          {/* Aductores */}
          <g {...regionProps('aductores')}>
            <path d="M51 113 L58 113 L56 144 L49 138 Z" />
            <path d="M69 113 L62 113 L64 144 L71 138 Z" />
          </g>

          {/* Cuádriceps */}
          <g {...regionProps('cuadriceps')}>
            <path d="M40 109 L50 112 L48 154 L36 152 C35 137 36 121 40 109 Z" />
            <path d="M80 109 L70 112 L72 154 L84 152 C85 137 84 121 80 109 Z" />
          </g>

          {/* Knees & Lower legs frame + anterior calves hint */}
          <path d="M37 157 L48 157 L46 204 L38 204 Z" fill={DEFAULT_BODY_OUTLINE} />
          <path d="M83 157 L72 157 L74 204 L82 204 Z" fill={DEFAULT_BODY_OUTLINE} />
        </g>

        {/* ==================== BACK SILHOUETTE (center x = 200) ==================== */}
        <g transform={figureTranslate}>
          {/* Head frame */}
          <circle cx="200" cy="24" r="10.5" fill={DEFAULT_BODY_OUTLINE} stroke="rgba(130,138,150,0.3)" strokeWidth="0.9" />

          {/* Trapecio */}
          <g {...regionProps('trapecio')}>
            <path d="M192 34 L208 34 L218 45 L200 62 L182 45 Z" />
          </g>

          {/* Hombros (Rear Delts - shares hombros region) */}
          <g {...regionProps('hombros')}>
            <path d="M180 43 C172 45 170 53 172 60 L181 58 L183 46 Z" />
            <path d="M220 43 C228 45 230 53 228 60 L219 58 L217 46 Z" />
          </g>

          {/* Tríceps */}
          <g {...regionProps('triceps')}>
            <path d="M171 61 L179 60 L177 84 L168 82 Z" />
            <path d="M229 61 L221 60 L223 84 L232 82 Z" />
          </g>

          {/* Antebrazo posterior */}
          <g {...regionProps('antebrazo')}>
            <path d="M167 85 L176 86 L171 112 L163 109 Z" />
            <path d="M233 85 L224 86 L229 112 L237 109 Z" />
          </g>

          {/* Dorsal */}
          <g {...regionProps('dorsal')}>
            <path d="M182 49 L199 63 L199 88 L185 88 C181 74 180 61 182 49 Z" />
            <path d="M218 49 L201 63 L201 88 L215 88 C219 74 220 61 218 49 Z" />
          </g>

          {/* Lumbar */}
          <g {...regionProps('lumbar')}>
            <path d="M188 89 L212 89 L210 105 L190 105 Z" />
          </g>

          {/* Glúteo */}
          <g {...regionProps('gluteo')}>
            <path d="M181 106 L199 106 L199 126 C189 128 180 124 179 115 Z" />
            <path d="M219 106 L201 106 L201 126 C211 128 220 124 221 115 Z" />
          </g>

          {/* Isquios */}
          <g {...regionProps('isquios')}>
            <path d="M181 128 L197 128 L194 156 L179 154 Z" />
            <path d="M219 128 L203 128 L206 156 L221 154 Z" />
          </g>

          {/* Gemelos */}
          <g {...regionProps('gemelos')}>
            <path d="M179 159 L193 159 L191 196 L180 196 C177 183 177 170 179 159 Z" />
            <path d="M221 159 L207 159 L209 196 L220 196 C223 183 223 170 221 159 Z" />
          </g>
        </g>
      </svg>

      {interactive && selectedMuscle && (
        <p className="mt-1 text-xs font-semibold text-[#F04E23]">
          Zona seleccionada: {MUSCLE_REGION_LABELS[selectedMuscle]}
        </p>
      )}
    </div>
  );
};
