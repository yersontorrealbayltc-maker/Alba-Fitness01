# Security Summary

Se revisaron los módulos críticos de backend, reglas y servicios asociados de **Alba Fitness** (`server.ts`, `server/mfaService.ts`, `server/stripeWebhook.ts`, `server/scientificSourcesService.ts`, `server/gemini/typesAndConfig.ts`, `server/nutritionService.ts`, `server/monetization/payoutsAndStatsService.ts`, `firestore.rules` y `storage.rules`) y se resolvieron **7 problemas concretos** de seguridad y validación.

### Issues Resolved

| Área | Archivo | Problema detectado y corregido | Estado |
|---|---|---|---|
| Redirección de pago | `server.ts` | `POST /api/payments/create-checkout-session` aceptaba `req.protocol` y `req.get('host')` como respaldo para `success_url`/`cancel_url`. Se sustituyó por `resolveCheckoutAppOrigin()`, que solo admite orígenes validados por entorno (`APP_URL`, `WEBAUTHN_ORIGINS`, `VITE_APP_URL` no preview) y falla cerrado (`503`) en producción si faltan. | Resuelto |
| Protección de enrolamiento y preferencias MFA | `server/mfaService.ts`, `server.ts` | Un token portador sin desafío reciente podía iniciar o confirmar la sobrescritura de TOTP en cuentas con MFA activo, y `/api/security/mfa/biometric/disable` o `/preferences` dejaban de exigir MFA si `requireOnSensitiveActions` estaba desactivado. Se añadió `authorizeTotpEnrollmentInTx` (`403 MFA_REAUTH_REQUIRED` / `409 TOTP_ALREADY_EXISTS`) y `requireMfaWhenEnabled`. | Resuelto |
| Verificación de correo y entrada en rutas API | `server.ts` | Varias rutas (`/api/ai/*`, `/api/nutrition/*`, `/api/creator/dashboard`, `/api/monetization/ad-event`, `/api/webrtc/ice-config`) usaban una ruta alterna de autenticación sin compartir `verifyBearerFn` y sin responder `403` uniforme para correos no verificados; además aceptaban rangos/objetos sin acotar en dashboard, nutrición y prompts de IA. Se unificó `verifyBearerFn` con rechazo `403` si `emailVerified !== true` y se añadieron validadores y sanitizadores acotados. | Resuelto |
| Validación de montos y reembolsos en webhooks Stripe | `server/stripeWebhook.ts` | `extractAmountUsd` enmascaraba un monto explícito de `$0` con el precio predeterminado (`2.99`), `invoice.paid` no rechazaba facturas sub-pagadas explícitas y un reembolso parcial marcaba `lastAction: 'refunded_or_disputed'`, interfiriendo con renovaciones en el mismo segundo. Se separó `hasExplicitAmount`, se rechazaron checkouts/facturas sub-pagadas (`$0`, `no_payment_required`, parciales) y se registró `partial_refund`. | Resuelto |
| Validación anti-SSRF en URLs externas | `server/scientificSourcesService.ts` | `sanitizeExternalHttpUrl` no bloqueaba credenciales embebidas en URL, IPs IPv6 privadas/link-local/IPv4-mapped (`::ffff:...`), CGNAT (`100.64.0.0/10`), `metadata.google.internal` ni hostnames numéricos decimales/hexadecimales. Se reforzó usando `node:net`. | Resuelto |
| Sanitización de errores sin secretos | `server/gemini/typesAndConfig.ts` | `sanitizeSecretFreeError` no redactaba secretos `whsec_...`, bloques PEM privados, credenciales en query string (`?key=`, `&token=`) ni líneas de stack trace. Se ampliaron los patrones y recorte seguro. | Resuelto |
| Límite de recompensa por anuncios en Firestore | `firestore.rules` | `adRewardClaims` solo exigía `expiresAtMs > 0` al completarse, permitiendo fijar expiraciones indefinidas desde cliente. Se acotó a `incoming().expiresAtMs <= request.time.toMillis() + 86460000` (~24 h + 60 s de tolerancia). | Resuelto |

### Safeguards Verified

- **Colección privada de secretos MFA (`userMfaSecrets/{userId}` y legado `/users/{userId}/security/{configId}`)**: Regla explícita `allow read, write: if false;` en `firestore.rules`; cifrado TOTP AES-256-GCM con HKDF por usuario, códigos de recuperación `scrypt` (`>= 80` bits de entropía), anti-reuso por paso TOTP y WebAuthn con `@simplewebauthn/server`.
- **Acciones sensibles autorizadas en servidor**: `requireRecentMfa` y `requireMandatoryMfa` protegen checkout, retiros/revisiones de creadores, cambios de membresía, exportación y borrado recursivo de cuenta (`POST /api/account/export`, `/api/account/delete`, `/api/membership/change`).
- **Cabeceras de seguridad y evaluación local**: `Cache-Control: no-store` en `/api/*`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `Content-Security-Policy` en producción, y endpoints `/api/dev-eval/*` bloqueados en producción y limitados a loopback estricto sin encabezados proxy en desarrollo.
- **Estado de dependencias**: Revisado sin dependencias adicionales instaladas; la verificación en emulador de reglas requiere un entorno con Java Runtime disponible.

## PoC Verification

Cada corrección quedó cubierta con pruebas automatizadas unitarias y de integración HTTP:

