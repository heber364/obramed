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
import { createMemoryData } from '@/infra/memory/memory-data';

async function companyWithProject() {
  const d = createMemoryData();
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
  const project = await d.forCompany(ctx, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-12-01' }),
  );
  return { d, ctx, project };
}

const expense = (projectId: string): NewEntry => ({
  projectId: projectId,
  type: 'despesa',
  category: 'material',
  amountCents: 1_480_00,
  date: '2026-12-10',
});

describe('entry rules', () => {
  it('categories are those of issue 12, in the screen order', () => {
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

  it('an old entry with parcela_caixa shows with the new name (issue 119)', () => {
    // Only the label changed: the parcela_caixa code stays in the database, with no migration.
    expect(categoryLabel('receita', 'parcela_caixa')).toBe('Parcela do financiamento');
    expect(CATEGORIES.receita.map((c) => c.value)).toContain('parcela_caixa');
  });

  it('summarizes came in, went out and balance, which can go negative', () => {
    expect(
      summarizeTotals([
        { type: 'despesa', category: 'material', count: 2, totalCents: 900_00 },
        { type: 'despesa', category: 'outros', count: 1, totalCents: 100_00 },
        { type: 'receita', category: 'parcela_caixa', count: 1, totalCents: 500_00 },
      ]),
    ).toEqual({ incomeCents: 500_00, expenseCents: 1_000_00, balanceCents: -500_00 });
    expect(summarizeTotals([])).toEqual({ incomeCents: 0, expenseCents: 0, balanceCents: 0 });
  });

  it('lists all the categories of the type, with zero where there was no entry', () => {
    const lines = totalsOfType(
      [
        { type: 'receita', category: 'outros', count: 1, totalCents: 1 },
        { type: 'despesa', category: 'outros', count: 3, totalCents: 300 },
      ],
      'despesa',
    );
    expect(lines.map((l) => [l.value, l.count, l.totalCents])).toEqual([
      ['material', 0, 0],
      ['mao_de_obra', 0, 0],
      ['projeto_e_taxas', 0, 0],
      ['equipamento', 0, 0],
      ['outros', 3, 300],
    ]);
  });

  it('records only in an active project', async () => {
    const { d, ctx, project } = await companyWithProject();
    const posted = await d.forCompany(ctx, (r) => postToActiveProject(r, expense(project.id)));
    expect(posted).toMatchObject({ ok: true, entry: { projectId: project.id, amountCents: 1_480_00 } });
    const id = posted.ok ? posted.entry.id : '';

    await d.forCompany(ctx, (r) => r.projects.archive(project.id));
    expect(await d.forCompany(ctx, (r) => postToActiveProject(r, expense(project.id)))).toEqual({
      ok: false,
      reason: 'sem_obra',
    });
    // And the old entry can no longer be changed from the screen.
    expect(await d.forCompany(ctx, (r) => entryOfActiveProject(r, id))).toBeUndefined();
  });

  it('does not record in a project of another company', async () => {
    const { d, project } = await companyWithProject();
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
    const attempt = await d.forCompany({ companyId: companyId, userId: userId }, (r) =>
      postToActiveProject(r, expense(project.id)),
    );
    expect(attempt).toEqual({ ok: false, reason: 'sem_obra' });
  });
});
