# Deploy: Vercel + Neon

This is the step-by-step guide to put OBRAMED online and test it on a phone. Each
account, project, database and deploy is Héber's decision.

The hosting choice is in [architecture.md](architecture.md). In short: Vercel
for the app and Neon for the database now, and a VPS with Postgres in the future. Because the
code depends on interfaces (`src/domain`), moving from Neon to the VPS means changing the
`DATABASE_URL` and moving the data with `pg_dump`.

## Before you start

- **Terms and prices:** check each service's plans before creating the account.
  Vercel's free plan (Hobby) is for personal, non-commercial use, according to
  its terms: it is fine for testing, but selling OBRAMED requires another plan or the
  VPS. Nothing here assumes a paid plan.
- **Region:** create the database in São Paulo (AWS `sa-east-1`) and use Vercel's
  functions region in São Paulo (`gru1`). An app and a database far from each other make
  every screen slower.
- **Version:** the database created by Vercel comes with Postgres 18, Neon's default
  version, with no option to choose. The CI and the local database (`docker-compose.yml`) use
  the same version, so a green test is valid for production.
- **Data:** test data only. No real customer data until the production
  backup policy is decided (it is postponed).

## Why two database URLs

| Variable                 | Login                           | Neon host             | Where it lives                       |
| ------------------------ | ------------------------------- | --------------------- | ------------------------------------ |
| `DATABASE_URL`           | `obramed_app_user`              | pooler (`-pooler`)    | Vercel and GitHub secret             |
| `MIGRATION_DATABASE_URL` | database owner (`neondb_owner`) | direct (no `-pooler`) | GitHub secret only (or your machine) |

- The **app** uses a login with no special powers: it does not own the tables and has no BYPASSRLS,
  so RLS applies to it. If this login leaks, it only sees what RLS allows.
- Neon's **pooler** is a PgBouncer in transaction mode: it handles many Vercel functions
  opening connections at the same time. The app works on it because the
  company context is written with `set_config(..., true)`, which only lasts inside the
  transaction.
- The **migration** uses the direct host because it holds a session lock
  (`pg_advisory_lock`) so two deploys do not migrate together, and a session lock
  does not work in transaction mode.
- The login that owns the tables **never** goes to Vercel: with it, RLS protects
  nothing.

Use `?sslmode=verify-full` at the end of both URLs, so the connection is encrypted and
Neon's certificate is checked. If the URL copied from the dashboard comes with other
parameters and the connection fails, keep only this one.

## Step by step

### 1. Database on Neon, created through Vercel

The Neon account is managed by Vercel, so the database is created in the Vercel
dashboard. A project created directly on neon.com does not show up there.

1. In Vercel, open **Storage > Create Database > Neon** and choose the São
   Paulo region. Neon creates the `neondb` database and the owner login, `neondb_owner`.
2. If Vercel connects the database to a project, it creates the variables
   `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `PG*` and `POSTGRES_*` on its own, all with the
   database owner login. With that login RLS does not apply and one company would see the
   projects of the others. So, in **Storage >** the database **> Projects**, open the
   **⋮** menu of the project and choose **Remove Project Connection**: the database
   stays, only the variables go away. The right `DATABASE_URL` is entered by hand in step 3.
3. Click **Open in Neon** (on the database page, in Storage). In the Neon
   console, open the **SQL Editor** and create the app login **with SQL**, with a long,
   random password, using only letters and numbers so it does not break the URL (for
   example, the output of `openssl rand -hex 24`):

   ```sql
   create role obramed_app_user login password 'PASTE-THE-PASSWORD-HERE';
   ```

   Why with SQL: roles created through the Neon dashboard join the
   `neon_superuser` group, which has BYPASSRLS. A login like that would ignore the isolation
   between companies.

4. Copy both URLs from the Neon console (**Connect**): the direct one with
   `neondb_owner` (pooling off) and the pooler one (pooling on), replacing the
   login and password with `obramed_app_user`.

### 2. Migrations

Run from your machine, with the URLs only in the terminal (do not save them in a repo file):

```bash
MIGRATION_DATABASE_URL='postgres://neondb_owner:...@ep-xxxx.sa-east-1.aws.neon.tech/neondb?sslmode=verify-full' \
DB_APP_LOGIN=obramed_app_user \
npm run db:migrate

