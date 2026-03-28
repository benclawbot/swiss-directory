/**
 * crypto.test.ts — Unit tests for lib/crypto.ts
 * SHA-256 IP hashing utilities (nDSG Art. 8 compliance).
 */
import { describe, it, expect } from 'vitest';
import { sha256Hex, hashIP } from '../src/lib/crypto';

describe('sha256Hex', () => {
  it('returns a 64-character hex string (SHA-256)', async () => {
    const result = await sha256Hex('hello world');
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[a-f0-9]{64}$/);
  });

  it('is deterministic — same input yields same output', async () => {
    const input = '192.168.1.1';
    const result1 = await sha256Hex(input);
    const result2 = await sha256Hex(input);
    expect(result1).toBe(result2);
  });

  it('produces different outputs for different inputs', async () => {
    const result1 = await sha256Hex('input-a');
    const result2 = await sha256Hex('input-b');
    expect(result1).not.toBe(result2);
  });

  it('handles empty-like strings', async () => {
    const result = await sha256Hex('');
    expect(result).toHaveLength(64);
  });

  it('handles unicode strings', async () => {
    const result = await sha256Hex('zürich');
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('hashIP', () => {
  it('returns SHA-256 hex hash for a valid IP', async () => {
    const ip = '10.0.0.1';
    const result = await hashIP(ip);
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[a-f0-9]{64}$/);
  });

  it('returns SHA-256 hex hash for IPv6', async () => {
    const ip = '2001:0db8:85a3:0000:0000:8a2e:0370:7334';
    const result = await hashIP(ip);
    expect(result).toHaveLength(64);
  });

  it('returns SHA-256 hex hash for IPv4-mapped IPv6', async () => {
    const ip = '::ffff:192.168.1.1';
    const result = await hashIP(ip);
    expect(result).toHaveLength(64);
  });

  it('returns "unknown" for null', async () => {
    const result = await hashIP(null);
    expect(result).toBe('unknown');
  });

  it('returns "unknown" for undefined', async () => {
    const result = await hashIP(undefined);
    expect(result).toBe('unknown');
  });

  it('returns "unknown" for empty string', async () => {
    const result = await hashIP('');
    expect(result).toBe('unknown');
  });

  it('is deterministic', async () => {
    const ip = '85.1.2.3';
    const r1 = await hashIP(ip);
    const r2 = await hashIP(ip);
    expect(r1).toBe(r2);
  });
});
