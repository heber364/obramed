import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { NewEntry } from '@/domain/entities';
import {
  CATEGORIES,
  isCategoryOfType,
  entryOfActiveProject,
  postToActiveProject,
  summarizeTotals,
  categoryLabel,
  totalsOfType,
} from '@/domain/rules/entries';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

async function empresaComObra() {
  const d = criarDadosEmMemoria();
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  const ctx = { companyId, userId };
  const obra = await d.forCompany(ctx, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-12-01' }),
  );
  return { d, ctx, obra };
}

const despesa = (obraId: string): NewEntry => ({
  projectId: obraId,
  type: 'despesa',
  category: 'material',
  amountCents: 1_480_00,
  date: '2026-12-10',
});

describe('regras de lançamentos', () => {
  it('categorias são as da issue #12, na ordem da tela', () => {
    expect(CATEGORIES.despesa.map((c) => c.label)).toEqual([
      'Material',
      'Mão de obra',
      'Projeto e taxas',
      'Equipamento',
      'Outros',
    ]);
    expect(CATEGORIES.receita.map((c) => c.label)).toEqual([
      'Parcela do financiamento',
      'Recurso próprio',
      'Outros',
    ]);
    expect(isCategoryOfType('despesa', 'material')).toBe(true);
    expect(isCategoryOfType('despesa', 'parcela_caixa')).toBe(false);
    expect(isCategoryOfType('receita', 'outros')).toBe(true);
    expect(categoryLabel('despesa', 'mao_de_obra')).toBe('Mão de obra');
  });

  it('lançamento antigo com parcela_caixa aparece com o nome novo (issue 119)', () => {
    // Só o rótulo mudou: o código parcela_caixa continua no banco, sem migração.
    expect(categoryLabel('receita', 'parcela_caixa')).toBe('Parcela do financiamento');
    expect(CATEGORIES.receita.map((c) => c.value)).toContain('parcela_caixa');
  });

  it('resume entrou, saiu e saldo, que pode ficar negativo', () => {
    expect(
      summarizeTotals([
        { type: 'despesa', category: 'material', count: 2, totalCents: 900_00 },
        { type: 'despesa', category: 'outros', count: 1, totalCents: 100_00 },
        { type: 'receita', category: 'parcela_caixa', count: 1, totalCents: 500_00 },
      ]),
    ).toEqual({ incomeCents: 500_00, expenseCents: 1_000_00, balanceCents: -500_00 });
    expect(summarizeTotals([])).toEqual({ incomeCents: 0, expenseCents: 0, balanceCents: 0 });
  });

  it('lista todas as categorias do tipo, com zero onde não houve lançamento', () => {
    const linhas = totalsOfType(
      [
        { type: 'receita', category: 'outros', count: 1, totalCents: 1 },
        { type: 'despesa', category: 'outros', count: 3, totalCents: 300 },
      ],
      'despesa',
    );
    expect(linhas.map((l) => [l.value, l.count, l.totalCents])).toEqual([
      ['material', 0, 0],
      ['mao_de_obra', 0, 0],
      ['projeto_e_taxas', 0, 0],
      ['equipamento', 0, 0],
      ['outros', 3, 300],
    ]);
  });

  it('lança só em obra ativa', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const lancado = await d.forCompany(ctx, (r) => postToActiveProject(r, despesa(obra.id)));
    expect(lancado).toMatchObject({ ok: true, entry: { projectId: obra.id, amountCents: 1_480_00 } });
    const id = lancado.ok ? lancado.entry.id : '';

    await d.forCompany(ctx, (r) => r.projects.archive(obra.id));
    expect(await d.forCompany(ctx, (r) => postToActiveProject(r, despesa(obra.id)))).toEqual({
      ok: false,
      reason: 'sem_obra',
    });
    // E o lançamento antigo deixa de ser alterável pela tela.
    expect(await d.forCompany(ctx, (r) => entryOfActiveProject(r, id))).toBeUndefined();
  });

  it('não lança em obra de outra empresa', async () => {
    const { d, obra } = await empresaComObra();
    const userId = randomUUID();
    const companyId = randomUUID();
    await d.createAccount({
      userId: userId,
      companyId: companyId,
      email: `${userId}@teste.invalid`,
      name: 'Outra pessoa',
      passwordHash: 'hash-de-teste',
      companyName: 'Outra empresa',
    });
    const tentativa = await d.forCompany({ companyId: companyId, userId: userId }, (r) =>
      postToActiveProject(r, despesa(obra.id)),
    );
    expect(tentativa).toEqual({ ok: false, reason: 'sem_obra' });
  });
});
