# Deploy: Vercel + Neon

Este é o passo a passo para colocar o OBRAMED no ar e testar no celular. Cada
conta, projeto, banco e deploy é decisão do Héber.

A escolha de hospedagem está em [architecture.md](architecture.md). Resumo: Vercel
para o app e Neon para o banco agora, e uma VPS com Postgres no futuro. Como o
código depende de interfaces (`src/domain`), sair do Neon para a VPS é trocar a
`DATABASE_URL` e levar os dados com `pg_dump`.

## Antes de começar

- **Termos e preços:** confira os planos de cada serviço antes de criar a conta.
  O plano grátis da Vercel (Hobby) é para uso pessoal e não comercial, segundo
  os termos dela: serve para testar, mas vender o OBRAMED pede outro plano ou a
  VPS. Nada aqui pressupõe plano pago.
- **Região:** crie o banco em São Paulo (AWS `sa-east-1`) e use a região de
  funções da Vercel em São Paulo (`gru1`). App e banco longe um do outro deixam
  cada tela mais lenta.
- **Versão:** o banco criado pela Vercel vem no Postgres 18, a versão padrão do
  Neon, sem opção de escolher. A CI e o banco local (`docker-compose.yml`) usam
  a mesma versão, para um teste verde valer para produção.
- **Dados:** só dados de teste. Nada de dados reais de clientes até a política
  de backup de produção ser decidida (ela está adiada).

## Por que duas URLs de banco

| Variável                 | Login                          | Host do Neon           | Onde fica                             |
| ------------------------ | ------------------------------ | ---------------------- | ------------------------------------- |
| `DATABASE_URL`           | `obramed_app_user`             | pooler (`-pooler`)     | Vercel e segredo do GitHub            |
| `MIGRATION_DATABASE_URL` | dono do banco (`neondb_owner`) | direto (sem `-pooler`) | só segredo do GitHub (ou sua máquina) |

- A **app** usa um login sem poder: não é dono das tabelas e não tem BYPASSRLS,
  então o RLS vale para ela. Se esse login vazar, ele só vê o que o RLS deixa.
- O **pooler** do Neon é um PgBouncer em modo transação: aguenta muitas funções
  da Vercel abrindo conexão ao mesmo tempo. O app funciona nele porque o
  contexto da empresa é gravado com `set_config(..., true)`, que vale só dentro
  da transação.
- A **migração** usa o host direto porque segura uma trava de sessão
  (`pg_advisory_lock`) para dois deploys não migrarem juntos, e trava de sessão
  não funciona em modo transação.
- O login dono das tabelas **nunca** vai para a Vercel: com ele, o RLS não
  protege nada.

Use `?sslmode=verify-full` no fim das duas URLs, para a conexão ser cifrada e o
certificado do Neon conferido. Se a URL copiada do painel trouxer outros
parâmetros e a conexão falhar, deixe só esse.

## Passo a passo

### 1. Banco no Neon, criado pela Vercel

A conta do Neon é gerenciada pela Vercel, então o banco nasce no painel da
Vercel. Um projeto criado direto em neon.com não aparece para ela.

1. Na Vercel, abra **Storage > Create Database > Neon** e escolha a região São
   Paulo. O Neon cria o banco `neondb` e o login dono, `neondb_owner`.
