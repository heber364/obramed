-- Emergency rollback of 0018_english_names.sql (issue 150, step 3).
--
-- The migration runner NEVER runs this file. Héber runs it by hand, only in an
-- emergency, as the owner role (obramed_dono), and only if the Neon branch
-- "preview-before-0018" / "production-before-0018" cannot be used. The real way back is that Neon branch.
--
-- It renames everything back, recreates the old bodies and the dropped function
-- iniciar_checkout_do_pro. After it, delete the 0018 row from _migracoes only if
-- you also want the runner to apply 0018 again.
begin;

-- Types
alter type plan rename to plano;
alter type subscription_status rename to situacao_assinatura;

-- Constraints, indexes, triggers, policies and the sequence (tables still have the English names)
alter table users rename constraint users_email_lowercase to usuarios_email_minusculo;
alter table users rename constraint users_pkey to usuarios_pkey;
alter table sessions rename constraint sessions_member_fk to sessoes_membro_fk;
alter table sessions rename constraint sessions_pkey to sessoes_pkey;
alter table sessions rename constraint sessions_user_id_fkey to sessoes_usuario_id_fkey;
alter table login_attempts rename constraint login_attempts_pkey to tentativas_login_pkey;
alter table companies rename constraint companies_pkey to empresas_pkey;
alter table members rename constraint members_company_id_fkey to membros_empresa_id_fkey;
alter table members rename constraint members_role_check to membros_papel_check;
alter table members rename constraint members_pkey to membros_pkey;
alter table members rename constraint members_user_id_fkey to membros_usuario_id_fkey;
alter table projects rename constraint projects_created_by_fkey to obras_criada_por_fkey;
alter table projects rename constraint projects_company_id_fkey to obras_empresa_id_fkey;
alter table projects rename constraint projects_company_id_unique to obras_empresa_id_unico;
alter table projects rename constraint projects_address_check to obras_endereco_check;
alter table projects rename constraint projects_name_check to obras_nome_check;
alter table projects rename constraint projects_pkey to obras_pkey;
alter table projects rename constraint projects_budget_cents_check to obras_valor_previsto_centavos_check;
alter table entries rename constraint entries_updated_by_fkey to lancamentos_alterado_por_fkey;
alter table entries rename constraint entries_category_by_kind to lancamentos_categoria_do_tipo;
alter table entries rename constraint entries_created_by_fkey to lancamentos_criado_por_fkey;
alter table entries rename constraint entries_description_check to lancamentos_descricao_check;
alter table entries rename constraint entries_company_id_fkey to lancamentos_empresa_id_fkey;
alter table entries rename constraint entries_stage_in_project to lancamentos_etapa_da_obra;
alter table entries rename constraint entries_stage_only_on_expense to lancamentos_etapa_so_em_despesa;
alter table entries rename constraint entries_deleted_by_fkey to lancamentos_excluido_por_fkey;
alter table entries rename constraint entries_project_in_company to lancamentos_obra_da_empresa;
alter table entries rename constraint entries_pkey to lancamentos_pkey;
alter table entries rename constraint entries_kind_check to lancamentos_tipo_check;
alter table entries rename constraint entries_amount_cents_check to lancamentos_valor_centavos_check;
alter table stages rename constraint stages_updated_by_fkey to etapas_alterado_por_fkey;
alter table stages rename constraint stages_archived_by_fkey to etapas_arquivada_por_fkey;
alter table stages rename constraint stages_created_by_fkey to etapas_criado_por_fkey;
alter table stages rename constraint stages_company_id_fkey to etapas_empresa_id_fkey;
alter table stages rename constraint stages_company_id_unique to etapas_empresa_id_unico;
alter table stages rename constraint stages_name_check to etapas_nome_check;
alter table stages rename constraint stages_project_in_company to etapas_obra_da_empresa;
alter table stages rename constraint stages_company_project_id_unique to etapas_obra_e_empresa_unico;
alter table stages rename constraint stages_position_check to etapas_ordem_check;
alter table stages rename constraint stages_percent_done_check to etapas_percentual_concluido_check;
alter table stages rename constraint stages_weight_check to etapas_peso_check;
alter table stages rename constraint stages_pkey to etapas_pkey;
alter table stage_history rename constraint stage_history_created_by_fkey to etapas_historico_criado_por_fkey;
alter table stage_history rename constraint stage_history_from_percent_check to etapas_historico_de_check;
alter table stage_history rename constraint stage_history_company_id_fkey to etapas_historico_empresa_id_fkey;
alter table stage_history rename constraint stage_history_stage_in_company to etapas_historico_etapa_da_empresa;
alter table stage_history rename constraint stage_history_changes to etapas_historico_muda;
alter table stage_history rename constraint stage_history_to_percent_check to etapas_historico_para_check;
alter table stage_history rename constraint stage_history_pkey to etapas_historico_pkey;
alter table diary_entries rename constraint diary_entries_project_in_company to diario_obra_da_empresa;
alter table diary_entries rename constraint diary_entries_updated_by_fkey to diario_registros_alterado_por_fkey;
alter table diary_entries rename constraint diary_entries_weather_check to diario_registros_clima_check;
alter table diary_entries rename constraint diary_entries_created_by_fkey to diario_registros_criado_por_fkey;
alter table diary_entries rename constraint diary_entries_company_id_fkey to diario_registros_empresa_id_fkey;
alter table diary_entries rename constraint diary_entries_company_id_unique to diario_registros_empresa_id_unico;
alter table diary_entries rename constraint diary_entries_crew_count_check to diario_registros_equipe_check;
alter table diary_entries rename constraint diary_entries_pkey to diario_registros_pkey;
alter table diary_entries rename constraint diary_entries_work_done_check to diario_registros_servicos_check;
alter table diary_entries rename constraint diary_one_per_day to diario_um_por_dia;
alter table files rename constraint files_height_check to arquivos_altura_check;
alter table files rename constraint files_blob_key_check to arquivos_chave_check;
alter table files rename constraint files_blob_key_key to arquivos_chave_key;
alter table files rename constraint files_thumbnail_key_key to arquivos_chave_miniatura_key;
alter table files rename constraint files_check to arquivos_check;
alter table files rename constraint files_created_by_fkey to arquivos_criado_por_fkey;
alter table files rename constraint files_company_project_id_unique to arquivos_da_obra_unico;
alter table files rename constraint files_diary_date_valid to arquivos_data_do_diario_valida;
alter table files rename constraint files_company_id_fkey to arquivos_empresa_id_fkey;
alter table files rename constraint files_company_id_unique to arquivos_empresa_id_unico;
alter table files rename constraint files_deleted_by_fkey to arquivos_excluido_por_fkey;
alter table files rename constraint files_width_check to arquivos_largura_check;
alter table files rename constraint files_project_in_company to arquivos_obra_da_empresa;
alter table files rename constraint files_pkey to arquivos_pkey;
alter table files rename constraint files_size_bytes_check to arquivos_tamanho_check;
alter table files rename constraint files_thumbnail_size_bytes_check to arquivos_tamanho_miniatura_check;
alter table files rename constraint files_content_type_check to arquivos_tipo_check;
alter table files rename constraint files_thumbnail_content_type_check to arquivos_tipo_miniatura_check;
alter table owner_links rename constraint owner_links_created_by_fkey to links_do_dono_criado_por_fkey;
alter table owner_links rename constraint owner_links_company_id_fkey to links_do_dono_empresa_id_fkey;
alter table owner_links rename constraint owner_links_project_in_company to links_do_dono_obra_da_empresa;
alter table owner_links rename constraint owner_links_pkey to links_do_dono_pkey;
alter table owner_links rename constraint owner_links_revoked_by_fkey to links_do_dono_revogado_por_fkey;
alter table owner_links rename constraint owner_links_token_hash_check to links_do_dono_token_hash_check;
alter table owner_links rename constraint owner_links_token_hash_key to links_do_dono_token_hash_key;
alter table owner_links rename constraint owner_links_validity to links_do_dono_validade;
alter table crew_members rename constraint crew_members_company_id_fkey to equipe_pessoas_empresa_id_fkey;
alter table crew_members rename constraint crew_members_job_role_check to equipe_pessoas_funcao_check;
alter table crew_members rename constraint crew_members_company_id_unique to equipe_pessoas_id_da_empresa;
alter table crew_members rename constraint crew_members_name_check to equipe_pessoas_nome_check;
alter table crew_members rename constraint crew_members_pkey to equipe_pessoas_pkey;
alter table diary_attendance rename constraint diary_attendance_job_role_check to diario_presencas_funcao_check;
alter table diary_attendance rename constraint diary_attendance_member_in_company to diario_presencas_pessoa_da_empresa;
alter table diary_attendance rename constraint diary_attendance_pkey to diario_presencas_pkey;
alter table diary_attendance rename constraint diary_attendance_entry_in_company to diario_presencas_registro_da_empresa;
alter table subscriptions rename constraint subscriptions_cycle_check to assinaturas_ciclo_check;
alter table subscriptions rename constraint subscriptions_pending_charge_id_check to assinaturas_cobranca_pendente_id_check;
alter table subscriptions rename constraint subscriptions_company_id_fkey to assinaturas_empresa_id_fkey;
alter table subscriptions rename constraint subscriptions_card_last4_check to assinaturas_final_do_cartao_check;
alter table subscriptions rename constraint subscriptions_payment_method_check to assinaturas_forma_de_pagamento_check;
alter table subscriptions rename constraint subscriptions_gateway_subscription_id_check to assinaturas_gateway_assinatura_id_check;
alter table subscriptions rename constraint subscriptions_gateway_subscription_id_key to assinaturas_gateway_assinatura_id_key;
alter table subscriptions rename constraint subscriptions_gateway_check to assinaturas_gateway_check;
alter table subscriptions rename constraint subscriptions_gateway_checkout_id_check to assinaturas_gateway_checkout_id_check;
alter table subscriptions rename constraint subscriptions_gateway_checkout_id_key to assinaturas_gateway_checkout_id_key;
alter table subscriptions rename constraint subscriptions_gateway_customer_id_check to assinaturas_gateway_cliente_id_check;
alter table subscriptions rename constraint subscriptions_pkey to assinaturas_pkey;
alter table subscriptions rename constraint subscriptions_trial_has_end to assinaturas_teste_com_fim;
alter table billing_events rename constraint billing_events_company_id_fkey to eventos_de_cobranca_empresa_id_fkey;
alter table billing_events rename constraint billing_events_event_id_check to eventos_de_cobranca_evento_id_check;
alter table billing_events rename constraint billing_events_gateway_check to eventos_de_cobranca_gateway_check;
alter table billing_events rename constraint billing_events_pkey to eventos_de_cobranca_pkey;
alter table billing_events rename constraint billing_events_event_type_check to eventos_de_cobranca_tipo_check;
alter index files_by_project rename to arquivos_obra;
alter index files_by_project_day rename to arquivos_obra_dia;
alter index diary_attendance_crew_member rename to diario_presencas_pessoa;
alter index crew_members_active rename to equipe_pessoas_ativas;
alter index stages_project_position rename to etapas_obra_ordem;
alter index stage_history_stage rename to etapas_historico_etapa;
alter index entries_project_date rename to lancamentos_obra_data;
alter index entries_project_stage rename to lancamentos_obra_etapa;
alter index owner_links_one_active rename to links_do_dono_um_ativo;
alter index members_user rename to membros_usuario;
alter index projects_company rename to obras_empresa;
alter index projects_company_active rename to obras_empresa_ativas;
alter index sessions_user rename to sessoes_usuario;
alter index login_attempts_key_date rename to tentativas_login_chave_data;
alter index users_email_unique rename to usuarios_email_unico;
alter trigger files_read_only on files rename to arquivos_so_consulta;
alter trigger diary_entries_read_only on diary_entries rename to diario_registros_so_consulta;
alter trigger companies_create_subscription on companies rename to empresas_criar_assinatura;
alter trigger stages_read_only on stages rename to etapas_so_consulta;
alter trigger entries_read_only on entries rename to lancamentos_so_consulta;
alter trigger projects_limit_on_create on projects rename to obras_limite_ao_criar;
alter trigger projects_limit_on_unarchive on projects rename to obras_limite_ao_desarquivar;
alter trigger projects_read_only on projects rename to obras_so_consulta;
alter policy files_isolation on files rename to arquivos_isolamento;
alter policy subscriptions_billing on subscriptions rename to assinaturas_cobranca;
alter policy subscriptions_read on subscriptions rename to assinaturas_leitura;
alter policy diary_attendance_isolation on diary_attendance rename to diario_presencas_isolamento;
alter policy diary_entries_isolation on diary_entries rename to diario_registros_isolamento;
alter policy companies_isolation on companies rename to empresas_isolamento;
alter policy crew_members_isolation on crew_members rename to equipe_pessoas_isolamento;
alter policy stages_isolation on stages rename to etapas_isolamento;
alter policy stage_history_isolation on stage_history rename to etapas_historico_isolamento;
alter policy billing_events_billing on billing_events rename to eventos_de_cobranca_cobranca;
alter policy entries_isolation on entries rename to lancamentos_isolamento;
alter policy owner_links_isolation on owner_links rename to links_do_dono_isolamento;
alter policy owner_links_by_hash on owner_links rename to links_do_dono_pelo_hash;
alter policy members_update on members rename to membros_alteracao;
alter policy members_insert on members rename to membros_escrita;
alter policy members_read on members rename to membros_leitura;
alter policy members_delete on members rename to membros_remocao;
alter policy projects_isolation on projects rename to obras_isolamento;
alter sequence login_attempts_id_seq rename to tentativas_login_id_seq;

