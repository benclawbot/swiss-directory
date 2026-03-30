import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV } from './helpers/test-app';

const mockUser = { sub: '92e735ca-204f-401d-8ffe-b1632882840e', role: 'provider', email: 'sandra.müller1@bluewin.ch', tier: 'free', iat: 0 };

vi.mock('../src/middleware/auth', () => ({
  jwtAuth: () => async (c: any, next: () => Promise<void>) => {
    console.log('[MOCK] jwtAuth called!');
    c.set('user', mockUser);
    await next();
  },
  optionalAuth: () => async (c: any, next: () => Promise<void>) => { await next(); },
}));

import authRouter from '../src/routes/auth';

describe('debug auth', () => {
  beforeEach(() => { resetSharedKV(); });

  it('check what response we get for /api/auth/me', async () => {
    const app = new Hono();
    app.route('/api/auth', authRouter);
    const testApp = withEnv(app, { useRealDb: true });
    
    const res = await testApp.request('/api/auth/me');
    console.log('[DEBUG] Status:', res.status);
    const text = await res.text();
    console.log('[DEBUG] Body:', text);
    expect(res.status).toBe(200);
  });
});
