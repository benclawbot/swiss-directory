// Crypto utilities — SHA-256 IP hashing
// nDSG Art. 8 + security.md: IP addresses stored hashed, never raw

/**
 * Hash a string (e.g. IP address) with SHA-256.
 * Returns hex-encoded hash.
 */
export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Hash an IP address for audit log storage.
 * Never store raw IPs — SHA-256 only.
 */
export async function hashIP(ip: string | null | undefined): Promise<string> {
  if (!ip) return 'unknown';
  return sha256Hex(ip);
}
