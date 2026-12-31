import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const SRC_ROOT = path.resolve(__dirname, '..');

function collectProdSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      out.push(...collectProdSourceFiles(full));
    } else if (
      (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) &&
      !entry.name.includes('.test.') &&
      !entry.name.includes('.spec.')
    ) {
      out.push(full);
    }
  }
  return out;
}

describe('Contrato global de calidad UI, animaciones y accesibilidad (Alba Fitness)', () => {
  const prodFiles = collectProdSourceFiles(SRC_ROOT);

  it('no contiene textos menores a 12px (text-[8..11]px) en ningún archivo de producción de src/', () => {
    const offenders: string[] = [];
    const sub12Regex = /text-\[(?:8|9|10|11)px\]/;
    for (const file of prodFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (sub12Regex.test(content)) {
        offenders.push(path.relative(SRC_ROOT, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('impide combinaciones rotas de contraste oscuro (dark:bg-white con dark:text-[var(--alba-ink)]) en todo src/', () => {
    const offenders: string[] = [];
    const brokenContrastRegex = /dark:bg-white[^\n"']*dark:text-\[var\(--alba-ink\)\]/;
    for (const file of prodFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (brokenContrastRegex.test(content)) {
        offenders.push(path.relative(SRC_ROOT, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('define en src/index.css el sistema de animaciones 150-280ms y respeto estricto a prefers-reduced-motion', () => {
    const css = fs.readFileSync(path.join(SRC_ROOT, 'index.css'), 'utf8');

    expect(css).toContain('--alba-motion-fast: 150ms');
    expect(css).toContain('--alba-motion-normal: 220ms');
    expect(css).toContain('--alba-motion-slow: 280ms');

    for (const utility of [
      '.alba-view-enter',
      '.alba-modal-enter',
      '.alba-backdrop-enter',
      '.alba-panel-reveal',
      '.alba-check-pop',
      '.alba-press',
    ]) {
      expect(css).toContain(utility);
    }

    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('html.alba-reduced-motion');
  });

  it('garantiza aviso sin conexión en todas las pantallas principales de la app', () => {
    const screenOfflineChecks: Array<{ file: string; token: string }> = [
      { file: 'components/HomeDashboardView.tsx', token: 'OfflineBanner' },
      { file: 'components/routines/TrainingStatusBanners.tsx', token: 'OfflineBanner' },
      { file: 'components/NutritionMacrosCard.tsx', token: 'OfflineBanner' },
      { file: 'components/ProgressView.tsx', token: 'OfflineBanner' },
      { file: 'components/CommunityView.tsx', token: 'CommunityStatusBanner' },
      { file: 'components/MessagesView.tsx', token: 'OfflineBanner' },
      { file: 'components/NotificationsView.tsx', token: 'OfflineBanner' },
      { file: 'components/InstagramProfileView.tsx', token: 'OfflineBanner' },
    ];

    for (const check of screenOfflineChecks) {
      const content = fs.readFileSync(path.join(SRC_ROOT, check.file), 'utf8');
      expect(content, `Falta estado offline en ${check.file}`).toContain(check.token);
    }
  });
});
