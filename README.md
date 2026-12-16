# OBRAMED

Gestão de obras no celular: receitas e despesas, diário de obra com link para
o dono e avanço físico em %.

## Rodar na sua máquina

Precisa de Node 22 e Docker.

```bash
cp .env.example .env        # troque as senhas de exemplo
docker compose up -d        # Postgres 18 local, com o banco obramed_teste
npm install
npm run db:migrar
npm run dev
```

Abra http://localhost:3000 e crie uma conta.

Se você já tinha subido o banco local no Postgres 16, o volume antigo não abre
no 18. Como ele só tem dados de teste, apague e recrie: `docker compose down -v`
e depois `docker compose up -d` (o `-v` apaga o banco local).

## Testes

```bash
npm run test:unit           # sem banco
npm test                    # tudo, incluindo isolamento entre empresas
```

Os testes de integração precisam de `MIGRATION_DATABASE_URL` e `DATABASE_URL`
apontando para `obramed_teste` (veja o CLAUDE.md).

## Documentação

- [CLAUDE.md](CLAUDE.md): regras do time e de segurança
- [docs/arquitetura.md](docs/arquitetura.md): decisões e o porquê
- [docs/seguranca.md](docs/seguranca.md): o que já existe e o que falta
- [docs/backup-e-restauracao.md](docs/backup-e-restauracao.md): como não perder dados
