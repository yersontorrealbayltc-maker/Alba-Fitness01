# Informe de Fiabilidad, Validación Longitudinal y Riesgos — Alba Fitness

**Versión del Orquestador**: `2026.12.2`  
**Alcance**: Motores deterministas de Skills (`shared/skills/*`), Food Scanner (`shared/portionEstimationEngine.ts`, `server/foodScanner/*`), Motor de Volumen/Intensidad (`src/trainingEngine/volumeIntensityEngine.ts`) y Orquestación de Alba Intelligence (`server/gemini/intelligenceChatService.ts`).

---

## 1. Endurecimiento técnico verificado

### A. RP Training — Claridad del fallback del 50% y estabilidad longitudinal (12 semanas)
- **Significado explícito del 50%**: `RpDeloadPlan` declara `deloadReferenceBasis: 'scheduled_deload_week_working_sets'` y `autoDeloadOnMissingData: false`. El 50% es únicamente el ratio orientativo sobre las series efectivas acumuladas en la semana programada de descarga (`deloadTargetSets`, p. ej. `14 → 7 series/sem a 4 RIR`).
- **Cero descargas automáticas por datos faltantes**: Cuando `sampleConfidence === 'insufficient_data'` (0 sesiones o sin señales individuales), el motor mantiene hitos base por nivel y nunca fuerza `deloadSuggested = true` salvo sobrecarga objetiva (`weeklySets > mrv`).
- **Separación entre ruido aislado y tendencia real**:
  - `single_session_caution` (1 mala sesión aislada): amortigua el ajuste a un máximo de `-1` serie de MRV y bloquea descargas prematuras (salvo estrés articular agudo `>= 9/10`).
  - `multi_session_trend` (`>= 2` sesiones o tendencia persistente): calibra MRV/MEV y ajusta la descarga entre `45%` y `65%` con justificación contextual (`deloadRationaleEs`).
- **Simulación longitudinal de 12 semanas** (perfiles principiante, intermedio y avanzado): cero descargas prematuras en semanas con mala sesión aislada, activación oportuna de descargas en semanas pico con fatiga acumulada y conservación estricta de invariantes fisiológicos (`mv <= mev < mavMin < mavMax < mrv <= 34`).

### B. Orquestador de Skills — Caché aislada y políticas contextuales de conflicto
- **Aislamiento de caché**: Cada llamada construye claves con `ORCHESTRATOR_ENGINE_VERSION + userScopeHash + contextFingerprint` sobre un mapa aislado por petición (`isolatedPerRequest: true`). Cualquier edición posterior de 1 serie en una rutina o de porciones/macros cambia de inmediato `contextFingerprint`, evitando resultados obsoletos o cruces entre usuarios.
- **Resolución contextual de déficit vs. descarga**:
  - Usuario en definición con **fatiga acumulada, baja recuperación, lesión o estrés articular** → se sincroniza a **mantenimiento (`0%`)** durante la descarga (`rp_deload_vs_caloric_deficit`).
  - Usuario en definición con **buena recuperación y sin fatiga severa/lesión** en descarga programada → se preserva un **déficit suave (`-8%` kcal, proteína `2.2 g/kg`)** (`rp_deload_gentle_deficit_preserved`) en lugar de anular indiscriminadamente su objetivo.

### C. Observabilidad técnica sin PII
- `shared/skills/skillObservability.ts` genera `SkillObservabilityTrace` con `piiStripped: true`, `traceId`, `engineVersion`, `userScopeHash` (hash irreversible), `contextFingerprint`, motores invocados, conflictos resueltos y presupuesto estimado de tokens.
- Nunca almacena correos, `uid` en claro, nombres, texto libre de consultas ni notas médicas/lesiones en claro.

---

## 2. Evaluación cuantitativa en pruebas automatizadas

| Dimensión | Método verificado | Resultado |
| :--- | :--- | :--- |
| Enrutamiento de 15 Skills | Benchmark de 14 consultas de dominio + auditoría de registro | 100% precisión top-3; 7 motores ejecutables, 6 tokens, 2 guías |
| Simulación longitudinal RP | 3 perfiles × 12 semanas continuas con fluctuaciones | 0 descargas prematuras en sesiones aisladas; 100% invariantes válidos |
| Food Scanner vs. báscula (muestra sintética de 7+1 platos) | Comparativa contra pesos reales conocidos + rango plausible | 100% de pesos reales cubiertos dentro de `plausibleRangeG`; MAE < 35 g, MAPE < 20%, MAE < 55 kcal |
| Geometría Food Scanner | 2 porciones separadas, solapamiento parcial, regiones distintas, guisos, sin escala y ecos | Porciones legítimas conservadas; ecos superpuestos (IoU >= 0.55) eliminados |
| Coherencia post-edición y multi-turno | Flujo de 5 turnos con edición de comida y rutina | 5/5 `contextFingerprint` únicos y coincidencia numérica exacta |
| Concurrencia y rendimiento | 20 usuarios simultáneos (`Promise.all`) | Latencia p95 < 15 ms; coste estimado de contexto de skills < $0.001/consulta; 0 fugas PII |

---

## 3. Riesgos abiertos y brechas antes de certificar producción

Para mantener rigor técnico y transparencia, las pruebas automatizadas actuales **no equivalen por sí solas a certificación completa en producción**. Quedan pendientes las siguientes validaciones de campo:

1. **Dataset fotográfico real con báscula física**: Las pruebas actuales validan la geometría 2D, densidades y deduplicación sobre salidas estructuradas controladas. Hace falta evaluar un lote real de 50–100 fotos tomadas desde distintos móviles, ángulos e iluminación contra báscula física para medir el error real extremo a extremo del modelo de visión.
2. **Evaluación end-to-end de redacción LLM en vivo**: Los tests unitarios verifican el payload determinista (`SKILLS_ACTIVAS_ALBA`, directivas unificadas y conflictos resueltos), pero no reemplazan una evaluación periódica con llamadas reales a Gemini sobre conversaciones largas (10+ turnos) para medir fidelidad textual frente a alucinaciones o contradicciones.
3. **Calibración longitudinal con cohorte humana real**: El ajuste histórico de `observedPersonalMev` / `observedPersonalMrv` necesita seguimiento de usuarios reales durante 8–12 semanas para verificar adherencia real y afinar umbrales de fatiga subjetiva vs. rendimiento objetivo.
4. **Telemetría operativa agregada**: Conviene persistir periódicamente agregados anónimos de `SkillObservabilityTrace` (latencia p95, tasa de `missing_inputs`, frecuencia de conflictos) con retención acotada para monitorear degradaciones en producción.
