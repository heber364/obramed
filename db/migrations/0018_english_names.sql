-- English names for tables, columns, functions, policies, indexes and triggers
-- (issue 150, step 3; also finishes issue 208).
--
-- This migration only renames. No data changes, no column is dropped, nothing
-- behaves differently, with one exception: the old checkout function that nothing
-- calls anymore is dropped (issue 208, contract step 2).
--
-- Kept on purpose: stored values ('teste', 'ativa', 'dono'...), role names,
-- the migration runner table (_migracoes), function parameter names
-- (p_empresa...: create or replace cannot rename them) and the JSON keys
-- returned by the owner link functions.
--
-- Functions are renamed with "alter function ... rename" (it keeps the owner
-- and the grants) and then every body is recreated, because a body is plain
-- text that still names the old tables.

-- Since release 0.2.x nothing calls it (it was replaced by start_pro_checkout).
drop function iniciar_checkout_do_pro(text, text, boolean);

-- Types
alter type plano rename to plan;
alter type situacao_assinatura rename to subscription_status;

-- Tables
alter table arquivos rename to files;
alter table assinaturas rename to subscriptions;
alter table diario_presencas rename to diary_attendance;
alter table diario_registros rename to diary_entries;
alter table empresas rename to companies;
alter table equipe_pessoas rename to crew_members;
alter table etapas rename to stages;
alter table etapas_historico rename to stage_history;
alter table eventos_de_cobranca rename to billing_events;
alter table lancamentos rename to entries;
alter table links_do_dono rename to owner_links;
alter table membros rename to members;
alter table obras rename to projects;
alter table sessoes rename to sessions;
alter table tentativas_login rename to login_attempts;
alter table usuarios rename to users;

-- Columns
alter table companies rename column nome to name;
alter table companies rename column criado_em to created_at;
alter table users rename column nome to name;
alter table users rename column senha_hash to password_hash;
alter table users rename column criado_em to created_at;
alter table members rename column empresa_id to company_id;
alter table members rename column usuario_id to user_id;
alter table members rename column papel to role;
alter table members rename column criado_em to created_at;
alter table sessions rename column usuario_id to user_id;
alter table sessions rename column empresa_id to company_id;
alter table sessions rename column expira_em to expires_at;
alter table sessions rename column criado_em to created_at;
alter table login_attempts rename column chave to key;
alter table login_attempts rename column criado_em to created_at;
alter table projects rename column empresa_id to company_id;
alter table projects rename column criado_em to created_at;
alter table projects rename column arquivada_em to archived_at;
alter table projects rename column nome to name;
alter table projects rename column endereco to address;
alter table projects rename column inicio to start_date;
alter table projects rename column valor_previsto_centavos to budget_cents;
alter table projects rename column criada_por to created_by;
alter table entries rename column empresa_id to company_id;
alter table entries rename column criado_por to created_by;
alter table entries rename column criado_em to created_at;
alter table entries rename column alterado_por to updated_by;
alter table entries rename column alterado_em to updated_at;
alter table entries rename column excluido_por to deleted_by;
alter table entries rename column excluido_em to deleted_at;
alter table entries rename column obra_id to project_id;
alter table entries rename column etapa_id to stage_id;
alter table entries rename column tipo to kind;
alter table entries rename column categoria to category;
alter table entries rename column valor_centavos to amount_cents;
alter table entries rename column data to entry_date;
alter table entries rename column descricao to description;
alter table stages rename column empresa_id to company_id;
alter table stages rename column criado_por to created_by;
alter table stages rename column criado_em to created_at;
alter table stages rename column alterado_por to updated_by;
alter table stages rename column alterado_em to updated_at;
alter table stages rename column arquivada_por to archived_by;
alter table stages rename column arquivada_em to archived_at;
alter table stages rename column obra_id to project_id;
alter table stages rename column nome to name;
alter table stages rename column ordem to position;
alter table stages rename column peso to weight;
alter table stages rename column percentual_concluido to percent_done;
alter table stage_history rename column empresa_id to company_id;
alter table stage_history rename column criado_por to created_by;
alter table stage_history rename column criado_em to created_at;
alter table stage_history rename column etapa_id to stage_id;
alter table stage_history rename column de to from_percent;
alter table stage_history rename column para to to_percent;
alter table diary_entries rename column empresa_id to company_id;
alter table diary_entries rename column criado_por to created_by;
alter table diary_entries rename column criado_em to created_at;
alter table diary_entries rename column alterado_por to updated_by;
alter table diary_entries rename column alterado_em to updated_at;
alter table diary_entries rename column obra_id to project_id;
alter table diary_entries rename column data to entry_date;
alter table diary_entries rename column clima to weather;
alter table diary_entries rename column equipe to crew_count;
alter table diary_entries rename column servicos to work_done;
alter table diary_attendance rename column empresa_id to company_id;
alter table diary_attendance rename column registro_id to diary_entry_id;
alter table diary_attendance rename column pessoa_id to crew_member_id;
alter table diary_attendance rename column funcao to job_role;
alter table crew_members rename column empresa_id to company_id;
alter table crew_members rename column criado_em to created_at;
alter table crew_members rename column arquivada_em to archived_at;
alter table crew_members rename column nome to name;
alter table crew_members rename column funcao to job_role;
alter table files rename column empresa_id to company_id;
alter table files rename column criado_por to created_by;
alter table files rename column criado_em to created_at;
alter table files rename column excluido_por to deleted_by;
alter table files rename column excluido_em to deleted_at;
alter table files rename column obra_id to project_id;
alter table files rename column chave to blob_key;
alter table files rename column chave_miniatura to thumbnail_key;
alter table files rename column tipo to content_type;
alter table files rename column tipo_miniatura to thumbnail_content_type;
alter table files rename column tamanho to size_bytes;
alter table files rename column tamanho_miniatura to thumbnail_size_bytes;
alter table files rename column largura to width;
alter table files rename column altura to height;
alter table files rename column data_do_diario to diary_date;
alter table owner_links rename column empresa_id to company_id;
alter table owner_links rename column criado_por to created_by;
alter table owner_links rename column criado_em to created_at;
alter table owner_links rename column obra_id to project_id;
alter table owner_links rename column vale_ate to valid_until;
alter table owner_links rename column revogado_por to revoked_by;
alter table owner_links rename column revogado_em to revoked_at;
alter table subscriptions rename column empresa_id to company_id;
alter table subscriptions rename column plano to plan;
alter table subscriptions rename column situacao to status;
alter table subscriptions rename column teste_ate to trial_ends_at;
alter table subscriptions rename column pago_ate to paid_until;
alter table subscriptions rename column gateway_cliente_id to gateway_customer_id;
alter table subscriptions rename column gateway_assinatura_id to gateway_subscription_id;
alter table subscriptions rename column atualizado_em to updated_at;
alter table subscriptions rename column ciclo to cycle;
alter table subscriptions rename column forma_de_pagamento to payment_method;
alter table subscriptions rename column final_do_cartao to card_last4;
alter table subscriptions rename column proxima_cobranca to next_charge_at;
alter table subscriptions rename column cobranca_pendente_id to pending_charge_id;
alter table billing_events rename column evento_id to event_id;
alter table billing_events rename column empresa_id to company_id;
alter table billing_events rename column tipo to event_type;
alter table billing_events rename column recebido_em to received_at;

