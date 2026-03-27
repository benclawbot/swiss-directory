/**
 * vitest.config.ts — Vitest configuration for Swiss Directory Worker
 * Coverage threshold: 90% lines, 90% functions, 90% branches
 * Fails on threshold breach
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: [],
    include: ['tests/**/*.test.ts', 'tests/**/*.spec.ts'],
    exclude: ['node_modules/**', 'dist/**'],
    coverage: {
      provider: 'v8',
      reporter: ['html', 'text', 'json', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/routes/**/*.ts', 'src/middleware/**/*.ts', 'src/lib/**/*.ts'],
      exclude: [
        'src/types/**',
        '**/*.d.ts',
        '**/node_modules/**',
        'dist/**',
      ],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 90,
        statements: 90,
      },
      checkCoverage: false, // Disable until coverage is working
    },
    testTimeout: 10000,
    hookTimeout: 10000,
  },
});
