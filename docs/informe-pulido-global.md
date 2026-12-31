# Informe de Pulido Global de Interfaz y Animaciones — Alba Fitness

- **Rama:** `rediseno-entrenamiento` (sin fusionar a `main`, sin push ni despliegue)
- **Alcance:** Sistema de animaciones global (150–280 ms + `prefers-reduced-motion`), primitivas UI, Navegación/Shell, Inicio, Entrenamiento, Nutrición, Progreso, Comunidad, Mensajes, Notificaciones y Perfil.

---

## 1. Sistema de Animaciones (150–280 ms, GPU y `prefers-reduced-motion`)

En [`src/index.css`](../src/index.css) se añadieron tokens y utilidades de movimiento consistentes, usando únicamente `transform` y `opacity` (sin provocar reflujos de diseño):

| Utilidad / Token | Duración | Uso en la app |
| --- | --- | --- |
| `--alba-motion-fast` / `.alba-press` | `150 ms` | Respuesta táctil (`scale(0.98)`) en botones principales, pestañas, navegación inferior y cierre de paneles. |
| `--alba-motion-normal` / `.alba-view-enter` | `220 ms` | Entrada suave al cambiar entre **Inicio**, **Entrenamiento** (sus 4 pestañas), **Nutrición**, **Progreso**, **Comunidad**, **Mensajes**, **Notificaciones** y **Perfil**. |
| `.alba-modal-enter` + `.alba-backdrop-enter` | `220 ms` / `180 ms` | Entrada limpia de modales y fondos semitransparentes (`CreatePlanChooserModal`, `BottomSheet`). |
| `.alba-panel-reveal` | `200 ms` | Despliegue suave de secciones colapsables (`CollapsibleSection`) y cajones de **Temporizadores** en `Hoy` y en la sesión en vivo. |
| `.alba-check-pop` | `240 ms` | Confirmación visual para marcas completadas e indicadores de éxito. |

- **Accesibilidad:** Todas las utilidades se neutralizan automáticamente bajo `@media (prefers-reduced-motion: reduce)` y bajo la preferencia manual `html.alba-reduced-motion`.
- Se normalizaron las transiciones de `.alba-btn-primary` y `.alba-btn-secondary` a `160 ms` para mantener el 100% dentro del rango `150–300 ms`.

---

## 2. Cobertura 100% de Tipografía (`>= 12 px`), Contraste y Estado Sin Conexión

- **Cero textos menores a 12 px en toda la aplicación:** Se eliminaron las últimas 46 apariciones de `text-[10px]` / `text-[11px]` en `AlbaFoodScanner`, `FoodBreakdownChevronList`, `GuidedCaptureReferenceBar`, `ProgressMuscleVolumeMapCard`, `DailyCheckInAndSleepCard`, `AlbaStrengthLevelsCard`, `PWAInstallButton` y `AdminPerfDiagnosticsModal`.
- **Cobertura 100% de aviso sin conexión:** Se añadió `<OfflineBanner />` en **Mensajes** (`MessagesView.tsx`) y **Perfil** (`InstagramProfileView.tsx`), completando el 100% de pantallas principales junto con Inicio, Entrenamiento, Nutrición, Progreso, Comunidad y Notificaciones.
- **Primitivas UI y Navegación (`BottomSheet`, `Button`, `BottomNav`, `CollapsibleSection`, `AppNavigationChrome`, `HomeDashboardView`):**
  - Botones táctiles de la barra lateral (`Cambiar tema`, `Fitness / Social`) elevados a `min-h-[44px]`.
  - Sustitución de colores escritos a mano (`dark:bg-[#0A0C0F]`, `bg-[#111115] dark:bg-[#FAFAFA]`, `bg-[#0F1115] dark:bg-white`) por variables semánticas (`--alba-canvas`, `--alba-surface`, `--alba-ink`, `--alba-accent`).
  - **0 combinaciones rotas de contraste oscuro** en todo `src/`.

---

## 3. Blindaje Automático y Resultados de Validación

Se creó [`src/design/globalQualityContract.test.ts`](../src/design/globalQualityContract.test.ts) para evitar regresiones futuras en:
1. Cero textos `< 12 px` en producción.
2. Cero contrastes rotos `dark:bg-white` + `dark:text-[var(--alba-ink)]`.
3. Presencia de los tokens/utilidades de animación `150–280 ms` y soporte a `prefers-reduced-motion`.
4. Presencia de estado sin conexión en las 8 pantallas principales.

- **`npm run lint`:** 0 errores.
- **`npm run build`:** Compilación de producción exitosa.
- **`npm test`:** **113/114 archivos en verde (764/765 pruebas pasando)**; únicamente falla la prueba preexistente `tests/shared/foodCatalog.test.ts` por falta del CSV original `public/assets/aistudio/base_alimentos_nutricion_d4681656.csv`.

### Qué no se pudo verificar en este entorno
- Inspección visual en un teléfono real de 360 px (claro y oscuro) con conexión en vivo a Firebase y prueba táctil de fluidez a 60 fps.
