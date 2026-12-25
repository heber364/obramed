import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { reportRequest } from '@/app/(app)/obras/[id]/relatorio/validation';
import type { NewEntry } from '@/domain/entities';
import { projectReport } from '@/domain/rules/report';
import { createMemoryData } from '@/infra/memory/memory-data';

const TODAY = '2026-12-16';
const NOW = new Date('2026-12-16T15:00:00Z');

async function createCompany(d: ReturnType<typeof createMemoryData>, name: string) {
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId,
    companyId,
    email: `${userId}@teste.invalid`,
    name: `Pessoa da ${name}`,
    passwordHash: 'hash-de-teste',
    companyName: name,
  });
  return { companyId, userId };
}

async function scenario() {
  const d = createMemoryData();
  const a = await createCompany(d, 'Empresa A');
  const project = await d.forCompany(a, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-11-02' }),
  );
  const otherProject = await d.forCompany(a, (r) => r.projects.create({ name: 'Outra obra' }));
  const post = (payload: Partial<NewEntry>) =>
    d.forCompany(a, (r) =>
      r.entries.create({
        projectId: project.id,
        type: 'despesa',
        category: 'material',
        amountCents: 100_00,
        date: '2026-12-10',
        ...payload,
      }),
    );
  await post({ amountCents: 1_480_00 });
  await post({ date: '2026-11-20', amountCents: 300_00 });
  await post({ type: 'receita', category: 'parcela_caixa', amountCents: 5_000_00, date: '2026-12-12' });
  await post({ projectId: otherProject.id, amountCents: 999_00 });
  return { d, a, project };
}

describe('project report', () => {
  it('only brings the requested period, and only of this project', async () => {
    const { d, a, project } = await scenario();
    const located = await d.forCompany(a, (r) => projectReport(r, project.id, { choice: 'mes' }, TODAY, NOW));
    if (!located || 'error' in located) throw new Error('relatório não gerado');
    expect(located.period.label).toBe('Dezembro 2026');
    expect(located.report.summary).toEqual({
      incomeCents: 5_000_00,
      expenseCents: 1_480_00,
      balanceCents: 3_520_00,
    });
    expect(located.report.entries.map((l) => l.signedAmountCents)).toEqual([-1_480_00, 5_000_00]);

    const everything = await d.forCompany(a, (r) =>
      projectReport(r, project.id, { choice: 'inicio' }, TODAY, NOW),
    );
    if (!everything || 'error' in everything) throw new Error('relatório não gerado');
    expect(everything.period.label).toBe('Desde 02/11/2026');
    expect(everything.report.totalExpenses).toEqual({ count: 2, totalCents: 1_780_00 });
  });

  it('an impossible period comes back as an error', async () => {
    const { d, a, project } = await scenario();
    const located = await d.forCompany(a, (r) =>
      projectReport(r, project.id, { choice: 'datas', from: '2026-12-10', to: '2026-12-01' }, TODAY, NOW),
    );
    expect(located).toEqual({ error: 'datas-invertidas' });
  });

  it("another company does not generate the report of A's project", async () => {
    const { d, project } = await scenario();
    const b = await createCompany(d, 'Empresa B');
    const located = await d.forCompany(b, (r) =>
      projectReport(r, project.id, { choice: 'inicio' }, TODAY, NOW),
    );
    expect(located).toBeUndefined();
  });

  it('an archived project does not generate a report', async () => {
    const { d, a, project } = await scenario();
    await d.forCompany(a, (r) => r.projects.archive(project.id));
    expect(
      await d.forCompany(a, (r) => projectReport(r, project.id, { choice: 'mes' }, TODAY, NOW)),
    ).toBeUndefined();
  });
});

describe('report request (URL)', () => {
  it('accepts the four periods and refuses the rest', () => {
    expect(reportRequest.safeParse({ periodo: 'mes' }).success).toBe(true);
    expect(reportRequest.safeParse({ periodo: 'datas', de: '2026-12-01', ate: '2026-12-16' }).success).toBe(
      true,
    );
    expect(reportRequest.safeParse({ periodo: 'ano' }).success).toBe(false);
    expect(reportRequest.safeParse({}).success).toBe(false);
    expect(reportRequest.safeParse({ periodo: 'datas', de: "2026-12-01' or 1=1" }).success).toBe(false);
  });
});
