#!/usr/bin/env node
/**
 * Alba Fitness — Idempotent Android Preparation Script (`npm run android:prepare`)
 *
 * Architecture: Capacitor (`com.albafitness.app`, `webDir: "dist"`).
 * Steps:
 *   1. Validate project integrity, Capacitor config, required icons, AndroidManifest permissions,
 *      HTTPS/non-localhost backend URL (for distribution), separate App Links host, and release
 *      signing env completeness (all 4 vars or 0 for debug-only).
 *   2. Build production web frontend (`vite build`), unless `--skip-build` is passed with existing `dist/`.
 *   3. Detect Capacitor Android toolchain (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`).
 *      - When installed: ensure `android/` exists (`npx cap add android`), sync (`npx cap sync android`),
 *        apply `mobile/android/AndroidManifest.xml` with explicit App Links host, ensure `file_paths.xml`,
 *        stage adaptive icon & splash assets, verify manifest resource references (`@mipmap/*`,
 *        `@style/AppTheme*`, `@xml/file_paths`), verify `applicationId === "com.albafitness.app"`,
 *        set `versionCode`/`versionName`, and inject env-driven release signing unambiguously into
 *        `signingConfigs.release` and `buildTypes.release` (with post-patch AST-style verification and
 *        zero silent fallback to debug signing).
 *      - When not installed: exit cleanly only if `--validate-only` is passed; otherwise fail fast
 *        with the exact installation command before Gradle can run.
 *
 * Protected files (Firebase, Firestore, Auth, Storage, rules, Stripe, MFA, QR Elite) are NEVER touched.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXPECTED_APP_ID = 'com.albafitness.app';
export const DEFAULT_APP_LINKS_HOST = 'albafitness.app';
export const REQUIRED_MANIFEST_PERMISSIONS = [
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

const SIGNING_CONFIG_MARKER = '// ALBA_FITNESS_ENV_RELEASE_SIGNING';
const BUILD_TYPE_SIGNING_MARKER = '// ALBA_FITNESS_BUILDTYPE_RELEASE_SIGNING';

function fail(message) {
  console.error(`\n[android:prepare] ERROR: ${message}\n`);
  process.exit(1);
}

function log(message) {
  console.log(`[android:prepare] ${message}`);
}

export function validateHttpsDistributionUrl(rawUrl, label) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error(`Falta ${label}. Define una URL pública HTTPS (ej. https://albafitness.app).`);
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} no es una URL válida: "${trimmed}".`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(
      `${label} debe usar HTTPS para compilaciones de distribución (recibido: ${parsed.protocol}).`
    );
  }
  const host = parsed.hostname.toLowerCase();
  if (
    DISALLOWED_LOCAL_HOSTS.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.localhost') ||
    /^192\.168\./.test(host) ||
    /^10\./.test(host)
  ) {
    throw new Error(
      `${label} no puede apuntar a un host local/privado ("${parsed.hostname}") en distribución.`
    );
  }
  return parsed;
}

export function validateManifestTemplate(xmlContent) {
  if (/\bpackage\s*=\s*"[^"]+"/.test(xmlContent)) {
    throw new Error(
      'mobile/android/AndroidManifest.xml contiene el atributo obsoleto `package="..."`, incompatible con Android Gradle Plugin 8+.'
    );
  }
  if (/android:usesCleartextTraffic\s*=\s*"true"/i.test(xmlContent)) {
    throw new Error(
      'mobile/android/AndroidManifest.xml no debe habilitar usesCleartextTraffic="true".'
    );
  }
  if (/android:required\s*=\s*"true"/i.test(xmlContent)) {
    throw new Error(
      'mobile/android/AndroidManifest.xml declara hardware con android:required="true". Todas las capacidades opcionales deben usar android:required="false".'
    );
  }

  const seenPermissions = new Set();
  const permMatches = xmlContent.matchAll(/<uses-permission\s+[^>]*android:name="([^"]+)"/g);
  for (const match of permMatches) {
    const perm = match[1];
    if (seenPermissions.has(perm)) {
      throw new Error(`Permiso duplicado detectado en mobile/android/AndroidManifest.xml: ${perm}`);
    }
    seenPermissions.add(perm);
  }

  for (const requiredPerm of REQUIRED_MANIFEST_PERMISSIONS) {
    if (!seenPermissions.has(requiredPerm)) {
      throw new Error(`Falta permiso requerido en mobile/android/AndroidManifest.xml: ${requiredPerm}`);
    }
  }
}

/**
 * Brace-balanced Gradle block locator that ignores comments (`//`, `/* ... *\/`) and quoted strings.
 * Finds the first `<blockName> { ... }` strictly within `[searchStart, searchEnd)`.
 */
