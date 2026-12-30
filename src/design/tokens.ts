/**
 * Alba Fitness — Sistema de Diseño (Fase 2)
 *
 * Única fuente de verdad para colores, fondos, texto, semántica,
 * tipografía (máximo 5 tamaños, mínimo 12 px), objetivos táctiles (>= 44 px,
 * botones estándar 48 px) y animaciones (150–300 ms respetando reducir movimiento).
 * El naranja #F04E23 es el único color de acción principal.
 */

export const ALBA_TOKENS = {
  colors: {
    brand: {
      accent: '#F04E23',
      accentHover: '#DC4118',
      accentSoftLight: 'rgba(240, 78, 35, 0.12)',
      accentSoftDark: 'rgba(240, 78, 35, 0.18)',
      onAccent: '#FFFFFF',
    },
    light: {
      // 4 fondos
      canvas: '#F7F7F8',
      surface: '#FFFFFF',
      surfaceSubtle: '#F4F4F5',
      surfaceElevated: '#141418',
      // 3 colores de texto
      ink: '#09090B',
      inkSecondary: '#3F3F46',
      inkMuted: '#52525B',
      // Bordes y pistas
      border: 'rgba(24, 24, 27, 0.09)',
      borderStrong: 'rgba(24, 24, 27, 0.16)',
      ringTrack: 'rgba(24, 24, 27, 0.09)',
      // Semánticos (éxito, aviso, error)
      success: '#15803D',
      warning: '#B45309',
      danger: '#B91C1C',
    },
    dark: {
      // 4 fondos
      canvas: '#09090B',
      surface: '#121215',
      surfaceSubtle: '#18181B',
      surfaceElevated: '#1C1C22',
      // 3 colores de texto
      ink: '#FAFAFA',
      inkSecondary: '#D4D4D8',
      inkMuted: '#A1A1AA',
      // Bordes y pistas
      border: 'rgba(255, 255, 255, 0.09)',
      borderStrong: 'rgba(255, 255, 255, 0.16)',
      ringTrack: 'rgba(255, 255, 255, 0.11)',
      // Semánticos (éxito, aviso, error)
      success: '#4ADE80',
      warning: '#FBBF24',
      danger: '#F87171',
    },
    semantic: {
      success: '#15803D',
      successDark: '#4ADE80',
      warning: '#B45309',
      warningDark: '#FBBF24',
      danger: '#B91C1C',
      dangerDark: '#F87171',
    },
  },
  spacing: {
    xs: '4px',
    sm: '8px',
    md: '16px',
    lg: '24px',
    xl: '32px',
  },
  radii: {
    sm: '12px',
    md: '16px',
    lg: '22px',
    xl: '28px',
    full: '9999px',
  },
  shadows: {
    none: 'none',
    cardLight: '0 1px 2px rgba(9, 9, 11, 0.04), 0 12px 30px -22px rgba(9, 9, 11, 0.16)',
    cardDark: 'inset 0 1px 0 rgba(255, 255, 255, 0.045), 0 18px 40px -24px rgba(0, 0, 0, 0.82)',
    subtleLight: '0 1px 2px rgba(9, 9, 11, 0.04)',
    subtleDark: '0 2px 8px rgba(0, 0, 0, 0.35)',
  },
  typography: {
    fontDisplay: "'Outfit', system-ui, -apple-system, sans-serif",
    fontSans: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    fontMono: "'JetBrains Mono', ui-monospace, monospace",
    minPx: 12,
    // Máximo 5 tamaños de letra, ninguno menor de 12 px
    sizes: {
      xs: '12px',
      sm: '14px',
      base: '16px',
      lg: '20px',
      xl: '28px',
    },
    lineHeights: {
      tight: '1.15',
      snug: '1.3',
      normal: '1.5',
    },
  },
  touch: {
    minTouchTargetPx: 44,
    minButtonHeightPx: 48,
    minButtonHeight: '48px',
    listItemMinHeight: '56px',
  },
  motion: {
    fastMs: 150,
    normalMs: 220,
    slowMs: 280,
    fastSec: 0.15,
    normalSec: 0.22,
    slowSec: 0.28,
    reducedSec: 0.01,
  },
} as const;

export type AlbaTokens = typeof ALBA_TOKENS;

/**
 * Clases utilitarias derivadas directamente de ALBA_TOKENS y variables CSS
 * de src/index.css para mantener coherencia visual entre modo claro y oscuro.
 */
export const ALBA_CLASSES = {
  surfaceCanvas: 'bg-[var(--alba-canvas)]',
  surfaceCard:
    'bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)]',
  surfaceSubtle:
    'bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] rounded-[var(--alba-radius-lg)]',
  surfaceElevatedDark:
    'bg-[var(--alba-surface-elevated)] text-[#FAFAFA] border border-white/10 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.65)] rounded-[var(--alba-radius-lg)]',
  textPrimary: 'text-[var(--alba-ink)]',
  textSecondary: 'text-[var(--alba-ink-secondary)]',
  textMuted: 'text-[var(--alba-ink-muted)]',
  textAccent: 'text-[var(--alba-accent)]',
  bgAccent: 'bg-[var(--alba-accent)]',
  bgAccentSoft: 'bg-[var(--alba-accent-soft)]',
  statusOkBanner:
    'rounded-[var(--alba-radius-md)] border border-[var(--alba-status-ok)]/30 bg-[var(--alba-status-ok-bg)] text-[var(--alba-status-ok)]',
  statusWarnBanner:
    'rounded-[var(--alba-radius-md)] border border-[var(--alba-status-warn)]/35 bg-[var(--alba-status-warn-bg)] text-[var(--alba-status-warn)]',
  statusDangerBanner:
    'rounded-[var(--alba-radius-md)] border border-[var(--alba-status-danger)]/35 bg-[var(--alba-status-danger-bg)] text-[var(--alba-status-danger)]',
  hairlineDivider: 'divide-y divide-[var(--alba-hairline)]',
  touchTarget: 'min-h-[48px]',
  touchTargetCompact: 'min-h-[44px]',
  textMin: 'text-xs', // 12px mínimo estricto
} as const;
