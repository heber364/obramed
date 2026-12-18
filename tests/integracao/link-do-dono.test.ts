/**
 * Link do dono (#15): a única leitura sem sessão. Estes testes provam que as
 * funções obra_do_link e foto_do_link só mostram a obra do link, só a lista
 * fechada de campos, e que a tabela links_do_dono segue isolada por empresa.
 * Conectam com o mesmo login que a aplicação usa (DATABASE_URL).
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { percentualDaObra } from '@/dominio/regras/etapas';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { criarBanco } from '@/infra/postgres/cliente';
import { comEmpresa, type Trx } from '@/infra/postgres/contexto';
import { ligarPro } from './plano-de-teste';

const db = criarBanco(process.env.DATABASE_URL!);

const empresaA = randomUUID();
const empresaB = randomUUID();
const usuarioA = randomUUID();
const usuarioB = randomUUID();
const ctxA = { empresaId: empresaA, usuarioId: usuarioA };
const ctxB = { empresaId: empresaB, usuarioId: usuarioB };

let obraA = '';
let outraObraA = '';
let obraB = '';
let fotoA = '';
let fotoAtrasadaA = '';
let fotoExcluidaA = '';
let fotoOutraObraA = '';
let fotoB = '';

const DIA = 86_400_000;
const novoToken = () => randomBytes(32);
const hashDe = (token: Buffer) => createHash('sha256').update(token).digest();

const tokenA = novoToken();
const tokenB = novoToken();
const tokenVencido = novoToken();
const tokenRevogado = novoToken();
const tokenOutraObraA = novoToken();

// Valores fáceis de achar no JSON, se algum vazar.
const DESPESAS = [123_457, 678_913, 111_119];
const DESPESA_EXCLUIDA = 999_997;
const RECEITA = 5_555_551;

async function criarEmpresa(empresaId: string, usuarioId: string, nome: string): Promise<void> {
  await comEmpresa(
    { empresaId, usuarioId },
    async (trx) => {
      await trx
        .insertInto('usuarios')
        .values({
          id: usuarioId,
          email: `${usuarioId}@teste.invalid`,
          nome: `Pessoa ${nome}`,
          senha_hash: 'x',
        })
        .execute();
      await trx.insertInto('empresas').values({ id: empresaId, nome }).execute();
      await trx
        .insertInto('membros')
        .values({ empresa_id: empresaId, usuario_id: usuarioId, papel: 'dono' })
        .execute();
    },
    db,
  );
  // Os testes criam várias obras na mesma empresa: mais que as 3 do free (#75).
  await ligarPro(empresaId);
}

async function criarObra(trx: Trx, nome: string): Promise<string> {
  const obra = await trx
    .insertInto('obras')
    .values({ nome, inicio: '2026-09-02', endereco: 'Rua Secreta, 42', valor_previsto_centavos: 77_777_777 })
    .returning('id')
    .executeTakeFirstOrThrow();
  return obra.id;
}

function chaveNova(): string {
  return `f/${randomBytes(32).toString('base64url')}`;
}

/** `dataDoDiario`: o dia do diário da foto (#72); sem ele, o dia do envio em São Paulo. */
async function criarFoto(
  trx: Trx,
  obraId: string,
  criadoEm: Date,
  dataDoDiario = hojeEmSaoPaulo(criadoEm),
): Promise<string> {
  const chave = chaveNova();
  const foto = await trx
    .insertInto('arquivos')
    .values({
      obra_id: obraId,
      chave,
      chave_miniatura: `${chave}-m`,
      tipo: 'image/jpeg',
      tipo_miniatura: 'image/jpeg',
      tamanho: 1000,
      tamanho_miniatura: 100,
      largura: 800,
      altura: 600,
      criado_em: criadoEm,
      data_do_diario: dataDoDiario,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return foto.id;
}

async function criarLink(trx: Trx, obraId: string, token: Buffer, valeAte = new Date(Date.now() + 90 * DIA)) {
  await trx
    .insertInto('links_do_dono')
    .values({ obra_id: obraId, token_hash: hashDe(token), vale_ate: valeAte })
    .execute();
}

/** Data de hoje menos `n` dias, em São Paulo, no formato do banco. */
function diaAtras(n: number): string {
  const sp = new Date(Date.now() - 3 * 3_600_000 - n * DIA);
  return sp.toISOString().slice(0, 10);
}

/** 15h em São Paulo do dia `data`. */
const tardeDe = (data: string) => new Date(`${data}T18:00:00Z`);

type RespostaDoLink = {
  obra: string;
  empresa: string;
  inicio: string | null;
  percentual: number | null;
  totalGastoCentavos: number;
  atualizadoEm: string | null;
  dias: {
    data: string;
    clima: string;
    equipe: number;
    servicos: string;
    funcoes: { funcao: string; quantidade: number }[];
    fotos: string[];
  }[];
  maisDias: boolean;
} | null;

async function obraDoLink(token: Buffer | null, antes: string | null = null, banco: typeof db | Trx = db) {
  const hash = token ? hashDe(token) : null;
  const { rows } = await sql<{
    r: RespostaDoLink;
  }>`select obra_do_link(${hash}, ${antes}::date) as r`.execute(banco);
  return rows[0]?.r ?? null;
}

async function fotoDoLink(token: Buffer, fotoId: string) {
  const { rows } = await sql<{ r: Record<string, string> | null }>`
    select foto_do_link(${hashDe(token)}, ${fotoId}::uuid) as r`.execute(db);
  return rows[0]?.r ?? null;
}

beforeAll(async () => {
  await criarEmpresa(empresaA, usuarioA, 'Lima Construções');
  await criarEmpresa(empresaB, usuarioB, 'Outra Empresa');

  await comEmpresa(
    ctxA,
    async (trx) => {
      obraA = await criarObra(trx, 'Casa da Rua 7');
      outraObraA = await criarObra(trx, 'Galpão da A');

      for (const valor of DESPESAS) {
        await trx
          .insertInto('lancamentos')
          .values({
            obra_id: obraA,
            tipo: 'despesa',
            categoria: 'material',
            valor_centavos: valor,
            data: '2026-12-01',
            descricao: 'descrição secreta',
          })
          .execute();
      }
      const excluida = await trx
        .insertInto('lancamentos')
        .values({
          obra_id: obraA,
          tipo: 'despesa',
          categoria: 'material',
          valor_centavos: DESPESA_EXCLUIDA,
          data: '2026-12-01',
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await trx
        .updateTable('lancamentos')
        .set({ excluido_em: new Date(), excluido_por: usuarioA })
        .where('id', '=', excluida.id)
        .execute();
      await trx
        .insertInto('lancamentos')
        .values({
          obra_id: obraA,
          tipo: 'receita',
          categoria: 'parcela_caixa',
          valor_centavos: RECEITA,
          data: '2026-12-01',
        })
        .execute();
      await trx
        .insertInto('lancamentos')
        .values({
          obra_id: outraObraA,
          tipo: 'despesa',
          categoria: 'material',
          valor_centavos: 444_443,
          data: '2026-12-01',
        })
        .execute();

      await trx
        .insertInto('etapas')
        .values([
          { obra_id: obraA, nome: 'Fundação', ordem: 0, peso: 60, percentual_concluido: 100 },
          { obra_id: obraA, nome: 'Estrutura', ordem: 1, peso: 40, percentual_concluido: 55 },
        ])
        .execute();

      // 12 dias de diário, o mais novo hoje.
      for (let n = 0; n < 12; n++) {
        await trx
          .insertInto('diario_registros')
          .values({
            obra_id: obraA,
            data: diaAtras(n),
            clima: 'sol',
            equipe: n + 1,
            servicos: `Serviço do dia ${n}`,
          })
          .execute();
      }
      await trx
        .insertInto('diario_registros')
        .values({
          obra_id: outraObraA,
          data: diaAtras(0),
          clima: 'chuva',
          equipe: 9,
          servicos: 'Diário do galpão',
        })
        .execute();

      // Quem veio ontem (#73): 2 pedreiros e 1 servente, com nomes fáceis de achar se vazarem.
      const ontem = await trx
        .selectFrom('diario_registros')
        .select('id')
        .where('obra_id', '=', obraA)
        .where(sql<boolean>`data = ${diaAtras(1)}::date`)
        .executeTakeFirstOrThrow();
      const equipe = await trx
        .insertInto('equipe_pessoas')
        .values([
          { nome: 'Nome Secreto Um', funcao: 'Servente' },
          { nome: 'Nome Secreto Dois', funcao: 'Pedreiro' },
          { nome: 'Nome Secreto Tres', funcao: 'Pedreiro' },
        ])
        .returning(['id', 'funcao'])
        .execute();
      await trx
        .insertInto('diario_presencas')
        .values(equipe.map((p) => ({ registro_id: ontem.id, pessoa_id: p.id, funcao: p.funcao })))
        .execute();

      fotoA = await criarFoto(trx, obraA, tardeDe(diaAtras(1)));
      fotoExcluidaA = await criarFoto(trx, obraA, tardeDe(diaAtras(1)));
      await trx
        .updateTable('arquivos')
        .set({ excluido_em: new Date(), excluido_por: usuarioA })
        .where('id', '=', fotoExcluidaA)
        .execute();
      fotoOutraObraA = await criarFoto(trx, outraObraA, tardeDe(diaAtras(1)));
      // Tirada há 3 dias, enviada hoje (#72): o dono vê no dia de 3 dias atrás.
      fotoAtrasadaA = await criarFoto(trx, obraA, new Date(), diaAtras(3));

      await criarLink(trx, obraA, tokenA);
      await criarLink(trx, outraObraA, tokenOutraObraA);
    },
    db,
  );

  await comEmpresa(
    ctxB,
    async (trx) => {
      obraB = await criarObra(trx, 'Obra da B');
      fotoB = await criarFoto(trx, obraB, tardeDe(diaAtras(1)));
      await criarLink(trx, obraB, tokenB);
    },
    db,
  );
});

afterAll(async () => {
  await db.destroy();
});

describe('obra_do_link: quem não tem um link válido não vê nada', () => {
  it('token errado, vazio ou com tamanho errado devolve null', async () => {
    expect(await obraDoLink(novoToken())).toBeNull();
    expect(await obraDoLink(null)).toBeNull();
    const { rows } = await sql<{ r: unknown }>`select obra_do_link(${Buffer.alloc(31)}, null) as r`.execute(
      db,
    );
    expect(rows[0]?.r).toBeNull();
  });

  it('link vencido devolve null', async () => {
    const obraNova = await comEmpresa(ctxA, (trx) => criarObra(trx, 'Obra do link vencido'), db);
    await comEmpresa(
      ctxA,
      (trx) =>
        trx
          .insertInto('links_do_dono')
          .values({
            obra_id: obraNova,
            token_hash: hashDe(tokenVencido),
            criado_em: new Date(Date.now() - 2 * DIA),
            vale_ate: new Date(Date.now() - DIA),
          })
          .execute(),
      db,
    );
    expect(await obraDoLink(tokenVencido)).toBeNull();
  });

  it('link revogado devolve null', async () => {
    const obraNova = await comEmpresa(ctxA, (trx) => criarObra(trx, 'Obra do link revogado'), db);
    await comEmpresa(
      ctxA,
      async (trx) => {
        await criarLink(trx, obraNova, tokenRevogado);
        await trx
          .updateTable('links_do_dono')
          .set({ revogado_em: new Date(), revogado_por: usuarioA })
          .where('obra_id', '=', obraNova)
          .execute();
      },
      db,
    );
    expect(await obraDoLink(tokenRevogado)).toBeNull();
  });

  it('obra arquivada devolve null, e a foto também some', async () => {
    const token = novoToken();
    const { obra, foto } = await comEmpresa(
      ctxA,
      async (trx) => {
        const obra = await criarObra(trx, 'Obra que vai ser arquivada');
        const foto = await criarFoto(trx, obra, new Date());
        await criarLink(trx, obra, token);
        return { obra, foto };
      },
      db,
    );
    expect(await obraDoLink(token)).not.toBeNull();
    expect(await fotoDoLink(token, foto)).not.toBeNull();
    await comEmpresa(
      ctxA,
      (trx) => trx.updateTable('obras').set({ arquivada_em: new Date() }).where('id', '=', obra).execute(),
      db,
    );
    expect(await obraDoLink(token)).toBeNull();
    expect(await fotoDoLink(token, foto)).toBeNull();
  });
});

describe('obra_do_link: o que o dono vê', () => {
  it('devolve só a lista fechada de campos', async () => {
    const r = await obraDoLink(tokenA);
    expect(r && Object.keys(r).sort()).toEqual(
      [
        'atualizadoEm',
        'dias',
        'empresa',
        'inicio',
        'maisDias',
        'obra',
        'percentual',
        'totalGastoCentavos',
      ].sort(),
    );
    expect(r).toMatchObject({ obra: 'Casa da Rua 7', empresa: 'Lima Construções', inicio: '2026-09-02' });
    expect(r?.atualizadoEm).toEqual(expect.any(String));
    expect(r && Object.keys(r.dias[0]!).sort()).toEqual([
      'clima',
      'data',
      'equipe',
      'fotos',
      'funcoes',
      'servicos',
    ]);
  });

  it('total gasto é só a soma das despesas não excluídas, sem nenhum lançamento', async () => {
    const r = await obraDoLink(tokenA);
    expect(r?.totalGastoCentavos).toBe(DESPESAS.reduce((a, b) => a + b, 0));
    const json = JSON.stringify(r);
    for (const valor of [...DESPESAS, DESPESA_EXCLUIDA, RECEITA, 444_443])
      expect(json).not.toContain(String(valor));
  });

  it('não mostra endereço, valor previsto, descrição, quem registrou nem a outra obra', async () => {
    const json = JSON.stringify(await obraDoLink(tokenA));
    for (const segredo of [
      'Rua Secreta',
      '77777777',
      'descrição secreta',
      'Pessoa',
      usuarioA,
      empresaA,
      obraA,
      'Galpão',
      'Diário do galpão',
    ]) {
      expect(json).not.toContain(segredo);
    }
  });

  it('o % da obra segue a mesma regra da tela do engenheiro', async () => {
    const r = await obraDoLink(tokenA);
    expect(r?.percentual).toBe(
      percentualDaObra([
        { peso: 60, percentualConcluido: 100 },
        { peso: 40, percentualConcluido: 55 },
      ]),
    );
    expect(r?.percentual).toBe(82);
    // Sem etapas, o % não existe (não é 0).
    expect((await obraDoLink(tokenOutraObraA))?.percentual).toBeNull();
  });

  it('o % não chega a 100 enquanto falta etapa, nem conta etapa arquivada', async () => {
    const token = novoToken();
    await comEmpresa(
      ctxA,
      async (trx) => {
        const obra = await criarObra(trx, 'Obra quase pronta');
        await trx
          .insertInto('etapas')
          .values([
            { obra_id: obra, nome: 'Tudo', ordem: 0, peso: 100, percentual_concluido: 100 },
            { obra_id: obra, nome: 'Limpeza', ordem: 1, peso: 0, percentual_concluido: 10 },
            { obra_id: obra, nome: 'Arquivada', ordem: 2, peso: 50, percentual_concluido: 0 },
          ])
          .execute();
        await trx
          .updateTable('etapas')
          .set({ arquivada_em: new Date(), arquivada_por: usuarioA })
          .where('obra_id', '=', obra)
          .where('nome', '=', 'Arquivada')
          .execute();
        await criarLink(trx, obra, token);
      },
      db,
    );
    expect((await obraDoLink(token))?.percentual).toBe(99);
  });

  it('diário em páginas de 10 dias, mais novo em cima, com as fotos do dia', async () => {
    const primeira = await obraDoLink(tokenA);
    expect(primeira?.dias.map((d) => d.data)).toEqual(Array.from({ length: 10 }, (_, n) => diaAtras(n)));
    expect(primeira?.maisDias).toBe(true);
    expect(primeira?.dias[1]?.fotos).toEqual([fotoA]);
    expect(primeira?.dias[0]?.fotos).toEqual([]);
    expect(primeira?.dias[3]?.fotos).toEqual([fotoAtrasadaA]);

    const segunda = await obraDoLink(tokenA, primeira!.dias[9]!.data);
    expect(segunda?.dias.map((d) => d.data)).toEqual([diaAtras(10), diaAtras(11)]);
    expect(segunda?.maisDias).toBe(false);
  });

  it('quem veio aparece só como função e quantidade, nunca o nome (#73)', async () => {
    const r = await obraDoLink(tokenA);
    expect(r?.dias[1]?.funcoes).toEqual([
      { funcao: 'Pedreiro', quantidade: 2 },
      { funcao: 'Servente', quantidade: 1 },
    ]);
    expect(r?.dias[0]?.funcoes).toEqual([]);
    expect(JSON.stringify(r)).not.toContain('Secreto');
  });

  it('a data da página fica limitada: depois de hoje vira hoje, muito antiga não traz nada', async () => {
    expect((await obraDoLink(tokenA, '2999-01-01'))?.dias[0]?.data).toBe(diaAtras(0));
    expect((await obraDoLink(tokenA, '1990-01-01'))?.dias).toEqual([]);
  });
});

describe('foto_do_link', () => {
  it('devolve chave e tipo só da foto da obra do link', async () => {
    const r = await fotoDoLink(tokenA, fotoA);
    expect(r && Object.keys(r).sort()).toEqual(['chave', 'chaveMiniatura', 'tipo', 'tipoMiniatura']);
    expect(r?.tipo).toBe('image/jpeg');
  });

  it('foto excluída, de outra obra da mesma empresa ou de outra empresa devolve null', async () => {
    expect(await fotoDoLink(tokenA, fotoExcluidaA)).toBeNull();
    expect(await fotoDoLink(tokenA, fotoOutraObraA)).toBeNull();
    expect(await fotoDoLink(tokenA, fotoB)).toBeNull();
    expect(await fotoDoLink(tokenB, fotoA)).toBeNull();
    expect(await fotoDoLink(novoToken(), fotoA)).toBeNull();
    expect(await fotoDoLink(tokenRevogado, fotoA)).toBeNull();
  });
});

describe('as funções não abrem outra porta', () => {
  it('quem chama continua com a própria empresa depois da função', async () => {
    await comEmpresa(
      ctxB,
      async (trx) => {
        expect((await obraDoLink(tokenA, null, trx))?.obra).toBe('Casa da Rua 7');
        const { rows } = await sql<{
          e: string;
          u: string;
        }>`select current_setting('app.empresa_id', true) as e,
                  current_setting('app.usuario_id', true) as u`.execute(trx);
        expect(rows[0]?.e).toBe(empresaB);
        expect(rows[0]?.u).toBe(usuarioB);
        const obras = await trx.selectFrom('obras').select('id').execute();
        expect(obras.map((o) => o.id)).toEqual([obraB]);
      },
      db,
    );
    const { rows } = await sql<{
      e: string | null;
    }>`select nullif(current_setting('app.empresa_id', true), '') as e`.execute(db);
    expect(rows[0]?.e).toBeNull();
  });

  it('uma tabela temporária com o mesmo nome não engana a função', async () => {
    await db.transaction().execute(async (trx) => {
      await sql`create temp table obras (id uuid, empresa_id uuid, nome text, inicio date, arquivada_em timestamptz) on commit drop`.execute(
        trx,
      );
      await sql`insert into pg_temp.obras values (${obraA}, ${empresaA}, 'Obra falsa', null, null)`.execute(
        trx,
      );
      expect((await obraDoLink(tokenA, null, trx))?.obra).toBe('Casa da Rua 7');
    });
  });

  it('ninguém além da aplicação executa as funções', async () => {
    const { rows } = await sql<{ n: number }>`
      select count(*)::int as n
        from pg_proc p, aclexplode(p.proacl) a
       where p.proname in ('obra_do_link', 'foto_do_link') and a.grantee = 0`.execute(db);
    expect(rows[0]?.n).toBe(0);
    const { rows: donos } = await sql<{ dono: string; definer: boolean }>`
      select pg_get_userbyid(proowner) as dono, prosecdef as definer
        from pg_proc where proname in ('obra_do_link', 'foto_do_link')`.execute(db);
    expect(donos).toEqual([
      { dono: 'obramed_link', definer: true },
      { dono: 'obramed_link', definer: true },
    ]);
  });

  it('o login da aplicação não tem o papel obramed_link', async () => {
    const { rows } = await sql<{ membro: boolean }>`
      select pg_has_role(current_user, 'obramed_link', 'member') as membro`.execute(db);
    expect(rows[0]?.membro).toBe(false);
  });

  it('obramed_link não tem BYPASSRLS e não lê colunas de fora da lista', async () => {
    const { rows } = await sql<Record<string, boolean>>`
      select (select rolbypassrls or rolsuper from pg_roles where rolname = 'obramed_link') as ignora_rls,
             has_column_privilege('obramed_link', 'obras', 'endereco', 'select') as endereco,
             has_column_privilege('obramed_link', 'obras', 'valor_previsto_centavos', 'select') as previsto,
             has_column_privilege('obramed_link', 'lancamentos', 'descricao', 'select') as descricao,
             has_column_privilege('obramed_link', 'diario_registros', 'criado_por', 'select') as quem,
             has_table_privilege('obramed_link', 'usuarios', 'select') as usuarios,
             has_table_privilege('obramed_link', 'membros', 'select') as membros,
             has_table_privilege('obramed_link', 'sessoes', 'select') as sessoes,
             has_table_privilege('obramed_link', 'equipe_pessoas', 'select') as equipe,
             has_column_privilege('obramed_link', 'equipe_pessoas', 'nome', 'select') as nome,
             has_column_privilege('obramed_link', 'diario_presencas', 'pessoa_id', 'select') as pessoa,
             has_schema_privilege('obramed_link', 'public', 'create') as cria`.execute(db);
    expect(Object.values(rows[0]!).every((v) => v === false)).toBe(true);
  });
});

describe('isolamento da tabela links_do_dono', () => {
  it('sem empresa definida, não aparece nenhum link', async () => {
    expect(await db.selectFrom('links_do_dono').select('id').execute()).toEqual([]);
  });

  it('a empresa B não vê os links da A', async () => {
    const vistos = await comEmpresa(
      ctxB,
      (trx) => trx.selectFrom('links_do_dono').select('obra_id').execute(),
      db,
    );
    expect(vistos.map((l) => l.obra_id)).toEqual([obraB]);
  });

  it('a empresa B não gera link na obra da A, nem em nome da A', async () => {
    await expect(comEmpresa(ctxB, (trx) => criarLink(trx, obraA, novoToken()), db)).rejects.toThrow();
    await expect(
      comEmpresa(
        ctxB,
        (trx) =>
          sql`insert into links_do_dono (empresa_id, obra_id, token_hash, vale_ate)
              values (${empresaA}, ${obraA}, ${hashDe(novoToken())}, now() + interval '1 day')`.execute(trx),
        db,
      ),
    ).rejects.toThrow();
  });

  it('a empresa B não revoga o link da A', async () => {
    const r = await comEmpresa(
      ctxB,
      (trx) =>
        trx
          .updateTable('links_do_dono')
          .set({ revogado_em: new Date(), revogado_por: usuarioB })
          .where('obra_id', '=', obraA)
          .executeTakeFirst(),
      db,
    );
    expect(r.numUpdatedRows).toBe(0n);
    expect(await obraDoLink(tokenA)).not.toBeNull();
  });

  it('a aplicação não apaga link nem troca token, obra ou validade', async () => {
    for (const comando of [
      sql`delete from links_do_dono where obra_id = ${obraA}`,
      sql`update links_do_dono set token_hash = ${hashDe(novoToken())} where obra_id = ${obraA}`,
      sql`update links_do_dono set vale_ate = now() + interval '300 days' where obra_id = ${obraA}`,
      sql`update links_do_dono set obra_id = ${outraObraA} where obra_id = ${obraA}`,
    ]) {
      await expect(comEmpresa(ctxA, (trx) => comando.execute(trx), db)).rejects.toThrow(/permission denied/);
    }
  });

  it('só um link ativo por obra', async () => {
    await expect(comEmpresa(ctxA, (trx) => criarLink(trx, obraA, novoToken()), db)).rejects.toThrow(
      /links_do_dono_um_ativo/,
    );
  });

  it('validade acima de 1 ano, no passado ou hash fora de 32 bytes é recusado', async () => {
    const obra = await comEmpresa(ctxA, (trx) => criarObra(trx, 'Obra das regras do link'), db);
    await expect(
      comEmpresa(ctxA, (trx) => criarLink(trx, obra, novoToken(), new Date(Date.now() + 400 * DIA)), db),
    ).rejects.toThrow(/links_do_dono_validade/);
    await expect(
      comEmpresa(ctxA, (trx) => criarLink(trx, obra, novoToken(), new Date(Date.now() - DIA)), db),
    ).rejects.toThrow(/links_do_dono_validade/);
    await expect(
      comEmpresa(
        ctxA,
        (trx) =>
          trx
            .insertInto('links_do_dono')
            .values({ obra_id: obra, token_hash: Buffer.alloc(16), vale_ate: new Date(Date.now() + DIA) })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/token_hash/);
    // Um ano certinho entra.
    await comEmpresa(ctxA, (trx) => criarLink(trx, obra, novoToken(), new Date(Date.now() + 365 * DIA)), db);
  });
});
