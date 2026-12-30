// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ALBA_TOKENS } from '../../src/design/tokens';
import type { MonetizationSettings, UserProfile } from '../../src/types';

let mockIsOnline = false;

vi.mock('../../src/hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => mockIsOnline,
}));

vi.mock('../../src/services/nutritionService', () => ({
  saveNutritionLogEntry: vi.fn(),
  subscribeNutritionLogs: vi.fn(() => () => {}),
}));

vi.mock('../../src/services/progressTelemetryService', () => ({
  saveDailyCheckIn: vi.fn(),
  saveHydrationLog: vi.fn(),
  subscribeDailyCheckIns: vi.fn(() => () => {}),
  subscribeHydrationLogs: vi.fn(() => () => {}),
}));

import { HomeDashboardView } from '../../src/components/HomeDashboardView';
import { NotificationsView } from '../../src/components/NotificationsView';
import { NutritionMacrosCard } from '../../src/components/NutritionMacrosCard';
import { ProgressView } from '../../src/components/ProgressView';

const TEST_PROFILE: UserProfile = {
  uid: 'u-phase2-1',
  displayName: 'Yerson Alba',
  username: 'yerson_alba',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  membershipTier: 'elite',
  role: 'user',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '',
  heightCm: 175,
  age: 28,
  sex: 'male',
};

const TEST_SETTINGS: MonetizationSettings = {
  adsEnabled: false,
  adTitle: 'Alba',
  adDescription: 'Desc',
  adCtaText: 'Ver',
  adTargetUrl: '',
  proPriceUsd: 7.99,
  proCheckoutUrl: '',
};

beforeEach(() => {
  mockIsOnline = false;
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('Fase 2 — Tokens de diseño y avisos sin conexión', () => {
  it('ALBA_TOKENS cumple: 1 acento #F04E23, 4 fondos, 3 textos, éxito/aviso/error, <=5 tamaños >=12px, botones >=44px y motion 150-300ms', () => {
    expect(ALBA_TOKENS.colors.brand.accent).toBe('#F04E23');

    // 4 fondos en claro y oscuro
    for (const mode of [ALBA_TOKENS.colors.light, ALBA_TOKENS.colors.dark]) {
      expect(mode.canvas).toBeTruthy();
      expect(mode.surface).toBeTruthy();
      expect(mode.surfaceSubtle).toBeTruthy();
      expect(mode.surfaceElevated).toBeTruthy();
      // 3 textos
      expect(mode.ink).toBeTruthy();
      expect(mode.inkSecondary).toBeTruthy();
      expect(mode.inkMuted).toBeTruthy();
      // 3 semánticos
      expect(mode.success).toBeTruthy();
      expect(mode.warning).toBeTruthy();
      expect(mode.danger).toBeTruthy();
    }

    // Máximo 5 tamaños de letra, ninguno < 12px
    const sizeValues = Object.values(ALBA_TOKENS.typography.sizes);
    expect(sizeValues.length).toBeLessThanOrEqual(5);
    for (const s of sizeValues) {
      expect(parseInt(s, 10)).toBeGreaterThanOrEqual(12);
    }

    // Botones >= 44px
    expect(ALBA_TOKENS.touch.minTouchTargetPx).toBeGreaterThanOrEqual(44);
    expect(ALBA_TOKENS.touch.minButtonHeightPx).toBeGreaterThanOrEqual(44);

    // Animaciones 150-300ms
    expect(ALBA_TOKENS.motion.fastMs).toBeGreaterThanOrEqual(150);
    expect(ALBA_TOKENS.motion.slowMs).toBeLessThanOrEqual(300);
  });

  it('Inicio muestra aviso sin conexión y exactamente 1 botón principal visible', () => {
    const { container } = render(
      <HomeDashboardView
        profile={TEST_PROFILE}
        effectiveTier="elite"
        proPriceUsd={7.99}
        logs={[]}
        routines={[]}
        liftLogs={[]}
        nutritionLogs={[]}
        weights={[]}
        quickCheckInBusy={false}
        onQuickCheckIn={vi.fn(async () => {})}
        onGoToTraining={vi.fn()}
        onGoToProgress={vi.fn()}
        onOpenNutritionScanner={vi.fn()}
        onGoToCommunity={vi.fn()}
        onOpenMembership={vi.fn()}
      />
    );

    expect(screen.getByTestId('home-offline-banner')).toBeTruthy();
    const primaryButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.className.split(/\s+/).includes('bg-[#F04E23]')
    );
    expect(primaryButtons.length).toBe(1);
  });

  it('Nutrición, Progreso y Notificaciones muestran aviso sin conexión cuando isOnline=false', () => {
    render(
      <>
        <NutritionMacrosCard
          userEmail="yerson@alba.app"
          profile={TEST_PROFILE}
          weights={[]}
          monetizationSettings={TEST_SETTINGS}
          onOpenMembership={vi.fn()}
          onSaveNutritionParams={vi.fn(async () => {})}
        />
        <ProgressView
          userEmail="yerson@alba.app"
          profile={TEST_PROFILE}
          logs={[]}
          weights={[]}
          liftLogs={[]}
          nutritionLogs={[]}
          routines={[]}
          monetizationSettings={TEST_SETTINGS}
          onSaveAttendance={vi.fn(async () => {})}
          onDeleteAttendance={vi.fn(async () => {})}
          onSaveWeight={vi.fn(async () => {})}
          onDeleteWeight={vi.fn(async () => {})}
          onSaveLift={vi.fn(async () => {})}
          onDeleteLift={vi.fn(async () => {})}
          onSaveHeight={vi.fn(async () => {})}
          onSaveNutritionParams={vi.fn(async () => {})}
          onOpenMembership={vi.fn()}
          onGoToTraining={vi.fn()}
          onGoToNotifications={vi.fn()}
          onShareToCommunity={vi.fn()}
          onShareToChat={vi.fn()}
        />
        <NotificationsView
          profile={TEST_PROFILE}
          logs={[]}
          notifications={[]}
          onUpdateReminderSettings={vi.fn(async () => {})}
          onCreateNotification={vi.fn(async () => {})}
          onMarkRead={vi.fn(async () => {})}
          onDeleteNotification={vi.fn(async () => {})}
          onGoToCalendar={vi.fn()}
        />
      </>
    );

    expect(screen.getByTestId('nutrition-offline-banner')).toBeTruthy();
    expect(screen.getByTestId('progress-offline-banner')).toBeTruthy();
    expect(screen.getByTestId('notifications-offline-banner')).toBeTruthy();
  });

  it('impide combinar dark:bg-white con dark:text-[var(--alba-ink)] (texto claro sobre fondo blanco en modo oscuro)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const rootDir = path.resolve(process.cwd(), 'src/components');

    const walk = (dir: string, acc: string[] = []): string[] => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, acc);
        else if (full.endsWith('.tsx') && !full.endsWith('.test.tsx')) acc.push(full);
      }
      return acc;
    };

    const violations: string[] = [];
    for (const file of walk(rootDir)) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        if (line.includes('dark:bg-white') && line.includes('dark:text-[var(--alba-ink)]')) {
          violations.push(`${path.relative(process.cwd(), file)}:${idx + 1}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