alter sequence tentativas_login_id_seq rename to login_attempts_id_seq;

-- Constraints (the index behind a primary key or unique constraint is renamed with it)
alter table users rename constraint usuarios_email_minusculo to users_email_lowercase;
alter table users rename constraint usuarios_pkey to users_pkey;
alter table sessions rename constraint sessoes_membro_fk to sessions_member_fk;
alter table sessions rename constraint sessoes_pkey to sessions_pkey;
alter table sessions rename constraint sessoes_usuario_id_fkey to sessions_user_id_fkey;
alter table login_attempts rename constraint tentativas_login_pkey to login_attempts_pkey;
alter table companies rename constraint empresas_pkey to companies_pkey;
alter table members rename constraint membros_empresa_id_fkey to members_company_id_fkey;
alter table members rename constraint membros_papel_check to members_role_check;
alter table members rename constraint membros_pkey to members_pkey;
alter table members rename constraint membros_usuario_id_fkey to members_user_id_fkey;
alter table projects rename constraint obras_criada_por_fkey to projects_created_by_fkey;
alter table projects rename constraint obras_empresa_id_fkey to projects_company_id_fkey;
alter table projects rename constraint obras_empresa_id_unico to projects_company_id_unique;
alter table projects rename constraint obras_endereco_check to projects_address_check;
alter table projects rename constraint obras_nome_check to projects_name_check;
alter table projects rename constraint obras_pkey to projects_pkey;
alter table projects rename constraint obras_valor_previsto_centavos_check to projects_budget_cents_check;
alter table entries rename constraint lancamentos_alterado_por_fkey to entries_updated_by_fkey;
alter table entries rename constraint lancamentos_categoria_do_tipo to entries_category_by_kind;
alter table entries rename constraint lancamentos_criado_por_fkey to entries_created_by_fkey;
alter table entries rename constraint lancamentos_descricao_check to entries_description_check;
alter table entries rename constraint lancamentos_empresa_id_fkey to entries_company_id_fkey;
alter table entries rename constraint lancamentos_etapa_da_obra to entries_stage_in_project;
alter table entries rename constraint lancamentos_etapa_so_em_despesa to entries_stage_only_on_expense;
alter table entries rename constraint lancamentos_excluido_por_fkey to entries_deleted_by_fkey;
alter table entries rename constraint lancamentos_obra_da_empresa to entries_project_in_company;
alter table entries rename constraint lancamentos_pkey to entries_pkey;
alter table entries rename constraint lancamentos_tipo_check to entries_kind_check;
alter table entries rename constraint lancamentos_valor_centavos_check to entries_amount_cents_check;
alter table stages rename constraint etapas_alterado_por_fkey to stages_updated_by_fkey;
alter table stages rename constraint etapas_arquivada_por_fkey to stages_archived_by_fkey;
alter table stages rename constraint etapas_criado_por_fkey to stages_created_by_fkey;
alter table stages rename constraint etapas_empresa_id_fkey to stages_company_id_fkey;
alter table stages rename constraint etapas_empresa_id_unico to stages_company_id_unique;
alter table stages rename constraint etapas_nome_check to stages_name_check;
alter table stages rename constraint etapas_obra_da_empresa to stages_project_in_company;
alter table stages rename constraint etapas_obra_e_empresa_unico to stages_company_project_id_unique;
alter table stages rename constraint etapas_ordem_check to stages_position_check;
alter table stages rename constraint etapas_percentual_concluido_check to stages_percent_done_check;
alter table stages rename constraint etapas_peso_check to stages_weight_check;
alter table stages rename constraint etapas_pkey to stages_pkey;
alter table stage_history rename constraint etapas_historico_criado_por_fkey to stage_history_created_by_fkey;
alter table stage_history rename constraint etapas_historico_de_check to stage_history_from_percent_check;
alter table stage_history rename constraint etapas_historico_empresa_id_fkey to stage_history_company_id_fkey;
alter table stage_history rename constraint etapas_historico_etapa_da_empresa to stage_history_stage_in_company;
alter table stage_history rename constraint etapas_historico_muda to stage_history_changes;
alter table stage_history rename constraint etapas_historico_para_check to stage_history_to_percent_check;
alter table stage_history rename constraint etapas_historico_pkey to stage_history_pkey;
alter table diary_entries rename constraint diario_obra_da_empresa to diary_entries_project_in_company;
alter table diary_entries rename constraint diario_registros_alterado_por_fkey to diary_entries_updated_by_fkey;
alter table diary_entries rename constraint diario_registros_clima_check to diary_entries_weather_check;
alter table diary_entries rename constraint diario_registros_criado_por_fkey to diary_entries_created_by_fkey;
alter table diary_entries rename constraint diario_registros_empresa_id_fkey to diary_entries_company_id_fkey;
alter table diary_entries rename constraint diario_registros_empresa_id_unico to diary_entries_company_id_unique;
alter table diary_entries rename constraint diario_registros_equipe_check to diary_entries_crew_count_check;
alter table diary_entries rename constraint diario_registros_pkey to diary_entries_pkey;
alter table diary_entries rename constraint diario_registros_servicos_check to diary_entries_work_done_check;
alter table diary_entries rename constraint diario_um_por_dia to diary_one_per_day;
alter table files rename constraint arquivos_altura_check to files_height_check;
alter table files rename constraint arquivos_chave_check to files_blob_key_check;
alter table files rename constraint arquivos_chave_key to files_blob_key_key;
alter table files rename constraint arquivos_chave_miniatura_key to files_thumbnail_key_key;
alter table files rename constraint arquivos_check to files_check;
alter table files rename constraint arquivos_criado_por_fkey to files_created_by_fkey;
alter table files rename constraint arquivos_da_obra_unico to files_company_project_id_unique;
alter table files rename constraint arquivos_data_do_diario_valida to files_diary_date_valid;
alter table files rename constraint arquivos_empresa_id_fkey to files_company_id_fkey;
alter table files rename constraint arquivos_empresa_id_unico to files_company_id_unique;
alter table files rename constraint arquivos_excluido_por_fkey to files_deleted_by_fkey;
alter table files rename constraint arquivos_largura_check to files_width_check;
alter table files rename constraint arquivos_obra_da_empresa to files_project_in_company;
alter table files rename constraint arquivos_pkey to files_pkey;
alter table files rename constraint arquivos_tamanho_check to files_size_bytes_check;
alter table files rename constraint arquivos_tamanho_miniatura_check to files_thumbnail_size_bytes_check;
alter table files rename constraint arquivos_tipo_check to files_content_type_check;
alter table files rename constraint arquivos_tipo_miniatura_check to files_thumbnail_content_type_check;
alter table owner_links rename constraint links_do_dono_criado_por_fkey to owner_links_created_by_fkey;
alter table owner_links rename constraint links_do_dono_empresa_id_fkey to owner_links_company_id_fkey;
alter table owner_links rename constraint links_do_dono_obra_da_empresa to owner_links_project_in_company;
alter table owner_links rename constraint links_do_dono_pkey to owner_links_pkey;
alter table owner_links rename constraint links_do_dono_revogado_por_fkey to owner_links_revoked_by_fkey;
alter table owner_links rename constraint links_do_dono_token_hash_check to owner_links_token_hash_check;
alter table owner_links rename constraint links_do_dono_token_hash_key to owner_links_token_hash_key;
alter table owner_links rename constraint links_do_dono_validade to owner_links_validity;
alter table crew_members rename constraint equipe_pessoas_empresa_id_fkey to crew_members_company_id_fkey;
alter table crew_members rename constraint equipe_pessoas_funcao_check to crew_members_job_role_check;
alter table crew_members rename constraint equipe_pessoas_id_da_empresa to crew_members_company_id_unique;
alter table crew_members rename constraint equipe_pessoas_nome_check to crew_members_name_check;
alter table crew_members rename constraint equipe_pessoas_pkey to crew_members_pkey;
alter table diary_attendance rename constraint diario_presencas_funcao_check to diary_attendance_job_role_check;
alter table diary_attendance rename constraint diario_presencas_pessoa_da_empresa to diary_attendance_member_in_company;
alter table diary_attendance rename constraint diario_presencas_pkey to diary_attendance_pkey;
alter table diary_attendance rename constraint diario_presencas_registro_da_empresa to diary_attendance_entry_in_company;
alter table subscriptions rename constraint assinaturas_ciclo_check to subscriptions_cycle_check;
alter table subscriptions rename constraint assinaturas_cobranca_pendente_id_check to subscriptions_pending_charge_id_check;
alter table subscriptions rename constraint assinaturas_empresa_id_fkey to subscriptions_company_id_fkey;
alter table subscriptions rename constraint assinaturas_final_do_cartao_check to subscriptions_card_last4_check;
alter table subscriptions rename constraint assinaturas_forma_de_pagamento_check to subscriptions_payment_method_check;
alter table subscriptions rename constraint assinaturas_gateway_assinatura_id_check to subscriptions_gateway_subscription_id_check;
alter table subscriptions rename constraint assinaturas_gateway_assinatura_id_key to subscriptions_gateway_subscription_id_key;
alter table subscriptions rename constraint assinaturas_gateway_check to subscriptions_gateway_check;
alter table subscriptions rename constraint assinaturas_gateway_checkout_id_check to subscriptions_gateway_checkout_id_check;
alter table subscriptions rename constraint assinaturas_gateway_checkout_id_key to subscriptions_gateway_checkout_id_key;
alter table subscriptions rename constraint assinaturas_gateway_cliente_id_check to subscriptions_gateway_customer_id_check;
alter table subscriptions rename constraint assinaturas_pkey to subscriptions_pkey;
alter table subscriptions rename constraint assinaturas_teste_com_fim to subscriptions_trial_has_end;
alter table billing_events rename constraint eventos_de_cobranca_empresa_id_fkey to billing_events_company_id_fkey;
alter table billing_events rename constraint eventos_de_cobranca_evento_id_check to billing_events_event_id_check;
alter table billing_events rename constraint eventos_de_cobranca_gateway_check to billing_events_gateway_check;
alter table billing_events rename constraint eventos_de_cobranca_pkey to billing_events_pkey;
alter table billing_events rename constraint eventos_de_cobranca_tipo_check to billing_events_event_type_check;

