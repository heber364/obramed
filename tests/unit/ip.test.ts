import { describe, expect, it } from 'vitest';
import { clientIp } from '@/auth/ip';

const cabecalhos = (c: Record<string, string>) => new Headers(c);

describe('IP do cliente para o limite', () => {
  it('usa o cabeçalho que a Vercel preenche', () => {
    expect(clientIp(cabecalhos({ 'x-vercel-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7');
    expect(clientIp(cabecalhos({ 'x-real-ip': ' 203.0.113.8 ' }))).toBe('203.0.113.8');
  });

  it('não confia em x-forwarded-for, que o cliente pode inventar', () => {
    expect(clientIp(cabecalhos({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '203.0.113.9' }))).toBe(
      '203.0.113.9',
    );
    expect(clientIp(cabecalhos({ 'x-forwarded-for': '1.2.3.4' }))).toBe('desconhecido');
  });

  it('cai em desconhecido sem cabeçalho', () => {
    expect(clientIp(cabecalhos({}))).toBe('desconhecido');
    expect(clientIp(cabecalhos({ 'x-vercel-forwarded-for': ' ' }))).toBe('desconhecido');
  });
});
