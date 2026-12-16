# Deploy: Vercel + Neon

Este é o passo a passo para colocar o OBRAMED no ar e testar no celular. Nada
aqui foi criado ainda: cada conta, projeto, banco e deploy é decisão do Héber.

A escolha de hospedagem está em [arquitetura.md](arquitetura.md). Resumo: Vercel
para o app e Neon para o banco agora, e uma VPS com Postgres no futuro. Como o
código depende de interfaces (`src/dominio`), sair do Neon para a VPS é trocar a
`DATABASE_URL` e levar os dados com `pg_dump`.

## Antes de começar

- **Termos e preços:** confira os planos de cada serviço antes de criar a conta.
  O plano grátis da Vercel (Hobby) é para uso pessoal e não comercial, segundo
  os termos dela: serve para testar, mas vender o OBRAMED pede outro plano ou a
  VPS. Nada aqui pressupõe plano pago.
- **Região:** crie o banco no Neon em São Paulo (AWS `sa-east-1`) e use a região
  de funções da Vercel em São Paulo (`gru1`). App e banco longe um do outro
  deixam cada tela mais lenta.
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

### 1. Banco no Neon

1. Crie o projeto no Neon, região São Paulo. O painel cria o banco `neondb` e o
   login dono, `neondb_owner`.
2. Abra o **SQL Editor** do Neon e crie o login da app **por SQL**, com uma
   senha longa e aleatória (por exemplo, a saída de `openssl rand -base64 32`):

   ```sql
   create role obramed_app_user login password 'COLE-A-SENHA-AQUI';
   ```

   Por que por SQL: papéis criados pelo painel do Neon entram no grupo
   `neon_superuser`, que tem BYPASSRLS. Um login assim ignoraria o isolamento
   entre empresas.

3. Copie as duas URLs do painel (**Connect**): a direta com `neondb_owner` e a
   do pooler, trocando o login e a senha por `obramed_app_user`.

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
3. Em **Settings > Environment Variables**, para o ambiente **Production**:
   - `DATABASE_URL`: a URL do pooler com `obramed_app_user`, marcada como
     _Sensitive_.
   - `DB_POOL_MAX`: `5`.
4. Para o ambiente **Preview** (deploys de PR), não use o banco de produção.
   Crie um branch de banco no Neon (por exemplo, `preview`), rode os passos 1.2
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
