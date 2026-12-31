# Informe de Rediseño — Apartado de Entrenamiento (Alba Fitness)

- **Rama de trabajo:** `rediseno-entrenamiento` (sin fusionar a `main`, sin publicar ni desplegar)
- **Inventario base (Fase 1):** [`docs/inventario-entrenamiento.md`](./inventario-entrenamiento.md)
- **Commits por fase:**
  - Fase 1 (`13e2c8c`): Inventario completo de pantallas, botones y funciones de Entrenamiento.
  - Fase 2 (`b1bfc2d`): Componentes de la nueva estructura de 4 pestañas, selector único `"Crear plan"` y pestaña `"Hoy"`.
  - Fase 3 (`6792e36`): Integración en `RoutinesView.tsx`, unificación del asistente IA, temporizadores en `Hoy` y en vivo, y actualización de pruebas de navegación.
  - Fase 4 (este commit): Auditoría 360 px / contraste / `>= 12px` / `>= 44px`, endurecimiento de `workoutHistory.ts`, prueba E2E completa y este informe.

---

## 1. Antes y después

| Aspecto | Antes | Después |
| --- | --- | --- |
| **Navegación principal** | Hub de carrusel con 8 tarjetas (`TrainingExplorerPillNav` + `TrainingExclusiveArea`) + botones duplicados para abrir rutinas, programas, historial, crear, biblioteca y mi entrenamiento. | **4 pestañas fijas y directas** (`TrainingTopTabBar`): **Hoy**, **Mi plan**, **Ejercicios** e **Historial**, diseñadas para caber en una sola fila de `grid-cols-4` a **360 px** sin desbordamiento horizontal. |
| **Pantalla inicial (`Hoy`)** | El usuario entraba a un menú de tarjetas y debía elegir a dónde ir antes de poder entrenar. | Entra directo a **Hoy** (`TrainingTodayTab`) con **un único botón grande principal** (`min-h-[52px]`, naranja `--alba-accent`) para **Empezar** la rutina de hoy, **Continuar** una sesión pausada o **Crear mi primer plan** si está vacío. |
| **Temporizadores (Tabata / EMOM / AMRAP / Cronómetro)** | Ocultos dentro de una tarjeta del carrusel, desconectados de la sesión activa. | Disponibles como **herramienta plegable** tanto en **Hoy** (`today-toggle-timers-btn`) como en el **encabezado de la sesión en vivo** (`live-session-timers-btn`). |
| **Panel autónomo (`AutonomousTrainingCommandPanel`)** | Vivía en una vista aparte (`Mi entrenamiento`) con colores escritos a mano (`text-red-500`, `text-amber-500`, etc.). | Sus funciones reales (calendario de hoy, adherencia, reprogramación real y acceso directo a iniciar) viven ahora en **Hoy**, usando exclusivamente tokens `--alba-*`. |
| **Creación de planes** | Dos asistentes de IA distintos (`AiRoutineWizardModal` y `AlbaTrainingWizardModal`) más dos entradas separadas para el editor manual. | **Un único botón `"Crear plan"`** en la cabecera (`training-create-plan-btn`) que abre `CreatePlanChooserModal` con 2 opciones claras: **"Que Alba lo haga"** (asistente IA unificado `AiRoutineWizardModal`) y **"Hacerlo yo"** (`RoutineEditorModal`). |
| **Rutinas y Programas** | Separados en tarjetas distintas del hub. | Unificados en **Mi plan** con subpestañas limpias **Rutinas** y **Programas** (`plan-subtab-routines` / `plan-subtab-programs`), conservando carpetas, duplicado, edición, detalle de programa y el modo **Piloto de 4 semanas solo para el dueño**. |
| **Biblioteca y Anatomía** | Dispersos entre tarjetas y drawers. | Agrupados en **Ejercicios** (`AnatomyBiomechanicsLibraryPanel`, explorador de ejercicios, Alba Form, programas predefinidos y Alba Hub). |
| **Historial** | Accesible solo desde tarjeta o drawer secundario. | Pestaña propia **Historial** (`WorkoutHistoryPanel`) que muestra sesiones verificadas, incompletas, pruebas rápidas y entrenamientos libres. |

---

## 2. Qué se retiró de la interfaz (código conservado sin borrar)

Siguiendo la regla de seguridad de la Fase 3, **no se borró ningún archivo de código fuente ni dato de usuario**; los componentes retirados permanecen en el repositorio para poder revertir o consultar en cualquier momento:

1. **`src/components/routines/TrainingExplorerPillNav.tsx`**
   - *Motivo:* Reemplazado por `src/components/routines/TrainingTopTabBar.tsx` (4 pestañas fijas sin carrusel). Sus pruebas unitarias en `TrainingAreaRedesign.test.tsx` siguen pasando.