-- Columns (tables still have the English names)
alter table companies rename column name to nome;
alter table companies rename column created_at to criado_em;
alter table users rename column name to nome;
alter table users rename column password_hash to senha_hash;
alter table users rename column created_at to criado_em;
alter table members rename column company_id to empresa_id;
alter table members rename column user_id to usuario_id;
alter table members rename column role to papel;
alter table members rename column created_at to criado_em;
alter table sessions rename column user_id to usuario_id;
alter table sessions rename column company_id to empresa_id;
alter table sessions rename column expires_at to expira_em;
alter table sessions rename column created_at to criado_em;
alter table login_attempts rename column key to chave;
alter table login_attempts rename column created_at to criado_em;
alter table projects rename column company_id to empresa_id;
alter table projects rename column created_at to criado_em;
alter table projects rename column archived_at to arquivada_em;
alter table projects rename column name to nome;
alter table projects rename column address to endereco;
alter table projects rename column start_date to inicio;
alter table projects rename column budget_cents to valor_previsto_centavos;
alter table projects rename column created_by to criada_por;
alter table entries rename column company_id to empresa_id;
alter table entries rename column created_by to criado_por;
alter table entries rename column created_at to criado_em;
alter table entries rename column updated_by to alterado_por;
alter table entries rename column updated_at to alterado_em;
alter table entries rename column deleted_by to excluido_por;
alter table entries rename column deleted_at to excluido_em;
alter table entries rename column project_id to obra_id;
alter table entries rename column stage_id to etapa_id;
alter table entries rename column kind to tipo;
alter table entries rename column category to categoria;
alter table entries rename column amount_cents to valor_centavos;
alter table entries rename column entry_date to data;
alter table entries rename column description to descricao;
alter table stages rename column company_id to empresa_id;
alter table stages rename column created_by to criado_por;
alter table stages rename column created_at to criado_em;
alter table stages rename column updated_by to alterado_por;
alter table stages rename column updated_at to alterado_em;
alter table stages rename column archived_by to arquivada_por;
alter table stages rename column archived_at to arquivada_em;
alter table stages rename column project_id to obra_id;
alter table stages rename column name to nome;
alter table stages rename column position to ordem;
alter table stages rename column weight to peso;
alter table stages rename column percent_done to percentual_concluido;
alter table stage_history rename column company_id to empresa_id;
alter table stage_history rename column created_by to criado_por;
alter table stage_history rename column created_at to criado_em;
alter table stage_history rename column stage_id to etapa_id;
alter table stage_history rename column from_percent to de;
alter table stage_history rename column to_percent to para;
alter table diary_entries rename column company_id to empresa_id;
alter table diary_entries rename column created_by to criado_por;
alter table diary_entries rename column created_at to criado_em;
alter table diary_entries rename column updated_by to alterado_por;
alter table diary_entries rename column updated_at to alterado_em;
alter table diary_entries rename column project_id to obra_id;
alter table diary_entries rename column entry_date to data;
alter table diary_entries rename column weather to clima;
alter table diary_entries rename column crew_count to equipe;
alter table diary_entries rename column work_done to servicos;
alter table diary_attendance rename column company_id to empresa_id;
alter table diary_attendance rename column diary_entry_id to registro_id;
alter table diary_attendance rename column crew_member_id to pessoa_id;
alter table diary_attendance rename column job_role to funcao;
alter table crew_members rename column company_id to empresa_id;
alter table crew_members rename column created_at to criado_em;
alter table crew_members rename column archived_at to arquivada_em;
alter table crew_members rename column name to nome;
alter table crew_members rename column job_role to funcao;
alter table files rename column company_id to empresa_id;
alter table files rename column created_by to criado_por;
alter table files rename column created_at to criado_em;
alter table files rename column deleted_by to excluido_por;
alter table files rename column deleted_at to excluido_em;
alter table files rename column project_id to obra_id;
alter table files rename column blob_key to chave;
alter table files rename column thumbnail_key to chave_miniatura;
alter table files rename column content_type to tipo;
alter table files rename column thumbnail_content_type to tipo_miniatura;
alter table files rename column size_bytes to tamanho;
alter table files rename column thumbnail_size_bytes to tamanho_miniatura;
alter table files rename column width to largura;
alter table files rename column height to altura;
alter table files rename column diary_date to data_do_diario;
alter table owner_links rename column company_id to empresa_id;
alter table owner_links rename column created_by to criado_por;
alter table owner_links rename column created_at to criado_em;
alter table owner_links rename column project_id to obra_id;
alter table owner_links rename column valid_until to vale_ate;
alter table owner_links rename column revoked_by to revogado_por;
alter table owner_links rename column revoked_at to revogado_em;
alter table subscriptions rename column company_id to empresa_id;
alter table subscriptions rename column plan to plano;
alter table subscriptions rename column status to situacao;
alter table subscriptions rename column trial_ends_at to teste_ate;
alter table subscriptions rename column paid_until to pago_ate;
alter table subscriptions rename column gateway_customer_id to gateway_cliente_id;
alter table subscriptions rename column gateway_subscription_id to gateway_assinatura_id;
alter table subscriptions rename column updated_at to atualizado_em;
alter table subscriptions rename column cycle to ciclo;
alter table subscriptions rename column payment_method to forma_de_pagamento;
alter table subscriptions rename column card_last4 to final_do_cartao;
alter table subscriptions rename column next_charge_at to proxima_cobranca;
alter table subscriptions rename column pending_charge_id to cobranca_pendente_id;
alter table billing_events rename column event_id to evento_id;
alter table billing_events rename column company_id to empresa_id;
alter table billing_events rename column event_type to tipo;
alter table billing_events rename column received_at to recebido_em;

