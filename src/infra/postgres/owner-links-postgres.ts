import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import type { OwnerLinkPhoto, OwnerLink, OwnerLinkProject } from '@/domain/entities';
import type { PublicReader, OwnerLinksRepository } from '@/domain/repositories';
import type { Trx } from './context';
import type { BancoObramed } from './types';

// Adaptador Postgres do link do dono (#15). A tabela segue o padrão dos outros
// repositórios (RLS e filtro por empresa_id). A leitura pública chama as
// funções obra_do_link e foto_do_link (migração 0007), as únicas que leem sem
// empresa no contexto.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export function repositorioDeLinksDoDono(trx: Trx, companyId: string): OwnerLinksRepository {
  async function atual(obraId: string): Promise<OwnerLink | undefined> {
    if (!UUID.test(obraId)) return undefined;
    const linha = await trx
      .selectFrom('links_do_dono')
      .leftJoin('usuarios as criador', 'criador.id', 'links_do_dono.criado_por')
      .select([
        'links_do_dono.id',
        'links_do_dono.obra_id',
        'links_do_dono.vale_ate',
        'links_do_dono.criado_em',
        'criador.nome as criado_por_nome',
      ])
      .where('links_do_dono.empresa_id', '=', companyId)
      .where('links_do_dono.obra_id', '=', obraId)
      .where('links_do_dono.revogado_em', 'is', null)
      .executeTakeFirst();
    return (
      linha && {
        id: linha.id,
        projectId: linha.obra_id,
        validUntil: linha.vale_ate,
        createdAt: linha.criado_em,
        createdByName: linha.criado_por_nome,
      }
    );
  }

  async function revogar(obraId: string): Promise<boolean> {
    if (!UUID.test(obraId)) return false;
    const r = await trx
      .updateTable('links_do_dono')
      .set({ revogado_em: sql<Date>`now()`, revogado_por: sql<string | null>`usuario_atual()` })
      .where('empresa_id', '=', companyId)
      .where('obra_id', '=', obraId)
      .where('revogado_em', 'is', null)
      .executeTakeFirst();
    return r.numUpdatedRows > 0n;
  }

  return {
    current: atual,
    revoke: revogar,
    async generate(obraId, tokenHash, valeAte) {
      if (!UUID.test(obraId) || tokenHash.length !== 32) return undefined;
      const obra = await trx
        .selectFrom('obras')
        .select('id')
        .where('id', '=', obraId)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is', null)
        // Duas pessoas gerando ao mesmo tempo: uma espera a outra.
        .forUpdate()
        .executeTakeFirst();
      if (!obra) return undefined;
      await revogar(obraId);
      await trx
        .insertInto('links_do_dono')
        .values({ obra_id: obraId, token_hash: Buffer.from(tokenHash), vale_ate: valeAte })
        .execute();
      return atual(obraId);
    },
  };
}

// O JSON vem do banco, mas é conferido de novo: se a função mudar e mandar um
// campo a mais, ele não chega à página.
const diaSchema = z.object({
  data: z.string().regex(DATA),
  clima: z.enum(['sol', 'nublado', 'chuva', 'chuva_forte']),
  equipe: z.number().int().min(0),
  servicos: z.string(),
  // Só função e quantidade (#73). Sem default: se faltar, a função do banco
  // está velha e a página não deve sair pela metade.
  funcoes: z.array(z.object({ funcao: z.string(), quantidade: z.number().int().min(1) })),
  fotos: z.array(z.string().regex(UUID)),
});

const obraDoLinkSchema = z.object({
  obra: z.string(),
  empresa: z.string(),
  inicio: z.string().regex(DATA).nullable(),
  percentual: z.number().int().min(0).max(100).nullable(),
  totalGastoCentavos: z.number().int().min(0),
  atualizadoEm: z.string().nullable(),
  dias: z.array(diaSchema),
  maisDias: z.boolean(),
});

const tipoSchema = z.enum(['image/jpeg', 'image/png', 'image/webp']);
const fotoDoLinkSchema = z.object({
  chave: z.string(),
  tipo: tipoSchema,
  chaveMiniatura: z.string(),
  tipoMiniatura: tipoSchema,
});

export function leituraPublica(db: Kysely<BancoObramed>): PublicReader {
  return {
    async projectForLink(tokenHash, diasAntes): Promise<OwnerLinkProject | undefined> {
      if (tokenHash.length !== 32 || (diasAntes !== undefined && !DATA.test(diasAntes))) return undefined;
      // Transação própria, sem empresa no contexto: o set_config da função
      // não vaza para outra requisição do pool.
      const r = await db.transaction().execute(async (trx) => {
        const { rows } = await sql<{ r: unknown }>`
          select obra_do_link(${Buffer.from(tokenHash)}, ${diasAntes ?? null}::date) as r`.execute(trx);
        return rows[0]?.r ?? null;
      });
      if (r === null) return undefined;
      const o = obraDoLinkSchema.parse(r);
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
    async photoForLink(tokenHash, arquivoId): Promise<OwnerLinkPhoto | undefined> {
      if (tokenHash.length !== 32 || !UUID.test(arquivoId)) return undefined;
      const r = await db.transaction().execute(async (trx) => {
        const { rows } = await sql<{ r: unknown }>`
          select foto_do_link(${Buffer.from(tokenHash)}, ${arquivoId}::uuid) as r`.execute(trx);
        return rows[0]?.r ?? null;
      });
      if (r === null) return undefined;
      const f = fotoDoLinkSchema.parse(r);
      return { key: f.chave, type: f.tipo, thumbnailKey: f.chaveMiniatura, thumbnailType: f.tipoMiniatura };
    },
  };
}
