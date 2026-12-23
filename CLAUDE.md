# CLAUDE.md: regras do OBRAMED

Leia este arquivo inteiro antes de mexer no código. Ele vale para pessoas e
para todos os agentes do time.

## O produto

OBRAMED é um app de gestão de obras, pensado primeiro para o celular. No MVP,
quem acompanha uma obra lança receitas e despesas, registra o diário de obra
(com link só de leitura para o dono) e vê o avanço físico em %. Cada cliente é
uma **empresa**; os dados de uma empresa nunca podem aparecer para outra.

## Stack

Next.js (App Router) com TypeScript estrito, Postgres 18 com Row Level
Security, Kysely, zod, Vitest e PWA. Hospedagem por enquanto na Vercel (app) e
no Neon (Postgres); o plano futuro é uma VPS. O porquê de cada escolha está em
[docs/arquitetura.md](docs/arquitetura.md).

## Comandos

```bash
cp .env.example .env          # e preencha as senhas locais
docker compose up -d          # Postgres local
npm install
npm run db:migrar             # aplica as migrações no banco do .env
npm run db:verificar          # confere que o login da app não ignora o RLS
npm run dev                   # http://localhost:3000
npm run lint && npm run typecheck && npm test
```

Os testes de integração precisam de um banco cujo nome contenha "teste"
(`obramed_teste`, criado pelo docker compose):

```bash
MIGRATION_DATABASE_URL=postgres://obramed_admin:...@localhost:5432/obramed_teste \
DATABASE_URL=postgres://obramed_app_user:...@localhost:5432/obramed_teste \
npm test
```

## Estrutura

```
db/migracoes/      SQL das migrações (só se cria arquivo novo, nunca se edita um aplicado)
scripts/           migrar, backup e restaurar
src/app/           páginas e Server Actions (rotas do Next)
src/app/tokens.css tokens de design: cores, fontes, espaços, raios, sombras
src/auth/          login, sessão, senha, limite de tentativas
src/dominio/       entidades e interfaces de dados (portas); nada de banco aqui
src/infra/dados.ts escolhe o adaptador de dados (hoje, Postgres)
src/infra/postgres adaptador Postgres: conexão, tipos, comEmpresa(), SQL
src/infra/memoria  adaptador em memória (testes)
tests/contrato/    testes que todo adaptador de dados precisa passar
tests/unit/        testes sem banco
tests/integracao/  testes com Postgres de verdade (isolamento entre empresas)
docs/              arquitetura, segurança, deploy, backup e restauração
.claude/agents/    papéis dos agentes do time
```

## Estilo e tokens de design

- CSS puro, sem Tailwind. Toda cor, fonte, espaçamento, raio e sombra vem de
  `var(--...)` definido em `src/app/tokens.css`. Os nomes são semânticos e em
  português (`--cor-primaria`, `--espaco-4`). Um teste falha se aparecer cor
  solta fora de `tokens.css` e `src/app/tema.ts`.
- O design define os valores; o código usa os nomes. Trocar a paleta é mudar
  só `tokens.css` (e as duas cores espelhadas em `tema.ts`).
- Fontes só via `next/font`, para serem servidas pelo próprio app.
- Campo e botão têm no mínimo 48 px de altura (`--alvo-de-toque`).
- Identidade visual, componentes e estados: [docs/design.md](docs/design.md).
  Classes prontas em `src/app/componentes.css`.

## Deploy

Passo a passo em [docs/deploy.md](docs/deploy.md). A migração de produção é
automática: the merge of a release PR into `main` (always done by Héber, see
"Release flow" below) that changes `db/migracoes/` dispara `.github/workflows/migrar-producao.yml`,
que roda `npm run db:migrar` (host direto, login dono) e `npm run db:verificar`
(login da app), enquanto a Vercel publica o mesmo commit. O login dono das
tabelas fica só no ambiente `producao` do GitHub e nunca vai para a Vercel.