1. **Origen seguro en Stripe Checkout (`server.integration.test.ts` — caso `7`)**
   - Paso 1: Llamar a `resolveCheckoutAppOrigin({ NODE_ENV: 'production' })` sin `APP_URL` ni `WEBAUTHN_ORIGINS`. Resultado: devuelve `null` (el endpoint devuelve HTTP `503` sin leer cabeceras `Host`).
   - Paso 2: Pasar `APP_URL: 'https://user:pass@evil.example'` y `VITE_APP_URL: 'https://aistudio.google.com/preview'`. Resultado: ambos son rechazados (`null`).
   - Paso 3: Pasar `APP_URL: 'https://app.albafitness.com/billing'`. Resultado: devuelve exactamente `'https://app.albafitness.com'`.

2. **Bloqueo de sobrescritura TOTP y protección permanente de configuración MFA (`server.integration.test.ts` — caso `7`)**
   - Paso 1: Enrolar y confirmar TOTP en una sesión (`sessionAuthTime = 1760000100`). Resultado: `POST /api/security/mfa/totp/enroll/confirm` devuelve HTTP `200`.
   - Paso 2: Cambiar a otra sesión (`sessionAuthTime = 1760000900`) y llamar a `POST /api/security/mfa/totp/enroll/start` sin código TOTP ni de recuperación. Resultado: HTTP `403` con `{ code: 'MFA_REAUTH_REQUIRED' }`.
   - Paso 3: Verificar TOTP en la nueva sesión y llamar a `/totp/enroll/start` sin `replaceExisting: true`. Resultado: HTTP `409` con `{ code: 'TOTP_ALREADY_EXISTS' }`. Al enviar `{ replaceExisting: true }`, devuelve HTTP `200` y un secreto distinto.
   - Paso 4: Con `requireOnSensitiveActions: false` y `lastVerifiedAtMs` caducado, llamar a `POST /api/security/mfa/preferences` y `POST /api/security/mfa/biometric/disable`. Resultado: ambos responden HTTP `403` con `{ code: 'MFA_REQUIRED' }`.

3. **Autenticación uniforme y validación de entrada (`server.integration.test.ts` — caso `7`)**
   - Paso 1: Simular usuario autenticado con `emailVerified: false` en `/api/ai/status`, `/api/ai/coach`, `/api/nutrition/search?q=pollo`, `/api/nutrition/barcode/123456`, `/api/webrtc/ice-config` y `/api/creator/dashboard`. Resultado: todas responden HTTP `403`.
   - Paso 2: Enviar `/api/nutrition/search` con > 120 caracteres, `/api/nutrition/barcode/12` y `/api/ai/coach` / `/api/ai/coach-chat` con > 3000 caracteres. Resultado: todas responden HTTP `400`.

4. **Montos `$0`, facturas sub-pagadas y reembolso parcial en webhooks (`tests/server/stripeWebhook.test.ts`)**
   - Paso 1: Procesar `checkout.session.completed` con `amount_total: 0` (`payment_status: 'paid'` y `'no_payment_required'`) y `invoice.paid` con `amount_paid: 100` frente a `proPriceUsd: 4.99`. Resultado: `action: 'ignored_unhandled_event'` y el usuario permanece en `membershipTier: 'promedio'`.
   - Paso 2: Procesar un `charge.refunded` parcial seguido por `invoice.paid` válido en el mismo segundo (`created: 1760000500`). Resultado: `renewed_pro` y el usuario conserva `membershipTier: 'pro'`.

5. **Filtro SSRF y limpieza de secretos (`tests/server/accountAndAdminServices.test.ts`, `tests/server/geminiService.test.ts`)**
   - Paso 1: Evaluar `sanitizeExternalHttpUrl` con `https://user:pass@example.com`, `https://[::ffff:127.0.0.1]/`, `https://[fc00::1]/`, `https://[fe80::1]/`, `https://100.64.0.1/`, `https://metadata.google.internal/`, `https://2130706433/` y `https://0x7f000001/`. Resultado: todas devuelven `null`.
   - Paso 2: Evaluar `sanitizeSecretFreeError` con un error que contiene `AIza...`, `sk_test_...`, `whsec_...`, `?api_key=...&token=...`, bloque `BEGIN PRIVATE KEY` y stack trace. Resultado: todos los secretos y trazas quedan redactados.

## Arquitectura Verificada en el Repositorio

- **Módulos de servidor**: `server.ts`, `server/mfaService.ts`, `server/accountService.ts`, `server/stripeWebhook.ts`, `server/creatorMonetizationService.ts` (`server/monetization/*`), `server/geminiService.ts` (`server/gemini/*`), `server/nutritionService.ts`, `server/scientificSourcesService.ts` y `server/firebaseAdmin.ts`.
- **Comandos de verificación**:
  - `npx eslint firestore.rules`: validación estática de sintaxis y buenas prácticas de reglas Firestore.
  - `npm run lint`: comprobación de tipos TypeScript cliente y servidor (`tsc --noEmit && tsc -p tsconfig.server.json --noEmit`).
  - `npm test` / `npm run test:coverage`: ejecución de suites unitarias e integración en Vitest.
  - `npm run build`: compilación de producción Vite + servidor (`tsconfig.server.json`).
  - `npm run test:rules`: pruebas de reglas Firestore y Storage con Firebase Local Emulator (requiere Java Runtime instalado).
