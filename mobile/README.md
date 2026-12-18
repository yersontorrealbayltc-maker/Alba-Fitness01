# Alba Fitness — Arquitectura Móvil (Android + iPhone)

Alba Fitness funciona con una doble estrategia móvil:

1. **Instalación inmediata como App (PWA)** desde el navegador en **Android** (Chrome / Edge / Samsung Internet) y **iPhone / iPad** (Safari).
2. **Empaquetado nativo para Google Play y App Store** listo para compilar mediante **Capacitor** (`capacitor.config.json`) o **Android TWA / Bubblewrap** (`mobile/android/twa-manifest.json`).

---

## 1. Instalación directa en teléfonos (sin tienda)

- **Android (Chrome / Edge / Samsung Internet)**:
  - La app captura automáticamente `beforeinstallprompt` y muestra el banner móvil + botón **Instalar** con instalación en 1 toque.
  - Incluye icono `maskable` adaptativo (`public/pwa-maskable-512x512.png`), accesos directos de pantalla de inicio (**Asistencia**, **Rutinas**, **Coach IA**) y Service Worker activo para carga rápida y soporte offline.
- **iPhone / iPad (Safari)**:
  - Configurada con `apple-mobile-web-app-capable`, `apple-touch-icon` PNG 180×180 (`public/apple-touch-icon.png`), `viewport-fit=cover` y áreas seguras (`env(safe-area-inset-*)`) para Dynamic Island / notch y barra de inicio.
  - Detecta automáticamente iOS/iPadOS y navegadores integrados (Instagram, WhatsApp, etc.), mostrando la guía paso a paso (**Compartir → Agregar a pantalla de inicio**) con botón para copiar el enlace.

---

## 2. Empaquetado Nativo (Google Play y App Store)

### Opción A: Capacitor (Android Studio + Xcode)

```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap add ios
npx cap sync
```

- Copia/combina los permisos de `mobile/android/AndroidManifest.xml` en `android/app/src/main/AndroidManifest.xml`.
- Copia/combina las claves de privacidad y orientación de `mobile/ios/Info.plist` en `ios/App/App/Info.plist`.
- Abre el proyecto nativo con `npx cap open android` o `npx cap open ios`.

### Opción B: Android Trusted Web Activity (Google Play con Bubblewrap)

```bash
npm i -g @bubblewrap/cli
bubblewrap init --manifest=https://<tu-dominio>/manifest.webmanifest
bubblewrap build
```

Usa `mobile/android/twa-manifest.json` como referencia de configuración (`com.albafitness.app`, tema oscuro `#0A0C0F`, accesos directos e iconos).

---

## 3. Verificación de dominio (App Links y Universal Links)

El servidor sirve automáticamente ambos archivos con `Content-Type: application/json`:

- `/.well-known/assetlinks.json` → reemplaza `REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT` por el SHA-256 de Google Play App Signing.
- `/.well-known/apple-app-site-association` → reemplaza `REPLACE_TEAM_ID` por tu Apple Developer Team ID.
