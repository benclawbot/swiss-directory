/**
 * db.test.ts — Unit tests for src/lib/db.ts utility functions
 * Tests: parseJSON, parseIntParam, uuid, nowISO, buildPaginatedResponse, generatePhotoUrls
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  parseJSON,
  parseIntParam,
  uuid,
  nowISO,
  buildPaginatedResponse,
  generatePhotoUrls,
} from '../src/lib/db';

describe('parseJSON', () => {
  it('parses valid JSON string', () => {
    expect(parseJSON('{"a":1}', null)).toEqual({ a: 1 });
    expect(parseJSON('[1,2,3]', null)).toEqual([1, 2, 3]);
    expect(parseJSON('"hello"', null)).toBe('hello');
  });

  it('returns fallback for null input', () => {
    expect(parseJSON(null, { default: true })).toEqual({ default: true });
    expect(parseJSON('', { fallback: 'value' })).toEqual({ fallback: 'value' });
  });

  it('returns fallback for invalid JSON', () => {
    expect(parseJSON('not-json', { error: true })).toEqual({ error: true });
    expect(parseJSON('{a:1}', { error: true })).toEqual({ error: true });
  });
});

describe('parseIntParam', () => {
  it('parses valid integer string', () => {
    expect(parseIntParam('42', 0)).toBe(42);
    expect(parseIntParam('0', -1)).toBe(0);
    expect(parseIntParam('123', 0)).toBe(123);
  });

  it('returns fallback for undefined', () => {
    expect(parseIntParam(undefined, 10)).toBe(10);
  });

  it('returns fallback for non-numeric string', () => {
    expect(parseIntParam('abc', 5)).toBe(5);
    expect(parseIntParam('', 7)).toBe(7);
  });
});

describe('uuid', () => {
  it('generates a valid UUID v4 format', () => {
    const id = uuid();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('generates unique IDs', () => {
    const ids = new Set(Array.from({ length: 100 }, () => uuid()));
    expect(ids.size).toBe(100);
  });

  it('returns a string of correct length', () => {
    expect(uuid().length).toBe(36);
  });
});

describe('nowISO', () => {
  it('returns ISO 8601 formatted timestamp', () => {
    const result = nowISO();
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d{3}Z$/);
    // Should be parseable as a Date
    expect(() => new Date(result)).not.toThrow();
  });
});

describe('buildPaginatedResponse', () => {
  it('builds correct paginated response structure', () => {
    const result = buildPaginatedResponse([{ id: 1 }, { id: 2 }], 50, 1, 2);
    expect(result.items).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.total).toBe(50);
    expect(result.page).toBe(1);
    expect(result.page_size).toBe(2);
    expect(result.total_pages).toBe(25);
  });

  it('handles page size larger than total', () => {
    const result = buildPaginatedResponse([{ id: 1 }], 1, 1, 10);
    expect(result.total_pages).toBe(1);
  });

  it('handles empty items array', () => {
    const result = buildPaginatedResponse([], 0, 1, 20);
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.total_pages).toBe(0);
  });

  it('handles non-integer total', () => {
    const result = buildPaginatedResponse([], 3, 1, 2);
    expect(result.total_pages).toBe(2); // ceil(3/2) = 2
  });
});

describe('generatePhotoUrls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty array for empty keys', () => {
    expect(generatePhotoUrls([], {})).toEqual([]);
    expect(generatePhotoUrls(null as any, {})).toEqual([]);
  });

  it('generates signed URLs when createSignedUrl is available', () => {
    const mockR2 = {
      createSignedUrl: vi.fn().mockReturnValue('https://signed.url/photo.jpg'),
    };
    const urls = generatePhotoUrls(['listings/photo.jpg'], { IMAGES: mockR2 as any });
    expect(urls).toEqual(['https://signed.url/photo.jpg']);
    expect(mockR2.createSignedUrl).toHaveBeenCalledWith({ key: 'listings/photo.jpg', expiresIn: 300 });
  });

  it('falls back to key when createSignedUrl throws', () => {
    const mockR2 = {
      createSignedUrl: vi.fn().mockImplementation(() => { throw new Error('Not implemented'); }),
    };
    const urls = generatePhotoUrls(['listings/fallback.jpg'], { IMAGES: mockR2 as any });
    expect(urls).toEqual(['listings/fallback.jpg']);
  });

  it('falls back to key when IMAGES is undefined', () => {
    const urls = generatePhotoUrls(['listings/no-bucket.jpg'], { IMAGES: undefined });
    expect(urls).toEqual(['listings/no-bucket.jpg']);
  });

  it('handles multiple keys', () => {
    const mockR2 = {
      createSignedUrl: vi.fn().mockImplementation(({ key }: { key: string }) => `https://signed.url/${key}`),
    };
    const urls = generatePhotoUrls(['a.jpg', 'b.jpg', 'c.jpg'], { IMAGES: mockR2 as any });
    expect(urls).toHaveLength(3);
    expect(mockR2.createSignedUrl).toHaveBeenCalledTimes(3);
  });
});
