---
name: "rp-training"
description: >
  Applies Renaissance Periodization (RP) hypertrophy and strength science in
  Alba Fitness: MV/MEV/MAV/MRV weekly set landmarks per muscle group, RIR
  mesocycle progression (3->2->1->0->Deload), SFR exercise prioritization, and
  fatigue-driven volume autoregulation.
scope: "alba-fitness"
version: "1.0.0"
triggers:
  - "rp"
  - "mev"
  - "mav"
  - "mrv"
  - "mesociclo"
  - "hipertrofia"
  - "volumen semanal"
  - "rir"
  - "deload"
  - "descarga"
---

# RP Training — Renaissance Periodization Volume & Mesocycle Engine

Runtime implementation: `shared/skills/rpTrainingSkill.ts` (re-exported via `src/skills/index.ts`), complementing `src/trainingEngine/volumeIntensityEngine.ts` and `src/trainingEngine/periodizationEngine.ts`.

## Weekly Volume Landmarks (Effective Sets / Week)
- **MV** (Maintenance Volume): Minimum weekly hard sets to retain muscle mass.
- **MEV** (Minimum Effective Volume): Starting weekly sets for Week 1 of a hypertrophy mesocycle.
- **MAV** (Maximum Adaptive Volume): Sweet-spot range across accumulation weeks.
- **MRV** (Maximum Recoverable Volume): Upper fatigue ceiling; exceeding MRV triggers performance regression and requires a deload.

## Mesocycle RIR Progression (Standard 5-Week Block)
- **Week 1**: Start near MEV at **3 RIR** (establish baseline soreness & pump).
- **Week 2**: +1–2 sets where recovery is fast, **2 RIR**.
- **Week 3**: Mid-MAV accumulation, **1–2 RIR**.
- **Week 4 (Peak Overreach)**: High-MAV to MRV boundary, **0–1 RIR**.
- **Week 5 (Deload)**: Cut volume by **50%** and reduce load/proximity to **4 RIR** to dissipate systemic fatigue.

## Autoregulation Rules
- High pump + recovered before next session → add `+1` to `+2` sets next week.
- Joint discomfort, persistent soreness, or dropping reps across consecutive sessions → hold or reduce `-2` sets and schedule deload if systemic.
- Favor exercises with a high **Stimulus-to-Fatigue Ratio (SFR)** for high-volume hypertrophy blocks.
