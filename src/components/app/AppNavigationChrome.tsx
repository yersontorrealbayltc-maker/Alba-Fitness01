import React from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  CalendarCheck2,
  Compass,
  Dumbbell,
  Flame,
  Film,
  Home,
  Menu,
  MessageCircle,
  MessageSquare,
  Moon,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  Utensils,
  WifiOff,
} from 'lucide-react';
import { AppMode, AppTab, CommunitySectionTab, ThemeMode } from '../../app/lazyViews';
import { AppLanguageCode, MembershipTier, UserProfile } from '../../types';
import { tAlba } from '../../utils/i18n';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import { PWAInstallButton } from '../PWAInstallButton';
import { BottomNav } from '../ui';
import { SocialAvatar } from '../VerifiedBadge';

interface NavEntry {
  id: string;
  label: string;
  icon: React.ReactNode;
  isActive: boolean;
  onClick: () => void;
}

function buildNavEntries(params: {
  appMode: AppMode;
  activeTab: AppTab;
  communitySection: CommunitySectionTab;
  language: AppLanguageCode;
  onSelectTab: (tab: AppTab) => void;
  onSelectSocialSection: (section: CommunitySectionTab) => void;
}): NavEntry[] {
  const {
    appMode,
    activeTab,
    communitySection,
    language,
    onSelectTab,
    onSelectSocialSection,
  } = params;

  if (appMode === 'social') {
    return [
      {
        id: 'social-wall',
        label: tAlba(language, 'nav.feed'),
        icon: <MessageCircle className="w-[19px] h-[19px]" />,
        isActive:
          activeTab === 'community' &&
          (communitySection === 'wall' || communitySection === 'studies'),
        onClick: () => onSelectSocialSection('wall'),
      },
      {
        id: 'social-videos',
        label: tAlba(language, 'nav.videos'),
        icon: <Film className="w-[19px] h-[19px]" />,
        isActive: activeTab === 'community' && communitySection === 'videos',
        onClick: () => onSelectSocialSection('videos'),
      },
      {
        id: 'social-explore',
        label: tAlba(language, 'nav.explore'),
        icon: <Compass className="w-[19px] h-[19px]" />,
        isActive: activeTab === 'community' && communitySection === 'explore',
        onClick: () => onSelectSocialSection('explore'),
      },
      {
        id: 'social-messages',
        label: tAlba(language, 'nav.messages'),
        icon: <MessageSquare className="w-[19px] h-[19px]" />,
        isActive: activeTab === 'messages',
        onClick: () => onSelectTab('messages'),
      },
      {
        id: 'social-home',
        label: tAlba(language, 'nav.home'),
        icon: <Home className="w-[19px] h-[19px]" />,
        isActive: activeTab === 'home',
        onClick: () => onSelectTab('home'),
      },
    ];
  }

  return [
    {
      id: 'home',
      label: tAlba(language, 'nav.home'),
      icon: <Home className="w-[19px] h-[19px]" />,
      isActive: activeTab === 'home',
      onClick: () => onSelectTab('home'),
    },
    {
      id: 'training',
      label: tAlba(language, 'nav.training'),
      icon: <Dumbbell className="w-[19px] h-[19px]" />,
      isActive: activeTab === 'training',
      onClick: () => onSelectTab('training'),
    },
    {
      id: 'nutrition',
      label: tAlba(language, 'nav.nutrition'),
      icon: <Utensils className="w-[19px] h-[19px]" />,
      isActive: activeTab === 'nutrition',
      onClick: () => onSelectTab('nutrition'),
    },
    {
      id: 'progress',
      label: tAlba(language, 'nav.progress'),
      icon: <BarChart3 className="w-[19px] h-[19px]" />,
      isActive: activeTab === 'progress',
      onClick: () => onSelectTab('progress'),
    },
    {
      id: 'community',
      label: tAlba(language, 'nav.community'),
      icon: <Users className="w-[19px] h-[19px]" />,
      isActive: activeTab === 'community',
      onClick: () => onSelectTab('community'),
    },
  ];
}

