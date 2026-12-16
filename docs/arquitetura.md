# Arquitetura do OBRAMED

Este documento explica as decisões da base e o porquê de cada uma. Quando uma
decisão mudar, atualize aqui no mesmo PR.

## Stack

| Peça            | Escolha                                                              | Por quê                                                                                                                                       |
| --------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| App             | Next.js (App Router) com TypeScript estrito                          | Front e back no mesmo projeto, Server Actions com proteção de CSRF embutida, um só deploy.                                                    |
| Banco           | Postgres 16                                                          | Row Level Security nativo, transações, maturidade.                                                                                            |
| Acesso ao banco | Kysely + `pg`                                                        | SQL tipado sem esconder o SQL. Dá para ver exatamente o que vai para o banco, o que ajuda a revisar segurança.                                |
| Migrações       | Arquivos `.sql` em `db/migracoes`, aplicados por `scripts/migrar.ts` | RLS, políticas e permissões são SQL puro. Um gerador de ORM esconderia justamente a parte mais importante.                                    |
| Login           | Sessão própria: Argon2id + token aleatório em cookie `httpOnly`      | Pouco código, sem dependência de terceiro para a parte mais sensível, e cada linha é explicável. Segue o guia da OWASP e o "Copenhagen Book". |
| Validação       | zod                                                                  | Um esquema por entrada; o mesmo tipo serve ao TypeScript.                                                                                     |
| Testes          | Vitest, com Postgres de verdade nos testes de isolamento             | Isolamento entre empresas só se prova contra o banco real, com o mesmo login da aplicação.                                                    |
| PWA             | Manifesto do Next (`src/app/manifest.ts`)                            | Instala na tela inicial do celular. Service worker fica para depois (veja abaixo).                                                            |
| CI              | GitHub Actions                                                       | Já está onde o código está; gratuito para o volume do MVP.                                                                                    |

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
2. Cada requisição roda dentro de `comEmpresa({ empresaId, usuarioId }, fn)`
   (`src/db/contexto.ts`). Ela abre uma transação e executa
   `set_config('app.empresa_id', ..., true)`. O `true` quer dizer "só nesta
   transação": quando ela termina, a conexão volta limpa para o pool.
3. As políticas comparam `empresa_id` com `empresa_atual()`. Sem empresa
   definida, `empresa_atual()` é `NULL` e nenhuma linha passa. O padrão é negar.
4. `WITH CHECK` impede gravar ou mover uma linha para outra empresa.
5. `FORCE ROW LEVEL SECURITY` faz a regra valer até para o dono da tabela.
6. Um teste (`tests/integracao/isolamento.test.ts`) procura toda tabela com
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

## O que ainda não foi escolhido

Hospedagem do app, banco gerenciado e envio de e-mail dependem de conta e
custo, então ficam para o Héber decidir. Veja `docs/backup-e-restauracao.md`
para o que o banco precisa oferecer.
