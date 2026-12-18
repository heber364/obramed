import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { NovoRegistroDoDiario } from '@/dominio/entidades';
import { registrarNoDiario, registroDaObraAtiva } from '@/dominio/regras/diario';
import {
  cadastrarNaEquipe,
  editarNaEquipe,
  equipeParaRepetir,
  FUNCOES_SUGERIDAS,
  limparPessoa,
  PESSOAS_NA_EQUIPE_MAXIMO,
  quemVeioNoDia,
  salvarQuemVeio,
  porDeVoltaNaEquipe,
  tirarDaEquipe,
} from '@/dominio/regras/equipe';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

// Regras da equipe da conta e de "Quem veio hoje" (#73).

const HOJE = '2026-12-16';

async function cenario() {
  const d = criarDadosEmMemoria();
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
  const ctx = { empresaId, usuarioId };
  const obra = await d.naEmpresa(ctx, (r) => r.obras.criar({ nome: 'Casa Teste' }));
  const naEmpresa = <T>(fn: Parameters<typeof d.naEmpresa<T>>[1]) => d.naEmpresa(ctx, fn);
  return { d, ctx, obra, naEmpresa };
}

const dia = (obraId: string, data = HOJE, equipe = 4): NovoRegistroDoDiario => ({
  obraId,
  data,
  clima: 'sol',
  equipe,
  servicos: 'Alvenaria do muro dos fundos',
});

async function pessoa(c: Awaited<ReturnType<typeof cenario>>, nome: string, funcao: string) {
  const r = await c.naEmpresa((repos) => cadastrarNaEquipe(repos, { nome, funcao }));
  if (r.situacao !== 'salva') throw new Error(r.situacao);
  return r.pessoa;
}

describe('cadastro da equipe (#73)', () => {
  it('chips de função na ordem do design', () => {
    expect(FUNCOES_SUGERIDAS).toEqual([
      'Mestre de obras',
      'Pedreiro',
      'Servente',
      'Eletricista',
      'Encanador',
      'Carpinteiro',
      'Armador',
      'Pintor',
    ]);
  });

  it('limpa espaços e recusa nome ou função vazios ou longos', () => {
    expect(limparPessoa({ nome: ' Zé Carlos ', funcao: ' Pedreiro' })).toEqual({
      nome: 'Zé Carlos',
      funcao: 'Pedreiro',
    });
    expect(limparPessoa({ nome: '  ', funcao: 'Pedreiro' })).toBeNull();
    expect(limparPessoa({ nome: 'Ana', funcao: '' })).toBeNull();
    expect(limparPessoa({ nome: 'a'.repeat(81), funcao: 'Pedreiro' })).toBeNull();
    expect(limparPessoa({ nome: 'Ana', funcao: 'f'.repeat(61) })).toBeNull();
  });

  it('cadastra, edita e tira da equipe', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé Carlos', 'Pedreiro');
    expect(
      await c.naEmpresa((r) => editarNaEquipe(r, ze.id, { nome: 'Zé', funcao: 'Mestre de obras' })),
    ).toMatchObject({ situacao: 'salva', pessoa: { nome: 'Zé', funcao: 'Mestre de obras' } });
    expect(await c.naEmpresa((r) => editarNaEquipe(r, ze.id, { nome: '', funcao: 'X' }))).toEqual({
      situacao: 'invalida',
    });
    expect(await c.naEmpresa((r) => tirarDaEquipe(r, ze.id))).toBe(true);
    expect(await c.naEmpresa((r) => r.equipe.listar())).toEqual([]);
    expect(await c.naEmpresa((r) => editarNaEquipe(r, ze.id, { nome: 'Zé', funcao: 'Pedreiro' }))).toEqual({
      situacao: 'sem_pessoa',
    });
    expect(await c.naEmpresa((r) => tirarDaEquipe(r, ze.id))).toBe(false);
    expect(await c.naEmpresa((r) => porDeVoltaNaEquipe(r, ze.id))).toBe('voltou');
    expect(await c.naEmpresa((r) => porDeVoltaNaEquipe(r, ze.id))).toBe('sem_pessoa');
  });

  it(`a equipe vai até ${PESSOAS_NA_EQUIPE_MAXIMO} pessoas na equipe`, async () => {
    const c = await cenario();
    await c.naEmpresa(async (r) => {
      for (let i = 0; i < PESSOAS_NA_EQUIPE_MAXIMO; i++)
        await r.equipe.criar({ nome: `P${i}`, funcao: 'Servente' });
    });
    expect(await c.naEmpresa((r) => cadastrarNaEquipe(r, { nome: 'Mais um', funcao: 'Servente' }))).toEqual({
      situacao: 'equipe_cheia',
    });
    const fora = await c.naEmpresa(async (r) => {
      const [primeira] = await r.equipe.listar();
      await r.equipe.arquivar(primeira!.id);
      await r.equipe.criar({ nome: 'Entrou no lugar', funcao: 'Servente' });
      return primeira!;
    });
    expect(await c.naEmpresa((r) => porDeVoltaNaEquipe(r, fora.id))).toBe('equipe_cheia');
  });
});

