# OBRAMED architecture

This document explains the decisions behind the base and why each one was made. When a decision
changes, update it here in the same PR.

## Stack

| Piece           | Choice                                                           | Why                                                                                                                                        |
| --------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| App             | Next.js (App Router) with strict TypeScript                      | Front and back end in one project, Server Actions with built-in CSRF protection, a single deploy.                                          |
| Database        | Postgres 18                                                      | Native Row Level Security, transactions, maturity.                                                                                         |
| Database access | Kysely + `pg`                                                    | Typed SQL that does not hide the SQL. You can see exactly what goes to the database, which helps security reviews.                         |
| Migrations      | `.sql` files in `db/migrations`, applied by `scripts/migrate.ts` | RLS, policies and permissions are plain SQL. An ORM generator would hide exactly the most important part.                                  |
| Login           | Own session: Argon2id + random token in an `httpOnly` cookie     | Little code, no third party for the most sensitive part, and every line is explainable. Follows the OWASP guide and the "Copenhagen Book". |
| Validation      | zod                                                              | One schema per input; the same type serves TypeScript.                                                                                     |
| Tests           | Vitest, with a real Postgres in the isolation tests              | Isolation between companies is only proven against the real database, with the same login as the application.                              |
| PWA             | Next manifest (`src/app/manifest.ts`)                            | Installs on the phone's home screen. A service worker is left for later (see below).                                                       |
| CI              | GitHub Actions                                                   | Already where the code is; free for the MVP volume.                                                                                        |
| Hosting         | Vercel (app) and Neon (Postgres), for now                        | Héber's decision (16/12/2026): easy to start. The future plan is a VPS. See "Changing hosting or database".                                |

## Isolation between companies (multi-tenant)

Model: **one database, one schema, a `company_id` column in every company table, and Row Level
Security (RLS) in Postgres**.

Why not only `WHERE company_id = ?` in the code: it takes one developer (or one agent) forgetting the
filter once for one company's data to show up for another. With RLS, the database applies the filter
by itself. The code can still filter, but does not depend on it.

Why not one database or schema per company: with dozens or hundreds of small customers, that multiplies
migrations, backups and connections. RLS gives the same logical isolation with a single operation.

How it works, step by step:

1. The application connects with a login that has the `obramed_app` role. That role **does not own the
   tables, is not a superuser and has no BYPASSRLS**. That is why the policies apply to it.
2. Every request uses `data().forCompany(context, fn)`. In the Postgres adapter, this becomes
   `withCompany()` (`src/infra/postgres/context.ts`), which opens a transaction and runs
   `set_config('app.company_id', ..., true)`. The `true` means "only in this transaction": when it
   ends, the connection goes back to the pool clean.
3. The policies compare `company_id` with `current_company_id()`. With no company set,
   `current_company_id()` is `NULL` and no row passes. The default is to deny.
4. `WITH CHECK` prevents writing or moving a row to another company.
5. `FORCE ROW LEVEL SECURITY` makes the rule apply even to the table owner.
6. A test (`tests/integration/isolation.test.ts`) looks for every table with `company_id` that has no
   forced RLS and fails. This way the next table created without a policy is stopped in CI.

A limit that must be clear: RLS protects against **forgetting the filter**. It does not protect against
**SQL injection**, because whoever injects SQL can call `set_config` and switch company. That is why the
other rule is just as mandatory: only parameterized queries (Kysely or `sql` with a template), never SQL
built by concatenating text.

Global tables, outside the per-company RLS: `users`, `sessions` and `login_attempts`. They are read before
the company is known (at login). Only the code in `src/auth` touches them. `members` has an extra policy
(`members_read`): the signed-in user sees their own memberships to choose the company.

## Login and session

- Password with Argon2id (19 MiB, 2 iterations), the minimum recommended by OWASP.
- Password of 10 to 128 characters, no symbol rule: length protects more (NIST 800-63B).
- The session token has 256 random bits. The database stores only its SHA-256.
- `httpOnly` cookie, `secure` in production, `sameSite=lax`.
- The same error message for a missing email and a wrong password, and the same response time (we check
  against a dummy hash).
- Limit of 5 attempts per email and 30 per IP every 15 minutes.
- A new token on every login (prevents session fixation).
- Removing someone from a company deletes their sessions in it (cascading foreign key).

## PWA and offline use

In this base the app is installable but does not work offline. Offline caching of construction data
requires deciding what stays on the device after logout and how to sync entries made without internet.
That deserves its own issue, with the architect, before any service worker.

### Screens remembered for 30 seconds (issue 130)

