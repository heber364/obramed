import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { pedidoDoRelatorio } from '@/app/(app)/obras/[id]/relatorio/validacao';
import type { NovoLancamento } from '@/dominio/entidades';
import { relatorioDaObra } from '@/dominio/regras/relatorio';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

const HOJE = '2026-12-16';
const AGORA = new Date('2026-12-16T15:00:00Z');

async function criarEmpresa(d: ReturnType<typeof criarDadosEmMemoria>, nome: string) {
  const usuarioId = randomUUID();
  const empresaId = randomUUID();
  await d.criarConta({
    usuarioId,
    empresaId,
    email: `${usuarioId}@teste.invalid`,
    nome: `Pessoa da ${nome}`,
    senhaHash: 'hash-de-teste',
    nomeEmpresa: nome,
  });
  return { empresaId, usuarioId };
}

async function cenario() {
  const d = criarDadosEmMemoria();
  const a = await criarEmpresa(d, 'Empresa A');
  const obra = await d.naEmpresa(a, (r) => r.obras.criar({ nome: 'Casa Teste', inicio: '2026-11-02' }));
  const outraObra = await d.naEmpresa(a, (r) => r.obras.criar({ nome: 'Outra obra' }));
  const lancar = (dados: Partial<NovoLancamento>) =>
    d.naEmpresa(a, (r) =>
      r.lancamentos.criar({
        obraId: obra.id,
        tipo: 'despesa',
        categoria: 'material',
        valorCentavos: 100_00,
        data: '2026-12-10',
        ...dados,
      }),
    );
  await lancar({ valorCentavos: 1_480_00 });
  await lancar({ data: '2026-11-20', valorCentavos: 300_00 });
  await lancar({ tipo: 'receita', categoria: 'parcela_caixa', valorCentavos: 5_000_00, data: '2026-12-12' });
  await lancar({ obraId: outraObra.id, valorCentavos: 999_00 });
  return { d, a, obra };
}

describe('relatório da obra', () => {
  it('só traz o período pedido, e só desta obra', async () => {
    const { d, a, obra } = await cenario();
    const achado = await d.naEmpresa(a, (r) => relatorioDaObra(r, obra.id, { escolha: 'mes' }, HOJE, AGORA));
    if (!achado || 'erro' in achado) throw new Error('relatório não gerado');
    expect(achado.periodo.rotulo).toBe('Dezembro 2026');
    expect(achado.relatorio.resumo).toEqual({
      entrouCentavos: 5_000_00,
      saiuCentavos: 1_480_00,
      saldoCentavos: 3_520_00,
    });
    expect(achado.relatorio.lancamentos.map((l) => l.valorComSinalCentavos)).toEqual([-1_480_00, 5_000_00]);

    const tudo = await d.naEmpresa(a, (r) => relatorioDaObra(r, obra.id, { escolha: 'inicio' }, HOJE, AGORA));
    if (!tudo || 'erro' in tudo) throw new Error('relatório não gerado');
    expect(tudo.periodo.rotulo).toBe('Desde 02/11/2026');
    expect(tudo.relatorio.totalDespesas).toEqual({ quantidade: 2, totalCentavos: 1_780_00 });
  });

  it('período impossível volta como erro', async () => {
    const { d, a, obra } = await cenario();
    const achado = await d.naEmpresa(a, (r) =>
      relatorioDaObra(r, obra.id, { escolha: 'datas', de: '2026-12-10', ate: '2026-12-01' }, HOJE, AGORA),
    );
    expect(achado).toEqual({ erro: 'datas-invertidas' });
  });

  it('outra empresa não gera o relatório da obra da A', async () => {
    const { d, obra } = await cenario();
    const b = await criarEmpresa(d, 'Empresa B');
    const achado = await d.naEmpresa(b, (r) =>
      relatorioDaObra(r, obra.id, { escolha: 'inicio' }, HOJE, AGORA),
    );
    expect(achado).toBeUndefined();
  });

  it('obra arquivada não gera relatório', async () => {
    const { d, a, obra } = await cenario();
    await d.naEmpresa(a, (r) => r.obras.arquivar(obra.id));
    expect(
      await d.naEmpresa(a, (r) => relatorioDaObra(r, obra.id, { escolha: 'mes' }, HOJE, AGORA)),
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
