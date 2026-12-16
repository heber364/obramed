# Deploy: Vercel + Neon

Este é o passo a passo para colocar o OBRAMED no ar e testar no celular. Cada
conta, projeto, banco e deploy é decisão do Héber.

A escolha de hospedagem está em [arquitetura.md](arquitetura.md). Resumo: Vercel
para o app e Neon para o banco agora, e uma VPS com Postgres no futuro. Como o
código depende de interfaces (`src/dominio`), sair do Neon para a VPS é trocar a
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
npm run db:migrar

DATABASE_URL='postgres://obramed_app_user:...@ep-xxxx-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=verify-full' \
npm run db:verificar
```

O `db:migrar` cria as tabelas e dá o papel `obramed_app` ao login da app. O
`db:verificar` falha se o login da app for superusuário, tiver BYPASSRLS, for
dono das tabelas ou enxergar obras sem empresa no contexto. **Não faça o deploy
se ele falhar.**

Alternativa sem a sua máquina: o workflow **Migrar banco de produção** (aba
Actions, botão _Run workflow_) faz os dois passos. Para ele funcionar, crie no
GitHub o ambiente `producao` (Settings > Environments), com os segredos
`MIGRATION_DATABASE_URL` e `DATABASE_URL` e a variável `DB_APP_LOGIN`. Marque
você como revisor obrigatório, para cada execução esperar o seu ok.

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
4. Para o ambiente **Preview** (deploys de PR), não use o banco de produção.
   Crie um branch de banco no Neon (por exemplo, `preview`), rode os passos 1.3
   e 2 nele e use a URL dele. Enquanto não fizer isso, deixe `DATABASE_URL` vazia
   em Preview: o deploy de PR abre a tela, mas qualquer acesso ao banco falha,
   que é melhor do que um PR mexer nos dados de produção.
5. Faça o deploy da `main`.

### 4. Testar no celular

1. Abra no celular o endereço de produção que a Vercel mostrar.
2. Crie uma conta de teste e uma obra.
3. Instale na tela inicial: no Android (Chrome), menu > **Instalar app**; no
   iPhone (Safari), compartilhar > **Adicionar à Tela de Início**.
4. Para conferir o isolamento de verdade, crie uma segunda conta (outra empresa)
   e confira que ela não vê a obra da primeira.

## Regras para cada deploy

1. **Migração antes do código.** Rode as migrações e depois faça o deploy do
   código que precisa delas.
2. **Migração compatível com o código anterior.** Entre a migração e o fim do
   deploy, o código velho ainda roda. Primeiro acrescente (coluna nova, opcional),
   depois o código passa a usar, e só num deploy seguinte remova o que sobrou.
3. **Segredos só nos painéis.** Nada de URL de banco em código, commit, issue ou
   chat. Se uma senha vazar, troque-a no Neon (`alter role ... password ...`) e
   atualize a Vercel e o GitHub.

## O que fica para depois

- Política de backup de produção (adiada; os scripts estão em
  [backup-e-restauracao.md](backup-e-restauracao.md)).
- Domínio próprio.
- Monitoramento de erros.