function getActiveSectionTitle(
  activeTab: AppTab,
  communitySection: CommunitySectionTab,
  language: AppLanguageCode
): string {
  if (activeTab === 'home') return tAlba(language, 'nav.home');
  if (activeTab === 'training') return tAlba(language, 'nav.training');
  if (activeTab === 'nutrition') return tAlba(language, 'nav.nutrition');
  if (activeTab === 'progress') return tAlba(language, 'nav.progress');
  if (activeTab === 'messages') return tAlba(language, 'nav.messages');
  if (activeTab === 'notifications') return tAlba(language, 'nav.notifications');
  if (activeTab === 'profile') return tAlba(language, 'nav.profile');
  if (activeTab === 'settings_hub') return 'Menú y Configuración';
  if (activeTab === 'community') {
    if (communitySection === 'videos') return tAlba(language, 'nav.videos');
    if (communitySection === 'explore') return tAlba(language, 'nav.explore');
    return tAlba(language, 'nav.feed');
  }
  return 'Alba Fitness';
}

function formatTierLabel(tier?: MembershipTier): string {
  if (tier === 'elite') return 'Elite';
  if (tier === 'pro') return 'Pro';
  return 'Promedio';
}

const AlbaBrandBadge: React.FC<{ subtitle?: string; appMode?: AppMode }> = ({
  subtitle,
  appMode = 'fitness',
}) => (
  <span className="inline-flex items-center gap-2.5 min-w-0">
    <span
      aria-hidden="true"
      className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F04E23] to-[#EA580C] flex items-center justify-center shadow-lg shadow-[#F04E23]/25 shrink-0"
    >
      <svg
        className="w-[18px] h-[18px] text-white"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3L4 20h4.2l1.6-3.8h4.4L15.8 20H20L12 3z" />
        <path d="M10.6 13.2L12 9.8l1.4 3.4h-2.8z" fill="currentColor" stroke="none" />
      </svg>
    </span>
    <span className="flex flex-col items-start min-w-0">
      <span
        data-testid="alba-brand-wordmark"
        className="font-display text-sm font-extrabold tracking-tight leading-none text-[var(--alba-ink)] whitespace-nowrap"
      >
        ALBA <span className="text-[#F04E23]">{appMode === 'social' ? 'SOCIAL' : 'FITNESS'}</span>
      </span>
      {subtitle && (
        <span className="text-xs font-medium text-[var(--alba-ink-muted)] leading-tight truncate max-w-[148px] sm:max-w-[200px] mt-0.5">
          {subtitle}
        </span>
      )}
    </span>
  </span>
);

interface AppDesktopSidebarProps {
  appMode: AppMode;
  activeTab: AppTab;
  communitySection: CommunitySectionTab;
  language?: AppLanguageCode;
  profile: UserProfile;
  effectiveTier: MembershipTier;
  currentStreak: number;
  unreadCount: number;
  unreadMessagesCount?: number;
  isDark: boolean;
  showHamburgerMenu?: boolean;
  onToggleTheme: (nextMode: ThemeMode) => void;
  onSelectMode: (mode: AppMode) => void;
  onSelectTab: (tab: AppTab) => void;
  onSelectSocialSection: (section: CommunitySectionTab) => void;
  onSetTabDirect: (tab: AppTab) => void;
  onOpenSettingsHub?: () => void;
}

