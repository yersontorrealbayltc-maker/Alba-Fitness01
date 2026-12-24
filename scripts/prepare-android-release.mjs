#!/usr/bin/env node
/**
 * Alba Fitness — Idempotent Android Preparation Script (`npm run android:prepare`)
 *
 * Architecture: Capacitor (`com.albafitness.app`, `webDir: "dist"`).
 * Steps:
 *   1. Validate project integrity, Capacitor config, required icons, AndroidManifest permissions,
 *      HTTPS/non-localhost backend URL (for distribution), and release signing env completeness.
 *   2. Build production web frontend (`vite build`), unless `--skip-build` is passed with existing `dist/`.
 *   3. Detect Capacitor Android toolchain (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`).
 *      - When installed: ensure `android/` exists (`npx cap add android`), sync (`npx cap sync android`),
 *        apply `mobile/android/AndroidManifest.xml` with real App Links host, ensure `file_paths.xml`,
 *        stage adaptive icon & splash assets, verify `applicationId === "com.albafitness.app"`,
 *        set `versionCode`/`versionName`, and configure env-driven release signing (never debug fallback!).
 *      - When not installed: exit cleanly only if `--validate-only` is passed; otherwise fail fast
 *        with the exact installation command before Gradle can run.
 *
 * Protected files (Firebase, Firestore, Auth, Storage, rules, Stripe, MFA, QR Elite) are NEVER touched.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EXPECTED_APP_ID = 'com.albafitness.app';
const REQUIRED_MANIFEST_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];
const DISALLOWED_LOCAL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '10.0.2.2',
  '::1',
  '[::1]',
]);

const args = new Set(process.argv.slice(2));
const skipBuild = args.has('--skip-build');
const validateOnly = args.has('--validate-only');
const requireReleaseSigning =
  args.has('--require-release-signing') || process.env.ANDROID_REQUIRE_RELEASE_SIGNING === 'true';
const requireDistributionUrl =
  args.has('--distribution') ||
  requireReleaseSigning ||
  process.env.ANDROID_DISTRIBUTION_BUILD === 'true';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const androidAppDir = path.join(androidDir, 'app');
const distIndexPath = path.join(rootDir, 'dist', 'index.html');
const capConfigPath = path.join(rootDir, 'capacitor.config.json');
const templateManifestPath = path.join(rootDir, 'mobile', 'android', 'AndroidManifest.xml');
const targetManifestPath = path.join(androidAppDir, 'src', 'main', 'AndroidManifest.xml');
const targetFilePathsXml = path.join(androidAppDir, 'src', 'main', 'res', 'xml', 'file_paths.xml');
const targetGradlePath = path.join(androidAppDir, 'build.gradle');
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

function fail(message) {
  console.error(`\n[android:prepare] ERROR: ${message}\n`);
  process.exit(1);
}

function log(message) {
  console.log(`[android:prepare] ${message}`);
}

function validateHttpsDistributionUrl(rawUrl, label) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    fail(`Falta ${label}. Define una URL pública HTTPS (ej. https://albafitness.app).`);
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    fail(`${label} no es una URL válida: "${trimmed}".`);
  }
  if (parsed.protocol !== 'https:') {
    fail(`${label} debe usar HTTPS para compilaciones de distribución (recibido: ${parsed.protocol}).`);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    DISALLOWED_LOCAL_HOSTS.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.localhost') ||
    /^192\.168\./.test(host) ||
    /^10\./.test(host)
  ) {
    fail(`${label} no puede apuntar a un host local/privado ("${parsed.hostname}") en distribución.`);
  }
  return parsed;
}

function validateManifestTemplate(xmlContent) {
  if (/\bpackage\s*=\s*"[^"]+"/.test(xmlContent)) {
    fail(
      'mobile/android/AndroidManifest.xml contiene el atributo obsoleto `package="..."`, incompatible con Android Gradle Plugin 8+.'
    );
  }
  if (/android:usesCleartextTraffic\s*=\s*"true"/i.test(xmlContent)) {
    fail('mobile/android/AndroidManifest.xml no debe habilitar usesCleartextTraffic="true".');
  }
  if (/android:required\s*=\s*"true"/i.test(xmlContent)) {
    fail(
      'mobile/android/AndroidManifest.xml declara hardware con android:required="true". Todas las capacidades opcionales deben usar android:required="false".'
    );
  }

  const seenPermissions = new Set();
  const permMatches = xmlContent.matchAll(/<uses-permission\s+[^>]*android:name="([^"]+)"/g);
  for (const match of permMatches) {
    const perm = match[1];
    if (seenPermissions.has(perm)) {
      fail(`Permiso duplicado detectado en mobile/android/AndroidManifest.xml: ${perm}`);
    }
    seenPermissions.add(perm);
  }

  for (const requiredPerm of REQUIRED_MANIFEST_PERMISSIONS) {
    if (!seenPermissions.has(requiredPerm)) {
      fail(`Falta permiso requerido en mobile/android/AndroidManifest.xml: ${requiredPerm}`);
    }
  }
}

function hasPackageInstalled(pkgName) {
  return fs.existsSync(path.join(rootDir, 'node_modules', ...pkgName.split('/'), 'package.json'));
}

// ---------------------------------------------------------------------------
// 1. Validate project configs, icons, manifest template, URL, and signing vars
// ---------------------------------------------------------------------------
if (!fs.existsSync(capConfigPath)) {
  fail('No se encontró capacitor.config.json en la raíz del proyecto.');
}
const capConfig = JSON.parse(fs.readFileSync(capConfigPath, 'utf8'));
if (capConfig.appId !== EXPECTED_APP_ID) {
  fail(
    `capacitor.config.json tiene appId="${capConfig.appId}", pero el applicationId protegido es "${EXPECTED_APP_ID}".`
  );
}
if (capConfig.webDir !== 'dist') {
  fail(`capacitor.config.json debe tener webDir="dist" (actual: "${capConfig.webDir}").`);
}
if (capConfig.server?.cleartext === true) {
  fail('capacitor.config.json no debe habilitar server.cleartext=true.');
}
log(`Capacitor config verificada (appId=${capConfig.appId}, webDir=${capConfig.webDir})`);

for (const iconRel of [
  'public/pwa-192x192.png',
  'public/pwa-512x512.png',
  'public/pwa-maskable-512x512.png',
]) {
  if (!fs.existsSync(path.join(rootDir, iconRel))) {
    fail(`Falta recurso de icono obligatorio: ${iconRel}`);
  }
}

if (!fs.existsSync(templateManifestPath)) {
  fail('No se encontró mobile/android/AndroidManifest.xml.');
}
const manifestTemplate = fs.readFileSync(templateManifestPath, 'utf8');
validateManifestTemplate(manifestTemplate);
log('mobile/android/AndroidManifest.xml validado (permisos, hardware opcional y AGP 8+ OK).');

// Validate backend API URL & App Links host
let resolvedAppHost = String(process.env.ANDROID_APP_HOST || '')
  .trim()
  .replace(/^https?:\/\//i, '')
  .replace(/\/.*$/, '');

if (requireDistributionUrl) {
  const parsedApi = validateHttpsDistributionUrl(
    process.env.VITE_API_BASE_URL,
    'VITE_API_BASE_URL'
  );
  if (!resolvedAppHost) {
    resolvedAppHost = parsedApi.hostname;
  }
  log(`URL de distribución validada: ${parsedApi.origin}`);
} else if (process.env.VITE_API_BASE_URL) {
  try {
    const parsedApi = new URL(process.env.VITE_API_BASE_URL);
    if (!resolvedAppHost) resolvedAppHost = parsedApi.hostname;
  } catch {
    fail(`VITE_API_BASE_URL no es una URL válida: "${process.env.VITE_API_BASE_URL}".`);
  }
}

if (!resolvedAppHost) {
  resolvedAppHost = 'albafitness.app';
}
if (
  !/^[a-zA-Z0-9.-]+$/.test(resolvedAppHost) ||
  (requireDistributionUrl && DISALLOWED_LOCAL_HOSTS.has(resolvedAppHost.toLowerCase()))
) {
  fail(`ANDROID_APP_HOST inválido para App Links: "${resolvedAppHost}".`);
}

// Validate release signing env variables (all-or-nothing, never partial)
const signingEnvMap = {
  ANDROID_KEYSTORE_PATH: (process.env.ANDROID_KEYSTORE_PATH || '').trim(),
  ANDROID_KEYSTORE_PASSWORD: (process.env.ANDROID_KEYSTORE_PASSWORD || '').trim(),
  ANDROID_KEY_ALIAS: (process.env.ANDROID_KEY_ALIAS || '').trim(),
  ANDROID_KEY_PASSWORD: (process.env.ANDROID_KEY_PASSWORD || '').trim(),
};
const presentSigningVars = Object.entries(signingEnvMap)
  .filter(([, value]) => value.length > 0)
  .map(([key]) => key);
const missingSigningVars = Object.entries(signingEnvMap)
  .filter(([, value]) => value.length === 0)
  .map(([key]) => key);

if (presentSigningVars.length > 0 && missingSigningVars.length > 0) {
  fail(
    `Configuración de firma release incompleta. Faltan: ${missingSigningVars.join(', ')}. Define las 4 variables o ninguna (solo APK debug).`
  );
}
if (requireReleaseSigning && missingSigningVars.length > 0) {
  fail(
    `Se solicitó compilación firmada de release/AAB, pero faltan variables de firma: ${missingSigningVars.join(', ')}.`
  );
}
if (presentSigningVars.length === 4 && !fs.existsSync(signingEnvMap.ANDROID_KEYSTORE_PATH)) {
  fail(
    `ANDROID_KEYSTORE_PATH no existe en disco: "${signingEnvMap.ANDROID_KEYSTORE_PATH}".`
  );
}

// ---------------------------------------------------------------------------
// 2. Build production web bundle (`dist/`)
// ---------------------------------------------------------------------------
if (!skipBuild || !fs.existsSync(distIndexPath)) {
  log('Construyendo frontend de producción (vite build)...');
  execSync('npx vite build', { cwd: rootDir, stdio: 'inherit', env: process.env });
} else {
  log('Usando dist/ existente (--skip-build).');
}

if (!fs.existsSync(distIndexPath)) {
  fail('No se generó dist/index.html tras vite build.');
}

// ---------------------------------------------------------------------------
// 3. Validate / sync Capacitor Android native project
// ---------------------------------------------------------------------------
const missingCapPkgs = ['@capacitor/core', '@capacitor/cli', '@capacitor/android'].filter(
  (pkg) => !hasPackageInstalled(pkg)
);

if (missingCapPkgs.length > 0) {
  if (validateOnly) {
    log(
      `Modo --validate-only completado. Frontend dist/ y configuración verificados; paquetes nativos pendientes fuera de CI: ${missingCapPkgs.join(', ')}.`
    );
    process.exit(0);
  }
  fail(
    `Faltan paquetes de Capacitor para sincronizar Android: ${missingCapPkgs.join(', ')}. Instálalos sin modificar package.json con:\n  npm install --no-save @capacitor/core@^7.0.0 @capacitor/cli@^7.0.0 @capacitor/android@^7.0.0 @capacitor/assets@^3.0.5`
  );
}

if (!fs.existsSync(androidAppDir)) {
  log('Inicializando proyecto nativo Android con Capacitor (npx cap add android)...');
  execSync('npx cap add android', { cwd: rootDir, stdio: 'inherit', env: process.env });
}

log('Sincronizando bundle web dist/ con Android (npx cap sync android)...');
execSync('npx cap sync android', { cwd: rootDir, stdio: 'inherit', env: process.env });

// ---------------------------------------------------------------------------
// 4. Apply AndroidManifest, FileProvider, icons/splash, versioning & signing
// ---------------------------------------------------------------------------
const syncedManifest = manifestTemplate.replace(
  /android:host="[^"]+"/g,
  `android:host="${resolvedAppHost}"`
);
fs.mkdirSync(path.dirname(targetManifestPath), { recursive: true });
fs.writeFileSync(targetManifestPath, syncedManifest, 'utf8');
log(`AndroidManifest.xml sincronizado (App Links host: ${resolvedAppHost}).`);

fs.mkdirSync(path.dirname(targetFilePathsXml), { recursive: true });
if (!fs.existsSync(targetFilePathsXml)) {
  fs.writeFileSync(
    targetFilePathsXml,
    `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-path name="my_images" path="." />
    <cache-path name="my_cache_images" path="." />
</paths>
`,
    'utf8'
  );
  log('Archivo res/xml/file_paths.xml creado para FileProvider.');
}

// Stage icon & splash assets from public/
const assetsDir = path.join(rootDir, 'assets');
fs.mkdirSync(assetsDir, { recursive: true });
const iconSrc = path.join(rootDir, 'public', 'pwa-512x512.png');
const maskableSrc = path.join(rootDir, 'public', 'pwa-maskable-512x512.png');
fs.copyFileSync(iconSrc, path.join(assetsDir, 'icon-only.png'));
fs.copyFileSync(iconSrc, path.join(assetsDir, 'splash.png'));
fs.copyFileSync(iconSrc, path.join(assetsDir, 'splash-dark.png'));
fs.copyFileSync(maskableSrc, path.join(assetsDir, 'icon-foreground.png'));
fs.copyFileSync(maskableSrc, path.join(assetsDir, 'icon-background.png'));
log('Recursos de icono y splash preparados en ./assets.');

if (hasPackageInstalled('@capacitor/assets')) {
  log('Generando iconos adaptativos y splash screens Android con @capacitor/assets...');
  execSync(
    "npx capacitor-assets generate --android --iconBackgroundColor '#0A0C0F' --iconBackgroundColorDark '#0A0C0F' --splashBackgroundColor '#080A0D' --splashBackgroundColorDark '#080A0D'",
    { cwd: rootDir, stdio: 'inherit', env: process.env }
  );
}

// Patch android/app/build.gradle safely & idempotently
if (!fs.existsSync(targetGradlePath)) {
  fail(`No se encontró ${targetGradlePath}.`);
}

let gradle = fs.readFileSync(targetGradlePath, 'utf8');
if (!gradle.includes(`applicationId "${EXPECTED_APP_ID}"`) && !gradle.includes(`applicationId '${EXPECTED_APP_ID}'`)) {
  fail(`android/app/build.gradle no coincide con applicationId "${EXPECTED_APP_ID}".`);
}

const versionCodeNum = Math.max(
  1,
  Math.floor(Number(process.env.ANDROID_VERSION_CODE || '1') || 1)
);
const versionNameRaw = String(
  process.env.ANDROID_VERSION_NAME || packageJson.version || '1.0.0'
).trim();
if (!/^[0-9A-Za-z._-]+$/.test(versionNameRaw)) {
  fail(`ANDROID_VERSION_NAME contiene caracteres no permitidos: "${versionNameRaw}".`);
}

gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCodeNum}`);
gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionNameRaw}"`);

const SIGNING_MARKER = '// ALBA_FITNESS_ENV_RELEASE_SIGNING';
if (!gradle.includes(SIGNING_MARKER)) {
  const signingBlock = `
    ${SIGNING_MARKER}
    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            def ksPass = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            def kAlias = System.getenv("ANDROID_KEY_ALIAS")
            def kPass = System.getenv("ANDROID_KEY_PASSWORD")
            if (ksPath && ksPass && kAlias && kPass) {
                storeFile file(ksPath)
                storePassword ksPass
                keyAlias kAlias
                keyPassword kPass
            }
        }
    }
`;
  gradle = gradle.replace(/buildTypes\s*\{/, `${signingBlock}\n    buildTypes {`);
  gradle = gradle.replace(
    /release\s*\{/,
    `release {\n            if (System.getenv("ANDROID_KEYSTORE_PATH") && System.getenv("ANDROID_KEYSTORE_PASSWORD") && System.getenv("ANDROID_KEY_ALIAS") && System.getenv("ANDROID_KEY_PASSWORD")) {\n                signingConfig signingConfigs.release\n            }`
  );
}

fs.writeFileSync(targetGradlePath, gradle, 'utf8');
log(
  `android/app/build.gradle listo (applicationId=${EXPECTED_APP_ID}, versionCode=${versionCodeNum}, versionName=${versionNameRaw}, firma=${presentSigningVars.length === 4 ? 'release-env' : 'sin-firma-release'}).`
);
