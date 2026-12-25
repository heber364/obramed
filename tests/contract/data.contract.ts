/**
 * Testes de contrato das portas de dados (src/domain/repositories.ts).
 * TODO adaptador precisa passar aqui: hoje o Postgres e o em memória.
 * Um adaptador novo (outro banco, outra biblioteca) só entra se passar.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { todayInSaoPaulo } from '@/lib/dates';
import type {
  Photo,
  Subscription,
  BillingEvent,
  NewPhoto,
  NewEntry,
  NewDiaryEntry,
  Project,
  TotalByCategory,
} from '@/domain/entities';
import type { Data, NewAccount } from '@/domain/repositories';
import {
  SubscriptionInOtherStatus,
  PlanLimit,
  ReadOnlyProject,
  OnlyOwnerChangesPlan,
  TrialAlreadyUsed,
} from '@/domain/rules/plans';

function novaConta(): NewAccount {
  const userId = randomUUID();
  return {
    userId: userId,
    companyId: randomUUID(),
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  };
}

/** Faz o papel da cobrança nos testes: a app não muda assinatura. */
export type MudarAssinatura = (d: Data, companyId: string, a: Subscription) => Promise<void>;

export function testarContratoDeDados(
  name: string,
  criar: () => Data,
  mudarAssinatura: MudarAssinatura,
): void {
  describe(`contrato de dados: ${name}`, () => {
    it('cria conta e acha o usuário pelo e-mail', async () => {
      const d = criar();
      const conta = novaConta();
      expect(await d.createAccount(conta)).toBe('criada');
      const usuario = await d.users.findByEmail(conta.email);
      expect(usuario).toMatchObject({
        id: conta.userId,
        email: conta.email,
        passwordHash: conta.passwordHash,
      });
      expect(await d.companiesOfUser(conta.userId)).toEqual([conta.companyId]);
    });

    it('recusa e-mail repetido sem criar nada pela metade', async () => {
      const d = criar();
      const conta = novaConta();
      await d.createAccount(conta);
      const repetida = { ...novaConta(), email: conta.email };
      expect(await d.createAccount(repetida)).toBe('email_em_uso');
      expect(await d.companiesOfUser(repetida.userId)).toEqual([]);
    });

    it('obras de uma empresa não aparecem para outra', async () => {
      const d = criar();
      const a = novaConta();
      const b = novaConta();
      await d.createAccount(a);
      await d.createAccount(b);
      const ctxA = { companyId: a.companyId, userId: a.userId };
      const ctxB = { companyId: b.companyId, userId: b.userId };

      const obraA = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Casa da A' }));
      await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Casa da B' }));
      expect(obraA.companyId).toBe(a.companyId);

      const vistasPorA = await d.forCompany(ctxA, (r) => r.projects.list());
      expect(vistasPorA.map((o) => o.name)).toEqual(['Casa da A']);
      const vistasPorB = await d.forCompany(ctxB, (r) => r.projects.list());
      expect(vistasPorB.map((o) => o.name)).toEqual(['Casa da B']);
    });

    describe('obras', () => {
      async function duasEmpresas(d: Data) {
        const a = novaConta();
        const b = novaConta();
        await d.createAccount(a);
        await d.createAccount(b);
        return {
          a,
          ctxA: { companyId: a.companyId, userId: a.userId },
          ctxB: { companyId: b.companyId, userId: b.userId },
        };
      }

      it('cria obra com todos os dados e acha pelo id', async () => {
        const d = criar();
        const { a, ctxA } = await duasEmpresas(d);
        const criada = await d.forCompany(ctxA, (r) =>
          r.projects.create({
            name: 'Casa de teste',
            address: 'Rua Inventada, 1',
            startDate: '2026-09-02',
            plannedValueCents: 25_000_000_00,
          }),
        );
        expect(criada).toMatchObject({
          companyId: a.companyId,
          name: 'Casa de teste',
          address: 'Rua Inventada, 1',
          startDate: '2026-09-02',
          plannedValueCents: 25_000_000_00,
          createdBy: a.userId,
          createdByName: 'Pessoa de teste',
          archivedAt: null,
        });
        const achada = await d.forCompany(ctxA, (r) => r.projects.find(criada.id));
        expect(achada).toEqual(criada);
      });

      it('campos opcionais ficam vazios', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        const nova = { name: 'Só o nome', startDate: '2026-12-01' };
        const obra = await d.forCompany(ctxA, (r) => r.projects.create(nova));
        expect(obra).toMatchObject({ address: null, plannedValueCents: null, startDate: '2026-12-01' });
      });

      it('busca com id que não é uuid devolve undefined sem erro', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        expect(await d.forCompany(ctxA, (r) => r.projects.find('nao-e-uuid'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.projects.archive('nao-e-uuid'))).toBe(false);
        expect(
          await d.forCompany(ctxA, (r) => r.projects.update('nao-e-uuid', { name: 'x' })),
        ).toBeUndefined();
      });

      it('altera só os campos enviados', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        const obra = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Antes', address: 'Rua A', startDate: '2026-01-10' }),
        );
        const alterada = await d.forCompany(ctxA, (r) =>
          r.projects.update(obra.id, { name: 'Depois', plannedValueCents: 1000 }),
        );
        expect(alterada).toMatchObject({
          name: 'Depois',
          address: 'Rua A',
          startDate: '2026-01-10',
          plannedValueCents: 1000,
        });
      });

      it('arquivar tira a obra das ativas, mas não apaga', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        const nova = { name: 'Vai arquivar', startDate: '2026-01-10' };
        const obra = await d.forCompany(ctxA, (r) => r.projects.create(nova));
        expect(await d.forCompany(ctxA, (r) => r.projects.countActive())).toBe(1);

        expect(await d.forCompany(ctxA, (r) => r.projects.archive(obra.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.projects.archive(obra.id))).toBe(false);

        expect(await d.forCompany(ctxA, (r) => r.projects.countActive())).toBe(0);
        expect(await d.forCompany(ctxA, (r) => r.projects.listActive())).toEqual([]);
        const todas = await d.forCompany(ctxA, (r) => r.projects.list());
        expect(todas.map((o) => o.id)).toEqual([obra.id]);
        expect(todas[0]?.archivedAt).toBeInstanceOf(Date);
      });

      it('lista ativas da mais nova para a mais antiga', async () => {
        const d = criar();
        const { ctxA } = await duasEmpresas(d);
        await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Primeira', startDate: '2026-01-10' }));
        await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Segunda', startDate: '2026-01-11' }));
        const ativas = await d.forCompany(ctxA, (r) => r.projects.listActive());
        expect(ativas.map((o) => o.name)).toEqual(['Segunda', 'Primeira']);
      });

      it('outra empresa não lê, não altera e não arquiva a obra', async () => {
        const d = criar();
        const { ctxA, ctxB } = await duasEmpresas(d);
        const obra = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Da A', startDate: '2026-01-10' }),
        );

        expect(await d.forCompany(ctxB, (r) => r.projects.find(obra.id))).toBeUndefined();
        const invasao = { name: 'invasão' };
        expect(await d.forCompany(ctxB, (r) => r.projects.update(obra.id, invasao))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.projects.archive(obra.id))).toBe(false);
        expect(await d.forCompany(ctxB, (r) => r.projects.countActive())).toBe(0);

        const daA = await d.forCompany(ctxA, (r) => r.projects.find(obra.id));
        expect(daA).toMatchObject({ name: 'Da A', archivedAt: null });
      });
    });

    describe('lançamentos', () => {
      async function obraComDuasEmpresas(d: Data) {
        const a = novaConta();
        const b = novaConta();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const obra = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Obra da A', startDate: '2026-12-01' }),
        );
        const obraDaB = await d.forCompany(ctxB, (r) =>
          r.projects.create({ name: 'Obra da B', startDate: '2026-12-01' }),
        );
        return { a, ctxA, ctxB, obra, obraDaB };
      }

      const despesa = (obraId: string, extra: Partial<NewEntry> = {}): NewEntry => ({
        projectId: obraId,
        type: 'despesa',
        category: 'material',
        amountCents: 1_480_00,
        date: '2026-12-10',
        description: 'Cimento e areia',
        ...extra,
      });

      it('lança despesa e acha pelo id, com quem lançou', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const criado = await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id)));
        expect(criado).toMatchObject({
          companyId: a.companyId,
          projectId: obra.id,
          type: 'despesa',
          category: 'material',
          amountCents: 1_480_00,
          date: '2026-12-10',
          description: 'Cimento e areia',
          createdBy: a.userId,
          createdByName: 'Pessoa de teste',
          updatedBy: null,
          updatedAt: null,
        });
        expect(criado?.createdAt).toBeInstanceOf(Date);
        const achado = await d.forCompany(ctxA, (r) => r.entries.find(criado!.id));
        expect(achado).toEqual(criado);
      });

      it('descrição é opcional', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const semDescricao = { ...despesa(obra.id), description: undefined };
        const criado = await d.forCompany(ctxA, (r) => r.entries.create(semDescricao));
        expect(criado?.description).toBeNull();
      });

      it('não lança em obra que não existe ou é de outra empresa', async () => {
        const d = criar();
        const { ctxA, obraDaB } = await obraComDuasEmpresas(d);
        expect(await d.forCompany(ctxA, (r) => r.entries.create(despesa(obraDaB.id)))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.create(despesa(randomUUID())))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.create(despesa('nao-e-uuid')))).toBeUndefined();
        // A transação continua usável depois da recusa.
        const resultado = await d.forCompany(ctxA, async (r) => {
          await r.entries.create(despesa(obraDaB.id));
          return r.projects.countActive();
        });
        expect(resultado).toBe(1);
      });

      it('lista do mais novo para o mais antigo e filtra por período, tipo e categoria', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        // Um lançamento por transação, como na tela.
        const novos: NewEntry[] = [
          despesa(obra.id, { date: '2026-11-30', description: 'Novembro' }),
          despesa(obra.id, { date: '2026-12-02', description: 'Dia 2, primeiro' }),
          despesa(obra.id, { date: '2026-12-02', description: 'Dia 2, segundo' }),
          despesa(obra.id, { date: '2026-12-05', category: 'outros', description: 'Outra despesa' }),
          {
            ...despesa(obra.id, { date: '2026-12-20', description: 'Outra receita' }),
            type: 'receita',
            category: 'outros',
          },
        ];
        for (const novo of novos) await d.forCompany(ctxA, (r) => r.entries.create(novo));

        const dezembro = { projectId: obra.id, from: '2026-12-01', to: '2026-12-31' };
        const doMes = await d.forCompany(ctxA, (r) => r.entries.list(dezembro));
        expect(doMes.map((l) => l.description)).toEqual([
          'Outra receita',
          'Outra despesa',
          'Dia 2, segundo',
          'Dia 2, primeiro',
        ]);

        const outrasDespesas = await d.forCompany(ctxA, (r) =>
          r.entries.list({ ...dezembro, type: 'despesa', category: 'outros' }),
        );
        expect(outrasDespesas.map((l) => l.description)).toEqual(['Outra despesa']);

        const tudo = await d.forCompany(ctxA, (r) => r.entries.list({ projectId: obra.id }));
        expect(tudo).toHaveLength(5);
      });

      it('soma por tipo e categoria, sem os excluídos', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const totais = await d.forCompany(ctxA, async (r) => {
          await r.entries.create(despesa(obra.id, { amountCents: 100_00 }));
          await r.entries.create(despesa(obra.id, { amountCents: 250_50 }));
          const excluido = await r.entries.create(despesa(obra.id, { amountCents: 9_999_00 }));
          await r.entries.delete(excluido!.id);
          await r.entries.create(despesa(obra.id, { category: 'mao_de_obra', amountCents: 800_00 }));
          await r.entries.create({ ...despesa(obra.id), type: 'receita', category: 'parcela_caixa' });
          return r.entries.totalsByCategory({ projectId: obra.id });
        });
        const ordenar = (t: TotalByCategory[]) =>
          [...t].sort((x, y) => `${x.type}${x.category}`.localeCompare(`${y.type}${y.category}`));
        expect(ordenar(totais)).toEqual([
          { type: 'despesa', category: 'mao_de_obra', count: 1, totalCents: 800_00 },
          { type: 'despesa', category: 'material', count: 2, totalCents: 350_50 },
          { type: 'receita', category: 'parcela_caixa', count: 1, totalCents: 1_480_00 },
        ]);
        const vazio = await d.forCompany(ctxA, (r) =>
          r.entries.totalsByCategory({ projectId: obra.id, from: '2027-01-01' }),
        );
        expect(vazio).toEqual([]);
      });

      it('altera só os campos enviados e guarda quem alterou', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const criado = await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id)));
        const alterado = await d.forCompany(ctxA, (r) =>
          r.entries.update(criado!.id, { amountCents: 1_500_00, description: null }),
        );
        expect(alterado).toMatchObject({
          category: 'material',
          date: '2026-12-10',
          amountCents: 1_500_00,
          description: null,
          updatedBy: a.userId,
          updatedByName: 'Pessoa de teste',
        });
        expect(alterado?.updatedAt).toBeInstanceOf(Date);
      });

      it('excluir tira das leituras e não deixa alterar nem excluir de novo', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const criado = await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id)));
        const id = criado!.id;
        expect(await d.forCompany(ctxA, (r) => r.entries.delete(id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.entries.delete(id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.entries.find(id))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.update(id, { amountCents: 1 }))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.list({ projectId: obra.id }))).toEqual([]);
      });

      it('id que não é uuid devolve vazio sem erro', async () => {
        const d = criar();
        const { ctxA } = await obraComDuasEmpresas(d);
        expect(await d.forCompany(ctxA, (r) => r.entries.find('nao-e-uuid'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.delete('nao-e-uuid'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.entries.update('nao-e-uuid', {}))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.list({ projectId: 'nao-e-uuid' }))).toEqual([]);
        const totais = await d.forCompany(ctxA, (r) => r.entries.totalsByCategory({ projectId: 'x' }));
        expect(totais).toEqual([]);
      });

      it('outra empresa não lê, não altera, não exclui e não soma o lançamento', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await obraComDuasEmpresas(d);
        const criado = await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id)));
        const id = criado!.id;

        expect(await d.forCompany(ctxB, (r) => r.entries.find(id))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.entries.update(id, { amountCents: 1 }))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.entries.delete(id))).toBe(false);
        expect(await d.forCompany(ctxB, (r) => r.entries.list({ projectId: obra.id }))).toEqual([]);
        const totaisB = await d.forCompany(ctxB, (r) => r.entries.totalsByCategory({ projectId: obra.id }));
        expect(totaisB).toEqual([]);

        const daA = await d.forCompany(ctxA, (r) => r.entries.find(id));
        expect(daA).toMatchObject({ amountCents: 1_480_00, updatedBy: null });
      });
    });

    it('guarda, acha e remove sessões', async () => {
      const d = criar();
      const conta = novaConta();
      await d.createAccount(conta);
      const sessao = {
        idHash: randomUUID().replaceAll('-', ''),
        userId: conta.userId,
        companyId: conta.companyId,
        expiresAt: new Date(Date.now() + 60_000),
      };
      await d.sessions.create(sessao);
      const achada = await d.sessions.find(sessao.idHash);
      expect(achada?.userId).toBe(conta.userId);
      expect(achada?.expiresAt.getTime()).toBe(sessao.expiresAt.getTime());
      await d.sessions.remove(sessao.idHash);
      expect(await d.sessions.find(sessao.idHash)).toBeUndefined();
    });

    it('conta, registra e limpa tentativas de login por chave', async () => {
      const d = criar();
      const chave = `email:${randomUUID()}`;
      const outra = `ip:${randomUUID()}`;
      const desde = new Date(Date.now() - 60_000);
      await d.loginAttempts.record([chave, chave, outra]);
      expect(await d.loginAttempts.countSince([chave, outra], desde)).toEqual({ [chave]: 2, [outra]: 1 });
      await d.loginAttempts.clear(chave);
      expect(await d.loginAttempts.countSince([chave], desde)).toEqual({ [chave]: 0 });
    });

    describe('despesa ligada a uma etapa (issue 105)', () => {
      async function obraComEtapas(d: Data) {
        const a = novaConta();
        const b = novaConta();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const obra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const outraObra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Outra obra da A' }));
        const obraDaB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        const [fundacao, alvenaria] = (await d.forCompany(ctxA, (r) =>
          r.stages.saveList(obra.id, [
            { name: 'Fundação', weight: 40 },
            { name: 'Alvenaria', weight: 60 },
          ]),
        ))!;
        const [daOutraObra] = (await d.forCompany(ctxA, (r) =>
          r.stages.saveList(outraObra.id, [{ name: 'Cobertura', weight: 100 }]),
        ))!;
        const [daB] = (await d.forCompany(ctxB, (r) =>
          r.stages.saveList(obraDaB.id, [{ name: 'Fundação', weight: 100 }]),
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

      const despesa = (obraId: string, extra: Partial<NewEntry> = {}): NewEntry => ({
        projectId: obraId,
        type: 'despesa',
        category: 'material',
        amountCents: 1_000_00,
        date: '2026-12-10',
        ...extra,
      });

      it('lança despesa com etapa e sem etapa, com o nome da etapa', async () => {
        const d = criar();
        const { ctxA, obra, alvenaria } = await obraComEtapas(d);
        const comEtapa = await d.forCompany(ctxA, (r) =>
          r.entries.create(despesa(obra.id, { stageId: alvenaria.id })),
        );
        expect(comEtapa).toMatchObject({ stageId: alvenaria.id, stageName: 'Alvenaria' });
        expect(await d.forCompany(ctxA, (r) => r.entries.find(comEtapa!.id))).toEqual(comEtapa);
        const semEtapa = await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id)));
        expect(semEtapa).toMatchObject({ stageId: null, stageName: null });
      });

      it('não aceita etapa de outra obra nem de outra empresa, ao lançar e ao alterar', async () => {
        const d = criar();
        const { ctxA, obra, daOutraObra, daB } = await obraComEtapas(d);
        for (const etapaId of [daOutraObra.id, daB.id, 'nao-e-uuid']) {
          expect(
            await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id, { stageId: etapaId }))),
          ).toBeUndefined();
        }
        const lancado = await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id)));
        for (const etapaId of [daOutraObra.id, daB.id]) {
          expect(
            await d.forCompany(ctxA, (r) => r.entries.update(lancado!.id, { stageId: etapaId })),
          ).toBeUndefined();
        }
        expect((await d.forCompany(ctxA, (r) => r.entries.find(lancado!.id)))?.stageId).toBeNull();
      });

      it('receita com etapa é recusada', async () => {
        const d = criar();
        const { ctxA, obra, fundacao } = await obraComEtapas(d);
        await expect(
          d.forCompany(ctxA, (r) =>
            r.entries.create(
              despesa(obra.id, { type: 'receita', category: 'parcela_caixa', stageId: fundacao.id }),
            ),
          ),
        ).rejects.toThrow(/lancamentos_etapa_so_em_despesa/);
      });

      it('alterar troca e tira a etapa; sem etapaId, a etapa fica como está', async () => {
        const d = criar();
        const { ctxA, obra, fundacao, alvenaria } = await obraComEtapas(d);
        const l = await d.forCompany(ctxA, (r) =>
          r.entries.create(despesa(obra.id, { stageId: fundacao.id })),
        );
        const outroCampo = await d.forCompany(ctxA, (r) => r.entries.update(l!.id, { description: 'Areia' }));
        expect(outroCampo).toMatchObject({ description: 'Areia', stageId: fundacao.id });
        const trocada = await d.forCompany(ctxA, (r) => r.entries.update(l!.id, { stageId: alvenaria.id }));
        expect(trocada).toMatchObject({ stageId: alvenaria.id, stageName: 'Alvenaria' });
        const tirada = await d.forCompany(ctxA, (r) => r.entries.update(l!.id, { stageId: null }));
        expect(tirada).toMatchObject({ stageId: null, stageName: null });
      });

      it('renomear a etapa muda o nome nas despesas antigas, e arquivar mantém a etapa nelas', async () => {
        const d = criar();
        const { ctxA, obra, fundacao, alvenaria } = await obraComEtapas(d);
        const l = await d.forCompany(ctxA, (r) =>
          r.entries.create(despesa(obra.id, { stageId: alvenaria.id })),
        );
        await d.forCompany(ctxA, (r) =>
          r.stages.saveList(obra.id, [
            { id: fundacao.id, name: 'Fundação', weight: 40 },
            { id: alvenaria.id, name: 'Alvenaria e reboco', weight: 60 },
          ]),
        );
        expect((await d.forCompany(ctxA, (r) => r.entries.find(l!.id)))?.stageName).toBe(
          'Alvenaria e reboco',
        );
        // Tira a Alvenaria da lista: ela é arquivada, não apagada.
        await d.forCompany(ctxA, (r) =>
          r.stages.saveList(obra.id, [{ id: fundacao.id, name: 'Fundação', weight: 100 }]),
        );
        expect(await d.forCompany(ctxA, (r) => r.entries.find(l!.id))).toMatchObject({
          stageId: alvenaria.id,
          stageName: 'Alvenaria e reboco',
        });
      });

      it('soma as despesas por etapa: ativas na ordem, arquivadas depois, "Sem etapa" no fim', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, obraDaB, fundacao, alvenaria, daB } = await obraComEtapas(d);
        await d.forCompany(ctxA, async (r) => {
          await r.entries.create(despesa(obra.id, { stageId: alvenaria.id, amountCents: 300 }));
          await r.entries.create(despesa(obra.id, { stageId: alvenaria.id, amountCents: 200 }));
          await r.entries.create(despesa(obra.id, { stageId: fundacao.id, amountCents: 100 }));
          await r.entries.create(despesa(obra.id, { amountCents: 50 }));
          // Fora da soma: receita, excluída e fora do período.
          await r.entries.create(despesa(obra.id, { type: 'receita', category: 'parcela_caixa' }));
          const excluida = await r.entries.create(despesa(obra.id, { stageId: fundacao.id }));
          await r.entries.delete(excluida!.id);
          await r.entries.create(despesa(obra.id, { stageId: fundacao.id, date: '2026-11-30' }));
          // Arquiva a Fundação: continua na soma, depois das ativas.
          await r.stages.saveList(obra.id, [{ id: alvenaria.id, name: 'Alvenaria', weight: 100 }]);
        });
        await d.forCompany(ctxB, (r) => r.entries.create(despesa(obraDaB.id, { stageId: daB.id })));

        const filtro = { projectId: obra.id, from: '2026-12-01', to: '2026-12-31' };
        expect(await d.forCompany(ctxA, (r) => r.entries.totalsByStage(filtro))).toEqual([
          {
            stageId: alvenaria.id,
            name: 'Alvenaria',
            position: 0,
            archived: false,
            count: 2,
            totalCents: 500,
          },
          {
            stageId: fundacao.id,
            name: 'Fundação',
            position: 0,
            archived: true,
            count: 1,
            totalCents: 100,
          },
          { stageId: null, name: null, position: null, archived: false, count: 1, totalCents: 50 },
        ]);
        // A outra empresa não vê nada da obra da A.
        expect(await d.forCompany(ctxB, (r) => r.entries.totalsByStage(filtro))).toEqual([]);
      });

      it('a etapa da última despesa, se ainda ativa', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, fundacao, alvenaria } = await obraComEtapas(d);
        expect(await d.forCompany(ctxA, (r) => r.entries.lastExpenseStage(obra.id))).toBeNull();
        await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id, { stageId: fundacao.id })));
        await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id, { stageId: alvenaria.id })));
        // A receita não conta.
        await d.forCompany(ctxA, (r) =>
          r.entries.create(despesa(obra.id, { type: 'receita', category: 'parcela_caixa' })),
        );
        expect(await d.forCompany(ctxA, (r) => r.entries.lastExpenseStage(obra.id))).toBe(alvenaria.id);
        expect(await d.forCompany(ctxB, (r) => r.entries.lastExpenseStage(obra.id))).toBeNull();
        // Arquivada a etapa da última, o campo volta a "Sem etapa".
        await d.forCompany(ctxA, (r) =>
          r.stages.saveList(obra.id, [{ id: fundacao.id, name: 'Fundação', weight: 100 }]),
        );
        expect(await d.forCompany(ctxA, (r) => r.entries.lastExpenseStage(obra.id))).toBeNull();
        await d.forCompany(ctxA, (r) => r.entries.create(despesa(obra.id)));
        expect(await d.forCompany(ctxA, (r) => r.entries.lastExpenseStage(obra.id))).toBeNull();
      });
    });

    describe('etapas', () => {
      async function obraComDuasEmpresas(d: Data) {
        const a = novaConta();
        const b = novaConta();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const obra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const obraDaB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        return { a, ctxA, ctxB, obra, obraDaB };
      }

      const tres = [
        { name: 'Fundação', weight: 30 },
        { name: 'Alvenaria', weight: 50 },
        { name: 'Pintura', weight: 20 },
      ];

      it('cria a lista em ordem, com 0% em cada etapa', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const lista = await d.forCompany(ctxA, (r) => r.stages.saveList(obra.id, tres));
        expect(lista?.map((e) => [e.name, e.position, e.weight, e.percentComplete])).toEqual([
          ['Fundação', 0, 30, 0],
          ['Alvenaria', 1, 50, 0],
          ['Pintura', 2, 20, 0],
        ]);
        expect(lista?.every((e) => e.companyId === a.companyId && e.projectId === obra.id)).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.stages.list(obra.id))).toEqual(lista);
      });

      it('reordena, renomeia, cria e tira etapas, mantendo o andamento', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const [fundacao, alvenaria, pintura] =
          (await d.forCompany(ctxA, (r) => r.stages.saveList(obra.id, tres))) ?? [];
        await d.forCompany(ctxA, (r) => r.stages.updateProgress(alvenaria!.id, 40));

        const nova = await d.forCompany(ctxA, (r) =>
          r.stages.saveList(obra.id, [
            { id: alvenaria!.id, name: 'Alvenaria e reboco', weight: 50 },
            { id: fundacao!.id, name: 'Fundação', weight: 30 },
            { name: 'Cobertura', weight: 20 },
          ]),
        );
        expect(nova?.map((e) => [e.name, e.position, e.weight, e.percentComplete])).toEqual([
          ['Alvenaria e reboco', 0, 50, 40],
          ['Fundação', 1, 30, 0],
          ['Cobertura', 2, 20, 0],
        ]);
        expect(nova?.[0]?.updatedBy).toBe(a.userId);
        // A etapa tirada some das leituras, mas o histórico dela fica.
        expect(await d.forCompany(ctxA, (r) => r.stages.find(pintura!.id))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.stages.history(alvenaria!.id))).toHaveLength(1);
      });

      it('recusa a lista inteira se um id não é etapa ativa da obra', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, obraDaB } = await obraComDuasEmpresas(d);
        const daA = (await d.forCompany(ctxA, (r) => r.stages.saveList(obra.id, tres))) ?? [];
        const daB = (await d.forCompany(ctxB, (r) => r.stages.saveList(obraDaB.id, tres))) ?? [];
        const outraObra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Outra obra da A' }));

        for (const id of [daB[0]!.id, randomUUID(), 'nao-e-uuid']) {
          expect(
            await d.forCompany(ctxA, (r) => r.stages.saveList(obra.id, [{ id, name: 'X', weight: 100 }])),
          ).toBeUndefined();
        }
        // Etapa da mesma empresa, mas de outra obra.
        expect(
          await d.forCompany(ctxA, (r) =>
            r.stages.saveList(outraObra.id, [{ id: daA[0]!.id, name: 'X', weight: 100 }]),
          ),
        ).toBeUndefined();
        // Id repetido.
        expect(
          await d.forCompany(ctxA, (r) =>
            r.stages.saveList(obra.id, [
              { id: daA[0]!.id, name: 'X', weight: 50 },
              { id: daA[0]!.id, name: 'Y', weight: 50 },
            ]),
          ),
        ).toBeUndefined();
        // Nada mudou, e a transação continua usável.
        expect(await d.forCompany(ctxA, (r) => r.stages.list(obra.id))).toEqual(daA);
      });

      it('não salva lista em obra de outra empresa, inexistente ou com id inválido', async () => {
        const d = criar();
        const { ctxA, obraDaB } = await obraComDuasEmpresas(d);
        for (const obraId of [obraDaB.id, randomUUID(), 'nao-e-uuid']) {
          expect(await d.forCompany(ctxA, (r) => r.stages.saveList(obraId, tres))).toBeUndefined();
          expect(await d.forCompany(ctxA, (r) => r.stages.list(obraId))).toEqual([]);
        }
      });

      it('atualiza o andamento e guarda o histórico, do mais novo para o mais antigo', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const [etapa] = (await d.forCompany(ctxA, (r) => r.stages.saveList(obra.id, tres))) ?? [];
        const id = etapa!.id;

        const primeira = await d.forCompany(ctxA, (r) => r.stages.updateProgress(id, 50));
        expect(primeira?.status).toBe('salvo');
        expect(primeira?.stage).toMatchObject({ percentComplete: 50, updatedBy: a.userId });
        await d.forCompany(ctxA, (r) => r.stages.updateProgress(id, 40)); // correção para baixo

        const h = await d.forCompany(ctxA, (r) => r.stages.history(id));
        expect(h.map((m) => [m.from, m.to])).toEqual([
          [50, 40],
          [0, 50],
        ]);
        expect(h[0]).toMatchObject({ stageId: id, createdBy: a.userId, createdByName: 'Pessoa de teste' });
      });

      it('sem mudança não entra no histórico', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const [etapa] = (await d.forCompany(ctxA, (r) => r.stages.saveList(obra.id, tres))) ?? [];
        const r1 = await d.forCompany(ctxA, (r) => r.stages.updateProgress(etapa!.id, 0));
        expect(r1?.status).toBe('sem_mudanca');
        expect(await d.forCompany(ctxA, (r) => r.stages.history(etapa!.id))).toEqual([]);
      });

      it('com valor esperado diferente do atual, avisa e não grava', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const [etapa] = (await d.forCompany(ctxA, (r) => r.stages.saveList(obra.id, tres))) ?? [];
        await d.forCompany(ctxA, (r) => r.stages.updateProgress(etapa!.id, 60));
        // A tela foi aberta quando a etapa estava em 0%.
        const r = await d.forCompany(ctxA, (rr) => rr.stages.updateProgress(etapa!.id, 30, 0));
        expect(r?.status).toBe('mudou_antes');
        expect(r?.stage.percentComplete).toBe(60);
        expect(await d.forCompany(ctxA, (rr) => rr.stages.history(etapa!.id))).toHaveLength(1);
        // Com o valor certo, grava.
        const ok = await d.forCompany(ctxA, (rr) => rr.stages.updateProgress(etapa!.id, 30, 60));
        expect(ok?.status).toBe('salvo');
      });

      it('outra empresa não lê, não muda, não vê histórico e não tira etapa', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, obraDaB } = await obraComDuasEmpresas(d);
        const [etapa] = (await d.forCompany(ctxA, (r) => r.stages.saveList(obra.id, tres))) ?? [];
        await d.forCompany(ctxA, (r) => r.stages.updateProgress(etapa!.id, 50));

        expect(await d.forCompany(ctxB, (r) => r.stages.list(obra.id))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.stages.find(etapa!.id))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.stages.updateProgress(etapa!.id, 100))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.stages.history(etapa!.id))).toEqual([]);
        // B salvando a própria lista não tira a etapa da A.
        await d.forCompany(ctxB, (r) => r.stages.saveList(obraDaB.id, []));
        expect(await d.forCompany(ctxA, (r) => r.stages.find(etapa!.id))).toMatchObject({
          percentComplete: 50,
        });
      });

      it('ids que não são uuid voltam vazios', async () => {
        const d = criar();
        const { ctxA } = await obraComDuasEmpresas(d);
        expect(await d.forCompany(ctxA, (r) => r.stages.find('1 or 1=1'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.stages.updateProgress('x', 10))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.stages.history('x'))).toEqual([]);
      });
    });
    describe('diário', () => {
      async function obraComDuasEmpresas(d: Data) {
        const a = novaConta();
        const b = novaConta();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const obra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const obraDaB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        return { a, ctxA, ctxB, obra, obraDaB };
      }

      const dia = (obraId: string, data = '2026-12-15'): NewDiaryEntry => ({
        projectId: obraId,
        date: data,
        weather: 'sol',
        crewSize: 6,
        services: 'Concretagem da laje do 2º andar',
      });

      it('registra o dia e acha pela data, com quem registrou', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const r = await d.forCompany(ctxA, (repos) => repos.diary.create(dia(obra.id)));
        expect(r).toMatchObject({
          status: 'salvo',
          entry: {
            projectId: obra.id,
            companyId: a.companyId,
            date: '2026-12-15',
            weather: 'sol',
            crewSize: 6,
            services: 'Concretagem da laje do 2º andar',
            createdBy: a.userId,
            createdByName: 'Pessoa de teste',
            updatedAt: null,
          },
        });
        const achado = await d.forCompany(ctxA, (repos) => repos.diary.findByDate(obra.id, '2026-12-15'));
        expect(achado).toEqual(r?.status === 'salvo' ? r.entry : undefined);
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate(obra.id, '2026-12-14')),
        ).toBeUndefined();
      });

      it('segundo registro no mesmo dia volta dia já registrado e não grava', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        await d.forCompany(ctxA, (repos) => repos.diary.create(dia(obra.id)));
        const segundo = await d.forCompany(ctxA, (repos) =>
          repos.diary.create({ ...dia(obra.id), weather: 'chuva', services: 'Outro texto' }),
        );
        expect(segundo).toEqual({ status: 'dia_ja_registrado' });
        const lista = await d.forCompany(ctxA, (repos) => repos.diary.list(obra.id));
        expect(lista).toHaveLength(1);
        expect(lista[0]).toMatchObject({ weather: 'sol' });
      });

      it('a mesma data pode ter registro em obras diferentes', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const outra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Outra obra' }));
        await d.forCompany(ctxA, (repos) => repos.diary.create(dia(obra.id)));
        expect(await d.forCompany(ctxA, (repos) => repos.diary.create(dia(outra.id)))).toMatchObject({
          status: 'salvo',
        });
      });

      it('lista do dia mais novo para o mais antigo, de 20 em 20, e carrega mais antes de uma data', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        await d.forCompany(ctxA, async (repos) => {
          for (let i = 1; i <= 25; i++)
            await repos.diary.create(dia(obra.id, `2026-11-${String(i).padStart(2, '0')}`));
        });
        const primeira = await d.forCompany(ctxA, (repos) => repos.diary.list(obra.id));
        expect(primeira).toHaveLength(20);
        expect(primeira[0]?.date).toBe('2026-11-25');
        expect(primeira[19]?.date).toBe('2026-11-06');
        const resto = await d.forCompany(ctxA, (repos) =>
          repos.diary.list(obra.id, { before: primeira[19]!.date }),
        );
        expect(resto.map((r) => r.date)).toEqual([
          '2026-11-05',
          '2026-11-04',
          '2026-11-03',
          '2026-11-02',
          '2026-11-01',
        ]);
        expect(await d.forCompany(ctxA, (repos) => repos.diary.list(obra.id, { limit: 3 }))).toHaveLength(3);
      });

      it('altera só os campos enviados e guarda quem alterou', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const r = await d.forCompany(ctxA, (repos) => repos.diary.create(dia(obra.id)));
        const id = r?.status === 'salvo' ? r.entry.id : '';
        const alterado = await d.forCompany(ctxA, (repos) => repos.diary.update(id, { crewSize: 8 }));
        expect(alterado).toMatchObject({
          status: 'salvo',
          entry: { crewSize: 8, weather: 'sol', updatedBy: a.userId, updatedByName: 'Pessoa de teste' },
        });
        expect(alterado?.status === 'salvo' && alterado.entry.updatedAt).toBeInstanceOf(Date);
      });

      it('trocar para uma data que já tem registro volta dia já registrado e não muda nada', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        await d.forCompany(ctxA, (repos) => repos.diary.create(dia(obra.id, '2026-12-14')));
        const r = await d.forCompany(ctxA, (repos) => repos.diary.create(dia(obra.id, '2026-12-15')));
        const id = r?.status === 'salvo' ? r.entry.id : '';
        // Na mesma unidade de trabalho, para provar que a recusa não derruba o resto.
        const { recusa, depois } = await d.forCompany(ctxA, async (repos) => ({
          recusa: await repos.diary.update(id, { date: '2026-12-14', crewSize: 1 }),
          depois: await repos.diary.update(id, { crewSize: 9 }),
        }));
        expect(recusa).toEqual({ status: 'dia_ja_registrado' });
        expect(depois).toMatchObject({ status: 'salvo', entry: { date: '2026-12-15', crewSize: 9 } });
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate(obra.id, '2026-12-14')),
        ).toMatchObject({ crewSize: 6 });
      });

      it('não registra em obra que não existe ou é de outra empresa', async () => {
        const d = criar();
        const { ctxA, obraDaB } = await obraComDuasEmpresas(d);
        expect(await d.forCompany(ctxA, (repos) => repos.diary.create(dia(obraDaB.id)))).toBeUndefined();
        expect(await d.forCompany(ctxA, (repos) => repos.diary.create(dia(randomUUID())))).toBeUndefined();
      });

      it('outra empresa não lê, não lista e não altera o registro', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await obraComDuasEmpresas(d);
        const r = await d.forCompany(ctxA, (repos) => repos.diary.create(dia(obra.id)));
        const id = r?.status === 'salvo' ? r.entry.id : '';
        expect(await d.forCompany(ctxB, (repos) => repos.diary.list(obra.id))).toEqual([]);
        expect(
          await d.forCompany(ctxB, (repos) => repos.diary.findByDate(obra.id, '2026-12-15')),
        ).toBeUndefined();
        expect(await d.forCompany(ctxB, (repos) => repos.diary.update(id, { crewSize: 0 }))).toBeUndefined();
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate(obra.id, '2026-12-15')),
        ).toMatchObject({ crewSize: 6 });
      });

      it('ids e datas inválidos voltam vazios sem erro', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        expect(await d.forCompany(ctxA, (repos) => repos.diary.list('1 or 1=1'))).toEqual([]);
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.list(obra.id, { before: "x' or '1'='1" })),
        ).toEqual([]);
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate('x', '2026-12-15')),
        ).toBeUndefined();
        expect(await d.forCompany(ctxA, (repos) => repos.diary.findByDate(obra.id, 'ontem'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (repos) => repos.diary.create(dia('x')))).toBeUndefined();
        expect(await d.forCompany(ctxA, (repos) => repos.diary.update('x', { crewSize: 1 }))).toBeUndefined();
      });
    });

    describe('equipe e quem veio no dia (#73)', () => {
      async function cenario(d: Data) {
        const a = novaConta();
        const b = novaConta();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const obra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const registro = async (data: string) => {
          const r = await d.forCompany(ctxA, (repos) =>
            repos.diary.create({
              projectId: obra.id,
              date: data,
              weather: 'sol',
              crewSize: 3,
              services: 'Reboco',
            }),
          );
          if (r?.status !== 'salvo') throw new Error('registro não salvo');
          return r.entry.id;
        };
        return { ctxA, ctxB, obra, registro };
      }

      it('cadastra, lista por nome, edita e tira da equipe sem apagar', async () => {
        const d = criar();
        const { ctxA } = await cenario(d);
        const ze = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ze', jobTitle: 'Pedreiro' }));
        const ana = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ana', jobTitle: 'Servente' }));
        expect(ze).toMatchObject({ name: 'Ze', jobTitle: 'Pedreiro', archivedAt: null });
        expect(ze.createdAt).toBeInstanceOf(Date);
        expect((await d.forCompany(ctxA, (r) => r.crew.list())).map((p) => p.name)).toEqual(['Ana', 'Ze']);
        expect(
          await d.forCompany(ctxA, (r) => r.crew.update(ze.id, { jobTitle: 'Mestre de obras' })),
        ).toMatchObject({
          name: 'Ze',
          jobTitle: 'Mestre de obras',
        });
        expect(await d.forCompany(ctxA, (r) => r.crew.archive(ana.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.crew.archive(ana.id))).toBe(false);
        expect((await d.forCompany(ctxA, (r) => r.crew.list())).map((p) => p.name)).toEqual(['Ze']);
        const todas = await d.forCompany(ctxA, (r) => r.crew.list({ withArchived: true }));
        expect(todas.map((p) => p.name)).toEqual(['Ana', 'Ze']);
        expect(todas[0]?.archivedAt).toBeInstanceOf(Date);
        expect(await d.forCompany(ctxA, (r) => r.crew.update(ana.id, { name: 'Outra' }))).toBeUndefined();
        expect((await d.forCompany(ctxA, (r) => r.crew.find(ana.id)))?.name).toBe('Ana');
        expect(await d.forCompany(ctxA, (r) => r.crew.restore(ze.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.restore(ana.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.crew.restore(ana.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.restore('x'))).toBe(false);
        expect((await d.forCompany(ctxA, (r) => r.crew.list())).map((p) => p.name)).toEqual(['Ana', 'Ze']);
      });

      it('troca quem veio; quem fica guarda a função do dia, quem entra leva a de hoje', async () => {
        const d = criar();
        const { ctxA, obra, registro } = await cenario(d);
        const id = await registro('2026-12-15');
        const ze = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ze', jobTitle: 'Pedreiro' }));
        const ana = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ana', jobTitle: 'Servente' }));
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ze.id, ze.id]))).toBe(true);
        await d.forCompany(ctxA, (r) => r.crew.update(ze.id, { jobTitle: 'Mestre de obras' }));
        await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ze.id, ana.id]));
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([
          { memberId: ana.id, jobTitle: 'Servente' },
          { memberId: ze.id, jobTitle: 'Pedreiro' },
        ]);
        await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ana.id]));
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([
          { memberId: ana.id, jobTitle: 'Servente' },
        ]);
        // O número da equipe é da regra; o repositório não mexe.
        expect(await d.forCompany(ctxA, (r) => r.diary.findByDate(obra.id, '2026-12-15'))).toMatchObject({
          crewSize: 3,
        });
        await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, []));
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([]);
      });

      it('quem veio antes vem do último dia anterior com alguém marcado', async () => {
        const d = criar();
        const { ctxA, obra, registro } = await cenario(d);
        const ids = [
          await registro('2026-12-10'),
          await registro('2026-12-12'),
          await registro('2026-12-13'),
        ];
        const ze = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ze', jobTitle: 'Pedreiro' }));
        const ana = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ana', jobTitle: 'Servente' }));
        await d.forCompany(ctxA, async (r) => {
          await r.crew.saveAttendance(ids[0]!, [ze.id]);
          await r.crew.saveAttendance(ids[1]!, [ze.id, ana.id]);
        });
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance(obra.id, '2026-12-14'))).toEqual([
          ana.id,
          ze.id,
        ]);
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance(obra.id, '2026-12-12'))).toEqual([
          ze.id,
        ]);
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance(obra.id, '2026-12-10'))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance('x', '2026-12-14'))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance(obra.id, 'ontem'))).toEqual([]);
      });

      it('outra empresa não vê, não muda, não tira e não marca a equipe', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, registro } = await cenario(d);
        const id = await registro('2026-12-15');
        const ze = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ze', jobTitle: 'Pedreiro' }));
        await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ze.id]));
        expect(await d.forCompany(ctxB, (r) => r.crew.list({ withArchived: true }))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.crew.find(ze.id))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.crew.update(ze.id, { name: 'B' }))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.crew.archive(ze.id))).toBe(false);
        await d.forCompany(ctxA, (r) => r.crew.archive(ze.id));
        expect(await d.forCompany(ctxB, (r) => r.crew.restore(ze.id))).toBe(false);
        await d.forCompany(ctxA, (r) => r.crew.restore(ze.id));
        expect(await d.forCompany(ctxB, (r) => r.crew.attendanceForEntry(id))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.crew.saveAttendance(id, []))).toBe(false);
        expect(await d.forCompany(ctxB, (r) => r.crew.previousAttendance(obra.id, '2026-12-16'))).toEqual([]);
        // A B cadastra a própria pessoa, mas não consegue marcá-la no dia da A.
        const daB = await d.forCompany(ctxB, (r) => r.crew.create({ name: 'Bia', jobTitle: 'Pintor' }));
        expect(await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ze.id, daB.id]))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([
          { memberId: ze.id, jobTitle: 'Pedreiro' },
        ]);
        expect(await d.forCompany(ctxA, (r) => r.crew.find(ze.id))).toMatchObject({ name: 'Ze' });
      });

      it('ids inválidos voltam vazios sem erro', async () => {
        const d = criar();
        const { ctxA, registro } = await cenario(d);
        const id = await registro('2026-12-15');
        expect(await d.forCompany(ctxA, (r) => r.crew.find('1 or 1=1'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.crew.update('x', { name: 'A' }))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.crew.archive('x'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry('x'))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.crew.saveAttendance('x', []))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, ["x' or '1'='1"]))).toBe(false);
      });
    });

    describe('fotos', () => {
      async function obraComDuasEmpresas(d: Data) {
        const a = novaConta();
        const b = novaConta();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const obra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const outra = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Outra obra da A' }));
        const obraDaB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        return { a, ctxA, ctxB, obra, outra, obraDaB };
      }

      const foto = (obraId: string, tamanho = 1000, dataDoDiario = todayInSaoPaulo()): NewPhoto => {
        const chave = `f/${randomBytes(32).toString('base64url')}`;
        return {
          projectId: obraId,
          key: chave,
          thumbnailKey: `${chave}-m`,
          type: 'image/jpeg',
          thumbnailType: 'image/webp',
          size: tamanho,
          thumbnailSize: 100,
          width: 1600,
          height: 1200,
          diaryDate: dataDoDiario,
        };
      };

      it('guarda a foto com quem enviou e acha pelo id', async () => {
        const d = criar();
        const { a, ctxA, obra } = await obraComDuasEmpresas(d);
        const nova = foto(obra.id);
        const criada = await d.forCompany(ctxA, (r) => r.photos.create(nova));
        expect(criada).toMatchObject({
          ...nova,
          companyId: a.companyId,
          createdBy: a.userId,
          createdByName: 'Pessoa de teste',
        });
        expect(await d.forCompany(ctxA, (r) => r.photos.find(criada!.id))).toEqual(criada);
      });

      it('lista as fotos da obra, da mais nova para a mais antiga, sem as de outra obra', async () => {
        const d = criar();
        const { ctxA, obra, outra } = await obraComDuasEmpresas(d);
        const primeira = await d.forCompany(ctxA, (r) => r.photos.create(foto(obra.id)));
        const segunda = await d.forCompany(ctxA, (r) => r.photos.create(foto(obra.id)));
        await d.forCompany(ctxA, (r) => r.photos.create(foto(outra.id)));
        const lista = await d.forCompany(ctxA, (r) => r.photos.list(obra.id));
        expect(lista.map((f) => f.id)).toEqual([segunda!.id, primeira!.id]);
      });

      it('guarda o dia do diário da foto e lista as fotos de um dia (#72)', async () => {
        const d = criar();
        const { ctxA, obra, outra } = await obraComDuasEmpresas(d);
        const deOntem = await d.forCompany(ctxA, (r) => r.photos.create(foto(obra.id, 1000, '2026-12-10')));
        const deHoje = await d.forCompany(ctxA, (r) => r.photos.create(foto(obra.id, 1000, '2026-12-11')));
        const outraDeOntem = await d.forCompany(ctxA, (r) =>
          r.photos.create(foto(obra.id, 1000, '2026-12-10')),
        );
        await d.forCompany(ctxA, (r) => r.photos.create(foto(outra.id, 1000, '2026-12-10')));
        expect(deOntem?.diaryDate).toBe('2026-12-10');
        const doDia = await d.forCompany(ctxA, (r) => r.photos.listForDay(obra.id, '2026-12-10'));
        expect(doDia.map((f) => f.id)).toEqual([outraDeOntem!.id, deOntem!.id]);
        // A lista da obra vai do dia do diário mais novo para o mais antigo,
        // mesmo que a foto de ontem tenha sido enviada depois.
        const lista = await d.forCompany(ctxA, (r) => r.photos.list(obra.id));
        expect(lista.map((f) => f.id)).toEqual([deHoje!.id, outraDeOntem!.id, deOntem!.id]);
      });

      it('move a foto para outro dia, e outra empresa não move (#72)', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await obraComDuasEmpresas(d);
        const f = await d.forCompany(ctxA, (r) => r.photos.create(foto(obra.id, 1000, '2026-12-11')));
        expect(await d.forCompany(ctxB, (r) => r.photos.moveToDay(f!.id, '2026-12-01'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.moveToDay(f!.id, '2026-12-10'))).toBe(true);
        expect((await d.forCompany(ctxA, (r) => r.photos.find(f!.id)))?.diaryDate).toBe('2026-12-10');
        expect(await d.forCompany(ctxA, (r) => r.photos.listForDay(obra.id, '2026-12-11'))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.photos.listForDay(obra.id, '2026-12-10'))).toEqual([]);
        await d.forCompany(ctxA, (r) => r.photos.delete(f!.id));
        expect(await d.forCompany(ctxA, (r) => r.photos.moveToDay(f!.id, '2026-12-09'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.moveToDay('x', '2026-12-09'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.listForDay(obra.id, "x' or '1'='1"))).toEqual([]);
      });

      it('foto excluída some da lista e da busca, e não exclui duas vezes', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const f = await d.forCompany(ctxA, (r) => r.photos.create(foto(obra.id)));
        expect(await d.forCompany(ctxA, (r) => r.photos.delete(f!.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.photos.delete(f!.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.find(f!.id))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.photos.list(obra.id))).toEqual([]);
      });

      it('o espaço usado soma foto e miniatura da empresa, sem as excluídas', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, outra, obraDaB } = await obraComDuasEmpresas(d);
        expect(await d.forCompany(ctxA, (r) => r.photos.usedSpace())).toBe(0);
        await d.forCompany(ctxA, (r) => r.photos.create(foto(obra.id, 2000)));
        const excluir = await d.forCompany(ctxA, (r) => r.photos.create(foto(outra.id, 5000)));
        await d.forCompany(ctxA, (r) => r.photos.create(foto(outra.id, 3000)));
        await d.forCompany(ctxB, (r) => r.photos.create(foto(obraDaB.id, 9000)));
        await d.forCompany(ctxA, (r) => r.photos.delete(excluir!.id));
        expect(await d.forCompany(ctxA, (r) => r.photos.usedSpace())).toBe(2000 + 100 + 3000 + 100);
        expect(await d.forCompany(ctxB, (r) => r.photos.usedSpace())).toBe(9000 + 100);
      });

      it('não grava foto em obra de outra empresa nem em obra que não existe', async () => {
        const d = criar();
        const { ctxA, obraDaB } = await obraComDuasEmpresas(d);
        expect(await d.forCompany(ctxA, (r) => r.photos.create(foto(obraDaB.id)))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.photos.create(foto(randomUUID())))).toBeUndefined();
      });

      it('outra empresa não vê, não acha e não exclui a foto', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await obraComDuasEmpresas(d);
        const f = await d.forCompany(ctxA, (r) => r.photos.create(foto(obra.id)));
        expect(await d.forCompany(ctxB, (r) => r.photos.list(obra.id))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.photos.find(f!.id))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.photos.delete(f!.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.find(f!.id))).toBeDefined();
      });

      it('chave repetida é recusada', async () => {
        const d = criar();
        const { ctxA, obra } = await obraComDuasEmpresas(d);
        const f = foto(obra.id);
        await d.forCompany(ctxA, (r) => r.photos.create(f));
        await expect(d.forCompany(ctxA, (r) => r.photos.create(f))).rejects.toThrow();
        expect(await d.forCompany(ctxA, (r) => r.photos.list(obra.id))).toHaveLength(1);
      });

      it('ids inválidos voltam vazios sem erro', async () => {
        const d = criar();
        const { ctxA } = await obraComDuasEmpresas(d);
        expect(await d.forCompany(ctxA, (r) => r.photos.list('1 or 1=1'))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.photos.find("x' or '1'='1"))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.photos.delete('x'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.create(foto('x')))).toBeUndefined();
      });
    });
    describe('link do dono da obra', () => {
      const hash = () => createHash('sha256').update(randomBytes(32)).digest();
      const emDias = (n: number) => new Date(Date.now() + n * 86_400_000);
      const diaAtras = (n: number) =>
        new Date(Date.parse(`${todayInSaoPaulo()}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
      const despesa = (obraId: string, extra: Partial<NewEntry> = {}): NewEntry => ({
        projectId: obraId,
        type: 'despesa',
        category: 'material',
        amountCents: 1_480_00,
        date: '2026-12-10',
        description: 'Cimento e areia',
        ...extra,
      });
      const dia = (obraId: string, date: string): NewDiaryEntry => ({
        projectId: obraId,
        date,
        weather: 'sol',
        crewSize: 6,
        services: 'Concretagem da laje do 2º andar',
      });
      const foto = (obraId: string, dataDoDiario = todayInSaoPaulo()): NewPhoto => {
        const chave = `f/${randomBytes(32).toString('base64url')}`;
        return {
          projectId: obraId,
          key: chave,
          thumbnailKey: `${chave}-m`,
          type: 'image/jpeg',
          thumbnailType: 'image/webp',
          size: 1000,
          thumbnailSize: 100,
          width: 1600,
          height: 1200,
          diaryDate: dataDoDiario,
        };
      };

      async function cenario(d: Data) {
        const a = novaConta();
        const b = novaConta();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const obra = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Casa da Rua 7', startDate: '2026-09-02', address: 'Rua Secreta, 42' }),
        );
        const obraDaB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        return { a, ctxA, ctxB, obra, obraDaB };
      }

      it('gera, mostra o atual e revoga o anterior ao gerar outro', async () => {
        const d = criar();
        const { a, ctxA, obra } = await cenario(d);
        const primeiro = hash();
        const gerado = await d.forCompany(ctxA, (r) => r.ownerLinks.generate(obra.id, primeiro, emDias(90)));
        expect(gerado).toMatchObject({ projectId: obra.id, createdByName: a.name });
        expect(await d.forCompany(ctxA, (r) => r.ownerLinks.current(obra.id))).toEqual(gerado);

        const segundo = hash();
        const novo = await d.forCompany(ctxA, (r) => r.ownerLinks.generate(obra.id, segundo, emDias(30)));
        expect(novo?.id).not.toBe(gerado?.id);
        expect(await d.publicReader.projectForLink(primeiro)).toBeUndefined();
        expect((await d.publicReader.projectForLink(segundo))?.project).toBe('Casa da Rua 7');

        expect(await d.forCompany(ctxA, (r) => r.ownerLinks.revoke(obra.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.ownerLinks.revoke(obra.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.ownerLinks.current(obra.id))).toBeUndefined();
        expect(await d.publicReader.projectForLink(segundo)).toBeUndefined();
      });

      it('outra empresa não vê, não gera e não revoga o link', async () => {
        const d = criar();
        const { ctxA, ctxB, obra } = await cenario(d);
        const token = hash();
        await d.forCompany(ctxA, (r) => r.ownerLinks.generate(obra.id, token, emDias(90)));
        expect(await d.forCompany(ctxB, (r) => r.ownerLinks.current(obra.id))).toBeUndefined();
        expect(
          await d.forCompany(ctxB, (r) => r.ownerLinks.generate(obra.id, hash(), emDias(90))),
        ).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.ownerLinks.revoke(obra.id))).toBe(false);
        expect(await d.publicReader.projectForLink(token)).toBeDefined();
      });

      it('não gera link para obra arquivada, e arquivar tira o link do ar', async () => {
        const d = criar();
        const { ctxA, obra } = await cenario(d);
        const token = hash();
        await d.forCompany(ctxA, (r) => r.ownerLinks.generate(obra.id, token, emDias(90)));
        await d.forCompany(ctxA, (r) => r.projects.archive(obra.id));
        expect(await d.publicReader.projectForLink(token)).toBeUndefined();
        expect(
          await d.forCompany(ctxA, (r) => r.ownerLinks.generate(obra.id, hash(), emDias(90))),
        ).toBeUndefined();
      });

      it('a página pública mostra só a lista fechada, com total, % e diário', async () => {
        const d = criar();
        const { a, ctxA, obra } = await cenario(d);
        const token = hash();
        let fotoDeOntem: Photo | undefined;
        const fotoDeHoje = await d.forCompany(ctxA, async (r) => {
          await r.entries.create(despesa(obra.id, { amountCents: 100_00 }));
          const excluir = await r.entries.create(despesa(obra.id, { amountCents: 50_00 }));
          await r.entries.delete(excluir!.id);
          await r.entries.create({
            ...despesa(obra.id),
            type: 'receita',
            category: 'parcela_caixa',
            amountCents: 9_000_00,
          });
          const [fundacao] =
            (await r.stages.saveList(obra.id, [
              { name: 'Fundação', weight: 60 },
              { name: 'Estrutura', weight: 40 },
            ])) ?? [];
          await r.stages.updateProgress(fundacao!.id, 100);
          for (let n = 0; n < 11; n++) await r.diary.create(dia(obra.id, diaAtras(n)));
          // Quem veio (#73): o link mostra só a função e quantos, nunca o nome.
          const hoje = await r.diary.findByDate(obra.id, diaAtras(0));
          const equipe = await Promise.all(
            [
              { name: 'Joaquim Secreto', jobTitle: 'Pedreiro' },
              { name: 'Rita Secreta', jobTitle: 'Servente' },
              { name: 'Davi Secreto', jobTitle: 'Pedreiro' },
            ].map((p) => r.crew.create(p)),
          );
          await r.crew.saveAttendance(
            hoje!.id,
            equipe.map((p) => p.id),
          );
          // Foto de ontem enviada hoje (#72): aparece no dia de ontem, não no de hoje.
          fotoDeOntem = await r.photos.create(foto(obra.id, diaAtras(1)));
          return r.photos.create(foto(obra.id));
        });
        await d.forCompany(ctxA, (r) => r.ownerLinks.generate(obra.id, token, emDias(90)));

        const pagina = await d.publicReader.projectForLink(token);
        expect(pagina).toMatchObject({
          project: 'Casa da Rua 7',
          company: 'Empresa de teste',
          startDate: '2026-09-02',
          percent: 60,
          totalSpentCents: 100_00,
          hasMoreDays: true,
        });
        expect(pagina?.updatedAt).toBeInstanceOf(Date);
        expect(pagina?.days).toHaveLength(10);
        expect(pagina?.days[0]).toEqual({
          date: diaAtras(0),
          weather: 'sol',
          crewSize: 6,
          services: 'Concretagem da laje do 2º andar',
          jobTitles: [
            { jobTitle: 'Pedreiro', count: 2 },
            { jobTitle: 'Servente', count: 1 },
          ],
          photos: [fotoDeHoje!.id],
        });
        expect(pagina?.days[1]?.photos).toEqual([fotoDeOntem!.id]);
        expect(pagina?.days[1]?.jobTitles).toEqual([]);
        const json = JSON.stringify(pagina);
        for (const segredo of ['Rua Secreta', 'Cimento', 'Secret', a.name, a.userId, obra.id])
          expect(json).not.toContain(segredo);

        const seguinte = await d.publicReader.projectForLink(token, pagina!.days[9]!.date);
        expect(seguinte?.days.map((x) => x.date)).toEqual([diaAtras(10)]);
        expect(seguinte?.hasMoreDays).toBe(false);
      });

      it('obra sem etapas não tem %, e token errado ou fora do formato não mostra nada', async () => {
        const d = criar();
        const { ctxA, obra } = await cenario(d);
        const token = hash();
        await d.forCompany(ctxA, (r) => r.ownerLinks.generate(obra.id, token, emDias(90)));
        expect((await d.publicReader.projectForLink(token))?.percent).toBeNull();
        expect(await d.publicReader.projectForLink(hash())).toBeUndefined();
        expect(await d.publicReader.projectForLink(new Uint8Array(16))).toBeUndefined();
        expect(await d.publicReader.projectForLink(token, 'ontem')).toBeUndefined();
      });

      it('foto do link: só foto não excluída da obra do link', async () => {
        const d = criar();
        const { ctxA, ctxB, obra, obraDaB } = await cenario(d);
        const token = hash();
        const { minha, apagada } = await d.forCompany(ctxA, async (r) => {
          const minha = await r.photos.create(foto(obra.id));
          const apagada = await r.photos.create(foto(obra.id));
          await r.photos.delete(apagada!.id);
          await r.ownerLinks.generate(obra.id, token, emDias(90));
          return { minha: minha!, apagada: apagada! };
        });
        const daB = await d.forCompany(ctxB, (r) => r.photos.create(foto(obraDaB.id)));
        expect(await d.publicReader.photoForLink(token, minha.id)).toEqual({
          key: minha.key,
          type: minha.type,
          thumbnailKey: minha.thumbnailKey,
          thumbnailType: minha.thumbnailType,
        });
        expect(await d.publicReader.photoForLink(token, apagada.id)).toBeUndefined();
        expect(await d.publicReader.photoForLink(token, daB!.id)).toBeUndefined();
        expect(await d.publicReader.photoForLink(hash(), minha.id)).toBeUndefined();
        expect(await d.publicReader.photoForLink(token, 'nao-e-uuid')).toBeUndefined();
      });

      it('conta visitas por chave e apaga as antigas', async () => {
        const d = criar();
        const chave = `link:${randomUUID()}`;
        const desde = new Date(Date.now() - 60_000);
        expect(await d.loginAttempts.recordAndCount(chave, desde)).toBe(1);
        expect(await d.loginAttempts.recordAndCount(chave, desde)).toBe(2);
        // Janela que começa agora: as anteriores saem da conta e da tabela.
        expect(await d.loginAttempts.recordAndCount(chave, new Date(Date.now() + 1000))).toBe(0);
        expect((await d.loginAttempts.countSince([chave], new Date(0)))[chave]).toBe(1);
      });
    });

    describe('cobrança do Pro (#79)', () => {
      const DIA = 24 * 60 * 60 * 1000;
      async function empresa(d: Data) {
        const c = novaConta();
        await d.createAccount(c);
        return { conta: c, ctx: { companyId: c.companyId, userId: c.userId } };
      }
      const evento = (e: Partial<BillingEvent>): BillingEvent => ({
        gateway: 'asaas',
        eventId: `evt_${randomUUID()}`,
        type: 'SUBSCRIPTION_CREATED',
        subscriptionId: null,
        checkoutId: null,
        customerId: null,
        change: {},
        ...e,
      });

      it('empresa nova não tem dados de cobrança', async () => {
        const d = criar();
        const { ctx } = await empresa(d);
        expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toEqual({
          cycle: null,
          paymentMethod: null,
          cardLast4: null,
          nextChargeAt: null,
          pendingChargeId: null,
          gateway: null,
          gatewaySubscriptionId: null,
        });
      });

      it('o webhook acha a empresa pelo checkout, liga a assinatura e o mesmo evento não muda nada de novo', async () => {
        const d = criar();
        const a = await empresa(d);
        const b = await empresa(d);
        const checkout = `chk_${randomUUID()}`;
        const assinatura = `sub_${randomUUID()}`;
        await d.forCompany(a.ctx, (r) => r.subscription.startCheckout('asaas', checkout, true));
        const fim = new Date(Date.now() + 14 * DIA);
        const criada = evento({
          checkoutId: checkout,
          subscriptionId: assinatura,
          customerId: 'cus_teste',
          change: {
            plan: 'pro',
            status: 'teste',
            trialEndsAt: fim,
            paidUntil: fim,
            nextChargeAt: fim,
            cycle: 'mensal',
            paymentMethod: 'cartao',
            cardLast4: '4242',
          },
        });
        expect(await d.billing.applyEvent(criada)).toBe('aplicado');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toEqual({
          plan: 'pro',
          status: 'teste',
          trialEndsAt: fim,
          paidUntil: fim,
        });
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          cycle: 'mensal',
          paymentMethod: 'cartao',
          cardLast4: '4242',
          gateway: 'asaas',
          gatewaySubscriptionId: assinatura,
        });
        // A outra empresa não muda.
        expect(await d.forCompany(b.ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });

        // O mesmo evento outra vez (o Asaas entrega "pelo menos uma vez").
        expect(await d.billing.applyEvent({ ...criada, change: { status: 'cancelada' } })).toBe('repetido');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toMatchObject({
          status: 'teste',
        });

        // Evento seguinte acha a empresa pela assinatura, sem checkout.
        const pendente = evento({
          type: 'PAYMENT_OVERDUE',
          subscriptionId: assinatura,
          change: { status: 'atrasada', pendingChargeId: 'pay_1' },
        });
        expect(await d.billing.applyEvent(pendente)).toBe('aplicado');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          pendingChargeId: 'pay_1',
        });
        expect(
          await d.billing.applyEvent(
            evento({ subscriptionId: assinatura, change: { pendingChargeId: null } }),
          ),
        ).toBe('aplicado');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          pendingChargeId: null,
        });
      });

      it('evento de assinatura ou checkout desconhecido não muda ninguém', async () => {
        const d = criar();
        const a = await empresa(d);
        const e = evento({
          subscriptionId: 'sub_que_nao_existe',
          change: { plan: 'pro', status: 'ativa' },
        });
        expect(await d.billing.applyEvent(e)).toBe('sem_empresa');
        expect(await d.billing.applyEvent(e)).toBe('repetido');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
      });

      it('teste com Pix: 14 dias de Pro, uma vez só; cancelar vale até o fim do teste', async () => {
        const d = criar();
        const { ctx } = await empresa(d);
        const fim = await d.forCompany(ctx, (r) => r.subscription.startPixTrial('anual'));
        expect(Math.round((fim.getTime() - Date.now()) / DIA)).toBe(14);
        expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toEqual({
          plan: 'pro',
          status: 'teste',
          trialEndsAt: fim,
          paidUntil: fim,
        });
        expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
          cycle: 'anual',
          paymentMethod: 'pix',
          nextChargeAt: fim,
        });
        await expect(d.forCompany(ctx, (r) => r.subscription.startPixTrial('mensal'))).rejects.toBeInstanceOf(
          TrialAlreadyUsed,
        );
        await expect(
          d.forCompany(ctx, (r) => r.subscription.startCheckout('asaas', `chk_${randomUUID()}`, true)),
        ).rejects.toBeInstanceOf(TrialAlreadyUsed);

        expect(await d.forCompany(ctx, (r) => r.subscription.cancel())).toEqual(fim);
        expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({
          status: 'cancelada',
          paidUntil: fim,
        });
        expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
          nextChargeAt: null,
        });
        await expect(d.forCompany(ctx, (r) => r.subscription.cancel())).rejects.toBeInstanceOf(
          SubscriptionInOtherStatus,
        );
        // Assinar de novo, sem teste, continua possível.
        await d.forCompany(ctx, (r) => r.subscription.startCheckout('asaas', `chk_${randomUUID()}`, false));
      });

      it('quem não é o dono da empresa não testa, não vai ao checkout e não cancela', async () => {
        const d = criar();
        const a = await empresa(d);
        const b = await empresa(d);
        const deFora = { companyId: a.conta.companyId, userId: b.conta.userId };
        await expect(
          d.forCompany(deFora, (r) => r.subscription.startPixTrial('mensal')),
        ).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
        await expect(
          d.forCompany(deFora, (r) => r.subscription.startCheckout('asaas', `chk_${randomUUID()}`, true)),
        ).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
        await expect(d.forCompany(deFora, (r) => r.subscription.cancel())).rejects.toBeInstanceOf(
          OnlyOwnerChangesPlan,
        );
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
      });

      it('no Grátis não há o que cancelar', async () => {
        const d = criar();
        const { ctx } = await empresa(d);
        await expect(d.forCompany(ctx, (r) => r.subscription.cancel())).rejects.toBeInstanceOf(
          SubscriptionInOtherStatus,
        );
      });
    });

    describe('plano', () => {
      const DIA = 24 * 60 * 60 * 1000;
      const proAte = (dias: number): Subscription => ({
        plan: 'pro',
        status: dias > 0 ? 'ativa' : 'cancelada',
        trialEndsAt: null,
        paidUntil: new Date(Date.now() + dias * DIA),
      });

      async function empresa(d: Data) {
        const c = novaConta();
        await d.createAccount(c);
        return { conta: c, ctx: { companyId: c.companyId, userId: c.userId } };
      }

      it('a empresa nova começa no Grátis e não vê a assinatura de outra', async () => {
        const d = criar();
        const a = await empresa(d);
        const b = await empresa(d);
        await mudarAssinatura(d, b.conta.companyId, proAte(30));
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toEqual({
          plan: 'free',
          status: null,
          trialEndsAt: null,
          paidUntil: null,
        });
        expect(await d.forCompany(b.ctx, (r) => r.subscription.forCompany())).toMatchObject({
          plan: 'pro',
          status: 'ativa',
        });
      });

      it('quem criou a conta é o dono, e não tem papel em outra empresa', async () => {
        const d = criar();
        const a = await empresa(d);
        const b = await empresa(d);
        expect(await d.forCompany(a.ctx, (r) => r.members.myRole())).toBe('dono');
        const naOutra = { companyId: b.conta.companyId, userId: a.conta.userId };
        expect(await d.forCompany(naOutra, (r) => r.members.myRole())).toBeUndefined();
      });

      it('no Grátis, a 4ª obra ativa é recusada com LimiteDoPlano', async () => {
        const d = criar();
        const { ctx } = await empresa(d);
        for (const nome of ['Casa 1', 'Casa 2', 'Casa 3'])
          await d.forCompany(ctx, (r) => r.projects.create({ name: nome }));
        await expect(d.forCompany(ctx, (r) => r.projects.create({ name: 'Casa 4' }))).rejects.toBeInstanceOf(
          PlanLimit,
        );
        expect(await d.forCompany(ctx, (r) => r.projects.countActive())).toBe(3);
      });

      it('quando o Pro acaba, obra além da 3ª fica só consulta, e arquivar continua livre', async () => {
        const d = criar();
        const { conta, ctx } = await empresa(d);
        await mudarAssinatura(d, conta.companyId, proAte(30));
        const obras: Project[] = [];
        for (const nome of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4'])
          obras.push(await d.forCompany(ctx, (r) => r.projects.create({ name: nome })));
        const quarta = obras[3]!;
        const lancamento = await d.forCompany(ctx, (r) =>
          r.entries.create({
            projectId: quarta.id,
            type: 'despesa',
            category: 'material',
            amountCents: 1000,
            date: '2026-12-01',
          }),
        );

        await mudarAssinatura(d, conta.companyId, proAte(-10));
        await expect(
          d.forCompany(ctx, (r) => r.projects.update(quarta.id, { name: 'Outro nome' })),
        ).rejects.toBeInstanceOf(ReadOnlyProject);
        await expect(
          d.forCompany(ctx, (r) => r.entries.update(lancamento!.id, { amountCents: 2000 })),
        ).rejects.toBeInstanceOf(ReadOnlyProject);
        await expect(
          d.forCompany(ctx, (r) =>
            r.entries.create({
              projectId: quarta.id,
              type: 'receita',
              category: 'outros',
              amountCents: 500,
              date: '2026-12-02',
            }),
          ),
        ).rejects.toBeInstanceOf(ReadOnlyProject);
        // As três mais antigas continuam editáveis, e nada foi apagado.
        expect(
          await d.forCompany(ctx, (r) => r.projects.update(obras[0]!.id, { name: 'Casa 1b' })),
        ).toMatchObject({
          name: 'Casa 1b',
        });
        expect(await d.forCompany(ctx, (r) => r.entries.find(lancamento!.id))).toMatchObject({
          amountCents: 1000,
        });

        // Arquivar a 1ª libera a 4ª.
        expect(await d.forCompany(ctx, (r) => r.projects.archive(obras[0]!.id))).toBe(true);
        expect(
          await d.forCompany(ctx, (r) => r.projects.update(quarta.id, { name: 'Casa 4b' })),
        ).toMatchObject({
          name: 'Casa 4b',
        });
      });
    });
  });
}
