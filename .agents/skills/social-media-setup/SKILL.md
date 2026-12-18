---
name: "social-media-setup"
description: >
  Configures and audits Alba Social presence for athletes, coaches, and
  creators: public handle setup, bio & visual identity, content pillars,
  stories/highlights structure, posting rhythm, and Creator Program readiness.
scope: "alba-social"
version: "1.0.0"
triggers:
  - "alba social"
  - "social media"
  - "red social"
  - "creador"
  - "historias"
  - "highlights"
  - "feed"
  - "comunidad"
---

# Social Media Setup — Alba Social

Runtime implementation: `evaluateSocialMediaSetup` in `shared/skills/assessmentAndProfileSkill.ts` (re-exported via `src/skills/index.ts`), powering Alba Social flows in `src/components/CommunityView.tsx`, `src/components/social/AthleticCommunityHub.tsx`, `src/components/InstagramProfileView.tsx`, and `src/components/StoriesBarAndViewer.tsx`.

## Setup Checklist Pillars
1. **Public Identity**: Valid `@username`, high-contrast avatar, cover image, and niche bio (e.g., training discipline + goal).
2. **Content Pillars (3–4 Consistent Formats)**:
   - Training PRs & progression check-ins
   - Technique breakdowns & routine templates
   - Nutrition / meal prep logs
   - Community accountability & streak milestones
3. **Stories & Highlights Architecture**: Organize recurring story highlights (`PRs`, `Rutinas`, `Nutrición`, `Progreso`) with crisp 1–2 word labels.
4. **Engagement & Direct Messaging Hygiene**: Enable social notifications thoughtfully, keep interactions respectful, and verify Pro/Elite/Coach badges honestly from Firestore.
5. **Creator Monetization Readiness**: Track real followers, account age, active posts, and valid engagements transparently without fabricated vanity metrics.
