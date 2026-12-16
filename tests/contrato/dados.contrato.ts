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

    describe('obras', () => {
      async function duasEmpresas(d: Dados) {
        const a = novaConta();
        const b = novaConta();
        await d.criarConta(a);
        await d.criarConta(b);
        return {
          a,
          ctxA: { empresaId: a.empresaId, usuarioId: a.usuarioId },
          ctxB: { empresaId: b.empresaId, usuarioId: b.usuarioId },
        };
      }

      it('cria obra com todos os dados e acha pelo id', async () => {
        const d = criar();
        const { a, ctxA } = await duasEmpresas(d);
        const criada = await d.naEmpresa(ctxA, (r) =>
          r.obras.criar({
            nome: 'Casa de teste',
            endereco: 'Rua Inventada, 1',
            inicio: '2026-09-02',
            valorPrevistoCentavos: 25_000_000_00,
          }),
        );
        expect(criada).toMatchObject({
          empresaId: a.empresaId,
          nome: 'Casa de teste',
          endereco: 'Rua Inventada, 1',
          inicio: '2026-09-02',
          valorPrevistoCentavos: 25_000_000_00,
          criadaPor: a.usuarioId,
          criadaPorNome: 'Pessoa de teste',
          arquivadaEm: null,
        });
        const achada = await d.naEmpresa(ctxA, (r) => r.obras.buscar(criada.id));
        expect(achada).toEqual(criada);
      });

      it('campos opcionais ficam vazios', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        const nova = { nome: 'Só o nome', inicio: '2026-12-01' };
        const obra = await d.naEmpresa(ctxA, (r) => r.obras.criar(nova));
        expect(obra).toMatchObject({ endereco: null, valorPrevistoCentavos: null, inicio: '2026-12-01' });
      });

      it('busca com id que não é uuid devolve undefined sem erro', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (r) => r.obras.buscar('nao-e-uuid'))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.obras.arquivar('nao-e-uuid'))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.obras.alterar('nao-e-uuid', { nome: 'x' }))).toBeUndefined();
      });

      it('altera só os campos enviados', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        const obra = await d.naEmpresa(ctxA, (r) =>
          r.obras.criar({ nome: 'Antes', endereco: 'Rua A', inicio: '2026-01-10' }),
        );
        const alterada = await d.naEmpresa(ctxA, (r) =>
          r.obras.alterar(obra.id, { nome: 'Depois', valorPrevistoCentavos: 1000 }),
        );
        expect(alterada).toMatchObject({
          nome: 'Depois',
          endereco: 'Rua A',
          inicio: '2026-01-10',
          valorPrevistoCentavos: 1000,
        });
      });

      it('arquivar tira a obra das ativas, mas não apaga', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        const nova = { nome: 'Vai arquivar', inicio: '2026-01-10' };
        const obra = await d.naEmpresa(ctxA, (r) => r.obras.criar(nova));
        expect(await d.naEmpresa(ctxA, (r) => r.obras.contarAtivas())).toBe(1);

        expect(await d.naEmpresa(ctxA, (r) => r.obras.arquivar(obra.id))).toBe(true);
        expect(await d.naEmpresa(ctxA, (r) => r.obras.arquivar(obra.id))).toBe(false);

        expect(await d.naEmpresa(ctxA, (r) => r.obras.contarAtivas())).toBe(0);
        expect(await d.naEmpresa(ctxA, (r) => r.obras.listarAtivas())).toEqual([]);
        const todas = await d.naEmpresa(ctxA, (r) => r.obras.listar());
        expect(todas.map((o) => o.id)).toEqual([obra.id]);
        expect(todas[0]?.arquivadaEm).toBeInstanceOf(Date);
      });

      it('lista ativas da mais nova para a mais antiga', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Primeira', inicio: '2026-01-10' }));
        await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Segunda', inicio: '2026-01-11' }));
        const ativas = await d.naEmpresa(ctxA, (r) => r.obras.listarAtivas());
        expect(ativas.map((o) => o.nome)).toEqual(['Segunda', 'Primeira']);
      });

      it('outra empresa não lê, não altera e não arquiva a obra', async () => {
        const d = criar();
        const { ctxA, ctxB } = await duasEmpresas(d);
        const obra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Da A', inicio: '2026-01-10' }));

        expect(await d.naEmpresa(ctxB, (r) => r.obras.buscar(obra.id))).toBeUndefined();
        const invasao = { nome: 'invasão' };
        expect(await d.naEmpresa(ctxB, (r) => r.obras.alterar(obra.id, invasao))).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (r) => r.obras.arquivar(obra.id))).toBe(false);
        expect(await d.naEmpresa(ctxB, (r) => r.obras.contarAtivas())).toBe(0);

        const daA = await d.naEmpresa(ctxA, (r) => r.obras.buscar(obra.id));
        expect(daA).toMatchObject({ nome: 'Da A', arquivadaEm: null });
      });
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