-- Indexes
alter index arquivos_obra rename to files_by_project;
alter index arquivos_obra_dia rename to files_by_project_day;
alter index diario_presencas_pessoa rename to diary_attendance_crew_member;
alter index equipe_pessoas_ativas rename to crew_members_active;
alter index etapas_obra_ordem rename to stages_project_position;
alter index etapas_historico_etapa rename to stage_history_stage;
alter index lancamentos_obra_data rename to entries_project_date;
alter index lancamentos_obra_etapa rename to entries_project_stage;
alter index links_do_dono_um_ativo rename to owner_links_one_active;
alter index membros_usuario rename to members_user;
alter index obras_empresa rename to projects_company;
alter index obras_empresa_ativas rename to projects_company_active;
alter index sessoes_usuario rename to sessions_user;
alter index tentativas_login_chave_data rename to login_attempts_key_date;
alter index usuarios_email_unico rename to users_email_unique;

-- Triggers
alter trigger arquivos_so_consulta on files rename to files_read_only;
alter trigger diario_registros_so_consulta on diary_entries rename to diary_entries_read_only;
alter trigger empresas_criar_assinatura on companies rename to companies_create_subscription;
alter trigger etapas_so_consulta on stages rename to stages_read_only;
alter trigger lancamentos_so_consulta on entries rename to entries_read_only;
alter trigger obras_limite_ao_criar on projects rename to projects_limit_on_create;
alter trigger obras_limite_ao_desarquivar on projects rename to projects_limit_on_unarchive;
alter trigger obras_so_consulta on projects rename to projects_read_only;

