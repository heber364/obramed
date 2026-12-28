# Security: what exists and what is missing

## Already in the base

- Isolation between companies in the database with forced RLS, proven by tests.
- The application login has no owner, superuser or BYPASSRLS privileges.
- Passwords with Argon2id; session tokens stored only as a hash.
- Login attempt limit.
- Project owner link (#15): the only read without a session goes through two database functions
  (`owner_link_project` and `owner_link_photo`, migration 0007, renamed in 0018) that run as the
  `obramed_link` role, without BYPASSRLS and with `select` only on the columns they use. They return a
  closed list of fields (never entries, address or budget) and the same `null` for every link that is not
  valid. After a `pg_restore --no-owner`, the owner of the functions goes back to `obramed_link`
  (`scripts/restore.sh` already does this).
- Plans (#75, migration 0010): the application only reads the subscription of its own company. Whoever
  creates and changes subscriptions is the `obramed_cobranca` role, without BYPASSRLS, used only by
  database functions (the billing one comes in #79). The limit of 3 active projects on the free plan and
  the read-only mode are enforced in the database, by trigger (errors `OB001` and `OB002`), and do not
  delete anything. After a `pg_restore --no-owner`, the owner of those functions goes back to
  `obramed_cobranca` (`scripts/restore.sh`).
- Validation of every input with zod.
- Security headers (`next.config.ts`): `X-Frame-Options`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, HSTS and a basic CSP.
- Secrets only in environment variables; `.env` in `.gitignore`.
- CI with `npm audit` (high and critical), gitleaks (secrets in the history) and weekly Dependabot.

## Next security steps (they become issues)

1. **CSP with a nonce.** Today the CSP allows `'unsafe-inline'` in scripts because Next needs it without a
   nonce. Generating a nonce per request in `proxy.ts` closes that door against XSS.
2. **Pin the CI actions by SHA.** Today we use the version (`@v4`). Pinning by SHA prevents a compromised
   action from running in CI. Dependabot updates the SHAs.
3. **Session renewal** and a "sign out of all devices" screen.
4. **Email confirmation and password recovery**, which depend on an email service.
5. **LGPD (the Brazilian data protection law):** privacy policy, export and delete an account's data, and
   a retention period for backups and logs.
6. **Logs and monitoring** without personal data (no email, CPF or password in logs), with error alerts.
7. **Real IP behind the proxy:** done. The per-IP limit reads only `x-vercel-forwarded-for` and
   `x-real-ip`, which Vercel fills in (`src/auth/ip.ts`). On a VPS, nginx must set `x-real-ip` to
   `$remote_addr`.
8. **Branch protection (`main` and `preview`):** GitHub Free does not protect branches in a private
   repository. Database secrets are protected: they live only in the `producao` environment (Deployment
   branches: only `main`) and the `preview` environment (only `preview`), and there is no database secret
   in the repository (#139). Since #149, `auto-merge.yml` merges only into `preview`, with green CI, and
   holds CI and agent rules with the `needs-human-review` label; `main` gets code only through release or
   hotfix PRs that Héber merges. Neither branch blocks a direct push. Accepted risk: a direct push to
   `preview` runs its code with the test database secrets, which never reach production (two endpoint
   guards in `preview.yml` and `scripts/forbidden-database.ts`). Before a real customer: GitHub Pro or a
   public repository, with a ruleset (PR and green CI on `main`, no force-push or deletion on either
   branch).

## Rules for whoever writes code

They are in [CLAUDE.md](../CLAUDE.md), section "Security rules". They apply to people and agents.
