# Backup e restauração do banco

Objetivo: nenhum dado de obra se perde, e voltar de um desastre é um
procedimento conhecido e testado, não uma improvisação.

> **Status: política de produção adiada** (decisão do Héber em 16/12/2026).
> Já valem os scripts `backup.sh` e `restaurar.sh` e o teste de backup e
> restauração na CI. Ficam para decidir: PITR no plano do Neon, backup diário
> fora do provedor, criptografia, retenção e o teste mensal. Precisa estar
> decidido antes do primeiro cliente pagante.

## Metas

| Meta                             | Valor                                                       | O que quer dizer                                              |
| -------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| RPO (quanto dado pode se perder) | até 5 minutos com PITR; até 24 horas só com o backup diário | Quanto tempo de lançamentos some no pior caso.                |
| RTO (quanto tempo fora do ar)    | até 4 horas                                                 | Tempo para restaurar e apontar o app para o banco restaurado. |

Os valores são uma proposta para o MVP. Revisar quando houver clientes pagantes.

## Três camadas

1. **Recuperação até um ponto no tempo (PITR) do provedor.** O banco gerenciado
   guarda o histórico de alterações e permite voltar a qualquer minuto dentro
   de uma janela. Protege contra o erro mais comum: alguém apagou ou alterou
   dados por engano. Ao escolher o provedor, conferir o tamanho dessa janela no
   plano contratado.
2. **Backup lógico diário fora do provedor.** `scripts/backup.sh` gera um
   `pg_dump` em formato custom. Ele deve ser criptografado e enviado para um
   armazenamento em **outra conta ou outro provedor**, para sobreviver a uma
   conta comprometida ou a um problema do próprio provedor. Retenção sugerida:
   7 diários, 4 semanais e 12 mensais.
3. **Teste de restauração.** Backup que nunca foi restaurado não é backup.
   - A cada PR, a CI faz backup e restauração do banco de teste e confere que as
     contagens batem e que o RLS continua ligado no banco restaurado.
   - Uma vez por mês, restaurar o backup real mais recente num banco novo,
     conferir e anotar a data e o tempo gasto no fim deste arquivo.

## Login de backup

O `pg_dump` lê todas as linhas, de todas as empresas. Com `FORCE ROW LEVEL
SECURITY`, até o dono das tabelas é barrado pelo RLS, e o dump falha com
"query would be affected by row-level security policy". Por isso o backup usa
um login próprio, **só de leitura e com BYPASSRLS**. Isso foi testado: sem
BYPASSRLS o dump falha; com ele, funciona.

Criar esse login exige um administrador do banco (no provedor, o usuário
administrador):

```sql
create role obramed_backup login password '<gerada pelo gerenciador de senhas>' bypassrls;
grant usage on schema public to obramed_backup;
grant select on all tables in schema public to obramed_backup;
grant select on all sequences in schema public to obramed_backup;
alter default privileges in schema public grant select on tables to obramed_backup;
alter default privileges in schema public grant select on sequences to obramed_backup;
```

Esse login nunca vai para a aplicação nem para a CI. A senha fica só no
agendador de backup.

## Como fazer o backup

```bash
BACKUP_DATABASE_URL=postgres://obramed_backup:...@host/obramed npm run db:backup -- /caminho/seguro
```

Saída: `obramed-AAAAMMDDTHHMMSSZ.dump` e um `.sha256` ao lado.

## Como restaurar

Regra de ouro: **nunca restaurar por cima do banco de produção.** Restaurar ao
lado, conferir, e só então trocar.

1. Criar um banco novo e vazio no mesmo servidor (ou num servidor novo com os
   papéis `obramed_app` e o login da aplicação já criados).
2. Restaurar:
   ```bash
   RESTORE_DATABASE_URL=postgres://admin:...@host/obramed_restaurado \
   PRODUCAO_DATABASE_URL=postgres://...produção... \
   npm run db:restaurar -- obramed-20270101T030000Z.dump
   ```
   O script confere o `.sha256`, recusa um banco que já tenha tabelas e recusa
   o banco de produção.
3. Conferir: contagem de linhas das tabelas principais, `relrowsecurity` e
   `relforcerowsecurity` ligados, e o login no app de homologação apontando
   para o banco restaurado.
4. Trocar a `DATABASE_URL` do app para o banco restaurado.
5. Registrar o incidente: o que aconteceu, quanto dado se perdeu, quanto tempo
   levou.

Para um erro pontual (uma obra apagada por engano), preferir o PITR do
provedor num banco novo e copiar só as linhas afetadas.

## O que o provedor de banco precisa oferecer

Para o Héber escolher (nenhum foi contratado):

- Postgres 18 ou mais novo, a mesma versão de produção (o `pg_dump` e o
  `pg_restore` precisam ser da mesma versão do servidor ou mais novos).
- PITR, com a janela informada no plano.
- Permitir criar papéis com `BYPASSRLS` (para o login de backup) ou um papel
  equivalente.
- Conexões com TLS obrigatório.
- Região no Brasil ou próxima, por latência e LGPD.

Opções comuns para comparar preço e janela de PITR: Neon, Supabase, Railway,
AWS RDS e Google Cloud SQL. Conferir os planos atuais no site de cada um.

## Registro de testes de restauração

| Data | Backup usado | Tempo | Resultado | Quem |
| ---- | ------------ | ----- | --------- | ---- |
|      |              |       |           |      |
