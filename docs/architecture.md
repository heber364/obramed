# Arquitetura do OBRAMED

Este documento explica as decisões da base e o porquê de cada uma. Quando uma
decisão mudar, atualize aqui no mesmo PR.

## Stack

| Peça            | Escolha                                                                | Por quê                                                                                                                                       |
| --------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| App             | Next.js (App Router) com TypeScript estrito                            | Front e back no mesmo projeto, Server Actions com proteção de CSRF embutida, um só deploy.                                                    |
| Banco           | Postgres 18                                                            | Row Level Security nativo, transações, maturidade.                                                                                            |
| Acesso ao banco | Kysely + `pg`                                                          | SQL tipado sem esconder o SQL. Dá para ver exatamente o que vai para o banco, o que ajuda a revisar segurança.                                |
| Migrações       | Arquivos `.sql` em `db/migrations`, aplicados por `scripts/migrate.ts` | RLS, políticas e permissões são SQL puro. Um gerador de ORM esconderia justamente a parte mais importante.                                    |
| Login           | Sessão própria: Argon2id + token aleatório em cookie `httpOnly`        | Pouco código, sem dependência de terceiro para a parte mais sensível, e cada linha é explicável. Segue o guia da OWASP e o "Copenhagen Book". |
| Validação       | zod                                                                    | Um esquema por entrada; o mesmo tipo serve ao TypeScript.                                                                                     |
| Testes          | Vitest, com Postgres de verdade nos testes de isolamento               | Isolamento entre empresas só se prova contra o banco real, com o mesmo login da aplicação.                                                    |
| PWA             | Manifesto do Next (`src/app/manifest.ts`)                              | Instala na tela inicial do celular. Service worker fica para depois (veja abaixo).                                                            |
| CI              | GitHub Actions                                                         | Já está onde o código está; gratuito para o volume do MVP.                                                                                    |
| Hospedagem      | Vercel (app) e Neon (Postgres), por enquanto                           | Decisão do Héber (16/12/2026): facilidade para começar. O plano futuro é uma VPS. Veja "Trocar de hospedagem ou de banco".                    |

## Isolamento entre empresas (multi-tenant)

Modelo: **um banco, um schema, coluna `empresa_id` em toda tabela da empresa,
e Row Level Security (RLS) no Postgres**.

Por que não só `WHERE empresa_id = ?` no código: basta um desenvolvedor (ou
um agente) esquecer o filtro uma vez para os dados de uma empresa aparecerem
para outra. Com RLS, o banco aplica o filtro sozinho. O código ainda pode
filtrar, mas não depende disso.

Por que não um banco ou schema por empresa: com dezenas ou centenas de
clientes pequenos, isso multiplica migrações, backups e conexões. RLS dá o
mesmo isolamento lógico com uma operação só.

Como funciona, passo a passo:

1. A aplicação conecta com um login que tem o papel `obramed_app`. Esse papel
   **não é dono das tabelas, não é superusuário e não tem BYPASSRLS**. Por isso
   as políticas valem para ele.
2. Cada requisição usa `dados().naEmpresa(sessao, fn)`. No adaptador Postgres,
   isso vira `comEmpresa()` (`src/infra/postgres/context.ts`), que abre uma
   transação e executa
   `set_config('app.empresa_id', ..., true)`. O `true` quer dizer "só nesta
   transação": quando ela termina, a conexão volta limpa para o pool.
3. As políticas comparam `empresa_id` com `empresa_atual()`. Sem empresa
   definida, `empresa_atual()` é `NULL` e nenhuma linha passa. O padrão é negar.
4. `WITH CHECK` impede gravar ou mover uma linha para outra empresa.
5. `FORCE ROW LEVEL SECURITY` faz a regra valer até para o dono da tabela.
6. Um teste (`tests/integration/isolation.test.ts`) procura toda tabela com
   `empresa_id` sem RLS forçado e falha. Assim a próxima tabela criada sem
   política é barrada na CI.

Limite que precisa ficar claro: o RLS protege contra **esquecer o filtro**. Ele
não protege contra **SQL injection**, porque quem injeta SQL pode chamar
`set_config` e trocar de empresa. Por isso a outra regra é igualmente
obrigatória: só consultas parametrizadas (Kysely ou `sql` com template), nunca
SQL montado com concatenação de texto.

Tabelas globais, fora do RLS por empresa: `usuarios`, `sessoes` e
`tentativas_login`. Elas são lidas antes de se saber qual é a empresa (no
login). Só o código de `src/auth` mexe nelas. `membros` tem uma política extra:
o usuário logado enxerga as próprias filiações para escolher a empresa.

## Login e sessão

- Senha com Argon2id (19 MiB, 2 iterações), o mínimo recomendado pela OWASP.
- Senha de 10 a 128 caracteres, sem regra de símbolo: comprimento protege mais
  (NIST 800-63B).
- O token de sessão tem 256 bits aleatórios. O banco guarda só o SHA-256 dele.
- Cookie `httpOnly`, `secure` em produção, `sameSite=lax`.
- Mesma mensagem de erro para e-mail inexistente e senha errada, e o mesmo
  tempo de resposta (conferimos contra um hash fictício).
- Limite de 5 tentativas por e-mail e 30 por IP a cada 15 minutos.
- Um token novo a cada login (evita fixação de sessão).
- Remover alguém de uma empresa apaga as sessões dele nela (chave estrangeira
  em cascata).

## PWA e uso offline

Nesta base o app é instalável, mas não funciona offline. Cache offline de dados
de obra exige decidir o que fica no aparelho depois do logout e como sincronizar
lançamentos feitos sem internet. Isso merece uma issue própria, com o
arquiteto, antes de qualquer service worker.