-- Tables
alter table files rename to arquivos;
alter table subscriptions rename to assinaturas;
alter table diary_attendance rename to diario_presencas;
alter table diary_entries rename to diario_registros;
alter table companies rename to empresas;
alter table crew_members rename to equipe_pessoas;
alter table stages rename to etapas;
alter table stage_history rename to etapas_historico;
alter table billing_events rename to eventos_de_cobranca;
alter table entries rename to lancamentos;
alter table owner_links rename to links_do_dono;
alter table members rename to membros;
alter table projects rename to obras;
alter table sessions rename to sessoes;
alter table login_attempts rename to tentativas_login;
alter table users rename to usuarios;

-- Functions: names (owner and grants stay)
alter function current_company_id() rename to empresa_atual;
alter function current_user_id() rename to usuario_atual;
alter function current_plan(uuid) rename to plano_vigente;
alter function active_project_limit(uuid) rename to limite_de_obras;
alter function project_is_read_only(uuid, uuid) rename to obra_so_consulta;
alter function refuse_read_only_project_write() rename to recusar_obra_so_consulta;
alter function create_company_subscription() rename to criar_assinatura_da_empresa;
alter function check_active_project_limit() rename to conferir_limite_de_obras;
alter function require_company_owner() rename to exigir_dono_da_empresa;
alter function cancel_pro() rename to cancelar_o_pro;
alter function apply_billing_event(text, text, text, text, text, text, jsonb) rename to aplicar_evento_de_cobranca;
alter function owner_link_project(bytea, date) rename to obra_do_link;
alter function owner_link_photo(bytea, uuid) rename to foto_do_link;

