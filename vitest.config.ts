import path from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

const isExplicitRulesTestRun = process.argv.some(
  (arg) => arg.includes('firestore.rules.test') || arg.includes('storage.rules.test')
);

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    include: ['**/*.test.ts', '**/*.test.tsx'],
    exclude: [
      ...configDefaults.exclude,
      'dist/**',
      'dist-server/**',
      ...(isExplicitRulesTestRun
        ? []
        : ['firestore.rules.test.ts', 'storage.rules.test.ts']),
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      include: [
        'src/utils/**/*.ts',
        'src/trainingEngine/**/*.ts',
        'server/**/*.ts',
      ],
      exclude: [
        '**/*.test.ts',
        '**/*.d.ts',
        '**/__tests__/**',
      ],
      thresholds: {
        lines: 70,
        statements: 70,
        functions: 70,
        branches: 70,
        'src/utils/**': {
          lines: 70,
          statements: 70,
          functions: 70,
          branches: 70,
        },
        'src/trainingEngine/**': {
          lines: 70,
          statements: 70,
          functions: 70,
          branches: 70,
        },
        'server/**': {
          lines: 70,
          statements: 70,
          functions: 70,
          branches: 70,
        },
      },
    },
  },
});