### Telas lembradas por 30 segundos (issue 130)

O `next.config.ts` liga `experimental.staleTimes.dynamic = 30`: o roteador do
Next guarda na memória da app aberta as telas visitadas nos últimos 30
segundos, e a volta a uma aba é instantânea. Nada vai para o aparelho (sem
`localStorage`, `sessionStorage` ou IndexedDB; um teste barra). O que a pessoa
grava aparece na hora, porque as ações chamam `revalidatePath`; o que outra
pessoa da empresa lança pode levar até 30 segundos. Sair é uma Server Action que
apaga o cookie, e isso limpa essa memória. O teste de ponta a ponta
`tests/e2e/account-switch.spec.ts` (Playwright, job "End-to-end in the browser" da CI)
entra com uma empresa, sai, entra com outra e confere que nada da primeira
aparece, nem pelo voltar do navegador.

## Arquitetura por interfaces (portas e adaptadores)

Decisão do Héber (16/12/2026): o código depende de interfaces, para que trocar
o banco no futuro seja fácil.

```
src/domain/        entidades e interfaces (portas). Não importa nada de banco.
src/infra/postgres/ adaptador Postgres com Kysely: o único lugar com SQL do app
src/infra/memory/  adaptador em memória, para testes e como prova da interface
src/infra/data.ts  escolhe o adaptador (composition root)
src/app, src/auth   usam só as interfaces, por dados()
```

Como isso se sustenta:

- **O ESLint barra** `pg`, `kysely` e os adaptadores fora de `src/infra`,
  `scripts` e `tests`. Uma feature que tente consultar o banco direto não passa
  na CI.
- **Testes de contrato** (`tests/contract/data.contract.ts`) descrevem o que
  toda implementação precisa fazer, inclusive o isolamento entre empresas. Hoje
  rodam contra o Postgres e contra o adaptador em memória. Um adaptador novo só
  entra se passar neles.
- **Toda feature nova** acrescenta métodos às interfaces em
  `src/domain/repositories.ts`, implementa no adaptador Postgres e no em
  memória, e cobre no contrato.

O porquê, para aprender: a feature diz _o que_ precisa ("listar as obras da
empresa"), e o adaptador decide _como_ ("SELECT com RLS no Postgres"). Assim a
regra de negócio não muda quando a tecnologia muda, e dá para testar a regra
sem banco nenhum. O custo é um pouco mais de código por feature (interface +
implementação); para um SaaS que já planeja trocar de infraestrutura, compensa.

## Trocar de hospedagem ou de banco

Há duas trocas diferentes, e só uma delas precisa das interfaces.

**Neon para Postgres numa VPS (o plano atual).** É o mesmo motor de banco, então
nenhum código muda:

1. Na VPS, instalar Postgres 18 ou mais novo, criar o login da aplicação com
   SQL e rodar `npm run db:migrate`.
2. Copiar os dados com `pg_dump` do Neon e `pg_restore` na VPS
   (`scripts/backup.sh` e `scripts/restore.sh`).
3. Trocar a `DATABASE_URL` (e a `MIGRATION_DATABASE_URL`).

O app saindo da Vercel para a VPS também não muda código: é um `next build` e
`next start` atrás de um nginx com HTTPS. Conferir só o cabeçalho de IP do
limite de login: o nginx precisa gravar `x-real-ip` com `$remote_addr`
(`src/auth/ip.ts`).

**Postgres para outro motor de banco.** Aqui as interfaces protegem: escreve-se
um adaptador novo em `src/infra/<banco>/` que passe nos testes de contrato, e
troca-se a linha de `src/infra/data.ts`. Login, obras e telas não mudam.

Ponto de atenção: **o RLS é um recurso do Postgres.** Um banco sem RLS perde a
primeira camada do isolamento, e o filtro por empresa no adaptador passa a ser
a única. Por isso o adaptador Postgres já filtra por `empresa_id` em toda
consulta, além do RLS, e os testes de contrato cobram o isolamento de qualquer
adaptador. Mesmo assim, trocar para um banco sem RLS deve passar por uma
revisão de segurança dedicada.

## Neon e Vercel: cuidados

O passo a passo está em [deploy.md](deploy.md); aqui fica o porquê.

- **Login da aplicação criado por SQL**, não pelo painel do Neon:
  `create role obramed_app_user login password '...'`. Depois de migrar,
  conferir que ele não tem BYPASSRLS
  (`select rolbypassrls from pg_roles where rolname = 'obramed_app_user'`
  precisa dar `false`). O `npm run db:check` confere isso, inclusive o que o
  login herda de outros papéis.
- **Conexão pelo pooler do Neon** (o endereço com `-pooler`), porque cada
  função da Vercel abre conexões. Nosso contexto de empresa usa
  `set_config(..., true)`, que vale só dentro da transação, e por isso funciona
  com pooling por transação. Uma configuração por sessão (`SET` sem `LOCAL`)
  vazaria entre clientes nesse modo.
- **Migrações com o login dono** (`MIGRATION_DATABASE_URL`), pelo endereço
  direto, sem pooler.
- **Variáveis de ambiente** ficam no painel da Vercel, separadas por ambiente
  (produção e preview). Preview nunca aponta para o banco de produção.

## O que ainda não foi escolhido

- Envio de e-mail (confirmação de conta e recuperação de senha).
- Política de backup em produção: adiada pelo Héber em 16/12/2026. Veja
  `docs/backup-and-restore.md`.
