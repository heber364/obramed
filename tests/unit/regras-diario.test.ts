import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { NovoRegistroDoDiario } from '@/dominio/entidades';
import {
  CLIMAS,
  DIAS_POR_PAGINA,
  editarNoDiario,
  ehClima,
  linhaDoTempo,
  registrarNoDiario,
  registroDaObraAtiva,
  rotuloDoClima,
  textoDaEquipe,
} from '@/dominio/regras/diario';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

const HOJE = '2026-12-16';

async function conta(d: ReturnType<typeof criarDadosEmMemoria>) {
  const usuarioId = randomUUID();
  const empresaId = randomUUID();
  await d.criarConta({
    usuarioId,
    empresaId,
    email: `${usuarioId}@teste.invalid`,
    nome: 'Pessoa de teste',
    senhaHash: 'hash-de-teste',
    nomeEmpresa: 'Empresa de teste',
  });
  return { empresaId, usuarioId };
}

async function empresaComObra() {
  const d = criarDadosEmMemoria();
  const ctx = await conta(d);
  const obra = await d.naEmpresa(ctx, (r) => r.obras.criar({ nome: 'Casa Teste' }));
  return { d, ctx, obra };
}

const dia = (obraId: string, data = HOJE): NovoRegistroDoDiario => ({
  obraId,
  data,
  clima: 'nublado',
  equipe: 4,
  servicos: 'Alvenaria do muro dos fundos',
});

