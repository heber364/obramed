import { createHash, randomBytes } from 'node:crypto';

// 32 random bytes (256 bits): impossible to guess.
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

// The database stores only the token hash. Anyone who reads the sessions
// table cannot impersonate anybody.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Project owner link (issue 15): same size as the session token. The database
// stores the sha256 as bytes (32), enforced by a check on the table.
export function generateLinkToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashLinkToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

/** Link token format: 32 bytes in base64url, without padding. */
export const LINK_TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;
