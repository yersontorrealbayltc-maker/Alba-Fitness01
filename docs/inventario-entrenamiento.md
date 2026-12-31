# Inventario del Apartado de Entrenamiento — Alba Fitness (Fase 1)

Fecha: 2026-12-30 · Rama: `rediseno-entrenamiento`

Estados utilizados:
- **`funciona`**: implementada, conectada a estado/persistencia real y verificada con código/pruebas.
- **`falla`**: presenta un defecto de UX, contraste, flujo o alcance.
- **`duplicada`**: duplica otra pantalla, asistente o acceso ya existente en Entrenamiento.
- **`sin uso`**: código o punto de entrada que no aporta valor independiente en la interfaz o queda sustituido.

---

## 1. Navegación principal de Entrenamiento (`RoutinesView.tsx` + `TrainingExplorerPillNav.tsx`)

| Pantalla / Elemento | Archivo | Acción / Función | Estado | Observación |
|---|---|---|---|---|
| Carrusel de 8 tarjetas (`TrainingExplorerPillNav`) | `src/components/routines/TrainingExplorerPillNav.tsx` | Menú intermedio con 8 tarjetas (`Hoy`, `Mis rutinas`, `Mis programas`, `Crear rutina`, `Biblioteca`, `Temporizadores`, `Historial`, `Mi entrenamiento`) | **`duplicada`** | Añade un paso extra innecesario antes de entrenar y fragmenta 8 destinos en lugar de 4 pestañas directas (`Hoy`, `Mi plan`, `Ejercicios`, `Historial`). Se retirará de la UI sin borrar el archivo. |
| Tarjeta `Hoy` | `src/components/RoutinesView.tsx:2822` | Muestra `MiniAlbaCoach3D` + `AutonomousTrainingCommandPanel` | **`funciona`** | Pasa a ser la pestaña directa **`Hoy`**, con un único botón grande de empezar/continuar, temporizadores integrados y la parte funcional del panel autónomo. |
| Tarjeta `Mis rutinas` | `src/components/RoutinesView.tsx:2932` | Muestra `MyRoutinesSection` + banner de plantillas | **`duplicada`** | Separar `Mis rutinas` y `Mis programas` en tarjetas distintas confunde al usuario; ambos se unifican bajo la pestaña **`Mi plan`**. |
| Tarjeta `Mis programas` | `src/components/RoutinesView.tsx:2992` | Muestra `TrainingProgramsLibraryView` / `TrainingProgramDetailView` | **`duplicada`** | Se unifica junto a Rutinas dentro de la pestaña **`Mi plan`**. |
| Tarjeta `Crear rutina` (sección completa) | `src/components/RoutinesView.tsx:3020` | Pantalla intermedia con 2 tarjetas grandes (`Con ayuda de Alba Intelligence` vs `Quiero crearla manualmente`) | **`duplicada`** | Se reemplaza por **un solo botón `"Crear plan"`** con 2 opciones directas: `"Que Alba lo haga"` y `"Hacerlo yo"`. |
| Tarjeta `Biblioteca` | `src/components/RoutinesView.tsx:3082` | Muestra `AnatomyBiomechanicsLibraryPanel`, botón `Explorar ejercicios`, `Alba Form`, `Programas predefinidos` y `Abrir Alba Hub` | **`funciona`** | Pasa a ser la pestaña **`Ejercicios`** (explorador + anatomía/biomecánica + guías). Los programas predefinidos se integran junto a **`Mi plan`**. |
| Tarjeta `Temporizadores` | `src/components/RoutinesView.tsx:3278` | Pantalla separada para `SmartWodTimersPanel` | **`duplicada`** | Se integra como herramienta accesible directamente en **`Hoy`** y dentro de la **sesión en vivo**. |
| Tarjeta `Historial` | `src/components/RoutinesView.tsx:3281` | Muestra `WorkoutHistoryPanel` | **`funciona`** | Se mantiene como la 4.ª pestaña directa: **`Historial`**. |
| Tarjeta `Mi entrenamiento` (`Estadísticas / Planificador / Hidratación`) | `src/components/RoutinesView.tsx:3294` | Sub-pestañas de estadísticas, planificador semanal e hidratación | **`duplicada`** | Estadísticas ya viven en Progreso; planificación vive en `Hoy` y `Mi plan`; hidratación queda en el drawer de ajustes (`hydration_settings`) sin inflar la navegación principal. Se retira de la barra principal sin borrar código. |
| Avisos de estado / sin conexión (`TrainingStatusBanners`) | `src/components/routines/TrainingStatusBanners.tsx` | Muestra estado offline y cola pendiente de sincronización | **`funciona`** | Se conserva íntegro en todas las vistas de Entrenamiento. |