-- Policies
alter policy arquivos_isolamento on files rename to files_isolation;
alter policy assinaturas_cobranca on subscriptions rename to subscriptions_billing;
alter policy assinaturas_leitura on subscriptions rename to subscriptions_read;
alter policy diario_presencas_isolamento on diary_attendance rename to diary_attendance_isolation;
alter policy diario_registros_isolamento on diary_entries rename to diary_entries_isolation;
alter policy empresas_isolamento on companies rename to companies_isolation;
alter policy equipe_pessoas_isolamento on crew_members rename to crew_members_isolation;
alter policy etapas_isolamento on stages rename to stages_isolation;
alter policy etapas_historico_isolamento on stage_history rename to stage_history_isolation;
alter policy eventos_de_cobranca_cobranca on billing_events rename to billing_events_billing;
alter policy lancamentos_isolamento on entries rename to entries_isolation;
alter policy links_do_dono_isolamento on owner_links rename to owner_links_isolation;
alter policy links_do_dono_pelo_hash on owner_links rename to owner_links_by_hash;
alter policy membros_alteracao on members rename to members_update;
alter policy membros_escrita on members rename to members_insert;
alter policy membros_leitura on members rename to members_read;
alter policy membros_remocao on members rename to members_delete;
alter policy obras_isolamento on projects rename to projects_isolation;

