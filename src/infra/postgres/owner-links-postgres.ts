import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import type { OwnerLinkPhoto, OwnerLink, OwnerLinkProject } from '@/domain/entities';
import type { PublicReader, OwnerLinksRepository } from '@/domain/repositories';
import type { Trx } from './context';
import type { ObramedDatabase } from './types';

// Postgres adapter for the owner link (#15). The table follows the pattern of the
// other repositories (RLS and company_id filter). The public read calls the
// functions owner_link_project and owner_link_photo (migration 0007), the only ones that
// read with no company in the context.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function ownerLinksRepository(trx: Trx, companyId: string): OwnerLinksRepository {
  async function current(projectId: string): Promise<OwnerLink | undefined> {
    if (!UUID.test(projectId)) return undefined;
    const row = await trx
      .selectFrom('owner_links')
      .leftJoin('users as criador', 'criador.id', 'owner_links.created_by')
      .select([
        'owner_links.id',
        'owner_links.project_id',
        'owner_links.valid_until',
        'owner_links.created_at',
        'criador.name as criado_por_nome',
      ])
      .where('owner_links.company_id', '=', companyId)
      .where('owner_links.project_id', '=', projectId)
      .where('owner_links.revoked_at', 'is', null)
      .executeTakeFirst();
    return (
      row && {
        id: row.id,
        projectId: row.project_id,
        validUntil: row.valid_until,
        createdAt: row.created_at,
        createdByName: row.criado_por_nome,
      }
    );
  }

  async function revoke(projectId: string): Promise<boolean> {
    if (!UUID.test(projectId)) return false;
    const r = await trx
      .updateTable('owner_links')
      .set({ revoked_at: sql<Date>`now()`, revoked_by: sql<string | null>`current_user_id()` })
      .where('company_id', '=', companyId)
      .where('project_id', '=', projectId)
      .where('revoked_at', 'is', null)
      .executeTakeFirst();
    return r.numUpdatedRows > 0n;
  }

  return {
    current: current,
    revoke: revoke,
    async generate(projectId, tokenHash, validUntil) {
      if (!UUID.test(projectId) || tokenHash.length !== 32) return undefined;
      const project = await trx
        .selectFrom('projects')
        .select('id')
        .where('id', '=', projectId)
        .where('company_id', '=', companyId)
        .where('archived_at', 'is', null)
        // Two people generating at the same time: one waits for the other.
        .forUpdate()
        .executeTakeFirst();
      if (!project) return undefined;
      await revoke(projectId);
      await trx
        .insertInto('owner_links')
        .values({ project_id: projectId, token_hash: Buffer.from(tokenHash), valid_until: validUntil })
        .execute();
      return current(projectId);
    },
  };
}

// The JSON comes from the database, but it is checked again: if the function
// changes and sends an extra field, it does not reach the page.
const daySchema = z.object({
  data: z.string().regex(DATE_PATTERN),
  clima: z.enum(['sol', 'nublado', 'chuva', 'chuva_forte']),
  equipe: z.number().int().min(0),
  servicos: z.string(),
  // Only job title and count (#73). No default: if missing, the database function
  // is outdated and the page must not come out half-built.
  funcoes: z.array(z.object({ funcao: z.string(), quantidade: z.number().int().min(1) })),
  fotos: z.array(z.string().regex(UUID)),
});

const linkProjectSchema = z.object({
  obra: z.string(),
  empresa: z.string(),
  inicio: z.string().regex(DATE_PATTERN).nullable(),
  percentual: z.number().int().min(0).max(100).nullable(),
  totalGastoCentavos: z.number().int().min(0),
  atualizadoEm: z.string().nullable(),
  dias: z.array(daySchema),
  maisDias: z.boolean(),
});

const typeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp']);
const linkPhotoSchema = z.object({
  chave: z.string(),
  tipo: typeSchema,
  chaveMiniatura: z.string(),
  tipoMiniatura: typeSchema,
});

export function publicReaderFor(db: Kysely<ObramedDatabase>): PublicReader {
  return {
    async projectForLink(tokenHash, daysBefore): Promise<OwnerLinkProject | undefined> {
      if (tokenHash.length !== 32 || (daysBefore !== undefined && !DATE_PATTERN.test(daysBefore)))
        return undefined;
      // Own transaction, no company in the context: the function's set_config does
      // not leak into another pool request.
      const r = await db.transaction().execute(async (trx) => {
        const { rows } = await sql<{ r: unknown }>`
          select owner_link_project(${Buffer.from(tokenHash)}, ${daysBefore ?? null}::date) as r`.execute(
          trx,
        );
        return rows[0]?.r ?? null;
      });
      if (r === null) return undefined;
      const o = linkProjectSchema.parse(r);
      return {
        project: o.obra,
        company: o.empresa,
        startDate: o.inicio,
        percent: o.percentual,
        totalSpentCents: o.totalGastoCentavos,
        updatedAt: o.atualizadoEm ? new Date(o.atualizadoEm) : null,
        days: o.dias.map((d) => ({
          date: d.data,
          weather: d.clima,
          crewSize: d.equipe,
          services: d.servicos,
          jobTitles: d.funcoes.map((f) => ({ jobTitle: f.funcao, count: f.quantidade })),
          photos: d.fotos,
        })),
        hasMoreDays: o.maisDias,
      };
    },
    async photoForLink(tokenHash, fileId): Promise<OwnerLinkPhoto | undefined> {
      if (tokenHash.length !== 32 || !UUID.test(fileId)) return undefined;
      const r = await db.transaction().execute(async (trx) => {
        const { rows } = await sql<{ r: unknown }>`
          select owner_link_photo(${Buffer.from(tokenHash)}, ${fileId}::uuid) as r`.execute(trx);
        return rows[0]?.r ?? null;
      });
      if (r === null) return undefined;
      const f = linkPhotoSchema.parse(r);
      return { key: f.chave, type: f.tipo, thumbnailKey: f.chaveMiniatura, thumbnailType: f.tipoMiniatura };
    },
  };
}
