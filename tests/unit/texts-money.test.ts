import { describe, expect, it } from 'vitest';
import {
  typeName,
  whoAndWhen,
  entrySummary,
  signedAmount,
} from '@/app/(app)/obras/[id]/financeiro/entry-format';

describe('money screen texts', () => {
  it('an expense carries "−" and an income carries "+"', () => {
    expect(signedAmount({ type: 'despesa', amountCents: 148000 })).toBe('−R$ 1.480,00');
    expect(signedAmount({ type: 'receita', amountCents: 5000000 })).toBe('+R$ 50.000,00');
    expect(typeName({ type: 'despesa' })).toBe('Despesa');
    expect(typeName({ type: 'receita' })).toBe('Receita');
  });

  it('entry summary, with and without a description', () => {
    const base = {
      type: 'despesa',
      category: 'material',
      amountCents: 148000,
      date: '2026-12-10',
    } as const;
    expect(entrySummary({ ...base, description: 'Cimento' })).toBe(
      'R$ 1.480,00 · Material · 10/12/2026 · Cimento',
    );
    expect(entrySummary({ ...base, description: null })).toBe('R$ 1.480,00 · Material · 10/12/2026');
  });

  it('who and when uses the São Paulo date', () => {
    // 01:30 in UTC on day 17 is still day 16 in São Paulo.
    const instant = new Date('2026-12-17T01:30:00Z');
    expect(whoAndWhen('Ana Teste', instant)).toBe('Ana Teste, em 16/12/2026');
    expect(whoAndWhen(null, instant)).toBe('Em 16/12/2026');
  });
});