---

## 2. Asistentes de creación y edición de rutinas/planes

| Componente | Archivo | Acción / Función | Estado | Observación |
|---|---|---|---|---|
| `RoutineEditorModal` | `src/components/routines/RoutineEditorModal.tsx` | Editor manual completo: título, días, ejercicios, series, reps, RIR, RPE, tempo, técnicas de intensificación, análisis de volumen | **`funciona`** | Se mantiene como la opción **"Hacerlo yo"** del botón único `"Crear plan"`. |
| `AiRoutineWizardModal` | `src/components/routines/AiRoutineWizardModal.tsx` | Asistente paso a paso de IA (8 pasos): objetivo y secundarios, deporte LA28/nivel, días, tiempo y equipo, dolor/limitaciones, evaluación de skills (Planche/Front Lever), Piloto 4 semanas para dueño, revisión y guardado | **`funciona`** | Se consolida como el **único asistente de IA** bajo la opción **"Que Alba lo haga"**, integrando la prioridad de objetivos y revisión limpia del segundo asistente. |
| `AlbaTrainingWizardModal` | `src/components/AlbaTrainingWizardModal.tsx` | Segundo asistente de IA (5 pasos) lanzado desde `generatorOpen` / `AlbaIntelligenceHub.onOpenWizard` | **`duplicada`** | Duplica `AiRoutineWizardModal` (mismo motor `generateAlbaIntelligenceProgram`, mismo piloto `tryGenerateOwnerPilotGymProgram` y mismo `serializeProgramToRecord`). Se **retira de la interfaz** (todos los botones de "Crear con IA" abren `AiRoutineWizardModal`), **conservando su código intacto en el repo**. |
| `Pilot4WeekPreviewBanner` | `src/components/routines/Pilot4WeekPreviewBanner.tsx` | Vista interactiva de 4 semanas con etiqueta `Piloto` (solo dueño con interruptor ON) | **`funciona`** | Se conserva intacto dentro del asistente unificado. |

---

## 3. Panel autónomo y sesión de Hoy (`AutonomousTrainingCommandPanel.tsx` + `SmartWodTimersPanel.tsx`)

| Componente / Función | Archivo | Acción / Función | Estado | Observación |
|---|---|---|---|---|
| `AutonomousTrainingCommandPanel` — Estado de hoy y botón iniciar rutina | `src/components/routines/AutonomousTrainingCommandPanel.tsx:131` | Resuelve la rutina programada de hoy (`brief.calendar.todayResolution.routine`), adherencia semanal y botón para iniciarla | **`funciona`** | Lo funcional pasa directamente a la pestaña **`Hoy`**. |
| `AutonomousTrainingCommandPanel` — Reprogramación de sesión perdida | `src/components/routines/AutonomousTrainingCommandPanel.tsx:152` | Permite reportar motivo (falta de tiempo, descanso, enfermedad, dolor) y aplicar/revertir `calendarOverrides` reales | **`funciona`** | Se conserva dentro de **`Hoy`** (desplegable/contextual sin saturar la pantalla). |
| `AutonomousTrainingCommandPanel` — Colores hardcodeados en `stateTone` | `src/components/routines/AutonomousTrainingCommandPanel.tsx:143-150` | Usa `text-red-600`, `text-amber-600`, `text-emerald-600` sueltos | **`falla`** | Debe usar tokens `var(--alba-error)`, `var(--alba-warning)`, `var(--alba-success)`, `var(--alba-accent)`. |
| `SmartWodTimersPanel` | `src/components/routines/SmartWodTimersPanel.tsx` | Temporizadores AMRAP, EMOM, Tabata y For Time con audio y cuenta regresiva | **`funciona`** | Pasa a estar disponible como herramienta desplegable/rápida tanto en **`Hoy`** como dentro de la **sesión en vivo**. |

