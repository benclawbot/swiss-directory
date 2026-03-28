// Auth routes — login, register, password reset + session management
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import { jsonResponse, errorResponse, uuid, nowISO } from '../lib/db';
import { jwtAuth } from '../middleware/auth';
import type { JWTPayload } from '../types/auth';
import { signJWT, initJWT } from '../lib/jwt';

// Lazy JWT init — initialized on first auth request
let _jwtInitialized = false;
let _jwtInitError: string | null = null;
async function ensureJWT(c: { env: Bindings }): Promise<void> {
  if (_jwtInitialized) {
    if (_jwtInitError) throw new Error(_jwtInitError);
    return;
  }
  const env = c.env as Bindings & Record<string, string | undefined>;
  const privateKey = env['AUTH_JWT_PRIVATE_KEY'];
  if (!privateKey) {
    _jwtInitError = 'AUTH_JWT_PRIVATE_KEY is not configured on this worker.';
    throw new Error(_jwtInitError);
  }
  try {
    await initJWT(privateKey);
  } catch (err) {
    _jwtInitError = err instanceof Error ? err.message : String(err);
    console.error('[JWT] Init failed:', _jwtInitError);
    throw new Error('[JWT] Init failed: ' + _jwtInitError);
  }
  _jwtInitialized = true;
}

// DEBUG: test JWT signing without touching DB
app.post('/test-jwt', async (c) => {
  try {
    await ensureJWT(c);
    const token = await signJWT({ sub: 'test-user', email: 'test@example.com', role: 'user' });
    return jsonResponse({ ok: true, token });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[DEBUG test-jwt]', msg);
    return jsonResponse({ ok: false, error: msg }, 500);
  }
});

const app = new Hono<{ Bindings: Bindings }>();

// ---------------------------------------------------------------------------
// POST /api/auth/register — create account
// ---------------------------------------------------------------------------
app.post('/register', async (c) => {
  const { DB } = c.env;
  await ensureJWT(c);

  const body = await c.req.json<{ email: string; password: string }>();

  // Validate email
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!body.email || !emailRegex.test(body.email)) {
    return errorResponse('Invalid email format', 'VALIDATION_ERROR', 400);
  }
  const email = body.email.toLowerCase().trim();

  // Validate password strength
  const pw = body.password ?? '';
  if (
    pw.length < 8 ||
    !/[A-Z]/.test(pw) ||
    !/[a-z]/.test(pw) ||
    !/[0-9]/.test(pw)
  ) {
    return errorResponse(
      'Password must be at least 8 characters with uppercase, lowercase, and number',
      'VALIDATION_ERROR',
      400
    );
  }

  // Check email not already taken
  const existing = await DB
    .prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();

  if (existing) {
    return errorResponse('Email already registered', 'EMAIL_EXISTS', 409);
  }

  // Hash password — NOTE: PBKDF2 here is a stand-in.
  // In production use @node-rs/bcrypt or call a bcrypt Worker.
  const passwordHash = await hashBcrypt(pw);

  // Create user
  const userId = uuid();
  const createdAt = nowISO();

  await DB
    .prepare(`
      INSERT INTO users (id, email, password_hash, role, tier, lang, verified, created_at, updated_at)
      VALUES (?, ?, ?, 'user', 'free', 'de', 0, ?, ?)
    `)
    .bind(userId, email, passwordHash, createdAt, createdAt)
    .run();

  // Issue JWT
  const token = await signJWT({
    sub: userId,
    email,
    role: 'user',
  });

  // Store session
  const sessionId = uuid();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 days
  await DB
    .prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(sessionId, userId, expiresAt, nowISO())
    .run();

  return jsonResponse({ token, user: { id: userId, email, role: 'user' } }, 201);
});