-- Functions: the old bodies (as they were after migration 0017)
create or replace function public.aplicar_evento_de_cobranca(p_gateway text, p_evento_id text, p_tipo text, p_checkout_id text, p_assinatura_id text, p_cliente_id text, p_mudanca jsonb) RETURNS text
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid;
  v_inseridos integer;
  v_chave text;
begin
  if p_mudanca is null or jsonb_typeof(p_mudanca) <> 'object' then
    raise exception 'mudança inválida' using errcode = 'OB005';
  end if;
  for v_chave in select jsonb_object_keys(p_mudanca) loop
    if v_chave not in ('plano', 'situacao', 'teste_ate', 'pago_ate', 'proxima_cobranca', 'ciclo',
                       'forma_de_pagamento', 'final_do_cartao', 'cobranca_pendente_id') then
      raise exception 'campo não permitido: %', v_chave using errcode = 'OB005';
    end if;
  end loop;

  if p_assinatura_id is not null then
    select a.empresa_id into v_company
      from public.assinaturas a
     where a.gateway = p_gateway and a.gateway_assinatura_id = p_assinatura_id
       for update;
  end if;
  if v_company is null and p_checkout_id is not null then
    select a.empresa_id into v_company
      from public.assinaturas a
     where a.gateway = p_gateway and a.gateway_checkout_id = p_checkout_id
       for update;
  end if;

  insert into public.eventos_de_cobranca (gateway, evento_id, empresa_id, tipo)
  values (p_gateway, p_evento_id, v_company, p_tipo)
  on conflict (gateway, evento_id) do nothing;
  get diagnostics v_inseridos = row_count;
  if v_inseridos = 0 then
    return 'repetido';
  end if;
  if v_company is null then
    return 'sem_empresa';
  end if;

  update public.assinaturas a
     set gateway_assinatura_id = coalesce(p_assinatura_id, a.gateway_assinatura_id),
         gateway_cliente_id = coalesce(p_cliente_id, a.gateway_cliente_id),
         plano = case when p_mudanca ? 'plano' then (p_mudanca ->> 'plano')::public.plano else a.plano end,
         situacao = case when p_mudanca ? 'situacao'
                         then (p_mudanca ->> 'situacao')::public.situacao_assinatura else a.situacao end,
         teste_ate = case when p_mudanca ? 'teste_ate'
                          then coalesce(least(a.teste_ate, (p_mudanca ->> 'teste_ate')::timestamptz),
                                        a.teste_ate, (p_mudanca ->> 'teste_ate')::timestamptz)
                          else a.teste_ate end,
         pago_ate = case when p_mudanca ? 'pago_ate'
                         then (p_mudanca ->> 'pago_ate')::timestamptz else a.pago_ate end,
         proxima_cobranca = case when p_mudanca ? 'proxima_cobranca'
                                 then (p_mudanca ->> 'proxima_cobranca')::timestamptz
                                 else a.proxima_cobranca end,
         ciclo = case when p_mudanca ? 'ciclo' then p_mudanca ->> 'ciclo' else a.ciclo end,
         forma_de_pagamento = case when p_mudanca ? 'forma_de_pagamento'
                                   then p_mudanca ->> 'forma_de_pagamento' else a.forma_de_pagamento end,
         final_do_cartao = case when p_mudanca ? 'final_do_cartao'
                                then p_mudanca ->> 'final_do_cartao' else a.final_do_cartao end,
         cobranca_pendente_id = case when p_mudanca ? 'cobranca_pendente_id'
                                     then p_mudanca ->> 'cobranca_pendente_id' else a.cobranca_pendente_id end,
         atualizado_em = now()
   where a.empresa_id = v_company;
  return 'aplicado';