2. Se a Vercel ligar o banco a um projeto, ela cria sozinha as variáveis
   `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `PG*` e `POSTGRES_*`, todas com o
   login dono do banco. Com esse login o RLS não vale e uma empresa veria as
   obras das outras. Por isso, em **Storage >** o banco **> Projects**, abra o
   menu **⋮** do projeto e escolha **Remove Project Connection**: o banco
   continua, só as variáveis saem. A `DATABASE_URL` certa entra à mão no passo 3.
3. Clique em **Open in Neon** (na página do banco, em Storage). No console do
   Neon, abra o **SQL Editor** e crie o login da app **por SQL**, com uma senha
   longa e aleatória, só com letras e números para não quebrar a URL (por
   exemplo, a saída de `openssl rand -hex 24`):

   ```sql
   create role obramed_app_user login password 'COLE-A-SENHA-AQUI';
   ```

   Por que por SQL: papéis criados pelo painel do Neon entram no grupo
   `neon_superuser`, que tem BYPASSRLS. Um login assim ignoraria o isolamento
   entre empresas.

4. Copie as duas URLs do console do Neon (**Connect**): a direta com
   `neondb_owner` (pooling desligado) e a do pooler (pooling ligado), trocando o
   login e a senha por `obramed_app_user`.

### 2. Migrações

Rode da sua máquina, com as URLs só no terminal (não salve em arquivo do repo):

```bash
MIGRATION_DATABASE_URL='postgres://neondb_owner:...@ep-xxxx.sa-east-1.aws.neon.tech/neondb?sslmode=verify-full' \
DB_APP_LOGIN=obramed_app_user \
npm run db:migrate

DATABASE_URL='postgres://obramed_app_user:...@ep-xxxx-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=verify-full' \
npm run db:check
```

O `db:migrate` cria as tabelas e dá o papel `obramed_app` ao login da app. O
`db:check` falha se o login da app for superusuário, tiver BYPASSRLS, for
dono das tabelas ou enxergar obras sem empresa no contexto. **Não faça o deploy
se ele falhar.**

Depois da primeira vez, você não precisa mais rodar isso à mão: o passo 5
liga a migração automática a cada merge na main.

### 3. App na Vercel

1. Crie o projeto na Vercel importando o repositório `heber364/obramed`. O
   framework (Next.js) é detectado sozinho. A versão do Node vem do
   `package.json`.
2. Em **Settings > Functions**, escolha a região `gru1` (São Paulo).
3. Em **Settings > Environment Variables**, confira que não sobrou nenhuma
   variável da integração (passo 1.2) e crie, para o ambiente **Production**:
   - `DATABASE_URL`: a URL do pooler com `obramed_app_user`, marcada como
     _Sensitive_.
   - `DB_POOL_MAX`: `5`.
4. Para o ambiente **Preview**, não use o banco de produção. O banco de teste
   da branch `preview` está no passo 7. Os outros deploys de PR ficam sem
   `DATABASE_URL`: abrem a tela, mas qualquer acesso ao banco falha, que é
   melhor do que um PR mexer em dados.
5. Faça o deploy da `main`.

### 4. Testar no celular

1. Abra no celular o endereço de produção que a Vercel mostrar.
2. Crie uma conta de teste e uma obra.
3. Instale na tela inicial: no Android (Chrome), menu > **Instalar app**; no
   iPhone (Safari), compartilhar > **Adicionar à Tela de Início**.
4. Para conferir o isolamento de verdade, crie uma segunda conta (outra empresa)
   e confira que ela não vê a obra da primeira.

### 5. Migração automática a cada merge

When a release with a migration lands on main, the migration runs on its own:

1. Code reaches main only through a release (or hotfix) PR, and Héber merges
   it by hand (step 8).
2. His merge is a push to main; when it changes `db/migrations/`, it fires the
   **Migrate production database** workflow.
3. O workflow aplica as migrações que faltam (`db:migrate`), confere o login da
   app (`db:check`) e marca o commit com o status `migrate-production`. Se
   falhar, o workflow `ci-failure-alert.yml` abre uma issue `ci-failed`.

Why push works: a merge made with `GITHUB_TOKEN` (the auto-merge's) does not
fire push workflows, but the auto-merge never merges into main. The test
`tests/unit/migration-on-merge.test.ts` confere que as duas regras continuam
combinando.

A Vercel publica o mesmo commit ao mesmo tempo, então a versão nova pode ir ao ar
um pouco antes de a migração terminar. Por isso toda migração precisa funcionar
com o código anterior (veja "Regras para cada deploy", abaixo).

O workflow também escuta o evento `repository_dispatch` que a Vercel manda
quando o build fica pronto. Esse evento ainda não chega; quando chegar, dá para
ligar a Deployment Check (passo 4 abaixo) e a versão nova só vai ao ar depois da
migração. Antes disso, não ligue a Deployment Check: os commits do merge
automático ficam sem o status `migrate-production` e a Vercel seguraria o deploy
deles.

Configuração, feita uma vez, nesta ordem:

1. **GitHub, ambiente `producao`** (Settings > Environments > producao):
   - segredos `MIGRATION_DATABASE_URL` (host direto, sem `-pooler`, login
     `neondb_owner`) e `DATABASE_URL` (pooler, `obramed_app_user`);
   - variável `DB_APP_LOGIN` = `obramed_app_user`;
   - em **Deployment branches and tags**, só a `main`;
   - revisor obrigatório: se você se marcar, cada deploy espera o seu ok no
     GitHub antes de migrar. Sem revisor, é automático.
2. **Merge do PR** que trouxe este workflow. O próximo merge com migração já
   dispara a migração e aplica as que estiverem faltando.
3. Confira na aba Actions que **Migrate production database** ficou verde.
4. **Vercel, Deployment Checks**, só quando o `repository_dispatch` chegar
   (Settings > Build and Deployment > Deployment Checks > Add Checks > GitHub):
   escolha `migrate-production`. A partir daí,
   nenhuma versão vai ao ar sem a migração passar. O status só aparece na lista
   depois de rodar uma vez, por isso este passo vem depois do 3.

Para rodar à mão (por exemplo, depois de trocar uma senha): aba Actions >
**Migrate production database** > _Run workflow_, na `main`.

### 6. Cobrança do Pro pelo Asaas (sandbox)

Só o sandbox do Asaas: o endereço da API é fixo no código
(`https://api-sandbox.asaas.com`) e uma chave de produção (`$aact_prod_...`)
desliga a cobrança. Nada de cobrança real até decidirmos.