-- Functions: names (owner and grants stay)
alter function empresa_atual() rename to current_company_id;
alter function usuario_atual() rename to current_user_id;
alter function plano_vigente(uuid) rename to current_plan;
alter function limite_de_obras(uuid) rename to active_project_limit;
alter function obra_so_consulta(uuid, uuid) rename to project_is_read_only;
alter function recusar_obra_so_consulta() rename to refuse_read_only_project_write;
alter function criar_assinatura_da_empresa() rename to create_company_subscription;
alter function conferir_limite_de_obras() rename to check_active_project_limit;
alter function exigir_dono_da_empresa() rename to require_company_owner;
alter function cancelar_o_pro() rename to cancel_pro;
alter function aplicar_evento_de_cobranca(text, text, text, text, text, text, jsonb) rename to apply_billing_event;
alter function obra_do_link(bytea, date) rename to owner_link_project;
alter function foto_do_link(bytea, uuid) rename to owner_link_photo;

-- Functions: bodies
create or replace function current_company_id() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.company_id', true), '')::uuid $$;

create or replace function current_user_id() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create or replace function current_plan(p_empresa uuid) returns public.plan
  language sql stable
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
  select coalesce(
    (select 'pro'::public.plan
       from public.subscriptions s
      where s.company_id = p_empresa
        and s.plan = 'pro'
        and ((s.status = 'teste' and s.trial_ends_at > now())
          or (s.paid_until is not null
              and s.paid_until + case when s.status = 'cancelada' then interval '0 days'
                                      else interval '3 days' end > now()))),
    'free'::public.plan)
$$;

create or replace function active_project_limit(p_empresa uuid) returns integer
  language sql stable
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
  select case public.current_plan(p_empresa) when 'pro' then null else 3 end
$$;

create or replace function project_is_read_only(p_empresa uuid, p_obra uuid) returns boolean
  language sql stable
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
  select coalesce(
    (select r.position > public.active_project_limit(p_empresa)
       from (select p.id, row_number() over (order by p.created_at, p.id) as position
               from public.projects p
              where p.company_id = p_empresa and p.archived_at is null) r
      where r.id = p_obra),
    false)
$$;

create or replace function refuse_read_only_project_write() returns trigger
  language plpgsql
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid;
  v_project uuid;
begin
  if tg_table_name = 'projects' then
    -- Archiving (or touching an already archived project) is not blocked.
    if new.archived_at is not null then
      return new;
    end if;
    v_company := old.company_id;
    v_project := old.id;
  else
    v_company := new.company_id;
    v_project := new.project_id;
  end if;

  if public.project_is_read_only(v_company, v_project) then
    raise exception 'obra só para consulta no plano atual'
      using errcode = 'OB002';
  end if;
  return new;
end
$$;

create or replace function create_company_subscription() returns trigger
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
begin
  insert into public.subscriptions (company_id) values (new.id)
  on conflict (company_id) do nothing;
  return new;
end
$$;

create or replace function check_active_project_limit() returns trigger
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_limit integer;
  v_active integer;
begin
  if new.archived_at is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.archived_at is null then
    return new;
  end if;

  insert into public.subscriptions (company_id) values (new.company_id)
  on conflict (company_id) do nothing;
  perform 1 from public.subscriptions s where s.company_id = new.company_id for update;

  v_limit := public.active_project_limit(new.company_id);
  if v_limit is null then
    return new;
  end if;
  select count(*) into v_active
    from public.projects p
   where p.company_id = new.company_id and p.archived_at is null and p.id <> new.id;
  if v_active >= v_limit then
    raise exception 'limite de obras ativas do plano: %', v_limit
      using errcode = 'OB001';
  end if;
  return new;
end
$$;

create or replace function require_company_owner() returns uuid
  language plpgsql stable
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid := public.current_company_id();
begin
  if v_company is null or not exists (
    select 1 from public.members m
     where m.company_id = v_company
       and m.user_id = public.current_user_id()
       and m.role = 'dono') then
    raise exception 'só o dono da conta muda o plano' using errcode = 'OB003';
  end if;
  return v_company;
