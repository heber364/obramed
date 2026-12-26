import { describe, expect, it } from 'vitest';
import { clientIp } from '@/auth/ip';

const pageHeaders = (c: Record<string, string>) => new Headers(c);

describe('client IP for the limit', () => {
  it('uses the header Vercel fills in', () => {
    expect(clientIp(pageHeaders({ 'x-vercel-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7');
    expect(clientIp(pageHeaders({ 'x-real-ip': ' 203.0.113.8 ' }))).toBe('203.0.113.8');
  });

  it('does not trust x-forwarded-for, which the client can make up', () => {
    expect(clientIp(pageHeaders({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '203.0.113.9' }))).toBe(
      '203.0.113.9',
    );
    expect(clientIp(pageHeaders({ 'x-forwarded-for': '1.2.3.4' }))).toBe('desconhecido');
  });

  it('falls back to unknown without a header', () => {
    expect(clientIp(pageHeaders({}))).toBe('desconhecido');
    expect(clientIp(pageHeaders({ 'x-vercel-forwarded-for': ' ' }))).toBe('desconhecido');
  });
});