end
$$;

create or replace function public.cancelar_o_pro() RETURNS timestamp with time zone
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_empresa uuid := public.exigir_dono_da_empresa();
  v_ate timestamptz;
begin
  update public.assinaturas a
     set situacao = 'cancelada',
         pago_ate = case when a.situacao = 'teste' then a.teste_ate else a.pago_ate end,
         proxima_cobranca = null,
         cobranca_pendente_id = null,
         gateway_checkout_id = null,
         atualizado_em = now()
   where a.empresa_id = v_empresa
     and a.plano = 'pro'
     and a.situacao in ('teste', 'ativa', 'atrasada')
  returning a.pago_ate into v_ate;
  if not found then
    raise exception 'não há assinatura do Pro para cancelar' using errcode = 'OB005';
  end if;
  return v_ate;
end
$$;

create or replace function public.conferir_limite_de_obras() RETURNS trigger
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_limite integer;
  v_ativas integer;
begin
  if new.arquivada_em is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.arquivada_em is null then
    return new;
  end if;

  insert into public.assinaturas (empresa_id) values (new.empresa_id)
  on conflict (empresa_id) do nothing;
  perform 1 from public.assinaturas a where a.empresa_id = new.empresa_id for update;

  v_limite := public.limite_de_obras(new.empresa_id);
  if v_limite is null then
    return new;
  end if;
  select count(*) into v_ativas
    from public.obras o
   where o.empresa_id = new.empresa_id and o.arquivada_em is null and o.id <> new.id;
  if v_ativas >= v_limite then
    raise exception 'limite de obras ativas do plano: %', v_limite
      using errcode = 'OB001';
  end if;
  return new;
