# Alba Fitness — Guía de Compilación Android (APK instalable y AAB para Google Play)

Alba Fitness utiliza **Capacitor** (`capacitor.config.json`, `applicationId: com.albafitness.app`, `webDir: dist`) como arquitectura oficial para empaquetado nativo Android (APK y AAB), manteniendo además compatibilidad PWA y verificación de dominio mediante Digital Asset Links (`/.well-known/assetlinks.json`).

> No mezcles Capacitor con Bubblewrap/TWA dentro del mismo build nativo. El archivo `mobile/android/twa-manifest.json` se conserva solo como referencia de TWA.

---

## 1. Preparar Android (`npm run android:prepare`)

El comando `npm run android:prepare` ejecuta `scripts/prepare-android-release.mjs` de forma segura e idempotente:

1. Valida `capacitor.config.json` (`com.albafitness.app`, `webDir: "dist"`, `cleartext: false`), los iconos PNG (`192x192`, `512x512` y `maskable`), y `mobile/android/AndroidManifest.xml` (sin atributo obsoleto `package=`, sin permisos duplicados, sin `android:required="true"` en hardware opcional y con permisos de cámara, micrófono y audio presentes).
2. Verifica `VITE_API_BASE_URL` (en distribución con `--distribution` exige `https://` y rechaza `localhost`, `127.0.0.1`, `10.0.2.2` o redes privadas) y valida que las variables de firma estén completas (las 4 o ninguna).
3. Construye el frontend de producción (`vite build`).
4. Sincroniza el proyecto nativo `android/` con Capacitor (`cap add android` si no existe + `cap sync android`), copia `mobile/android/AndroidManifest.xml` con el dominio real de App Links, crea `res/xml/file_paths.xml`, prepara los iconos/splash y configura `versionCode`, `versionName` y `signingConfigs.release` (por variables de entorno, nunca con respaldo a debug).

### Requisitos locales (si compilas en tu máquina)

- Node.js 22 y Bun (`bun.lock`) o npm
- Java 21 (Temurin / OpenJDK)
- Android SDK + Build-Tools (Android Studio o `cmdline-tools`)
- Paquetes Capacitor de compilación (sin alterar `package.json`):

```bash
npm install --no-save @capacitor/core@^7.0.0 @capacitor/cli@^7.0.0 @capacitor/android@^7.0.0 @capacitor/assets@^3.0.5
```

Para validar configuración y bundle web sin instalar Capacitor todavía:

```bash
VITE_API_BASE_URL="https://tu-dominio.com" npm run android:prepare -- --distribution --validate-only
```

Para preparación completa con sincronización nativa Android:

```bash
VITE_API_BASE_URL="https://tu-dominio.com" \
VITE_APP_URL="https://tu-dominio.com" \
ANDROID_APP_HOST="tu-dominio.com" \
ANDROID_VERSION_NAME="1.0.0" \
ANDROID_VERSION_CODE=1 \
npm run android:prepare -- --distribution
```

---

## 2. Generar APK Debug (pruebas locales / instalación directa)

El APK debug está claramente identificado y sirve únicamente para instalar y probar en dispositivos físicos (no es válido para Google Play):

```bash
VITE_API_BASE_URL="https://tu-dominio.com" \
VITE_APP_URL="https://tu-dominio.com" \
ANDROID_APP_HOST="tu-dominio.com" \
npm run android:prepare -- --distribution

cd android
./gradlew assembleDebug --no-daemon
```

Salida: `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 3. Generar APK Release Firmado

Requiere tu keystore de subida/firma existente (nunca lo subas al repositorio ni regeneres una clave ya publicada en Google Play).

Si aún no tienes un keystore para la primera publicación:

```bash
keytool -genkey -v \
  -keystore alba-release.keystore \
  -alias alba-fitness-release \
  -keyalg RSA -keysize 2048 -validity 10000
```

Compila y verifica el APK release firmado:

```bash
VITE_API_BASE_URL="https://tu-dominio.com" \
VITE_APP_URL="https://tu-dominio.com" \
ANDROID_APP_HOST="tu-dominio.com" \
ANDROID_VERSION_NAME="1.0.0" \
ANDROID_VERSION_CODE=1 \
ANDROID_KEYSTORE_PATH="/ruta/segura/alba-release.keystore" \
ANDROID_KEYSTORE_PASSWORD="TU_PASSWORD_KEYSTORE" \
ANDROID_KEY_ALIAS="alba-fitness-release" \
ANDROID_KEY_PASSWORD="TU_PASSWORD_CLAVE" \
npm run android:prepare -- --distribution --require-release-signing