export function findGradleBlock(source, blockName, searchStart = 0, searchEnd = source.length) {
  const escaped = blockName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const headerRe = new RegExp(`(^|[^A-Za-z0-9_])(${escaped})\\s*\\{`, 'g');

  const slice = source.slice(searchStart, searchEnd);
  let match;
  while ((match = headerRe.exec(slice)) !== null) {
    const absoluteKeywordStart = searchStart + match.index + match[1].length;
    const openBraceIndex = searchStart + match.index + match[0].length - 1;

    // Skip matches inside line comments (`// ...`)
    const lineStart = source.lastIndexOf('\n', absoluteKeywordStart) + 1;
    const prefixOnLine = source.slice(lineStart, absoluteKeywordStart);
    if (prefixOnLine.includes('//')) {
      continue;
    }

    let depth = 0;
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let inLineComment = false;
    let inBlockComment = false;

    for (let i = openBraceIndex; i < searchEnd; i += 1) {
      const ch = source[i];
      const next = source[i + 1];

      if (inLineComment) {
        if (ch === '\n') inLineComment = false;
        continue;
      }
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i += 1;
        }
        continue;
      }
      if (inSingleQuote) {
        if (ch === '\\') {
          i += 1;
        } else if (ch === "'") {
          inSingleQuote = false;
        }
        continue;
      }
      if (inDoubleQuote) {
        if (ch === '\\') {
          i += 1;
        } else if (ch === '"') {
          inDoubleQuote = false;
        }
        continue;
      }

      if (ch === '/' && next === '/') {
        inLineComment = true;
        i += 1;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 1;
        continue;
      }
      if (ch === "'") {
        inSingleQuote = true;
        continue;
      }
      if (ch === '"') {
        inDoubleQuote = true;
        continue;
      }

      if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          return {
            matchStart: absoluteKeywordStart,
            openBraceIndex,
            closeBraceIndex: i,
            body: source.slice(openBraceIndex + 1, i),
          };
        }
      }
    }

    throw new Error(`Bloque Gradle "${blockName} {" sin llave de cierre balanceada.`);
  }

  return null;
}

/**
 * Verifies the resulting `android/app/build.gradle` structure after patching.
 * Throws if `signingConfig signingConfigs.release` landed outside `buildTypes.release`,
 * if debug fallback is present in `buildTypes.release`, or if version/appId assertions fail.
 */
