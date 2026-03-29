// Swiss Directory — Hono.js Worker API Entry Point
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import type { Bindings } from './lib/db';
import { rateLimitMiddleware } from './lib/rateLimit';
import { initJWT, getPublicJWK } from './lib/jwt';

import listingsRoute from './routes/listings';
import listingRoute from './routes/listing';
import searchRoute from './routes/search';
import reviewsRoute from './routes/reviews';
import leadsRoute from './routes/leads';
import authRoute from './routes/auth';
import accountRoute from './routes/account';
import uploadRoute from './routes/upload';
import stripeRoute from './routes/stripe';
import { jwtAuth } from './middleware/auth';

// ---------------------------------------------------------------------------
// App & Bindings
// ---------------------------------------------------------------------------
const app = new Hono<{ Bindings: Bindings }>();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Structured application error with machine-readable code.
 * The onError handler serialises it to { error: { code, message } }.
 */
export class AppError extends HTTPException {
  constructor(status: number, code: string, message: string) {
    const body = JSON.stringify({ error: { code, message } });
    super(status as 400, {
      message,
      res: new Response(body, {
        status: status as 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    });
    this.name = 'AppError';
  }
}

// JWKS endpoint — serve public key for token verification
app.get('/api/auth/.well-known/jwks.json', (c) => {
  try {
    const jwk = getPublicJWK();
    return c.json({ keys: [jwk] });
  } catch {
    return c.json({ keys: [] }, 200);
  }
});

// Rate limiting — applied to ALL routes
app.use('*', rateLimitMiddleware());

// ---------------------------------------------------------------------------
// Request ID tracing — sd-api-3
// Generates a UUID per request and sends it back via X-Request-ID header.
// Stored in a WeakMap keyed by ExecutionContext so it survives across
// awaits without polluting the Bindings type.
// ---------------------------------------------------------------------------
const requestIdMap = new WeakMap<object, string>();

app.use('*', async (c, next) => {
  const reqId = (c.req.header('X-Request-ID') as string) || crypto.randomUUID();
  // Store against the execution context (survives await across the request)
  requestIdMap.set(c.executionCtx, reqId);
  await next();
  c.res.headers.set('X-Request-ID', reqId);
});

/** Read the request ID for the current request (used in error/404 handlers) */
const getRequestId = (c: Context): string => {
  const reqId = requestIdMap.get(c.executionCtx);
  return reqId || 'unknown';
};

// ---------------------------------------------------------------------------
// CORS whitelist — sd-api-3
// Reads allowed origins from CORS_ALLOWED_ORIGINS env var (comma-separated).
// Falls back to no CORS headers if the var is absent or empty.
// ---------------------------------------------------------------------------
app.use('*', async (c, next) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawOrigins = (c.env as Record<string, unknown>).CORS_ALLOWED_ORIGINS as string | undefined;
  const allowedOrigins = (rawOrigins || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (allowedOrigins.length > 0) {
    const origin = c.req.header('Origin');
    if (origin && allowedOrigins.includes(origin)) {
      await next();
      c.res.headers.set('Access-Control-Allow-Origin', origin);
      c.res.headers.set('Vary', 'Origin');
    } else {
      await next();
    }
  } else {
    await next();
  }
});

// Security headers
app.use('*', async (c, next) => {
  await next();
  c.res.headers.set(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload'
  );
  c.res.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://api.swisstrades.ch https://auth.swisstrades.ch; frame-ancestors 'none'"
  );
  c.res.headers.set('X-Content-Type-Options', 'nosniff');
  c.res.headers.set('X-Frame-Options', 'DENY');
  c.res.headers.set('X-XSS-Protection', '1; mode=block');
  c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.res.headers.set('Cache-Control', 'no-store');
});

// ---------------------------------------------------------------------------
// Health check endpoint — sd-api-3
// Returns 200 with { status: "ok", timestamp, version }
// ---------------------------------------------------------------------------
app.get('/health', (c) => {
  return c.json({
    status: 'ok',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// Mount routes
app.route('/listings', listingsRoute);
app.route('/listings', listingRoute);    // /listings/:id (GET, PUT, DELETE)
app.route('/listings/search', searchRoute);
app.route('/reviews', reviewsRoute);
app.route('/leads', leadsRoute);          // internal: GET /leads (protected), POST /leads (consent-bearing)
app.route('/api/leads', leadsRoute);      // POST /api/leads (consent-bearing, no auth)
app.route('/reviews', reviewsRoute);      // GET/POST /reviews + PUT /reviews/:id/response
app.route('/api/auth', authRoute);
app.route('/api/account', accountRoute);
app.route('/api/stripe/webhook', stripeRoute);  // Stripe webhook — sd-sec-fix-5
app.route('/api/upload', uploadRoute);    // POST /api/upload/url + GET /api/upload/presigned-get

// ---------------------------------------------------------------------------
// 404 handler — structured JSON response
// ---------------------------------------------------------------------------
app.notFound((c) => {
  return c.json(
    { error: { code: 'NOT_FOUND', message: 'Resource not found' } },
    404
  );
});

// ---------------------------------------------------------------------------
// Error handler — sd-api-3: all errors become structured JSON
// Never returns raw text or HTML. Logs include the request ID.
// ---------------------------------------------------------------------------
app.onError((err, c) => {
  const requestId = getRequestId(c);

  // AppError — body is already structured JSON
  if (err instanceof AppError) {
    console.error(`[${requestId}] AppError ${err.status}:`, err.message);
    if (err.res) {
      const clone = err.res.clone();
      clone.headers.set('X-Request-ID', requestId);
      return clone;
    }
  }

  // Hono HTTPException
  if (err instanceof HTTPException) {
    console.error(`[${requestId}] HTTPException ${err.status}:`, err.message);
    return c.json(
      { error: { code: 'HTTP_ERROR', message: err.message } },
      err.status
    );
  }

  // Unexpected error — never expose internal details
  console.error(`[${requestId}] Unhandled error:`, err);
  return c.json(
    { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
    500
  );
});

// ---------------------------------------------------------------------------
// Graceful shutdown handler — sd-api-3
// Cleans up trusted-proxy state when the Worker terminates.
// The Cloudflare runtime calls this export before evicting the isolate.
// ---------------------------------------------------------------------------
export const shutdown = async (): Promise<void> => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).setTrustedProxyAddress?.(undefined);
    console.log('Worker shutdown: trusted proxy address cleaned up');
  } catch (err) {
    console.error('Worker shutdown cleanup error:', err);
  }
};

export default app;
