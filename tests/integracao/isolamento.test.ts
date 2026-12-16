/**
 * Testes que PROVAM o isolamento entre empresas. Eles conectam com o mesmo
 * login que a aplicação usa (DATABASE_URL) e usam os mesmos helpers
 * (comEmpresa/comUsuario). Se algum falhar, o PR não entra.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarBanco } from '@/infra/postgres/cliente';
import { comEmpresa, comUsuario } from '@/infra/postgres/contexto';

const db = criarBanco(process.env.DATABASE_URL!);

const empresaA = randomUUID();
const empresaB = randomUUID();
const usuarioA = randomUUID();
const usuarioB = randomUUID();
let obraDaA = '';
let obraDaB = '';
let lancamentoDaB = '';

async function criarEmpresaComDono(empresaId: string, usuarioId: string, nome: string): Promise<string> {
  return comEmpresa(
    { empresaId, usuarioId },
    async (trx) => {
      await trx
        .insertInto('usuarios')
        .values({ id: usuarioId, email: `${usuarioId}@teste.invalid`, nome, senha_hash: 'x' })
        .execute();
      await trx.insertInto('empresas').values({ id: empresaId, nome }).execute();
      await trx
        .insertInto('membros')
        .values({ empresa_id: empresaId, usuario_id: usuarioId, papel: 'dono' })
        .execute();
      const obra = await trx
        .insertInto('obras')
        .values({ nome: `Obra de ${nome}` })
        .returning('id')
        .executeTakeFirstOrThrow();
      return obra.id;
    },
    db,
  );
}

function lancamentoDeTeste(obraId: string) {
  return {
    obra_id: obraId,
    tipo: 'despesa' as const,
    categoria: 'material',
    valor_centavos: 1_480_00,
    data: '2026-12-10',
  };
}

beforeAll(async () => {
  obraDaA = await criarEmpresaComDono(empresaA, usuarioA, 'Empresa A');
  obraDaB = await criarEmpresaComDono(empresaB, usuarioB, 'Empresa B');
  const lancamento = await comEmpresa(
    { empresaId: empresaB, usuarioId: usuarioB },
    (trx) =>
      trx
        .insertInto('lancamentos')
        .values(lancamentoDeTeste(obraDaB))
        .returning('id')
        .executeTakeFirstOrThrow(),
    db,
  );
  lancamentoDaB = lancamento.id;
});

afterAll(async () => {
  await db.destroy();
});

const ctxA = { empresaId: empresaA, usuarioId: usuarioA };

describe('isolamento entre empresas', () => {
  it('sem empresa definida, o banco não devolve nada', async () => {
    const obras = await db.selectFrom('obras').selectAll().execute();
    const empresas = await db.selectFrom('empresas').selectAll().execute();
    expect(obras).toHaveLength(0);
    expect(empresas).toHaveLength(0);
  });

  it('a empresa A vê só as próprias obras, mesmo sem WHERE', async () => {
    const obras = await comEmpresa(ctxA, (trx) => trx.selectFrom('obras').selectAll().execute(), db);
    expect(obras.length).toBeGreaterThan(0);
    expect(obras.every((o) => o.empresa_id === empresaA)).toBe(true);
  });

  it('a empresa A não acha a obra da B nem pelo id', async () => {
    const obra = await comEmpresa(
      ctxA,
      (trx) => trx.selectFrom('obras').selectAll().where('id', '=', obraDaB).executeTakeFirst(),
      db,
    );
    expect(obra).toBeUndefined();
  });

  it('a empresa A não grava obra em nome da B', async () => {
    await expect(
      comEmpresa(
        ctxA,
        (trx) => trx.insertInto('obras').values({ nome: 'invasão', empresa_id: empresaB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('a empresa A não altera nem apaga a obra da B', async () => {
    const resultado = await comEmpresa(
      ctxA,
      async (trx) => {
        const alterou = await trx
          .updateTable('obras')
          .set({ nome: 'x' })
          .where('id', '=', obraDaB)
          .executeTakeFirst();
        const apagou = await trx.deleteFrom('obras').where('id', '=', obraDaB).executeTakeFirst();
        return { alterou: alterou.numUpdatedRows, apagou: apagou.numDeletedRows };
      },
      db,
    );
    expect(resultado).toEqual({ alterou: 0n, apagou: 0n });
  });

  it('a empresa A não move a própria obra para a B', async () => {
    await expect(
      comEmpresa(ctxA, (trx) => trx.updateTable('obras').set({ empresa_id: empresaB }).execute(), db),
    ).rejects.toThrow(/row-level security/);
  });

  it('o contexto não vaza para a próxima transação da mesma conexão', async () => {
    await comEmpresa(ctxA, (trx) => trx.selectFrom('obras').selectAll().execute(), db);
    const depois = await sql<{ empresa: string | null }>`select empresa_atual() as empresa`.execute(db);
    expect(depois.rows[0]?.empresa ?? null).toBeNull();
  });

  it('o usuário vê as próprias filiações no login, e não as dos outros', async () => {
    const membros = await comUsuario(usuarioA, (trx) => trx.selectFrom('membros').selectAll().execute(), db);
    expect(membros.map((m) => m.empresa_id)).toEqual([empresaA]);
  });

  it('a aplicação não consegue desligar o RLS', async () => {
    await expect(
      db.transaction().execute(async (trx) => {
        await sql`set local row_security = off`.execute(trx);
        await trx.selectFrom('obras').selectAll().execute();
      }),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('isolamento dos lançamentos (receitas e despesas)', () => {
  it('sem empresa definida, não aparece nenhum lançamento', async () => {
    expect(await db.selectFrom('lancamentos').selectAll().execute()).toHaveLength(0);
  });

  it('a empresa A não vê os lançamentos da B, mesmo sem WHERE e pelo id', async () => {
    const vistos = await comEmpresa(ctxA, (trx) => trx.selectFrom('lancamentos').selectAll().execute(), db);
    expect(vistos.every((l) => l.empresa_id === empresaA)).toBe(true);
    expect(vistos.some((l) => l.id === lancamentoDaB)).toBe(false);
  });

  it('a empresa A não lança na obra da B', async () => {
    // O lançamento fica com a empresa A (default empresa_atual()), mas a
    // chave estrangeira composta exige que a obra seja da mesma empresa.
    await expect(
      comEmpresa(
        ctxA,
        (trx) => trx.insertInto('lancamentos').values(lancamentoDeTeste(obraDaB)).execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_obra_da_empresa/);
  });

  it('a empresa A não grava lançamento em nome da B', async () => {
    await expect(
      comEmpresa(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...lancamentoDeTeste(obraDaB), empresa_id: empresaB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('a empresa A não altera nem exclui o lançamento da B', async () => {
    const resultado = await comEmpresa(
      ctxA,
      async (trx) => {
        const alterou = await trx
          .updateTable('lancamentos')
          .set({ valor_centavos: 1 })
          .where('id', '=', lancamentoDaB)
          .executeTakeFirst();
        const excluiu = await trx
          .updateTable('lancamentos')
          .set({ excluido_em: sql<Date>`now()` })
          .where('id', '=', lancamentoDaB)
          .executeTakeFirst();
        return { alterou: alterou.numUpdatedRows, excluiu: excluiu.numUpdatedRows };
      },
      db,
    );
    expect(resultado).toEqual({ alterou: 0n, excluiu: 0n });
  });

  it('a aplicação não apaga lançamento de verdade, nem o próprio', async () => {
    const ctxB = { empresaId: empresaB, usuarioId: usuarioB };
    await expect(
      comEmpresa(ctxB, (trx) => trx.deleteFrom('lancamentos').where('id', '=', lancamentoDaB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('apagar uma obra com lançamentos dá erro, em vez de levar o dinheiro junto', async () => {
    const ctxB = { empresaId: empresaB, usuarioId: usuarioB };
    await expect(
      comEmpresa(ctxB, (trx) => trx.deleteFrom('obras').where('id', '=', obraDaB).execute(), db),
    ).rejects.toThrow(/lancamentos_obra_da_empresa/);
  });

  it('valor zero, negativo ou acima do teto é recusado pelo banco', async () => {
    for (const valor_centavos of [0, -100, 1_000_000_000]) {
      await expect(
        comEmpresa(
          ctxA,
          (trx) =>
            trx
              .insertInto('lancamentos')
              .values({ ...lancamentoDeTeste(obraDaA), valor_centavos })
              .execute(),
          db,
        ),
      ).rejects.toThrow(/check constraint/);
    }
  });

  it('categoria de receita não entra como despesa', async () => {
    await expect(
      comEmpresa(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...lancamentoDeTeste(obraDaA), categoria: 'parcela_caixa' })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_categoria_do_tipo/);
  });
});

describe('regras do banco que protegem features futuras', () => {
  it('o login da aplicação não é superusuário, não tem BYPASSRLS e não é dono de tabelas', async () => {
    const papel = await sql<{ rolsuper: boolean; rolbypassrls: boolean }>`
      select rolsuper, rolbypassrls from pg_roles where rolname = current_user`.execute(db);
    expect(papel.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });

    const donas = await sql<{ tablename: string }>`
      select tablename from pg_tables where schemaname = 'public' and tableowner = current_user`.execute(db);
    expect(donas.rows).toEqual([]);
  });

  it('toda tabela com empresa_id tem RLS ligado e forçado', async () => {
    // Este teste pega a próxima tabela criada sem política. É ele que obriga
    // toda feature nova a seguir o padrão.
    const semRls = await sql<{ tabela: string }>`
      select c.relname as tabela
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'r'
        and c.relname not in ('sessoes')
        and not (c.relrowsecurity and c.relforcerowsecurity)`.execute(db);
    expect(semRls.rows).toEqual([]);
  });
});
