-- 0002: dados da obra (feature 1, issue #11)
--
-- Só acrescenta colunas: nada da 0001 é apagado ou renomeado, então o código
-- anterior continua funcionando durante o deploy.
--
-- inicio fica opcional no banco porque obras antigas não têm data; a app exige
-- a data ao criar (validação com zod). O limite de uma obra ativa do plano
-- Essencial é regra de domínio, não do banco, para o plano Construtora liberar
-- depois.

alter table obras
  add column endereco text check (endereco is null or length(endereco) between 1 and 300),
  add column inicio date,
  -- Dinheiro sempre em centavos, inteiro. bigint porque obra grande passa de
  -- R$ 21 milhões, o teto de um integer em centavos.
  add column valor_previsto_centavos bigint check (valor_previsto_centavos is null or valor_previsto_centavos > 0),
  -- Quem criou vem do contexto da transação, não do formulário.
  add column criada_por uuid default usuario_atual() references usuarios (id) on delete set null,
  -- Arquivar não apaga: marca a data, e a obra sai da tela inicial.
  add column arquivada_em timestamptz;

-- A tela inicial e a regra do limite procuram as obras ativas da empresa.
create index obras_empresa_ativas on obras (empresa_id) where arquivada_em is null;

-- RLS, política e grants da tabela obras já vêm da 0001 e valem para as
-- colunas novas.
