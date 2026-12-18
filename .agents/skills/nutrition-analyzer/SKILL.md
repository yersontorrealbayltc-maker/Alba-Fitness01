---
name: "nutrition-analyzer"
description: >
  Analyzes daily food logs, meals, and label scans in Alba Fitness for caloric
  alignment, protein per kg of bodyweight, carbohydrate/fat distribution,
  fiber/hydration adequacy, and macro plausibility.
scope: "alba-fitness"
version: "1.0.0"
triggers:
  - "nutricion"
  - "nutrition"
  - "macros"
  - "calorias"
  - "proteina"
  - "food scanner"
  - "analizar comida"
---

# Nutrition Analyzer — Alba Fitness

Runtime implementation: `analyzeNutritionIntake` in `shared/skills/nutritionAndFitnessSkill.ts` (re-exported via `src/skills/index.ts`), paired with `server/nutritionService.ts`, `src/components/NutritionMacrosCard.tsx`, and `src/components/AlbaFoodScanner.tsx`.

## Analytical Protocol
1. **Macro Plausibility Gate**: Cross-check reported calories against `4 * protein + 4 * carbs + 9 * fat` (flag >15% discrepancy as a label or portion entry error).
2. **Protein Adequacy (g/kg)**:
   - Hypertrophy / Strength: `1.6–2.2 g/kg/day`
   - Fat loss (cut): `1.8–2.4 g/kg/day` (lean-mass preservation)
   - Endurance: `1.4–1.8 g/kg/day`
3. **Energy Target Alignment**:
   - Fat loss: `-15%` to `-20%` below maintenance (`>= 1200 kcal` safety floor)
   - Hypertrophy (lean bulk): `+8%` to `+15%` above maintenance
   - Strength / Endurance: maintenance to `+10%`
4. **Dietary Fat Floor & Carb Fueling**: Keep fats `>= 0.6 g/kg` for hormonal health while prioritizing carbohydrates around training sessions.
5. **Fiber & Hydration**: Recommend `14g fiber / 1000 kcal` and `35 ml/kg/day` baseline water intake (+500–750 ml per training hour).

## Safety Guardrails
- Never prescribe extreme crash deficits (>30% deficit) or medical/clinical diets for diagnosed pathologies without professional referral.
- Always display numbers with tabular numerals (`tabular-nums`) and clear gram/kcal units.
