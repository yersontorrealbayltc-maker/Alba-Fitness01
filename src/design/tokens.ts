/**
 * Alba Fitness — Sistema de Diseño (Etapa 1)
 *
 * Única fuente de verdad para colores, espaciado, radios, sombras,
 * tipografía (mínimo 12 px) y objetivos táctiles (botones >= 48 px).
 * El acento naranja #F04E23 se reserva exclusivamente para acciones
 * principales y datos clave.
 */

export const ALBA_TOKENS = {
  colors: {
    brand: {
      accent: '#F04E23',
      accentHover: '#DC4118',
      accentSoftLight: 'rgba(240, 78, 35, 0.10)',
      accentSoftDark: 'rgba(240, 78, 35, 0.16)',
      onAccent: '#FFFFFF',
    },
    light: {
      canvas: '#F5F5F3',
      surface: '#FFFFFF',
      surfaceSubtle: '#F0F0EC',
      ink: '#0F1115',
      inkSecondary: '#3E4450',
      inkMuted: '#5A606B',
      border: 'rgba(15, 17, 21, 0.08)',
      borderStrong: 'rgba(15, 17, 21, 0.15)',
      ringTrack: 'rgba(15, 17, 21, 0.09)',
    },
    dark: {
      canvas: '#090B0E',
      surface: '#12151B',
      surfaceSubtle: '#181C24',
      ink: '#F5F7FA',
      inkSecondary: '#D1D6DF',
      inkMuted: '#98A0AC',
      border: 'rgba(255, 255, 255, 0.09)',
      borderStrong: 'rgba(255, 255, 255, 0.16)',
      ringTrack: 'rgba(255, 255, 255, 0.12)',
    },
    semantic: {
      success: '#16A34A',
      successDark: '#34D399',
      warning: '#D97706',
      warningDark: '#FBBF24',
      danger: '#DC2626',
      dangerDark: '#F87171',
      info: '#0284C7',
      infoDark: '#38BDF8',
    },
  },
  spacing: {
    xs: '4px',
    sm: '8px',
    md: '16px',
    lg: '24px',
    xl: '32px',
    '2xl': '40px',
  },
  radii: {
    sm: '12px',
    md: '16px',
    lg: '24px',
    xl: '28px',
    full: '9999px',
  },
  shadows: {
    none: 'none',
    cardLight: '0 1px 2px rgba(15, 17, 21, 0.03), 0 10px 28px -20px rgba(15, 17, 21, 0.14)',
    cardDark: 'inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 16px 36px -24px rgba(0, 0, 0, 0.78)',
    subtleLight: '0 1px 2px rgba(15, 17, 21, 0.04)',
    subtleDark: '0 2px 8px rgba(0, 0, 0, 0.35)',
  },
  typography: {
    fontDisplay: "'Outfit', system-ui, -apple-system, sans-serif",
    fontSans: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    fontMono: "'JetBrains Mono', ui-monospace, monospace",
    minPx: 12,
    sizes: {
      xs: '12px',
      sm: '14px',
      base: '16px',
      lg: '20px',
      xl: '24px',
      metric: '32px',
      hero: '36px',
    },
    lineHeights: {
      tight: '1.12',
      snug: '1.3',
      normal: '1.5',
    },
  },
  touch: {
    minButtonHeightPx: 48,
    minButtonHeight: '48px',
    listItemMinHeight: '56px',
  },
} as const;

export type AlbaTokens = typeof ALBA_TOKENS;

/**
 * Clases utilitarias derivadas directamente de ALBA_TOKENS y variables CSS
 * de src/index.css para mantener coherencia visual entre modo claro y oscuro.
 */
export const ALBA_CLASSES = {
  surfaceCard:
    'bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)]',
  surfaceSubtle:
    'bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] rounded-[var(--alba-radius-lg)]',
  surfaceElevatedDark:
    'bg-[#11141B] text-[#F5F7FA] border border-white/10 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.65)] rounded-[var(--alba-radius-lg)]',
  textPrimary: 'text-[var(--alba-ink)]',
  textSecondary: 'text-[var(--alba-ink-secondary)]',
  textMuted: 'text-[var(--alba-ink-muted)]',
  textAccent: 'text-[#F04E23]',
  hairlineDivider: 'divide-y divide-[var(--alba-hairline)]',
  touchTarget: 'min-h-[48px]',
  textMin: 'text-xs', // 12px mínimo estricto
} as const;
