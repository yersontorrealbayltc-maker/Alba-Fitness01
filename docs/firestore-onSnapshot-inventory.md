# Inventario de escuchas Firestore (`onSnapshot`) — Alba Fitness

Auditoría completa de las **45 llamadas a `onSnapshot`** en `src/` (9 documentos únicos + 36 consultas de colección).  
Todas las consultas de colección tienen `limit()`, todas cancelan su suscripción en el cleanup del `useEffect` al desmontar, las consultas duplicadas se comparten mediante el hub con conteo de referencias `src/services/sharedFirestoreSubscriptions.ts`, y las escuchas del shell se activan solo mientras la pestaña correspondiente está visible en `src/app/useTabScopedFirestoreSubscriptions.ts` (preservando siempre notificaciones compartidas, conversaciones/mensajes no leídos compartidos y las escuchas de cualquier sesión de entrenamiento activa).

---

## 1. Inventario completo de llamadas a `onSnapshot` (45 total)

| # | Archivo y línea | Función | Consulta / ruta Firestore | `limit()` (antes → después) | ¿Cancela al desmontar? | Pestaña(s) / componente consumidor | Estado de alcance |
|---:|---|---|---|---|---|---|---|
| 1 | `src/services/coachHistoryService.ts:250` | `subscribeCoachThreads` | `users/{uid}/coachThreads` (`where userId`) | Sin límite → **`limit(100)`** | Sí (`useEffect` cleanup) | `training` (y sesión activa) | Acotada a pestaña |
| 2 | `src/services/coachHistoryService.ts:467` | `subscribeCoachLibrary` | `users/{uid}/coachLibrary` (`where userId`) | Sin límite → **`limit(150)`** | Sí (`useEffect` cleanup) | `training` (y sesión activa) | Acotada a pestaña |
| 3 | `src/services/gym/communityService.ts:100` | `subscribeCommunityPosts` | `communityPosts` (`orderBy createdAt desc`) | `limit(80)` | Sí (`useEffect` cleanup) | `community`, `profile` | Acotada a pestaña |
| 4 | `src/services/gym/communityService.ts:371` | `subscribePostComments` | `communityPosts/{postId}/comments` | `limit(50)` | Sí (`SocialPostCard`) | `community` / `profile` (solo comentarios abiertos) | Bajo demanda |
| 5 | `src/services/gym/communityService.ts:498` | `subscribeCommunityStudies` | `communityStudies` (`orderBy createdAt desc`) | `limit(50)` | Sí (`ScienceStudiesSection`) | `community` (sección Estudios) | Bajo demanda |
| 6 | `src/services/gym/communityService.ts:594` | `subscribeBlockedUsers` | `users/{uid}/blockedUsers` (`where userId`) | Sin límite → **`limit(200)`** | Sí (`useEffect` cleanup) | `community`, `messages`, `profile` | Acotada a pestaña |
| 7 | `src/services/gym/creatorPayoutsClientService.ts:56` | `subscribeCreatorLedger` | `users/{uid}/creatorLedger` | `limit(60)` | Sí (`InstagramProfileView`) | `profile` (perfil propio) | Local a pestaña |
| 8 | `src/services/gym/creatorPayoutsClientService.ts:116` | `subscribeUserPayoutRequests` | `payoutRequests` (`where creatorId`) | `limit(30)` | Sí (`InstagramProfileView`) | `profile` (perfil propio) | Local a pestaña |
| 9 | `src/services/gym/membershipAndAdminService.ts:150` | `subscribeMonetizationSettings` | `doc(gymSettings/monetization)` | Documento único | Sí (`useEffect` cleanup) | Global (shell) | Global núcleo |
| 10 | `src/services/gym/membershipAndAdminService.ts:569` | `subscribeOwnUserControlAccess` | `doc(userControlStaff/{email})` | Documento único | Sí (`OwnerStaffManagementSection`) | `settings_hub` (panel admin/staff) | Bajo demanda |
| 11 | `src/services/gym/membershipAndAdminService.ts:585` | `subscribeAuthorizedStaff` | `userControlStaff` | Sin límite → **`limit(100)`** | Sí (`OwnerStaffManagementSection`) | `settings_hub` (panel admin/staff) | Bajo demanda |
| 12 | `src/services/gym/profileAndTrainingService.ts:227` | `subscribeUserProfile` | `doc(users/{uid})` | Documento único | Sí (`useEffect` cleanup) | Global (shell) | Global núcleo |
| 13 | `src/services/gym/profileAndTrainingService.ts:253` | `subscribeAttendance` | `users/{uid}/attendance` (`where userId`) | Sin límite → `limit(400)` → **`limit(1500)`** | Sí (`useEffect` cleanup) | `home`, `training` (y sesión activa), `nutrition`, `progress`, `community`, `notifications`, `profile` | Acotada a pestaña |
| 14 | `src/services/gym/profileAndTrainingService.ts:278` | `subscribeRoutines` | `users/{uid}/routines` (`where userId`) | Sin límite → **`limit(120)`** | Sí (`useEffect` cleanup) | `home`, `training` (y sesión activa), `nutrition`, `progress`, `profile` | Acotada a pestaña |
| 15 | `src/services/gym/profileAndTrainingService.ts:306` | `subscribeNotifications` | `users/{uid}/notifications` (`where userId`) | Sin límite → **`limit(100)`** | Sí (hub ref-counted) | Global (`notifications` badge + `NotificationsView`) | **Global compartida (1 sola)** |
| 16 | `src/services/gym/profileAndTrainingService.ts:334` | `subscribeWeights` | `users/{uid}/weights` (`where userId`) | Sin límite → `limit(400)` → **`limit(1000)`** | Sí (`useEffect` cleanup) | `home`, `training` (y sesión activa), `nutrition`, `progress`, `profile` | Acotada a pestaña |
| 17 | `src/services/gym/profileAndTrainingService.ts:709` | `subscribeTrainingPrograms` | `users/{uid}/trainingPrograms` (`where userId`) | Sin límite → **`limit(60)`** | Sí (`useEffect` cleanup) | `home`, `training` (y sesión activa) | Acotada a pestaña |
| 18 | `src/services/gym/profileAndTrainingService.ts:972` | `subscribeCoachMemory` | `doc(users/{uid}/coachMemory/main)` | Documento único | Sí (`useEffect` cleanup) | `home`, `training` (y sesión activa) | Acotada a pestaña |
| 19 | `src/services/gym/profileAndTrainingService.ts:1293` | `subscribeLiftLogs` | `users/{uid}/liftLogs` (`where userId`) | Sin límite → `limit(500)` → **`limit(2500)`** | Sí (`useEffect` cleanup) | `home`, `training` (y sesión activa), `progress`, `community`, `profile` | Acotada a pestaña |
| 20 | `src/services/gym/profileAndTrainingService.ts:1467` | `subscribeRoutineFolders` | `users/{uid}/routineFolders` (`where userId`) | Sin límite → **`limit(80)`** | Sí (`RoutinesView`) | `training` (y sesión activa) | Local a pestaña |
| 21 | `src/services/gym/profileAndTrainingService.ts:1544` | `subscribeCustomExercises` | `users/{uid}/customExercises` (`where userId`) | Sin límite → **`limit(150)`** | Sí (`RoutinesView`) | `training` (y sesión activa) | Local a pestaña |
| 22 | `src/services/gym/profileAndTrainingService.ts:1679` | `subscribeBodyMeasurements` | `users/{uid}/bodyMeasurements` (`where userId`) | Sin límite → `limit(200)` → **`limit(400)`** | Sí (`BodyMeasurementsSection`) | `progress` (hoja Medidas corporales) | Bajo demanda |
| 23 | `src/services/gym/profileAndTrainingService.ts:1801` | `subscribeProgressPhotos` | `users/{uid}/progressPhotos` (`where userId`) | Sin límite → **`limit(120)`** | Sí (`BodyMeasurementsSection`) | `progress` (hoja Fotos progreso) | Bajo demanda |
| 24 | `src/services/gym/profileAndTrainingService.ts:2042` | `subscribeUserAppPreferences` | `doc(users/{uid}/preferences/app)` | Documento único | Sí (`useUserAppPreferences`) | Global (idioma, tema, racha) | Global núcleo |
| 25 | `src/services/gym/socialMessagingAndCallsService.ts:66` | `subscribeAllPublicProfiles` | `publicProfiles` | `limit(200)` | Sí (`useEffect` cleanup) | `community`, `messages`, `profile`, `settings_hub` | Acotada a pestaña |
| 26 | `src/services/gym/socialMessagingAndCallsService.ts:86` | `subscribePublicProfile` | `doc(publicProfiles/{uid})` | Documento único | Sí (si se usa) | Servicio utilitario de perfil público | Bajo demanda |
| 27 | `src/services/gym/socialMessagingAndCallsService.ts:106` | `subscribeAllFollows` | `follows` | `limit(1000)` | Sí (`useEffect` cleanup) | `community`, `messages`, `profile` | Acotada a pestaña |
| 28 | `src/services/gym/socialMessagingAndCallsService.ts:222` | `subscribeActiveStories` | `stories` (`where expiresAtMs > now`) | `limit(120)` | Sí (`useEffect` cleanup) | `community`, `profile` | Acotada a pestaña |
| 29 | `src/services/gym/socialMessagingAndCallsService.ts:347` | `subscribeStoryInteractions` | `stories/{storyId}/interactions` | `limit(100)` | Sí (`StoriesBarAndViewer`) | `community` / `profile` (solo visor de historia abierto) | Bajo demanda |
| 30 | `src/services/gym/socialMessagingAndCallsService.ts:515` | `subscribeUserHighlights` | `publicProfiles/{uid}/highlights` | `limit(24)` | Sí (hub ref-counted) | `community` y `profile` (`InstagramProfileView`) | **Compartida y acotada** |
| 31 | `src/services/gym/socialMessagingAndCallsService.ts:793` | `subscribeUserConversations` | `conversations` (`array-contains uid`) | `limit(60)` | Sí (hub ref-counted) | Global (mensajes no leídos) + `messages` (`MessagesView`) | **Global compartida (1 sola)** |
| 32 | `src/services/gym/socialMessagingAndCallsService.ts:824` | `subscribeConversationMessages` | `conversations/{convId}/messages` | `limit(120)` | Sí (`MessagesView`) | `messages` (solo hilo abierto) | Bajo demanda |
| 33 | `src/services/gym/socialMessagingAndCallsService.ts:1073` | `subscribePartnerTypingStatus` | `doc(conversations/{convId}/typing/{uid})` | Documento único | Sí (`MessagesView`) | `messages` (solo hilo abierto) | Bajo demanda |
| 34 | `src/services/gym/socialMessagingAndCallsService.ts:1235` | `subscribeCallSession` | `doc(conversations/{convId}/calls/{callId})` | Documento único | Sí (`CallOverlayModal`) | `messages` (solo llamada activa) | Bajo demanda |
| 35 | `src/services/gym/socialMessagingAndCallsService.ts:1264` | `subscribeConversationCalls` | `conversations/{convId}/calls` | `limit(10)` | Sí (`MessagesView`) | `messages` (solo hilo abierto) | Bajo demanda |
| 36 | `src/services/gym/socialMessagingAndCallsService.ts:1389` | `subscribeCallIceCandidates` | `conversations/{convId}/calls/{callId}/candidates` | `limit(60)` | Sí (`CallOverlayModal`) | `messages` (solo llamada activa) | Bajo demanda |
| 37 | `src/services/nutritionService.ts:429` | `subscribeNutritionLogs` | `users/{uid}/nutritionLogs` (`orderBy createdAt desc`) | `limit(60)` → **`limit(300)`** | Sí (hub ref-counted) | `home`, `training` (y sesión activa), `nutrition` (`NutritionMacrosCard` + `AlbaFoodScanner`), `progress`, `settings_hub` | **Compartida y acotada** |
| 38 | `src/services/platformEvolutionService.ts:93` | `subscribeGyms` | `gyms` | `limit(50)` | Sí (`OwnerStaffManagementSection`) | `settings_hub` (panel admin/staff) | Bajo demanda |
| 39 | `src/services/platformEvolutionService.ts:196` | `subscribeCoachInvites` | `coachInvites` | `limit(50)` | Sí (`OwnerStaffManagementSection`) | `settings_hub` (panel admin/staff) | Bajo demanda |
| 40 | `src/services/platformEvolutionService.ts:296` | `subscribeCoachAthletes` | `coachAthletes` | `limit(80)` | Sí (`OwnerStaffManagementSection`) | `settings_hub` (panel admin/staff) | Bajo demanda |
| 41 | `src/services/platformEvolutionService.ts:390` | `subscribeMySubscriptions` | `creatorSubscriptions` | `limit(20)` | Sí (si se usa) | Servicio de suscripciones creador | Bajo demanda |
| 42 | `src/services/platformEvolutionService.ts:438` | `subscribeMyAdRewardClaims` | `adRewardClaims` (`where userId`) | `limit(10)` | Sí (`useEffect` cleanup) | Global (recompensa sin anuncios) | Global núcleo |
| 43 | `src/services/platformEvolutionService.ts:664` | `subscribeCreatorMonetizationStats` | `doc(users/{uid}/creatorStats/monetization)` | Documento único | Sí (`InstagramProfileView`) | `profile` (perfil propio) | Local a pestaña |
| 44 | `src/services/progressTelemetryService.ts:126` | `subscribeDailyCheckIns` | `users/{uid}/dailyCheckIns` (`orderBy dateKey desc`) | `limit(60)` → **`limit(365)`** (máx 400) | Sí (`ProgressView`) | `progress` | Local a pestaña |
| 45 | `src/services/progressTelemetryService.ts:264` | `subscribeHydrationLogs` | `users/{uid}/hydrationLogs` (`orderBy dateKey desc`) | `limit(60)` → **`limit(365)`** (compartido, máx 400) | Sí (hub ref-counted) | `progress` (`ProgressView`) y `training` (`HydrationGuideCard`) | **Compartida y local** |

