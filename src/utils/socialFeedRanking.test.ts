import { describe, expect, it } from 'vitest';
import type { CommunityPost, ReactionKind } from '../types';
import { rankCommunityFeed } from './socialFeedRanking';

const NOW = 1_780_000_000_000;

function makePost(overrides: Partial<CommunityPost> & { id: string }): CommunityPost {
  return {
    authorId: 'u_other',
    authorName: 'Atleta',
    authorTier: 'pro',
    authorVerified: false,
    category: 'entrenamiento',
    isPinned: false,
    content: 'Entrenamiento del día',
    likesCount: 2,
    dislikesCount: 0,
    commentsCount: 1,
    audience: 'all_members',
    createdAt: NOW - 60 * 60 * 1000,
    ...overrides,
  };
}

describe('socialFeedRanking', () => {
  it('promotes pinned posts, mutual friends, and high engagement over stale low-signal posts', () => {
    const pinned = makePost({ id: 'p_pinned', isPinned: true, likesCount: 0, createdAt: NOW - 72 * 3600_000 });
    const friendPost = makePost({
      id: 'p_friend',
      authorId: 'u_friend',
      likesCount: 10,
      commentsCount: 4,
      mediaType: 'video',
      createdAt: NOW - 2 * 3600_000,
    });
    const coldPost = makePost({
      id: 'p_cold',
      authorId: 'u_stranger',
      likesCount: 0,
      commentsCount: 0,
      createdAt: NOW - 30 * 3600_000,
    });

    const ranked = rankCommunityFeed({
      posts: [coldPost, friendPost, pinned],
      currentUserId: 'u_me',
      followingSet: new Set(['u_friend']),
      mutualFriendSet: new Set(['u_friend']),
      mode: 'for_you',
      nowMs: NOW,
    });

    expect(ranked.map((p) => p.id)).toEqual(['p_pinned', 'p_friend', 'p_cold']);
  });

  it('penalizes high-dislike controversial posts and user-disliked items, and excludes hidden/muted posts', () => {
    const healthy = makePost({
      id: 'p_healthy',
      authorId: 'u_good',
      likesCount: 8,
      dislikesCount: 0,
      commentsCount: 2,
      createdAt: NOW - 3 * 3600_000,
    });
    const controversial = makePost({
      id: 'p_contro',
      authorId: 'u_bad',
      likesCount: 3,
      dislikesCount: 7,
      commentsCount: 1,
      createdAt: NOW - 1 * 3600_000,
    });
    const hidden = makePost({ id: 'p_hidden', authorId: 'u_good', likesCount: 50 });
    const muted = makePost({ id: 'p_muted', authorId: 'u_muted', likesCount: 50 });

    const userReactions = new Map<string, ReactionKind>([['p_contro', 'dislike']]);

    const ranked = rankCommunityFeed({
      posts: [controversial, hidden, muted, healthy],
      currentUserId: 'u_me',
      followingSet: new Set(),
      mutualFriendSet: new Set(),
      hiddenPostIds: new Set(['p_hidden']),
      mutedAuthorIds: new Set(['u_muted']),
      userReactions,
      mode: 'for_you',
      nowMs: NOW,
    });

    expect(ranked.map((p) => p.id)).toEqual(['p_healthy', 'p_contro']);
  });

  it('dampens rapid multi-post bursts from the same non-coach author within 6 hours', () => {
    const spammerPosts = [0, 1, 2, 3].map((idx) =>
      makePost({
        id: `spam_${idx}`,
        authorId: 'u_spammer',
        authorTier: 'promedio',
        likesCount: 3,
        createdAt: NOW - idx * 15 * 60_000,
      })
    );
    const singleSteadyPost = makePost({
      id: 'steady_1',
      authorId: 'u_steady',
      authorTier: 'pro',
      likesCount: 5,
      createdAt: NOW - 90 * 60_000,
    });

    const ranked = rankCommunityFeed({
      posts: [...spammerPosts, singleSteadyPost],
      currentUserId: 'u_me',
      followingSet: new Set(),
      mutualFriendSet: new Set(),
      mode: 'for_you',
      nowMs: NOW,
    });

    // Latest post from spammer has no burst penalty, 3rd/4th posts fall behind steady_1
    expect(ranked.indexOf(singleSteadyPost)).toBeLessThan(ranked.findIndex((p) => p.id === 'spam_3'));
  });

  it('respects chronological order (with pinned first) in recent mode', () => {
    const olderPinned = makePost({ id: 'pinned_old', isPinned: true, createdAt: NOW - 50 * 3600_000 });
    const newer = makePost({ id: 'new', createdAt: NOW - 10 * 60_000, dislikesCount: 9 });
    const mid = makePost({ id: 'mid', createdAt: NOW - 60 * 60_000, likesCount: 100 });

    const ranked = rankCommunityFeed({
      posts: [mid, olderPinned, newer],
      currentUserId: 'u_me',
      followingSet: new Set(),
      mutualFriendSet: new Set(),
      mode: 'recent',
      nowMs: NOW,
    });

    expect(ranked.map((p) => p.id)).toEqual(['pinned_old', 'new', 'mid']);
  });

  it('enforces creator diversity so one creator does not monopolize consecutive top feed slots', () => {
    const a1 = makePost({ id: 'a1', authorId: 'author_a', authorTier: 'coach', likesCount: 15, commentsCount: 4, createdAt: NOW - 10 * 60_000 });
    const a2 = makePost({ id: 'a2', authorId: 'author_a', authorTier: 'coach', likesCount: 14, commentsCount: 4, createdAt: NOW - 20 * 60_000 });
    const a3 = makePost({ id: 'a3', authorId: 'author_a', authorTier: 'coach', likesCount: 13, commentsCount: 4, createdAt: NOW - 30 * 60_000 });
    const b1 = makePost({ id: 'b1', authorId: 'author_b', authorTier: 'pro', likesCount: 11, commentsCount: 3, createdAt: NOW - 15 * 60_000 });

    const ranked = rankCommunityFeed({
      posts: [a1, a2, a3, b1],
      currentUserId: 'u_me',
      followingSet: new Set(),
      mutualFriendSet: new Set(),
      mode: 'for_you',
      nowMs: NOW,
    });

    expect(ranked[0].id).toBe('a1');
    expect(ranked[1].id).toBe('b1');
  });

  it('personalizes ranking by userGoal/preferences, explores clean creators, and dampens artificial zero-comment like bursts', () => {
    const endurancePost = makePost({
      id: 'p_endurance',
      authorId: 'u_runner',
      category: 'entrenamiento',
      content: 'Sesión de zona 2 y resistencia aeróbica running 10 km',
      likesCount: 6,
      commentsCount: 3,
      createdAt: NOW - 2 * 3600_000,
    });
    const strengthPost = makePost({
      id: 'p_strength',
      authorId: 'u_lifter',
      category: 'logro',
      content: 'Nuevo PR de fuerza máxima 1RM en sentadilla pesada',
      likesCount: 6,
      commentsCount: 3,
      createdAt: NOW - 2 * 3600_000,
    });
    const fakeBurst = makePost({
      id: 'p_fake_burst',
      authorId: 'u_bot',
      authorTier: 'promedio',
      likesCount: 40,
      commentsCount: 0,
      dislikesCount: 0,
      createdAt: NOW - 20 * 60_000,
    });

    const rankedForStrength = rankCommunityFeed({
      posts: [endurancePost, strengthPost, fakeBurst],
      currentUserId: 'u_me',
      followingSet: new Set(),
      mutualFriendSet: new Set(),
      userGoal: 'strength',
      preferredCategories: ['logro'],
      nowMs: NOW,
    });
    expect(rankedForStrength[0].id).toBe('p_strength');
    expect(rankedForStrength[rankedForStrength.length - 1].id).toBe('p_fake_burst');

    const rankedForEndurance = rankCommunityFeed({
      posts: [endurancePost, strengthPost, fakeBurst],
      currentUserId: 'u_me',
      followingSet: new Set(),
      mutualFriendSet: new Set(),
      userGoal: 'endurance',
      preferredCategories: ['entrenamiento'],
      nowMs: NOW,
    });
    expect(rankedForEndurance[0].id).toBe('p_endurance');
    expect(rankedForEndurance[rankedForEndurance.length - 1].id).toBe('p_fake_burst');
  });

  it('rewards video watch completion, saved/shared utility, sport group discipline alignment, and dampens repetitive copy-paste posts', () => {
    const completedCalisthenicsVideo = makePost({
      id: 'p_cal_vid',
      authorId: 'u_cal',
      mediaType: 'video',
      category: 'pregunta',
      content: 'Cómo mejorar la protracción escapular en Tuck Planche y calistenia',
      likesCount: 3,
      commentsCount: 4,
      createdAt: NOW - 2 * 3600_000,
    });
    const skippedVideo = makePost({
      id: 'p_skip_vid',
      authorId: 'u_skip',
      mediaType: 'video',
      category: 'entrenamiento',
      content: 'Entrenamiento aleatorio de hoy en el gimnasio',
      likesCount: 4,
      commentsCount: 0,
      createdAt: NOW - 2 * 3600_000,
    });
    const copyPaste1 = makePost({
      id: 'p_dup_1',
      authorId: 'u_repeater',
      content: 'Compra mi rutina mágica hoy mismo sin esfuerzo garantizado para todos',
      likesCount: 3,
      commentsCount: 0,
      createdAt: NOW - 30 * 60_000,
    });
    const copyPaste2 = makePost({
      id: 'p_dup_2',
      authorId: 'u_repeater',
      content: 'Compra mi rutina mágica hoy mismo sin esfuerzo garantizado para todos',
      likesCount: 3,
      commentsCount: 0,
      createdAt: NOW - 90 * 60_000,
    });

    const ranked = rankCommunityFeed({
      posts: [skippedVideo, copyPaste1, copyPaste2, completedCalisthenicsVideo],
      currentUserId: 'u_me',
      followingSet: new Set(),
      mutualFriendSet: new Set(),
      userDisciplines: ['calistenia'],
      savedPostIds: new Set(['p_cal_vid']),
      videoWatchMetrics: new Map([
        ['p_cal_vid', { watchSeconds: 48, completionRate: 0.95 }],
        ['p_skip_vid', { watchSeconds: 2, completionRate: 0.05 }],
      ]),
      nowMs: NOW,
    });

    expect(ranked[0].id).toBe('p_cal_vid');
    expect(ranked[ranked.length - 1].id).toBe('p_dup_2');
  });
});
