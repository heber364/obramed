/**
 * Testes de contrato das portas de dados (src/dominio/repositorios.ts).
 * TODO adaptador precisa passar aqui: hoje o Postgres e o em memória.
 * Um adaptador novo (outro banco, outra biblioteca) só entra se passar.
 */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Dados, NovaConta } from '@/dominio/repositorios';

function novaConta(): NovaConta {
  const usuarioId = randomUUID();
  return {
    usuarioId,
    empresaId: randomUUID(),
    email: `${usuarioId}@teste.invalid`,
    nome: 'Pessoa de teste',
    senhaHash: 'hash-de-teste',
    nomeEmpresa: 'Empresa de teste',
  };
}

export function testarContratoDeDados(nome: string, criar: () => Dados): void {
  describe(`contrato de dados: ${nome}`, () => {
    it('cria conta e acha o usuário pelo e-mail', async () => {
      const d = criar();
      const conta = novaConta();
      expect(await d.criarConta(conta)).toBe('criada');
      const usuario = await d.usuarios.buscarPorEmail(conta.email);
      expect(usuario).toMatchObject({ id: conta.usuarioId, email: conta.email, senhaHash: conta.senhaHash });
      expect(await d.empresasDoUsuario(conta.usuarioId)).toEqual([conta.empresaId]);
    });

    it('recusa e-mail repetido sem criar nada pela metade', async () => {
      const d = criar();
      const conta = novaConta();
      await d.criarConta(conta);
      const repetida = { ...novaConta(), email: conta.email };
      expect(await d.criarConta(repetida)).toBe('email_em_uso');
      expect(await d.empresasDoUsuario(repetida.usuarioId)).toEqual([]);
    });

    it('obras de uma empresa não aparecem para outra', async () => {
      const d = criar();
      const a = novaConta();
      const b = novaConta();
      await d.criarConta(a);
      await d.criarConta(b);
      const ctxA = { empresaId: a.empresaId, usuarioId: a.usuarioId };
      const ctxB = { empresaId: b.empresaId, usuarioId: b.usuarioId };

      const obraA = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Casa da A' }));
      await d.naEmpresa(ctxB, (r) => r.obras.criar({ nome: 'Casa da B' }));
      expect(obraA.empresaId).toBe(a.empresaId);

      const vistasPorA = await d.naEmpresa(ctxA, (r) => r.obras.listar());
      expect(vistasPorA.map((o) => o.nome)).toEqual(['Casa da A']);
      const vistasPorB = await d.naEmpresa(ctxB, (r) => r.obras.listar());
      expect(vistasPorB.map((o) => o.nome)).toEqual(['Casa da B']);
    });

    it('guarda, acha e remove sessões', async () => {
      const d = criar();
      const conta = novaConta();
      await d.criarConta(conta);
      const sessao = {
        idHash: randomUUID().replaceAll('-', ''),
        usuarioId: conta.usuarioId,
        empresaId: conta.empresaId,
        expiraEm: new Date(Date.now() + 60_000),
      };
      await d.sessoes.criar(sessao);
      const achada = await d.sessoes.buscar(sessao.idHash);
      expect(achada?.usuarioId).toBe(conta.usuarioId);
      expect(achada?.expiraEm.getTime()).toBe(sessao.expiraEm.getTime());
      await d.sessoes.remover(sessao.idHash);
      expect(await d.sessoes.buscar(sessao.idHash)).toBeUndefined();
    });

    it('conta, registra e limpa tentativas de login por chave', async () => {
      const d = criar();
      const chave = `email:${randomUUID()}`;
      const outra = `ip:${randomUUID()}`;
      const desde = new Date(Date.now() - 60_000);
      await d.tentativasLogin.registrar([chave, chave, outra]);
      expect(await d.tentativasLogin.contarDesde([chave, outra], desde)).toEqual({ [chave]: 2, [outra]: 1 });
      await d.tentativasLogin.limpar(chave);
      expect(await d.tentativasLogin.contarDesde([chave], desde)).toEqual({ [chave]: 0 });
    });
  });
}
