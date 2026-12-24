// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  installNativeApiBridge,
  isNativeCapacitorPlatform,
  normalizeApiBaseUrl,
  resolveApiRequestUrl,
} from '../../src/utils/nativeApiBridge';
import {
  buildDynamicAndroidAssetLinks,
  resolveAllowedNativeCorsOrigin,
  validateDistributionApiBaseUrl,
} from '../../server/androidMobileConfig';

describe('Android APK / Google Play AAB packaging bridge & server config', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as unknown as { Capacitor?: unknown }).Capacitor;
  });

  it('normalizes HTTPS and local Android emulator API base URLs while rejecting insecure external HTTP', () => {
    expect(normalizeApiBaseUrl('https://albafitness.app/')).toBe('https://albafitness.app');
    expect(normalizeApiBaseUrl('https://api.albafitness.app/v1/')).toBe(
      'https://api.albafitness.app/v1'
    );
    expect(normalizeApiBaseUrl('http://10.0.2.2:3000/')).toBe('http://10.0.2.2:3000');
    expect(normalizeApiBaseUrl('http://evil.example.com')).toBe('');
    expect(normalizeApiBaseUrl('javascript:alert(1)')).toBe('');
    expect(normalizeApiBaseUrl('')).toBe('');
  });

  it('validates distribution API base URLs strictly (HTTPS only, no localhost/loopback/private hosts)', () => {
    expect(validateDistributionApiBaseUrl('https://albafitness.app/')).toEqual({
      ok: true,
      url: 'https://albafitness.app',
      host: 'albafitness.app',
    });
    expect(validateDistributionApiBaseUrl('http://albafitness.app').ok).toBe(false);
    expect(validateDistributionApiBaseUrl('https://localhost:3000').ok).toBe(false);
    expect(validateDistributionApiBaseUrl('https://127.0.0.1').ok).toBe(false);
    expect(validateDistributionApiBaseUrl('https://10.0.2.2').ok).toBe(false);
    expect(validateDistributionApiBaseUrl('https://alba.local').ok).toBe(false);
    expect(validateDistributionApiBaseUrl('https://192.168.1.50').ok).toBe(false);
    expect(validateDistributionApiBaseUrl('').ok).toBe(false);
  });

  it('rewrites only relative /api/* fetch calls when VITE_API_BASE_URL is configured and restores cleanly', async () => {
    const spyFetch = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    window.fetch = spyFetch as unknown as typeof window.fetch;

    const bridge = installNativeApiBridge('https://albafitness.app/');
    expect(bridge.active).toBe(true);
    expect(bridge.apiBaseUrl).toBe('https://albafitness.app');

    await window.fetch('/api/ai/coach-tts', { method: 'POST' });
    expect(spyFetch).toHaveBeenLastCalledWith('https://albafitness.app/api/ai/coach-tts', {
      method: 'POST',
    });

    // External URLs and non-/api local assets are never rewritten
    await window.fetch('https://firestore.googleapis.com/v1/projects/demo');
    expect(spyFetch).toHaveBeenLastCalledWith(
      'https://firestore.googleapis.com/v1/projects/demo',
      undefined
    );

    expect(resolveApiRequestUrl('/pwa-512x512.png', 'https://albafitness.app')).toBe(
      '/pwa-512x512.png'
    );

    bridge.uninstall();
    expect(window.fetch).toBe(spyFetch);
  });

  it('detects native Capacitor platform safely without throwing on web browsers', () => {
    expect(isNativeCapacitorPlatform()).toBe(false);
    (window as unknown as { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = {
      isNativePlatform: () => true,
    };
    expect(isNativeCapacitorPlatform()).toBe(true);
  });

  it('strictly allowlists Capacitor origins and explicit HTTPS origins for /api CORS (never wildcard or arbitrary sites)', () => {
    expect(resolveAllowedNativeCorsOrigin('https://localhost')).toBe('https://localhost');
    expect(resolveAllowedNativeCorsOrigin('capacitor://localhost')).toBe('capacitor://localhost');
    expect(resolveAllowedNativeCorsOrigin('https://evil.example.com')).toBeNull();
    expect(
      resolveAllowedNativeCorsOrigin('https://app.albafitness.app', 'https://app.albafitness.app')
    ).toBe('https://app.albafitness.app');
    expect(
      resolveAllowedNativeCorsOrigin('http://insecure.albafitness.app', 'http://insecure.albafitness.app')
    ).toBeNull();
  });

  it('generates valid Digital Asset Links JSON distinguishing Play App Signing, Upload Key, and non-production Debug Key', () => {
    const playSha =
      'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
    const uploadSha =
      '11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF';
    const debugSha =
      '22:33:44:55:66:77:88:99:00:11:AA:BB:CC:DD:EE:FF:22:33:44:55:66:77:88:99:00:11:AA:BB:CC:DD:EE:FF';

    const prodPayload = buildDynamicAndroidAssetLinks(`${playSha.toLowerCase()}, invalid-hash`, 'com.albafitness.app', {
      uploadFingerprintsRaw: uploadSha,
      debugFingerprintsRaw: debugSha,
      nodeEnv: 'production',
    });
    expect(prodPayload).not.toBeNull();
    expect(prodPayload![0].target.package_name).toBe('com.albafitness.app');
    expect(prodPayload![0].target.sha256_cert_fingerprints).toEqual([playSha, uploadSha]);

    const devPayload = buildDynamicAndroidAssetLinks(playSha, 'com.albafitness.app', {
      uploadFingerprintsRaw: uploadSha,
      debugFingerprintsRaw: debugSha,
      nodeEnv: 'development',
    });
    expect(devPayload![0].target.sha256_cert_fingerprints).toEqual([playSha, uploadSha, debugSha]);

    expect(
      buildDynamicAndroidAssetLinks('REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT', 'com.albafitness.app', {
        nodeEnv: 'production',
      })
    ).toBeNull();
    expect(buildDynamicAndroidAssetLinks('', 'com.albafitness.app', { nodeEnv: 'production' })).toBeNull();
  });

  it('verifies AndroidManifest.xml, assetlinks.json, capacitor.config.json, and android-build.yml integrity', () => {
    const root = process.cwd();

    const manifestXml = fs.readFileSync(path.join(root, 'mobile/android/AndroidManifest.xml'), 'utf8');
    expect(manifestXml).not.toMatch(/<manifest[^>]*\bpackage=/);
    expect(manifestXml).not.toContain('android:required="true"');
    expect(manifestXml).toContain('android:usesCleartextTraffic="false"');
    expect(manifestXml).toContain('android.permission.CAMERA');
    expect(manifestXml).toContain('android.permission.RECORD_AUDIO');
    expect(manifestXml).toContain('android.permission.MODIFY_AUDIO_SETTINGS');
    const permMatches = Array.from(
      manifestXml.matchAll(/<uses-permission\s+android:name="([^"]+)"/g),
      (m) => m[1]
    );
    expect(new Set(permMatches).size).toBe(permMatches.length);

    const staticAssetLinks = JSON.parse(
      fs.readFileSync(path.join(root, 'public/.well-known/assetlinks.json'), 'utf8')
    );
    expect(Array.isArray(staticAssetLinks)).toBe(true);
    expect(JSON.stringify(staticAssetLinks)).not.toContain('REPLACE_WITH');

    const capConfig = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
    expect(capConfig.appId).toBe('com.albafitness.app');
    expect(capConfig.webDir).toBe('dist');
    expect(capConfig.server?.cleartext).toBe(false);

    const workflowYml = fs.readFileSync(
      path.join(root, '.github/workflows/android-build.yml'),
      'utf8'
    );
    expect(workflowYml).toContain('name: Android APK & Google Play AAB');
    expect(workflowYml).toContain('workflow_dispatch:');
    expect(workflowYml).toContain('alba-fitness-android-apk');
    expect(workflowYml).toContain('alba-fitness-playstore-aab');
    expect(workflowYml).toContain('ANDROID_KEYSTORE_BASE64');
    expect(workflowYml).toContain('ANDROID_KEYSTORE_PASSWORD');
    expect(workflowYml).toContain('ANDROID_KEY_ALIAS');
    expect(workflowYml).toContain('ANDROID_KEY_PASSWORD');

    const firebaseConfig = JSON.parse(
      fs.readFileSync(path.join(root, 'firebase-applet-config.json'), 'utf8')
    );
    expect(firebaseConfig.firestoreDatabaseId).toBe(
      'ai-studio-26611a43-0069-4d7c-9220-ef6e7f278f61'
    );
  });

  it('patches Capacitor android/app/build.gradle unambiguously, placing signingConfig strictly inside buildTypes.release (never signingConfigs.release) and staying idempotent', async () => {
    const {
      findGradleBlock,
      patchAndroidBuildGradle,
      verifyPatchedBuildGradle,
    } = await import('../../scripts/prepare-android-release.mjs');

    const sampleCapacitorGradle = `apply plugin: 'com.android.application'

android {
    namespace "com.albafitness.app"
    compileSdk rootProject.ext.compileSdkVersion
    defaultConfig {
        applicationId "com.albafitness.app"
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode 1
        versionName "1.0"
        testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }
}
`;

    const patchedOnce = patchAndroidBuildGradle(sampleCapacitorGradle, {
      expectedAppId: 'com.albafitness.app',
      versionCode: 7,
      versionName: '1.2.0',
    });

    const signingConfigs = findGradleBlock(patchedOnce, 'signingConfigs');
    expect(signingConfigs).not.toBeNull();
    const signingRelease = findGradleBlock(
      patchedOnce,
      'release',
      signingConfigs!.openBraceIndex + 1,
      signingConfigs!.closeBraceIndex
    );
    expect(signingRelease).not.toBeNull();
    expect(signingRelease!.body).toContain('storeFile file(ksPath)');
    expect(signingRelease!.body).toContain('keyAlias kAlias');
    expect(signingRelease!.body).not.toContain('signingConfig signingConfigs.release');

    const buildTypes = findGradleBlock(patchedOnce, 'buildTypes');
    expect(buildTypes).not.toBeNull();
    const buildTypesRelease = findGradleBlock(
      patchedOnce,
      'release',
      buildTypes!.openBraceIndex + 1,
      buildTypes!.closeBraceIndex
    );
    expect(buildTypesRelease).not.toBeNull();
    expect(buildTypesRelease!.body).toContain('signingConfig signingConfigs.release');
    expect(buildTypesRelease!.body).not.toContain('signingConfigs.debug');

    // Idempotent second application produces identical Gradle output
    const patchedTwice = patchAndroidBuildGradle(patchedOnce, {
      expectedAppId: 'com.albafitness.app',
      versionCode: 7,
      versionName: '1.2.0',
    });
    expect(patchedTwice).toBe(patchedOnce);

    // Post-check explicitly rejects mis-injected signingConfig inside signingConfigs.release
    const brokenGradle = patchedOnce
      .replace('signingConfig signingConfigs.release', '')
      .replace('storeFile file(ksPath)', 'storeFile file(ksPath)\n                signingConfig signingConfigs.release');
    expect(() =>
      verifyPatchedBuildGradle(brokenGradle, {
        expectedAppId: 'com.albafitness.app',
        versionCode: 7,
        versionName: '1.2.0',
      })
    ).toThrow(/signingConfigs\.release/);
  });
});


