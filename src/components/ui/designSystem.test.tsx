// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ALBA_TOKENS } from '../../design/tokens';
import { AttendanceLog, ReminderNotification, UserProfile } from '../../types';
import { getTodayKey, toDateKey } from '../../utils/fitnessUtils';
import { HomeDashboardView } from '../HomeDashboardView';
import { NotificationsView } from '../NotificationsView';
import { NutritionMacrosCard } from '../NutritionMacrosCard';
import { WeeklyGoalSummaryCard } from '../WeeklyGoalSummaryCard';
import { BMICard } from '../BMICard';
import {
  BottomNav,
  Button,
  Card,
  CollapsibleSection,
  ListItem,
  ProgressRing,
  SectionSkeleton,
  StatCard,
} from './index';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const TEST_PROFILE: UserProfile = {
  uid: 'u-ds-1',
  displayName: 'Sofía Vargas',
  goal: 'strength',
  level: 'intermediate',
  weeklyTargetDays: 4,
  heightCm: 168,
  lastAttendanceDate: '',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '08:00',
};

describe('Etapa 1 — Sistema de diseño Alba Fitness', () => {
  it('define tokens consistentes con texto mínimo de 12 px, botones de 48 px y acento #F04E23', () => {
    expect(ALBA_TOKENS.colors.brand.accent).toBe('#F04E23');
    expect(ALBA_TOKENS.typography.minPx).toBe(12);
    expect(ALBA_TOKENS.typography.sizes.xs).toBe('12px');
    expect(ALBA_TOKENS.touch.minButtonHeightPx).toBe(48);
    expect(ALBA_TOKENS.touch.minButtonHeight).toBe('48px');
  });

  it('renderiza Card, StatCard, Button (48 px), ProgressRing, ListItem y BottomNav (12 px)', () => {
    const onBtn = vi.fn();
    const onItem = vi.fn();
    const onNav = vi.fn();

    render(
      <div>
        <Card data-testid="ds-card">Contenido</Card>
        <StatCard
          label="Racha actual"
          value={7}
          unit="días"
          highlightValue
          rightSlot={<ProgressRing value={75} ariaLabel="Meta 75%" />}
        />
        <Button onClick={onBtn}>Acción principal</Button>
        <ListItem title="Elemento de lista" subtitle="Detalle claro" showChevron onClick={onItem} />
        <BottomNav
          items={[
            {
              id: 'home',
              label: 'Inicio',
              icon: <span aria-hidden="true">H</span>,
              isActive: true,
              onClick: onNav,
            },
            {
              id: 'train',
              label: 'Entrenar',
              icon: <span aria-hidden="true">E</span>,
              isActive: false,
              onClick: vi.fn(),
            },
          ]}
        />
      </div>
    );

    expect(screen.getByTestId('ds-card')).toBeTruthy();

    const button = screen.getByRole('button', { name: 'Acción principal' });
    expect(button.className).toContain('min-h-[48px]');
    expect(button.className).toContain('bg-[#F04E23]');
    fireEvent.click(button);
    expect(onBtn).toHaveBeenCalledTimes(1);

    const ring = screen.getByRole('progressbar', { name: 'Meta 75%' });
    expect(ring.getAttribute('aria-valuenow')).toBe('75');
    expect(screen.getByText('75%')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Elemento de lista/i }));
    expect(onItem).toHaveBeenCalledTimes(1);

    const navBtn = screen.getByRole('button', { name: 'Inicio' });
    expect(navBtn.className).toContain('min-h-[48px]');
    expect(navBtn.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Inicio').className).toContain('text-xs');
    fireEvent.click(navBtn);
    expect(onNav).toHaveBeenCalledTimes(1);
  });

  it('muestra Racha actual, Meta semanal y Semanas recientes en Inicio sin texto menor a 12 px', () => {
    const todayKey = getTodayKey();
    const lastWeekDate = new Date();
    lastWeekDate.setDate(lastWeekDate.getDate() - 7);
    const lastWeekKey = toDateKey(lastWeekDate);

    const logs: AttendanceLog[] = [
      {
        id: 'l-1',
        userId: TEST_PROFILE.uid,
        dateKey: todayKey,
        routineName: 'Fuerza A',
        durationMinutes: 50,
      },
      {
        id: 'l-2',
        userId: TEST_PROFILE.uid,
        dateKey: lastWeekKey,
        routineName: 'Fuerza B',
        durationMinutes: 45,
      },
    ];

    render(
      <HomeDashboardView
        profile={TEST_PROFILE}
        effectiveTier="pro"
        proPriceUsd={7.99}
        logs={logs}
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

    const rachaHeading = screen.getByText('Racha actual');
    const metaHeading = screen.getByText('Meta semanal');
    const recentWeeksSection = screen.getByLabelText('Semanas recientes');

    expect(rachaHeading).toBeTruthy();
    expect(metaHeading).toBeTruthy();
    expect(recentWeeksSection).toBeTruthy();
    expect(screen.getByText('Esta semana')).toBeTruthy();
    expect(screen.getByText('Semana pasada')).toBeTruthy();

    // Ensure zero micro-text (<12px) in redesigned Inicio sections
    for (const section of [
      rachaHeading.closest('section'),
      metaHeading.closest('section'),
      recentWeeksSection,
    ]) {
      expect(section).toBeTruthy();
      expect(
        section!.querySelectorAll('[class*="text-[10px]"], [class*="text-[11px]"]').length
      ).toBe(0);
    }
  });

  it('muestra la racha inicialmente como icono, se desplaza al pulsar mostrando datos 5 s y se vuelve a ocultar', () => {
    vi.useFakeTimers();
    try {
      const todayKey = getTodayKey();
      const logs: AttendanceLog[] = [
        {
          id: 'log-streak-1',
          userId: TEST_PROFILE.uid,
          dateKey: todayKey,
          routineName: 'Fuerza A',
          createdAt: Date.now(),
          durationMinutes: 55,
        },
      ];

      render(
        <HomeDashboardView
          profile={TEST_PROFILE}
          effectiveTier="pro"
          proPriceUsd={6.99}
          logs={logs}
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

      const widget = screen.getByTestId('streak-reveal-widget');
      const trigger = screen.getByTestId('streak-icon-trigger');
      const panel = screen.getByTestId('streak-details-panel');

      // Inicialmente oculto: solo se muestra el icono y sin animación de fuego activa
      expect(widget.getAttribute('data-streak-open')).toBe('false');
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(panel.getAttribute('aria-hidden')).toBe('true');
      expect(screen.queryByTestId('streak-fire-burst')).toBeNull();

      // Al pulsar: dispara la pequeña animación de fuego y desplaza los datos de la racha
      fireEvent.click(trigger);
      expect(screen.getByTestId('streak-fire-burst')).toBeTruthy();
      expect(widget.getAttribute('data-streak-open')).toBe('true');
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      expect(panel.getAttribute('aria-hidden')).toBe('false');
      expect(screen.getByText('Récord: 1 d')).toBeTruthy();
      expect(screen.getByText('55 min')).toBeTruthy();

      // La animación de fuego termina tras ~720 ms pero el panel sigue abierto
      act(() => {
        vi.advanceTimersByTime(750);
      });
      expect(screen.queryByTestId('streak-fire-burst')).toBeNull();
      expect(widget.getAttribute('data-streak-open')).toBe('true');

      // Antes de 5 segundos sigue visible
      act(() => {
        vi.advanceTimersByTime(4150);
      });
      expect(widget.getAttribute('data-streak-open')).toBe('true');

      // Al completar los 5 segundos vuelve automáticamente a su posición oculta
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(widget.getAttribute('data-streak-open')).toBe('false');
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(panel.getAttribute('aria-hidden')).toBe('true');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Etapa 2 — Esqueletos de carga y agrupación de alertas', () => {
  it('renderiza SectionSkeleton sin mostrar textos "Cargando sección..."', () => {
    render(<SectionSkeleton variant="feed" count={2} label="Cargando publicaciones" />);
    const status = screen.getByRole('status', { name: 'Cargando publicaciones' });
    expect(status.getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByText(/Cargando sección/i)).toBeNull();
  });

  it('agrupa múltiples alertas repetidas de inactividad en una sola entrada en Alertas', () => {
    const onMarkRead = vi.fn(async () => {});
    const onDeleteNotification = vi.fn(async () => {});

    const notifications: ReminderNotification[] = [
      {
        id: 'n-inact-3',
        userId: TEST_PROFILE.uid,
        title: 'Llevas 5 días sin ir al gimnasio',
        message: 'Retoma hoy tu entrenamiento.',
        daysInactive: 5,
        type: 'inactivity_alert',
        read: false,
      },
      {
        id: 'n-inact-2',
        userId: TEST_PROFILE.uid,
        title: 'Llevas 4 días sin ir al gimnasio',
        message: 'No pierdas tu ritmo.',
        daysInactive: 4,
        type: 'inactivity_alert',
        read: false,
      },
      {
        id: 'n-inact-1',
        userId: TEST_PROFILE.uid,
        title: 'Llevas 3 días sin ir al gimnasio',
        message: 'Te esperamos hoy.',
        daysInactive: 3,
        type: 'inactivity_alert',
        read: true,
      },
      {
        id: 'n-streak-1',
        userId: TEST_PROFILE.uid,
        title: 'Racha de 7 días',
        message: 'Excelente constancia semanal.',
        daysInactive: 0,
        type: 'streak_milestone',
        read: false,
      },
    ];

    render(
      <NotificationsView
        profile={TEST_PROFILE}
        logs={[]}
        notifications={notifications}
        onUpdateReminderSettings={vi.fn(async () => {})}
        onCreateNotification={vi.fn(async () => {})}
        onMarkRead={onMarkRead}
        onDeleteNotification={onDeleteNotification}
        onGoToCalendar={vi.fn()}
      />
    );

    // Three inactivity alerts collapse into a single grouped item
    const groupedItems = screen.getAllByTestId('inactivity-alert-item');
    expect(groupedItems).toHaveLength(1);
    expect(screen.getByText('3 avisos agrupados')).toBeTruthy();
    expect(screen.getByText('Llevas 5 días sin ir al gimnasio')).toBeTruthy();

    // Non-inactivity alert remains visible alongside it
    expect(screen.getByText('Racha de 7 días')).toBeTruthy();

    // Marking the grouped alert as read marks all unread inactivity alerts
    fireEvent.click(
      screen.getByRole('button', { name: 'Marcar alertas de inactividad como leídas' })
    );
    expect(onMarkRead).toHaveBeenCalledTimes(2);
    expect(onMarkRead).toHaveBeenCalledWith('n-inact-3');
    expect(onMarkRead).toHaveBeenCalledWith('n-inact-2');

    // Deleting the grouped alert deletes all 3 grouped inactivity alerts
    fireEvent.click(
      screen.getByRole('button', { name: 'Eliminar alertas de inactividad agrupadas' })
    );
    expect(onDeleteNotification).toHaveBeenCalledTimes(3);
  });
});

describe('Etapa 3 — Perfil, Progreso, Nutrición y Ajustes', () => {
  it('CollapsibleSection pliega y despliega con botón táctil accesible de al menos 48 px', () => {
    render(
      <CollapsibleSection
        title="Notificaciones y recordatorios"
        description="Ajusta alertas y horarios"
      >
        <p>Contenido interno de ajustes</p>
      </CollapsibleSection>
    );

    const toggle = screen.getByRole('button', { name: /Notificaciones y recordatorios/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.className).toContain('min-h-[60px]');
    expect(screen.queryByText('Contenido interno de ajustes')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Contenido interno de ajustes')).toBeTruthy();
  });

  it('ListItem con wrapSubtitle muestra textos largos de comida sin truncar', () => {
    render(
      <ListItem
        wrapSubtitle
        title="Almuerzo · Pechuga con arroz"
        subtitle="180 g pechuga a la plancha, 150 g arroz integral y ensalada fresca"
        trailing={<span>620 kcal</span>}
      />
    );

    const subtitle = screen.getByText(
      '180 g pechuga a la plancha, 150 g arroz integral y ensalada fresca'
    );
    expect(subtitle.className).not.toContain('truncate');
    expect(screen.getByText('620 kcal')).toBeTruthy();
  });

  it('Nutrición muestra resumen del día en tarjeta limpia y comidas en ListItem sin micro-texto', () => {
    const { container } = render(
      <NutritionMacrosCard
        userEmail="sofia@example.com"
        profile={{ ...TEST_PROFILE, membershipTier: 'pro', age: 27, sex: 'female' }}
        weights={[
          {
            id: 'w-1',
            userId: TEST_PROFILE.uid,
            dateKey: getTodayKey(),
            weightKg: 62,
          },
        ]}
        monetizationSettings={{
          adsEnabled: false,
          adTitle: '',
          adDescription: '',
          adCtaText: '',
          adTargetUrl: '',
          proPriceUsd: 7.99,
          proCheckoutUrl: '',
        }}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    expect(screen.getByText(/Resumen del día/i)).toBeTruthy();
    expect(screen.getByText(/kcal objetivo/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Omnívora Fitness' })).toBeTruthy();
    expect(
      container.querySelectorAll('[class*="text-[10px]"], [class*="text-[11px]"]').length
    ).toBe(0);
  });

  it('Progreso (Meta semanal e IMC) muestra un dato principal grande y detalles debajo sin texto menor a 12 px', () => {
    const todayKey = getTodayKey();
    const { container } = render(
      <div>
        <WeeklyGoalSummaryCard
          profile={TEST_PROFILE}
          logs={[
            {
              id: 'l-p1',
              userId: TEST_PROFILE.uid,
              dateKey: todayKey,
              routineName: 'Fuerza',
              durationMinutes: 55,
            },
          ]}
        />
        <BMICard
          profile={TEST_PROFILE}
          weights={[
            {
              id: 'w-p1',
              userId: TEST_PROFILE.uid,
              dateKey: todayKey,
              weightKg: 64,
            },
          ]}
          onSaveHeight={vi.fn(async () => {})}
        />
      </div>
    );

    expect(screen.getByText(/Cumplimiento de meta semanal/i)).toBeTruthy();
    expect(screen.getByText(/Índice de Masa Corporal/i)).toBeTruthy();
    expect(screen.getByText('Peso normal')).toBeTruthy();
    expect(
      container.querySelectorAll('[class*="text-[10px]"], [class*="text-[11px]"]').length
    ).toBe(0);
  });
});

describe('Etapa 4 — Pulido global y unificación visual', () => {
  it('AdBanner usa botones de 48 px y texto legible >= 12 px sin estilos antiguos', async () => {
    const { AdBanner } = await import('../AdBanner');
    const onOpenMembership = vi.fn();
    const { container } = render(
      <AdBanner
        viewerTier="promedio"
        settings={{
          adsEnabled: true,
          adTitle: 'Entrena sin anuncios',
          adDescription: 'Activa tu pase Miembro Elite en recepción o Pro.',
          adCtaText: 'Ver beneficios',
          adTargetUrl: '',
          proPriceUsd: 7.99,
          proCheckoutUrl: '',
        }}
        onOpenMembership={onOpenMembership}
      />
    );

    const qrBtn = screen.getByRole('button', { name: /QR Elite del gym/i });
    const proBtn = screen.getByRole('button', { name: /Pro · \$7\.99\/mes/i });
    expect(qrBtn.className).toContain('min-h-[48px]');
    expect(proBtn.className).toContain('min-h-[48px]');
    expect(
      container.querySelectorAll(
        '[class*="surface-panel"], [class*="text-[9px]"], [class*="text-[10px]"], [class*="text-[11px]"]'
      ).length
    ).toBe(0);

    fireEvent.click(qrBtn);
    expect(onOpenMembership).toHaveBeenCalledWith('qr');
  });

  it('ErrorBoundary muestra recuperación clara en español con botón de 48 px', async () => {
    const { ErrorBoundary } = await import('../ErrorBoundary');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken: React.FC = () => {
      throw new Error('Fallo simulado de vista');
    };

    try {
      const { container } = render(
        <ErrorBoundary>
          <Broken />
        </ErrorBoundary>
      );

      expect(screen.getByText(/No pudimos cargar esta sección/i)).toBeTruthy();
      const reloadBtn = screen.getByRole('button', { name: /Recargar aplicación/i });
      expect(reloadBtn.className).toContain('min-h-[48px]');
      expect(
        container.querySelectorAll(
          '[class*="surface-panel"], [class*="text-[9px]"], [class*="text-[10px]"], [class*="text-[11px]"]'
        ).length
      ).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('renderiza el medidor semicircular de IMC y el pase oscuro QR Elite sin micro-texto', async () => {
    const { EliteMemberPassCard } = await import('../EliteMemberPassCard');
    const onOpenMembership = vi.fn();

    const { container } = render(
      <div>
        <BMICard
          profile={TEST_PROFILE}
          weights={[
            {
              id: 'w-g1',
              userId: TEST_PROFILE.uid,
              dateKey: getTodayKey(),
              weightKg: 67.2,
            },
          ]}
          onSaveHeight={vi.fn(async () => {})}
        />
        <EliteMemberPassCard
          uid="u-elite-765432"
          displayName="Yerson Torrealba"
          userEmail="yerson@example.com"
          tier="elite"
          isVerified
          proPrice="7.99"
          proExpired={false}
          onOpenMembership={onOpenMembership}
        />
      </div>
    );

    expect(screen.getByTestId('bmi-gauge-value').textContent).toBe('23.8');
    expect(screen.getByRole('img', { name: /Medidor de IMC: 23\.8/i })).toBeTruthy();
    expect(screen.getByTestId('elite-member-pass-card')).toBeTruthy();
    expect(screen.getByText('Validado')).toBeTruthy();
    expect(
      container.querySelectorAll('[class*="text-[9px]"], [class*="text-[10px]"], [class*="text-[11px]"]')
        .length
    ).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: /Abrir pase QR de membresía Alba Fitness/i }));
    expect(onOpenMembership).toHaveBeenCalledWith('qr');
  });
});


