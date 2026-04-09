/**
 * Logs Route — POST /api/logs
 * Accepts structured error/client-side logs and writes them to R2.
 *
 * Intended for:
 * - Client-side errors captured by the frontend
 * - Structured error reports from external services
 */

import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import { writeErrorLog, extractRequestMetadata } from '../lib/errorLogger';

const logs = new Hono<{ Bindings: Bindings }>();

// POST /api/logs — write a log entry to R2
logs.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== 'object') {
    return c.json({ error: 'Invalid JSON body', code: 'BAD_REQUEST' }, 400);
  }

  const { requestId, errorCode, message } = body as {
    requestId?: string;
    errorCode?: string;
    message?: string;
  };

  if (!errorCode) {
    return c.json({ error: 'errorCode is required', code: 'BAD_REQUEST' }, 400);
  }

  const meta = extractRequestMetadata(c.req.raw);
  const entry = {
    requestId: requestId ?? meta.requestId,
    errorCode,
    timestamp: new Date().toISOString(),
    userAgent: meta.userAgent,
    method: c.req.method,
    path: new URL(c.req.url).pathname,
    ip: meta.ip,
    country: meta.country,
    cfRay: meta.cfRay,
    message: message ?? undefined,
  };

  // Use LOGGING bucket if available, fall back to IMAGES bucket
  const logsBucket = (c.env as Bindings).LOGGING ?? c.env.IMAGES;

  if (logsBucket) {
    await writeErrorLog(logsBucket, entry);
  } else {
    console.warn('No LOGGING or IMAGES R2 bucket configured — error log dropped');
  }

  return c.json({ success: true }, 202);
});

export default logs;
