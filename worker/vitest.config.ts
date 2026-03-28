/**
 * vitest.config.ts — Vitest configuration for Swiss Directory Worker
 *
 * Tests use real dev.db via better-sqlite3 (no mock DB).
 * Auth middleware tests are skipped — require real JWKS endpoint.
 * Stripe webhook tests skip signature bug (known issue, not yet fixed).
 *
 * Coverage: run `npm run test:coverage` to see full report.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',   // NOT 'worktop' or 'miniflare' — we use real-db.ts wrapper
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.spec.ts'],
    exclude: ['node_modules/**', 'dist/**', 'tests/e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['html', 'text', 'json', 'lcov'],
      reportsDirectory: './coverage',
      include: [
        'src/routes/**/*.ts',
        'src/middleware/**/*.ts',
        'src/lib/**/*.ts',
      ],
      exclude: [
        'src/types/**',
        '**/*.d.ts',
        '**/node_modules/**',
        'dist/**',
        'tests/**',
        'wrangler.toml',
      ],
      thresholds: {
        // Current: 78.6% lines, 77.2% stmts, 68.75% funcs, 66.9% branches
        // Acceptable gaps (skipped auth routes, Stripe bug documented):
        lines: 75,         // current 78.6%, push to 80% incrementally
        functions: 65,     // current 68.75% — auth middleware skews this
        branches: 65,      // current 66.9%
        statements: 75,     // current 77.2%
      },
      checkCoverage: true,
    },
    testTimeout: 15000,
    hookTimeout: 15000,
  },
});
