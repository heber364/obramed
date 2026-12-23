/**
 * Confere se o login da aplicação (DATABASE_URL) está seguro antes do deploy.
 * O isolamento entre empresas depende do RLS, e o RLS não vale para quem é
 * superusuário, tem BYPASSRLS ou é dono das tabelas. No Neon, papéis criados
 * pelo painel entram em neon_superuser, que tem BYPASSRLS: por isso o login da
 * app é criado por SQL, e este script prova que deu certo.
 *
 * Uso: DATABASE_URL=... npm run db:verificar
 */
import path from 'node:path';
import { Client } from 'pg';
import { conferirBancoPermitido } from './forbidden-database';

export async function verificarLoginDaApp(url: string): Promise<string[]> {
  const cliente = new Client({ connectionString: url });
  await cliente.connect();
  const problemas: string[] = [];
  try {
    const { rows } = await cliente.query<{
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
    if (r.super) problemas.push(`${r.login} é (ou herda) superusuário`);
    if (r.ignora_rls) problemas.push(`${r.login} tem (ou herda) BYPASSRLS`);
    if (r.dono_de_tabela) problemas.push(`${r.login} é (ou herda) dono das tabelas`);
    if (!r.tem_papel_app) problemas.push(`${r.login} não tem o papel obramed_app`);
    // obramed_link lê o link de qualquer empresa: só as funções do link do dono
    // podem rodar com ele.
    if (r.tem_papel_link) problemas.push(`${r.login} é (ou herda) o papel obramed_link`);
    // obramed_cobranca muda a assinatura de qualquer empresa: só as funções do
    // plano e da cobrança podem rodar com ele.
    if (r.tem_papel_cobranca) problemas.push(`${r.login} é (ou herda) o papel obramed_cobranca`);

    // Prova prática: sem empresa no contexto, o login não pode ver nenhuma obra.
    if (problemas.length === 0) {
      const { rows: obras } = await cliente.query<{ n: number }>('select count(*)::int as n from obras');
      if ((obras[0]?.n ?? 0) > 0) problemas.push('obras visíveis sem empresa no contexto');
    }
  } finally {
    await cliente.end();
  }
  return problemas;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Defina DATABASE_URL com o login da aplicação');
    process.exit(1);
  }
  // Só o ambiente de teste define ENDPOINT_PROIBIDO (o endpoint de produção).
  conferirBancoPermitido(url, process.env.ENDPOINT_PROIBIDO);
  verificarLoginDaApp(url).then(
    (problemas) => {
      if (problemas.length > 0) {
        console.error('Login da aplicação INSEGURO:\n- ' + problemas.join('\n- '));
        process.exit(1);
      }
      console.log('login da aplicação ok: sem BYPASSRLS, sem superusuário, não é dono das tabelas');
    },
    (erro) => {
      console.error(erro);
      process.exit(1);
    },
  );
}