end
$$;

create or replace function public.criar_assinatura_da_empresa() RETURNS trigger
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
begin
  insert into public.assinaturas (empresa_id) values (new.id)
  on conflict (empresa_id) do nothing;
  return new;
end
$$;

create or replace function public.empresa_atual() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.empresa_id', true), '')::uuid $$;

create or replace function public.usuario_atual() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.usuario_id', true), '')::uuid $$;

create or replace function public.exigir_dono_da_empresa() RETURNS uuid
  language plpgsql STABLE
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_empresa uuid := public.empresa_atual();
begin
  if v_empresa is null or not exists (
    select 1 from public.membros m
     where m.empresa_id = v_empresa
       and m.usuario_id = public.usuario_atual()
       and m.papel = 'dono') then
    raise exception 'só o dono da conta muda o plano' using errcode = 'OB003';
  end if;
  return v_empresa;
end
$$;

create or replace function public.foto_do_link(p_token_hash bytea, p_arquivo_id uuid) RETURNS jsonb
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_empresa uuid;
  v_obra_id uuid;
  v_foto    jsonb;
  -- Valores de quem chamou, para devolver na saída (veja o topo do arquivo).
  v_ctx_empresa text := current_setting('app.empresa_id', true);
  v_ctx_usuario text := current_setting('app.usuario_id', true);
  v_resultado jsonb;
begin
  perform set_config('app.empresa_id', '', true);
  perform set_config('app.usuario_id', '', true);

  <<corpo>>
  begin
    if p_token_hash is null or length(p_token_hash) <> 32 or p_arquivo_id is null then
      exit corpo;
    end if;

    select l.empresa_id, l.obra_id into v_empresa, v_obra_id
      from public.links_do_dono l
     where l.token_hash = p_token_hash
       and l.revogado_em is null
       and l.vale_ate > now();
    if not found then
      exit corpo;
    end if;

    perform set_config('app.empresa_id', v_empresa::text, true);

    select jsonb_build_object(
             'chave', a.chave,
             'tipo', a.tipo,
             'chaveMiniatura', a.chave_miniatura,
             'tipoMiniatura', a.tipo_miniatura
           )
      into v_foto
      from public.arquivos a
      join public.obras o on o.empresa_id = a.empresa_id and o.id = a.obra_id
     where a.id = p_arquivo_id
       and a.empresa_id = v_empresa and a.obra_id = v_obra_id
       and a.excluido_em is null
       and o.arquivada_em is null;
    v_resultado := v_foto;
  end corpo;

  perform set_config('app.empresa_id', coalesce(v_ctx_empresa, ''), true);
  perform set_config('app.usuario_id', coalesce(v_ctx_usuario, ''), true);
  return v_resultado;
end
$$;

create or replace function public.limite_de_obras(p_empresa uuid) RETURNS integer
  language sql STABLE
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
  select case public.plano_vigente(p_empresa) when 'pro' then null else 3 end
$$;

create or replace function public.link_pix_subscription(p_gateway text, p_customer_id text, p_subscription_id text, p_cycle text) RETURNS void
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid := public.exigir_dono_da_empresa();
  v_status public.situacao_assinatura;
  v_subscription_id text;
  v_trial_ends_at timestamptz;
begin
  if p_cycle not in ('mensal', 'anual')
     or p_customer_id is null or length(p_customer_id) not between 1 and 200
     or p_subscription_id is null or length(p_subscription_id) not between 1 and 200 then
    raise exception 'invalid pix subscription' using errcode = 'OB005';
  end if;
  select a.situacao, a.gateway_assinatura_id, a.teste_ate into v_status, v_subscription_id, v_trial_ends_at
    from public.assinaturas a
   where a.empresa_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;
  if v_status in ('ativa', 'atrasada') then
    raise exception 'the Pro is already running' using errcode = 'OB005';
  end if;
  if v_status = 'teste' and v_trial_ends_at > now() and v_subscription_id is not null then
    raise exception 'a subscription is already linked' using errcode = 'OB005';
  end if;

  update public.assinaturas
     set gateway = p_gateway,
         gateway_cliente_id = p_customer_id,
         gateway_assinatura_id = p_subscription_id,
         ciclo = p_cycle,
         forma_de_pagamento = 'pix',
         atualizado_em = now()
   where empresa_id = v_company;
