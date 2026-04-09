/**
 * Error Logger — writes structured error logs to R2
 * Key prefix: logs/YYYY/MM/DD/
 */

import type { R2Bucket } from '@cloudflare/workers-types';

export interface ErrorLogEntry {
  requestId: string;
  errorCode: string;
  timestamp: string;
  userAgent: string;
  method?: string;
  path?: string;
  statusCode?: number;
  message?: string;
  ip?: string;
  country?: string;
  cfRay?: string;
}

/**
 * Get today's date parts for R2 key path
 */
function getDateParts(): { year: string; month: string; day: string } {
  const now = new Date();
  const year = now.getFullYear().toString();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const day = now.getDate().toString().padStart(2, '0');
  return { year, month, day };
}

/**
 * Build the R2 object key for today
 * Format: logs/YYYY/MM/DD/errors.jsonl (one JSONL file per day)
 */
function buildR2Key(): string {
  const { year, month, day } = getDateParts();
  return `logs/${year}/${month}/${day}/errors.jsonl`;
}

/**
 * Write a structured error log entry to R2.
 * Uses JSONL format (one JSON object per line) for easy streaming/parsing.
 *
 * @param logsBucket  - R2Bucket binding (LOGGING or IMAGES)
 * @param entry       - ErrorLogEntry
 */
export async function writeErrorLog(
  logsBucket: R2Bucket,
  entry: ErrorLogEntry
): Promise<void> {
  const key = buildR2Key();
  const line = JSON.stringify(entry) + '\n';

  try {
    // Attempt to append to existing object
    const existing = await logsBucket.get(key);
    const existingBody = existing ? await existing.text() : '';
    const newBody = existingBody + line;

    await logsBucket.put(key, newBody, {
      httpMetadata: {
        contentType: 'application/jsonl',
        cacheControl: 'no-store',
      },
    });
  } catch (err) {
    // If the R2 write fails (e.g., bucket not configured), log to console only
    // to avoid masking the original error
    console.error('Failed to write error log to R2:', err);
  }
}

/**
 * Extract request metadata for logging
 */
export function extractRequestMetadata(request: Request): {
  requestId: string;
  userAgent: string;
  ip: string;
  country: string;
  cfRay: string;
} {
  const cf = request.cf as Record<string, unknown> | undefined;
  return {
    requestId: request.headers.get('CF-Ray') ??
               request.headers.get('X-Request-ID') ??
               crypto.randomUUID(),
    userAgent: request.headers.get('User-Agent') ?? 'unknown',
    ip: (cf?.ip as string) ?? 'unknown',
    country: (cf?.country as string) ?? 'unknown',
    cfRay: request.headers.get('CF-Ray') ?? 'unknown',
  };
}