export function verifyPatchedBuildGradle(
  gradleContent,
  { expectedAppId = EXPECTED_APP_ID, versionCode, versionName }
) {
  const androidBlock = findGradleBlock(gradleContent, 'android');
  if (!androidBlock) {
    throw new Error('Verificación Gradle fallida: no se encontró el bloque `android { ... }`.');
  }

  const defaultConfig = findGradleBlock(
    gradleContent,
    'defaultConfig',
    androidBlock.openBraceIndex + 1,
    androidBlock.closeBraceIndex
  );
  if (!defaultConfig) {
    throw new Error('Verificación Gradle fallida: no se encontró `defaultConfig { ... }`.');
  }
  if (
    !defaultConfig.body.includes(`applicationId "${expectedAppId}"`) &&
    !defaultConfig.body.includes(`applicationId '${expectedAppId}'`)
  ) {
    throw new Error(
      `Verificación Gradle fallida: defaultConfig no contiene applicationId "${expectedAppId}".`
    );
  }
  if (!new RegExp(`\\bversionCode\\s+${versionCode}\\b`).test(defaultConfig.body)) {
    throw new Error(
      `Verificación Gradle fallida: defaultConfig no contiene versionCode ${versionCode}.`
    );
  }
  if (
    !defaultConfig.body.includes(`versionName "${versionName}"`) &&
    !defaultConfig.body.includes(`versionName '${versionName}'`)
  ) {
    throw new Error(
      `Verificación Gradle fallida: defaultConfig no contiene versionName "${versionName}".`
    );
  }

  const signingConfigs = findGradleBlock(
    gradleContent,
    'signingConfigs',
    androidBlock.openBraceIndex + 1,
    androidBlock.closeBraceIndex
  );
  if (!signingConfigs) {
    throw new Error('Verificación Gradle fallida: falta el bloque `signingConfigs { ... }`.');
  }
  const signingRelease = findGradleBlock(
    gradleContent,
    'release',
    signingConfigs.openBraceIndex + 1,
    signingConfigs.closeBraceIndex
  );
  if (!signingRelease) {
    throw new Error('Verificación Gradle fallida: falta `signingConfigs.release`.');
  }
  for (const requiredDirective of ['storeFile', 'storePassword', 'keyAlias', 'keyPassword']) {
    if (!signingRelease.body.includes(requiredDirective)) {
      throw new Error(
        `Verificación Gradle fallida: signingConfigs.release no define "${requiredDirective}".`
      );
    }
  }
  if (/signingConfig\s+signingConfigs\.release/.test(signingRelease.body)) {
    throw new Error(
      'Verificación Gradle fallida: `signingConfig signingConfigs.release` se inyectó erróneamente dentro de `signingConfigs.release`.'
    );
  }

  const buildTypes = findGradleBlock(
    gradleContent,
    'buildTypes',
    androidBlock.openBraceIndex + 1,
    androidBlock.closeBraceIndex
  );
  if (!buildTypes) {
    throw new Error('Verificación Gradle fallida: falta el bloque `buildTypes { ... }`.');
  }
  const buildTypesRelease = findGradleBlock(
    gradleContent,
    'release',
    buildTypes.openBraceIndex + 1,
    buildTypes.closeBraceIndex
  );
  if (!buildTypesRelease) {
    throw new Error('Verificación Gradle fallida: falta `buildTypes.release`.');
  }
  if (!/signingConfig\s+signingConfigs\.release/.test(buildTypesRelease.body)) {
    throw new Error(
      'Verificación Gradle fallida: `buildTypes.release` no asigna `signingConfig signingConfigs.release`.'
    );
  }
  if (/signingConfigs\.debug/.test(buildTypesRelease.body)) {
    throw new Error(
      'Verificación Gradle fallida: `buildTypes.release` no puede usar fallback a `signingConfigs.debug`.'
    );
  }
}

/**
 * Unambiguously and idempotently patches `android/app/build.gradle`:
 * - Updates `versionCode` and `versionName` strictly inside `android.defaultConfig`.
 * - Injects `signingConfig signingConfigs.release` strictly inside `android.buildTypes.release`.
 * - Injects `signingConfigs.release` before `buildTypes` (or inside existing `signingConfigs`).
 * - Verifies the final Gradle file structure before returning.
 */
