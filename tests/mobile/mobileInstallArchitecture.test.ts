import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectMobileInstallEnvironment } from '../../src/hooks/usePWAInstall';
import { buildDynamicAndroidAssetLinks } from '../../server/androidMobileConfig';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Mobile Install Detection (Android & iPhone)', () => {
  it('detects Android Chrome accurately', () => {
    const env = detectMobileInstallEnvironment({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.122 Mobile Safari/537.36',
    });
    expect(env.platform).toBe('android');
    expect(env.isAndroid).toBe(true);
    expect(env.isIOS).toBe(false);
    expect(env.browser).toBe('chrome');
    expect(env.isInAppBrowser).toBe(false);
    expect(env.isInstalled).toBe(false);
  });

  it('detects Samsung Internet on Android', () => {
    const env = detectMobileInstallEnvironment({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
    });
    expect(env.platform).toBe('android');
    expect(env.browser).toBe('samsung');
    expect(env.isInAppBrowser).toBe(false);
  });

  it('detects Android in-app WebView (Instagram)', () => {
    const env = detectMobileInstallEnvironment({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Instagram 330.0.0',
    });
    expect(env.platform).toBe('android');
    expect(env.browser).toBe('in_app');
    expect(env.isInAppBrowser).toBe(true);
  });

  it('detects iPhone Safari', () => {
    const env = detectMobileInstallEnvironment({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    });
    expect(env.platform).toBe('ios');
    expect(env.isIOS).toBe(true);
    expect(env.isAndroid).toBe(false);
    expect(env.browser).toBe('safari');
    expect(env.isInAppBrowser).toBe(false);
    expect(env.isInstalled).toBe(false);
  });

  it('detects iPhone Chrome (CriOS)', () => {
    const env = detectMobileInstallEnvironment({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.108 Mobile/15E148 Safari/604.1',
    });
    expect(env.platform).toBe('ios');
    expect(env.browser).toBe('chrome');
    expect(env.isInAppBrowser).toBe(false);
  });

  it('detects iPadOS desktop-class Safari using maxTouchPoints', () => {
    const env = detectMobileInstallEnvironment({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
      maxTouchPoints: 5,
    });
    expect(env.platform).toBe('ios');
    expect(env.isIOS).toBe(true);
    expect(env.browser).toBe('safari');
  });

  it('detects installed state on iOS standalone, display-mode standalone, and Android TWA', () => {
    expect(
      detectMobileInstallEnvironment({
        userAgent: 'iPhone Safari',
        navigatorStandalone: true,
      }).isInstalled
    ).toBe(true);

    expect(
      detectMobileInstallEnvironment({
        userAgent: 'Android Chrome',
        standaloneMediaMatch: true,
      }).isInstalled
    ).toBe(true);

    expect(
      detectMobileInstallEnvironment({
        userAgent: 'Android Chrome',
        referrer: 'android-app://com.albafitness.app',
      }).isInstalled
    ).toBe(true);
  });
});

describe('Android & iPhone PWA + Native Packaging Structure', () => {
  it('provides all required PNG icons for Android (any + maskable) and iOS (apple-touch-icon)', () => {
    const requiredAssets = [
      'public/apple-touch-icon.png',
      'public/pwa-192x192.png',
      'public/pwa-512x512.png',
      'public/pwa-maskable-512x512.png',
      'public/favicon.ico',
    ];
    for (const asset of requiredAssets) {
      const abs = path.join(ROOT, asset);
      expect(fs.existsSync(abs), `Missing mobile icon asset: ${asset}`).toBe(true);
      expect(fs.statSync(abs).size).toBeGreaterThan(100);
    }
  });

  it('configures iOS Safari & Android mobile meta tags in index.html', () => {
    const html = readText('index.html');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('apple-mobile-web-app-capable');
    expect(html).toContain('apple-mobile-web-app-status-bar-style');
    expect(html).toContain('apple-mobile-web-app-title');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('/apple-touch-icon.png');
    expect(html).toContain('mobile-web-app-capable');
  });

  it('configures VitePWA manifest with separate any/maskable icons, shortcuts, and devOptions enabled', () => {
    const viteCfg = readText('vite.config.ts');
    expect(viteCfg).toContain('devOptions');
    expect(viteCfg).toContain('enabled: true');
    expect(viteCfg).toContain("short_name: 'Alba Fitness'");
    expect(viteCfg).toContain("purpose: 'maskable'");
    expect(viteCfg).toContain("purpose: 'any'");
    expect(viteCfg).toContain('shortcuts:');
    expect(viteCfg).toContain('pwa-maskable-512x512.png');
  });

  it('includes valid Capacitor config, Android Manifest, Android TWA manifest, and iOS Info.plist', () => {
    const cap = JSON.parse(readText('capacitor.config.json'));
    expect(cap.appId).toBe('com.albafitness.app');
    expect(cap.appName).toBe('Alba Fitness');
    expect(cap.webDir).toBe('dist');
    expect(cap.server.androidScheme).toBe('https');
    expect(cap.server.iosScheme).toBe('https');

    const androidManifest = readText('mobile/android/AndroidManifest.xml');
    // AGP 8+ forbids deprecated package= attribute in AndroidManifest.xml (namespace/applicationId live in build.gradle)
    expect(androidManifest).not.toMatch(/<manifest[^>]*\bpackage=/);
    expect(androidManifest).toContain('android.permission.CAMERA');
    expect(androidManifest).toContain('android.permission.RECORD_AUDIO');
    expect(androidManifest).toContain('android.permission.INTERNET');
    expect(androidManifest).toContain('android:usesCleartextTraffic="false"');
    expect(androidManifest).toContain('android:autoVerify="true"');

    const twa = JSON.parse(readText('mobile/android/twa-manifest.json'));
    expect(twa.packageId).toBe('com.albafitness.app');
    expect(twa.display).toBe('standalone');
    expect(twa.maskableIconUrl).toContain('pwa-maskable-512x512.png');

    const iosPlist = readText('mobile/ios/Info.plist');
    expect(iosPlist).toContain('<string>com.albafitness.app</string>');
    expect(iosPlist).toContain('NSCameraUsageDescription');
    expect(iosPlist).toContain('NSPhotoLibraryUsageDescription');
    expect(iosPlist).toContain('NSFaceIDUsageDescription');
    expect(iosPlist).toContain('ITSAppUsesNonExemptEncryption');
  });

  it('provides valid JSON for Android Digital Asset Links (without placeholders) and Apple App Site Association', () => {
    const assetLinks = JSON.parse(readText('public/.well-known/assetlinks.json'));
    expect(Array.isArray(assetLinks)).toBe(true);
    expect(JSON.stringify(assetLinks)).not.toContain('REPLACE_WITH');

    const sampleSha =
      'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
    const dynamicAssetLinks = buildDynamicAndroidAssetLinks(sampleSha, 'com.albafitness.app', {
      nodeEnv: 'production',
    });
    expect(dynamicAssetLinks?.[0].target.package_name).toBe('com.albafitness.app');

    const aasa = JSON.parse(readText('public/.well-known/apple-app-site-association'));
    expect(aasa.applinks.details[0].appIDs[0]).toContain('com.albafitness.app');
    expect(aasa.webcredentials.apps[0]).toContain('com.albafitness.app');
  });
});