1. **Chave da API.** No Asaas sandbox, gere a chave em Integrações > Chaves de
   API. Na Vercel (Settings > Environment Variables), crie `ASAAS_API_KEY` com
   a chave, marcada como **Sensitive**, no ambiente Production.
2. **Token do webhook.** Gere um texto aleatório de 32 caracteres ou mais (por
   exemplo `openssl rand -hex 32`). Crie `ASAAS_WEBHOOK_TOKEN` na Vercel com
   ele, também **Sensitive** e em Production.
3. **Webhook.** No Asaas sandbox, em Integrações > Webhooks, crie um webhook:
   - URL: `https://<domínio do app>/api/cobranca/asaas`
   - Token de autenticação: o mesmo valor de `ASAAS_WEBHOOK_TOKEN`
   - Versão da API: v3; envio sequencial; ativo; fila ligada
   - Eventos: cobranças (`PAYMENT_CREATED`, `PAYMENT_CONFIRMED`,
     `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`,
     `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED`) e assinaturas
     (`SUBSCRIPTION_CREATED`, `SUBSCRIPTION_UPDATED`,
     `SUBSCRIPTION_INACTIVATED`, `SUBSCRIPTION_DELETED`)
4. **Redeploy** de produção, para a app ler as duas variáveis.

O webhook responde 401 sem tocar no banco quando o token não confere, 503
quando a cobrança não está ligada ou o Asaas não respondeu (o Asaas manda de
novo), e 200 nos outros casos. Ele nunca confia no corpo do aviso: lê a
cobrança ou a assinatura na API do Asaas e só então muda o plano, uma vez só
por evento.

### 7. Ambiente de teste (preview)

O QA testa em `https://obramed-preview.vercel.app`, que a Vercel publica a
partir da branch `preview`. Esse ambiente tem banco, fotos e segredos próprios:
um teste nunca toca a produção.