export function patchAndroidBuildGradle(
  gradleContent,
  { expectedAppId = EXPECTED_APP_ID, versionCode, versionName }
) {
  let gradle = String(gradleContent);

  const androidBlock = findGradleBlock(gradle, 'android');
  if (!androidBlock) {
    throw new Error('android/app/build.gradle no contiene un bloque `android { ... }` válido.');
  }

  const defaultConfig = findGradleBlock(
    gradle,
    'defaultConfig',
    androidBlock.openBraceIndex + 1,
    androidBlock.closeBraceIndex
  );
  if (!defaultConfig) {
    throw new Error('android/app/build.gradle no contiene `defaultConfig { ... }`.');
  }
  if (
    !defaultConfig.body.includes(`applicationId "${expectedAppId}"`) &&
    !defaultConfig.body.includes(`applicationId '${expectedAppId}'`)
  ) {
    throw new Error(`android/app/build.gradle no coincide con applicationId "${expectedAppId}".`);
  }

  if (!/\bversionCode\s+\d+/.test(defaultConfig.body)) {
    throw new Error('android/app/build.gradle no contiene `versionCode` dentro de `defaultConfig`.');
  }
  if (!/\bversionName\s+["'][^"']+["']/.test(defaultConfig.body)) {
    throw new Error('android/app/build.gradle no contiene `versionName` dentro de `defaultConfig`.');
  }

  const patchedDefaultConfigBody = defaultConfig.body
    .replace(/\bversionCode\s+\d+/, `versionCode ${versionCode}`)
    .replace(/\bversionName\s+["'][^"']+["']/, `versionName "${versionName}"`);

  gradle =
    gradle.slice(0, defaultConfig.openBraceIndex + 1) +
    patchedDefaultConfigBody +
    gradle.slice(defaultConfig.closeBraceIndex);

  // 1. Ensure `buildTypes.release` assigns `signingConfig signingConfigs.release` (NEVER inside `signingConfigs.release`)
  const androidAfterVer = findGradleBlock(gradle, 'android');
  const buildTypesBlock = findGradleBlock(
    gradle,
    'buildTypes',
    androidAfterVer.openBraceIndex + 1,
    androidAfterVer.closeBraceIndex
  );
  if (!buildTypesBlock) {
    throw new Error('android/app/build.gradle no contiene `buildTypes { ... }`.');
  }
  const buildTypesReleaseBlock = findGradleBlock(
    gradle,
    'release',
    buildTypesBlock.openBraceIndex + 1,
    buildTypesBlock.closeBraceIndex
  );
  if (!buildTypesReleaseBlock) {
    throw new Error('android/app/build.gradle no contiene `buildTypes.release { ... }`.');
  }

  if (!buildTypesReleaseBlock.body.includes(BUILD_TYPE_SIGNING_MARKER)) {
    const releaseSigningAssignment = `
            ${BUILD_TYPE_SIGNING_MARKER}
            if (System.getenv("ANDROID_KEYSTORE_PATH") && System.getenv("ANDROID_KEYSTORE_PASSWORD") && System.getenv("ANDROID_KEY_ALIAS") && System.getenv("ANDROID_KEY_PASSWORD")) {
                signingConfig signingConfigs.release
            }`;
    gradle =
      gradle.slice(0, buildTypesReleaseBlock.openBraceIndex + 1) +
      releaseSigningAssignment +
      gradle.slice(buildTypesReleaseBlock.openBraceIndex + 1);
  }

  // 2. Ensure `signingConfigs.release` exists (idempotent, scoped inside `android`)
  const androidAfterBt = findGradleBlock(gradle, 'android');
  const existingSigningConfigs = findGradleBlock(
    gradle,
    'signingConfigs',
    androidAfterBt.openBraceIndex + 1,
    androidAfterBt.closeBraceIndex
  );

  const releaseSigningConfigBody = `
        ${SIGNING_CONFIG_MARKER}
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
        }`;

  if (!existingSigningConfigs) {
    const buildTypesAnchor = findGradleBlock(
      gradle,
      'buildTypes',
      androidAfterBt.openBraceIndex + 1,
      androidAfterBt.closeBraceIndex
    );
    const signingConfigsSection = `signingConfigs {${releaseSigningConfigBody}
    }

    `;
    gradle =
      gradle.slice(0, buildTypesAnchor.matchStart) +
      signingConfigsSection +
      gradle.slice(buildTypesAnchor.matchStart);
  } else if (!existingSigningConfigs.body.includes(SIGNING_CONFIG_MARKER)) {
    const existingReleaseConfig = findGradleBlock(
      gradle,
      'release',
      existingSigningConfigs.openBraceIndex + 1,
      existingSigningConfigs.closeBraceIndex
    );
    if (existingReleaseConfig) {
      throw new Error(
        'android/app/build.gradle ya tiene un bloque `signingConfigs.release` personalizado sin marcador gestionado; revísalo manualmente para evitar sobrescribirlo.'
      );
    }
    gradle =
      gradle.slice(0, existingSigningConfigs.openBraceIndex + 1) +
      releaseSigningConfigBody +
      gradle.slice(existingSigningConfigs.openBraceIndex + 1);
  }

  // 3. Post-transformation verification (fails fast before Gradle executes)
  verifyPatchedBuildGradle(gradle, { expectedAppId, versionCode, versionName });
  return gradle;
}