cd android
ANDROID_KEYSTORE_PATH="/ruta/segura/alba-release.keystore" \
ANDROID_KEYSTORE_PASSWORD="TU_PASSWORD_KEYSTORE" \
ANDROID_KEY_ALIAS="alba-fitness-release" \
ANDROID_KEY_PASSWORD="TU_PASSWORD_CLAVE" \
./gradlew assembleRelease --no-daemon
```

Salida: `android/app/build/outputs/apk/release/app-release.apk`.
Verificación: `apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk`.

---

## 4. Generar AAB Firmado para Google Play

El Android App Bundle (`.aab`) exige obligatoriamente firma de release válida (las 4 variables):

```bash
cd android
ANDROID_KEYSTORE_PATH="/ruta/segura/alba-release.keystore" \
ANDROID_KEYSTORE_PASSWORD="TU_PASSWORD_KEYSTORE" \
ANDROID_KEY_ALIAS="alba-fitness-release" \
ANDROID_KEY_PASSWORD="TU_PASSWORD_CLAVE" \
./gradlew bundleRelease --no-daemon
```

Salida: `android/app/build/outputs/bundle/release/app-release.aab`.
Verificación: `jarsigner -verify -strict android/app/build/outputs/bundle/release/app-release.aab`.

---

## 5. Configurar los 4 Secretos en GitHub

Convierte tu keystore a una sola línea Base64 en tu equipo local:

```bash
# Linux
base64 -w 0 alba-release.keystore
# macOS
base64 -i alba-release.keystore | tr -d '\n'
```

En tu repositorio de GitHub, ve a **Settings → Secrets and variables → Actions → New repository secret** y crea estos 4 secretos exactos:

| Secreto | Contenido |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Contenido Base64 de tu archivo `.keystore` / `.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | Contraseña del keystore (`storePassword`) |
| `ANDROID_KEY_ALIAS` | Alias de la clave dentro del keystore (ej. `alba-fitness-release`) |
| `ANDROID_KEY_PASSWORD` | Contraseña de la clave (`keyPassword`) |

Comportamiento de seguridad del workflow:
- Si faltan **todos** los secretos y el modo es `auto` o `debug_apk_only`, solo se genera el **APK debug** (`*-DEBUG-ONLY.apk`) y se omite el AAB.
- Si solo configuras **1 a 3** secretos (configuración parcial), el workflow **falla inmediatamente** antes de compilar.
- En modo `release_signed_only`, si falta cualquier secreto el workflow **falla inmediatamente** y nunca sustituye una firma release por debug.

---

## 6. Configurar `ANDROID_ASSETLINKS_SHA256` (Android App Links)

El servidor de Alba Fitness sirve `/.well-known/assetlinks.json` dinámicamente desde variables de entorno (sin huellas ficticias en `public/.well-known/assetlinks.json`, que contiene `[]`).

Distingue siempre tus tres tipos de huellas SHA-256:

1. **Google Play App Signing (producción — obligatoria para usuarios de Play Store):** cópiala en Play Console → **Configuración → Integridad de la app → Firma de apps de Google Play** y asígnala a `ANDROID_ASSETLINKS_SHA256`.
2. **Upload Key (clave local/GitHub para subir el AAB):** obtén su SHA-256 con `keytool -list -v -keystore alba-release.keystore -alias alba-fitness-release` y, si también instalas APK release fuera de Play Store, añádela en `ANDROID_ASSETLINKS_UPLOAD_SHA256` (o separada por coma en `ANDROID_ASSETLINKS_SHA256`).
3. **Debug Key (solo desarrollo):** si la necesitas en entornos de prueba, usa `ANDROID_ASSETLINKS_DEBUG_SHA256` — el servidor la **ignora automáticamente** cuando `NODE_ENV=production`.

Comprueba después de desplegar que el archivo público responde con tu dominio real y tus huellas reales:

```bash
curl -fsSL https://tu-dominio.com/.well-known/assetlinks.json
```

---

## 7. Ejecutar el Workflow en GitHub Actions

