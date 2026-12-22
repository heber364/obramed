# Segurança: o que já existe e o que falta

## Já na base

- Isolamento entre empresas no banco com RLS forçado, provado por testes.
- Login da aplicação sem privilégios de dono, superusuário ou BYPASSRLS.
- Senhas com Argon2id; tokens de sessão guardados só como hash.
- Limite de tentativas de login.
- Link do dono da obra (#15): a única leitura sem sessão passa por duas funções
  do banco (`obra_do_link` e `foto_do_link`, migração 0007) que rodam como o
  papel `obramed_link`, sem BYPASSRLS e com `select` só nas colunas que usam.
  Elas devolvem uma lista fechada de campos (nunca lançamentos, endereço ou
  valor previsto) e `null` igual para todo link que não vale. Depois de um
  `pg_restore --no-owner`, o dono das funções volta para `obramed_link`
  (`scripts/restaurar.sh` já faz isso).
- Planos (#75, migração 0010): a aplicação só lê a assinatura da própria
  empresa. Quem cria e muda assinatura é o papel `obramed_cobranca`, sem
  BYPASSRLS, usado só pelas funções do banco (a da cobrança vem no #79). O
  limite de 3 obras ativas no free e o modo só consulta valem no banco, por
  gatilho (erros `OB001` e `OB002`), e não apagam nada. Depois de um
  `pg_restore --no-owner`, o dono dessas funções volta para `obramed_cobranca`
  (`scripts/restaurar.sh`).
- Validação de toda entrada com zod.
- Cabeçalhos de segurança (`next.config.ts`): `X-Frame-Options`, `nosniff`,
  `Referrer-Policy`, `Permissions-Policy`, HSTS e uma CSP básica.
- Segredos só em variáveis de ambiente; `.env` no `.gitignore`.
- CI com `npm audit` (alta e crítica), gitleaks (segredos no histórico) e
  Dependabot semanal.

## Próximos passos de segurança (viram issues)

1. **CSP com nonce.** Hoje a CSP permite `'unsafe-inline'` em scripts porque o
   Next precisa disso sem nonce. Gerar um nonce por requisição no `proxy.ts`
   fecha essa porta contra XSS.
2. **Fixar as actions da CI por SHA.** Hoje usamos a versão (`@v4`). Fixar por
   SHA evita que uma action comprometida rode na CI. O Dependabot atualiza os
   SHAs.
3. **Renovação de sessão** e tela de "sair de todos os aparelhos".
4. **Confirmação de e-mail e recuperação de senha**, que dependem de um serviço
   de e-mail.
5. **LGPD:** política de privacidade, exportar e apagar os dados de uma conta,
   e prazo de retenção de backups e logs.
6. **Logs e monitoramento** sem dados pessoais (nada de e-mail, CPF ou senha em
   log), com alerta de erro.
7. **IP real atrás do proxy:** feito. O limite por IP lê só `x-vercel-forwarded-for`
   e `x-real-ip`, que a Vercel preenche (`src/auth/ip.ts`). Numa VPS, o nginx
   precisa gravar `x-real-ip` com `$remote_addr`.
8. **Proteção da branch `main`:** o plano grátis do GitHub não protege branch
   em repositório privado. Os segredos de banco estão protegidos: ficam só nos
   ambientes `producao` e `preview`, os dois com **Deployment branches** só na
   `main`, e não há segredo de banco no repositório (#139). Hoje o merge automático
   (`.github/workflows/merge-automatico.yml`) só entra com CI verde e segura
   as partes sensíveis com o rótulo `precisa-heber`, mas não impede um push
   direto. Antes de cliente real: GitHub Pro ou repositório público, com
   proteção da main exigindo PR e CI verde.

## Regras para quem escreve código

Estão no [CLAUDE.md](../CLAUDE.md), seção "Regras de segurança". Elas valem
para pessoas e agentes.
