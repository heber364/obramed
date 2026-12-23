# OBRAMED

Construction management on your phone: income and expenses, a site diary with
a link for the owner, and physical progress in %.

## Run it on your machine

You need Node 22 and Docker.

```bash
cp .env.example .env        # change the sample passwords
docker compose up -d        # local Postgres 18, with the obramed_teste database
npm install
npm run db:migrar
npm run dev
```

Open http://localhost:3000 and create an account.

If you had already started the local database on Postgres 16, the old volume
does not open on 18. Since it only has test data, delete and recreate it:
`docker compose down -v` and then `docker compose up -d` (`-v` deletes the
local database).

## Tests

```bash
npm run test:unit           # no database
npm test                    # everything, including isolation between companies
```

Integration tests need `MIGRATION_DATABASE_URL` and `DATABASE_URL` pointing
at `obramed_teste` (see CLAUDE.md).

## Docs

- [CLAUDE.md](CLAUDE.md): team and security rules
- [CONTRIBUTING.md](CONTRIBUTING.md): language, glossary, commits, branches and releases
- [docs/arquitetura.md](docs/arquitetura.md): decisions and the reasons behind them
- [docs/seguranca.md](docs/seguranca.md): what exists and what is missing
- [docs/backup-e-restauracao.md](docs/backup-e-restauracao.md): how not to lose data