end
$$;

create or replace function public.obra_do_link(p_token_hash bytea, p_dias_antes date DEFAULT NULL::date) RETURNS jsonb
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_empresa  uuid;
  v_obra_id  uuid;
  v_nome     text;
  v_inicio   date;
  v_hoje     date := (now() at time zone 'America/Sao_Paulo')::date;
  v_antes    date;
  v_empresa_nome text;
  v_total    bigint;
  v_pct      integer;
  v_atualizado timestamptz;
  v_dias     jsonb;
  v_mais     boolean;
  -- Valores de quem chamou, para devolver na saída (veja o topo do arquivo).
  v_ctx_empresa text := current_setting('app.empresa_id', true);
  v_ctx_usuario text := current_setting('app.usuario_id', true);
  v_resultado jsonb;
begin
  perform set_config('app.empresa_id', '', true);
  perform set_config('app.usuario_id', '', true);

  <<corpo>>
  begin
    if p_token_hash is null or length(p_token_hash) <> 32 then
      exit corpo;
    end if;

    select l.empresa_id, l.obra_id into v_empresa, v_obra_id
      from public.links_do_dono l
     where l.token_hash = p_token_hash
       and l.revogado_em is null
       and l.vale_ate > now();
    if not found then
      exit corpo;
    end if;

    -- Daqui em diante, as políticas de sempre: só a empresa do link.
    perform set_config('app.empresa_id', v_empresa::text, true);

    select o.nome, o.inicio
      into v_nome, v_inicio
      from public.obras o
     where o.id = v_obra_id and o.empresa_id = v_empresa and o.arquivada_em is null;
    if not found then
      exit corpo;
    end if;

    select e.nome into v_empresa_nome from public.empresas e where e.id = v_empresa;

    select coalesce(sum(l.valor_centavos), 0)::bigint into v_total
      from public.lancamentos l
     where l.empresa_id = v_empresa and l.obra_id = v_obra_id
       and l.tipo = 'despesa' and l.excluido_em is null;

    -- Mesma regra de percentualDaObra (src/domain/rules/stages.ts): soma de
    -- peso × percentual ÷ 100 para baixo; 100 só com todas as etapas em 100.
    select case
             when count(*) = 0 then null
             when least(100, sum(et.peso * et.percentual_concluido) / 100) = 100
                  and bool_or(et.percentual_concluido < 100) then 99
             else least(100, sum(et.peso * et.percentual_concluido) / 100)
           end
      into v_pct
      from public.etapas et
     where et.empresa_id = v_empresa and et.obra_id = v_obra_id and et.arquivada_em is null;

    select greatest(
             (select max(greatest(l.criado_em, coalesce(l.alterado_em, l.criado_em)))
                from public.lancamentos l
               where l.empresa_id = v_empresa and l.obra_id = v_obra_id and l.excluido_em is null),
             (select max(greatest(d.criado_em, coalesce(d.alterado_em, d.criado_em)))
                from public.diario_registros d
               where d.empresa_id = v_empresa and d.obra_id = v_obra_id),
             (select max(greatest(et.criado_em, coalesce(et.alterado_em, et.criado_em)))
                from public.etapas et
               where et.empresa_id = v_empresa and et.obra_id = v_obra_id and et.arquivada_em is null),
             (select max(a.criado_em)
                from public.arquivos a
               where a.empresa_id = v_empresa and a.obra_id = v_obra_id and a.excluido_em is null)
           )
      into v_atualizado;

    v_antes := least(coalesce(p_dias_antes, v_hoje + 1), v_hoje + 1);
    if v_antes <= date '2000-01-01' then
      v_dias := '[]'::jsonb;
      v_mais := false;
    else
      with pagina as (
        select d.id, d.data, d.clima, d.equipe, d.servicos
          from public.diario_registros d
         where d.empresa_id = v_empresa and d.obra_id = v_obra_id and d.data < v_antes
         order by d.data desc
         limit 11
      )
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'data', p.data,
                 'clima', p.clima,
                 'equipe', p.equipe,
                 'servicos', p.servicos,
                 -- Só a função e quantas pessoas em cada uma, nunca o nome
                 -- (decisão do Héber, 18/12): obramed_link nem lê equipe_pessoas.
                 'funcoes', coalesce((
                   select jsonb_agg(
                            jsonb_build_object('funcao', f.funcao, 'quantidade', f.quantidade)
                            order by f.quantidade desc, f.funcao
                          )
                     from (
                       select pr.funcao, count(*)::integer as quantidade
                         from public.diario_presencas pr
                        where pr.empresa_id = v_empresa and pr.registro_id = p.id
                        group by pr.funcao
                     ) f
                 ), '[]'::jsonb),
                 'fotos', coalesce((
                   select jsonb_agg(a.id order by a.criado_em)
                     from public.arquivos a
                    where a.empresa_id = v_empresa and a.obra_id = v_obra_id
                      and a.excluido_em is null
                      and a.data_do_diario = p.data
                 ), '[]'::jsonb)
               ) order by p.data desc
             ) filter (where p.n <= 10), '[]'::jsonb),
             count(*) > 10
        into v_dias, v_mais
        from (select pagina.*, row_number() over (order by pagina.data desc) as n from pagina) p;
    end if;

    v_resultado := jsonb_build_object(
      'obra', v_nome,
      'empresa', v_empresa_nome,
      'inicio', v_inicio,
      'percentual', v_pct,
      'totalGastoCentavos', v_total,
      'atualizadoEm', v_atualizado,
      'dias', v_dias,
      'maisDias', v_mais
    );
  end corpo;

  perform set_config('app.empresa_id', coalesce(v_ctx_empresa, ''), true);
  perform set_config('app.usuario_id', coalesce(v_ctx_usuario, ''), true);
  return v_resultado;
