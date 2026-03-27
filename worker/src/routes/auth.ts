// Auth routes — password reset + session management
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import { jsonResponse, errorResponse, uuid, nowISO } from '../lib/db';
import { jwtAuth } from '../middleware/auth';
import type { JWTPayload } from '../types/auth';

const app = new Hono<{ Bindings: Bindings }>();

// POST /api/auth/password-reset — initiate reset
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
      INSERT INTO password_resets (user_id, token, expires_at, used_at)
      VALUES (?, ?, ?, NULL)
    `)
    .bind(user.id, resetToken, expiresAt)
    .run();

  // In production: send email via Resend/Postmark/etc.
  // Replace with actual email provider call
  console.log(`[PASSWORD RESET] for ${user.email}: ${resetToken}`);

  return jsonResponse({ message: 'If that email exists, a reset link has been sent' }, 200);
});

// POST /api/auth/password-reset/confirm — confirm reset with new password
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

  // Hash new password (use bcrypt in production; bcryptjs or @node-rs/bcrypt)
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

// GET /api/auth/me — get current authenticated user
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

// POST /api/auth/logout — invalidate all sessions
app.post('/logout', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const user = c.get('user') as JWTPayload;

  await DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.sub).run();
  return jsonResponse({ message: 'Logged out successfully' });
});

// --- Utilities ---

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

export default app;