**Por que um banco fixo criado à mão, e não a integração do Neon:** a
integração cria um banco por deploy de PR, copiado da produção, e entrega à app
o login dono do banco, que ignora o RLS. Com ele, um bug que mistura empresas
passaria no teste. O banco fixo usa o mesmo login sem poder da produção.

**Rule (#149):** every PR lands on `preview` first, and its migrations run on
the test database. A migration reaches production only in a release that the
QA tested and Héber approved. A bad migration breaks the test database, not
production.

Configuração, feita uma vez:

1. **Neon** (Vercel > Storage > o banco > Open in Neon):
   1. Branches > **Create branch**: nome `preview`, a partir da `main`, com os
      dados atuais. Só pode ser assim enquanto a produção tiver apenas dados de
      teste. Depois do primeiro cliente real, **nunca** crie outra branch a
      partir da `main` nem use **Reset from parent** na `preview`: isso
      copiaria dados reais e as senhas de produção.
   2. A branch nasce com as **mesmas senhas** da produção. Troque as duas,
      **na branch `preview`** (no Neon a senha vale por branch, a produção não
      muda): Roles > `neondb_owner` > **Reset password**; e no SQL Editor, com
      o seletor de branch em `preview`:
      `alter role obramed_app_user password 'NOVA-SENHA-SO-DO-PREVIEW';`
   3. Em **Connect**, na branch `preview`, copie a URL direta (`neondb_owner`)
      e a do pooler (`obramed_app_user`), as duas com `?sslmode=verify-full`.
   4. Anote o **endpoint de produção** (o `ep-...` do host da branch `main`).
      Ele não é segredo.
2. **Vercel** (Settings > Environment Variables): `DATABASE_URL` com a URL do
   pooler do preview, ambiente **Preview**, **só a branch `preview`**,
   _Sensitive_. Não marque todos os previews: os deploys de PR são públicos e
   não devem alcançar banco nenhum. Para as fotos, um Blob store **próprio**
   (`obramed-preview`, privado), ligado só ao ambiente Preview; nunca o token
   de produção.
3. **GitHub, ambiente `preview`** (Settings > Environments > preview):
   - in **Deployment branches and tags**, only `preview` (the workflow runs
     on the preview branch, and a PR workflow cannot open this vault);
   - segredos `PREVIEW_MIGRATION_DATABASE_URL` (direta, `neondb_owner` do
     preview) e `PREVIEW_DATABASE_URL` (pooler, `obramed_app_user` do preview);
   - variável `ENDPOINT_DE_PRODUCAO` com o endpoint do passo 1.4. A migração e a
     conferência param se a URL apontar para ele (`scripts/forbidden-database.ts`),
     e o workflow não roda sem ela.

   Os nomes começam com `PREVIEW_` de propósito: se um segredo do ambiente
   faltar, o GitHub usa um de mesmo nome do repositório, se existir. Com nome
   próprio, a falta vira erro, e nunca a URL de produção. Nenhum segredo de
   banco fica em "Repository secrets": os de produção ficam só no ambiente
   `producao`.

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
- **Failed:** `ci-failure-alert.yml` opens the issue `CI vermelha: preview`.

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

## Regras para cada deploy

1. **Migração compatível com o código anterior (expandir antes de contrair).**
   A migração e a troca de versão acontecem quase juntas, e se a publicação
   falhar o código velho fica no ar com o banco novo. Primeiro acrescente (tabela, coluna
   opcional), depois o código passa a usar, e só num PR seguinte remova o que
   sobrou. Detalhes no `CLAUDE.md`, seção Deploy.
2. **Migração aplicada nunca é editada.** Para mudar, crie um arquivo novo.
3. **Segredos só nos painéis.** Nada de URL de banco em código, commit, issue ou
   chat. Se uma senha vazar, troque-a no Neon (`alter role ... password ...`) e
   atualize a Vercel e o GitHub.

## O que fica para depois

- Política de backup de produção (adiada; os scripts estão em
  [backup-and-restore.md](backup-and-restore.md)).
- Domínio próprio.
- Monitoramento de erros.