export const AppDesktopSidebar: React.FC<AppDesktopSidebarProps> = ({
  appMode,
  activeTab,
  communitySection,
  language = 'es',
  profile,
  effectiveTier,
  currentStreak,
  unreadCount,
  unreadMessagesCount = 0,
  isDark,
  showHamburgerMenu = activeTab === 'profile',
  onToggleTheme,
  onSelectMode,
  onSelectTab,
  onSelectSocialSection,
  onSetTabDirect,
  onOpenSettingsHub,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const navEntries = buildNavEntries({
    appMode,
    activeTab,
    communitySection,
    language,
    onSelectTab,
    onSelectSocialSection,
  });

  return (
    <aside
      aria-label="Barra lateral de Alba Fitness"
      className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-[256px] z-40 bg-[var(--alba-surface)] border-r border-black/[0.075] dark:border-white/[0.075]"
    >
      {/* Brand Lockup */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--alba-hairline)]">
        <button
          type="button"
          onClick={() =>
            appMode === 'social' ? onSelectSocialSection('wall') : onSetTabDirect('home')
          }
          className="inline-flex items-center rounded-xl py-1 hover:opacity-90 transition-opacity min-w-0"
        >
          <AlbaBrandBadge
            appMode={appMode}
            subtitle={appMode === 'social' ? 'Comunidad · Club' : 'Club Performance'}
          />
        </button>

        <button
          type="button"
          onClick={() => onToggleTheme(isDark ? 'light' : 'dark')}
          aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="alba-press min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)] hover:text-[var(--alba-ink)] hover:border-[var(--alba-accent)]/45 transition-colors shrink-0"
        >
          {isDark ? <Sun className="w-[17px] h-[17px]" /> : <Moon className="w-[17px] h-[17px]" />}
        </button>
      </div>

      {/* Mode Switcher with Shared Element Pill (Point 5) */}
      <div className="px-4 pt-4 pb-2">
        <div
          role="tablist"
          aria-label="Cambiar espacio Alba"
          className="grid grid-cols-2 p-1 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'fitness'}
            onClick={() => onSelectMode('fitness')}
            className={`alba-press relative min-h-[44px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              appMode === 'fitness'
                ? 'text-white'
                : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
            }`}
          >
            {appMode === 'fitness' && (
              <motion.span
                layoutId="alba-mode-pill-desktop"
                data-testid="shared-mode-pill-desktop"
                transition={
                  reducedMotion
                    ? { duration: 0.01 }
                    : { type: 'spring', stiffness: 420, damping: 32 }
                }
                className="absolute inset-0 rounded-lg bg-[var(--alba-accent)] shadow-sm"
              />
            )}
            <Sparkles className="w-3.5 h-3.5 shrink-0 relative z-10" />
            <span className="relative z-10">Fitness</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'social'}
            onClick={() => onSelectMode('social')}
            className={`alba-press relative min-h-[44px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              appMode === 'social'
                ? 'text-[var(--alba-canvas)]'
                : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
            }`}
          >
            {appMode === 'social' && (
              <motion.span
                layoutId="alba-mode-pill-desktop"
                data-testid="shared-mode-pill-desktop"
                transition={
                  reducedMotion
                    ? { duration: 0.01 }
                    : { type: 'spring', stiffness: 420, damping: 32 }
                }
                className="absolute inset-0 rounded-lg bg-[var(--alba-ink)] shadow-sm"
              />
            )}
            <Users className="w-3.5 h-3.5 shrink-0 relative z-10" />
            <span className="relative z-10">Social</span>
          </button>
        </div>
      </div>

      {/* Main Nav Links */}
      <nav aria-label="Navegación lateral" className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        <div className="space-y-1">
          <p className={`px-3 pb-1 text-xs font-medium ${ALBA_CLASSES.textMuted}`}>
            {appMode === 'social' ? 'Alba Social' : 'Rendimiento'}
          </p>
          {navEntries.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm transition-all whitespace-nowrap ${
                item.isActive
                  ? 'bg-[#F04E23]/[0.11] text-[#F04E23] font-semibold'
                  : `${ALBA_CLASSES.textMuted} font-medium hover:text-[var(--alba-ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.045]`
              }`}
            >
              <span className={item.isActive ? 'text-[#F04E23]' : ALBA_CLASSES.textMuted}>
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>

        <div className="pt-4 border-t border-[var(--alba-hairline)] space-y-1">
          <p className={`px-3 pb-1 text-xs font-medium ${ALBA_CLASSES.textMuted}`}>
            Comunicación
          </p>
          <button
            type="button"
            onClick={() => onSetTabDirect('messages')}
            className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 text-sm transition-all whitespace-nowrap ${
              activeTab === 'messages'
                ? 'bg-[#F04E23]/[0.11] text-[#F04E23] font-semibold'
                : `${ALBA_CLASSES.textMuted} font-medium hover:text-[var(--alba-ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.045]`
            }`}
          >
            <span className="inline-flex items-center gap-3">
              <MessageSquare className="w-[18px] h-[18px] opacity-80" />
              <span>{tAlba(language, 'nav.messages')}</span>
            </span>
            {unreadMessagesCount > 0 && (
              <span
                data-testid="sidebar-unread-messages-badge"
                className="font-mono-num text-xs font-bold text-[#F04E23]"
              >
                {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSetTabDirect('notifications')}
            className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 text-sm transition-all whitespace-nowrap ${
              activeTab === 'notifications'
                ? 'bg-[#F04E23]/[0.11] text-[#F04E23] font-semibold'
                : `${ALBA_CLASSES.textMuted} font-medium hover:text-[var(--alba-ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.045]`
            }`}
          >
            <span className="inline-flex items-center gap-3">
              <Bell className="w-[18px] h-[18px] opacity-80" />
              <span>{tAlba(language, 'nav.notifications')}</span>
            </span>
            {unreadCount > 0 && (
              <span className="font-mono-num text-xs font-bold text-[#F04E23]">
                {unreadCount}
              </span>
            )}
          </button>

          {onOpenSettingsHub && showHamburgerMenu && (
            <button
              type="button"
              data-testid="sidebar-hamburger-menu-trigger"
              onClick={onOpenSettingsHub}
              className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm transition-all whitespace-nowrap text-[#F04E23] bg-[#F04E23]/[0.11] font-semibold hover:bg-[#F04E23]/[0.16]"
            >
              <Menu className="w-[18px] h-[18px]" />
              <span>Menú y Configuración</span>
            </button>
          )}
        </div>
      </nav>

      {/* Bottom Athlete Identity Card */}
      <div className="p-3 border-t border-[var(--alba-hairline)] space-y-2">
        <button
          type="button"
          onClick={() => onSetTabDirect('profile')}
          className="w-full min-h-[48px] p-2.5 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors flex items-center gap-3 text-left"
        >
          <SocialAvatar
            name={profile.displayName}
            src={profile.photoUrl}
            sizeClass="w-9 h-9 text-xs"
          />
          <div className="min-w-0 flex-1">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textPrimary} truncate`}>
              {profile.displayName}
            </p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted} font-mono-num flex items-center gap-1.5`}>
              <span>{formatTierLabel(effectiveTier)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5 text-[#F04E23] font-semibold">
                <Flame className="w-3 h-3" />
                {currentStreak}d
              </span>
            </p>
          </div>
        </button>
      </div>
    </aside>
  );
};

interface AppHeaderProps {
  appMode?: AppMode;
  activeTab: AppTab;
  communitySection?: CommunitySectionTab;
  language?: AppLanguageCode;
  profile?: Pick<UserProfile, 'displayName' | 'photoUrl'>;
  unreadCount: number;
  unreadMessagesCount?: number;
  quickCheckInBusy: boolean;
  isDark?: boolean;
  showHamburgerMenu?: boolean;
  onToggleTheme?: (nextMode: ThemeMode) => void;
  onSelectTab: (tab: AppTab) => void;
  onSelectSocialSection?: (section: CommunitySectionTab) => void;
  onOpenSocialComposer?: () => void;
  onSetTabDirect: (tab: AppTab) => void;
  onOpenSettingsHub?: () => void;
  onQuickCheckIn: () => void;
}

export const AppTopHeader: React.FC<AppHeaderProps> = ({
  appMode = 'fitness',
  activeTab,
  communitySection = 'wall',
  language = 'es',
  profile,
  unreadCount,
  unreadMessagesCount = 0,
  quickCheckInBusy,
  isDark,
  showHamburgerMenu = activeTab === 'profile',
  onToggleTheme,
  onSelectTab,
  onSelectSocialSection = () => onSelectTab('community'),
  onOpenSocialComposer,
  onSetTabDirect,
  onOpenSettingsHub,
  onQuickCheckIn,
}) => {
  const navEntries = buildNavEntries({
    appMode,
    activeTab,
    communitySection,
    language,
    onSelectTab,
    onSelectSocialSection,
  });

  const sectionTitle = getActiveSectionTitle(activeTab, communitySection, language);
  const modeLabel =
    appMode === 'social' ? tAlba(language, 'mode.social') : tAlba(language, 'mode.fitness');
  const canShowProfileMenu = Boolean(showHamburgerMenu && onOpenSettingsHub);

  return (
    <header className="sticky top-0 z-30 h-16 bg-[var(--alba-surface)]/90 dark:bg-[var(--alba-canvas)]/90 backdrop-blur-xl border-b border-[var(--alba-hairline)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-2.5 sm:gap-4">
        {/* Mobile & Tablet Left Cluster: Brand Mark + Live Section Subtitle */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() =>
              appMode === 'social' ? onSelectSocialSection('wall') : onSelectTab('home')
            }
            className="lg:hidden min-h-[44px] inline-flex items-center rounded-xl py-1 pr-1 hover:opacity-90 transition-opacity min-w-0"
          >
            <AlbaBrandBadge appMode={appMode} subtitle={sectionTitle} />
          </button>

          {/* Desktop Contextual Breadcrumb (paired with sidebar) */}
          <div className="hidden lg:flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-[var(--alba-ink-muted)] whitespace-nowrap">
              {modeLabel}
            </span>
            <span className="text-[var(--alba-hairline-strong)]" aria-hidden="true">
              /
            </span>
            <span className="font-display text-sm font-bold text-[var(--alba-ink)] truncate">
              {sectionTitle}
            </span>
          </div>
        </div>

        {/* Tablet Center Navigation (hidden on desktop where sidebar handles nav) */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex lg:hidden items-center gap-5"
        >
          {navEntries.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`relative min-h-[44px] inline-flex items-center gap-1.5 text-sm transition-colors whitespace-nowrap shrink-0 ${
                item.isActive
                  ? 'text-[var(--alba-ink)] font-semibold'
                  : 'text-[var(--alba-ink-muted)] font-medium hover:text-[var(--alba-ink)]'
              }`}
            >
              <span>{item.label}</span>
              <span
                className={`absolute left-0 right-0 -bottom-[5px] h-[2px] rounded-full transition-transform duration-200 ${
                  item.isActive ? 'bg-[#F04E23] scale-x-100' : 'bg-transparent scale-x-0'
                }`}
              />
            </button>
          ))}
        </nav>

        {/* Right Action Cluster */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton compact />

          {onToggleTheme && typeof isDark === 'boolean' && (
            <button
              type="button"
              onClick={() => onToggleTheme(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="lg:hidden min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)] transition-colors"
            >
              {isDark ? (
                <Sun className="w-[18px] h-[18px]" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onSetTabDirect('messages')}
            aria-label={tAlba(language, 'nav.messages')}
            className={`lg:hidden relative min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border transition-colors ${
              activeTab === 'messages'
                ? 'border-[#F04E23] text-[#F04E23] bg-[#F04E23]/15'
                : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)]'
            }`}
          >
            <MessageSquare className="w-[18px] h-[18px]" />
            {unreadMessagesCount > 0 && (
              <span
                data-testid="header-unread-messages-badge"
                className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#F04E23] text-white text-xs font-mono-num font-bold flex items-center justify-center"
              >
                {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSetTabDirect('notifications')}
            aria-label={tAlba(language, 'nav.notifications')}
            className={`relative min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border transition-colors ${
              activeTab === 'notifications'
                ? 'border-[#F04E23] text-[#F04E23] bg-[#F04E23]/15'
                : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)]'
            }`}
          >
            <Bell className="w-[18px] h-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#F04E23] text-white text-xs font-mono-num font-bold flex items-center justify-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {canShowProfileMenu ? (
            <>
              {appMode === 'social' && (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenSocialComposer) {
                      onOpenSocialComposer();
                    } else {
                      onSelectSocialSection('wall');
                    }
                  }}
                  className="min-h-[44px] rounded-xl bg-[#F04E23] bg-gradient-to-r from-[#F04E23] to-[#EA580C] px-3 sm:px-4 py-2 text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:from-[#F97316] hover:to-[#DC4118] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 shadow-sm shadow-[#F04E23]/25"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                  <span>{language === 'en' ? 'Create' : 'Publicar'}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="hamburger-menu-trigger"
                onClick={onOpenSettingsHub}
                aria-label="Abrir menú de perfil y configuración"
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#F04E23]/45 bg-[var(--alba-surface)] text-[var(--alba-ink)] hover:border-[#F04E23] hover:bg-[var(--alba-surface-subtle)] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 shadow-xs"
              >
                <Menu className="w-5 h-5 text-[#F04E23] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Menú</span>
              </button>
            </>
          ) : appMode === 'social' ? (
            <>
              <button
                type="button"
                disabled={quickCheckInBusy}
                onClick={onQuickCheckIn}
                className="hidden sm:inline-flex min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 py-2 text-xs font-semibold text-[var(--alba-ink)] items-center gap-1.5 hover:border-[#F04E23]/45 hover:bg-[var(--alba-surface-subtle)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <CalendarCheck2 className="w-3.5 h-3.5 shrink-0 text-[#F04E23]" />
                <span>
                  {quickCheckInBusy
                    ? tAlba(language, 'nav.saving')
                    : tAlba(language, 'nav.quickCheckIn')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onOpenSocialComposer) {
                    onOpenSocialComposer();
                  } else {
                    onSelectSocialSection('wall');
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#F04E23] bg-gradient-to-r from-[#F04E23] to-[#EA580C] px-3 sm:px-4 py-2 text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:from-[#F97316] hover:to-[#DC4118] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 shadow-sm shadow-[#F04E23]/25"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                <span>{language === 'en' ? 'Create' : 'Publicar'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={quickCheckInBusy}
              onClick={onQuickCheckIn}
              className="hidden sm:inline-flex min-h-[44px] rounded-xl bg-[#F04E23] bg-gradient-to-r from-[#F04E23] to-[#EA580C] px-3.5 py-2 text-xs font-semibold text-white items-center gap-1.5 hover:from-[#F97316] hover:to-[#DC4118] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 disabled:opacity-60 shadow-sm shadow-[#F04E23]/25"
            >
              <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {quickCheckInBusy
                  ? tAlba(language, 'nav.saving')
                  : tAlba(language, 'nav.quickCheckIn')}
              </span>
            </button>
          )}

          {/* Profile Avatar Entry (always accessible from top corner) */}
          <button
            type="button"
            data-testid="header-profile-avatar-btn"
            onClick={() => onSelectTab('profile')}
            aria-label={language === 'en' ? 'Open my profile' : 'Abrir mi perfil'}
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            title={tAlba(language, 'nav.profile')}
            className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center border transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F04E23] ${
              activeTab === 'profile'
                ? 'border-[#F04E23] ring-2 ring-[#F04E23]/25 bg-[#F04E23]/10'
                : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] hover:border-[#F04E23]/60'
            }`}
          >
            {profile ? (
              <SocialAvatar
                name={profile.displayName}
                src={profile.photoUrl}
                sizeClass="w-8 h-8 text-xs"
              />
            ) : (
              <UserIcon className="w-[18px] h-[18px] text-[var(--alba-ink-secondary)]" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};

interface AppWorkspaceModeBarProps {
  appMode: AppMode;
  language?: AppLanguageCode;
  onSelectMode: (mode: AppMode) => void;
  className?: string;
}

export const AppWorkspaceModeBar: React.FC<AppWorkspaceModeBarProps> = ({
  appMode,
  language = 'es',
  onSelectMode,
  className = '',
}) => {
  const reducedMotion = useReducedMotionPreference();
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`.trim()}>
      <div
        role="tablist"
        aria-label="Modo de experiencia Alba"
        className="inline-flex items-center p-1 rounded-2xl bg-white dark:bg-[#11141A] border border-[var(--alba-hairline)] shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={appMode === 'fitness'}
          onClick={() => onSelectMode('fitness')}
          className={`relative min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            appMode === 'fitness'
              ? 'text-white'
              : 'text-zinc-600 dark:text-zinc-300 hover:text-[#0F1115] dark:hover:text-white'
          }`}
        >
          {appMode === 'fitness' && (
            <motion.span
              layoutId="alba-mode-pill-mobile"
              data-testid="shared-mode-pill-mobile"
              transition={
                reducedMotion
                  ? { duration: 0.08 }
                  : { type: 'spring', stiffness: 420, damping: 32 }
              }
              className="absolute inset-0 rounded-xl bg-[#F04E23] shadow-xs"
            />
          )}
          <Sparkles className="w-3.5 h-3.5 shrink-0 relative z-10" />
          <span className="relative z-10">{tAlba(language, 'mode.fitness')}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={appMode === 'social'}
          onClick={() => onSelectMode('social')}
          className={`relative min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            appMode === 'social'
              ? 'text-white dark:text-[#0F1115]'
              : 'text-zinc-600 dark:text-zinc-300 hover:text-[#0F1115] dark:hover:text-white'
          }`}
        >
          {appMode === 'social' && (
            <motion.span
              layoutId="alba-mode-pill-mobile"
              data-testid="shared-mode-pill-mobile"
              transition={
                reducedMotion
                  ? { duration: 0.08 }
                  : { type: 'spring', stiffness: 420, damping: 32 }
              }
              className="absolute inset-0 rounded-xl bg-[#0F1115] dark:bg-white shadow-xs"
            />
          )}
          <Users className="w-3.5 h-3.5 shrink-0 relative z-10" />
          <span className="relative z-10">{tAlba(language, 'mode.social')}</span>
        </button>
      </div>

      <PWAInstallButton compact />
    </div>
  );
};

interface AppBottomChromeProps {
  appMode?: AppMode;
  activeTab: AppTab;
  communitySection?: CommunitySectionTab;
  language?: AppLanguageCode;
  isOnline: boolean;
  onSelectTab: (tab: AppTab) => void;
  onSelectSocialSection?: (section: CommunitySectionTab) => void;
}

export const AppBottomChrome: React.FC<AppBottomChromeProps> = ({
  appMode = 'fitness',
  activeTab,
  communitySection = 'wall',
  language = 'es',
  isOnline,
  onSelectTab,
  onSelectSocialSection = () => onSelectTab('community'),
}) => {
  const navEntries = buildNavEntries({
    appMode,
    activeTab,
    communitySection,
    language,
    onSelectTab,
    onSelectSocialSection,
  });

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-4 left-4 lg:left-[272px] z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          {tAlba(language, 'home.offlineBanner')}
        </div>
      )}

      <BottomNav items={navEntries} ariaLabel="Navegación principal móvil" />
    </>
  );
};