end
$$;

create or replace function public.obra_so_consulta(p_empresa uuid, p_obra uuid) RETURNS boolean
  language sql STABLE
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
  select coalesce(
    (select r.posicao > public.limite_de_obras(p_empresa)
       from (select o.id, row_number() over (order by o.criado_em, o.id) as posicao
               from public.obras o
              where o.empresa_id = p_empresa and o.arquivada_em is null) r
      where r.id = p_obra),
    false)
$$;

create or replace function public.plano_vigente(p_empresa uuid) RETURNS public.plano
  language sql STABLE
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
  select coalesce(
    (select 'pro'::public.plano
       from public.assinaturas a
      where a.empresa_id = p_empresa
        and a.plano = 'pro'
        and ((a.situacao = 'teste' and a.teste_ate > now())
          or (a.pago_ate is not null
              and a.pago_ate + case when a.situacao = 'cancelada' then interval '0 days'
                                    else interval '3 days' end > now()))),
    'free'::public.plano)
$$;

create or replace function public.recusar_obra_so_consulta() RETURNS trigger
  language plpgsql
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_empresa uuid;
  v_obra uuid;
begin
  if tg_table_name = 'obras' then
    -- Arquivar (ou mexer numa obra já arquivada) não é bloqueado.
    if new.arquivada_em is not null then
      return new;
    end if;
    v_empresa := old.empresa_id;
    v_obra := old.id;
  else
    v_empresa := new.empresa_id;
    v_obra := new.obra_id;
  end if;

  if public.obra_so_consulta(v_empresa, v_obra) then
    raise exception 'obra só para consulta no plano atual'
      using errcode = 'OB002';
  end if;
  return new;
end
$$;

create or replace function public.start_pro_checkout(p_gateway text, p_checkout_id text) RETURNS void
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid := public.exigir_dono_da_empresa();
begin
  perform 1
    from public.assinaturas a
   where a.empresa_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;

  update public.assinaturas
     set gateway = p_gateway,
         gateway_checkout_id = p_checkout_id,
         atualizado_em = now()
   where empresa_id = v_company;
end
$$;

create or replace function public.start_pro_trial() RETURNS timestamp with time zone
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid := public.exigir_dono_da_empresa();
  v_trial_ends_at timestamptz;
  v_end timestamptz :=
    ((now() at time zone 'America/Sao_Paulo')::date + 13 + time '23:59:59.999') at time zone 'America/Sao_Paulo';
begin
  select a.teste_ate into v_trial_ends_at
    from public.assinaturas a
   where a.empresa_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;
  if v_trial_ends_at is not null then
    raise exception 'the Pro trial was already used' using errcode = 'OB004';
  end if;
  if public.plano_vigente(v_company) = 'pro' then
    raise exception 'the account is already on Pro' using errcode = 'OB005';
  end if;

  update public.assinaturas
     set plano = 'pro',
         situacao = 'teste',
         teste_ate = v_end,
         pago_ate = null,
         proxima_cobranca = null,
         ciclo = null,
         forma_de_pagamento = null,
         final_do_cartao = null,
         cobranca_pendente_id = null,
         atualizado_em = now()
   where empresa_id = v_company;
  return v_end;
end
$$;

-- The dropped function, with its owner and grants (migration 0011).
create function public.iniciar_checkout_do_pro(p_gateway text, p_checkout_id text, p_com_teste boolean) RETURNS void
  language plpgsql SECURITY DEFINER
  set search_path TO 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_empresa uuid := public.exigir_dono_da_empresa();
  v_teste_ate timestamptz;
begin
  select a.teste_ate into v_teste_ate
    from public.assinaturas a
   where a.empresa_id = v_empresa
     for update;
  if not found then
    raise exception 'empresa sem assinatura' using errcode = 'OB005';
  end if;
  if p_com_teste and v_teste_ate is not null then
    raise exception 'o teste do Pro já foi usado' using errcode = 'OB004';
  end if;

  update public.assinaturas
     set gateway = p_gateway,
         gateway_checkout_id = p_checkout_id,
         atualizado_em = now()
   where empresa_id = v_empresa;
end
$$;
revoke all on function iniciar_checkout_do_pro(text, text, boolean) from public;
grant execute on function iniciar_checkout_do_pro(text, text, boolean) to obramed_app;
grant create on schema public to obramed_cobranca;
alter function iniciar_checkout_do_pro(text, text, boolean) owner to obramed_cobranca;
revoke create on schema public from obramed_cobranca;

commit;
