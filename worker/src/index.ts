// Swiss Directory — Hono.js Worker API Entry Point
import { Hono } from 'hono';
import { cors } from 'hono/cors';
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

const app = new Hono<{ Bindings: Bindings }>();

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

// CORS — explicit allow-list (not wildcard)
app.use('*', cors({
  origin: [
    'https://swisstrades.ch',
    'https://www.swisstrades.ch',
    'https://staging.swisstrades.ch',
  ],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['X-Request-ID', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  credentials: true,
}));

// Security headers
app.use('*', async (_c, next) => {
  await next();
  // Strict-Transport-Security — enforce HTTPS
  _c.res.headers.set(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload'
  );
  // Content-Security-Policy
  _c.res.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://api.swisstrades.ch https://auth.swisstrades.ch; frame-ancestors 'none'"
  );
  // Existing headers
  _c.res.headers.set('X-Content-Type-Options', 'nosniff');
  _c.res.headers.set('X-Frame-Options', 'DENY');
  _c.res.headers.set('X-XSS-Protection', '1; mode=block');
  _c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  _c.res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // Cache control for sensitive responses
  _c.res.headers.set('Cache-Control', 'no-store');
});

// Health check
app.get('/health', (c) => {
  return c.json({
    status: 'healthy',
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

// 404 handler
app.notFound((c) => {
  return c.json({ error: 'Not found', code: 'NOT_FOUND' }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error('Worker error:', err);
  return c.json({ error: 'Internal server error', code: 'INTERNAL_ERROR' }, 500);
});

export default app;