end
$$;

create or replace function cancel_pro() returns timestamp with time zone
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid := public.require_company_owner();
  v_until timestamptz;
begin
  update public.subscriptions s
     set status = 'cancelada',
         paid_until = case when s.status = 'teste' then s.trial_ends_at else s.paid_until end,
         next_charge_at = null,
         pending_charge_id = null,
         gateway_checkout_id = null,
         updated_at = now()
   where s.company_id = v_company
     and s.plan = 'pro'
     and s.status in ('teste', 'ativa', 'atrasada')
  returning s.paid_until into v_until;
  if not found then
    raise exception 'não há assinatura do Pro para cancelar' using errcode = 'OB005';
  end if;
  return v_until;
end
$$;

-- The keys of p_mudanca are column names of subscriptions (checked against an allow-list).
create or replace function apply_billing_event(
  p_gateway text, p_evento_id text, p_tipo text, p_checkout_id text, p_assinatura_id text,
  p_cliente_id text, p_mudanca jsonb) returns text
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid;
  v_inserted integer;
  v_key text;
begin
  if p_mudanca is null or jsonb_typeof(p_mudanca) <> 'object' then
    raise exception 'mudança inválida' using errcode = 'OB005';
  end if;
  for v_key in select jsonb_object_keys(p_mudanca) loop
    if v_key not in ('plan', 'status', 'trial_ends_at', 'paid_until', 'next_charge_at', 'cycle',
                     'payment_method', 'card_last4', 'pending_charge_id') then
      raise exception 'campo não permitido: %', v_key using errcode = 'OB005';
    end if;
  end loop;

  if p_assinatura_id is not null then
    select s.company_id into v_company
      from public.subscriptions s
     where s.gateway = p_gateway and s.gateway_subscription_id = p_assinatura_id
       for update;
  end if;
  if v_company is null and p_checkout_id is not null then
    select s.company_id into v_company
      from public.subscriptions s
     where s.gateway = p_gateway and s.gateway_checkout_id = p_checkout_id
       for update;
  end if;

  insert into public.billing_events (gateway, event_id, company_id, event_type)
  values (p_gateway, p_evento_id, v_company, p_tipo)
  on conflict (gateway, event_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return 'repetido';
  end if;
  if v_company is null then
    return 'sem_empresa';
  end if;

  update public.subscriptions s
     set gateway_subscription_id = coalesce(p_assinatura_id, s.gateway_subscription_id),
         gateway_customer_id = coalesce(p_cliente_id, s.gateway_customer_id),
         plan = case when p_mudanca ? 'plan' then (p_mudanca ->> 'plan')::public.plan else s.plan end,
         status = case when p_mudanca ? 'status'
                       then (p_mudanca ->> 'status')::public.subscription_status else s.status end,
         trial_ends_at = case when p_mudanca ? 'trial_ends_at'
                              then coalesce(least(s.trial_ends_at, (p_mudanca ->> 'trial_ends_at')::timestamptz),
                                            s.trial_ends_at, (p_mudanca ->> 'trial_ends_at')::timestamptz)
                              else s.trial_ends_at end,
         paid_until = case when p_mudanca ? 'paid_until'
                           then (p_mudanca ->> 'paid_until')::timestamptz else s.paid_until end,
         next_charge_at = case when p_mudanca ? 'next_charge_at'
                               then (p_mudanca ->> 'next_charge_at')::timestamptz
                               else s.next_charge_at end,
         cycle = case when p_mudanca ? 'cycle' then p_mudanca ->> 'cycle' else s.cycle end,
         payment_method = case when p_mudanca ? 'payment_method'
                               then p_mudanca ->> 'payment_method' else s.payment_method end,
         card_last4 = case when p_mudanca ? 'card_last4'
                           then p_mudanca ->> 'card_last4' else s.card_last4 end,
         pending_charge_id = case when p_mudanca ? 'pending_charge_id'
                                  then p_mudanca ->> 'pending_charge_id' else s.pending_charge_id end,
         updated_at = now()
   where s.company_id = v_company;
  return 'aplicado';
end
$$;

create or replace function start_pro_trial() returns timestamp with time zone
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid := public.require_company_owner();
  v_trial_ends_at timestamptz;
  v_end timestamptz :=
    ((now() at time zone 'America/Sao_Paulo')::date + 13 + time '23:59:59.999') at time zone 'America/Sao_Paulo';
begin
  select s.trial_ends_at into v_trial_ends_at
    from public.subscriptions s
   where s.company_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;
  if v_trial_ends_at is not null then
    raise exception 'the Pro trial was already used' using errcode = 'OB004';
  end if;
  if public.current_plan(v_company) = 'pro' then
    raise exception 'the account is already on Pro' using errcode = 'OB005';
  end if;

  update public.subscriptions
     set plan = 'pro',
         status = 'teste',
         trial_ends_at = v_end,
         paid_until = null,
         next_charge_at = null,
         cycle = null,
         payment_method = null,
         card_last4 = null,
         pending_charge_id = null,
         updated_at = now()
   where company_id = v_company;
  return v_end;
end
$$;

create or replace function link_pix_subscription(
  p_gateway text, p_customer_id text, p_subscription_id text, p_cycle text) returns void
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid := public.require_company_owner();
  v_status public.subscription_status;
  v_subscription_id text;
  v_trial_ends_at timestamptz;
begin
  if p_cycle not in ('mensal', 'anual')
     or p_customer_id is null or length(p_customer_id) not between 1 and 200
     or p_subscription_id is null or length(p_subscription_id) not between 1 and 200 then
    raise exception 'invalid pix subscription' using errcode = 'OB005';
  end if;
  select s.status, s.gateway_subscription_id, s.trial_ends_at
    into v_status, v_subscription_id, v_trial_ends_at
    from public.subscriptions s
   where s.company_id = v_company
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

  update public.subscriptions
     set gateway = p_gateway,
         gateway_customer_id = p_customer_id,
         gateway_subscription_id = p_subscription_id,
         cycle = p_cycle,
         payment_method = 'pix',
         updated_at = now()
   where company_id = v_company;
end
$$;

create or replace function start_pro_checkout(p_gateway text, p_checkout_id text) returns void
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid := public.require_company_owner();
begin
  perform 1
    from public.subscriptions s
   where s.company_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;

  update public.subscriptions
     set gateway = p_gateway,
         gateway_checkout_id = p_checkout_id,
         updated_at = now()
   where company_id = v_company;
end
$$;

create or replace function owner_link_photo(p_token_hash bytea, p_arquivo_id uuid) returns jsonb
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company uuid;
  v_project_id uuid;
  v_photo jsonb;
  -- The caller's values, put back on the way out (see the top of migration 0007).
  v_ctx_company text := current_setting('app.company_id', true);
  v_ctx_user text := current_setting('app.user_id', true);
  v_result jsonb;
begin
  perform set_config('app.company_id', '', true);
  perform set_config('app.user_id', '', true);

  <<body>>
  begin
    if p_token_hash is null or length(p_token_hash) <> 32 or p_arquivo_id is null then
      exit body;
    end if;

    select l.company_id, l.project_id into v_company, v_project_id
      from public.owner_links l
     where l.token_hash = p_token_hash
       and l.revoked_at is null
       and l.valid_until > now();
    if not found then
      exit body;
    end if;

    perform set_config('app.company_id', v_company::text, true);

    select jsonb_build_object(
             'chave', f.blob_key,
             'tipo', f.content_type,
             'chaveMiniatura', f.thumbnail_key,
             'tipoMiniatura', f.thumbnail_content_type
           )
      into v_photo
      from public.files f
      join public.projects p on p.company_id = f.company_id and p.id = f.project_id
     where f.id = p_arquivo_id
       and f.company_id = v_company and f.project_id = v_project_id
       and f.deleted_at is null
       and p.archived_at is null;
    v_result := v_photo;
  end body;

  perform set_config('app.company_id', coalesce(v_ctx_company, ''), true);
  perform set_config('app.user_id', coalesce(v_ctx_user, ''), true);
  return v_result;
end
$$;

create or replace function owner_link_project(p_token_hash bytea, p_dias_antes date default null::date) returns jsonb
  language plpgsql security definer
  set search_path to 'pg_catalog', 'public', 'pg_temp'
  as $$
declare
  v_company  uuid;
  v_project_id uuid;
  v_name     text;
  v_start    date;
  v_today    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_before   date;
  v_company_name text;
  v_total    bigint;
  v_pct      integer;
  v_updated  timestamptz;
  v_days     jsonb;
  v_more     boolean;
  -- The caller's values, put back on the way out (see the top of migration 0007).
  v_ctx_company text := current_setting('app.company_id', true);
  v_ctx_user text := current_setting('app.user_id', true);
  v_result jsonb;
begin
  perform set_config('app.company_id', '', true);
  perform set_config('app.user_id', '', true);

  <<body>>
  begin
    if p_token_hash is null or length(p_token_hash) <> 32 then
      exit body;
    end if;

    select l.company_id, l.project_id into v_company, v_project_id
      from public.owner_links l
     where l.token_hash = p_token_hash
       and l.revoked_at is null
       and l.valid_until > now();
    if not found then
      exit body;
    end if;

    -- From here on, the usual policies: only the company of the link.
    perform set_config('app.company_id', v_company::text, true);

    select p.name, p.start_date
      into v_name, v_start
      from public.projects p
     where p.id = v_project_id and p.company_id = v_company and p.archived_at is null;
    if not found then
      exit body;
    end if;

    select c.name into v_company_name from public.companies c where c.id = v_company;

    select coalesce(sum(e.amount_cents), 0)::bigint into v_total
      from public.entries e
     where e.company_id = v_company and e.project_id = v_project_id
       and e.kind = 'despesa' and e.deleted_at is null;

    -- Same rule as percentualDaObra (src/domain/rules/stages.ts): sum of
    -- weight x percent / 100 rounded down; 100 only with every stage at 100.
    select case
             when count(*) = 0 then null
             when least(100, sum(st.weight * st.percent_done) / 100) = 100
                  and bool_or(st.percent_done < 100) then 99
             else least(100, sum(st.weight * st.percent_done) / 100)
           end
      into v_pct
      from public.stages st
     where st.company_id = v_company and st.project_id = v_project_id and st.archived_at is null;

    select greatest(
             (select max(greatest(e.created_at, coalesce(e.updated_at, e.created_at)))
                from public.entries e
               where e.company_id = v_company and e.project_id = v_project_id and e.deleted_at is null),
             (select max(greatest(d.created_at, coalesce(d.updated_at, d.created_at)))
                from public.diary_entries d
               where d.company_id = v_company and d.project_id = v_project_id),
             (select max(greatest(st.created_at, coalesce(st.updated_at, st.created_at)))
                from public.stages st
               where st.company_id = v_company and st.project_id = v_project_id and st.archived_at is null),
             (select max(f.created_at)
                from public.files f
               where f.company_id = v_company and f.project_id = v_project_id and f.deleted_at is null)
           )
      into v_updated;

    v_before := least(coalesce(p_dias_antes, v_today + 1), v_today + 1);
    if v_before <= date '2000-01-01' then
      v_days := '[]'::jsonb;
      v_more := false;
    else
      with page as (
        select d.id, d.entry_date, d.weather, d.crew_count, d.work_done
          from public.diary_entries d
         where d.company_id = v_company and d.project_id = v_project_id and d.entry_date < v_before
         order by d.entry_date desc
         limit 11
      )
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'data', p.entry_date,
                 'clima', p.weather,
                 'equipe', p.crew_count,
                 'servicos', p.work_done,
                 -- Only the job role and how many people have each, never the
                 -- name (Héber's decision, 18/12): obramed_link cannot even
                 -- read crew_members.
                 'funcoes', coalesce((
                   select jsonb_agg(
                            jsonb_build_object('funcao', g.job_role, 'quantidade', g.quantity)
                            order by g.quantity desc, g.job_role
                          )
                     from (
                       select pr.job_role, count(*)::integer as quantity
                         from public.diary_attendance pr
                        where pr.company_id = v_company and pr.diary_entry_id = p.id
                        group by pr.job_role
                     ) g
                 ), '[]'::jsonb),
                 'fotos', coalesce((
                   select jsonb_agg(f.id order by f.created_at)
                     from public.files f
                    where f.company_id = v_company and f.project_id = v_project_id
                      and f.deleted_at is null
                      and f.diary_date = p.entry_date
                 ), '[]'::jsonb)
               ) order by p.entry_date desc
             ) filter (where p.n <= 10), '[]'::jsonb),
             count(*) > 10
        into v_days, v_more
        from (select page.*, row_number() over (order by page.entry_date desc) as n from page) p;
    end if;

    v_result := jsonb_build_object(
      'obra', v_name,
      'empresa', v_company_name,
      'inicio', v_start,
      'percentual', v_pct,
      'totalGastoCentavos', v_total,
      'atualizadoEm', v_updated,
      'dias', v_days,
      'maisDias', v_more
    );
  end body;

  perform set_config('app.company_id', coalesce(v_ctx_company, ''), true);
  perform set_config('app.user_id', coalesce(v_ctx_user, ''), true);
  return v_result;
