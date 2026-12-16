# CLAUDE.md: regras do OBRAMED

Leia este arquivo inteiro antes de mexer no código. Ele vale para pessoas e
para todos os agentes do time.

## O produto

OBRAMED é um app de gestão de obras, pensado primeiro para o celular. No MVP,
quem acompanha uma obra lança receitas e despesas, registra o diário de obra
(com link só de leitura para o dono) e vê o avanço físico em %. Cada cliente é
uma **empresa**; os dados de uma empresa nunca podem aparecer para outra.

## Stack

Next.js (App Router) com TypeScript estrito, Postgres 16 com Row Level
Security, Kysely, zod, Vitest e PWA. O porquê de cada escolha está em
[docs/arquitetura.md](docs/arquitetura.md).

## Comandos

```bash
cp .env.example .env          # e preencha as senhas locais
docker compose up -d          # Postgres local
npm install
npm run db:migrar             # aplica as migrações no banco do .env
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
src/auth/          login, sessão, senha, limite de tentativas
src/db/            conexão, tipos das tabelas e comEmpresa()/comUsuario()
tests/unit/        testes sem banco
tests/integracao/  testes com Postgres de verdade (isolamento entre empresas)
docs/              arquitetura, segurança, backup e restauração
.claude/agents/    papéis dos agentes do time
```

## Regras de segurança (inegociáveis)

1. **Toda leitura ou gravação de tabela da empresa passa por `comEmpresa()`.**
   Nunca use `banco()` direto para essas tabelas. A empresa vem da sessão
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
5. O **Héber** aprova e faz o merge. Deploy em produção e qualquer uso de dados
   reais são decisões só dele.

Nenhum agente faz merge, deploy em produção, muda configuração do repositório
ou recebe chaves de produção.

Os papéis completos estão em [.claude/agents/](.claude/agents/). O agente de
marketing trabalha num canal próprio, fora do repositório.

## Definição de pronto

- Critérios de aceite da issue atendidos.
- CI verde.
- Regras de segurança acima seguidas.
- Documentação atualizada quando uma decisão mudou.
- Revisado pelo arquiteto e aprovado pelo Héber.