2. **`src/components/AlbaTrainingWizardModal.tsx`**
   - *Motivo:* Era el segundo asistente de IA duplicado. Todos los accesos a generación con IA en `RoutinesView.tsx` apuntan ahora al asistente unificado `src/components/routines/AiRoutineWizardModal.tsx` (que cubre objetivos y prioridad, deporte y nivel, días, tiempo, equipo, dolor o lesiones, revisión y guardado).
3. **Secciones redundantes en `src/components/RoutinesView.tsx`**
   - Carrusel `TrainingExclusiveArea` de 8 tarjetas, vista independiente `"Crear rutina"` y vista independiente `"Mi entrenamiento"`. Sus rutas hash externas (`today`, `routines`, `programs`, `create`, `library`, `my_training`) se mapean de forma compatible a las 4 pestañas (`today`, `plan`, `exercises`, `history`) para no romper enlaces ni IDs.

---

## 3. Qué se preservó intacto

- **Rutinas guardadas e IDs de usuario/ejercicios:** Ningún esquema, colección de Firestore ni ID fue modificado ni eliminado.
- **Modo sin conexión:** Aviso visible en `TrainingStatusBanners` (`isOnline={false}`) y cola local `alba_offline_workout_queue_<uid>` con sincronización automática al volver la red.
- **Piloto de gym (4 semanas) solo para el dueño:** Intacto detrás de `isOwner={Boolean(isAdmin)}` y su interruptor privado.
- **Reglas de Planche y Front Lever:** Fuente única de verdad y progresiones científicas intactas (todas sus pruebas unitarias en verde).
- **Reglas de seguridad, permisos y 2FA:** Sin cambios en `firestore.rules`, `storage.rules` ni en el servidor.

---

## 4. Decisiones reversibles tomadas

1. **Pestaña inicial por defecto = `Hoy`:** Al abrir Entrenamiento el usuario aterriza en `Hoy` en lugar del antiguo carrusel. *Reversible:* basta cambiar el valor inicial de `trainingSection` en `RoutinesView.tsx`.
2. **Asistente IA conservado = `AiRoutineWizardModal`:** Se mantuvo como asistente único porque ya integra la selección de objetivos, deporte, nivel, días, tiempo, equipo, lesiones, revisión previa y conexión con el motor unificado + piloto del dueño. *Reversible:* `AlbaTrainingWizardModal.tsx` sigue en disco.
3. **Temporizadores plegables por defecto:** En `Hoy` y en la sesión en vivo comienzan cerrados (`false`) para no saturar pantallas de 360 px y se despliegan en 1 toque. *Reversible:* estado local booleano en `TrainingTodayTab.tsx` y `RoutinesView.tsx`.
4. **Badge de conteo compacto en pestañas `Mi plan` e `Historial`:** Usa `truncate max-w-full` dentro de `grid-cols-4` para evitar desbordamiento horizontal en 360 px. *Reversible:* prop opcional en `TrainingTopTabBar.tsx`.

---

## 5. Qué falló y cómo se reparó

| Incidencia | Causa | Reparación |
| --- | --- | --- |
| **Crash en `Historial` (`Cannot read properties of undefined (reading 'normalize')`)** | Detectado por la prueba E2E de Fase 4: `normalizeText()` en `src/utils/workoutHistory.ts:83` fallaba si un `AttendanceLog` antiguo llegaba sin `routineName`. | Se endureció `normalizeText(value?: string | null)` usando `String(value ?? '')` en `src/utils/workoutHistory.ts`. |
| **Colores fijos en `AutonomousTrainingCommandPanel.tsx`** | `stateTone` usaba clases hardcoded (`text-red-500`, `text-amber-500`, etc.) fuera del sistema de tokens. | Migrado a `var(--alba-error)`, `var(--alba-warning)`, `var(--alba-success)` y `var(--alba-accent)`. |
| **3 pruebas existentes apuntaban a `explorer-pill-routines` / `Mis programas (1)`** | `RoutinesView.test.tsx`, `TrainingTabLifecycle.test.tsx` y `masterTransformation.test.tsx` hacían clic en el carrusel retirado. | Se actualizó únicamente el selector de navegación a `training-tab-plan` y `plan-subtab-programs`, manteniendo intactas todas las aserciones de negocio. |
| **Fallo preexistente: `tests/shared/foodCatalog.test.ts` (1 prueba)** | Falta el archivo original `public/assets/aistudio/base_alimentos_nutricion_d4681656.csv` en el repositorio (previo a este rediseño y fuera del módulo de Entrenamiento). | **No se debilitó ni borró la prueba.** Sigue reportada de forma transparente hasta que subas el CSV original. |

