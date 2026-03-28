/**
 * setup.ts — Vitest global setup for Swiss Directory tests
 * Initializes the real dev.db connection once before all tests.
 * This file is referenced via vitest's setupFiles configuration.
 */
import { initRealDb } from './helpers/test-app';

// Eagerly initialize the real DB at module load time (before tests start)
// initRealDb is async but the import of this module is blocking, so
// Vitest waits for it to complete before running tests.
let dbReady = false;

export async function setupTests() {
  if (!dbReady) {
    await initRealDb();
    dbReady = true;
  }
}

// Run synchronously at import time
setupTests().catch(err => {
  console.error('[setup] Failed to initialize real DB:', err);
  process.exit(1);
});