DATABASE_URL='postgres://obramed_app_user:...@ep-xxxx-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=verify-full' \
npm run db:check
```

`db:migrate` creates the tables and gives the `obramed_app` role to the app login. `db:check`
fails if the app login is a superuser, has BYPASSRLS, owns the
tables or sees projects without a company in the context. **Do not deploy
if it fails.**

After the first time, you no longer need to run this by hand: step 5
turns on the automatic migration on every merge to main.

### 3. App on Vercel

1. Create the project on Vercel by importing the `heber364/obramed` repository. The
   framework (Next.js) is detected automatically. The Node version comes from
   `package.json`.
2. In **Settings > Functions**, choose the `gru1` region (São Paulo).
3. In **Settings > Environment Variables**, check that no variable from the
   integration is left over (step 1.2) and create, for the **Production** environment:
   - `DATABASE_URL`: the pooler URL with `obramed_app_user`, marked as
     _Sensitive_.
   - `DB_POOL_MAX`: `5`.
4. For the **Preview** environment, do not use the production database. The test database
   of the `preview` branch is in step 7. Other PR deploys are left without
   `DATABASE_URL`: they open the screen, but any database access fails, which is
   better than a PR touching data.
5. Deploy `main`.

### 4. Testing on a phone

1. On the phone, open the production address that Vercel shows.
2. Create a test account and a project.
3. Install it on the home screen: on Android (Chrome), menu > **"Instalar app"**; on
   iPhone (Safari), share > **"Adicionar à Tela de Início"**.
4. To really check the isolation, create a second account (another company)
   and confirm it does not see the first one's project.

### 5. Automatic migration on every merge

When a release with a migration lands on main, the migration runs on its own:

1. Code reaches main only through a release (or hotfix) PR, and Héber merges
   it by hand (step 8).
2. His merge is a push to main; when it changes `db/migrations/`, it fires the
   **Migrate production database** workflow.
3. The workflow applies the missing migrations (`db:migrate`), checks the app
   login (`db:check`) and marks the commit with the `migrate-production` status. If it
   fails, the `ci-failure-alert.yml` workflow opens a `ci-failed` issue.

Why push works: a merge made with `GITHUB_TOKEN` (the auto-merge's) does not
fire push workflows, but the auto-merge never merges into main. The test
`tests/unit/migration-on-merge.test.ts` checks that the two rules still
match.

Vercel publishes the same commit at the same time, so the new version may go live
a little before the migration finishes. That is why every migration must work
with the previous code (see "Rules for each deploy", below).

The workflow also listens to the `repository_dispatch` event that Vercel sends
when the build is ready. That event does not arrive yet; when it does, you can
turn on the Deployment Check (step 4 below) and the new version will only go live after the
migration. Before that, do not turn on the Deployment Check: the auto-merge
commits are left without the `migrate-production` status and Vercel would hold their
deploy.

Setup, done once, in this order:

1. **GitHub, `producao` environment** (Settings > Environments > producao):
   - secrets `MIGRATION_DATABASE_URL` (direct host, no `-pooler`, login
     `neondb_owner`) and `DATABASE_URL` (pooler, `obramed_app_user`);
   - variable `DB_APP_LOGIN` = `obramed_app_user`;
   - under **Deployment branches and tags**, only `main`;
   - required reviewer: if you add yourself, each deploy waits for your OK on
     GitHub before migrating. Without a reviewer, it is automatic.
2. **Merge the PR** that brought this workflow. The next merge with a migration already
   fires the migration and applies the ones that are missing.
3. Check in the Actions tab that **Migrate production database** went green.
4. **Vercel, Deployment Checks**, only when `repository_dispatch` arrives
   (Settings > Build and Deployment > Deployment Checks > Add Checks > GitHub):
   choose `migrate-production`. From then on,
   no version goes live without the migration passing. The status only appears in the list
   after running once, which is why this step comes after step 3.

To run it by hand (for example, after changing a password): Actions tab >
**Migrate production database** > _Run workflow_, on `main`.

### 6. Pro billing through Asaas (sandbox)

Asaas sandbox only: the API address is fixed in the code
(`https://api-sandbox.asaas.com`) and a production key (`$aact_prod_...`)
turns billing off. No real billing until we decide.

