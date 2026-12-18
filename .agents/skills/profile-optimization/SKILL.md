---
name: "profile-optimization"
description: >
  Optimizes athlete and social creator profiles across Alba Fitness and Alba
  Social. Audits profile completeness, athletic bio clarity, handle quality,
  avatar/cover media, training goal alignment, and social discoverability.
scope: "both"
version: "1.0.0"
triggers:
  - "perfil"
  - "profile"
  - "bio"
  - "username"
  - "optimizar perfil"
  - "discoverability"
---

# Profile Optimization — Alba Fitness & Alba Social

Guides both user-facing profile audits (`evaluateProfileOptimization` in `shared/skills/assessmentAndProfileSkill.ts`, re-exported via `src/skills/index.ts`) and UI improvements in `src/components/InstagramProfileView.tsx`.

## Core Audit Dimensions (0–100 Score)
1. **Identity & Handle (20 pts)**: Real `displayName` (>= 3 chars) and valid lowercase `username` (`^[a-z0-9_.]{3,30}$`) without noisy random suffixes.
2. **Visual Presence (20 pts)**: Configured `photoUrl` (avatar) and `coverUrl` (banner) with safe image dimensions and contrast scrims.
3. **Bio Positioning (20 pts)**: Concise, purposeful `bio` (20–180 chars) stating training focus, discipline, or community value proposition.
4. **Athletic Calibration (20 pts)**: Explicit `goal`, `level`, `weeklyTargetDays`, and anthropometric fields (`heightCm`, `age`, `sex`) so nutrition and RP volume models stay accurate.
5. **Consistency & Social Proof (20 pts)**: Active training streak / recent attendance plus public profile synchronization for Alba Social discovery.

## Implementation Rules
- Surface concrete, actionable next steps (never vague vanity scores without actions).
- Respect `firestore.rules` field bounds (`displayName <= 80`, `username <= 30`, `bio <= 220`).
- Sync `users/{uid}` changes with `publicProfiles/{uid}` whenever public-facing profile fields are updated.