// ---------------------------------------------------------------------------
// POST /api/auth/login — authenticate
// ---------------------------------------------------------------------------
app.post('/login', async (c) => {
  const { DB } = c.env;
  await ensureJWT(c);

  const body = await c.req.json<{ email: string; password: string }>();

  if (!body.email || !body.password) {
    return errorResponse('Email and password are required', 'VALIDATION_ERROR', 400);
  }
  const email = body.email.toLowerCase().trim();

  // Find user
  const user = await DB
    .prepare('SELECT id, email, role, password_hash FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; email: string; role: string; password_hash: string | null }>();

  if (!user) {
    return errorResponse('Invalid credentials', 'INVALID_CREDENTIALS', 401);
  }

  // Verify password
  if (!user.password_hash) {
    return errorResponse('Invalid credentials', 'INVALID_CREDENTIALS', 401);
  }

  const valid = await verifyBcrypt(body.password, user.password_hash);
  if (!valid) {
    return errorResponse('Invalid credentials', 'INVALID_CREDENTIALS', 401);
  }

  // Issue JWT
  const token = await signJWT({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  // Store session
  const sessionId = uuid();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 days
  await DB
    .prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(sessionId, user.id, expiresAt, nowISO())
    .run();

  return jsonResponse({ token, user: { id: user.id, email: user.email, role: user.role } });
});

// ---------------------------------------------------------------------------
// POST /api/auth/password-reset — initiate reset
// ---------------------------------------------------------------------------
app.post('/password-reset', async (c) => {
  const { DB } = c.env;
  const body = await c.req.json<{ email: string }>();

  if (!body.email) {
    return errorResponse('Email is required', 'VALIDATION_ERROR', 400);
  }

  // Always return 200 even if email not found (don't leak account existence)
  const user = await DB
    .prepare('SELECT id, email FROM users WHERE email = ?')
    .bind(body.email.toLowerCase().trim())
    .first<{ id: string; email: string }>();

  if (!user) {
    return jsonResponse({ message: 'If that email exists, a reset link has been sent' }, 200);
  }

  // Generate secure reset token (64 bytes total)
  const resetToken = uuid() + uuid();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour

  await DB
    .prepare(`
      INSERT INTO password_resets (id, user_id, token, expires_at, used_at, created_at)
      VALUES (?, ?, ?, ?, NULL, ?)
    `)
    .bind(uuid(), user.id, resetToken, expiresAt, nowISO())
    .run();

  // In production: send email via Resend/Postmark/etc.
  console.log(`[PASSWORD RESET] for ${user.email}: ${resetToken}`);

  return jsonResponse({ message: 'If that email exists, a reset link has been sent' }, 200);
});

// ---------------------------------------------------------------------------
// POST /api/auth/password-reset/confirm — confirm reset with new password
// ---------------------------------------------------------------------------
app.post('/password-reset/confirm', async (c) => {
  const { DB } = c.env;
  const body = await c.req.json<{ token: string; new_password: string }>();

  if (!body.token || !body.new_password) {
    return errorResponse('Token and new_password are required', 'VALIDATION_ERROR', 400);
  }

  // Password strength check per security.md
  const pw = body.new_password;
  if (
    pw.length < 8 ||
    !/[A-Z]/.test(pw) ||
    !/[a-z]/.test(pw) ||
    !/[0-9]/.test(pw)
  ) {
    return errorResponse(
      'Password must be at least 8 characters with uppercase, lowercase, and number',
      'VALIDATION_ERROR',
      400
    );
  }

  const reset = await DB
    .prepare(`
      SELECT * FROM password_resets
      WHERE token = ? AND used_at IS NULL AND expires_at > ?
    `)
    .bind(body.token, nowISO())
    .first<{ user_id: string; id: string }>();

  if (!reset) {
    return errorResponse('Invalid or expired reset token', 'INVALID_TOKEN', 400);
  }

  // Hash new password — NOTE: PBKDF2 stand-in, replace with bcrypt in production
  const passwordHash = await hashBcrypt(pw);

  await DB
    .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(passwordHash, nowISO(), reset.user_id)
    .run();

  // Mark token as used
  await DB
    .prepare('UPDATE password_resets SET used_at = ? WHERE id = ?')
    .bind(nowISO(), reset.id)
    .run();

  // Invalidate all existing sessions for this user
  await DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(reset.user_id).run();

  return jsonResponse({ message: 'Password has been reset successfully' }, 200);
});

// ---------------------------------------------------------------------------
// GET /api/auth/me — get current authenticated user
// ---------------------------------------------------------------------------
app.get('/me', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const user = c.get('user') as JWTPayload;

  const dbUser = await DB
    .prepare('SELECT id, email, role, created_at FROM users WHERE id = ?')
    .bind(user.sub)
    .first<{ id: string; email: string; role: string; created_at: string }>();

  if (!dbUser) {
    return errorResponse('User not found', 'NOT_FOUND', 404);
  }

  return jsonResponse(dbUser);
});

// ---------------------------------------------------------------------------
// POST /api/auth/logout — invalidate all sessions
// ---------------------------------------------------------------------------
app.post('/logout', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const user = c.get('user') as JWTPayload;

  await DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.sub).run();
  return jsonResponse({ message: 'Logged out successfully' });
});

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

async function hashBcrypt(password: string): Promise<string> {
  // NOTE: In production, use @node-rs/bcrypt or call a dedicated bcrypt Worker.
  // PBKDF2 here is a stand-in. Replace with proper bcrypt.
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: encoder.encode('swisstrades-salt-v1'),
      iterations: 100000,
    },
    keyMaterial,
    256
  );
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return `$2b$10$${hash}`;
}

async function verifyBcrypt(password: string, hash: string): Promise<boolean> {
  // For PBKDF2 stand-in hashes (format: $2b$10$<base64>)
  if (hash.startsWith('$2b$10$')) {
    const encoded = hash.slice(7);
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: encoder.encode('swisstrades-salt-v1'),
        iterations: 100000,
      },
      keyMaterial,
      256
    );
    const computed = btoa(String.fromCharCode(...new Uint8Array(bits)));
    return computed === encoded;
  }
  return false;
}

export default app;
