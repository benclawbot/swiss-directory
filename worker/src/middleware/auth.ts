// JWT RS256 Authentication Middleware
// Verifies Bearer tokens and attaches user to context
import { Context, MiddlewareHandler } from 'hono';
import type { Bindings } from '../lib/db';
import { errorResponse } from '../lib/db';
import type { JWTPayload } from '../types/auth';

// JWKS cache (in-memory, 1 hour TTL)
interface JWKSKey {
  kid: string;
  kty: string;
  alg: string;
  use?: string;
  n: string;
  e: string;
}

interface JWKSCache {
  keys: JWKSKey[];
  fetchedAt: number;
}

const JWKS_TTL_MS = 60 * 60 * 1000; // 1 hour

async function getJWKS(jwksUri: string): Promise<JWKSCache> {
  const cached = (globalThis as Record<string, unknown>)['__jwks_cache__'] as JWKSCache | undefined;
  if (cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS) {
    return cached;
  }

  const res = await fetch(jwksUri);
  if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`);
  const jwks = await res.json() as { keys: JWKSKey[] };

  const cache: JWKSCache = { keys: jwks.keys, fetchedAt: Date.now() };
  (globalThis as Record<string, unknown>)['__jwks_cache__'] = cache;
  return cache;
}

function base64UrlDecode(str: string): Uint8Array {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const binary = atob(s);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importRSAPublicKey(n: string, e: string): Promise<CryptoKey> {
  const jwk: JsonWebKey = {
    kty: 'RSA',
    n,
    e,
    alg: 'RS256',
    ext: true,
  };

  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
}

async function verifyJWT(token: string, jwksUri: string): Promise<JWTPayload> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid JWT format');

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(headerB64))) as { kid?: string; alg: string };
  const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(payloadB64))) as JWTPayload;

  if (header.alg !== 'RS256') throw new Error(`Unexpected algorithm: ${header.alg}`);

  const jwks = await getJWKS(jwksUri);
  const key = header.kid
    ? jwks.keys.find(k => k.kid === header.kid)
    : jwks.keys.find(k => k.alg === 'RS256' || k.kty === 'RSA');

  if (!key) throw new Error('No matching RSA key found in JWKS');

  const publicKey = await importRSAPublicKey(key.n, key.e);

  const signedContent = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlDecode(signatureB64);

  const valid = await crypto.subtle.verify(
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    publicKey,
    signatureBytes.buffer as ArrayBuffer,
    signedContent
  );

  if (!valid) throw new Error('Signature verification failed');
  if (payload.exp && Date.now() / 1000 > payload.exp) {
    throw new Error('Token expired');
  }

  return payload;
}

/**
 * JWT Auth middleware — protects routes requiring authentication.
 * Expects: Authorization: Bearer <token>
 * Set AUTH_JWKS_URI env var for the JWKS endpoint.
 */
export function jwtAuth(): MiddlewareHandler<{ Bindings: Bindings }> {
  return async (c: Context<{ Bindings: Bindings }>, next) => {
    const authHeader = c.req.header('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return errorResponse('Missing or invalid Authorization header', 'UNAUTHORIZED', 401);
    }

    const token = authHeader.slice(7);
    const env = c.env as unknown as Record<string, string | undefined>;
    const jwksUri = env['AUTH_JWKS_URI'] ?? 'https://auth.swisstrades.ch/.well-known/jwks.json';

    try {
      const payload = await verifyJWT(token, jwksUri);
      c.set('user', payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Token verification failed';
      return errorResponse(msg, 'UNAUTHORIZED', 401);
    }

    await next();
  };
}

/**
 * Optional auth — attaches user if token present, but doesn't block if missing.
 */
export function optionalAuth(): MiddlewareHandler<{ Bindings: Bindings }> {
  return async (c: Context<{ Bindings: Bindings }>, next) => {
    const authHeader = c.req.header('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const env = c.env as unknown as Record<string, string | undefined>;
      const jwksUri = env['AUTH_JWKS_URI'] ?? 'https://auth.swisstrades.ch/.well-known/jwks.json';
      try {
        const payload = await verifyJWT(token, jwksUri);
        c.set('user', payload);
      } catch {
        // Silently ignore invalid tokens for optional auth
      }
    }
    await next();
  };
}

/**
 * Require a specific role. Use after jwtAuth().
 */
export function requireRole(role: string): MiddlewareHandler<{ Bindings: Bindings }> {
  return async (c: Context<{ Bindings: Bindings }>, next) => {
    const user = c.get('user') as JWTPayload | undefined;
    if (!user) {
      return errorResponse('Authentication required', 'UNAUTHORIZED', 401);
    }
    if (user.role !== role && user.role !== 'admin') {
      return errorResponse(`Role '${role}' required`, 'FORBIDDEN', 403);
    }
    await next();
  };
}
