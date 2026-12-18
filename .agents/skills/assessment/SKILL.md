---
name: "assessment"
description: >
  Performs structured athletic readiness and baseline fitness assessments in
  Alba Fitness across training level, weekly adherence, anthropometric profile,
  equipment access, sleep/recovery readiness, and injury precautions.
scope: "alba-fitness"
version: "1.0.0"
triggers:
  - "evaluacion"
  - "assessment"
  - "diagnostico"
  - "readiness"
  - "nivel"
  - "preparacion"
  - "onboarding"
---

# Assessment — Athletic Readiness & Baseline Screening

Runtime implementation: `runAthleticAssessment` in `shared/skills/assessmentAndProfileSkill.ts` (re-exported via `src/skills/index.ts`), aligned with `src/components/AlbaTrainingWizardModal.tsx` and `src/components/progress/DailyCheckInAndSleepCard.tsx`.

## Assessment Pillars
1. **Training Experience & Consistency**: Evaluates declared `level` (`beginner`, `intermediate`, `advanced`), `weeklyTargetDays`, and actual recent attendance ratio.
2. **Recovery & Readiness Capacity**: Integrates sleep hours, soreness/fatigue signals, and inactivity gap (`inactivityThresholdDays`) to classify readiness (`optimal`, `moderate`, `recovery_needed`).
3. **Anthropometrics & Goal Clarity**: Checks height, weight, age, sex, and declared training objective (`hypertrophy`, `strength`, `fat_loss`, `endurance`).
4. **Safety & Progression Gate**: Identifies high-risk technical movements requiring supervision and adapts starting weekly volume (e.g., capping beginners at MEV–low MAV).

## Output Contract
- Always return a structured readiness classification, concrete strengths, detected gaps, and a recommended starting split/volume tier.
- Never fabricate medical diagnoses; flag pain or injury reports for conservative loading and professional medical clearance.