---

## 2. Consultas duplicadas consolidadas en `sharedFirestoreSubscriptions.ts`

1. **`nutritionLogs`** (`subscribeNutritionLogs`): antes se abrían hasta **3 escuchas simultáneas** (`useAlbaAppState` + `NutritionMacrosCard` + `AlbaFoodScanner`). Ahora `AppTabContent` pasa `nutritionLogs` como prop a `NutritionMacrosCard` y todas las llamadas a `subscribeNutritionLogs(uid)` comparten **1 sola escucha `onSnapshot`** (`limit(300)`).
2. **`hydrationLogs`** (`subscribeHydrationLogs`): antes se abrían **2 escuchas simultáneas** cuando `ProgressView` y `HydrationGuideCard` (en `RoutinesView` con sesión activa) coincidían. Ahora comparten **1 sola escucha `onSnapshot`** (`limit(365)`), recortando en memoria al límite solicitado por cada consumidor.
3. **`userHighlights`** (`subscribeUserHighlights`): antes se duplicaba entre `useAlbaAppState` y `InstagramProfileView`. Ahora `useTabScopedFirestoreSubscriptions` solo la activa en `community` y el canal comparte **1 sola escucha `onSnapshot`** por `uid`.
4. **`userConversations`** (`subscribeUserConversations`): ahora mantiene **1 sola escucha compartida global** para el contador de mensajes no leídos y reutiliza exactamente la misma escucha cuando se abre `MessagesView`.
5. **`notifications`** (`subscribeNotifications`): mantiene **1 sola escucha compartida global** con `limit(100)`.

