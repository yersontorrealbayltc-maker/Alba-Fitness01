import React from 'react';
import { CalendarCheck2, Compass, Dumbbell, History, Plus } from 'lucide-react';

export type TrainingMainTabId = 'today' | 'plan' | 'exercises' | 'history';

interface TrainingTopTabBarProps {
  activeTab: TrainingMainTabId;
  onSelectTab: (tab: TrainingMainTabId) => void;
  onOpenCreatePlan: () => void;
  planCount?: number;
  historyCount?: number;
}

const TABS: Array<{
  id: TrainingMainTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'today', label: 'Hoy', icon: CalendarCheck2 },
  { id: 'plan', label: 'Mi plan', icon: Dumbbell },
  { id: 'exercises', label: 'Ejercicios', icon: Compass },
  { id: 'history', label: 'Historial', icon: History },
];

export const TrainingTopTabBar: React.FC<TrainingTopTabBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenCreatePlan,
  planCount,
  historyCount,
}) => {
  return (
    <header
      data-testid="training-4tab-header"
      className="space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--alba-ink)]">
            Entrenamiento
          </h1>
        </div>
        <button
          type="button"
          data-testid="training-create-plan-btn"
          onClick={onOpenCreatePlan}
          className="min-h-[44px] px-3.5 rounded-[var(--alba-radius-md)] bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-opacity duration-200 hover:opacity-90"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Crear plan</span>
        </button>
      </div>

      <nav
        role="tablist"
        aria-label="Secciones de Entrenamiento"
        data-testid="training-4tab-bar"
        className="grid grid-cols-4 gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)]"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const badge =
            tab.id === 'plan' && typeof planCount === 'number' && planCount > 0
              ? planCount
              : tab.id === 'history' && typeof historyCount === 'number' && historyCount > 0
                ? historyCount
                : null;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`training-tab-${tab.id}`}
              onClick={() => onSelectTab(tab.id)}
              className={`min-h-[44px] px-1.5 sm:px-3 rounded-[var(--alba-radius-sm)] text-xs font-bold inline-flex flex-col sm:flex-row items-center justify-center gap-1 transition-colors duration-200 ${
                isActive
                  ? 'bg-[var(--alba-accent)] text-white'
                  : 'text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)] hover:text-[var(--alba-ink)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full">
                {tab.label}
                {badge !== null ? ` (${badge})` : ''}
              </span>
            </button>
          );
        })}
      </nav>
    </header>
  );
};
