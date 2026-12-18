import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command}) => {
  const isBuild = command === 'build';

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        mode: isBuild ? 'production' : 'development',
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'icon.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        includeManifestIcons: false,
        manifest: {
          id: '/',
          name: 'Alba Fitness — Entrenamiento y Nutrición',
          short_name: 'Alba Fitness',
          description:
            'App móvil de gimnasio para Android y iPhone con asistencia, rutinas personalizadas, escáner nutricional y Alba Intelligence.',
          lang: 'es',
          dir: 'ltr',
          theme_color: '#0A0C0F',
          background_color: '#080A0D',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          categories: ['fitness', 'health', 'lifestyle'],
          prefer_related_applications: false,
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Calendario y Asistencia',
              short_name: 'Asistencia',
              description: 'Registra tu entrenamiento del día y revisa tu racha.',
              url: '/?tab=calendar',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Mis Rutinas',
              short_name: 'Rutinas',
              description: 'Abre tus rutinas personalizadas y registro de cargas.',
              url: '/?tab=routines',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Alba Intelligence',
              short_name: 'Coach IA',
              description: 'Consulta tu entrenador inteligente de fuerza y nutrición.',
              url: '/?tab=coach',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          mode: isBuild ? 'production' : 'development',
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/__/, /^\/api\//, /^\/\.well-known\//, /\/[^/?]+\.[^/]+$/],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,jpg}'],
          globIgnores: ['**/node_modules/**/*', 'sw.js', 'workbox-*.js', 'src/assets/**/*'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|webp|svg)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'alba-images-cache',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
          suppressWarnings: true,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'emit-build-chunk-manifest',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const assetsDir = path.resolve(distDir, 'assets');
          if (!fs.existsSync(assetsDir)) return;
          try {
            const entries = fs.readdirSync(assetsDir, {withFileTypes: true});
            const chunks = entries
              .filter((e) => e.isFile() && /\.(?:js|css)$/i.test(e.name))
              .map((e) => {
                const fullPath = path.join(assetsDir, e.name);
                const buf = fs.readFileSync(fullPath);
                const gzipBytes = zlib.gzipSync(buf).length;
                return {
                  file: `assets/${e.name}`,
                  kind: e.name.endsWith('.css') ? ('css' as const) : ('js' as const),
                  rawBytes: buf.length,
                  gzipBytes,
                };
              })
              .sort((a, b) => b.rawBytes - a.rawBytes);
            const jsChunks = chunks.filter((c) => c.kind === 'js');
            const cssChunks = chunks.filter((c) => c.kind === 'css');
            const manifest = {
              generatedAt: new Date().toISOString(),
              totalJsBytes: jsChunks.reduce((acc, c) => acc + c.rawBytes, 0),
              totalJsGzipBytes: jsChunks.reduce((acc, c) => acc + c.gzipBytes, 0),
              totalCssBytes: cssChunks.reduce((acc, c) => acc + c.rawBytes, 0),
              totalCssGzipBytes: cssChunks.reduce((acc, c) => acc + c.gzipBytes, 0),
              jsCount: jsChunks.length,
              cssCount: cssChunks.length,
              chunks,
            };
            fs.writeFileSync(
              path.join(distDir, 'build-chunks.json'),
              JSON.stringify(manifest, null, 2),
              'utf8'
            );
          } catch (manifestErr) {
            console.warn('[emit-build-chunk-manifest] Warning:', manifestErr);
          }
        },
      },
    ],
    build: {
      target: 'es2020',
      cssMinify: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/react/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'react-vendor';
            }
            if (id.includes('DRACOLoader') || id.includes('GLTFLoader')) return undefined;
            if (id.includes('/three/')) return 'three-vendor';
            if (id.includes('html5-qrcode')) return 'qr-scanner';
            if (id.includes('motion')) return 'motion-vendor';
            if (id.includes('firebase/auth')) return 'firebase-auth';
            if (id.includes('firebase/firestore')) return 'firebase-firestore';
            if (id.includes('firebase')) return 'firebase-core';
            if (id.includes('lucide-react')) return 'icons-lucide';
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'X-Permitted-Cross-Domain-Policies': 'none',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
        'Permissions-Policy':
          'camera=(self), microphone=(self), publickey-credentials-get=(self), publickey-credentials-create=(self), geolocation=(), payment=(), usb=()',
      },
    },
    preview: {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'X-Permitted-Cross-Domain-Policies': 'none',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
        'Permissions-Policy':
          'camera=(self), microphone=(self), publickey-credentials-get=(self), publickey-credentials-create=(self), geolocation=(), payment=(), usb=()',
      },
    },
  };
});