---

## 3. Escuchas `onSnapshot` activas por pestaña (antes vs. después)

> Conteo exacto en reposo por pestaña (sin sesión de entrenamiento en segundo plano ni modales/hilos/hojas secundarias abiertas).  
> **Global base después**: **6** (`userAppPreferences`, `userProfile`, `monetizationSettings`, `myAdRewardClaims`, `notifications` compartida, `userConversations` compartida).

| Pestaña | Antes (activas en reposo) | Después (activas en reposo) | Variación | Notas |
|---|---:|---:|---:|---|
| `home` | 20 | **13** | **-7 (-35%)** | Cierra todas las escuchas sociales y de hilos/biblioteca Coach. |
| `training` | 22 (+1 con `HydrationGuideCard` abierta) | **17** (+1 `hydrationLogs` si se abre guía) | **-5 (-23%)** | Cierra todas las escuchas sociales; con sesión activa se preservan al cambiar de pestaña. |
| `nutrition` | 22 (23 con escáner abierto) | **10** (10 con escáner abierto) | **-12 (-55%)** | Elimina duplicados de `nutritionLogs` y cierra escuchas sociales/coach/lifts. |
| `progress` | 22 (24 con hoja Medidas/Fotos) | **13** (15 con hoja Medidas/Fotos) | **-9 (-41%)** | Comparte `hydrationLogs` y cierra escuchas sociales/coach/programas. |
| `community` | 20 | **14** | **-6 (-30%)** | Cierra rutinas, programas, pesos, nutrición y coach. |
| `messages` | 21 (+3 con chat abierto) | **9** (+3 con chat abierto) | **-12 (-57%)** | Reutiliza la escucha compartida de `userConversations` y cierra fitness/posts/stories. |
| `notifications` | 20 | **7** | **-13 (-65%)** | Solo núcleo global + `attendance`. |
| `profile` (propio / ajeno) | 24 / 21 | **19 / 16** | **-5 (-21% / -24%)** | Elimina duplicado de `userHighlights` y cierra nutrición/programas/coach. |
| `settings_hub` | 20 (+5 panel admin) | **8** (+5 panel admin) | **-12 (-60%)** | Solo núcleo global + `nutritionLogs` + `allPublicProfiles`. |

