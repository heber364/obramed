import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { pedidoDoRelatorio } from '@/app/(app)/obras/[id]/relatorio/validation';
import type { NewEntry } from '@/domain/entities';
import { projectReport } from '@/domain/rules/report';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

const HOJE = '2026-12-16';
const AGORA = new Date('2026-12-16T15:00:00Z');

async function criarEmpresa(d: ReturnType<typeof criarDadosEmMemoria>, nome: string) {
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: `Pessoa da ${nome}`,
    passwordHash: 'hash-de-teste',
    companyName: nome,
  });
  return { companyId, userId };
}

async function cenario() {
  const d = criarDadosEmMemoria();
  const a = await criarEmpresa(d, 'Empresa A');
  const obra = await d.forCompany(a, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-11-02' }),
  );
  const outraObra = await d.forCompany(a, (r) => r.projects.create({ name: 'Outra obra' }));
  const lancar = (dados: Partial<NewEntry>) =>
    d.forCompany(a, (r) =>
      r.entries.create({
        projectId: obra.id,
        type: 'despesa',
        category: 'material',
        amountCents: 100_00,
        date: '2026-12-10',
        ...dados,
      }),
    );
  await lancar({ amountCents: 1_480_00 });
  await lancar({ date: '2026-11-20', amountCents: 300_00 });
  await lancar({ type: 'receita', category: 'parcela_caixa', amountCents: 5_000_00, date: '2026-12-12' });
  await lancar({ projectId: outraObra.id, amountCents: 999_00 });
  return { d, a, obra };
}

describe('relatório da obra', () => {
  it('só traz o período pedido, e só desta obra', async () => {
    const { d, a, obra } = await cenario();
    const achado = await d.forCompany(a, (r) => projectReport(r, obra.id, { choice: 'mes' }, HOJE, AGORA));
    if (!achado || 'error' in achado) throw new Error('relatório não gerado');
    expect(achado.period.label).toBe('Dezembro 2026');
    expect(achado.report.summary).toEqual({
      incomeCents: 5_000_00,
      expenseCents: 1_480_00,
      balanceCents: 3_520_00,
    });
    expect(achado.report.entries.map((l) => l.signedAmountCents)).toEqual([-1_480_00, 5_000_00]);

    const tudo = await d.forCompany(a, (r) => projectReport(r, obra.id, { choice: 'inicio' }, HOJE, AGORA));
    if (!tudo || 'error' in tudo) throw new Error('relatório não gerado');
    expect(tudo.period.label).toBe('Desde 02/11/2026');
    expect(tudo.report.totalExpenses).toEqual({ count: 2, totalCents: 1_780_00 });
  });

  it('período impossível volta como erro', async () => {
    const { d, a, obra } = await cenario();
    const achado = await d.forCompany(a, (r) =>
      projectReport(r, obra.id, { choice: 'datas', from: '2026-12-10', to: '2026-12-01' }, HOJE, AGORA),
    );
    expect(achado).toEqual({ error: 'datas-invertidas' });
  });

  it('outra empresa não gera o relatório da obra da A', async () => {
    const { d, obra } = await cenario();
    const b = await criarEmpresa(d, 'Empresa B');
    const achado = await d.forCompany(b, (r) => projectReport(r, obra.id, { choice: 'inicio' }, HOJE, AGORA));
    expect(achado).toBeUndefined();
  });

  it('obra arquivada não gera relatório', async () => {
    const { d, a, obra } = await cenario();
    await d.forCompany(a, (r) => r.projects.archive(obra.id));
    expect(
      await d.forCompany(a, (r) => projectReport(r, obra.id, { choice: 'mes' }, HOJE, AGORA)),
    ).toBeUndefined();
  });
});

describe('pedido do relatório (URL)', () => {
  it('aceita os quatro períodos e recusa o resto', () => {
    expect(pedidoDoRelatorio.safeParse({ periodo: 'mes' }).success).toBe(true);
    expect(
      pedidoDoRelatorio.safeParse({ periodo: 'datas', de: '2026-12-01', ate: '2026-12-16' }).success,
    ).toBe(true);
    expect(pedidoDoRelatorio.safeParse({ periodo: 'ano' }).success).toBe(false);
    expect(pedidoDoRelatorio.safeParse({}).success).toBe(false);
    expect(pedidoDoRelatorio.safeParse({ periodo: 'datas', de: "2026-12-01' or 1=1" }).success).toBe(false);
  });
});