**Migrations run on the preview first.** The test environment
(`obramed-preview.vercel.app`, branch `preview`) has its own Neon database, with
the same non-BYPASSRLS login. Every PR lands on `preview` first, and
`.github/workflows/preview.yml` runs its migrations on the test database. A
migration reaches production only in a release that the QA tested and Héber
approved. Details in [docs/deploy.md](docs/deploy.md), step 7.

**Toda migração precisa funcionar com o código anterior (expandir antes de
contrair).** A migração roda junto com a troca de versão, então por um instante
o código velho usa o banco novo, e se a publicação falhar o código velho continua
no ar com o banco já migrado. Na prática:

1. **Expandir:** acrescente tabela, coluna opcional (ou com `default`), índice
   ou função. Nada que o código atual use pode sumir ou mudar de nome ou tipo.
2. **Usar:** num PR seguinte, o código passa a ler e escrever o que é novo.
3. **Contrair:** só depois que nenhuma versão no ar usa o antigo, outra
   migração remove o que sobrou, com plano de backup no PR (regra 9).

Renomear coluna, trocar tipo ou criar `not null` sem `default` numa tabela
com dados são sempre dois ou três PRs, nunca um.

**O dono do banco em produção não é superusuário.** No Neon, quem migra é o
`neondb_owner` (cria papéis e bancos e ignora RLS, mas não é superusuário). A
CI migra com `obramed_dono`, um dono igual a ele. Por isso, numa migração:

- Não grave parâmetro próprio (`app.*`) em `create function ... set` nem em
  `alter role/database ... set`: o Postgres recusa ("permission denied to set
  parameter"). Dentro da função, use `set_config(..., true)` e devolva o valor
  de quem chamou antes de sair (veja a 0007).
- Nada de `alter system`, extensão não confiável ou papel com `superuser`.

## Regras de segurança (inegociáveis)

1. **Toda leitura ou gravação de dados da empresa passa por
   `dados().naEmpresa(sessao, ...)`.** A empresa vem da sessão
   (`exigirSessao()`), nunca do formulário, da URL ou do corpo da requisição.
2. **Toda tabela nova com dados de empresa** tem `empresa_id uuid not null
default empresa_atual() references empresas(id)`, `enable` e `force row
level security`, uma política com `using` e `with check`, os `grant` para
   `obramed_app` e um teste de isolamento. O teste "toda tabela com empresa_id
   tem RLS" barra quem esquecer.
3. **Só SQL parametrizado.** Kysely ou o template `` sql`...` `` do Kysely. Nunca concatene
   texto do usuário em SQL. RLS não protege contra SQL injection.
4. **Toda entrada é validada com zod** antes de qualquer uso.
5. **Toda página e ação protegida chama `exigirSessao()`** perto de onde lê os
   dados, não só no layout.
6. **Segredos só em variáveis de ambiente.** Nada de senha, chave ou token no
   código, nos testes, nos commits ou nos logs. `.env.example` só com valores
   de mentira.
7. **Nada de dados reais** de clientes em testes, issues, PRs ou prints.
8. **Logs sem dados pessoais**: nada de e-mail, CPF, senha, token ou conteúdo
   do diário.
9. **Migrações só para frente.** Para mudar algo, crie `NNNN_descricao.sql`
   novo. Mudança que apaga coluna ou dado precisa de plano de backup no PR.
10. **Dependência nova** precisa de justificativa no PR: é mantida, é popular,
    e não dá para fazer com o que já temos?

## Arquitetura por interfaces

O código do app depende de interfaces, não do banco. Isso permite trocar o
banco no futuro sem reescrever as features.

- `src/app` e `src/auth` usam só `src/dominio` (tipos e interfaces) e
  `dados()` de `@/infra/dados`. O ESLint barra `pg`, `kysely` e os adaptadores
  fora de `src/infra`, `scripts` e `tests`.
- Feature nova que precisa de dados: acrescente o método na interface em
  `src/dominio/repositorios.ts`, implemente no adaptador Postgres (com filtro
  por `empresa_id` além do RLS) e no adaptador em memória, e cubra no teste de
  contrato.
- SQL só existe em `src/infra/postgres` e em `db/migracoes`.

Trocar Neon por um Postgres numa VPS não muda código: é trocar a
`DATABASE_URL` e copiar os dados com `pg_dump`. As interfaces protegem uma troca
de motor de banco; nesse caso, lembre que o RLS é do Postgres e o filtro por
empresa no adaptador vira a única proteção. Detalhes em
[docs/arquitetura.md](docs/arquitetura.md).

## Convenções

- Nomes do domínio em português (`obras`, `empresa`, `lancamentos`). Termos
  técnicos consagrados podem ficar em inglês.
- Commits no estilo Conventional Commits em português:
  `feat: lançar despesa`, `fix: total do diário`, `chore: atualizar next`.
- Uma branch por issue: `feat/12-lancar-despesa`, `fix/30-total-diario`.
- PR pequeno e com o template preenchido. Testes novos para o que mudou.
- Mobile-first: comece pelo layout do celular; botões com pelo menos 48px.

## Como o time trabalha

1. O **PO** (canal app-gestão-de-obras) conversa com o Héber e abre as issues
   no GitHub, com os templates de feature, bug ou segurança.
2. O **desenvolvedor** pega issues de feature; o **corretor de bugs**, issues
   de bug. Cada um abre um PR ligado à issue.
3. A **CI** roda lint, tipos, testes de isolamento, backup e restauração,
   auditoria de dependências e busca de segredos.
4. O **arquiteto** revisa todo PR, com foco em segurança, banco, isolamento
   entre empresas e risco de perda de dados. Ele aponta o problema e devolve
   para quem abriu o PR; não escreve a feature.
5. **Release flow (Héber's decision on 22/12/2026, #149).**
   - Branch from `preview` and open the PR against `preview`. When its CI is
     green, `.github/workflows/merge-automatico.yml` squash-merges it with no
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
   or the agents' rules (`CLAUDE.md`, `.claude/`) gets the `precisa-heber`
   label and lands only with his merge. The same label, set by hand, holds any
   PR. Migrations, login, isolation, scripts, dependencies, `next.config` and
   `src/lib/env.ts` go to `preview` on their own, but still get the
   architect's review, and reach production only in a release Héber merges.
   Production deploys with real data and any use of real data are his
   decisions only.
7. **CI vermelha vira issue.** Quando a CI de um PR, a CI da main ou da
   preview, a migração de produção ou o preview falha, o workflow `aviso-ci.yml` abre uma issue com o rótulo
   `ci-falhou` (ou comenta na que já existe) e a fecha quando voltar a passar.
   Erro do código do PR é de quem abriu o PR; erro da CI, do merge automático
   ou da migração é do arquiteto.

Nenhum agente faz merge à mão, deploy em produção, muda configuração do
repositório ou recebe chaves de produção.

**Limite do merge automático:** o repositório é privado no plano grátis do
GitHub, que não tem proteção de branch nem o merge automático nativo. Por isso
o merge é feito pelo workflow, e um push direto na main ou na preview não é
bloqueado: agentes sempre abrem PR. A revisão do arquiteto pode chegar depois do merge num
PR não sensível; problema encontrado assim vira um PR de correção na hora.

Os papéis completos estão em [.claude/agents/](.claude/agents/). O agente de
marketing trabalha num canal próprio, fora do repositório.

## Definição de pronto

- Critérios de aceite da issue atendidos.
- CI verde.
- Regras de segurança acima seguidas.
- Documentação atualizada quando uma decisão mudou.
- Revisado pelo arquiteto. Com o rótulo `precisa-heber`, aprovado e mergeado
  pelo Héber.
