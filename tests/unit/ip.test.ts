import { describe, expect, it } from 'vitest';
import { ipDoCliente } from '@/auth/ip';

const cabecalhos = (c: Record<string, string>) => new Headers(c);

describe('IP do cliente para o limite', () => {
  it('usa o cabeçalho que a Vercel preenche', () => {
    expect(ipDoCliente(cabecalhos({ 'x-vercel-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe(
      '203.0.113.7',
    );
    expect(ipDoCliente(cabecalhos({ 'x-real-ip': ' 203.0.113.8 ' }))).toBe('203.0.113.8');
  });

  it('não confia em x-forwarded-for, que o cliente pode inventar', () => {
    expect(ipDoCliente(cabecalhos({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '203.0.113.9' }))).toBe(
      '203.0.113.9',
    );
    expect(ipDoCliente(cabecalhos({ 'x-forwarded-for': '1.2.3.4' }))).toBe('desconhecido');
  });

  it('cai em desconhecido sem cabeçalho', () => {
    expect(ipDoCliente(cabecalhos({}))).toBe('desconhecido');
    expect(ipDoCliente(cabecalhos({ 'x-vercel-forwarded-for': ' ' }))).toBe('desconhecido');
  });
});