describe('quem veio no dia (#73)', () => {
  it('sem ninguém marcado, o número que já existe vira todo "outros sem cadastro"', async () => {
    const c = await cenario();
    await c.naEmpresa((r) => registrarNoDiario(r, dia(c.obra.id), HOJE));
    expect(await c.naEmpresa((r) => quemVeioNoDia(r, c.obra.id, HOJE))).toEqual({ pessoas: [], avulsos: 4 });
    expect(await c.naEmpresa((r) => quemVeioNoDia(r, c.obra.id, '2026-12-01'))).toBeUndefined();
  });

  it('marcados mais avulsos viram o número da equipe', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé', 'Pedreiro');
    const ana = await pessoa(c, 'Ana', 'Servente');
    await c.naEmpresa((r) => registrarNoDiario(r, dia(c.obra.id), HOJE));
    expect(
      await c.naEmpresa((r) =>
        salvarQuemVeio(r, c.obra.id, HOJE, { pessoaIds: [ze.id, ana.id, ze.id], avulsos: 1 }),
      ),
    ).toBe('salva');
    expect((await c.naEmpresa((r) => registroDaObraAtiva(r, c.obra.id, HOJE)))?.equipe).toBe(3);
    expect(await c.naEmpresa((r) => quemVeioNoDia(r, c.obra.id, HOJE))).toEqual({
      pessoas: [
        { pessoaId: ana.id, funcao: 'Servente' },
        { pessoaId: ze.id, funcao: 'Pedreiro' },
      ],
      avulsos: 1,
    });
  });

  it('trocar a função ou tirar da equipe não muda o dia antigo', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé', 'Pedreiro');
    await c.naEmpresa((r) => registrarNoDiario(r, dia(c.obra.id, '2026-12-15'), HOJE));
    await c.naEmpresa((r) => salvarQuemVeio(r, c.obra.id, '2026-12-15', { pessoaIds: [ze.id], avulsos: 0 }));
    await c.naEmpresa((r) => editarNaEquipe(r, ze.id, { nome: 'Zé', funcao: 'Mestre de obras' }));
    await c.naEmpresa((r) => tirarDaEquipe(r, ze.id));
    expect((await c.naEmpresa((r) => quemVeioNoDia(r, c.obra.id, '2026-12-15')))?.pessoas).toEqual([
      { pessoaId: ze.id, funcao: 'Pedreiro' },
    ]);
    // Editar o dia antigo mantém quem já estava, mesmo tirado da equipe.
    expect(
      await c.naEmpresa((r) =>
        salvarQuemVeio(r, c.obra.id, '2026-12-15', { pessoaIds: [ze.id], avulsos: 2 }),
      ),
    ).toBe('salva');
    // Mas quem foi tirado não entra num dia novo.
    await c.naEmpresa((r) => registrarNoDiario(r, dia(c.obra.id), HOJE));
    expect(
      await c.naEmpresa((r) => salvarQuemVeio(r, c.obra.id, HOJE, { pessoaIds: [ze.id], avulsos: 0 })),
    ).toBe('lista_invalida');
  });

  it('pessoa que não é da empresa, avulsos inválidos, dia sem registro ou obra arquivada não salvam', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé', 'Pedreiro');
    expect(
      await c.naEmpresa((r) => salvarQuemVeio(r, c.obra.id, HOJE, { pessoaIds: [ze.id], avulsos: 0 })),
    ).toBe('sem_registro');
    await c.naEmpresa((r) => registrarNoDiario(r, dia(c.obra.id), HOJE));
    for (const quem of [
      { pessoaIds: [randomUUID()], avulsos: 0 },
      { pessoaIds: [], avulsos: -1 },
      { pessoaIds: [], avulsos: 1.5 },
      { pessoaIds: [ze.id], avulsos: 999 },
    ])
      expect(await c.naEmpresa((r) => salvarQuemVeio(r, c.obra.id, HOJE, quem))).toBe('lista_invalida');
    expect((await c.naEmpresa((r) => registroDaObraAtiva(r, c.obra.id, HOJE)))?.equipe).toBe(4);
    await c.naEmpresa((r) => r.obras.arquivar(c.obra.id));
    expect(await c.naEmpresa((r) => salvarQuemVeio(r, c.obra.id, HOJE, { pessoaIds: [], avulsos: 1 }))).toBe(
      'sem_registro',
    );
  });

  it('"Mesma equipe de ontem" pega o último dia com alguém marcado, só quem ainda está na equipe', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé', 'Pedreiro');
    const ana = await pessoa(c, 'Ana', 'Servente');
    const bia = await pessoa(c, 'Bia', 'Pintor');
    for (const data of ['2026-12-12', '2026-12-14', '2026-12-15'])
      await c.naEmpresa((r) => registrarNoDiario(r, dia(c.obra.id, data), HOJE));
    await c.naEmpresa((r) => salvarQuemVeio(r, c.obra.id, '2026-12-12', { pessoaIds: [bia.id], avulsos: 0 }));
    await c.naEmpresa((r) =>
      salvarQuemVeio(r, c.obra.id, '2026-12-14', { pessoaIds: [ze.id, ana.id], avulsos: 3 }),
    );
    await c.naEmpresa((r) => tirarDaEquipe(r, ana.id));
    // O dia 15 só tem o número, então hoje repete o dia 14, sem a Ana.
    expect(await c.naEmpresa((r) => equipeParaRepetir(r, c.obra.id, HOJE))).toEqual([ze.id]);
    expect(await c.naEmpresa((r) => equipeParaRepetir(r, c.obra.id, '2026-12-12'))).toEqual([]);
  });
});
