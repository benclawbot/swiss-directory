// JWT RS256 signing utilities using Web Crypto API
// Private key stored as AUTH_JWT_PRIVATE_KEY env var:
//   - base64-encoded JWK (recommended): {"kty":"RSA","n":"...","e":"...","d":"...","p":"...","q":"...","dp":"...","dq":"...","qi":"..."}
//   - base64-encoded PEM private key (legacy, for keys generated with openssl)
// Public JWKS served at /api/auth/.well-known/jwks.json

import type { JWTPayload } from '../types/auth';

const JWT_EXPIRY_SEC = 7 * 24 * 60 * 60; // 7 days

interface JWK {
  kty: string;
  n: string;
  e: string;
  alg?: string;
  use?: string;
  kid?: string;
  // RSA private key components (all base64url-encoded)
  d?: string;
  p?: string;
  q?: string;
  dp?: string;
  dq?: string;
  qi?: string;
}

let _privateKey: CryptoKey | null = null;
let _publicJWK: JWK | null = null;
let _kid = 'swiss-directory-1';

/**
 * Convert a base64url string to a Uint8Array.
 */
function base64UrlToBytes(str: string): Uint8Array {
  // PEM keys use standard base64; JWK uses base64url
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const binary = atob(s);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Parse a DER-encoded SPKI/RSA public key and extract n (modulus) and e (exponent)
 * to build a JWK. This is needed because Workers' Web Crypto cannot export a raw JWK.
 */
function derToRSAPublicJWK(der: Uint8Array, kid: string): JWK {
  // DER structure: SEQUENCE { algorithm SEQUENCE { OID rsaEncryption NULL } BIT STRING { SEQUENCE { n INTEGER, e INTEGER } } }
  // Skip past SEQUENCE header (1 byte), then algorithm SEQUENCE, then BIT STRING header
  let offset = 0;

  // Top-level SEQUENCE
  const seqLen = der[offset + 1];
  offset += 2 + (seqLen >= 128 ? seqLen - 128 + 1 : 0);

  // Algorithm SEQUENCE: skip OID (rsaEncryption = 1.2.840.113549.1.1.1) + NULL
  const algoSeqLen = der[offset + 1];
  offset += 2 + (algoSeqLen >= 128 ? algoSeqLen - 128 + 1 : 0);

  // BIT STRING header (contains the actual RSA public key as a SEQUENCE)
  const bitStringLen = der[offset + 1];
  offset += 2 + (bitStringLen >= 128 ? bitStringLen - 128 + 1 : 0);
  // BIT STRING has a leading zero byte we need to skip
  offset += 1;

  // Inner SEQUENCE: modulus (n) and exponent (e)
  const innerSeqLen = der[offset + 1];
  offset += 2 + (innerSeqLen >= 128 ? innerSeqLen - 128 + 1 : 0);

  // n (modulus) — INTEGER with length byte
  const nLen = der[offset + 1];
  const nOffset = offset + 2 + (nLen >= 128 ? nLen - 128 + 1 : 0);
  const nBytes = der.slice(nOffset, nOffset + nLen);
  // Strip leading zero if present (for positive numbers that have high bit set)
  const nClean = nBytes[0] === 0 ? nBytes.slice(1) : nBytes;

  offset = nOffset + nLen;

  // e (exponent) — INTEGER
  const eLen = der[offset + 1];
  const eOffset = offset + 2 + (eLen >= 128 ? eLen - 128 + 1 : 0);
  const eBytes = der.slice(eOffset, eOffset + eLen);

  return {
    kty: 'RSA',
    n: bytesToBase64Url(nClean),
    e: bytesToBase64Url(eBytes),
    alg: 'RS256',
    use: 'sig',
    kid,
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let result = '';
  for (let i = 0; i < bytes.length; i++) {
    result += chars[bytes[i] >> 2];
    result += chars[(bytes[i] & 3) << 4];
  }
  return result.replace(/=+$/, '');
}

/**
 * Detect whether the secret is a PEM or JWK and import it accordingly.
 * Supports:
 *   - JWK: base64url-encoded JSON object with RSA components
 *   - PEM: base64-encoded PEM private key (from openssl genrsa)
 */
async function importPrivateKey(privateKeyBase64: string): Promise<CryptoKey> {
  const decoded = atob(privateKeyBase64);
  const pemHeaders = '-----BEGIN';

  if (decoded.startsWith(pemHeaders)) {
    // Legacy PEM format: extract DER binary from PEM
    console.log('[JWT] PEM format detected, converting to PKCS8...');
    const pemText = decoded;
    const b64Content = pemText
      .replace(/-----BEGIN[^\n]+\n/, '')
      .replace(/\n-----END[^\n]+/, '')
      .replace(/\s/g, '');
    const derBytes = base64UrlToBytes(b64Content);

    const privateKey = await crypto.subtle.importKey(
      'pkcs8',
      derBytes.buffer as ArrayBuffer,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    );

    // Export public key from the PEM key so JWKS endpoint works
    try {
      const publicKey = await crypto.subtle.exportKey('spki', privateKey);
      _publicJWK = derToRSAPublicJWK(new Uint8Array(publicKey), _kid);
      console.log('[JWT] Public JWK derived from PEM for JWKS');
    } catch (err) {
      console.warn('[JWT] Could not derive public JWK from PEM:', err);
    }

    return privateKey;
  }

  // JWK format (recommended): parse JSON and import
  const jwk = JSON.parse(decoded) as JWK;

  if (!jwk.n || !jwk.e) {
    throw new Error('JWK must contain RSA modulus (n) and exponent (e)');
  }

  _publicJWK = {
    kty: jwk.kty,
    n: jwk.n,
    e: jwk.e,
    alg: 'RS256',
    use: 'sig',
    kid: _kid,
  };

  // For JWK private key import, we need all CRT components OR just the priviate key object
  return crypto.subtle.importKey(
    'jwk',
    {
      kty: jwk.kty,
      n: jwk.n,
      e: jwk.e,
      d: jwk.d,
      p: jwk.p,
      q: jwk.q,
      dp: jwk.dp,
      dq: jwk.dq,
      qi: jwk.qi,
      alg: 'RS256',
      use: 'sig',
      kid: _kid,
    },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

export async function getSigningKey(privateKeyBase64?: string): Promise<CryptoKey> {
  if (_privateKey) return _privateKey;

  if (!privateKeyBase64) {
    // Try from global cache (set by initJWT)
    const cached = (globalThis as Record<string, unknown>)['__jwt_private_key__'] as string | undefined;
    if (!cached) {
      throw new Error('JWT private key not initialized. AUTH_JWT_PRIVATE_KEY secret is not set or invalid.');
    }
    privateKeyBase64 = cached;
  }

  _privateKey = await importPrivateKey(privateKeyBase64);

  (globalThis as Record<string, unknown>)['__jwt_private_key__'] = privateKeyBase64;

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