---

## 4. Verificación de `limit()` frente a cálculos históricos (Sección D)

| Consulta (`onSnapshot`) | `limit()` Sección C | ¿Alimenta cálculos? | Riesgo de cifras incompletas | Ajuste aplicado |
|---|---:|---|---|---|
| `subscribeAttendance` (`users/{uid}/attendance`) | `400` | **Sí**: racha (`calculateCurrentStreak`), calendario de asistencia, informe mensual PDF, resumen anual en Progreso | **Alto**: >13 meses de uso diario truncaría racha histórica y calendario | **Subido a `limit(1500)`** (~4+ años diarios, sin índice compuesto extra) |
| `subscribeWeights` (`users/{uid}/weights`) | `400` | **Sí**: tendencias de peso, gráfica histórica, calibración de calorías, informe mensual | **Medio-Alto**: pesaje diario supera 400 en 13 meses | **Subido a `limit(1000)`** (~2.7 años diarios) |
| `subscribeLiftLogs` (`users/{uid}/liftLogs`) | `500` | **Sí**: récords personales (PRs), curvas de fuerza, rangos de fuerza (`strengthRanksEngine`), volumen e informe mensual | **Alto**: 5–8 ejercicios × 4 días/semana generan >1,000 registros/año; `500` truncaría PRs históricos | **Subido a `limit(2500)`** |
| `subscribeNutritionLogs` (`users/{uid}/nutritionLogs`, `orderBy createdAt desc`) | `60` | **Sí**: informe mensual PDF (30 días), resumen semanal y adherencia nutricional en Progreso/Inicio | **Alto**: a 4–5 comidas/día, `60` solo cubre **12–15 días**, truncando el informe mensual | **Subido a `limit(300)`** (~60–75 días completos) |
| `subscribeDailyCheckIns` (`users/{uid}/dailyCheckIns`, `orderBy dateKey desc`) | `60` (máx `180`) | **Sí**: gráficas de sueño, energía, estrés y recuperación en `ProgressView` (períodos `30d`, `90d`, `365d/todo`) | **Alto**: `60` truncaba las vistas `90d` y `365d` | **Subido a `limit(365)`** (máx `400`) |
| `subscribeHydrationLogs` (`users/{uid}/hydrationLogs`, `orderBy dateKey desc`) | `60` (máx `180`) | **Sí**: historial y adherencia de hidratación en `ProgressView` (`30d`, `90d`, `365d/todo`) | **Alto**: `60` truncaba las vistas `90d` y `365d` | **Subido a `limit(365)`** compartido (máx `400`) |
| `subscribeBodyMeasurements` (`users/{uid}/bodyMeasurements`) | `200` | **Sí**: evolución histórica de perímetros corporales y % grasa | **Bajo-Medio**: mediciones semanales a varios años | **Subido a `limit(400)`** (~7.5 años semanales) |
| `subscribeRoutines`, `subscribeTrainingPrograms`, `subscribeRoutineFolders`, `subscribeCustomExercises` | `120`, `60`, `80`, `150` | No (catálogo personal activo) | Ninguno (acotados muy por encima de uso real) | Sin cambios |
| `subscribeNotifications`, `subscribeUserConversations`, `subscribeConversationMessages`, `subscribeConversationCalls`, `subscribeCallIceCandidates` | `100`, `60`, `120`, `10`, `60` | Solo contadores recientes de bandeja/chat activo | Ninguno | Sin cambios |
| `subscribeCommunityPosts`, `subscribePostComments`, `subscribeCommunityStudies`, `subscribeAllPublicProfiles`, `subscribeAllFollows`, `subscribeActiveStories`, `subscribeStoryInteractions`, `subscribeUserHighlights`, `subscribeBlockedUsers` | `80`, `50`, `50`, `200`, `1000`, `120`, `100`, `24`, `200` | No (feeds y relaciones sociales paginadas/recientes) | Ninguno | Sin cambios |
| `subscribeCoachThreads`, `subscribeCoachLibrary`, `subscribeProgressPhotos`, `subscribeCreatorLedger`, `subscribeUserPayoutRequests`, `subscribeGyms`, `subscribeCoachInvites`, `subscribeCoachAthletes`, `subscribeMySubscriptions`, `subscribeMyAdRewardClaims`, `subscribeAuthorizedStaff` | `100`, `150`, `120`, `60`, `30`, `50`, `50`, `80`, `20`, `10`, `100` | No (historiales de vista/gestión acotados) | Ninguno | Sin cambios |
