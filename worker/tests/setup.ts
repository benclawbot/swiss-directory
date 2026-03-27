/**
 * setup.ts — Global vitest setup for Cloudflare Workers tests
 * NOTE: c.env injection is handled per-test via withEnv() in helpers/test-app.ts
 * This file is kept for future global test configuration.
 */
import { vi } from 'vitest';

// Global teardown (placeholder for future use)
afterEach(() => {
  vi.clearAllMocks();
});
