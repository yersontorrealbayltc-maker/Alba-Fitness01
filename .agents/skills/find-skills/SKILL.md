---
name: "find-skills"
description: >
  Principal skill discovery, classification, and routing skill for Alba Fitness
  and Alba Social. Matches user requests and code tasks to the right domain
  skill across training, nutrition, profile optimization, social setup, UI/UX,
  motion, charts, video/reel rendering, and AI orchestration.
scope: "principal"
version: "1.0.0"
triggers:
  - "find skill"
  - "buscar skill"
  - "routing"
  - "alba fitness"
  - "alba social"
---

# Find-Skills — Principal Skill Router (Alba Fitness & Alba Social)

This is the **Principal** skill for the Alba Fitness & Alba Social repository. Before implementing a feature, refactoring a view, designing an AI flow, or creating motion/data visualizations, consult this index and load the matching skill(s) from `.agents/skills/<skill-name>/SKILL.md`.

## Master Skill Index

### Principal
| Skill | Scope | Path | Purpose |
| :--- | :--- | :--- | :--- |
| `find-skills` | Principal | `.agents/skills/find-skills/SKILL.md` | Discover and route tasks to the right Alba Fitness / Alba Social skill |

### Alba Fitness
| Skill | Path | Purpose |
| :--- | :--- | :--- |
| `profile-optimization` | `.agents/skills/profile-optimization/SKILL.md` | Athlete & creator profile completeness, bio, goals, and conversion polish |
| `nutrition-analyzer` | `.agents/skills/nutrition-analyzer/SKILL.md` | Macro/calorie plausibility, protein g/kg, fiber, sodium, and meal timing analysis |
| `rp-training` | `.agents/skills/rp-training/SKILL.md` | Renaissance Periodization MV/MEV/MAV/MRV volume landmarks, RIR progression, SFR, deloads |
| `assessment` | `.agents/skills/assessment/SKILL.md` | Baseline athletic readiness, training age, equipment tier, movement & injury screening |
| `fitness-nutrition` | `.agents/skills/fitness-nutrition/SKILL.md` | Integrated training + nutrition periodization (cut, lean bulk, maintenance, recomp) |
| `frontend-design` | `.agents/skills/frontend-design/SKILL.md` | Anti-slop aesthetic constitution, zero-pill metadata, 60-30-10 color, tabular figures |
| `web-design-guidelines` | `.agents/skills/web-design-guidelines/SKILL.md` | Accessibility (WCAG AA), 44px touch targets, `100dvh`, dark/light parity, reduced motion |
| `ui-sdk` | `.agents/skills/ui-sdk/SKILL.md` | Alba design tokens (`src/design/tokens.ts`) and primitives (`src/components/ui/`) |
| `chart-animation` | `.agents/skills/chart-animation/SKILL.md` | 60fps Recharts/SVG chart motion, tabular tooltips, and reduced-motion fallbacks |
| `motion-design` | `.agents/skills/motion-design/SKILL.md` | Motion physics (`motion/react`), ≤200ms feedback budget, compositor-only animations |
| `animation-principles` | `.agents/skills/animation-principles/SKILL.md` | Classic animation principles adapted for athletic & social product feedback |
| `remotion-best-practices` | `.agents/skills/remotion-best-practices/SKILL.md` | Deterministic frame-based workout recap & social reel/story composition standards |
| `ai-sdk` | `.agents/skills/ai-sdk/SKILL.md` | Server-side `@google/genai` orchestration, structured JSON schemas, quotas & safety |

### Alba Social
| Skill | Path | Purpose |
| :--- | :--- | :--- |
| `social-media-setup` | `.agents/skills/social-media-setup/SKILL.md` | Alba Social public profile, handle, stories/highlights, content pillars & creator readiness |
| `profile-optimization` | `.agents/skills/profile-optimization/SKILL.md` | Shared with Alba Fitness — public profile clarity, visual hierarchy & discoverability |
| `frontend-design` | `.agents/skills/frontend-design/SKILL.md` | Shared — editorial feed rhythm, measured media scrims, zero-pill metadata |
| `web-design-guidelines` | `.agents/skills/web-design-guidelines/SKILL.md` | Shared — mobile thumb-zone ergonomics, keyboard/screen-reader support |
| `ui-sdk` | `.agents/skills/ui-sdk/SKILL.md` | Shared — consistent reusable UI primitives across feed, stories & messages |
| `motion-design` | `.agents/skills/motion-design/SKILL.md` | Shared — fluid sheet, story, like/reaction, and navigation transitions |
| `animation-principles` | `.agents/skills/animation-principles/SKILL.md` | Shared — expressive yet restrained micro-feedback for social interactions |
| `remotion-best-practices` | `.agents/skills/remotion-best-practices/SKILL.md` | Shared — vertical `9:16` reels/stories, safe typography margins, deterministic playback |

## Routing Rules
1. Match by domain (`alba-fitness`, `alba-social`, or `both`) and intent keywords using `findMatchingSkills()` in `shared/skills/skillsRegistry.ts` (re-exported via `src/skills/index.ts`).
2. Combine at most 2–3 domain skills per task (e.g., `rp-training` + `assessment` for mesocycle generation, or `social-media-setup` + `profile-optimization` + `frontend-design` for social profile upgrades).
3. Always enforce `web-design-guidelines` and `ui-sdk` whenever modifying any React component in `src/components/`.
