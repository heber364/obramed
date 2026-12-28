import type { ColumnType, Generated } from 'kysely';

// Table types for Kysely. Keep in sync with db/migrations.
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;

export interface UsersTable {
  id: Generated<string>;
  email: string;
  name: string;
  password_hash: string;
  email_verified_at: Date | null;
  created_at: Generated<Date>;
}

export interface SessionsTable {
  id_hash: string;
  user_id: string;
  company_id: string;
  expires_at: Timestamp;
  created_at: Generated<Date>;
}

export interface LoginAttemptsTable {
  id: Generated<string>;
  key: string;
  created_at: Generated<Date>;
}

export interface EmailCodesTable {
  id: string;
  user_id: string;
  purpose: 'confirm_email' | 'reset_password';
  code_hash: string;
  expires_at: Date;
  attempts: Generated<number>;
  used_at: Date | null;
  created_at: Generated<Date>;
}

export interface CompaniesTable {
  id: Generated<string>;
  name: string;
  created_at: Generated<Date>;
}

export interface MembersTable {
  company_id: string;
  user_id: string;
  role: 'dono' | 'admin' | 'membro';
  created_at: Generated<Date>;
}

export interface ProjectsTable {
  id: Generated<string>;
  // Filled by the database with current_company_id(); RLS rejects any other value.
  company_id: Generated<string>;
  name: string;
  address: ColumnType<string | null, string | null | undefined, string | null>;
  // date: read with to_char(...) as YYYY-MM-DD, to avoid time zone shifts.
  start_date: ColumnType<Date | null, string | null | undefined, string | null>;
  // bigint arrives from pg as text; the adapter converts it to number.
  budget_cents: ColumnType<string | null, number | null | undefined, number | null>;
  // Filled by the database with current_user_id().
  created_by: ColumnType<string | null, never, never>;
  created_at: Generated<Date>;
  archived_at: ColumnType<Date | null, never, Date>;
}

export interface EntriesTable {
  id: Generated<string>;
  // Filled by the database with current_company_id(); RLS rejects any other value.
  company_id: Generated<string>;
  project_id: string;
  kind: 'despesa' | 'receita';
  category: string;
  // bigint arrives from pg as text; the adapter converts it to number.
  amount_cents: ColumnType<string, number, number>;
  // date: read with to_char(...) as YYYY-MM-DD, to avoid time zone shifts.
  entry_date: ColumnType<Date, string, string>;
  description: ColumnType<string | null, string | null | undefined, string | null>;
  // Issue 105: the expense's stage (expenses only; null = "Sem etapa"). The composite key
  // (company_id, project_id, stage_id) ties the stage to the same project and company.
  stage_id: ColumnType<string | null, string | null | undefined, string | null>;
  // Filled by the database with current_user_id().
  created_by: ColumnType<string | null, never, never>;
  created_at: Generated<Date>;
  updated_by: ColumnType<string | null, never, string | null>;
  updated_at: ColumnType<Date | null, never, Date>;
  deleted_by: ColumnType<string | null, never, string | null>;
  deleted_at: ColumnType<Date | null, never, Date>;
}

export interface StagesTable {
  id: Generated<string>;
  // Filled by the database with current_company_id(); RLS rejects any other value.
  company_id: Generated<string>;
  project_id: string;
  name: string;
  position: number;
  weight: number;
  percent_done: Generated<number>;
  // Filled by the database with current_user_id().
  created_by: ColumnType<string | null, never, never>;
  created_at: Generated<Date>;
  updated_by: ColumnType<string | null, never, string | null>;
  updated_at: ColumnType<Date | null, never, Date>;
  archived_by: ColumnType<string | null, never, string | null>;
  archived_at: ColumnType<Date | null, never, Date>;
}

export interface StageHistoryTable {
  id: Generated<string>;
  company_id: Generated<string>;
  stage_id: string;
  from_percent: number;
  to_percent: number;
  created_by: ColumnType<string | null, never, never>;
  created_at: Generated<Date>;
}

export interface DiaryEntriesTable {
  id: Generated<string>;
  // Filled by the database with current_company_id(); RLS rejects any other value.
  company_id: Generated<string>;
  project_id: string;
  // date: read with to_char(...) as YYYY-MM-DD, to avoid time zone shifts.
  entry_date: ColumnType<Date, string, string>;
  weather: 'sol' | 'nublado' | 'chuva' | 'chuva_forte';
  crew_count: number;
  work_done: string;
  // Filled by the database with current_user_id().
  created_by: ColumnType<string | null, never, never>;
  created_at: Generated<Date>;
  updated_by: ColumnType<string | null, never, string | null>;
  updated_at: ColumnType<Date | null, never, Date>;
}

