# CLAUDE.md: OBRAMED rules

Read this whole file before touching the code. It applies to people and to
every agent on the team.

## Language (Héber's decision on 22/12/2026, #150)

- **English** for everything in the project: code, identifiers, comments,
  commits, branches, PRs, issues, reviews and docs.
- **Brazilian Portuguese (pt-BR)** only for what the user sees: screen text,
  emails, PDFs and error messages shown to the user.
- Exceptions, each one with its reason:
  1. **URLs stay pt-BR** (Héber, 28/12/2026): the user reads them. The folders in `src/app` that form the
     URL keep their pt-BR names; parameters, slots and code use English. The guard is
     `tests/unit/routes-url.test.ts` (#251).
  2. **Stored values and enum labels stay pt-BR** (`'teste'`, `'cartao'`, `'dono'`...): they are data, and
     changing them means updating every row.
  3. **Applied migrations `0001` to `0017`, the `_migracoes` table, role names and function parameter
     names stay**: they cannot change without risk.
  4. **Repository settings stay** (environment `producao`, secret and variable names): only Héber changes
     them.
  5. **Brazil-only words stay** (`cpf`, `cnpj`, `pix`).
- New files, functions and variables use the English names from the glossary in
  [CONTRIBUTING.md](CONTRIBUTING.md).
- Labels are in English (`needs-human-review`, `ci-failed`), except `seguranca`, which keeps its name.

## The product

OBRAMED is a construction management app, mobile first. In the MVP, whoever
follows a construction project records income and expenses, keeps the site
diary (with a read-only link for the owner) and sees the physical progress in
%. Each customer is a **company**; one company's data must never show up for
another.

## Stack

Next.js (App Router) with strict TypeScript, Postgres 18 with Row Level
Security, Kysely, zod, Vitest and PWA. Hosted for now on Vercel (app) and Neon
(Postgres); the future plan is a VPS. The reason for each choice is in
[docs/architecture.md](docs/architecture.md).

## Commands

```bash
cp .env.example .env          # then fill in the local passwords
docker compose up -d          # local Postgres
npm install
npm run db:migrate             # applies the migrations to the .env database
npm run db:check          # checks that the app login does not bypass RLS
npm run dev                   # http://localhost:3000
npm run lint && npm run typecheck && npm test
```

Integration tests need a database whose name contains "teste"
(`obramed_teste`, created by docker compose):

```bash
MIGRATION_DATABASE_URL=postgres://obramed_admin:...@localhost:5432/obramed_teste \
DATABASE_URL=postgres://obramed_app_user:...@localhost:5432/obramed_teste \
npm test
```

## Layout

```
db/migrations/      migration SQL (only new files; an applied one is never edited)
scripts/           migrate, backup and restore
src/app/           pages and Server Actions (Next routes)
src/app/tokens.css design tokens: colors, fonts, spacing, radii, shadows
src/auth/          login, session, password, rate limit
src/domain/       entities and data interfaces (ports); no database here
src/infra/data.ts picks the data adapter (today, Postgres)
src/infra/postgres Postgres adapter: connection, types, withCompany(), SQL
src/infra/memory  in-memory adapter (tests)
tests/contract/    tests every data adapter must pass
tests/unit/        tests without a database
tests/integration/  tests with a real Postgres (isolation between companies)
docs/              architecture, security, deploy, backup and restore
.claude/agents/    the team agents' roles
```

## Style and design tokens

- Plain CSS, no Tailwind. Every color, font, spacing, radius and shadow comes
  from a `var(--...)` defined in `src/app/tokens.css`. The names are semantic
  (they are still in Portuguese: `--cor-primaria`, `--espaco-4`). A test fails if a
  loose color shows up outside `tokens.css` and `src/app/theme.ts`.
- Design sets the values; code uses the names. Changing the palette means
  changing only `tokens.css` (and the two colors mirrored in `theme.ts`).
- Fonts only through `next/font`, so the app serves them itself.
- Inputs and buttons are at least 48 px tall (`--alvo-de-toque`).
- Visual identity, components and states: [docs/design.md](docs/design.md).
  Ready-made classes in `src/app/components.css`.

## Deploy

Step by step in [docs/deploy.md](docs/deploy.md). The production migration is
automatic: when Héber merges a release PR into `main` (see "Release flow"
below) that changes `db/migrations/`, `.github/workflows/migrate-production.yml`
runs `npm run db:migrate` (direct host, owner login) and `npm run db:check`
(app login), while Vercel publishes the same commit. The table owner login
lives only in the GitHub `producao` environment and never goes to Vercel.

**Migrations run on the preview first.** The test environment
(`obramed-preview.vercel.app`, branch `preview`) has its own Neon database, with
the same non-BYPASSRLS login. Every PR lands on `preview` first, and
`.github/workflows/preview.yml` runs its migrations on the test database. A
migration reaches production only in a release that the QA tested and Héber
approved. Details in [docs/deploy.md](docs/deploy.md), step 7.

**Every migration must work with the previous code (expand before
contract).** The migration runs together with the version switch, so for a
moment the old code uses the new database, and if the deploy fails the old
code stays live on the migrated database. In practice:

1. **Expand:** add a table, an optional column (or one with a `default`), an
   index or a function. Nothing the current code uses may disappear or change
   name or type.
2. **Use:** in a following PR, the code starts reading and writing the new
   thing.
3. **Contract:** only after no live version uses the old thing, another
   migration removes what is left, with a backup plan in the PR (rule 9).

Renaming a column, changing a type or adding `not null` without a `default` to
a table with data always takes two or three PRs, never one.

**The production database owner is not a superuser.** On Neon, migrations run
as `neondb_owner` (creates roles and databases and bypasses RLS, but is not a
superuser). CI migrates as `obramed_dono`, an owner just like it. So, in a
migration:

- Do not store a custom parameter (`app.*`) in `create function ... set` or in
  `alter role/database ... set`: Postgres refuses it ("permission denied to
  set parameter"). Inside the function, use `set_config(..., true)` and give
  back the caller's value before returning (see 0007).
- No `alter system`, untrusted extension or role with `superuser`.

## Security rules (non-negotiable)

1. **Every read or write of company data goes through
   `data().forCompany(context, ...)`.** The company comes from the session
   (`requireSession()`), never from the form, the URL or the request body.
2. **Every new table with company data** has `company_id uuid not null
default current_company_id() references companies(id)`, `enable` and `force row
level security`, a policy with `using` and `with check`, the `grant`s for
   `obramed_app` and an isolation test. The test "every table with
   company_id has RLS" stops anyone who forgets.
3. **Only parameterized SQL.** Kysely or Kysely's `` sql`...` `` template.
   Never concatenate user text into SQL. RLS does not protect against SQL
   injection.
4. **Every input is validated with zod** before any use.
5. **Every protected page and action calls `requireSession()`** close to where
   it reads the data, not only in the layout.
6. **Secrets only in environment variables.** No password, key or token in
   the code, tests, commits or logs. `.env.example` only with fake values.
7. **No real customer data** in tests, issues, PRs or screenshots.
8. **Logs without personal data**: no email, CPF, password, token or diary
   content.
9. **Forward-only migrations.** To change something, create a new
   `NNNN_description.sql`. A change that drops a column or data needs a
   backup plan in the PR.
10. **A new dependency** needs a reason in the PR: is it maintained, is it
    popular, and can't we do it with what we already have?

## Architecture by interfaces

App code depends on interfaces, not on the database. That lets us change the
database later without rewriting features.

- `src/app` and `src/auth` use only `src/domain` (types and interfaces) and
  `data()` from `@/infra/data`. ESLint blocks `pg`, `kysely` and the
  adapters outside `src/infra`, `scripts` and `tests`.
- A new feature that needs data: add the method to the interface in
  `src/domain/repositories.ts`, implement it in the Postgres adapter (with a
  `company_id` filter on top of RLS) and in the in-memory adapter, and cover
  it in the contract test.
- SQL exists only in `src/infra/postgres` and `db/migrations`.

Moving from Neon to Postgres on a VPS changes no code: swap the
`DATABASE_URL` and copy the data with `pg_dump`. The interfaces protect a
change of database engine; in that case, remember that RLS belongs to Postgres
and the company filter in the adapter becomes the only protection. Details in
[docs/architecture.md](docs/architecture.md).

## Conventions

Full list, with the glossary and examples, in
[CONTRIBUTING.md](CONTRIBUTING.md).

- [Conventional Commits](https://www.conventionalcommits.org) in English:
  `feat: record an expense`, `fix: diary total`, `chore: update next`.
- One branch per issue, from `preview`: `feat/12-record-expense`,
  `fix/30-diary-total`. Hotfixes: `hotfix/31-login-loop`, from `main`.
- Small PRs with the template filled in. New tests for what changed.
- Mobile first: start from the phone layout; buttons at least 48 px.

## How the team works

1. The **PO** (channel app-gestão-de-obras) talks with Héber and opens the
   GitHub issues, with the feature, bug or security templates.
2. The **developer** takes feature issues; the **bug fixer**, bug issues.
   Each one opens a PR linked to the issue.
3. **CI** runs lint, types, isolation tests, backup and restore, dependency
   audit and secret scanning.
4. The **architect** reviews every PR, focusing on security, the database,
   isolation between companies and the risk of data loss. They point out the
   problem and hand it back to the PR author; they do not write the feature.
5. **Release flow (Héber's decision on 22/12/2026, #149).**
   - Branch from `preview` and open the PR against `preview`. When its CI is
     green, `.github/workflows/auto-merge.yml` squash-merges it with no
     approval, deletes the branch and runs the migrations on the test
     database. Vercel publishes `obramed-preview.vercel.app`.
   - The QA tests the preview. When Héber approves, a **release PR**
     `preview` -> `main` titled `Release vX.Y.Z` (SemVer) is opened. Only
     Héber merges it, with a merge commit. `.github/workflows/release.yml`
     then creates the tag and the GitHub Release, the production migration
     runs and Vercel publishes `main`.
   - **Hotfix:** branch `hotfix/<number>-<name>` from `main`, PR to `main`
     titled `Release vX.Y.Z`, merged by Héber. Then a back-merge PR `main` ->
     `preview` (auto-merged with a merge commit).
   - The auto-merge never merges into `main`.
6. **CI and agent rules wait for Héber.** A PR that touches CI (`.github/`)
   or the agents' rules (`CLAUDE.md`, `.claude/`) gets the `needs-human-review`
   label and lands only with his merge. The same label, set by hand, holds any
   PR. Migrations, login, isolation, scripts, dependencies, `next.config` and
   `src/lib/env.ts` go to `preview` on their own, but still get the
   architect's review, and reach production only in a release Héber merges.
   Production deploys with real data and any use of real data are his
   decisions only.
7. **Red CI becomes an issue.** When the CI of a PR, of `main` or of
   `preview`, the production migration or the preview fails, `ci-failure-alert.yml`
   opens an issue labeled `ci-failed` (or comments on the existing one) and
   closes it when it passes again. A failure in the PR's code belongs to the
   PR author; a failure in CI, the auto-merge or the migration belongs to the
   architect.

No agent merges by hand, deploys to production, changes repository settings
or receives production keys.

**Auto-merge limit:** the repository is private on GitHub Free, which has no
branch protection and no native auto-merge. That is why a workflow does the
merge, and a direct push to `main` or `preview` is not blocked: agents always
open a PR. The architect's review may come after a non-sensitive PR was merged
into `preview`; a problem found that way becomes a fix PR right away, before
the next release.

The full roles are in [.claude/agents/](.claude/agents/). The marketing agent
works in its own channel, outside the repository.

## Definition of done

- The issue's acceptance criteria are met.
- CI is green.
- The security rules above are followed.
- Docs are updated when a decision changed.
- Reviewed by the architect. With the `needs-human-review` label, approved and
  merged by Héber.
