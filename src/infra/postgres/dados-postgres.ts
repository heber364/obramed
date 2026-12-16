import { sql, type Kysely } from 'kysely';
import type { Obra, Sessao, Usuario } from '@/dominio/entidades';
import type { Dados, NovaConta, RepositoriosDaEmpresa } from '@/dominio/repositorios';
import { comEmpresa, comUsuario, type Trx } from './contexto';
import type { BancoObramed } from './tipos';

// Adaptador Postgres (Kysely) das portas de src/dominio/repositorios.ts.
// É o único lugar, junto com os outros arquivos desta pasta, que conhece SQL.

export function criarDadosPostgres(db: Kysely<BancoObramed>): Dados {
  return {
    usuarios: {
      async buscarPorEmail(email): Promise<Usuario | undefined> {
        const linha = await db
          .selectFrom('usuarios')
          .select(['id', 'email', 'nome', 'senha_hash'])
          .where('email', '=', email)
          .executeTakeFirst();
        return linha && { id: linha.id, email: linha.email, nome: linha.nome, senhaHash: linha.senha_hash };
      },
    },

    sessoes: {
      async criar(s) {
        await db
          .insertInto('sessoes')
          .values({
            id_hash: s.idHash,
            usuario_id: s.usuarioId,
            empresa_id: s.empresaId,
            expira_em: s.expiraEm,
          })
          .execute();
      },
      async buscar(idHash): Promise<Sessao | undefined> {
        const linha = await db
          .selectFrom('sessoes')
          .select(['id_hash', 'usuario_id', 'empresa_id', 'expira_em'])
          .where('id_hash', '=', idHash)
          .executeTakeFirst();
        return (
          linha && {
            idHash: linha.id_hash,
            usuarioId: linha.usuario_id,
            empresaId: linha.empresa_id,
            expiraEm: new Date(linha.expira_em),
          }
        );
      },
      async remover(idHash) {
        await db.deleteFrom('sessoes').where('id_hash', '=', idHash).execute();
      },
    },

    tentativasLogin: {
      async contarDesde(chaves, desde) {
        const contagem: Record<string, number> = Object.fromEntries(chaves.map((c) => [c, 0]));
        if (chaves.length === 0) return contagem;
        const linhas = await db
          .selectFrom('tentativas_login')
          .select(['chave', (eb) => eb.fn.countAll<string>().as('total')])
          .where('chave', 'in', chaves)
          .where('criado_em', '>', desde)
          .groupBy('chave')
          .execute();
        for (const l of linhas) contagem[l.chave] = Number(l.total);
        return contagem;
      },
      async registrar(chaves) {
        if (chaves.length === 0) return;
        await db
          .insertInto('tentativas_login')
          .values(chaves.map((chave) => ({ chave })))
          .execute();
      },
      async limpar(chave) {
        await db.deleteFrom('tentativas_login').where('chave', '=', chave).execute();
      },
    },

    async criarConta(c: NovaConta) {
      try {
        await comEmpresa(
          { empresaId: c.empresaId, usuarioId: c.usuarioId },
          async (trx) => {
            await trx
              .insertInto('usuarios')
              .values({ id: c.usuarioId, email: c.email, nome: c.nome, senha_hash: c.senhaHash })
              .execute();
            await trx.insertInto('empresas').values({ id: c.empresaId, nome: c.nomeEmpresa }).execute();
            await trx
              .insertInto('membros')
              .values({ empresa_id: c.empresaId, usuario_id: c.usuarioId, papel: 'dono' })
              .execute();
          },
          db,
        );
        return 'criada';
      } catch (erro) {
        // 23505 = violação de unicidade: o e-mail já tem conta.
        if ((erro as { code?: string }).code === '23505') return 'email_em_uso';
        throw erro;
      }
    },

    async empresasDoUsuario(usuarioId) {
      const linhas = await comUsuario(
        usuarioId,
        (trx) =>
          trx
            .selectFrom('membros')
            .select('empresa_id')
            .where('usuario_id', '=', usuarioId)
            .orderBy('criado_em')
            .execute(),
        db,
      );
      return linhas.map((l) => l.empresa_id);
    },

    naEmpresa(ctx, fn) {
      return comEmpresa(ctx, (trx) => fn(repositoriosDaEmpresa(trx, ctx.empresaId)), db);
    },
  };
}

function repositoriosDaEmpresa(trx: Trx, empresaId: string): RepositoriosDaEmpresa {
  // O filtro por empresa_id aqui é a segunda camada. A primeira é o RLS, que
  // barra mesmo que este WHERE seja esquecido. As duas juntas deixam o
  // adaptador correto até num banco sem RLS.
  return {
    obras: {
      async listar(): Promise<Obra[]> {
        const linhas = await trx
          .selectFrom('obras')
          .select(['id', 'empresa_id', 'nome', 'criado_em'])
          .where('empresa_id', '=', empresaId)
          .orderBy('criado_em', 'desc')
          .execute();
        return linhas.map(paraObra);
      },
      async criar({ nome }): Promise<Obra> {
        const linha = await trx
          .insertInto('obras')
          .values({ nome, empresa_id: empresaId })
          .returning(['id', 'empresa_id', 'nome', 'criado_em'])
          .executeTakeFirstOrThrow();
        return paraObra(linha);
      },
    },
  };
}

function paraObra(l: { id: string; empresa_id: string; nome: string; criado_em: Date }): Obra {
  return { id: l.id, empresaId: l.empresa_id, nome: l.nome, criadoEm: new Date(l.criado_em) };
}

// Usado nos testes para conferir que o contexto não vaza entre transações.
export async function empresaAtualForaDeTransacao(db: Kysely<BancoObramed>): Promise<string | null> {
  const r = await sql<{ empresa: string | null }>`select empresa_atual() as empresa`.execute(db);
  return r.rows[0]?.empresa ?? null;
}
