# Arquitectura de Backend y Límites de Seguridad — Alba Fitness

Este documento detalla qué funciones operan directamente sobre **Firebase Auth, Cloud Firestore y Firebase Storage** desde el cliente (protegidas por `firestore.rules` y `storage.rules`) y qué automatizaciones requieren **Cloud Functions (plan Firebase Blaze)** o infraestructura externa dedicada.

## 1. Implementado y Protegido Hoy en Cliente + Reglas de Seguridad

- **Autenticación y roles separados:** `membershipTier` (`promedio`, `pro`, `elite`) está desacoplado de `role` (`admin`, `coach`, `staff`, `user`). Los usuarios no pueden autopromoverse a `pro`, `elite`, `coach` o `admin` en `firestore.rules`.
- **Subida de medios (Firebase Storage + `storage.rules`):**
  - Imágenes comprimidas (máx. 2 MB) y videos nativos (máx. 8 MB) restringidos en `storage.rules` a usuarios con membresía Pro/Elite vigente (`proExpiresAt > request.time`), rol Coach o Administrador.
  - Notas de voz (máx. 250 KB) permitidas para usuarios autenticados verificados.
- **Vistas de video deduplicadas cada 24h (`creatorVideoViews/{dedupeId}`):**
  - Documentos inmutables indexados por `videoId_viewerUid_YYYY-MM-DD`.
  - Las reglas impiden auto-vistas (`viewerUid != creatorId`), modificaciones y borrados desde cliente.
  - Los clientes **no** pueden escribir en `users/{uid}/creatorStats/monetization` ni en `users/{uid}/creatorLedger/{entryId}`.
- **Recompensas por anuncio (`adRewardClaims/{claimId}`):**
  - Flujo en 2 pasos (`pending` -> `completed`) con `startedAt: serverTimestamp()` y validación en reglas (`request.time >= existing().startedAt + duration.value(4, 's')`).
- **Liquidación administrativa por bloques (80% creador / 20% plataforma):**
  - El propietario (`yersontorrealbayltc@gmail.com`) puede auditar métricas acumuladas y ejecutar `adminSettleCreatorViewBlock` en un batch atómico hacia `creatorLedger` y `creatorStats`.

## 2. Automatizaciones Pendientes de Cloud Functions (Plan Blaze / Servidor)

1. **Agregación automática de `creatorVideoViews` -> `creatorStats`:**
   - Un trigger `onDocumentCreated("creatorVideoViews/{dedupeId}")` en Cloud Functions debe incrementar `unsettledValidViews`, `totalValidAdViews` o `totalOrganicViews` en `users/{creatorId}/creatorStats/monetization` y disparar liquidaciones automáticas al alcanzar `creatorViewsBlockSize` vistas válidas.
   - Sin este trigger en servidor, la consolidación final de contadores y bloques requiere ejecución administrativa verificada.
2. **Pasarela de pagos real (Stripe / MercadoPago Webhooks):**
   - El checkout redirige a la URL configurada por el propietario (`proCheckoutUrl`).
   - La activación automática y renovación recurrente de `proExpiresAt` y `subscriptions/{subId}` requiere un endpoint HTTPS (Cloud Function / backend Node) que verifique la firma criptográfica del webhook de la pasarela antes de actualizar Firestore con Firebase Admin SDK.
3. **Videollamadas WebRTC en redes NAT simétricas estrictas:**
   - La señalización peer-to-peer (`conversations/{convId}/calls`) usa servidores STUN públicos. Para cobertura cercana al 100% en redes móviles corporativas o CGNAT estricto se requiere configurar credenciales efímeras de un servidor **TURN** (ej. Twilio, Cloudflare Calls o `coturn`).
