import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { criarObraDentroDoLimite, planoDaEmpresa, podeCriarObra } from '@/dominio/regras/obras';
import { OBRAS_ATIVAS_NO_FREE } from '@/dominio/regras/planos';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

const DIA = 24 * 60 * 60 * 1000;

async function empresaDeTeste() {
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
  return { d, empresaId, ctx: { empresaId, usuarioId } };
}

describe('regras de obras', () => {
  it('o Grátis permite 3 obras ativas e o Pro não tem limite', () => {
    expect(OBRAS_ATIVAS_NO_FREE).toBe(3);
    expect(podeCriarObra(2, 'free')).toBe(true);
    expect(podeCriarObra(3, 'free')).toBe(false);
    expect(podeCriarObra(50, 'pro')).toBe(true);
  });

  it('no Grátis cria 3 obras e barra a 4ª', async () => {
    const { d, ctx } = await empresaDeTeste();
    for (const nome of ['Casa 1', 'Casa 2', 'Casa 3']) {
      const r = await d.naEmpresa(ctx, (repos) => criarObraDentroDoLimite(repos, { nome }));
      expect(r.ok).toBe(true);
    }
    const quarta = await d.naEmpresa(ctx, (repos) => criarObraDentroDoLimite(repos, { nome: 'Casa 4' }));
    expect(quarta).toMatchObject({ ok: false, motivo: 'limite_do_plano' });
    expect(await d.naEmpresa(ctx, (r) => r.obras.contarAtivas())).toBe(3);
  });

  it('depois de arquivar uma obra, libera criar outra', async () => {
    const { d, ctx } = await empresaDeTeste();
    const ids: string[] = [];
    for (const nome of ['Casa 1', 'Casa 2', 'Casa 3']) {
      const r = await d.naEmpresa(ctx, (repos) => criarObraDentroDoLimite(repos, { nome }));
      if (r.ok) ids.push(r.obra.id);
    }
    await d.naEmpresa(ctx, (r) => r.obras.arquivar(ids[0]!));
    const outra = await d.naEmpresa(ctx, (repos) => criarObraDentroDoLimite(repos, { nome: 'Outra' }));
    expect(outra.ok).toBe(true);
  });

  it('no Pro cria a 4ª obra', async () => {
    const { d, ctx, empresaId } = await empresaDeTeste();
    d.mudarAssinatura(empresaId, {
      plano: 'pro',
      situacao: 'ativa',
      testeAte: null,
      pagoAte: new Date(Date.now() + 30 * DIA),
    });
    for (const nome of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4']) {
      const r = await d.naEmpresa(ctx, (repos) => criarObraDentroDoLimite(repos, { nome }));
      expect(r.ok).toBe(true);
    }
  });

  it('quando o Pro acaba, as obras além da 3ª ficam só para consulta', async () => {
    const { d, ctx, empresaId } = await empresaDeTeste();
    d.mudarAssinatura(empresaId, {
      plano: 'pro',
      situacao: 'ativa',
      testeAte: null,
      pagoAte: new Date(Date.now() + DIA),
    });
    const ids: string[] = [];
    for (const nome of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4', 'Casa 5']) {
      const r = await d.naEmpresa(ctx, (repos) => criarObraDentroDoLimite(repos, { nome }));
      if (r.ok) ids.push(r.obra.id);
    }
    expect(await d.naEmpresa(ctx, (r) => planoDaEmpresa(r))).toEqual({
      plano: 'pro',
      limiteDeObras: null,
      soConsulta: new Set(),
      testeUsado: false,
    });

    d.mudarAssinatura(empresaId, {
      plano: 'pro',
      situacao: 'cancelada',
      testeAte: null,
      pagoAte: new Date(Date.now() - 10 * DIA),
    });
    expect(await d.naEmpresa(ctx, (r) => planoDaEmpresa(r))).toEqual({
      plano: 'free',
      limiteDeObras: 3,
      soConsulta: new Set([ids[3], ids[4]]),
      testeUsado: false,
    });
  });

  it('marca o teste como usado quando a empresa já teve o teste do Pro', async () => {
    const { d, ctx, empresaId } = await empresaDeTeste();
    expect((await d.naEmpresa(ctx, (r) => planoDaEmpresa(r))).testeUsado).toBe(false);
    d.mudarAssinatura(empresaId, {
      plano: 'pro',
      situacao: 'cancelada',
      testeAte: new Date(Date.now() - 20 * DIA),
      pagoAte: null,
    });
    const plano = await d.naEmpresa(ctx, (r) => planoDaEmpresa(r));
    expect(plano.plano).toBe('free');
    expect(plano.testeUsado).toBe(true);
  });
});
