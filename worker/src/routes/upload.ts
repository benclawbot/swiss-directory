// Upload routes — R2 presigned URL generation
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import { jsonResponse, errorResponse } from '../lib/db';
import { jwtAuth } from '../middleware/auth';
import type { JWTPayload } from '../types/auth';

// R2 bucket with presigned URL methods (may not be in @cloudflare/workers-types yet)
interface R2WithPresigned {
  createPresignedPutUrl(
    key: string,
    opts?: { expirationTime?: number; customMetadata?: Record<string, string> }
  ): Promise<string>;
  createPresignedGetUrl(key: string, opts?: { expirationTime?: number }): Promise<string>;
}

const app = new Hono<{ Bindings: Bindings }>();

// Allowed MIME types for photo uploads
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// POST /api/upload/url — generate a presigned PUT URL for R2
app.post('/url', jwtAuth(), async (c) => {
  const { DB, IMAGES } = c.env;
  const user = c.get('user') as JWTPayload;
  const body = await c.req.json<{
    filename: string;
    content_type: string;
    listing_id?: string;
  }>();

  if (!body.filename || !body.content_type) {
    return errorResponse('filename and content_type are required', 'VALIDATION_ERROR', 400);
  }

  if (!ALLOWED_TYPES.includes(body.content_type)) {
    return errorResponse(
      `Invalid content type. Allowed: ${ALLOWED_TYPES.join(', ')}`,
      'VALIDATION_ERROR',
      400
    );
  }

  // Optional: verify user owns the listing if listing_id provided
  if (body.listing_id) {
    const listing = await DB
    .prepare("SELECT id, owner_id FROM listings WHERE id = ? AND status = 'active'")
      .bind(body.listing_id)
      .first<{ id: string; owner_id: string | null }>();

    if (!listing) {
      return errorResponse('Listing not found', 'NOT_FOUND', 404);
    }
    if (listing.owner_id !== user.sub && user.role !== 'admin') {
      return errorResponse('Not authorized to upload for this listing', 'FORBIDDEN', 403);
    }
  }

  if (!IMAGES) {
    return errorResponse('R2 bucket not configured', 'INTERNAL_ERROR', 500);
  }

  // Generate a unique R2 key
  const ext = body.filename.split('.').pop() ?? 'jpg';
  const key = `listings/${body.listing_id ?? user.sub}/${Date.now()}-${crypto.randomUUID()}.${ext}`;

  // Generate presigned PUT URL (5-minute TTL)
  const r2 = IMAGES as unknown as R2WithPresigned;
  const url = await r2.createPresignedPutUrl(key, {
    expirationTime: 5 * 60 * 1000,
    customMetadata: {
      'uploaded-by': user.sub,
      'original-filename': body.filename,
      'content-type': body.content_type,
    },
  });

  return jsonResponse({ upload_url: url, key, expires_in_seconds: 300 });
});

// GET /api/upload/presigned-get?key= — generate a presigned GET URL (for serving images)
app.get('/presigned-get', async (c) => {
  const { IMAGES } = c.env;
  const { key } = c.req.query();

  if (!key) {
    return errorResponse('key query parameter is required', 'VALIDATION_ERROR', 400);
  }

  // Security: only allow access to keys under the listings/ prefix
  if (!key.startsWith('listings/')) {
    return errorResponse('Access denied', 'FORBIDDEN', 403);
  }

  if (!IMAGES) {
    return errorResponse('R2 bucket not configured', 'INTERNAL_ERROR', 500);
  }

  try {
    const r2 = IMAGES as unknown as R2WithPresigned;
    const url = await r2.createPresignedGetUrl(key, { expirationTime: 3600 });
    return jsonResponse({ url, key, expires_in_seconds: 3600 });
  } catch {
    return errorResponse('Could not generate presigned URL', 'INTERNAL_ERROR', 500);
  }
});

export default app;
