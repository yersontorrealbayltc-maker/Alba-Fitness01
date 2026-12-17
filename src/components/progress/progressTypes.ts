export type ProgressTabId = 'resumen' | 'fuerza' | 'cuerpo' | 'habitos' | 'logros';

export type ProgressGlobalPeriod = '7d' | '30d' | '90d';

export type ProgressSheetId =
  | 'exercise-1rm'
  | 'muscle-map'
  | 'weekly-load'
  | 'strength-levels'
  | 'calisthenics-skills'
  | 'lift-logbook-analytics'
  | 'body-weight'
  | 'body-measurements'
  | 'bmi-height'
  | 'nutrition-macros'
  | 'daily-checkin-sleep'
  | 'cloud-hydration'
  | 'attendance-calendar'
  | 'weekly-attendance'
  | 'profile-analytics'
  | 'challenges'
  | 'achievements'
  | 'monthly-report'
  | 'data-portability';

export interface ProgressSheetRequest {
  id: ProgressSheetId;
  title: string;
  subtitle?: string;
}

export const PROGRESS_TABS: ReadonlyArray<{ id: ProgressTabId; label: string }> = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'fuerza', label: 'Fuerza' },
  { id: 'cuerpo', label: 'Cuerpo' },
  { id: 'habitos', label: 'Hábitos' },
  { id: 'logros', label: 'Logros' },
];

export const GLOBAL_PERIOD_OPTIONS: ReadonlyArray<{
  id: ProgressGlobalPeriod;
  label: string;
  days: number;
}> = [
  { id: '7d', label: '7d', days: 7 },
  { id: '30d', label: '30d', days: 30 },
  { id: '90d', label: '90d', days: 90 },
];

const VALID_TAB_SET = new Set<string>(PROGRESS_TABS.map((t) => t.id));

export function getProgressTabStorageKey(uid: string): string {
  return `alba_progress_active_tab_${uid || 'anon'}`;
}

export function getStoredProgressTab(uid: string): ProgressTabId {
  if (!uid || typeof window === 'undefined') return 'resumen';
  try {
    const raw = window.localStorage.getItem(getProgressTabStorageKey(uid));
    if (raw && VALID_TAB_SET.has(raw)) {
      return raw as ProgressTabId;
    }
  } catch {
    // Ignore storage access restrictions (private mode / quota)
  }
  return 'resumen';
}

export function saveStoredProgressTab(uid: string, tab: ProgressTabId): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getProgressTabStorageKey(uid), tab);
  } catch {
    // Ignore storage access restrictions
  }
}

export function getPeriodDays(period: ProgressGlobalPeriod): number {
  if (period === '7d') return 7;
  if (period === '30d') return 30;
  return 90;
}

export function isDateKeyWithinPeriod(
  dateKey: string,
  period: ProgressGlobalPeriod,
  todayKey: string
): boolean {
  if (!dateKey || !todayKey) return false;
  const days = getPeriodDays(period);
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [dy, dm, dd] = dateKey.split('-').map(Number);
  if (!ty || !tm || !td || !dy || !dm || !dd) return false;
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(dy, dm - 1, dd);
  const diffDays = Math.floor((todayUtc - targetUtc) / 86_400_000);
  return diffDays >= 0 && diffDays < days;
}