export interface CrewMembersTable {
  id: Generated<string>;
  // Filled by the database with current_company_id(); RLS rejects any other value.
  company_id: Generated<string>;
  name: string;
  job_role: string;
  created_at: Generated<Date>;
  archived_at: ColumnType<Date | null, never, Date | null>;
}

export interface AttendanceTable {
  // Filled by the database with current_company_id(); RLS rejects any other value.
  company_id: Generated<string>;
  diary_entry_id: string;
  crew_member_id: string;
  job_role: string;
}

export interface FilesTable {
  id: Generated<string>;
  // Filled by the database with current_company_id(); RLS rejects any other value.
  company_id: Generated<string>;
  project_id: ColumnType<string, string, never>;
  blob_key: ColumnType<string, string, never>;
  thumbnail_key: ColumnType<string, string, never>;
  content_type: ColumnType<
    'image/jpeg' | 'image/png' | 'image/webp',
    'image/jpeg' | 'image/png' | 'image/webp',
    never
  >;
  thumbnail_content_type: ColumnType<
    'image/jpeg' | 'image/png' | 'image/webp',
    'image/jpeg' | 'image/png' | 'image/webp',
    never
  >;
  size_bytes: ColumnType<number, number, never>;
  thumbnail_size_bytes: ColumnType<number, number, never>;
  width: ColumnType<number, number, never>;
  height: ColumnType<number, number, never>;
  // Filled by the database with current_user_id().
  created_by: ColumnType<string | null, never, never>;
  created_at: Generated<Date>;
  // The only columns the app can change (per-column grant).
  deleted_by: ColumnType<string | null, never, string | null>;
  deleted_at: ColumnType<Date | null, never, Date>;
  // date: read with to_char(...) as YYYY-MM-DD, to avoid time zone shifts.
  // The app can also change it (move the photo to another day, #72).
  diary_date: ColumnType<Date, string | undefined, string>;
}

export interface OwnerLinksTable {
  id: Generated<string>;
  // Filled by the database with current_company_id(); RLS rejects any other value.
  company_id: Generated<string>;
  project_id: ColumnType<string, string, never>;
  // sha256 of the token (32 bytes). The token itself is never stored.
  token_hash: ColumnType<Buffer, Buffer, never>;
  valid_until: ColumnType<Date, Date, never>;
  // Filled by the database with current_user_id().
  created_by: ColumnType<string | null, never, never>;
  created_at: Generated<Date>;
  // The only columns the app can change (per-column grant).
  revoked_by: ColumnType<string | null, never, string | null>;
  revoked_at: ColumnType<Date | null, never, Date>;
}

// The app only reads the subscription (select). Billing (#79) changes it, with the
// obramed_cobranca role; the row is created in the database together with the company.
export interface SubscriptionsTable {
  company_id: ColumnType<string, never, never>;
  plan: ColumnType<'free' | 'pro', never, never>;
  status: ColumnType<'teste' | 'ativa' | 'atrasada' | 'cancelada', never, never>;
  trial_ends_at: ColumnType<Date | null, never, never>;
  paid_until: ColumnType<Date | null, never, never>;
  gateway: ColumnType<string | null, never, never>;
  gateway_customer_id: ColumnType<string | null, never, never>;
  gateway_subscription_id: ColumnType<string | null, never, never>;
  updated_at: ColumnType<Date, never, never>;
  // Migration 0011 (#79). The app only reads; database functions write.
  cycle: ColumnType<'mensal' | 'anual' | null, never, never>;
  payment_method: ColumnType<'cartao' | 'pix' | null, never, never>;
  card_last4: ColumnType<string | null, never, never>;
  next_charge_at: ColumnType<Date | null, never, never>;
  pending_charge_id: ColumnType<string | null, never, never>;
  gateway_checkout_id: ColumnType<string | null, never, never>;
}

export interface ObramedDatabase {
  users: UsersTable;
  sessions: SessionsTable;
  login_attempts: LoginAttemptsTable;
  email_codes: EmailCodesTable;
  companies: CompaniesTable;
  members: MembersTable;
  projects: ProjectsTable;
  entries: EntriesTable;
  stages: StagesTable;
  stage_history: StageHistoryTable;
  diary_entries: DiaryEntriesTable;
  crew_members: CrewMembersTable;
  diary_attendance: AttendanceTable;
  files: FilesTable;
  owner_links: OwnerLinksTable;
  subscriptions: SubscriptionsTable;
}
