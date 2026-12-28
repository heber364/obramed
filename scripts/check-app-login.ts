/**
 * Checks that the app login (DATABASE_URL) is safe before the deploy.
 * Isolation between companies depends on RLS, and RLS does not apply to
 * superusers, roles with BYPASSRLS or table owners. On Neon, roles created by
 * the dashboard join neon_superuser, which has BYPASSRLS: that is why the app
 * login is created with SQL, and this script proves it worked.
 *
 * Usage: DATABASE_URL=... npm run db:check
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
      bypasses_rls: boolean;
      has_app_role: boolean;
      has_link_role: boolean;
      has_billing_role: boolean;
      owns_tables: boolean;
    }>(`select
          current_user as login,
          exists (select 1 from pg_roles r
                   where pg_has_role(current_user, r.oid, 'member') and r.rolsuper) as super,
          exists (select 1 from pg_roles r
                   where pg_has_role(current_user, r.oid, 'member') and r.rolbypassrls) as bypasses_rls,
          pg_has_role(current_user, 'obramed_app', 'member') as has_app_role,
          coalesce((select pg_has_role(current_user, r.oid, 'member')
                      from pg_roles r where r.rolname = 'obramed_link'), false) as has_link_role,
          coalesce((select pg_has_role(current_user, r.oid, 'member')
                      from pg_roles r where r.rolname = 'obramed_cobranca'), false) as has_billing_role,
          exists (select 1 from pg_class c
                   where c.relname in ('companies', 'members', 'projects', 'entries', 'stages', 'stage_history', 'diary_entries', 'files', 'owner_links', 'crew_members', 'diary_attendance', 'subscriptions', 'billing_events')
                     and pg_has_role(current_user, c.relowner, 'member')) as owns_tables`);
    const r = rows[0];
    if (!r) throw new Error('query returned no row');
    if (r.super) problems.push(`${r.login} is (or inherits) a superuser`);
    if (r.bypasses_rls) problems.push(`${r.login} has (or inherits) BYPASSRLS`);
    if (r.owns_tables) problems.push(`${r.login} is (or inherits) the owner of the tables`);
    if (!r.has_app_role) problems.push(`${r.login} does not have the obramed_app role`);
    // obramed_link reads any company's link: only the owner link functions
    // may run with it.
    if (r.has_link_role) problems.push(`${r.login} is (or inherits) the obramed_link role`);
    // obramed_cobranca changes any company's subscription: only the plan and
    // billing functions may run with it.
    if (r.has_billing_role) problems.push(`${r.login} is (or inherits) the obramed_cobranca role`);

    // Practical proof: with no company in the context, the login cannot see any project.
    if (problems.length === 0) {
      const { rows: projects } = await client.query<{ n: number }>('select count(*)::int as n from projects');
      if ((projects[0]?.n ?? 0) > 0) problems.push('projects are visible with no company in the context');
    }
  } finally {
    await client.end();
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Set DATABASE_URL to the app login');
    process.exit(1);
  }
  // Only the test environment sets FORBIDDEN_ENDPOINT (the production endpoint).
  checkDatabaseAllowed(url, process.env.FORBIDDEN_ENDPOINT);
  verifyAppLogin(url).then(
    (problems) => {
      if (problems.length > 0) {
        console.error('UNSAFE app login:\n- ' + problems.join('\n- '));
        process.exit(1);
      }
      console.log('app login ok: no BYPASSRLS, no superuser, not the table owner');
    },
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );
}