1. Abre tu repositorio en GitHub y entra a la pestaña **Actions**.
2. Selecciona el workflow **Android APK & Google Play AAB** (archivo `.github/workflows/android-build.yml`).
3. Haz clic en **Run workflow**.
4. Completa los campos:
   - `api_base_url`: URL pública HTTPS de tu backend desplegado de Alba Fitness (nunca `http://` ni `localhost`).
   - `build_mode`: `auto` (APK+AAB firmados si los 4 secretos existen, o solo APK debug si no existen), `release_signed_only` (exige los 4 secretos) o `debug_apk_only`.
   - `app_host`: dominio público de la aplicación para Android App Links, separado del backend `api_base_url` (por defecto `albafitness.app`).
   - `version_name`: versión visible (ej. `1.0.0`).
   - `version_code`: entero estrictamente mayor al de la subida anterior en Play Console (`1`, `2`, `3`...).
5. Haz clic en **Run workflow** y espera a que finalicen la compilación y validaciones (`aapt2`, `apksigner`, `jarsigner`, manifiesto fusionado e higiene de secretos).

---

## 8. Descargar los Artefactos

1. Entra a la ejecución completada del workflow **Android APK & Google Play AAB**.
2. Baja hasta la sección **Artifacts**.
3. Descarga los paquetes ZIP exactos:
   - **`alba-fitness-android-apk`**: contiene `alba-fitness-v<version>-c<code>-release-signed.apk` (con secretos) o `alba-fitness-v<version>-c<code>-DEBUG-ONLY.apk` (sin secretos).
   - **`alba-fitness-playstore-aab`**: contiene `alba-fitness-v<version>-c<code>-playstore-signed.aab` (generado únicamente cuando los 4 secretos de firma están configurados y verificados).

---

## 9. Solución de Errores Frecuentes

| Error | Causa | Solución |
| --- | --- | --- |
| `api_base_url debe usar HTTPS` / `No se permite localhost` | Se ingresó `http://` o `localhost` en una compilación de distribución. | Usa la URL HTTPS pública del servidor desplegado de Alba Fitness. |
| `Secretos de firma Android incompletos` | Solo se configuraron 1, 2 o 3 de los 4 secretos. | Configura los 4 secretos completos en GitHub o elimina todos si solo quieres un APK debug. |
| `keytool: Keystore was tampered with, or password was incorrect` | `ANDROID_KEYSTORE_PASSWORD` no coincide o el Base64 está truncado. | Regenera el Base64 sin saltos de línea y verifica las contraseñas localmente con `keytool -list`. |
| Error `package="..."` en AndroidManifest con Gradle | Algún cambio reintrodujo `package="com.albafitness.app"` en `<manifest>`. | Mantén `mobile/android/AndroidManifest.xml` sin atributo `package=`; el namespace se define en `android/app/build.gradle`. |
| Llamadas `/api/*` fallan en el teléfono con CORS o 404 | `VITE_API_BASE_URL` no coincidía con el backend o el servidor no permite el origen. | Recompila con la URL HTTPS correcta; `server/androidMobileConfig.ts` ya permite `https://localhost` de Capacitor. |
| Play Console rechaza el AAB por `versionCode` repetido | Ya subiste un bundle con el mismo `versionCode`. | Incrementa `version_code` (ej. de `1` a `2`) al ejecutar el workflow. |

---

## 10. Preparar la Publicación en Google Play Console

1. Crea la app en **Google Play Console** con `applicationId`: `com.albafitness.app` (no lo modifiques después de la primera subida).
2. Sube `alba-fitness-v...-playstore-signed.aab` (del artefacto `alba-fitness-playstore-aab`) primero al canal de **Pruebas internas**.
3. Copia la huella SHA-256 de **Play App Signing** y agrégala a:
   - **Firebase Console** (configuración de la app Android / dominios autorizados si usas App Links / Auth).
   - Tu servidor en la variable `ANDROID_ASSETLINKS_SHA256`.
4. Completa la ficha de Play Store, política de privacidad y formulario de Seguridad de Datos (declarando uso opcional de cámara para escáner nutricional/QR, micrófono para Alba Intelligence por voz y notificaciones).
5. Prueba en un dispositivo Android físico: inicio de sesión, cámara/escáner, voz de Alba Intelligence, sincronización de calendario y membresías antes de promover a Producción.
