import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { criarObraDentroDoLimite, limiteDeObrasAtivas, podeCriarObra } from '@/dominio/regras/obras';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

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
  return { d, ctx: { empresaId, usuarioId } };
}

describe('regras de obras', () => {
  it('o plano Essencial permite uma obra ativa', () => {
    expect(limiteDeObrasAtivas('essencial')).toBe(1);
    expect(podeCriarObra(0)).toBe(true);
    expect(podeCriarObra(1)).toBe(false);
  });

  it('cria a primeira obra e barra a segunda, dizendo qual está ativa', async () => {
    const { d, ctx } = await empresaDeTeste();
    const primeira = await d.naEmpresa(ctx, (r) => criarObraDentroDoLimite(r.obras, { nome: 'Casa Teste' }));
    expect(primeira.ok).toBe(true);

    const segunda = await d.naEmpresa(ctx, (r) => criarObraDentroDoLimite(r.obras, { nome: 'Outra' }));
    expect(segunda).toEqual({
      ok: false,
      motivo: 'limite_do_plano',
      obraAtiva: { id: primeira.ok ? primeira.obra.id : '', nome: 'Casa Teste' },
    });
    expect(await d.naEmpresa(ctx, (r) => r.obras.contarAtivas())).toBe(1);
  });

  it('depois de arquivar a obra ativa, libera criar outra', async () => {
    const { d, ctx } = await empresaDeTeste();
    const primeira = await d.naEmpresa(ctx, (r) => criarObraDentroDoLimite(r.obras, { nome: 'Casa Teste' }));
    if (!primeira.ok) throw new Error('a primeira obra deveria ser criada');
    await d.naEmpresa(ctx, (r) => r.obras.arquivar(primeira.obra.id));

    const segunda = await d.naEmpresa(ctx, (r) => criarObraDentroDoLimite(r.obras, { nome: 'Outra' }));
    expect(segunda.ok).toBe(true);
  });
});
