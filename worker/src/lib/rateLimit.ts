// Rate Limiting Middleware for Cloudflare Workers
// Uses KV namespace for distributed rate limiting

import type { KVNamespace } from '@cloudflare/workers-types';
import type { Context, MiddlewareHandler } from 'hono';

// Rate limit configuration
const RATE_LIMITS = {
  anonymous: { requests: 100, windowSeconds: 60 },
  authenticated: { requests: 1000, windowSeconds: 60 },
  leadSubmission: { requests: 10, windowSeconds: 3600 }, // Anti-spam: 10 leads/hour per IP
} as const;

// Lead submission paths that need special rate limiting
const LEAD_SUBMISSION_PATHS = ['/leads'];

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfter?: number;
}

/**
 * Get client identifier from request (IP + User-Agent hash)
 */
function getClientKey(request: Request): string {
  const cf = request.cf as { ip?: string } | undefined;
  const ip = cf?.ip ?? 'unknown';
  const ua = request.headers.get('User-Agent') ?? 'unknown';
  
  // Create a hash of IP + UA for the key
  const encoder = new TextEncoder();
  const data = encoder.encode(`${ip}:${ua}`);
  return Array.from(new Uint8Array(data))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Get IP-only key for lead submission rate limiting
 */
function getIpKey(request: Request): string {
  const cf = request.cf as { ip?: string } | undefined;
  const ip = cf?.ip ?? 'unknown';
  return `ip:${ip}`;
}

/**
 * Check if request appears to be authenticated (has valid JWT)
 */
function isAuthenticated(request: Request): boolean {
  const authHeader = request.headers.get('Authorization');
  return authHeader !== null && authHeader.startsWith('Bearer ');
}

/**
 * Check rate limit against KV store
 */
async function checkRateLimit(
  kv: KVNamespace,
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  
  // Get current count
  const stored = await kv.get(key, 'json') as { count: number; resetAt: number } | null;
  
  if (!stored || stored.resetAt < now) {
    // New window - start fresh
    const resetAt = now + windowMs;
    await kv.put(key, JSON.stringify({ count: 1, resetAt }), { expirationTtl: windowSeconds + 60 });
    return {
      allowed: true,
      remaining: limit - 1,
      resetAt,
    };
  }
  
  if (stored.count >= limit) {
    // Rate limited
    const retryAfter = Math.ceil((stored.resetAt - now) / 1000);
    return {
      allowed: false,
      remaining: 0,
      resetAt: stored.resetAt,
      retryAfter,
    };
  }
  
  // Increment count
  stored.count += 1;
  await kv.put(key, JSON.stringify(stored), { expirationTtl: windowSeconds + 60 });
  
  return {
    allowed: true,
    remaining: limit - stored.count,
    resetAt: stored.resetAt,
  };
}

/**
 * Create rate limiting middleware for Hono
 */
export function rateLimitMiddleware(): MiddlewareHandler {
  return async (c: Context, next: () => Promise<void>) => {
    const kv = c.env.RATE_LIMIT as KVNamespace | undefined;
    if (!kv) {
      // If KV not configured, allow request (fail open for dev)
      await next();
      return;
    }
    
    const path = c.req.path;
    const method = c.req.method;
    
    // Skip rate limiting for health check
    if (path === '/health') {
      await next();
      return;
    }
    
    // Skip rate limiting for OPTIONS requests (CORS preflight)
    if (method === 'OPTIONS') {
      await next();
      return;
    }
    
    const isAuth = isAuthenticated(c.req.raw);
    const clientKey = getClientKey(c.req.raw);
    const ipKey = getIpKey(c.req.raw);
    
    // Check lead submission rate limit (anti-spam) - only for POST requests
    if (method === 'POST' && LEAD_SUBMISSION_PATHS.some(p => path.startsWith(p))) {
      const result = await checkRateLimit(
        kv,
        `lead:${ipKey}`,
        RATE_LIMITS.leadSubmission.requests,
        RATE_LIMITS.leadSubmission.windowSeconds
      );
      
      if (!result.allowed) {
        c.res = new Response(JSON.stringify({
          error: 'Too Many Requests',
          code: 'RATE_LIMITED',
          message: 'Rate limit exceeded. Please try again later.',
          retry_after: result.retryAfter,
        }), {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': String(result.retryAfter ?? 3600),
            'X-RateLimit-Limit': String(RATE_LIMITS.leadSubmission.requests),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(Math.floor(result.resetAt / 1000)),
          },
        });
        return;
      }
    }
    
    // Check general rate limit based on auth status
    const limit = isAuth ? RATE_LIMITS.authenticated : RATE_LIMITS.anonymous;
    const prefix = isAuth ? 'auth' : 'anon';
    
    const result = await checkRateLimit(kv, `${prefix}:${clientKey}`, limit.requests, limit.windowSeconds);
    
    // Set rate limit headers
    c.res.headers.set('X-RateLimit-Limit', String(limit.requests));
    c.res.headers.set('X-RateLimit-Remaining', String(result.remaining));
    c.res.headers.set('X-RateLimit-Reset', String(Math.floor(result.resetAt / 1000)));
    
    if (!result.allowed) {
      c.res.headers.set('Retry-After', String(result.retryAfter ?? limit.windowSeconds));
      c.res = new Response(JSON.stringify({
        error: 'Too Many Requests',
        code: 'RATE_LIMITED',
        message: 'Rate limit exceeded. Please try again later.',
        retry_after: result.retryAfter,
      }), {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(result.retryAfter ?? limit.windowSeconds),
          'X-RateLimit-Limit': String(limit.requests),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(Math.floor(result.resetAt / 1000)),
        },
      });
      return;
    }
    
    await next();
  };
}
