import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isValidCnpj, isValidCpf, readPixPayer } from '@/domain/rules/payer';
import { openPixSubscription } from '@/domain/rules/billing';
import { createMemoryGateway } from '@/infra/memory/memory-gateway';
import { OnlyOwnerChangesPlan } from '@/domain/rules/plans';

// Numbers from the public check-digit examples, not from real people.
const CPF = '52998224725';
const CNPJ = '11222333000181';

describe('Pix payer data (issue 233)', () => {
  it('accepts a valid CPF and CNPJ, with or without mask', () => {
    expect(isValidCpf(CPF)).toBe(true);
    expect(isValidCnpj(CNPJ)).toBe(true);
    const masked = readPixPayer({ name: ' Pessoa Teste ', document: '529.982.247-25', email: 'A@B.CO' });
    expect(masked).toEqual({ name: 'Pessoa Teste', document: CPF, email: 'a@b.co' });
    expect(readPixPayer({ name: 'Empresa', document: '11.222.333/0001-81', email: 'a@b.co' })?.document).toBe(
      CNPJ,
    );
  });

  it('refuses a wrong check digit, repeated digits, short name and bad email', () => {
    expect(isValidCpf('52998224726')).toBe(false);
    expect(isValidCpf('11111111111')).toBe(false);
    expect(isValidCnpj('11222333000182')).toBe(false);
    const ok = { name: 'Pessoa Teste', document: CPF, email: 'a@b.co' };
    expect(readPixPayer({ ...ok, document: '52998224726' })).toBeNull();
    expect(readPixPayer({ ...ok, name: 'A' })).toBeNull();
    expect(readPixPayer({ ...ok, email: 'sem-arroba' })).toBeNull();
    expect(readPixPayer({ ...ok, document: 'abc' })).toBeNull();
  });
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('Pix guard rails (issue 233)', () => {
  const files = sourceFiles('src');

  it('nothing in src calls the Pix QR code endpoint', () => {
    expect(files.filter((f) => readFileSync(f, 'utf8').includes('/pixQrCode'))).toEqual([]);
  });

  it('no console call mentions the payer document', () => {
    const bad = files.filter((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .some((line) => /console\./.test(line) && /document|cpf|cnpj/i.test(line)),
    );
    expect(bad).toEqual([]);
  });
});

describe('openPixSubscription', () => {
  it('only the owner may call it', async () => {
    const gateway = createMemoryGateway();
    const data = {
      forCompany: async (_c: unknown, fn: (r: unknown) => Promise<unknown>) =>
        fn({ members: { myRole: async () => 'editor' } }),
    };
    await expect(
      openPixSubscription(
        data as never,
        {} as never,
        gateway,
        { cycle: 'mensal', payer: { name: 'Pessoa', document: CPF, email: 'a@b.co' } },
        new Date(),
      ),
    ).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
    expect(gateway.pixSubscriptions.size).toBe(0);
  });
});