1. **API key.** In the Asaas sandbox, generate the key under "Integrações > Chaves de
   API". In Vercel (Settings > Environment Variables), create `ASAAS_API_KEY` with
   the key, marked as **Sensitive**, in the Production environment.
2. **Webhook token.** Generate a random text of 32 characters or more (for
   example `openssl rand -hex 32`). Create `ASAAS_WEBHOOK_TOKEN` on Vercel with
   it, also **Sensitive** and in Production.
3. **Webhook.** In the Asaas sandbox, under "Integrações > Webhooks", create a webhook:
   - URL: `https://<app domain>/api/cobranca/asaas`
   - Authentication token: the same value as `ASAAS_WEBHOOK_TOKEN`
   - API version: v3; sequential delivery; active; queue on
   - Events: payments (`PAYMENT_CREATED`, `PAYMENT_CONFIRMED`,
     `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`,
     `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED`) and subscriptions
     (`SUBSCRIPTION_CREATED`, `SUBSCRIPTION_UPDATED`,
     `SUBSCRIPTION_INACTIVATED`, `SUBSCRIPTION_DELETED`)
4. **Redeploy** production, so the app reads the two variables.

The webhook answers 401 without touching the database when the token does not match, 503
when billing is not turned on or Asaas did not answer (Asaas sends it
again), and 200 in other cases. It never trusts the body of the notice: it reads the
charge or the subscription from the Asaas API and only then changes the plan, once
per event.

### 7. Test environment (preview)

The QA tests at `https://obramed-preview.vercel.app`, which Vercel publishes
from the `preview` branch. This environment has its own database, photos and secrets:
a test never touches production.

**Why a fixed database created by hand, and not the Neon integration:** the
integration creates one database per PR deploy, copied from production, and gives the app
the database owner login, which ignores RLS. With it, a bug that mixes companies
would pass the test. The fixed database uses the same login without special powers as production.