describe('regras do diário', () => {
  it('climas na ordem dos botões, com nome', () => {
    expect(CLIMAS.map((c) => c.rotulo)).toEqual(['Sol', 'Nublado', 'Chuva', 'Chuva forte']);
    expect(ehClima('chuva_forte')).toBe(true);
    expect(ehClima('neve')).toBe(false);
    expect(rotuloDoClima('chuva_forte')).toBe('Chuva forte');
  });

  it('equipe em texto', () => {
    expect(textoDaEquipe(0)).toBe('Ninguém');
    expect(textoDaEquipe(1)).toBe('1 pessoa');
    expect(textoDaEquipe(12)).toBe('12 pessoas');
  });

  it('registra hoje e ontem, mas não amanhã', async () => {
    const { d, ctx, obra } = await empresaComObra();
    expect(await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id), HOJE))).toMatchObject({
      situacao: 'salvo',
      registro: { data: HOJE, clima: 'nublado' },
    });
    expect(
      await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id, '2026-12-15'), HOJE)),
    ).toMatchObject({ situacao: 'salvo' });
    expect(await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id, '2026-12-17'), HOJE))).toEqual({
      situacao: 'data_futura',
    });
  });

  it('segundo registro no mesmo dia volta dia já registrado', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id), HOJE));
    expect(await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id), HOJE))).toEqual({
      situacao: 'dia_ja_registrado',
    });
  });

  it('não registra em obra arquivada, de outra empresa ou que não existe', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const outra = await conta(d);
    const obraDaOutra = await d.naEmpresa(outra, (r) => r.obras.criar({ nome: 'Obra da outra' }));
    expect(await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obraDaOutra.id), HOJE))).toEqual({
      situacao: 'sem_obra',
    });
    expect(await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(randomUUID()), HOJE))).toEqual({
      situacao: 'sem_obra',
    });
    await d.naEmpresa(ctx, (r) => r.obras.arquivar(obra.id));
    expect(await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id), HOJE))).toEqual({
      situacao: 'sem_obra',
    });
  });

  it('edita o dia pela data, inclusive trocando a data', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id, '2026-12-14'), HOJE));
    const editado = await d.naEmpresa(ctx, (r) =>
      editarNoDiario(r, obra.id, '2026-12-14', { data: '2026-12-13', equipe: 7 }, HOJE),
    );
    expect(editado).toMatchObject({ situacao: 'salvo', registro: { data: '2026-12-13', equipe: 7 } });
    expect(await d.naEmpresa(ctx, (r) => registroDaObraAtiva(r, obra.id, '2026-12-14'))).toBeUndefined();
  });

  it('editar para uma data com registro ou no futuro não muda nada', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id, '2026-12-14'), HOJE));
    await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id, '2026-12-15'), HOJE));
    expect(
      await d.naEmpresa(ctx, (r) => editarNoDiario(r, obra.id, '2026-12-15', { data: '2026-12-14' }, HOJE)),
    ).toEqual({ situacao: 'dia_ja_registrado' });
    expect(
      await d.naEmpresa(ctx, (r) => editarNoDiario(r, obra.id, '2026-12-15', { data: '2026-12-20' }, HOJE)),
    ).toEqual({ situacao: 'data_futura' });
    expect(await d.naEmpresa(ctx, (r) => registroDaObraAtiva(r, obra.id, '2026-12-15'))).toMatchObject({
      equipe: 4,
    });
  });

  it('editar dia sem registro ou de obra arquivada volta sem_obra', async () => {
    const { d, ctx, obra } = await empresaComObra();
    expect(
      await d.naEmpresa(ctx, (r) => editarNoDiario(r, obra.id, '2026-12-10', { equipe: 1 }, HOJE)),
    ).toEqual({ situacao: 'sem_obra' });
    await d.naEmpresa(ctx, (r) => registrarNoDiario(r, dia(obra.id), HOJE));
    await d.naEmpresa(ctx, (r) => r.obras.arquivar(obra.id));
    expect(await d.naEmpresa(ctx, (r) => editarNoDiario(r, obra.id, HOJE, { equipe: 1 }, HOJE))).toEqual({
      situacao: 'sem_obra',
    });
    expect(await d.naEmpresa(ctx, (r) => registroDaObraAtiva(r, obra.id, HOJE))).toBeUndefined();
  });

  it('linha do tempo em páginas de 20, do mais novo para o mais antigo', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.naEmpresa(ctx, async (r) => {
      for (let i = 1; i <= 25; i++)
        await registrarNoDiario(r, dia(obra.id, `2026-11-${String(i).padStart(2, '0')}`), HOJE);
    });
    const primeira = await d.naEmpresa(ctx, (r) => linhaDoTempo(r, obra.id));
    expect(primeira?.registros).toHaveLength(DIAS_POR_PAGINA);
    expect(primeira?.registros[0]?.data).toBe('2026-11-25');
    expect(primeira?.proximaAntesDe).toBe('2026-11-06');
    const segunda = await d.naEmpresa(ctx, (r) => linhaDoTempo(r, obra.id, primeira?.proximaAntesDe));
    expect(segunda?.registros.map((x) => x.data)).toEqual([
      '2026-11-05',
      '2026-11-04',
      '2026-11-03',
      '2026-11-02',
      '2026-11-01',
    ]);
    expect(segunda?.proximaAntesDe).toBeUndefined();
  });

  it('linha do tempo com exatamente 20 dias não pede outra página', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.naEmpresa(ctx, async (r) => {
      for (let i = 1; i <= 20; i++)
        await registrarNoDiario(r, dia(obra.id, `2026-11-${String(i).padStart(2, '0')}`), HOJE);
    });
    const pagina = await d.naEmpresa(ctx, (r) => linhaDoTempo(r, obra.id));
    expect(pagina?.registros).toHaveLength(20);
    expect(pagina?.proximaAntesDe).toBeUndefined();
  });

  it('linha do tempo vazia, e undefined para obra arquivada', async () => {
    const { d, ctx, obra } = await empresaComObra();
    expect(await d.naEmpresa(ctx, (r) => linhaDoTempo(r, obra.id))).toEqual({
      registros: [],
      proximaAntesDe: undefined,
    });
    await d.naEmpresa(ctx, (r) => r.obras.arquivar(obra.id));
    expect(await d.naEmpresa(ctx, (r) => linhaDoTempo(r, obra.id))).toBeUndefined();
  });
});
