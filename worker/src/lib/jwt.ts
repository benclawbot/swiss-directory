// JWT RS256 signing utilities using Web Crypto API
// Private key stored as AUTH_JWT_PRIVATE_KEY env var (base64-encoded JWK)
// Public JWKS served at /api/auth/.well-known/jwks.json

import type { JWTPayload } from '../types/auth';

const JWT_EXPIRY_SEC = 7 * 24 * 60 * 60; // 7 days

interface JWK {
  kty: string;
  n: string;
  e: string;
  alg: string;
  use?: string;
  kid?: string;
}

let _privateKey: CryptoKey | null = null;
let _publicJWK: JWK | null = null;
let _kid = 'swiss-directory-1';

export async function getSigningKey(privateKeyBase64?: string): Promise<CryptoKey> {
  if (_privateKey) return _privateKey;

  let jwk: JWK;

  if (privateKeyBase64) {
    // Load from provided base64-encoded JWK
    const jsonStr = atob(privateKeyBase64);
    jwk = JSON.parse(jsonStr) as JWK;
  } else {
    // Try from global cache (set by initJWT)
    const cached = (globalThis as Record<string, unknown>)['__jwt_private_key__'] as JWK | undefined;
    if (!cached) {
      throw new Error('JWT private key not initialized. Call initJWT(privateKeyBase64) first.');
    }
    jwk = cached;
  }

  jwk.kid = _kid;
  jwk.alg = 'RS256';
  jwk.use = 'sig';

  _publicJWK = { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', use: 'sig', kid: _kid };

  _privateKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  (globalThis as Record<string, unknown>)['__jwt_private_key__'] = jwk;

  return _privateKey;
}

export function getPublicJWK(): JWK | null {
  return _publicJWK;
}

export function getKid(): string {
  return _kid;
}

/**
 * Initialize JWT key pair from a base64-encoded JWK private key.
 * Call once at worker startup or on first auth request.
 */
export async function initJWT(privateKeyBase64: string, kid: string = 'swiss-directory-1'): Promise<void> {
  _kid = kid;
  await getSigningKey(privateKeyBase64);
  console.log('[JWT] Keys loaded successfully');
}

function base64UrlEncode(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let result = '';
  for (let i = 0; i < bytes.length; i++) {
    result += chars[bytes[i] >> 2];
    result += chars[(bytes[i] & 3) << 4];
  }
  return result.replace(/=+$/, '');
}

async function base64UrlDecode(str: string): Promise<Uint8Array> {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const binary = atob(s);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Sign a JWT with RS256. Returns base64url-encoded token.
 * Lazily initializes from env if key not yet loaded.
 */
export async function signJWT(
  payload: Omit<JWTPayload, 'iat' | 'exp'>,
  privateKeyBase64?: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  const fullPayload: JWTPayload = {
    ...payload,
    iat: now,
    exp: now + JWT_EXPIRY_SEC,
  };

  const header = { alg: 'RS256', typ: 'JWT', kid: _kid };
  const headerB64 = base64UrlEncode(new Uint8Array(JSON.stringify(header).split('').map(c => c.charCodeAt(0))));
  const payloadB64 = base64UrlEncode(new Uint8Array(JSON.stringify(fullPayload).split('').map(c => c.charCodeAt(0))));

  const signingInput = `${headerB64}.${payloadB64}`;
  const signingInputBytes = new TextEncoder().encode(signingInput);

  const key = await getSigningKey(privateKeyBase64);
  const signatureBytes = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    signingInputBytes
  );

  const signatureB64 = base64UrlEncode(new Uint8Array(signatureBytes));

  return `${signingInput}.${signatureB64}`;
}

/**
 * Verify a JWT with RS256. Returns payload if valid, throws if invalid.
 */
export async function verifyJWT(token: string, publicJWK: JWK): Promise<JWTPayload> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid JWT format');

  const [headerB64, payloadB64, signatureB64] = parts;

  const payloadBytes = await base64UrlDecode(payloadB64);
  const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as JWTPayload;

  if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
    throw new Error('Token expired');
  }

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    publicJWK,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signedContent = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = await base64UrlDecode(signatureB64);

  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    publicKey,
    signatureBytes.buffer as ArrayBuffer,
    signedContent
  );

  if (!valid) throw new Error('Signature verification failed');

  return payload;
}