function verifyAndroidResources(androidAppDir) {
  const resDir = path.join(androidAppDir, 'src', 'main', 'res');
  const stylesXmlPath = path.join(resDir, 'values', 'styles.xml');
  const filePathsXmlPath = path.join(resDir, 'xml', 'file_paths.xml');

  if (!fs.existsSync(stylesXmlPath)) {
    throw new Error(`Falta ${stylesXmlPath} requerido por @style/AppTheme.`);
  }
  const stylesXml = fs.readFileSync(stylesXmlPath, 'utf8');
  for (const styleName of ['AppTheme', 'AppTheme.NoActionBarLaunch']) {
    if (!stylesXml.includes(`name="${styleName}"`)) {
      throw new Error(`res/values/styles.xml no define el estilo requerido "${styleName}".`);
    }
  }

  if (!fs.existsSync(filePathsXmlPath)) {
    throw new Error(`Falta ${filePathsXmlPath} requerido por FileProvider (@xml/file_paths).`);
  }

  const mipmapDirs = fs
    .readdirSync(resDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('mipmap-'))
    .map((entry) => path.join(resDir, entry.name));

  const hasLauncher = mipmapDirs.some(
    (dir) =>
      fs.existsSync(path.join(dir, 'ic_launcher.png')) ||
      fs.existsSync(path.join(dir, 'ic_launcher.webp')) ||
      fs.existsSync(path.join(dir, 'ic_launcher.xml'))
  );
  const hasRoundLauncher = mipmapDirs.some(
    (dir) =>
      fs.existsSync(path.join(dir, 'ic_launcher_round.png')) ||
      fs.existsSync(path.join(dir, 'ic_launcher_round.webp')) ||
      fs.existsSync(path.join(dir, 'ic_launcher_round.xml'))
  );
  if (!hasLauncher || !hasRoundLauncher) {
    throw new Error(
      'Faltan iconos launcher @mipmap/ic_launcher o @mipmap/ic_launcher_round en android/app/src/main/res/mipmap-*.'
    );
  }
}

function runCli() {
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

  const hasPackageInstalled = (pkgName) =>
    fs.existsSync(path.join(rootDir, 'node_modules', ...pkgName.split('/'), 'package.json'));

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
  try {
    validateManifestTemplate(manifestTemplate);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
  log('mobile/android/AndroidManifest.xml validado (permisos, hardware opcional y AGP 8+ OK).');

  // Validate backend API URL separately from App Links host (never silently overwrite app host with API host)
  let parsedApiOrigin = '';
  if (requireDistributionUrl) {
    try {
      const parsedApi = validateHttpsDistributionUrl(
        process.env.VITE_API_BASE_URL,
        'VITE_API_BASE_URL'
      );
      parsedApiOrigin = parsedApi.origin;
      log(`URL de distribución validada: ${parsedApiOrigin}`);
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  } else if (process.env.VITE_API_BASE_URL) {
    try {
      parsedApiOrigin = new URL(process.env.VITE_API_BASE_URL).origin;
    } catch {
      fail(`VITE_API_BASE_URL no es una URL válida: "${process.env.VITE_API_BASE_URL}".`);
    }
  }

  const rawAppHost = String(process.env.ANDROID_APP_HOST || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  const resolvedAppHost = rawAppHost || DEFAULT_APP_LINKS_HOST;

  if (
    !/^[a-zA-Z0-9.-]+$/.test(resolvedAppHost) ||
    (requireDistributionUrl &&
      (DISALLOWED_LOCAL_HOSTS.has(resolvedAppHost.toLowerCase()) ||
        resolvedAppHost.toLowerCase().endsWith('.local') ||
        resolvedAppHost.toLowerCase().endsWith('.localhost')))
  ) {
    fail(`ANDROID_APP_HOST inválido para App Links: "${resolvedAppHost}".`);
  }
  log(`App Links host configurado (separado del backend): ${resolvedAppHost}`);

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
      `Faltan paquetes de Capacitor para sincronizar Android: ${missingCapPkgs.join(', ')}. Instálalos sin modificar package.json con:\n  npm install --no-save --no-package-lock @capacitor/core@^7.0.0 @capacitor/cli@^7.0.0 @capacitor/android@^7.0.0 @capacitor/assets@^3.0.5`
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

  try {
    verifyAndroidResources(androidAppDir);
    log('Recursos Android verificados (@mipmap/ic_launcher*, @style/AppTheme*, @xml/file_paths).');
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }

  // Patch android/app/build.gradle safely, unambiguously & idempotently
  if (!fs.existsSync(targetGradlePath)) {
    fail(`No se encontró ${targetGradlePath}.`);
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

  try {
    const rawGradle = fs.readFileSync(targetGradlePath, 'utf8');
    const patchedGradle = patchAndroidBuildGradle(rawGradle, {
      expectedAppId: EXPECTED_APP_ID,
      versionCode: versionCodeNum,
      versionName: versionNameRaw,
    });
    fs.writeFileSync(targetGradlePath, patchedGradle, 'utf8');
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }

  log(
    `android/app/build.gradle verificado y listo (applicationId=${EXPECTED_APP_ID}, versionCode=${versionCodeNum}, versionName=${versionNameRaw}, firma=${presentSigningVars.length === 4 ? 'release-env' : 'sin-firma-release'}).`
  );
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli();
}