---

## 4. Rutinas, Programas, Sesión en vivo, Ejercicios e Historial

| Componente | Archivo | Acción / Función | Estado | Observación |
|---|---|---|---|---|
| `MyRoutinesSection` | `src/components/routines/MyRoutinesSection.tsx` | Listado de rutinas, carpetas, duplicar, editar, eliminar, exportar PDF, iniciar sesión | **`funciona`** | Vive en la pestaña **`Mi plan`** (sub-vista Rutinas). |
| `TrainingProgramsLibraryView` + `TrainingProgramDetailView` | `src/components/routines/TrainingProgramsLibraryView.tsx`, `TrainingProgramDetailView.tsx` | Lista de programas, detalle por semanas (incluyendo Semanas 1–4 del Piloto dueño), duplicar, archivar, iniciar sesión | **`funciona`** | Vive en la pestaña **`Mi plan`** (sub-vista Programas). |
| Sesión en vivo (`activeRoutine` en `RoutinesView.tsx`) | `src/components/RoutinesView.tsx:4880-5500` | Registro tabular de series (peso, reps, RIR/RPE, descanso, pausa/reanudar, finalizar, resumen, dolor 0–10 en sesiones Piloto dueño) | **`funciona`** | Se añade acceso rápido a **Temporizadores WOD** (`SmartWodTimersPanel`) sin perder el estado de la sesión en vivo. |
| `ExerciseExplorerModal` + `AnatomyBiomechanicsLibraryPanel` | `src/components/routines/ExerciseExplorerModal.tsx`, `AnatomyBiomechanicsLibraryPanel.tsx` | Catálogo de ejercicios, filtros por músculo/equipo, esquemas 2D/3D, anatomía y biomecánica | **`funciona`** | Vive en la pestaña **`Ejercicios`**. |
| `WorkoutHistoryPanel` | `src/components/WorkoutHistoryPanel.tsx` | Historial de sesiones completadas, incompletas, pruebas rápidas y entrenamientos libres, con búsqueda y filtros | **`funciona`** | Vive en la pestaña **`Historial`**. |
| `AlbaIntelligenceHub` + `FreeFormWorkoutReviewCard` + `AthletePerformanceMarksPanel` | `src/components/AlbaIntelligenceHub.tsx` | Chat científico, registro de entrenamientos en lenguaje libre (9 modalidades) y perfil de marcas en 3 niveles | **`funciona`** | Accesible desde **`Hoy`** y **`Ejercicios`**; su botón "Crear programa" apunta ahora al asistente unificado (`AiRoutineWizardModal`). |
| `ExerciseProgressAndRanksModal` | `src/components/routines/ExerciseProgressAndRanksModal.tsx` | Curva de progreso, 1RM estimado y rangos por ejercicio | **`funciona`** | Accesible desde las tarjetas de rutina en **`Mi plan`**. |

---

## 5. Resumen de problemas detectados a resolver en Fases 2–4
1. **Navegación sobrecargada**: carrusel de 8 tarjetas (`TrainingExplorerPillNav`) obliga a entrar y salir de pantallas constantemente → reemplazar por **4 pestañas fijas**: `Hoy`, `Mi plan`, `Ejercicios`, `Historial`.
2. **Doble asistente de IA**: coexistían `AiRoutineWizardModal` y `AlbaTrainingWizardModal` → unificar en `AiRoutineWizardModal` (retirando `AlbaTrainingWizardModal` de la UI sin borrar el archivo) y exponer un solo botón **"Crear plan"** con `"Que Alba lo haga"` y `"Hacerlo yo"`.
3. **Temporizadores aislados**: solo accesibles en una tarjeta separada → integrarlos como herramienta en **`Hoy`** y dentro de la **sesión en vivo**.
4. **Colores sueltos**: algunos textos/estados en `AutonomousTrainingCommandPanel` y `RoutinesView` aún usan `zinc-*`/`emerald-*`/`amber-*` → alinear a tokens `var(--alba-*)` y contrastes seguros a 360 px en claro y oscuro.