end
$$;

-- Checks: the migration fails (and rolls back) if a rename lost an owner or a policy guard.
do $$
begin
  if (select count(*) from pg_proc
       where pronamespace = 'public'::regnamespace
         and proname in ('create_company_subscription', 'check_active_project_limit',
                         'require_company_owner', 'cancel_pro', 'apply_billing_event',
                         'start_pro_trial', 'link_pix_subscription', 'start_pro_checkout')
         and pg_get_userbyid(proowner) = 'obramed_cobranca') <> 8 then
    raise exception 'billing functions must be owned by obramed_cobranca';
  end if;
  if (select count(*) from pg_proc
       where pronamespace = 'public'::regnamespace
         and proname in ('owner_link_project', 'owner_link_photo')
         and pg_get_userbyid(proowner) = 'obramed_link') <> 2 then
    raise exception 'owner link functions must be owned by obramed_link';
  end if;
  if (select count(*) from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r'
         and relname in ('companies', 'members', 'projects', 'entries', 'stages', 'stage_history',
                         'diary_entries', 'files', 'owner_links', 'crew_members', 'diary_attendance',
                         'subscriptions', 'billing_events')
         and relrowsecurity and relforcerowsecurity) <> 13 then
    raise exception 'row level security must stay forced on the 13 company tables';
  end if;
end
$$;