---

## 6. Calidad y validaciones ejecutadas

- **Lint (`npm run lint`):** 0 errores.
- **Build (`npm run build`):** Compilación de producción exitosa.
- **Pruebas unitarias y E2E (`npm test`):** **112/113 archivos en verde** (760/761 pruebas pasando; únicamente falla la prueba preexistente `foodCatalog.test.ts` por falta del CSV original).
- **Auditoría de diseño en archivos nuevos/editados de Entrenamiento:**
  - `0` textos menores a `12 px` (`text-[8..11]px`).
  - `0` combinaciones rotas de contraste `dark:bg-white` + `dark:text-[var(--alba-ink)]`.
  - Botones táctiles de `min-h-[44px]` (`min-h-[52px]` en el botón principal de `Hoy`).
  - Estados cubiertos: **vacío** (`Hoy`, `Mi plan`, `Historial`), **carga** (`TrainingSubscreenSkeleton` / spinners de guardado), **error** (`workoutError` / `actionNotice` con `role="alert"`), **sin conexión** (`TrainingStatusBanners` + cola offline).
- **Prueba E2E dedicada (`src/components/routines/TrainingRedesignE2E.test.tsx`):**
  - Verifica de punta a punta: estado vacío en `Hoy` -> `"Crear plan"` -> `"Hacerlo yo"` -> crear y guardar rutina -> abrir en `Mi plan` -> iniciar sesión en vivo -> abrir/cerrar temporizador en vivo -> pausar y reanudar -> completar series -> finalizar sesión -> verla registrada en `Historial`.
  - Verifica también `"Que Alba lo haga"` -> asistente IA unificado, botones `>= 44 px` y banner sin conexión.

### Qué NO se pudo verificar en este entorno
- Render visual y gestos táctiles en un **teléfono físico real de 360 px** (en modo claro y modo oscuro) con conexión real a **Firebase Auth / Firestore**.
- Medición automática de ratio de contraste WCAG sobre píxeles renderizados en un navegador real (se verificó mediante tokens semánticos `--alba-*` y pruebas estáticas de clases).
- Sincronización real de la cola offline al desconectar y reconectar Wi-Fi/datos móviles en dispositivo físico.

---

## 7. Cómo probarlo en 10 minutos

1. **Preparación (1 min):**
   - En tu máquina local, cámbiate a la rama `rediseno-entrenamiento`, ejecuta `npm run dev` y abre la app en Chrome DevTools en modo móvil **360 × 800 px** (prueba primero en tema claro y luego cambia a tema oscuro).
2. **Navegación de 4 pestañas y estado vacío/activo (1 min):**
   - Entra a **Entrenamiento**. Verifica que arriba aparecen **Entrenamiento** + el botón único **Crear plan**, y debajo la barra de 4 pestañas: **Hoy**, **Mi plan**, **Ejercicios**, **Historial** sin scroll horizontal.
3. **Crear plan manual y guardar (2 min):**
   - Toca **Crear plan** -> elige **Hacerlo yo**.
   - Pon un título (ej. `"Prueba 10 min"`), añade al menos 1 ejercicio y toca **Guardar rutina**.
   - Ve a **Mi plan** y confirma que tu rutina aparece en **Rutinas** (y revisa la subpestaña **Programas**).
4. **Probar el asistente IA unificado (1 min):**
   - Toca **Crear plan** -> **Que Alba lo haga**.
   - Recorre los pasos (objetivos, deporte/nivel, días/tiempo/equipo, dolor/lesiones) y comprueba que solo existe este asistente unificado.
5. **Entrenar, temporizadores, pausar y terminar (3 min):**
   - Vuelve a **Hoy**: abre y cierra **Temporizadores** y revisa el panel autónomo.
   - Toca el botón grande **Empezar** (o inicia tu rutina desde **Mi plan**).
   - Dentro de la sesión en vivo: abre **Temporizadores** desde la cabecera, toca **Pausar** (verifica la insignia **En pausa**) y luego **Reanudar**.
   - Registra peso/reps, marca tus series y toca **Finalizar y registrar asistencia hoy**.
6. **Historial, Ejercicios y modo sin conexión (2 min):**
   - Abre la pestaña **Historial** y verifica que la sesión recién terminada aparece listada.
   - Abre **Ejercicios** y confirma que Anatomía, Explorador y programas predefinidos cargan sin errores.
   - En DevTools -> pestaña *Network* -> activa **Offline**: confirma que aparece el aviso **Sin conexión** en Entrenamiento.
