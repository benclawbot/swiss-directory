/**
 * errorLogger.test.ts — Unit tests for src/lib/errorLogger.ts
 * Tests writeErrorLog and extractRequestMetadata functions.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { writeErrorLog, extractRequestMetadata } from '../src/lib/errorLogger';

const MOCK_R2 = () => ({
  get: vi.fn(),
  put: vi.fn(),
});

describe('extractRequestMetadata', () => {
  it('extracts requestId from CF-Ray header', () => {
    const req = new Request('https://example.com', {
      headers: {
        'CF-Ray': 'abc123',
        'User-Agent': 'TestAgent/1.0',
      },
    });
    const cf = { ip: '1.2.3.4', country: 'CH' } as unknown as Request['cf'];
    (req as any).cf = cf;

    const meta = extractRequestMetadata(req);
    expect(meta.requestId).toBe('abc123');
    expect(meta.userAgent).toBe('TestAgent/1.0');
    expect(meta.ip).toBe('1.2.3.4');
    expect(meta.country).toBe('CH');
    expect(meta.cfRay).toBe('abc123');
  });

  it('extracts requestId from X-Request-ID header as fallback', () => {
    const req = new Request('https://example.com', {
      headers: {
        'X-Request-ID': 'req-456',
        'User-Agent': 'TestAgent/2.0',
      },
    });
    (req as any).cf = { ip: '5.6.7.8', country: 'DE' };

    const meta = extractRequestMetadata(req);
    expect(meta.requestId).toBe('req-456');
    expect(meta.userAgent).toBe('TestAgent/2.0');
    expect(meta.ip).toBe('5.6.7.8');
    expect(meta.country).toBe('DE');
  });

  it('generates UUID when no request ID header present', () => {
    const req = new Request('https://example.com', {
      headers: { 'User-Agent': 'TestAgent/3.0' },
    });
    (req as any).cf = undefined;

    const meta = extractRequestMetadata(req);
    expect(meta.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(meta.userAgent).toBe('TestAgent/3.0');
    expect(meta.ip).toBe('unknown');
    expect(meta.country).toBe('unknown');
    expect(meta.cfRay).toBe('unknown');
  });

  it('returns unknown for missing headers', () => {
    const req = new Request('https://example.com');
    (req as any).cf = undefined;

    const meta = extractRequestMetadata(req);
    expect(meta.userAgent).toBe('unknown');
    expect(meta.ip).toBe('unknown');
    expect(meta.country).toBe('unknown');
  });
});

describe('writeErrorLog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('writes a new entry when no existing log file exists', async () => {
    const mockR2 = MOCK_R2();
    mockR2.get.mockResolvedValue(null);
    mockR2.put.mockResolvedValue({});

    const entry = {
      requestId: 'req-789',
      errorCode: 'TEST_ERROR',
      timestamp: '2026-01-01T00:00:00.000Z',
      userAgent: 'TestAgent',
      ip: '1.2.3.4',
      country: 'CH',
      cfRay: 'abc123',
    };

    await writeErrorLog(mockR2 as any, entry);

    expect(mockR2.get).toHaveBeenCalledOnce();
    expect(mockR2.put).toHaveBeenCalledOnce();
    const putCall = mockR2.put.mock.calls[0];
    expect(putCall[0]).toMatch(/logs\/\d{4}\/\d{2}\/\d{2}\/errors\.jsonl$/);
    expect(putCall[1]).toContain('TEST_ERROR');
    expect(putCall[2].httpMetadata.contentType).toBe('application/jsonl');
  });

  it('appends to existing log file', async () => {
    const mockR2 = MOCK_R2();
    mockR2.get.mockResolvedValue({
      text: async () => '{"requestId":"old-req","errorCode":"OLD_ERROR"}\n',
    });
    mockR2.put.mockResolvedValue({});

    const entry = {
      requestId: 'new-req',
      errorCode: 'NEW_ERROR',
      timestamp: '2026-01-02T00:00:00.000Z',
      userAgent: 'TestAgent',
      ip: '5.6.7.8',
      country: 'DE',
      cfRay: 'xyz789',
    };

    await writeErrorLog(mockR2 as any, entry);

    expect(mockR2.put).toHaveBeenCalledOnce();
    const putCall = mockR2.put.mock.calls[0];
    const body = putCall[1] as string;
    expect(body).toContain('OLD_ERROR');
    expect(body).toContain('NEW_ERROR');
  });

  it('does not throw when R2 put fails', async () => {
    const mockR2 = MOCK_R2();
    mockR2.get.mockResolvedValue(null);
    mockR2.put.mockRejectedValue(new Error('R2 write failed'));

    const entry = {
      requestId: 'req-fail',
      errorCode: 'FAIL_ERROR',
      timestamp: '2026-01-01T00:00:00.000Z',
      userAgent: 'TestAgent',
      ip: '1.2.3.4',
      country: 'CH',
      cfRay: 'abc123',
    };

    // Should not throw — errors are swallowed
    await expect(writeErrorLog(mockR2 as any, entry)).resolves.toBeUndefined();
  });
});
