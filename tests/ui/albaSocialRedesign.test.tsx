// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AppTopHeader } from '../../src/components/app/AppNavigationChrome';
import { SocialPostCard } from '../../src/components/SocialPostCard';
import { CreatorMonetizationCard } from '../../src/components/CreatorMonetizationCard';
import { CommunityPost, MonetizationSettings, UserProfile } from '../../src/types';

vi.mock('../../src/services/creatorMonetizationApi', () => ({
  fetchCreatorMonetizationDashboard: vi.fn().mockRejectedValue(new Error('offline')),
  requestVerifiedCreatorPayout: vi.fn(),
}));

const MOCK_PROFILE: UserProfile = {
  uid: 'athlete-social-1',
  displayName: 'Valentina Cruz',
  username: 'valecruz',
  age: 26,
  heightCm: 168,
  goal: 'strength',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '2026-12-20',
};

const MOCK_POST: CommunityPost = {
  id: 'post-pr-1',
  authorId: 'athlete-social-2',
  authorName: 'Carlos Méndez',
  authorTier: 'pro',
  authorVerified: true,
  audience: 'all_members',
  category: 'logro',
  content: 'Nuevo récord personal en peso muerto 160 kg x 3 reps.',
  workoutSummary: 'Fuerza Tren Inferior · 160 kg x 3 · Racha 18d',
  isPinned: false,
  likesCount: 24,
  dislikesCount: 0,
  commentsCount: 5,
  createdAt: Date.now() - 10 * 60_000,
};

const MOCK_MONETIZATION: MonetizationSettings = {
  adsEnabled: true,
  adTitle: 'Alba Pro',
  adDescription: 'Sin anuncios',
  adCtaText: 'Activar Pro',
  adTargetUrl: '',
  proPriceUsd: 9.99,
  proCheckoutUrl: '',
  creatorProgramEnabled: true,
  creatorMinFollowers: 100,
  creatorMinAccountDays: 7,
  creatorMinPayoutUsd: 50,
  platformCommissionPct: 20,
};

describe('Alba Social Prototype Redesign', () => {
  afterEach(() => {
    cleanup();
  });

  it('displays ALBA SOCIAL brand wordmark in social mode and ALBA FITNESS in fitness mode', () => {
    const { rerender } = render(
      <AppTopHeader
        appMode="social"
        activeTab="community"
        communitySection="wall"
        unreadCount={0}
        quickCheckInBusy={false}
        onSelectTab={vi.fn()}
        onSetTabDirect={vi.fn()}
        onQuickCheckIn={vi.fn()}
      />
    );

    expect(screen.getByTestId('alba-brand-wordmark').textContent).toContain('ALBA SOCIAL');

    rerender(
      <AppTopHeader
        appMode="fitness"
        activeTab="home"
        unreadCount={0}
        quickCheckInBusy={false}
        onSelectTab={vi.fn()}
        onSetTabDirect={vi.fn()}
        onQuickCheckIn={vi.fn()}
      />
    );

    expect(screen.getByTestId('alba-brand-wordmark').textContent).toContain('ALBA FITNESS');
  });

  it('renders post category pill, dark workout spotlight card, emerald saved state, and no micro-text', () => {
    const { container } = render(
      <SocialPostCard
        post={MOCK_POST}
        currentUser={MOCK_PROFILE}
        isAdmin={false}
        myAuthorTier="pro"
        isCurrentVerified={true}
        myReaction="like"
        reacting={false}
        isSaved={true}
        onToggleSave={vi.fn()}
        onReact={vi.fn()}
        onOpenUserProfile={vi.fn()}
      />
    );

    expect(screen.getByTestId('post-category-pill').textContent).toContain('Logro');
    const spotlight = screen.getByTestId('post-workout-spotlight');
    expect(spotlight.textContent).toContain('Actividad verificada');
    expect(spotlight.textContent).toContain('160 kg x 3');

    const saveBtn = screen.getByRole('button', { name: 'Quitar de guardados' });
    expect(saveBtn.className).toContain('emerald');

    expect(container.innerHTML).not.toMatch(/text-\[(9|10|11)px\]/);
  });

  it('renders CreatorMonetizationCard hero with 80/20 split bar and payout progress bar', () => {
    const { container } = render(
      <CreatorMonetizationCard
        profile={MOCK_PROFILE}
        userEmail="vale@alba.fit"
        effectiveTier="pro"
        monetizationSettings={MOCK_MONETIZATION}
        followersCount={180}
        userPosts={[MOCK_POST]}
        logs={[]}
        ledgerEntries={[]}
        payoutRequests={[]}
        onOpenMembership={vi.fn()}
      />
    );

    expect(screen.getByTestId('creator-monetization-hero').textContent).toContain('Modelo 80/20');
    expect(screen.getByTestId('creator-split-bar')).toBeTruthy();
    expect(screen.getByTestId('creator-payout-progress')).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/text-\[(9|10|11)px\]/);
  });
});
