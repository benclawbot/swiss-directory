/**
 * mock-auth.ts — Test helper that bypasses JWKS JWT verification.
 * Sets c.set('user', mockUser) directly so auth-gated routes
 * can be tested without real JWT tokens.
 *
 * USE ONLY IN TESTS — never in production code.
 */
import type { Context, MiddlewareHandler } from 'hono';
import type { JWTPayload } from '../../src/types/auth';

export interface MockUserOptions {
  sub?: string;
  role?: string;
  email?: string;
  tier?: string;
  [key: string]: unknown;
}

const DEFAULT_MOCK_USER: JWTPayload = {
  sub: 'test-user-001',
  role: 'provider',
  email: 'test@swisstrades-placeholder.ch',
  tier: 'free',
  iat: Math.floor(Date.now() / 1000),
};

/**
 * Returns a middleware that sets c.set('user', ...) directly,
 * bypassing JWKS token verification.
 *
 * @param mockUser - The JWTPayload to attach to the context
 */
export function mockJwtAuth(
  mockUser: MockUserOptions = {}
): MiddlewareHandler {
  const user: JWTPayload = { ...DEFAULT_MOCK_USER, ...mockUser } as JWTPayload;
  return async (c: Context, next) => {
    c.set('user', user);
    await next();
  };
}

/**
 * Mock auth middleware for provider role (convenience).
 */
export const mockProviderAuth = () =>
  mockJwtAuth({ sub: 'test-provider-001', role: 'provider', tier: 'free' });

/**
 * Mock auth middleware for admin role (convenience).
 */
export const mockAdminAuth = () =>
  mockJwtAuth({ sub: 'test-admin-001', role: 'admin', tier: 'premium' });

/**
 * Mock auth middleware for a specific user sub.
 */
export function mockUserAuth(sub: string, role = 'provider') {
  return mockJwtAuth({ sub, role });
}
