// Trava do ambiente de teste: a migração e a conferência do login param se a
// URL apontar para o endpoint de produção (scripts/forbidden-database.ts).
import { describe, expect, it } from 'vitest';
import { conferirBancoPermitido, endpointDoNeon } from '../../scripts/forbidden-database';

const PRODUCAO = 'ep-producao-123';
const url = (host: string) => `postgres://usuario:senha-falsa@${host}/neondb?sslmode=verify-full`;

describe('endpoint do Neon', () => {
  it('ignora o "-pooler" e o resto do host', () => {
    expect(endpointDoNeon(url('ep-producao-123-pooler.sa-east-1.aws.neon.tech'))).toBe(PRODUCAO);
    expect(endpointDoNeon(url('ep-producao-123.sa-east-1.aws.neon.tech'))).toBe(PRODUCAO);
  });

  it('aceita o endpoint, o host ou a URL e não liga para maiúsculas', () => {
    expect(endpointDoNeon('EP-Producao-123')).toBe(PRODUCAO);
    expect(endpointDoNeon('ep-producao-123.sa-east-1.aws.neon.tech')).toBe(PRODUCAO);
  });
});

describe('trava do banco proibido', () => {
  it('para com a URL de produção, pelo pooler ou pelo host direto', () => {
    for (const host of [
      'ep-producao-123-pooler.sa-east-1.aws.neon.tech',
      'ep-producao-123.sa-east-1.aws.neon.tech',
    ]) {
      expect(() => conferirBancoPermitido(url(host), PRODUCAO)).toThrow(/produção/);
    }
  });

  it('deixa passar o banco de teste', () => {
    expect(() =>
      conferirBancoPermitido(url('ep-preview-456-pooler.sa-east-1.aws.neon.tech'), PRODUCAO),
    ).not.toThrow();
  });

  it('não faz nada sem endpoint proibido (produção, CI e máquina local)', () => {
    expect(() => conferirBancoPermitido(url('localhost:5432'), undefined)).not.toThrow();
    expect(() => conferirBancoPermitido(url('localhost:5432'), '  ')).not.toThrow();
  });

  it('para quando não consegue ler a URL, em vez de deixar passar', () => {
    expect(() => conferirBancoPermitido('isso não é url://', PRODUCAO)).toThrow();
  });

  it('não mostra a URL (nem a senha) na mensagem de erro', () => {
    try {
      conferirBancoPermitido(url('ep-producao-123.sa-east-1.aws.neon.tech'), PRODUCAO);
    } catch (erro) {
      expect(String(erro)).not.toContain('senha-falsa');
      expect(String(erro)).not.toContain('neon.tech');
    }
  });
});
