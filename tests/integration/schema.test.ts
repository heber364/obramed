/**
 * Snapshot of the database schema after migration 0018 (issue 250, part of issue 150): every
 * table, column and function of the public schema has an English name. A rename that comes back
 * to Portuguese, or a new object created without updating this list, fails here.
 * `_migracoes` is the only table kept on purpose: the migration runner reads it.
 */
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb } from '@/infra/postgres/client';

const db = createDb(process.env.DATABASE_URL!);

afterAll(async () => {
  await db.destroy();
});

const TABLES: Record<string, string[]> = {
  _migracoes: ['aplicada_em', 'nome'],
  billing_events: ['company_id', 'event_id', 'event_type', 'gateway', 'received_at'],
  companies: ['created_at', 'id', 'name'],
  crew_members: ['archived_at', 'company_id', 'created_at', 'id', 'job_role', 'name'],
  diary_attendance: ['company_id', 'crew_member_id', 'diary_entry_id', 'job_role'],
  diary_entries: [
    'company_id',
    'created_at',
    'created_by',
    'crew_count',
    'entry_date',
    'id',
    'project_id',
    'updated_at',
    'updated_by',
    'weather',
    'work_done',
  ],
  email_codes: ['attempts', 'code_hash', 'created_at', 'expires_at', 'id', 'purpose', 'used_at', 'user_id'],
  entries: [
    'amount_cents',
    'category',
    'company_id',
    'created_at',
    'created_by',
    'deleted_at',
    'deleted_by',
    'description',
    'entry_date',
    'id',
    'kind',
    'project_id',
    'stage_id',
    'updated_at',
    'updated_by',
  ],
  files: [
    'blob_key',
    'company_id',
    'content_type',
    'created_at',
    'created_by',
    'deleted_at',
    'deleted_by',
    'diary_date',
    'height',
    'id',
    'project_id',
    'size_bytes',
    'thumbnail_content_type',
    'thumbnail_key',
    'thumbnail_size_bytes',
    'width',
  ],
  login_attempts: ['created_at', 'id', 'key'],
  members: ['company_id', 'created_at', 'role', 'user_id'],
  owner_links: [
    'company_id',
    'created_at',
    'created_by',
    'id',
    'project_id',
    'revoked_at',
    'revoked_by',
    'token_hash',
    'valid_until',
  ],
  projects: [
    'address',
    'archived_at',
    'budget_cents',
    'company_id',
    'created_at',
    'created_by',
    'id',
    'name',
    'start_date',
  ],
  sessions: ['company_id', 'created_at', 'expires_at', 'id_hash', 'user_id'],
  stage_history: ['company_id', 'created_at', 'created_by', 'from_percent', 'id', 'stage_id', 'to_percent'],
  stages: [
    'archived_at',
    'archived_by',
    'company_id',
    'created_at',
    'created_by',
    'id',
    'name',
    'percent_done',
    'position',
    'project_id',
    'updated_at',
    'updated_by',
    'weight',
  ],
  subscriptions: [
    'card_last4',
    'company_id',
    'cycle',
    'gateway',
    'gateway_checkout_id',
    'gateway_customer_id',
    'gateway_subscription_id',
    'next_charge_at',
    'paid_until',
    'payment_method',
    'pending_charge_id',
    'plan',
    'status',
    'trial_ends_at',
    'updated_at',
  ],
  users: ['created_at', 'email', 'email_verified_at', 'id', 'name', 'password_hash'],
};

const FUNCTIONS = [
  'active_project_limit',
  'apply_billing_event',
  'cancel_pro',
  'check_active_project_limit',
  'create_company_subscription',
  'current_company_id',
  'current_plan',
  'current_user_id',
  'link_pix_subscription',
  'owner_link_photo',
  'owner_link_project',
  'project_is_read_only',
  'refuse_read_only_project_write',
  'require_company_owner',
  'start_pro_checkout',
  'start_pro_trial',
];

describe('database schema in English (issue 250)', () => {
  it('every table and column of the public schema is the expected one', async () => {
    // pg_attribute instead of information_schema: the latter hides what the app login cannot read.
    const { rows } = await sql<{ t: string; c: string }>`
      select c.relname as t, a.attname as c
        from pg_class c join pg_attribute a on a.attrelid = c.oid
       where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
         and a.attnum > 0 and not a.attisdropped
       order by 1, 2`.execute(db);
    const found: Record<string, string[]> = {};
    for (const r of rows) (found[r.t] ??= []).push(r.c);
    expect(found).toEqual(TABLES);
  });

  it('every function of the public schema is the expected one (none from the extensions)', async () => {
    const { rows } = await sql<{ n: string }>`
      select p.proname as n from pg_proc p
       where p.pronamespace = 'public'::regnamespace
         and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
       order by 1`.execute(db);
    expect(rows.map((r) => r.n)).toEqual(FUNCTIONS);
  });

  it('the enum types have English names', async () => {
    const { rows } = await sql<{ n: string }>`
      select typname as n from pg_type where typnamespace = 'public'::regnamespace and typtype = 'e'
       order by 1`.execute(db);
    expect(rows.map((r) => r.n)).toEqual(['plan', 'subscription_status']);
  });

  it('the old function that started the checkout with the trial flag is gone (issue 208)', async () => {
    const { rows } = await sql<{ n: number }>`
      select count(*)::int as n from pg_proc where proname = 'iniciar_checkout_do_pro'`.execute(db);
    expect(rows[0]?.n).toBe(0);
  });
});