**Rule (#149):** every PR lands on `preview` first, and its migrations run on
the test database. A migration reaches production only in a release that the
QA tested and Héber approved. A bad migration breaks the test database, not
production.

Setup, done once:

1. **Neon** (Vercel > Storage > the database > Open in Neon):
   1. Branches > **Create branch**: name `preview`, from `main`, with the current
      data. It can only be like this while production has only test data. After the
      first real customer, **never** create another branch from `main` or use
      **Reset from parent** on `preview`: that would copy real data and the production
      passwords.
   2. The branch is born with the **same passwords** as production. Change both,
      **on the `preview` branch** (in Neon the password is per branch, production does not
      change): Roles > `neondb_owner` > **Reset password**; and in the SQL Editor, with
      the branch selector on `preview`:
      `alter role obramed_app_user password 'NEW-PREVIEW-ONLY-PASSWORD';`
   3. In **Connect**, on the `preview` branch, copy the direct URL (`neondb_owner`)
      and the pooler one (`obramed_app_user`), both with `?sslmode=verify-full`.
   4. Note the **production endpoint** (the `ep-...` in the host of the `main` branch).
      It is not a secret.
2. **Vercel** (Settings > Environment Variables): `DATABASE_URL` with the
   preview pooler URL, **Preview** environment, **only the `preview` branch**,
   _Sensitive_. Do not mark all previews: PR deploys are public and
   must not reach any database. For photos, a **separate** Blob store
   (`obramed-preview`, private), connected only to the Preview environment; never the
   production token.
3. **GitHub, `preview` environment** (Settings > Environments > preview):
   - in **Deployment branches and tags**, only `preview` (the workflow runs
     on the preview branch, and a PR workflow cannot open this vault);
   - secrets `PREVIEW_MIGRATION_DATABASE_URL` (direct, the preview's `neondb_owner`)
     and `PREVIEW_DATABASE_URL` (pooler, the preview's `obramed_app_user`);
   - variable `ENDPOINT_DE_PRODUCAO` with the endpoint from step 1.4. The migration and
     the check stop if the URL points to it (`scripts/forbidden-database.ts`),
     and the workflow does not run without it.

   The names start with `PREVIEW_` on purpose: if one of the environment's secrets
   is missing, GitHub uses a repository secret of the same name, if there is one. With its
   own name, the absence becomes an error, and never the production URL. No database secret
   is kept in "Repository secrets": the production ones live only in the
   `producao` environment.

4. Actions tab > **Preview (test database)** > _Run workflow_, on the
   `preview` branch: migrates and checks the test database. It must be green.

Day to day (workflow `.github/workflows/preview.yml`):

- **PR merged into `preview`:** the auto-merge dispatches the workflow, and
  the pending migrations run on the test database. A push to `preview` by a
  person also fires it.
- **A migration changed after it ran on the preview:** the test database
  already has the old version. As in production, an applied migration is
  never edited: the change is a new migration.
- **A migration that should not ship:** undo it with a new migration on
  `preview`, written with `if exists`, before the next release.
- **Failed:** `ci-failure-alert.yml` opens the issue `CI failed: preview`.

### 8. Releases (preview -> main)

1. The QA tests `obramed-preview.vercel.app` and reports the result.
2. When Héber approves, open a PR from `preview` to `main` titled
   `Release vX.Y.Z` ([SemVer](https://semver.org): X breaking change, Y new
   feature, Z fix only). The **Release title** check stays red while the
   title is wrong or the tag already exists.
3. Héber merges it with **Create a merge commit** (not squash), so both
   branches keep the same history.
4. `.github/workflows/release.yml` creates the tag `vX.Y.Z` and a GitHub
   Release with notes generated from the merged PRs. Vercel publishes `main`
   and **Migrate production database** runs the new migrations.

**Hotfix** (a bug hurting production that cannot wait for the next release):
branch `hotfix/<number>-<name>` from `main`, PR to `main` titled
`Release vX.Y.Z` (bump Z), merged by Héber. Then open a PR from `main` to
`preview`: the auto-merge merges it with a merge commit and never deletes
`main`.

One-time GitHub settings for this flow (Héber):

- Settings > Environments > `preview` > Deployment branches: only `preview`.
- Settings > General > Default branch: `preview`. New PRs then target it,
  `Closes #N` closes the issue when the PR lands on `preview`, and the
  auto-merge workflow runs from `preview`.

## Rules for each deploy

1. **Migration compatible with the previous code (expand before contracting).**
   The migration and the version switch happen almost together, and if the publish
   fails the old code stays live with the new database. First add (table, optional
   column), then the code starts using it, and only in a following PR remove what
   is left over. Details in `CLAUDE.md`, Deploy section.
2. **An applied migration is never edited.** To change it, create a new file.
3. **Secrets only in the dashboards.** No database URL in code, commits, issues or
   chat. If a password leaks, change it in Neon (`alter role ... password ...`) and
   update Vercel and GitHub.

## What is left for later

- Production backup policy (postponed; the scripts are in
  [backup-and-restore.md](backup-and-restore.md)).
- Custom domain.
- Error monitoring.
