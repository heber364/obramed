/**
 * Checks that the app login (DATABASE_URL) is safe before the deploy.
 * Isolation between companies depends on RLS, and RLS does not apply to
 * superusers, roles with BYPASSRLS or table owners. On Neon, roles created by
 * the dashboard join neon_superuser, which has BYPASSRLS: that is why the app
 * login is created with SQL, and this script proves it worked.
 *
 * Usage: DATABASE_URL=... npm run db:verificar
 */
import path from 'node:path';
import { Client } from 'pg';
import { checkDatabaseAllowed } from './forbidden-database';

export async function verifyAppLogin(url: string): Promise<string[]> {
  const client = new Client({ connectionString: url });
  await client.connect();
  const problems: string[] = [];
  try {
    const { rows } = await client.query<{
      login: string;
      super: boolean;
      ignora_rls: boolean;
      tem_papel_app: boolean;
      tem_papel_link: boolean;
      tem_papel_cobranca: boolean;
      dono_de_tabela: boolean;
    }>(`select
          current_user as login,
          exists (select 1 from pg_roles r
                   where pg_has_role(current_user, r.oid, 'member') and r.rolsuper) as super,
          exists (select 1 from pg_roles r
                   where pg_has_role(current_user, r.oid, 'member') and r.rolbypassrls) as ignora_rls,
          pg_has_role(current_user, 'obramed_app', 'member') as tem_papel_app,
          coalesce((select pg_has_role(current_user, r.oid, 'member')
                      from pg_roles r where r.rolname = 'obramed_link'), false) as tem_papel_link,
          coalesce((select pg_has_role(current_user, r.oid, 'member')
                      from pg_roles r where r.rolname = 'obramed_cobranca'), false) as tem_papel_cobranca,
          exists (select 1 from pg_class c
                   where c.relname in ('empresas', 'membros', 'obras', 'lancamentos', 'etapas', 'etapas_historico', 'diario_registros', 'arquivos', 'links_do_dono', 'equipe_pessoas', 'diario_presencas', 'assinaturas', 'eventos_de_cobranca')
                     and pg_has_role(current_user, c.relowner, 'member')) as dono_de_tabela`);
    const r = rows[0];
    if (!r) throw new Error('consulta sem resultado');
    if (r.super) problems.push(`${r.login} é (ou herda) superusuário`);
    if (r.ignora_rls) problems.push(`${r.login} tem (ou herda) BYPASSRLS`);
    if (r.dono_de_tabela) problems.push(`${r.login} é (ou herda) dono das tabelas`);
    if (!r.tem_papel_app) problems.push(`${r.login} não tem o papel obramed_app`);
    // obramed_link reads any company's link: only the owner link functions
    // may run with it.
    if (r.tem_papel_link) problems.push(`${r.login} é (ou herda) o papel obramed_link`);
    // obramed_cobranca changes any company's subscription: only the plan and
    // billing functions may run with it.
    if (r.tem_papel_cobranca) problems.push(`${r.login} é (ou herda) o papel obramed_cobranca`);

    // Practical proof: with no company in the context, the login cannot see any project.
    if (problems.length === 0) {
      const { rows: projects } = await client.query<{ n: number }>('select count(*)::int as n from obras');
      if ((projects[0]?.n ?? 0) > 0) problems.push('obras visíveis sem empresa no contexto');
    }
  } finally {
    await client.end();
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Defina DATABASE_URL com o login da aplicação');
    process.exit(1);
  }
  // Only the test environment sets ENDPOINT_PROIBIDO (the production endpoint).
  checkDatabaseAllowed(url, process.env.ENDPOINT_PROIBIDO);
  verifyAppLogin(url).then(
    (problems) => {
      if (problems.length > 0) {
        console.error('Login da aplicação INSEGURO:\n- ' + problems.join('\n- '));
        process.exit(1);
      }
      console.log('login da aplicação ok: sem BYPASSRLS, sem superusuário, não é dono das tabelas');
    },
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );
}
