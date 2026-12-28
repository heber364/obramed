// Test environment guard: the migration and the login check stop if the
// URL points to the production endpoint (scripts/forbidden-database.ts).
import { describe, expect, it } from 'vitest';
import { checkDatabaseAllowed, neonEndpoint } from '../../scripts/forbidden-database';

const PRODUCTION = 'ep-producao-123';
const url = (host: string) => `postgres://usuario:senha-falsa@${host}/neondb?sslmode=verify-full`;

describe('Neon endpoint', () => {
  it('ignores the "-pooler" and the rest of the host', () => {
    expect(neonEndpoint(url('ep-producao-123-pooler.sa-east-1.aws.neon.tech'))).toBe(PRODUCTION);
    expect(neonEndpoint(url('ep-producao-123.sa-east-1.aws.neon.tech'))).toBe(PRODUCTION);
  });

  it('accepts the endpoint, the host or the URL and ignores uppercase', () => {
    expect(neonEndpoint('EP-Producao-123')).toBe(PRODUCTION);
    expect(neonEndpoint('ep-producao-123.sa-east-1.aws.neon.tech')).toBe(PRODUCTION);
  });
});

describe('forbidden database guard', () => {
  it('stops with the production URL, through the pooler or the direct host', () => {
    for (const host of [
      'ep-producao-123-pooler.sa-east-1.aws.neon.tech',
      'ep-producao-123.sa-east-1.aws.neon.tech',
    ]) {
      expect(() => checkDatabaseAllowed(url(host), PRODUCTION)).toThrow(/production/);
    }
  });

  it('lets the test database through', () => {
    expect(() =>
      checkDatabaseAllowed(url('ep-preview-456-pooler.sa-east-1.aws.neon.tech'), PRODUCTION),
    ).not.toThrow();
  });

  it('does nothing without a forbidden endpoint (production, CI and local machine)', () => {
    expect(() => checkDatabaseAllowed(url('localhost:5432'), undefined)).not.toThrow();
    expect(() => checkDatabaseAllowed(url('localhost:5432'), '  ')).not.toThrow();
  });

  it('stops when it cannot read the URL, instead of letting it through', () => {
    expect(() => checkDatabaseAllowed('isso não é url://', PRODUCTION)).toThrow();
  });

  it('does not show the URL (or the password) in the error message', () => {
    try {
      checkDatabaseAllowed(url('ep-producao-123.sa-east-1.aws.neon.tech'), PRODUCTION);
    } catch (error) {
      expect(String(error)).not.toContain('senha-falsa');
      expect(String(error)).not.toContain('neon.tech');
    }
  });
});
