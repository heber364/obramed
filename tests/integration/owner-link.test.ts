/**
 * Owner link (issue 15): the only read without a session. These tests prove that the
 * functions owner_link_project and owner_link_photo only show the link's project, only the closed
 * list of fields, and that the owner_links table stays isolated per company.
 * They connect with the same login the application uses (DATABASE_URL).
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { projectPercent } from '@/domain/rules/stages';
import { todayInSaoPaulo } from '@/lib/dates';
import { createDb } from '@/infra/postgres/client';
import { withCompany, type Trx } from '@/infra/postgres/context';
import { enablePro } from './test-plan';

const db = createDb(process.env.DATABASE_URL!);

const companyA = randomUUID();
const companyB = randomUUID();
const userA = randomUUID();
const userB = randomUUID();
const ctxA = { companyId: companyA, userId: userA };
const ctxB = { companyId: companyB, userId: userB };

let projectA = '';
let otherProjectA = '';
let projectB = '';
let photoA = '';
let latePhotoA = '';
let deletedPhotoA = '';
let otherProjectPhotoA = '';
let photoB = '';

const DAY = 86_400_000;
const newToken = () => randomBytes(32);
const hashOf = (token: Buffer) => createHash('sha256').update(token).digest();

const tokenA = newToken();
const tokenB = newToken();
const expiredToken = newToken();
const revokedToken = newToken();
const otherProjectTokenA = newToken();

// Values easy to find in the JSON, if any leaks.
const EXPENSES = [123_457, 678_913, 111_119];
const DELETED_EXPENSE = 999_997;
const INCOME = 5_555_551;

async function createCompany(companyId: string, userId: string, name: string): Promise<void> {
  await withCompany(
    { companyId, userId },
    async (trx) => {
      await trx
        .insertInto('users')
        .values({
          id: userId,
          email: `${userId}@teste.invalid`,
          name: `Pessoa ${name}`,
          password_hash: 'x',
        })
        .execute();
      await trx.insertInto('companies').values({ id: companyId, name: name }).execute();
      await trx
        .insertInto('members')
        .values({ company_id: companyId, user_id: userId, role: 'dono' })
        .execute();
    },
    db,
  );
  // The tests create several projects in the same company: more than the 3 of free (issue 75).
  await enablePro(companyId);
}

async function createProject(trx: Trx, name: string): Promise<string> {
  const project = await trx
    .insertInto('projects')
    .values({
      name: name,
      start_date: '2026-09-02',
      address: 'Rua Secreta, 42',
      budget_cents: 77_777_777,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return project.id;
}

function newKey(): string {
  return `f/${randomBytes(32).toString('base64url')}`;
}

/** `diaryDate`: the diary day of the photo (issue 72); without it, the upload day in São Paulo. */
async function createPhoto(
  trx: Trx,
  projectId: string,
  createdAtValue: Date,
  diaryDateValue = todayInSaoPaulo(createdAtValue),
): Promise<string> {
  const key = newKey();
  const photo = await trx
    .insertInto('files')
    .values({
      project_id: projectId,
      blob_key: key,
      thumbnail_key: `${key}-m`,
      content_type: 'image/jpeg',
      thumbnail_content_type: 'image/jpeg',
      size_bytes: 1000,
      thumbnail_size_bytes: 100,
      width: 800,
      height: 600,
      created_at: createdAtValue,
      diary_date: diaryDateValue,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return photo.id;
}

async function createLink(
  trx: Trx,
  projectId: string,
  token: Buffer,
  validUntil = new Date(Date.now() + 90 * DAY),
) {
  await trx
    .insertInto('owner_links')
    .values({ project_id: projectId, token_hash: hashOf(token), valid_until: validUntil })
    .execute();
}

/** Today's date minus `n` days, in São Paulo, in the database format. */
function dayAgo(n: number): string {
  const sp = new Date(Date.now() - 3 * 3_600_000 - n * DAY);
  return sp.toISOString().slice(0, 10);
}

/** 3 pm in São Paulo on the day `date`. */
const lateOf = (date: string) => new Date(`${date}T18:00:00Z`);

type LinkResponse = {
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

async function linkProject(
  token: Buffer | null,
  before: string | null = null,
  database: typeof db | Trx = db,
) {
  const hash = token ? hashOf(token) : null;
  const { rows } = await sql<{
    r: LinkResponse;
  }>`select owner_link_project(${hash}, ${before}::date) as r`.execute(database);
  return rows[0]?.r ?? null;
}

async function linkPhoto(token: Buffer, photoId: string) {
  const { rows } = await sql<{ r: Record<string, string> | null }>`
    select owner_link_photo(${hashOf(token)}, ${photoId}::uuid) as r`.execute(db);
  return rows[0]?.r ?? null;
}

beforeAll(async () => {
  await createCompany(companyA, userA, 'Lima Construções');
  await createCompany(companyB, userB, 'Outra Empresa');

  await withCompany(
    ctxA,
    async (trx) => {
      projectA = await createProject(trx, 'Casa da Rua 7');
      otherProjectA = await createProject(trx, 'Galpão da A');

      for (const amount of EXPENSES) {
        await trx
          .insertInto('entries')
          .values({
            project_id: projectA,
            kind: 'despesa',
            category: 'material',
            amount_cents: amount,
            entry_date: '2026-12-01',
            description: 'descrição secreta',
          })
          .execute();
      }
      const deleted = await trx
        .insertInto('entries')
        .values({
          project_id: projectA,
          kind: 'despesa',
          category: 'material',
          amount_cents: DELETED_EXPENSE,
          entry_date: '2026-12-01',
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await trx
        .updateTable('entries')
        .set({ deleted_at: new Date(), deleted_by: userA })
        .where('id', '=', deleted.id)
        .execute();
      await trx
        .insertInto('entries')
        .values({
          project_id: projectA,
          kind: 'receita',
          category: 'parcela_caixa',
          amount_cents: INCOME,
          entry_date: '2026-12-01',
        })
        .execute();
      await trx
        .insertInto('entries')
        .values({
          project_id: otherProjectA,
          kind: 'despesa',
          category: 'material',
          amount_cents: 444_443,
          entry_date: '2026-12-01',
        })
        .execute();

      await trx
        .insertInto('stages')
        .values([
          { project_id: projectA, name: 'Fundação', position: 0, weight: 60, percent_done: 100 },
          { project_id: projectA, name: 'Estrutura', position: 1, weight: 40, percent_done: 55 },
        ])
        .execute();

      // 12 diary days, the newest today.
      for (let n = 0; n < 12; n++) {
        await trx
          .insertInto('diary_entries')
          .values({
            project_id: projectA,
            entry_date: dayAgo(n),
            weather: 'sol',
            crew_count: n + 1,
            work_done: `Serviço do dia ${n}`,
          })
          .execute();
      }
      await trx
        .insertInto('diary_entries')
        .values({
          project_id: otherProjectA,
          entry_date: dayAgo(0),
          weather: 'chuva',
          crew_count: 9,
          work_done: 'Diário do galpão',
        })
        .execute();

      // Who came yesterday (issue 73): 2 masons and 1 laborer, with names easy to find if they leak.
      const yesterday = await trx
        .selectFrom('diary_entries')
        .select('id')
        .where('project_id', '=', projectA)
        .where(sql<boolean>`entry_date = ${dayAgo(1)}::date`)
        .executeTakeFirstOrThrow();
      const crew = await trx
        .insertInto('crew_members')
        .values([
          { name: 'Nome Secreto Um', job_role: 'Servente' },
          { name: 'Nome Secreto Dois', job_role: 'Pedreiro' },
          { name: 'Nome Secreto Tres', job_role: 'Pedreiro' },
        ])
        .returning(['id', 'job_role'])
        .execute();
      await trx
        .insertInto('diary_attendance')
        .values(
          crew.map((p) => ({ diary_entry_id: yesterday.id, crew_member_id: p.id, job_role: p.job_role })),
        )
        .execute();

      photoA = await createPhoto(trx, projectA, lateOf(dayAgo(1)));
      deletedPhotoA = await createPhoto(trx, projectA, lateOf(dayAgo(1)));
      await trx
        .updateTable('files')
        .set({ deleted_at: new Date(), deleted_by: userA })
        .where('id', '=', deletedPhotoA)
        .execute();
      otherProjectPhotoA = await createPhoto(trx, otherProjectA, lateOf(dayAgo(1)));
      // Taken 3 days ago, uploaded today (issue 72): the owner sees it on the day 3 days ago.
      latePhotoA = await createPhoto(trx, projectA, new Date(), dayAgo(3));

      await createLink(trx, projectA, tokenA);
      await createLink(trx, otherProjectA, otherProjectTokenA);
    },
    db,
  );

  await withCompany(
    ctxB,
    async (trx) => {
      projectB = await createProject(trx, 'Obra da B');
      photoB = await createPhoto(trx, projectB, lateOf(dayAgo(1)));
      await createLink(trx, projectB, tokenB);
    },
    db,
  );
});

afterAll(async () => {
  await db.destroy();
});

describe('owner_link_project: whoever has no valid link sees nothing', () => {
  it('a wrong, empty or wrongly sized token returns null', async () => {
    expect(await linkProject(newToken())).toBeNull();
    expect(await linkProject(null)).toBeNull();
    const { rows } = await sql<{
      r: unknown;
    }>`select owner_link_project(${Buffer.alloc(31)}, null) as r`.execute(db);
    expect(rows[0]?.r).toBeNull();
  });

  it('an expired link returns null', async () => {
    const newProject = await withCompany(ctxA, (trx) => createProject(trx, 'Obra do link vencido'), db);
    await withCompany(
      ctxA,
      (trx) =>
        trx
          .insertInto('owner_links')
          .values({
            project_id: newProject,
            token_hash: hashOf(expiredToken),
            created_at: new Date(Date.now() - 2 * DAY),
            valid_until: new Date(Date.now() - DAY),
          })
          .execute(),
      db,
    );
    expect(await linkProject(expiredToken)).toBeNull();
  });

  it('a revoked link returns null', async () => {
    const newProject = await withCompany(ctxA, (trx) => createProject(trx, 'Obra do link revogado'), db);
    await withCompany(
      ctxA,
      async (trx) => {
        await createLink(trx, newProject, revokedToken);
        await trx
          .updateTable('owner_links')
          .set({ revoked_at: new Date(), revoked_by: userA })
          .where('project_id', '=', newProject)
          .execute();
      },
      db,
    );
    expect(await linkProject(revokedToken)).toBeNull();
  });

  it('an archived project returns null, and the photo also disappears', async () => {
    const token = newToken();
    const { project, photo } = await withCompany(
      ctxA,
      async (trx) => {
        const project = await createProject(trx, 'Obra que vai ser arquivada');
        const photo = await createPhoto(trx, project, new Date());
        await createLink(trx, project, token);
        return { project, photo };
      },
      db,
    );
    expect(await linkProject(token)).not.toBeNull();
    expect(await linkPhoto(token, photo)).not.toBeNull();
    await withCompany(
      ctxA,
      (trx) =>
        trx.updateTable('projects').set({ archived_at: new Date() }).where('id', '=', project).execute(),
      db,
    );
    expect(await linkProject(token)).toBeNull();
    expect(await linkPhoto(token, photo)).toBeNull();
  });
});

describe('owner_link_project: what the owner sees', () => {
  it('returns only the closed list of fields', async () => {
    const r = await linkProject(tokenA);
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

  it('total spent is only the sum of non-deleted expenses, with no entry listed', async () => {
    const r = await linkProject(tokenA);
    expect(r?.totalGastoCentavos).toBe(EXPENSES.reduce((a, b) => a + b, 0));
    const json = JSON.stringify(r);
    for (const amount of [...EXPENSES, DELETED_EXPENSE, INCOME, 444_443])
      expect(json).not.toContain(String(amount));
  });

  it('does not show address, expected amount, description, who recorded it or the other project', async () => {
    const json = JSON.stringify(await linkProject(tokenA));
    for (const secret of [
      'Rua Secreta',
      '77777777',
      'descrição secreta',
      'Pessoa',
      userA,
      companyA,
      projectA,
      'Galpão',
      'Diário do galpão',
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it("the project % follows the same rule as the engineer's screen", async () => {
    const r = await linkProject(tokenA);
    expect(r?.percentual).toBe(
      projectPercent([
        { weight: 60, percentComplete: 100 },
        { weight: 40, percentComplete: 55 },
      ]),
    );
    expect(r?.percentual).toBe(82);
    // Without stages, the % does not exist (it is not 0).
    expect((await linkProject(otherProjectTokenA))?.percentual).toBeNull();
  });

  it('the % does not reach 100 while a stage is missing, nor count an archived stage', async () => {
    const token = newToken();
    await withCompany(
      ctxA,
      async (trx) => {
        const project = await createProject(trx, 'Obra quase pronta');
        await trx
          .insertInto('stages')
          .values([
            { project_id: project, name: 'Tudo', position: 0, weight: 100, percent_done: 100 },
            { project_id: project, name: 'Limpeza', position: 1, weight: 0, percent_done: 10 },
            { project_id: project, name: 'Arquivada', position: 2, weight: 50, percent_done: 0 },
          ])
          .execute();
        await trx
          .updateTable('stages')
          .set({ archived_at: new Date(), archived_by: userA })
          .where('project_id', '=', project)
          .where('name', '=', 'Arquivada')
          .execute();
        await createLink(trx, project, token);
      },
      db,
    );
    expect((await linkProject(token))?.percentual).toBe(99);
  });

  it("diary in pages of 10 days, newest on top, with the day's photos", async () => {
    const first = await linkProject(tokenA);
    expect(first?.dias.map((d) => d.data)).toEqual(Array.from({ length: 10 }, (_, n) => dayAgo(n)));
    expect(first?.maisDias).toBe(true);
    expect(first?.dias[1]?.fotos).toEqual([photoA]);
    expect(first?.dias[0]?.fotos).toEqual([]);
    expect(first?.dias[3]?.fotos).toEqual([latePhotoA]);

    const monday = await linkProject(tokenA, first!.dias[9]!.data);
    expect(monday?.dias.map((d) => d.data)).toEqual([dayAgo(10), dayAgo(11)]);
    expect(monday?.maisDias).toBe(false);
  });

  it('who came shows only as role and quantity, never the name (issue 73)', async () => {
    const r = await linkProject(tokenA);
    expect(r?.dias[1]?.funcoes).toEqual([
      { funcao: 'Pedreiro', quantidade: 2 },
      { funcao: 'Servente', quantidade: 1 },
    ]);
    expect(r?.dias[0]?.funcoes).toEqual([]);
    expect(JSON.stringify(r)).not.toContain('Secreto');
  });

  it('the page date is limited: after today becomes today, very old brings nothing', async () => {
    expect((await linkProject(tokenA, '2999-01-01'))?.dias[0]?.data).toBe(dayAgo(0));
    expect((await linkProject(tokenA, '1990-01-01'))?.dias).toEqual([]);
  });
});

describe('owner_link_photo', () => {
  it("returns key and type only of the photo of the link's project", async () => {
    const r = await linkPhoto(tokenA, photoA);
    expect(r && Object.keys(r).sort()).toEqual(['chave', 'chaveMiniatura', 'tipo', 'tipoMiniatura']);
    expect(r?.tipo).toBe('image/jpeg');
  });

  it('a deleted photo, from another project of the same company or from another company returns null', async () => {
    expect(await linkPhoto(tokenA, deletedPhotoA)).toBeNull();
    expect(await linkPhoto(tokenA, otherProjectPhotoA)).toBeNull();
    expect(await linkPhoto(tokenA, photoB)).toBeNull();
    expect(await linkPhoto(tokenB, photoA)).toBeNull();
    expect(await linkPhoto(newToken(), photoA)).toBeNull();
    expect(await linkPhoto(revokedToken, photoA)).toBeNull();
  });
});

describe('the functions do not open another door', () => {
  it('the caller keeps their own company after the function', async () => {
    await withCompany(
      ctxB,
      async (trx) => {
        expect((await linkProject(tokenA, null, trx))?.obra).toBe('Casa da Rua 7');
        const { rows } = await sql<{
          e: string;
          u: string;
        }>`select current_setting('app.company_id', true) as e,
                  current_setting('app.user_id', true) as u`.execute(trx);
        expect(rows[0]?.e).toBe(companyB);
        expect(rows[0]?.u).toBe(userB);
        const projects = await trx.selectFrom('projects').select('id').execute();
        expect(projects.map((o) => o.id)).toEqual([projectB]);
      },
      db,
    );
    const { rows } = await sql<{
      e: string | null;
    }>`select nullif(current_setting('app.company_id', true), '') as e`.execute(db);
    expect(rows[0]?.e).toBeNull();
  });

  it('a temporary table with the same name does not fool the function', async () => {
    await db.transaction().execute(async (trx) => {
      await sql`create temp table projects (id uuid, company_id uuid, name text, start_date date, archived_at timestamptz) on commit drop`.execute(
        trx,
      );
      await sql`insert into pg_temp.projects values (${projectA}, ${companyA}, 'Obra falsa', null, null)`.execute(
        trx,
      );
      expect((await linkProject(tokenA, null, trx))?.obra).toBe('Casa da Rua 7');
    });
  });

  it('nobody besides the application runs the functions', async () => {
    const { rows } = await sql<{ n: number }>`
      select count(*)::int as n
        from pg_proc p, aclexplode(p.proacl) a
       where p.proname in ('owner_link_project', 'owner_link_photo') and a.grantee = 0`.execute(db);
    expect(rows[0]?.n).toBe(0);
    const { rows: owners } = await sql<{ dono: string; definer: boolean }>`
      select pg_get_userbyid(proowner) as dono, prosecdef as definer
        from pg_proc where proname in ('owner_link_project', 'owner_link_photo')`.execute(db);
    expect(owners).toEqual([
      { dono: 'obramed_link', definer: true },
      { dono: 'obramed_link', definer: true },
    ]);
  });

  it('the application login does not have the obramed_link role', async () => {
    const { rows } = await sql<{ membro: boolean }>`
      select pg_has_role(current_user, 'obramed_link', 'member') as membro`.execute(db);
    expect(rows[0]?.membro).toBe(false);
  });

  it('obramed_link has no BYPASSRLS and does not read columns outside the list', async () => {
    const { rows } = await sql<Record<string, boolean>>`
      select (select rolbypassrls or rolsuper from pg_roles where rolname = 'obramed_link') as ignora_rls,
             has_column_privilege('obramed_link', 'projects', 'address', 'select') as endereco,
             has_column_privilege('obramed_link', 'projects', 'budget_cents', 'select') as previsto,
             has_column_privilege('obramed_link', 'entries', 'description', 'select') as descricao,
             has_column_privilege('obramed_link', 'diary_entries', 'created_by', 'select') as quem,
             has_table_privilege('obramed_link', 'users', 'select') as usuarios,
             has_table_privilege('obramed_link', 'members', 'select') as membros,
             has_table_privilege('obramed_link', 'sessions', 'select') as sessoes,
             has_table_privilege('obramed_link', 'crew_members', 'select') as equipe,
             has_column_privilege('obramed_link', 'crew_members', 'name', 'select') as nome,
             has_column_privilege('obramed_link', 'diary_attendance', 'crew_member_id', 'select') as pessoa,
             has_schema_privilege('obramed_link', 'public', 'create') as cria`.execute(db);
    expect(Object.values(rows[0]!).every((v) => v === false)).toBe(true);
  });
});

describe('isolation of the owner_links table', () => {
  it('with no company defined, no link shows up', async () => {
    expect(await db.selectFrom('owner_links').select('id').execute()).toEqual([]);
  });

  it("company B does not see A's links", async () => {
    const seen = await withCompany(
      ctxB,
      (trx) => trx.selectFrom('owner_links').select('project_id').execute(),
      db,
    );
    expect(seen.map((l) => l.project_id)).toEqual([projectB]);
  });

  it("company B cannot generate a link in A's project, nor on behalf of A", async () => {
    await expect(withCompany(ctxB, (trx) => createLink(trx, projectA, newToken()), db)).rejects.toThrow();
    await expect(
      withCompany(
        ctxB,
        (trx) =>
          sql`insert into owner_links (company_id, project_id, token_hash, valid_until)
              values (${companyA}, ${projectA}, ${hashOf(newToken())}, now() + interval '1 day')`.execute(
            trx,
          ),
        db,
      ),
    ).rejects.toThrow();
  });

  it("company B cannot revoke A's link", async () => {
    const r = await withCompany(
      ctxB,
      (trx) =>
        trx
          .updateTable('owner_links')
          .set({ revoked_at: new Date(), revoked_by: userB })
          .where('project_id', '=', projectA)
          .executeTakeFirst(),
      db,
    );
    expect(r.numUpdatedRows).toBe(0n);
    expect(await linkProject(tokenA)).not.toBeNull();
  });

  it('the application does not delete a link nor change token, project or validity', async () => {
    for (const command of [
      sql`delete from owner_links where project_id = ${projectA}`,
      sql`update owner_links set token_hash = ${hashOf(newToken())} where project_id = ${projectA}`,
      sql`update owner_links set valid_until = now() + interval '300 days' where project_id = ${projectA}`,
      sql`update owner_links set project_id = ${otherProjectA} where project_id = ${projectA}`,
    ]) {
      await expect(withCompany(ctxA, (trx) => command.execute(trx), db)).rejects.toThrow(/permission denied/);
    }
  });

  it('only one active link per project', async () => {
    await expect(withCompany(ctxA, (trx) => createLink(trx, projectA, newToken()), db)).rejects.toThrow(
      /owner_links_one_active/,
    );
  });

  it('validity above 1 year, in the past or a hash outside 32 bytes is refused', async () => {
    const project = await withCompany(ctxA, (trx) => createProject(trx, 'Obra das regras do link'), db);
    await expect(
      withCompany(ctxA, (trx) => createLink(trx, project, newToken(), new Date(Date.now() + 400 * DAY)), db),
    ).rejects.toThrow(/owner_links_validity/);
    await expect(
      withCompany(ctxA, (trx) => createLink(trx, project, newToken(), new Date(Date.now() - DAY)), db),
    ).rejects.toThrow(/owner_links_validity/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('owner_links')
            .values({
              project_id: project,
              token_hash: Buffer.alloc(16),
              valid_until: new Date(Date.now() + DAY),
            })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/token_hash/);
    // Um ano certinho entra.
    await withCompany(
      ctxA,
      (trx) => createLink(trx, project, newToken(), new Date(Date.now() + 365 * DAY)),
      db,
    );
  });
});
