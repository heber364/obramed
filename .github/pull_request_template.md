## O que muda

Antes:

Depois:

## Issue

Fecha #

## Checklist (o arquiteto confere na revisão)

- [ ] Toda leitura ou gravação de tabela da empresa passa por `comEmpresa()`.
- [ ] Tabela nova com `empresa_id` tem RLS ligado e forçado, política e teste de isolamento.
- [ ] Toda entrada do usuário é validada com zod.
- [ ] Nenhum segredo, senha ou dado real no código, nos testes ou nos logs.
- [ ] Migração nova em arquivo novo (nenhuma migração antiga editada).
- [ ] Testes novos cobrem o que mudou, e a CI está verde.
