---
name: "fitness-nutrition"
description: >
  Unified training and nutrition periodization skill (SKILL.md) for Alba
  Fitness. Synchronizes training phase (hypertrophy, strength, fat loss,
  endurance) with caloric phasing, peri-workout carbohydrate/protein timing,
  hydration, and recovery habits.
scope: "alba-fitness"
version: "1.0.0"
triggers:
  - "fitness-nutrition"
  - "entrenamiento y nutricion"
  - "definicion"
  - "volumen"
  - "recomposicion"
  - "pre-entreno"
  - "post-entreno"
---

# Fitness-Nutrition (SKILL.md) — Synchronized Training & Fueling

Runtime implementation: `buildFitnessNutritionProtocol` in `shared/skills/nutritionAndFitnessSkill.ts` (re-exported via `src/skills/index.ts`).

## Training-to-Nutrition Phase Sync
| Goal / Phase | Caloric Strategy | Protein Target | RP Volume Cap | Peri-Workout Priority |
| :--- | :--- | :--- | :--- | :--- |
| `fat_loss` | `-15%` to `-20%` deficit | `2.0–2.4 g/kg` | MV–low MAV (preserve intensity) | 30–40g protein + 30–50g carbs around training |
| `hypertrophy` | `+8%` to `+12%` surplus | `1.8–2.2 g/kg` | MEV → MRV progression | 0.4 g/kg protein + 0.8–1.0 g/kg carbs pre/post |
| `strength` | Maintenance to `+5%` | `1.6–2.0 g/kg` | Moderate volume, high intensity (RPE 7.5–9) | Steady carbs + electrolytes for CNS output |
| `endurance` | Match high expenditure | `1.5–1.8 g/kg` | Aerobic base + 2x/wk maintenance strength | High glycogen replenishment + sodium/fluid replacement |

## Core Principles
1. Match high-carb days to high-volume compound sessions (leg day, full-body heavy sessions).
2. Keep protein evenly spaced across 3–5 feedings (`0.3–0.5 g/kg` per meal) to maximize muscle protein synthesis.
3. During deload weeks, return calories to maintenance even during a cut or bulk so fatigue drops rapidly.
4. Keep hydration targets calibrated to bodyweight + training duration (`src/components/HydrationGuideCard.tsx`).