`next.config.ts` turns on `experimental.staleTimes.dynamic = 30`: the Next router keeps in the memory of
the open app the screens visited in the last 30 seconds, and going back to a tab is instant. Nothing goes
to the device (no `localStorage`, `sessionStorage` or IndexedDB; a test blocks it). What the person saves
shows up right away, because the actions call `revalidatePath`; what someone else in the company records
can take up to 30 seconds. Signing out is a Server Action that deletes the cookie, and that clears this
memory. The end-to-end test `tests/e2e/account-switch.spec.ts` (Playwright, the "End-to-end in the
browser" job in CI) signs in with one company, signs out, signs in with another and checks that nothing
from the first shows up, not even through the browser's back button.

## Architecture by interfaces (ports and adapters)

Héber's decision (16/12/2026): the code depends on interfaces, so that changing the database in the
future is easy.

```
src/domain/         entities and interfaces (ports). Imports nothing from the database.
src/infra/postgres/ Postgres adapter with Kysely: the only place with app SQL
src/infra/memory/   in-memory adapter, for tests and as proof of the interface
src/infra/data.ts   chooses the adapter (composition root)
src/app, src/auth   use only the interfaces, through data()
```

How this is held up:

- **ESLint blocks** `pg`, `kysely` and the adapters outside `src/infra`, `scripts` and `tests`. A feature
  that tries to query the database directly does not pass CI.
- **Contract tests** (`tests/contract/data.contract.ts`) describe what every implementation must do,
  including isolation between companies. Today they run against Postgres and against the in-memory
  adapter. A new adapter only enters if it passes them.
- **Every new feature** adds methods to the interfaces in `src/domain/repositories.ts`, implements them in
  the Postgres adapter and in the in-memory one, and covers them in the contract.

The reason, for learning: the feature says _what_ it needs ("list the company's projects"), and the
adapter decides _how_ ("SELECT with RLS in Postgres"). That way the business rule does not change when
the technology changes, and the rule can be tested with no database at all. The cost is a bit more code
per feature (interface + implementation); for a SaaS that already plans to change infrastructure, it pays
off.

## Changing hosting or database

There are two different changes, and only one of them needs the interfaces.

**Neon to Postgres on a VPS (the current plan).** It is the same database engine, so no code changes:

1. On the VPS, install Postgres 18 or newer, create the application login with SQL and run
   `npm run db:migrate`.
2. Copy the data with `pg_dump` from Neon and `pg_restore` on the VPS (`scripts/backup.sh` and
   `scripts/restore.sh`).
3. Change the `DATABASE_URL` (and the `MIGRATION_DATABASE_URL`).

Moving the app from Vercel to the VPS does not change code either: it is a `next build` and `next start`
behind an nginx with HTTPS. Only check the IP header of the login limit: nginx must set `x-real-ip` to
`$remote_addr` (`src/auth/ip.ts`).

**Postgres to another database engine.** Here the interfaces protect you: write a new adapter in
`src/infra/<database>/` that passes the contract tests, and change the line in `src/infra/data.ts`.
Login, projects and screens do not change.

A point of attention: **RLS is a Postgres feature.** A database without RLS loses the first layer of
isolation, and the company filter in the adapter becomes the only one. That is why the Postgres adapter
already filters by `company_id` in every query, in addition to RLS, and the contract tests demand
isolation from any adapter. Even so, moving to a database without RLS should go through a dedicated
security review.

## Neon and Vercel: care points

The step by step is in [deploy.md](deploy.md); here is the why.

- **Application login created with SQL**, not through the Neon dashboard:
  `create role obramed_app_user login password '...'`. After migrating, check that it does not have
  BYPASSRLS (`select rolbypassrls from pg_roles where rolname = 'obramed_app_user'` must return `false`).
  `npm run db:check` checks this, including what the login inherits from other roles.
- **Connection through the Neon pooler** (the address with `-pooler`), because each Vercel function opens
  connections. Our company context uses `set_config(..., true)`, which only lasts inside the transaction,
  and that is why it works with transaction pooling. A per-session setting (`SET` without `LOCAL`) would
  leak between clients in that mode.
- **Migrations with the owner login** (`MIGRATION_DATABASE_URL`), through the direct address, without the
  pooler.
- **Environment variables** live in the Vercel dashboard, separated by environment (production and
  preview). Preview never points to the production database.

## What has not been chosen yet

- Sending email (account confirmation and password recovery).
- Backup policy in production: postponed by Héber on 16/12/2026. See `docs/backup-and-restore.md`.
