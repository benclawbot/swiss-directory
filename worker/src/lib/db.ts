// D1 database client wrapper
import type { D1Database, KVNamespace, R2Bucket } from '@cloudflare/workers-types';

export type Bindings = {
  DB: D1Database;
  RATE_LIMIT?: KVNamespace;
  IMAGES?: R2Bucket;   // R2 bucket for photo uploads
  LOGGING?: R2Bucket;  // R2 bucket for structured error logs
  STRIPE_WEBHOOK_SECRET?: string;
};

export async function jsonResponse(data: unknown, status = 200): Promise<Response> {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function errorResponse(message: string, code: string, status = 400): Promise<Response> {
  return jsonResponse({ error: message, code }, status);
}

export function parseJSON<T>(val: string | null, fallback: T): T {
  if (!val) return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

export function parseIntParam(val: string | undefined, fallback: number): number {
  const parsed = parseInt(val ?? '', 10);
  return isNaN(parsed) ? fallback : parsed;
}

export function uuid(): string {
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // Set version (4) and variant (8, 9, a, b)
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return (
    hex(bytes[0]) + hex(bytes[1]) + hex(bytes[2]) + hex(bytes[3]) + '-' +
    hex(bytes[4]) + hex(bytes[5]) + '-' +
    hex(bytes[6]) + hex(bytes[7]) + '-' +
    hex(bytes[8]) + hex(bytes[9]) + '-' +
    hex(bytes[10]) + hex(bytes[11]) + hex(bytes[12]) + hex(bytes[13]) + hex(bytes[14]) + hex(bytes[15])
  );
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function generatePhotoUrls(keys: string[], env: { IMAGES?: R2Bucket }): string[] {
  if (!keys || keys.length === 0) return [];
  return keys.map(key => {
    try {
      // createSignedUrl may not be in older workers-types versions
      const url = (env.IMAGES as unknown as { createSignedUrl: (opts: { key: string; expiresIn: number }) => string }).createSignedUrl({ key, expiresIn: 300 });
      return url;
    } catch {
      return key;
    }
  });
}

export function buildPaginatedResponse<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number
): import('../types').PaginatedResponse<T> {
  return {
    items,
    total,
    page,
    page_size: pageSize,
    total_pages: Math.ceil(total / pageSize),
  };
}
