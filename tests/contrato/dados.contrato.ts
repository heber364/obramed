/**
 * Testes de contrato das portas de dados (src/dominio/repositorios.ts).
 * TODO adaptador precisa passar aqui: hoje o Postgres e o em memória.
 * Um adaptador novo (outro banco, outra biblioteca) só entra se passar.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hojeEmSaoPaulo } from '@/lib/datas';
import type {
  Arquivo,
  Assinatura,
  EventoDeCobranca,
  NovoArquivo,
  NovoLancamento,
  NovoRegistroDoDiario,
  Obra,
  TotalPorCategoria,
} from '@/dominio/entidades';
import type { Dados, NovaConta } from '@/dominio/repositorios';
import {
  AssinaturaEmOutraSituacao,
  LimiteDoPlano,
  ObraSoConsulta,
  SoODonoMudaOPlano,
  TesteJaUsado,
} from '@/dominio/regras/planos';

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

/** Faz o papel da cobrança nos testes: a app não muda assinatura. */
export type MudarAssinatura = (d: Dados, empresaId: string, a: Assinatura) => Promise<void>;

export function testarContratoDeDados(
  nome: string,
  criar: () => Dados,
  mudarAssinatura: MudarAssinatura,
): void {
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

    describe('lançamentos', () => {
      async function obraComDuasEmpresas(d: Dados) {
        const a = novaConta();
        const b = novaConta();
        await d.criarConta(a);
        await d.criarConta(b);
        const ctxA = { empresaId: a.empresaId, usuarioId: a.usuarioId };
        const ctxB = { empresaId: b.empresaId, usuarioId: b.usuarioId };
        const obra = await d.naEmpresa(ctxA, (r) =>
          r.obras.criar({ nome: 'Obra da A', inicio: '2026-12-01' }),
        );
        const obraDaB = await d.naEmpresa(ctxB, (r) =>
          r.obras.criar({ nome: 'Obra da B', inicio: '2026-12-01' }),
        );
        return { a, ctxA, ctxB, obra, obraDaB };
      }

      const despesa = (obraId: string, extra: Partial<NovoLancamento> = {}): NovoLancamento => ({
        obraId,
        tipo: 'despesa',
        categoria: 'material',
        valorCentavos: 1_480_00,
        data: '2026-12-10',
        descricao: 'Cimento e areia',
        ...extra,
      });

      it('lança despesa e acha pelo id, com quem lançou', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const criado = await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id)));
        expect(criado).toMatchObject({
          empresaId: a.empresaId,
          obraId: obra.id,
          tipo: 'despesa',
          categoria: 'material',
          valorCentavos: 1_480_00,
          data: '2026-12-10',
          descricao: 'Cimento e areia',
          criadoPor: a.usuarioId,
          criadoPorNome: 'Pessoa de teste',
          alteradoPor: null,
          alteradoEm: null,
        });
        expect(criado?.criadoEm).toBeInstanceOf(Date);
        const achado = await d.naEmpresa(ctxA, (r) => r.lancamentos.buscar(criado!.id));
        expect(achado).toEqual(criado);
      });

      it('descrição é opcional', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const semDescricao = { ...despesa(obra.id), descricao: undefined };
        const criado = await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(semDescricao));
        expect(criado?.descricao).toBeNull();
      });

      it('não lança em obra que não existe ou é de outra empresa', async () => {
        const d = criar();
        const { ctxA, obraDaB } = await obraComDuasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obraDaB.id)))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(randomUUID())))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa('nao-e-uuid')))).toBeUndefined();
        // A transação continua usável depois da recusa.
        const resultado = await d.naEmpresa(ctxA, async (r) => {
          await r.lancamentos.criar(despesa(obraDaB.id));
          return r.obras.contarAtivas();
        });
        expect(resultado).toBe(1);
      });

      it('lista do mais novo para o mais antigo e filtra por período, tipo e categoria', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        // Um lançamento por transação, como na tela.
        const novos: NovoLancamento[] = [
          despesa(obra.id, { data: '2026-11-30', descricao: 'Novembro' }),
          despesa(obra.id, { data: '2026-12-02', descricao: 'Dia 2, primeiro' }),
          despesa(obra.id, { data: '2026-12-02', descricao: 'Dia 2, segundo' }),
          despesa(obra.id, { data: '2026-12-05', categoria: 'outros', descricao: 'Outra despesa' }),
          {
            ...despesa(obra.id, { data: '2026-12-20', descricao: 'Outra receita' }),
            tipo: 'receita',
            categoria: 'outros',
          },
        ];
        for (const novo of novos) await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(novo));

        const dezembro = { obraId: obra.id, de: '2026-12-01', ate: '2026-12-31' };
        const doMes = await d.naEmpresa(ctxA, (r) => r.lancamentos.listar(dezembro));
        expect(doMes.map((l) => l.descricao)).toEqual([
          'Outra receita',
          'Outra despesa',
          'Dia 2, segundo',
          'Dia 2, primeiro',
        ]);

        const outrasDespesas = await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.listar({ ...dezembro, tipo: 'despesa', categoria: 'outros' }),
        );
        expect(outrasDespesas.map((l) => l.descricao)).toEqual(['Outra despesa']);

        const tudo = await d.naEmpresa(ctxA, (r) => r.lancamentos.listar({ obraId: obra.id }));
        expect(tudo).toHaveLength(5);
      });

      it('soma por tipo e categoria, sem os excluídos', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const totais = await d.naEmpresa(ctxA, async (r) => {
          await r.lancamentos.criar(despesa(obra.id, { valorCentavos: 100_00 }));
          await r.lancamentos.criar(despesa(obra.id, { valorCentavos: 250_50 }));
          const excluido = await r.lancamentos.criar(despesa(obra.id, { valorCentavos: 9_999_00 }));
          await r.lancamentos.excluir(excluido!.id);
          await r.lancamentos.criar(despesa(obra.id, { categoria: 'mao_de_obra', valorCentavos: 800_00 }));
          await r.lancamentos.criar({ ...despesa(obra.id), tipo: 'receita', categoria: 'parcela_caixa' });
          return r.lancamentos.totaisPorCategoria({ obraId: obra.id });
        });
        const ordenar = (t: TotalPorCategoria[]) =>
          [...t].sort((x, y) => `${x.tipo}${x.categoria}`.localeCompare(`${y.tipo}${y.categoria}`));
        expect(ordenar(totais)).toEqual([
          { tipo: 'despesa', categoria: 'mao_de_obra', quantidade: 1, totalCentavos: 800_00 },
          { tipo: 'despesa', categoria: 'material', quantidade: 2, totalCentavos: 350_50 },
          { tipo: 'receita', categoria: 'parcela_caixa', quantidade: 1, totalCentavos: 1_480_00 },
        ]);
        const vazio = await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.totaisPorCategoria({ obraId: obra.id, de: '2027-01-01' }),
        );
        expect(vazio).toEqual([]);
      });

      it('altera só os campos enviados e guarda quem alterou', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const criado = await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id)));
        const alterado = await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.alterar(criado!.id, { valorCentavos: 1_500_00, descricao: null }),
        );
        expect(alterado).toMatchObject({
          categoria: 'material',
          data: '2026-12-10',
          valorCentavos: 1_500_00,
          descricao: null,
          alteradoPor: a.usuarioId,
          alteradoPorNome: 'Pessoa de teste',
        });
        expect(alterado?.alteradoEm).toBeInstanceOf(Date);
      });

      it('excluir tira das leituras e não deixa alterar nem excluir de novo', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const criado = await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id)));
        const id = criado!.id;
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.excluir(id))).toBe(true);
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.excluir(id))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.buscar(id))).toBeUndefined();
        expect(
          await d.naEmpresa(ctxA, (r) => r.lancamentos.alterar(id, { valorCentavos: 1 })),
        ).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.listar({ obraId: obra.id }))).toEqual([]);
      });

      it('id que não é uuid devolve vazio sem erro', async () => {
        const d = criar();
        const { ctxA } = await obraComDuasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.buscar('nao-e-uuid'))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.excluir('nao-e-uuid'))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.alterar('nao-e-uuid', {}))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.listar({ obraId: 'nao-e-uuid' }))).toEqual([]);
        const totais = await d.naEmpresa(ctxA, (r) => r.lancamentos.totaisPorCategoria({ obraId: 'x' }));
        expect(totais).toEqual([]);
      });

      it('outra empresa não lê, não altera, não exclui e não soma o lançamento', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await obraComDuasEmpresas(d);
        const criado = await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id)));
        const id = criado!.id;

        expect(await d.naEmpresa(ctxB, (r) => r.lancamentos.buscar(id))).toBeUndefined();
        expect(
          await d.naEmpresa(ctxB, (r) => r.lancamentos.alterar(id, { valorCentavos: 1 })),
        ).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (r) => r.lancamentos.excluir(id))).toBe(false);
        expect(await d.naEmpresa(ctxB, (r) => r.lancamentos.listar({ obraId: obra.id }))).toEqual([]);
        const totaisB = await d.naEmpresa(ctxB, (r) => r.lancamentos.totaisPorCategoria({ obraId: obra.id }));
        expect(totaisB).toEqual([]);

        const daA = await d.naEmpresa(ctxA, (r) => r.lancamentos.buscar(id));
        expect(daA).toMatchObject({ valorCentavos: 1_480_00, alteradoPor: null });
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

    describe('despesa ligada a uma etapa (issue 105)', () => {
      async function obraComEtapas(d: Dados) {
        const a = novaConta();
        const b = novaConta();
        await d.criarConta(a);
        await d.criarConta(b);
        const ctxA = { empresaId: a.empresaId, usuarioId: a.usuarioId };
        const ctxB = { empresaId: b.empresaId, usuarioId: b.usuarioId };
        const obra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Obra da A' }));
        const outraObra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Outra obra da A' }));
        const obraDaB = await d.naEmpresa(ctxB, (r) => r.obras.criar({ nome: 'Obra da B' }));
        const [fundacao, alvenaria] = (await d.naEmpresa(ctxA, (r) =>
          r.etapas.salvarLista(obra.id, [
            { nome: 'Fundação', peso: 40 },
            { nome: 'Alvenaria', peso: 60 },
          ]),
        ))!;
        const [daOutraObra] = (await d.naEmpresa(ctxA, (r) =>
          r.etapas.salvarLista(outraObra.id, [{ nome: 'Cobertura', peso: 100 }]),
        ))!;
        const [daB] = (await d.naEmpresa(ctxB, (r) =>
          r.etapas.salvarLista(obraDaB.id, [{ nome: 'Fundação', peso: 100 }]),
        ))!;
        return {
          ctxA,
          ctxB,
          obra,
          obraDaB,
          fundacao: fundacao!,
          alvenaria: alvenaria!,
          daOutraObra: daOutraObra!,
          daB: daB!,
        };
      }

      const despesa = (obraId: string, extra: Partial<NovoLancamento> = {}): NovoLancamento => ({
        obraId,
        tipo: 'despesa',
        categoria: 'material',
        valorCentavos: 1_000_00,
        data: '2026-12-10',
        ...extra,
      });

      it('lança despesa com etapa e sem etapa, com o nome da etapa', async () => {
        const d = criar();
        const { ctxA, obra, alvenaria } = await obraComEtapas(d);
        const comEtapa = await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.criar(despesa(obra.id, { etapaId: alvenaria.id })),
        );
        expect(comEtapa).toMatchObject({ etapaId: alvenaria.id, etapaNome: 'Alvenaria' });
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.buscar(comEtapa!.id))).toEqual(comEtapa);
        const semEtapa = await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id)));
        expect(semEtapa).toMatchObject({ etapaId: null, etapaNome: null });
      });

      it('não aceita etapa de outra obra nem de outra empresa, ao lançar e ao alterar', async () => {
        const d = criar();
        const { ctxA, obra, daOutraObra, daB } = await obraComEtapas(d);
        for (const etapaId of [daOutraObra.id, daB.id, 'nao-e-uuid']) {
          expect(
            await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id, { etapaId }))),
          ).toBeUndefined();
        }
        const lancado = await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id)));
        for (const etapaId of [daOutraObra.id, daB.id]) {
          expect(
            await d.naEmpresa(ctxA, (r) => r.lancamentos.alterar(lancado!.id, { etapaId })),
          ).toBeUndefined();
        }
        expect((await d.naEmpresa(ctxA, (r) => r.lancamentos.buscar(lancado!.id)))?.etapaId).toBeNull();
      });

      it('receita com etapa é recusada', async () => {
        const d = criar();
        const { ctxA, obra, fundacao } = await obraComEtapas(d);
        await expect(
          d.naEmpresa(ctxA, (r) =>
            r.lancamentos.criar(
              despesa(obra.id, { tipo: 'receita', categoria: 'parcela_caixa', etapaId: fundacao.id }),
            ),
          ),
        ).rejects.toThrow(/lancamentos_etapa_so_em_despesa/);
      });

      it('alterar troca e tira a etapa; sem etapaId, a etapa fica como está', async () => {
        const d = criar();
        const { ctxA, obra, fundacao, alvenaria } = await obraComEtapas(d);
        const l = await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.criar(despesa(obra.id, { etapaId: fundacao.id })),
        );
        const outroCampo = await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.alterar(l!.id, { descricao: 'Areia' }),
        );
        expect(outroCampo).toMatchObject({ descricao: 'Areia', etapaId: fundacao.id });
        const trocada = await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.alterar(l!.id, { etapaId: alvenaria.id }),
        );
        expect(trocada).toMatchObject({ etapaId: alvenaria.id, etapaNome: 'Alvenaria' });
        const tirada = await d.naEmpresa(ctxA, (r) => r.lancamentos.alterar(l!.id, { etapaId: null }));
        expect(tirada).toMatchObject({ etapaId: null, etapaNome: null });
      });

      it('renomear a etapa muda o nome nas despesas antigas, e arquivar mantém a etapa nelas', async () => {
        const d = criar();
        const { ctxA, obra, fundacao, alvenaria } = await obraComEtapas(d);
        const l = await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.criar(despesa(obra.id, { etapaId: alvenaria.id })),
        );
        await d.naEmpresa(ctxA, (r) =>
          r.etapas.salvarLista(obra.id, [
            { id: fundacao.id, nome: 'Fundação', peso: 40 },
            { id: alvenaria.id, nome: 'Alvenaria e reboco', peso: 60 },
          ]),
        );
        expect((await d.naEmpresa(ctxA, (r) => r.lancamentos.buscar(l!.id)))?.etapaNome).toBe(
          'Alvenaria e reboco',
        );
        // Tira a Alvenaria da lista: ela é arquivada, não apagada.
        await d.naEmpresa(ctxA, (r) =>
          r.etapas.salvarLista(obra.id, [{ id: fundacao.id, nome: 'Fundação', peso: 100 }]),
        );
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.buscar(l!.id))).toMatchObject({
          etapaId: alvenaria.id,
          etapaNome: 'Alvenaria e reboco',
        });
      });

      it('soma as despesas por etapa: ativas na ordem, arquivadas depois, "Sem etapa" no fim', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, obraDaB, fundacao, alvenaria, daB } = await obraComEtapas(d);
        await d.naEmpresa(ctxA, async (r) => {
          await r.lancamentos.criar(despesa(obra.id, { etapaId: alvenaria.id, valorCentavos: 300 }));
          await r.lancamentos.criar(despesa(obra.id, { etapaId: alvenaria.id, valorCentavos: 200 }));
          await r.lancamentos.criar(despesa(obra.id, { etapaId: fundacao.id, valorCentavos: 100 }));
          await r.lancamentos.criar(despesa(obra.id, { valorCentavos: 50 }));
          // Fora da soma: receita, excluída e fora do período.
          await r.lancamentos.criar(despesa(obra.id, { tipo: 'receita', categoria: 'parcela_caixa' }));
          const excluida = await r.lancamentos.criar(despesa(obra.id, { etapaId: fundacao.id }));
          await r.lancamentos.excluir(excluida!.id);
          await r.lancamentos.criar(despesa(obra.id, { etapaId: fundacao.id, data: '2026-11-30' }));
          // Arquiva a Fundação: continua na soma, depois das ativas.
          await r.etapas.salvarLista(obra.id, [{ id: alvenaria.id, nome: 'Alvenaria', peso: 100 }]);
        });
        await d.naEmpresa(ctxB, (r) => r.lancamentos.criar(despesa(obraDaB.id, { etapaId: daB.id })));

        const filtro = { obraId: obra.id, de: '2026-12-01', ate: '2026-12-31' };
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.totaisPorEtapa(filtro))).toEqual([
          {
            etapaId: alvenaria.id,
            nome: 'Alvenaria',
            ordem: 0,
            arquivada: false,
            quantidade: 2,
            totalCentavos: 500,
          },
          {
            etapaId: fundacao.id,
            nome: 'Fundação',
            ordem: 0,
            arquivada: true,
            quantidade: 1,
            totalCentavos: 100,
          },
          { etapaId: null, nome: null, ordem: null, arquivada: false, quantidade: 1, totalCentavos: 50 },
        ]);
        // A outra empresa não vê nada da obra da A.
        expect(await d.naEmpresa(ctxB, (r) => r.lancamentos.totaisPorEtapa(filtro))).toEqual([]);
      });

      it('a etapa da última despesa, se ainda ativa', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, fundacao, alvenaria } = await obraComEtapas(d);
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.etapaDaUltimaDespesa(obra.id))).toBeNull();
        await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id, { etapaId: fundacao.id })));
        await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id, { etapaId: alvenaria.id })));
        // A receita não conta.
        await d.naEmpresa(ctxA, (r) =>
          r.lancamentos.criar(despesa(obra.id, { tipo: 'receita', categoria: 'parcela_caixa' })),
        );
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.etapaDaUltimaDespesa(obra.id))).toBe(
          alvenaria.id,
        );
        expect(await d.naEmpresa(ctxB, (r) => r.lancamentos.etapaDaUltimaDespesa(obra.id))).toBeNull();
        // Arquivada a etapa da última, o campo volta a "Sem etapa".
        await d.naEmpresa(ctxA, (r) =>
          r.etapas.salvarLista(obra.id, [{ id: fundacao.id, nome: 'Fundação', peso: 100 }]),
        );
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.etapaDaUltimaDespesa(obra.id))).toBeNull();
        await d.naEmpresa(ctxA, (r) => r.lancamentos.criar(despesa(obra.id)));
        expect(await d.naEmpresa(ctxA, (r) => r.lancamentos.etapaDaUltimaDespesa(obra.id))).toBeNull();
      });
    });

    describe('etapas', () => {
      async function obraComDuasEmpresas(d: Dados) {
        const a = novaConta();
        const b = novaConta();
        await d.criarConta(a);
        await d.criarConta(b);
        const ctxA = { empresaId: a.empresaId, usuarioId: a.usuarioId };
        const ctxB = { empresaId: b.empresaId, usuarioId: b.usuarioId };
        const obra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Obra da A' }));
        const obraDaB = await d.naEmpresa(ctxB, (r) => r.obras.criar({ nome: 'Obra da B' }));
        return { a, ctxA, ctxB, obra, obraDaB };
      }

      const tres = [
        { nome: 'Fundação', peso: 30 },
        { nome: 'Alvenaria', peso: 50 },
        { nome: 'Pintura', peso: 20 },
      ];

      it('cria a lista em ordem, com 0% em cada etapa', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const lista = await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obra.id, tres));
        expect(lista?.map((e) => [e.nome, e.ordem, e.peso, e.percentualConcluido])).toEqual([
          ['Fundação', 0, 30, 0],
          ['Alvenaria', 1, 50, 0],
          ['Pintura', 2, 20, 0],
        ]);
        expect(lista?.every((e) => e.empresaId === a.empresaId && e.obraId === obra.id)).toBe(true);
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.listar(obra.id))).toEqual(lista);
      });

      it('reordena, renomeia, cria e tira etapas, mantendo o andamento', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const [fundacao, alvenaria, pintura] =
          (await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obra.id, tres))) ?? [];
        await d.naEmpresa(ctxA, (r) => r.etapas.atualizarAndamento(alvenaria!.id, 40));

        const nova = await d.naEmpresa(ctxA, (r) =>
          r.etapas.salvarLista(obra.id, [
            { id: alvenaria!.id, nome: 'Alvenaria e reboco', peso: 50 },
            { id: fundacao!.id, nome: 'Fundação', peso: 30 },
            { nome: 'Cobertura', peso: 20 },
          ]),
        );
        expect(nova?.map((e) => [e.nome, e.ordem, e.peso, e.percentualConcluido])).toEqual([
          ['Alvenaria e reboco', 0, 50, 40],
          ['Fundação', 1, 30, 0],
          ['Cobertura', 2, 20, 0],
        ]);
        expect(nova?.[0]?.alteradoPor).toBe(a.usuarioId);
        // A etapa tirada some das leituras, mas o histórico dela fica.
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.buscar(pintura!.id))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.historico(alvenaria!.id))).toHaveLength(1);
      });

      it('recusa a lista inteira se um id não é etapa ativa da obra', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, obraDaB } = await obraComDuasEmpresas(d);
        const daA = (await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obra.id, tres))) ?? [];
        const daB = (await d.naEmpresa(ctxB, (r) => r.etapas.salvarLista(obraDaB.id, tres))) ?? [];
        const outraObra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Outra obra da A' }));

        for (const id of [daB[0]!.id, randomUUID(), 'nao-e-uuid']) {
          expect(
            await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obra.id, [{ id, nome: 'X', peso: 100 }])),
          ).toBeUndefined();
        }
        // Etapa da mesma empresa, mas de outra obra.
        expect(
          await d.naEmpresa(ctxA, (r) =>
            r.etapas.salvarLista(outraObra.id, [{ id: daA[0]!.id, nome: 'X', peso: 100 }]),
          ),
        ).toBeUndefined();
        // Id repetido.
        expect(
          await d.naEmpresa(ctxA, (r) =>
            r.etapas.salvarLista(obra.id, [
              { id: daA[0]!.id, nome: 'X', peso: 50 },
              { id: daA[0]!.id, nome: 'Y', peso: 50 },
            ]),
          ),
        ).toBeUndefined();
        // Nada mudou, e a transação continua usável.
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.listar(obra.id))).toEqual(daA);
      });

      it('não salva lista em obra de outra empresa, inexistente ou com id inválido', async () => {
        const d = criar();
        const { ctxA, obraDaB } = await obraComDuasEmpresas(d);
        for (const obraId of [obraDaB.id, randomUUID(), 'nao-e-uuid']) {
          expect(await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obraId, tres))).toBeUndefined();
          expect(await d.naEmpresa(ctxA, (r) => r.etapas.listar(obraId))).toEqual([]);
        }
      });

      it('atualiza o andamento e guarda o histórico, do mais novo para o mais antigo', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const [etapa] = (await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obra.id, tres))) ?? [];
        const id = etapa!.id;

        const primeira = await d.naEmpresa(ctxA, (r) => r.etapas.atualizarAndamento(id, 50));
        expect(primeira?.situacao).toBe('salvo');
        expect(primeira?.etapa).toMatchObject({ percentualConcluido: 50, alteradoPor: a.usuarioId });
        await d.naEmpresa(ctxA, (r) => r.etapas.atualizarAndamento(id, 40)); // correção para baixo

        const h = await d.naEmpresa(ctxA, (r) => r.etapas.historico(id));
        expect(h.map((m) => [m.de, m.para])).toEqual([
          [50, 40],
          [0, 50],
        ]);
        expect(h[0]).toMatchObject({ etapaId: id, criadoPor: a.usuarioId, criadoPorNome: 'Pessoa de teste' });
      });

      it('sem mudança não entra no histórico', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const [etapa] = (await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obra.id, tres))) ?? [];
        const r1 = await d.naEmpresa(ctxA, (r) => r.etapas.atualizarAndamento(etapa!.id, 0));
        expect(r1?.situacao).toBe('sem_mudanca');
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.historico(etapa!.id))).toEqual([]);
      });

      it('com valor esperado diferente do atual, avisa e não grava', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const [etapa] = (await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obra.id, tres))) ?? [];
        await d.naEmpresa(ctxA, (r) => r.etapas.atualizarAndamento(etapa!.id, 60));
        // A tela foi aberta quando a etapa estava em 0%.
        const r = await d.naEmpresa(ctxA, (rr) => rr.etapas.atualizarAndamento(etapa!.id, 30, 0));
        expect(r?.situacao).toBe('mudou_antes');
        expect(r?.etapa.percentualConcluido).toBe(60);
        expect(await d.naEmpresa(ctxA, (rr) => rr.etapas.historico(etapa!.id))).toHaveLength(1);
        // Com o valor certo, grava.
        const ok = await d.naEmpresa(ctxA, (rr) => rr.etapas.atualizarAndamento(etapa!.id, 30, 60));
        expect(ok?.situacao).toBe('salvo');
      });

      it('outra empresa não lê, não muda, não vê histórico e não tira etapa', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, obraDaB } = await obraComDuasEmpresas(d);
        const [etapa] = (await d.naEmpresa(ctxA, (r) => r.etapas.salvarLista(obra.id, tres))) ?? [];
        await d.naEmpresa(ctxA, (r) => r.etapas.atualizarAndamento(etapa!.id, 50));

        expect(await d.naEmpresa(ctxB, (r) => r.etapas.listar(obra.id))).toEqual([]);
        expect(await d.naEmpresa(ctxB, (r) => r.etapas.buscar(etapa!.id))).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (r) => r.etapas.atualizarAndamento(etapa!.id, 100))).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (r) => r.etapas.historico(etapa!.id))).toEqual([]);
        // B salvando a própria lista não tira a etapa da A.
        await d.naEmpresa(ctxB, (r) => r.etapas.salvarLista(obraDaB.id, []));
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.buscar(etapa!.id))).toMatchObject({
          percentualConcluido: 50,
        });
      });

      it('ids que não são uuid voltam vazios', async () => {
        const d = criar();
        const { ctxA } = await obraComDuasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.buscar('1 or 1=1'))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.atualizarAndamento('x', 10))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.etapas.historico('x'))).toEqual([]);
      });
    });
    describe('diário', () => {
      async function obraComDuasEmpresas(d: Dados) {
        const a = novaConta();
        const b = novaConta();
        await d.criarConta(a);
        await d.criarConta(b);
        const ctxA = { empresaId: a.empresaId, usuarioId: a.usuarioId };
        const ctxB = { empresaId: b.empresaId, usuarioId: b.usuarioId };
        const obra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Obra da A' }));
        const obraDaB = await d.naEmpresa(ctxB, (r) => r.obras.criar({ nome: 'Obra da B' }));
        return { a, ctxA, ctxB, obra, obraDaB };
      }

      const dia = (obraId: string, data = '2026-12-15'): NovoRegistroDoDiario => ({
        obraId,
        data,
        clima: 'sol',
        equipe: 6,
        servicos: 'Concretagem da laje do 2º andar',
      });

      it('registra o dia e acha pela data, com quem registrou', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const r = await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(obra.id)));
        expect(r).toMatchObject({
          situacao: 'salvo',
          registro: {
            obraId: obra.id,
            empresaId: a.empresaId,
            data: '2026-12-15',
            clima: 'sol',
            equipe: 6,
            servicos: 'Concretagem da laje do 2º andar',
            criadoPor: a.usuarioId,
            criadoPorNome: 'Pessoa de teste',
            alteradoEm: null,
          },
        });
        const achado = await d.naEmpresa(ctxA, (repos) => repos.diario.buscarPorData(obra.id, '2026-12-15'));
        expect(achado).toEqual(r?.situacao === 'salvo' ? r.registro : undefined);
        expect(
          await d.naEmpresa(ctxA, (repos) => repos.diario.buscarPorData(obra.id, '2026-12-14')),
        ).toBeUndefined();
      });

      it('segundo registro no mesmo dia volta dia já registrado e não grava', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(obra.id)));
        const segundo = await d.naEmpresa(ctxA, (repos) =>
          repos.diario.criar({ ...dia(obra.id), clima: 'chuva', servicos: 'Outro texto' }),
        );
        expect(segundo).toEqual({ situacao: 'dia_ja_registrado' });
        const lista = await d.naEmpresa(ctxA, (repos) => repos.diario.listar(obra.id));
        expect(lista).toHaveLength(1);
        expect(lista[0]).toMatchObject({ clima: 'sol' });
      });

      it('a mesma data pode ter registro em obras diferentes', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const outra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Outra obra' }));
        await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(obra.id)));
        expect(await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(outra.id)))).toMatchObject({
          situacao: 'salvo',
        });
      });

      it('lista do dia mais novo para o mais antigo, de 20 em 20, e carrega mais antes de uma data', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        await d.naEmpresa(ctxA, async (repos) => {
          for (let i = 1; i <= 25; i++)
            await repos.diario.criar(dia(obra.id, `2026-11-${String(i).padStart(2, '0')}`));
        });
        const primeira = await d.naEmpresa(ctxA, (repos) => repos.diario.listar(obra.id));
        expect(primeira).toHaveLength(20);
        expect(primeira[0]?.data).toBe('2026-11-25');
        expect(primeira[19]?.data).toBe('2026-11-06');
        const resto = await d.naEmpresa(ctxA, (repos) =>
          repos.diario.listar(obra.id, { antesDe: primeira[19]!.data }),
        );
        expect(resto.map((r) => r.data)).toEqual([
          '2026-11-05',
          '2026-11-04',
          '2026-11-03',
          '2026-11-02',
          '2026-11-01',
        ]);
        expect(await d.naEmpresa(ctxA, (repos) => repos.diario.listar(obra.id, { limite: 3 }))).toHaveLength(
          3,
        );
      });

      it('altera só os campos enviados e guarda quem alterou', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const r = await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(obra.id)));
        const id = r?.situacao === 'salvo' ? r.registro.id : '';
        const alterado = await d.naEmpresa(ctxA, (repos) => repos.diario.alterar(id, { equipe: 8 }));
        expect(alterado).toMatchObject({
          situacao: 'salvo',
          registro: { equipe: 8, clima: 'sol', alteradoPor: a.usuarioId, alteradoPorNome: 'Pessoa de teste' },
        });
        expect(alterado?.situacao === 'salvo' && alterado.registro.alteradoEm).toBeInstanceOf(Date);
      });

      it('trocar para uma data que já tem registro volta dia já registrado e não muda nada', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(obra.id, '2026-12-14')));
        const r = await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(obra.id, '2026-12-15')));
        const id = r?.situacao === 'salvo' ? r.registro.id : '';
        // Na mesma unidade de trabalho, para provar que a recusa não derruba o resto.
        const { recusa, depois } = await d.naEmpresa(ctxA, async (repos) => ({
          recusa: await repos.diario.alterar(id, { data: '2026-12-14', equipe: 1 }),
          depois: await repos.diario.alterar(id, { equipe: 9 }),
        }));
        expect(recusa).toEqual({ situacao: 'dia_ja_registrado' });
        expect(depois).toMatchObject({ situacao: 'salvo', registro: { data: '2026-12-15', equipe: 9 } });
        expect(
          await d.naEmpresa(ctxA, (repos) => repos.diario.buscarPorData(obra.id, '2026-12-14')),
        ).toMatchObject({ equipe: 6 });
      });

      it('não registra em obra que não existe ou é de outra empresa', async () => {
        const d = criar();
        const { ctxA, obraDaB } = await obraComDuasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(obraDaB.id)))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(randomUUID())))).toBeUndefined();
      });

      it('outra empresa não lê, não lista e não altera o registro', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await obraComDuasEmpresas(d);
        const r = await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia(obra.id)));
        const id = r?.situacao === 'salvo' ? r.registro.id : '';
        expect(await d.naEmpresa(ctxB, (repos) => repos.diario.listar(obra.id))).toEqual([]);
        expect(
          await d.naEmpresa(ctxB, (repos) => repos.diario.buscarPorData(obra.id, '2026-12-15')),
        ).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (repos) => repos.diario.alterar(id, { equipe: 0 }))).toBeUndefined();
        expect(
          await d.naEmpresa(ctxA, (repos) => repos.diario.buscarPorData(obra.id, '2026-12-15')),
        ).toMatchObject({ equipe: 6 });
      });

      it('ids e datas inválidos voltam vazios sem erro', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (repos) => repos.diario.listar('1 or 1=1'))).toEqual([]);
        expect(
          await d.naEmpresa(ctxA, (repos) => repos.diario.listar(obra.id, { antesDe: "x' or '1'='1" })),
        ).toEqual([]);
        expect(
          await d.naEmpresa(ctxA, (repos) => repos.diario.buscarPorData('x', '2026-12-15')),
        ).toBeUndefined();
        expect(
          await d.naEmpresa(ctxA, (repos) => repos.diario.buscarPorData(obra.id, 'ontem')),
        ).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (repos) => repos.diario.criar(dia('x')))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (repos) => repos.diario.alterar('x', { equipe: 1 }))).toBeUndefined();
      });
    });

    describe('equipe e quem veio no dia (#73)', () => {
      async function cenario(d: Dados) {
        const a = novaConta();
        const b = novaConta();
        await d.criarConta(a);
        await d.criarConta(b);
        const ctxA = { empresaId: a.empresaId, usuarioId: a.usuarioId };
        const ctxB = { empresaId: b.empresaId, usuarioId: b.usuarioId };
        const obra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Obra da A' }));
        const registro = async (data: string) => {
          const r = await d.naEmpresa(ctxA, (repos) =>
            repos.diario.criar({ obraId: obra.id, data, clima: 'sol', equipe: 3, servicos: 'Reboco' }),
          );
          if (r?.situacao !== 'salvo') throw new Error('registro não salvo');
          return r.registro.id;
        };
        return { ctxA, ctxB, obra, registro };
      }

      it('cadastra, lista por nome, edita e tira da equipe sem apagar', async () => {
        const d = criar();
        const { ctxA } = await cenario(d);
        const ze = await d.naEmpresa(ctxA, (r) => r.equipe.criar({ nome: 'Ze', funcao: 'Pedreiro' }));
        const ana = await d.naEmpresa(ctxA, (r) => r.equipe.criar({ nome: 'Ana', funcao: 'Servente' }));
        expect(ze).toMatchObject({ nome: 'Ze', funcao: 'Pedreiro', arquivadaEm: null });
        expect(ze.criadoEm).toBeInstanceOf(Date);
        expect((await d.naEmpresa(ctxA, (r) => r.equipe.listar())).map((p) => p.nome)).toEqual(['Ana', 'Ze']);
        expect(
          await d.naEmpresa(ctxA, (r) => r.equipe.alterar(ze.id, { funcao: 'Mestre de obras' })),
        ).toMatchObject({
          nome: 'Ze',
          funcao: 'Mestre de obras',
        });
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.arquivar(ana.id))).toBe(true);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.arquivar(ana.id))).toBe(false);
        expect((await d.naEmpresa(ctxA, (r) => r.equipe.listar())).map((p) => p.nome)).toEqual(['Ze']);
        const todas = await d.naEmpresa(ctxA, (r) => r.equipe.listar({ comArquivadas: true }));
        expect(todas.map((p) => p.nome)).toEqual(['Ana', 'Ze']);
        expect(todas[0]?.arquivadaEm).toBeInstanceOf(Date);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.alterar(ana.id, { nome: 'Outra' }))).toBeUndefined();
        expect((await d.naEmpresa(ctxA, (r) => r.equipe.buscar(ana.id)))?.nome).toBe('Ana');
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.porDeVolta(ze.id))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.porDeVolta(ana.id))).toBe(true);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.porDeVolta(ana.id))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.porDeVolta('x'))).toBe(false);
        expect((await d.naEmpresa(ctxA, (r) => r.equipe.listar())).map((p) => p.nome)).toEqual(['Ana', 'Ze']);
      });

      it('troca quem veio; quem fica guarda a função do dia, quem entra leva a de hoje', async () => {
        const d = criar();
        const { ctxA, obra, registro } = await cenario(d);
        const id = await registro('2026-12-15');
        const ze = await d.naEmpresa(ctxA, (r) => r.equipe.criar({ nome: 'Ze', funcao: 'Pedreiro' }));
        const ana = await d.naEmpresa(ctxA, (r) => r.equipe.criar({ nome: 'Ana', funcao: 'Servente' }));
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasDoRegistro(id))).toEqual([]);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.salvarPresencas(id, [ze.id, ze.id]))).toBe(true);
        await d.naEmpresa(ctxA, (r) => r.equipe.alterar(ze.id, { funcao: 'Mestre de obras' }));
        await d.naEmpresa(ctxA, (r) => r.equipe.salvarPresencas(id, [ze.id, ana.id]));
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasDoRegistro(id))).toEqual([
          { pessoaId: ana.id, funcao: 'Servente' },
          { pessoaId: ze.id, funcao: 'Pedreiro' },
        ]);
        await d.naEmpresa(ctxA, (r) => r.equipe.salvarPresencas(id, [ana.id]));
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasDoRegistro(id))).toEqual([
          { pessoaId: ana.id, funcao: 'Servente' },
        ]);
        // O número da equipe é da regra; o repositório não mexe.
        expect(await d.naEmpresa(ctxA, (r) => r.diario.buscarPorData(obra.id, '2026-12-15'))).toMatchObject({
          equipe: 3,
        });
        await d.naEmpresa(ctxA, (r) => r.equipe.salvarPresencas(id, []));
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasDoRegistro(id))).toEqual([]);
      });

      it('quem veio antes vem do último dia anterior com alguém marcado', async () => {
        const d = criar();
        const { ctxA, obra, registro } = await cenario(d);
        const ids = [
          await registro('2026-12-10'),
          await registro('2026-12-12'),
          await registro('2026-12-13'),
        ];
        const ze = await d.naEmpresa(ctxA, (r) => r.equipe.criar({ nome: 'Ze', funcao: 'Pedreiro' }));
        const ana = await d.naEmpresa(ctxA, (r) => r.equipe.criar({ nome: 'Ana', funcao: 'Servente' }));
        await d.naEmpresa(ctxA, async (r) => {
          await r.equipe.salvarPresencas(ids[0]!, [ze.id]);
          await r.equipe.salvarPresencas(ids[1]!, [ze.id, ana.id]);
        });
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasAnteriores(obra.id, '2026-12-14'))).toEqual([
          ana.id,
          ze.id,
        ]);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasAnteriores(obra.id, '2026-12-12'))).toEqual([
          ze.id,
        ]);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasAnteriores(obra.id, '2026-12-10'))).toEqual(
          [],
        );
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasAnteriores('x', '2026-12-14'))).toEqual([]);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasAnteriores(obra.id, 'ontem'))).toEqual([]);
      });

      it('outra empresa não vê, não muda, não tira e não marca a equipe', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, registro } = await cenario(d);
        const id = await registro('2026-12-15');
        const ze = await d.naEmpresa(ctxA, (r) => r.equipe.criar({ nome: 'Ze', funcao: 'Pedreiro' }));
        await d.naEmpresa(ctxA, (r) => r.equipe.salvarPresencas(id, [ze.id]));
        expect(await d.naEmpresa(ctxB, (r) => r.equipe.listar({ comArquivadas: true }))).toEqual([]);
        expect(await d.naEmpresa(ctxB, (r) => r.equipe.buscar(ze.id))).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (r) => r.equipe.alterar(ze.id, { nome: 'B' }))).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (r) => r.equipe.arquivar(ze.id))).toBe(false);
        await d.naEmpresa(ctxA, (r) => r.equipe.arquivar(ze.id));
        expect(await d.naEmpresa(ctxB, (r) => r.equipe.porDeVolta(ze.id))).toBe(false);
        await d.naEmpresa(ctxA, (r) => r.equipe.porDeVolta(ze.id));
        expect(await d.naEmpresa(ctxB, (r) => r.equipe.presencasDoRegistro(id))).toEqual([]);
        expect(await d.naEmpresa(ctxB, (r) => r.equipe.salvarPresencas(id, []))).toBe(false);
        expect(await d.naEmpresa(ctxB, (r) => r.equipe.presencasAnteriores(obra.id, '2026-12-16'))).toEqual(
          [],
        );
        // A B cadastra a própria pessoa, mas não consegue marcá-la no dia da A.
        const daB = await d.naEmpresa(ctxB, (r) => r.equipe.criar({ nome: 'Bia', funcao: 'Pintor' }));
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.salvarPresencas(id, [ze.id, daB.id]))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasDoRegistro(id))).toEqual([
          { pessoaId: ze.id, funcao: 'Pedreiro' },
        ]);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.buscar(ze.id))).toMatchObject({ nome: 'Ze' });
      });

      it('ids inválidos voltam vazios sem erro', async () => {
        const d = criar();
        const { ctxA, registro } = await cenario(d);
        const id = await registro('2026-12-15');
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.buscar('1 or 1=1'))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.alterar('x', { nome: 'A' }))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.arquivar('x'))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.presencasDoRegistro('x'))).toEqual([]);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.salvarPresencas('x', []))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.equipe.salvarPresencas(id, ["x' or '1'='1"]))).toBe(false);
      });
    });

    describe('fotos', () => {
      async function obraComDuasEmpresas(d: Dados) {
        const a = novaConta();
        const b = novaConta();
        await d.criarConta(a);
        await d.criarConta(b);
        const ctxA = { empresaId: a.empresaId, usuarioId: a.usuarioId };
        const ctxB = { empresaId: b.empresaId, usuarioId: b.usuarioId };
        const obra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Obra da A' }));
        const outra = await d.naEmpresa(ctxA, (r) => r.obras.criar({ nome: 'Outra obra da A' }));
        const obraDaB = await d.naEmpresa(ctxB, (r) => r.obras.criar({ nome: 'Obra da B' }));
        return { a, ctxA, ctxB, obra, outra, obraDaB };
      }

      const foto = (obraId: string, tamanho = 1000, dataDoDiario = hojeEmSaoPaulo()): NovoArquivo => {
        const chave = `f/${randomBytes(32).toString('base64url')}`;
        return {
          obraId,
          chave,
          chaveMiniatura: `${chave}-m`,
          tipo: 'image/jpeg',
          tipoMiniatura: 'image/webp',
          tamanho,
          tamanhoMiniatura: 100,
          largura: 1600,
          altura: 1200,
          dataDoDiario,
        };
      };

      it('guarda a foto com quem enviou e acha pelo id', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const nova = foto(obra.id);
        const criada = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(nova));
        expect(criada).toMatchObject({
          ...nova,
          empresaId: a.empresaId,
          criadoPor: a.usuarioId,
          criadoPorNome: 'Pessoa de teste',
        });
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.buscar(criada!.id))).toEqual(criada);
      });

      it('lista as fotos da obra, da mais nova para a mais antiga, sem as de outra obra', async () => {
        const d = criar();
        const { ctxA, obra, outra } = await obraComDuasEmpresas(d);
        const primeira = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obra.id)));
        const segunda = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obra.id)));
        await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(outra.id)));
        const lista = await d.naEmpresa(ctxA, (r) => r.arquivos.listar(obra.id));
        expect(lista.map((f) => f.id)).toEqual([segunda!.id, primeira!.id]);
      });

      it('guarda o dia do diário da foto e lista as fotos de um dia (#72)', async () => {
        const d = criar();
        const { ctxA, obra, outra } = await obraComDuasEmpresas(d);
        const deOntem = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obra.id, 1000, '2026-12-10')));
        const deHoje = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obra.id, 1000, '2026-12-11')));
        const outraDeOntem = await d.naEmpresa(ctxA, (r) =>
          r.arquivos.criar(foto(obra.id, 1000, '2026-12-10')),
        );
        await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(outra.id, 1000, '2026-12-10')));
        expect(deOntem?.dataDoDiario).toBe('2026-12-10');
        const doDia = await d.naEmpresa(ctxA, (r) => r.arquivos.listarDoDia(obra.id, '2026-12-10'));
        expect(doDia.map((f) => f.id)).toEqual([outraDeOntem!.id, deOntem!.id]);
        // A lista da obra vai do dia do diário mais novo para o mais antigo,
        // mesmo que a foto de ontem tenha sido enviada depois.
        const lista = await d.naEmpresa(ctxA, (r) => r.arquivos.listar(obra.id));
        expect(lista.map((f) => f.id)).toEqual([deHoje!.id, outraDeOntem!.id, deOntem!.id]);
      });

      it('move a foto para outro dia, e outra empresa não move (#72)', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await obraComDuasEmpresas(d);
        const f = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obra.id, 1000, '2026-12-11')));
        expect(await d.naEmpresa(ctxB, (r) => r.arquivos.moverParaODia(f!.id, '2026-12-01'))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.moverParaODia(f!.id, '2026-12-10'))).toBe(true);
        expect((await d.naEmpresa(ctxA, (r) => r.arquivos.buscar(f!.id)))?.dataDoDiario).toBe('2026-12-10');
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.listarDoDia(obra.id, '2026-12-11'))).toEqual([]);
        expect(await d.naEmpresa(ctxB, (r) => r.arquivos.listarDoDia(obra.id, '2026-12-10'))).toEqual([]);
        await d.naEmpresa(ctxA, (r) => r.arquivos.excluir(f!.id));
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.moverParaODia(f!.id, '2026-12-09'))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.moverParaODia('x', '2026-12-09'))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.listarDoDia(obra.id, "x' or '1'='1"))).toEqual([]);
      });

      it('foto excluída some da lista e da busca, e não exclui duas vezes', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const f = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obra.id)));
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.excluir(f!.id))).toBe(true);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.excluir(f!.id))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.buscar(f!.id))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.listar(obra.id))).toEqual([]);
      });

      it('o espaço usado soma foto e miniatura da empresa, sem as excluídas', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, outra, obraDaB } = await obraComDuasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.espacoUsado())).toBe(0);
        await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obra.id, 2000)));
        const excluir = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(outra.id, 5000)));
        await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(outra.id, 3000)));
        await d.naEmpresa(ctxB, (r) => r.arquivos.criar(foto(obraDaB.id, 9000)));
        await d.naEmpresa(ctxA, (r) => r.arquivos.excluir(excluir!.id));
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.espacoUsado())).toBe(2000 + 100 + 3000 + 100);
        expect(await d.naEmpresa(ctxB, (r) => r.arquivos.espacoUsado())).toBe(9000 + 100);
      });

      it('não grava foto em obra de outra empresa nem em obra que não existe', async () => {
        const d = criar();
        const { ctxA, obraDaB } = await obraComDuasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obraDaB.id)))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(randomUUID())))).toBeUndefined();
      });

      it('outra empresa não vê, não acha e não exclui a foto', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await obraComDuasEmpresas(d);
        const f = await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto(obra.id)));
        expect(await d.naEmpresa(ctxB, (r) => r.arquivos.listar(obra.id))).toEqual([]);
        expect(await d.naEmpresa(ctxB, (r) => r.arquivos.buscar(f!.id))).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (r) => r.arquivos.excluir(f!.id))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.buscar(f!.id))).toBeDefined();
      });

      it('chave repetida é recusada', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const f = foto(obra.id);
        await d.naEmpresa(ctxA, (r) => r.arquivos.criar(f));
        await expect(d.naEmpresa(ctxA, (r) => r.arquivos.criar(f))).rejects.toThrow();
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.listar(obra.id))).toHaveLength(1);
      });

      it('ids inválidos voltam vazios sem erro', async () => {
        const d = criar();
        const { ctxA } = await obraComDuasEmpresas(d);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.listar('1 or 1=1'))).toEqual([]);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.buscar("x' or '1'='1"))).toBeUndefined();
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.excluir('x'))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.arquivos.criar(foto('x')))).toBeUndefined();
      });
    });
    describe('link do dono da obra', () => {
      const hash = () => createHash('sha256').update(randomBytes(32)).digest();
      const emDias = (n: number) => new Date(Date.now() + n * 86_400_000);
      const diaAtras = (n: number) =>
        new Date(Date.parse(`${hojeEmSaoPaulo()}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
      const despesa = (obraId: string, extra: Partial<NovoLancamento> = {}): NovoLancamento => ({
        obraId,
        tipo: 'despesa',
        categoria: 'material',
        valorCentavos: 1_480_00,
        data: '2026-12-10',
        descricao: 'Cimento e areia',
        ...extra,
      });
      const dia = (obraId: string, data: string): NovoRegistroDoDiario => ({
        obraId,
        data,
        clima: 'sol',
        equipe: 6,
        servicos: 'Concretagem da laje do 2º andar',
      });
      const foto = (obraId: string, dataDoDiario = hojeEmSaoPaulo()): NovoArquivo => {
        const chave = `f/${randomBytes(32).toString('base64url')}`;
        return {
          obraId,
          chave,
          chaveMiniatura: `${chave}-m`,
          tipo: 'image/jpeg',
          tipoMiniatura: 'image/webp',
          tamanho: 1000,
          tamanhoMiniatura: 100,
          largura: 1600,
          altura: 1200,
          dataDoDiario,
        };
      };

      async function cenario(d: Dados) {
        const a = novaConta();
        const b = novaConta();
        await d.criarConta(a);
        await d.criarConta(b);
        const ctxA = { empresaId: a.empresaId, usuarioId: a.usuarioId };
        const ctxB = { empresaId: b.empresaId, usuarioId: b.usuarioId };
        const obra = await d.naEmpresa(ctxA, (r) =>
          r.obras.criar({ nome: 'Casa da Rua 7', inicio: '2026-09-02', endereco: 'Rua Secreta, 42' }),
        );
        const obraDaB = await d.naEmpresa(ctxB, (r) => r.obras.criar({ nome: 'Obra da B' }));
        return { a, ctxA, ctxB, obra, obraDaB };
      }

      it('gera, mostra o atual e revoga o anterior ao gerar outro', async () => {
        const d = criar();
        const { a, ctxA, obra } = await cenario(d);
        const primeiro = hash();
        const gerado = await d.naEmpresa(ctxA, (r) => r.linksDoDono.gerar(obra.id, primeiro, emDias(90)));
        expect(gerado).toMatchObject({ obraId: obra.id, criadoPorNome: a.nome });
        expect(await d.naEmpresa(ctxA, (r) => r.linksDoDono.atual(obra.id))).toEqual(gerado);

        const segundo = hash();
        const novo = await d.naEmpresa(ctxA, (r) => r.linksDoDono.gerar(obra.id, segundo, emDias(30)));
        expect(novo?.id).not.toBe(gerado?.id);
        expect(await d.publico.obraDoLink(primeiro)).toBeUndefined();
        expect((await d.publico.obraDoLink(segundo))?.obra).toBe('Casa da Rua 7');

        expect(await d.naEmpresa(ctxA, (r) => r.linksDoDono.revogar(obra.id))).toBe(true);
        expect(await d.naEmpresa(ctxA, (r) => r.linksDoDono.revogar(obra.id))).toBe(false);
        expect(await d.naEmpresa(ctxA, (r) => r.linksDoDono.atual(obra.id))).toBeUndefined();
        expect(await d.publico.obraDoLink(segundo)).toBeUndefined();
      });

      it('outra empresa não vê, não gera e não revoga o link', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await cenario(d);
        const token = hash();
        await d.naEmpresa(ctxA, (r) => r.linksDoDono.gerar(obra.id, token, emDias(90)));
        expect(await d.naEmpresa(ctxB, (r) => r.linksDoDono.atual(obra.id))).toBeUndefined();
        expect(
          await d.naEmpresa(ctxB, (r) => r.linksDoDono.gerar(obra.id, hash(), emDias(90))),
        ).toBeUndefined();
        expect(await d.naEmpresa(ctxB, (r) => r.linksDoDono.revogar(obra.id))).toBe(false);
        expect(await d.publico.obraDoLink(token)).toBeDefined();
      });

      it('não gera link para obra arquivada, e arquivar tira o link do ar', async () => {
        const d = criar();
        const { ctxA, obra } = await cenario(d);
        const token = hash();
        await d.naEmpresa(ctxA, (r) => r.linksDoDono.gerar(obra.id, token, emDias(90)));
        await d.naEmpresa(ctxA, (r) => r.obras.arquivar(obra.id));
        expect(await d.publico.obraDoLink(token)).toBeUndefined();
        expect(
          await d.naEmpresa(ctxA, (r) => r.linksDoDono.gerar(obra.id, hash(), emDias(90))),
        ).toBeUndefined();
      });

      it('a página pública mostra só a lista fechada, com total, % e diário', async () => {
        const d = criar();
        const { a, ctxA, obra } = await cenario(d);
        const token = hash();
        let fotoDeOntem: Arquivo | undefined;
        const fotoDeHoje = await d.naEmpresa(ctxA, async (r) => {
          await r.lancamentos.criar(despesa(obra.id, { valorCentavos: 100_00 }));
          const excluir = await r.lancamentos.criar(despesa(obra.id, { valorCentavos: 50_00 }));
          await r.lancamentos.excluir(excluir!.id);
          await r.lancamentos.criar({
            ...despesa(obra.id),
            tipo: 'receita',
            categoria: 'parcela_caixa',
            valorCentavos: 9_000_00,
          });
          const [fundacao] =
            (await r.etapas.salvarLista(obra.id, [
              { nome: 'Fundação', peso: 60 },
              { nome: 'Estrutura', peso: 40 },
            ])) ?? [];
          await r.etapas.atualizarAndamento(fundacao!.id, 100);
          for (let n = 0; n < 11; n++) await r.diario.criar(dia(obra.id, diaAtras(n)));
          // Quem veio (#73): o link mostra só a função e quantos, nunca o nome.
          const hoje = await r.diario.buscarPorData(obra.id, diaAtras(0));
          const equipe = await Promise.all(
            [
              { nome: 'Joaquim Secreto', funcao: 'Pedreiro' },
              { nome: 'Rita Secreta', funcao: 'Servente' },
              { nome: 'Davi Secreto', funcao: 'Pedreiro' },
            ].map((p) => r.equipe.criar(p)),
          );
          await r.equipe.salvarPresencas(
            hoje!.id,
            equipe.map((p) => p.id),
          );
          // Foto de ontem enviada hoje (#72): aparece no dia de ontem, não no de hoje.
          fotoDeOntem = await r.arquivos.criar(foto(obra.id, diaAtras(1)));
          return r.arquivos.criar(foto(obra.id));
        });
        await d.naEmpresa(ctxA, (r) => r.linksDoDono.gerar(obra.id, token, emDias(90)));

        const pagina = await d.publico.obraDoLink(token);
        expect(pagina).toMatchObject({
          obra: 'Casa da Rua 7',
          empresa: 'Empresa de teste',
          inicio: '2026-09-02',
          percentual: 60,
          totalGastoCentavos: 100_00,
          maisDias: true,
        });
        expect(pagina?.atualizadoEm).toBeInstanceOf(Date);
        expect(pagina?.dias).toHaveLength(10);
        expect(pagina?.dias[0]).toEqual({
          data: diaAtras(0),
          clima: 'sol',
          equipe: 6,
          servicos: 'Concretagem da laje do 2º andar',
          funcoes: [
            { funcao: 'Pedreiro', quantidade: 2 },
            { funcao: 'Servente', quantidade: 1 },
          ],
          fotos: [fotoDeHoje!.id],
        });
        expect(pagina?.dias[1]?.fotos).toEqual([fotoDeOntem!.id]);
        expect(pagina?.dias[1]?.funcoes).toEqual([]);
        const json = JSON.stringify(pagina);
        for (const segredo of ['Rua Secreta', 'Cimento', 'Secret', a.nome, a.usuarioId, obra.id])
          expect(json).not.toContain(segredo);

        const seguinte = await d.publico.obraDoLink(token, pagina!.dias[9]!.data);
        expect(seguinte?.dias.map((x) => x.data)).toEqual([diaAtras(10)]);
        expect(seguinte?.maisDias).toBe(false);
      });

      it('obra sem etapas não tem %, e token errado ou fora do formato não mostra nada', async () => {
        const d = criar();
        const { ctxA, obra } = await cenario(d);
        const token = hash();
        await d.naEmpresa(ctxA, (r) => r.linksDoDono.gerar(obra.id, token, emDias(90)));
        expect((await d.publico.obraDoLink(token))?.percentual).toBeNull();
        expect(await d.publico.obraDoLink(hash())).toBeUndefined();
        expect(await d.publico.obraDoLink(new Uint8Array(16))).toBeUndefined();
        expect(await d.publico.obraDoLink(token, 'ontem')).toBeUndefined();
      });

      it('foto do link: só foto não excluída da obra do link', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, obraDaB } = await cenario(d);
        const token = hash();
        const { minha, apagada } = await d.naEmpresa(ctxA, async (r) => {
          const minha = await r.arquivos.criar(foto(obra.id));
          const apagada = await r.arquivos.criar(foto(obra.id));
          await r.arquivos.excluir(apagada!.id);
          await r.linksDoDono.gerar(obra.id, token, emDias(90));
          return { minha: minha!, apagada: apagada! };
        });
        const daB = await d.naEmpresa(ctxB, (r) => r.arquivos.criar(foto(obraDaB.id)));
        expect(await d.publico.fotoDoLink(token, minha.id)).toEqual({
          chave: minha.chave,
          tipo: minha.tipo,
          chaveMiniatura: minha.chaveMiniatura,
          tipoMiniatura: minha.tipoMiniatura,
        });
        expect(await d.publico.fotoDoLink(token, apagada.id)).toBeUndefined();
        expect(await d.publico.fotoDoLink(token, daB!.id)).toBeUndefined();
        expect(await d.publico.fotoDoLink(hash(), minha.id)).toBeUndefined();
        expect(await d.publico.fotoDoLink(token, 'nao-e-uuid')).toBeUndefined();
      });

      it('conta visitas por chave e apaga as antigas', async () => {
        const d = criar();
        const chave = `link:${randomUUID()}`;
        const desde = new Date(Date.now() - 60_000);
        expect(await d.tentativasLogin.registrarEContar(chave, desde)).toBe(1);
        expect(await d.tentativasLogin.registrarEContar(chave, desde)).toBe(2);
        // Janela que começa agora: as anteriores saem da conta e da tabela.
        expect(await d.tentativasLogin.registrarEContar(chave, new Date(Date.now() + 1000))).toBe(0);
        expect((await d.tentativasLogin.contarDesde([chave], new Date(0)))[chave]).toBe(1);
      });
    });

    describe('cobrança do Pro (#79)', () => {
      const DIA = 24 * 60 * 60 * 1000;
      async function empresa(d: Dados) {
        const c = novaConta();
        await d.criarConta(c);
        return { conta: c, ctx: { empresaId: c.empresaId, usuarioId: c.usuarioId } };
      }
      const evento = (e: Partial<EventoDeCobranca>): EventoDeCobranca => ({
        gateway: 'asaas',
        eventoId: `evt_${randomUUID()}`,
        tipo: 'SUBSCRIPTION_CREATED',
        assinaturaId: null,
        checkoutId: null,
        clienteId: null,
        mudanca: {},
        ...e,
      });

      it('empresa nova não tem dados de cobrança', async () => {
        const d = criar();
        const { ctx } = await empresa(d);
        expect(await d.naEmpresa(ctx, (r) => r.assinatura.cobranca())).toEqual({
          ciclo: null,
          formaDePagamento: null,
          finalDoCartao: null,
          proximaCobranca: null,
          cobrancaPendenteId: null,
          gateway: null,
          gatewayAssinaturaId: null,
        });
      });

      it('o webhook acha a empresa pelo checkout, liga a assinatura e o mesmo evento não muda nada de novo', async () => {
        const d = criar();
        const a = await empresa(d);
        const b = await empresa(d);
        const checkout = `chk_${randomUUID()}`;
        const assinatura = `sub_${randomUUID()}`;
        await d.naEmpresa(a.ctx, (r) => r.assinatura.iniciarCheckout('asaas', checkout, true));
        const fim = new Date(Date.now() + 14 * DIA);
        const criada = evento({
          checkoutId: checkout,
          assinaturaId: assinatura,
          clienteId: 'cus_teste',
          mudanca: {
            plano: 'pro',
            situacao: 'teste',
            testeAte: fim,
            pagoAte: fim,
            proximaCobranca: fim,
            ciclo: 'mensal',
            formaDePagamento: 'cartao',
            finalDoCartao: '4242',
          },
        });
        expect(await d.cobranca.aplicarEvento(criada)).toBe('aplicado');
        expect(await d.naEmpresa(a.ctx, (r) => r.assinatura.daEmpresa())).toEqual({
          plano: 'pro',
          situacao: 'teste',
          testeAte: fim,
          pagoAte: fim,
        });
        expect(await d.naEmpresa(a.ctx, (r) => r.assinatura.cobranca())).toMatchObject({
          ciclo: 'mensal',
          formaDePagamento: 'cartao',
          finalDoCartao: '4242',
          gateway: 'asaas',
          gatewayAssinaturaId: assinatura,
        });
        // A outra empresa não muda.
        expect(await d.naEmpresa(b.ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({ plano: 'free' });

        // O mesmo evento outra vez (o Asaas entrega "pelo menos uma vez").
        expect(await d.cobranca.aplicarEvento({ ...criada, mudanca: { situacao: 'cancelada' } })).toBe(
          'repetido',
        );
        expect(await d.naEmpresa(a.ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({
          situacao: 'teste',
        });

        // Evento seguinte acha a empresa pela assinatura, sem checkout.
        const pendente = evento({
          tipo: 'PAYMENT_OVERDUE',
          assinaturaId: assinatura,
          mudanca: { situacao: 'atrasada', cobrancaPendenteId: 'pay_1' },
        });
        expect(await d.cobranca.aplicarEvento(pendente)).toBe('aplicado');
        expect(await d.naEmpresa(a.ctx, (r) => r.assinatura.cobranca())).toMatchObject({
          cobrancaPendenteId: 'pay_1',
        });
        expect(
          await d.cobranca.aplicarEvento(
            evento({ assinaturaId: assinatura, mudanca: { cobrancaPendenteId: null } }),
          ),
        ).toBe('aplicado');
        expect(await d.naEmpresa(a.ctx, (r) => r.assinatura.cobranca())).toMatchObject({
          cobrancaPendenteId: null,
        });
      });

      it('evento de assinatura ou checkout desconhecido não muda ninguém', async () => {
        const d = criar();
        const a = await empresa(d);
        const e = evento({
          assinaturaId: 'sub_que_nao_existe',
          mudanca: { plano: 'pro', situacao: 'ativa' },
        });
        expect(await d.cobranca.aplicarEvento(e)).toBe('sem_empresa');
        expect(await d.cobranca.aplicarEvento(e)).toBe('repetido');
        expect(await d.naEmpresa(a.ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({ plano: 'free' });
      });

      it('teste com Pix: 14 dias de Pro, uma vez só; cancelar vale até o fim do teste', async () => {
        const d = criar();
        const { ctx } = await empresa(d);
        const fim = await d.naEmpresa(ctx, (r) => r.assinatura.iniciarTesteComPix('anual'));
        expect(Math.round((fim.getTime() - Date.now()) / DIA)).toBe(14);
        expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toEqual({
          plano: 'pro',
          situacao: 'teste',
          testeAte: fim,
          pagoAte: fim,
        });
        expect(await d.naEmpresa(ctx, (r) => r.assinatura.cobranca())).toMatchObject({
          ciclo: 'anual',
          formaDePagamento: 'pix',
          proximaCobranca: fim,
        });
        await expect(
          d.naEmpresa(ctx, (r) => r.assinatura.iniciarTesteComPix('mensal')),
        ).rejects.toBeInstanceOf(TesteJaUsado);
        await expect(
          d.naEmpresa(ctx, (r) => r.assinatura.iniciarCheckout('asaas', `chk_${randomUUID()}`, true)),
        ).rejects.toBeInstanceOf(TesteJaUsado);

        expect(await d.naEmpresa(ctx, (r) => r.assinatura.cancelar())).toEqual(fim);
        expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({
          situacao: 'cancelada',
          pagoAte: fim,
        });
        expect(await d.naEmpresa(ctx, (r) => r.assinatura.cobranca())).toMatchObject({
          proximaCobranca: null,
        });
        await expect(d.naEmpresa(ctx, (r) => r.assinatura.cancelar())).rejects.toBeInstanceOf(
          AssinaturaEmOutraSituacao,
        );
        // Assinar de novo, sem teste, continua possível.
        await d.naEmpresa(ctx, (r) => r.assinatura.iniciarCheckout('asaas', `chk_${randomUUID()}`, false));
      });

      it('quem não é o dono da empresa não testa, não vai ao checkout e não cancela', async () => {
        const d = criar();
        const a = await empresa(d);
        const b = await empresa(d);
        const deFora = { empresaId: a.conta.empresaId, usuarioId: b.conta.usuarioId };
        await expect(
          d.naEmpresa(deFora, (r) => r.assinatura.iniciarTesteComPix('mensal')),
        ).rejects.toBeInstanceOf(SoODonoMudaOPlano);
        await expect(
          d.naEmpresa(deFora, (r) => r.assinatura.iniciarCheckout('asaas', `chk_${randomUUID()}`, true)),
        ).rejects.toBeInstanceOf(SoODonoMudaOPlano);
        await expect(d.naEmpresa(deFora, (r) => r.assinatura.cancelar())).rejects.toBeInstanceOf(
          SoODonoMudaOPlano,
        );
        expect(await d.naEmpresa(a.ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({ plano: 'free' });
      });

      it('no Grátis não há o que cancelar', async () => {
        const d = criar();
        const { ctx } = await empresa(d);
        await expect(d.naEmpresa(ctx, (r) => r.assinatura.cancelar())).rejects.toBeInstanceOf(
          AssinaturaEmOutraSituacao,
        );
      });
    });

    describe('plano', () => {
      const DIA = 24 * 60 * 60 * 1000;
      const proAte = (dias: number): Assinatura => ({
        plano: 'pro',
        situacao: dias > 0 ? 'ativa' : 'cancelada',
        testeAte: null,
        pagoAte: new Date(Date.now() + dias * DIA),
      });

      async function empresa(d: Dados) {
        const c = novaConta();
        await d.criarConta(c);
        return { conta: c, ctx: { empresaId: c.empresaId, usuarioId: c.usuarioId } };
      }

      it('a empresa nova começa no Grátis e não vê a assinatura de outra', async () => {
        const d = criar();
        const a = await empresa(d);
        const b = await empresa(d);
        await mudarAssinatura(d, b.conta.empresaId, proAte(30));
        expect(await d.naEmpresa(a.ctx, (r) => r.assinatura.daEmpresa())).toEqual({
          plano: 'free',
          situacao: null,
          testeAte: null,
          pagoAte: null,
        });
        expect(await d.naEmpresa(b.ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({
          plano: 'pro',
          situacao: 'ativa',
        });
      });

      it('quem criou a conta é o dono, e não tem papel em outra empresa', async () => {
        const d = criar();
        const a = await empresa(d);
        const b = await empresa(d);
        expect(await d.naEmpresa(a.ctx, (r) => r.membros.meuPapel())).toBe('dono');
        const naOutra = { empresaId: b.conta.empresaId, usuarioId: a.conta.usuarioId };
        expect(await d.naEmpresa(naOutra, (r) => r.membros.meuPapel())).toBeUndefined();
      });

      it('no Grátis, a 4ª obra ativa é recusada com LimiteDoPlano', async () => {
        const d = criar();
        const { ctx } = await empresa(d);
        for (const nome of ['Casa 1', 'Casa 2', 'Casa 3'])
          await d.naEmpresa(ctx, (r) => r.obras.criar({ nome }));
        await expect(d.naEmpresa(ctx, (r) => r.obras.criar({ nome: 'Casa 4' }))).rejects.toBeInstanceOf(
          LimiteDoPlano,
        );
        expect(await d.naEmpresa(ctx, (r) => r.obras.contarAtivas())).toBe(3);
      });

      it('quando o Pro acaba, obra além da 3ª fica só consulta, e arquivar continua livre', async () => {
        const d = criar();
        const { conta, ctx } = await empresa(d);
        await mudarAssinatura(d, conta.empresaId, proAte(30));
        const obras: Obra[] = [];
        for (const nome of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4'])
          obras.push(await d.naEmpresa(ctx, (r) => r.obras.criar({ nome })));
        const quarta = obras[3]!;
        const lancamento = await d.naEmpresa(ctx, (r) =>
          r.lancamentos.criar({
            obraId: quarta.id,
            tipo: 'despesa',
            categoria: 'material',
            valorCentavos: 1000,
            data: '2026-12-01',
          }),
        );

        await mudarAssinatura(d, conta.empresaId, proAte(-10));
        await expect(
          d.naEmpresa(ctx, (r) => r.obras.alterar(quarta.id, { nome: 'Outro nome' })),
        ).rejects.toBeInstanceOf(ObraSoConsulta);
        await expect(
          d.naEmpresa(ctx, (r) => r.lancamentos.alterar(lancamento!.id, { valorCentavos: 2000 })),
        ).rejects.toBeInstanceOf(ObraSoConsulta);
        await expect(
          d.naEmpresa(ctx, (r) =>
            r.lancamentos.criar({
              obraId: quarta.id,
              tipo: 'receita',
              categoria: 'outros',
              valorCentavos: 500,
              data: '2026-12-02',
            }),
          ),
        ).rejects.toBeInstanceOf(ObraSoConsulta);
        // As três mais antigas continuam editáveis, e nada foi apagado.
        expect(
          await d.naEmpresa(ctx, (r) => r.obras.alterar(obras[0]!.id, { nome: 'Casa 1b' })),
        ).toMatchObject({
          nome: 'Casa 1b',
        });
        expect(await d.naEmpresa(ctx, (r) => r.lancamentos.buscar(lancamento!.id))).toMatchObject({
          valorCentavos: 1000,
        });

        // Arquivar a 1ª libera a 4ª.
        expect(await d.naEmpresa(ctx, (r) => r.obras.arquivar(obras[0]!.id))).toBe(true);
        expect(await d.naEmpresa(ctx, (r) => r.obras.alterar(quarta.id, { nome: 'Casa 4b' }))).toMatchObject({
          nome: 'Casa 4b',
        });
      });
    });
  });
}
