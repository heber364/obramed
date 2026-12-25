// Domain entities: the shape of the data as the app understands it, with no
// reference to the database, SQL or any library. This is what the features use.

export type Role = 'dono' | 'admin' | 'membro';

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  /** null until the person confirms the email with the 6-digit code (issue 211). */
  emailVerifiedAt: Date | null;
}

export interface Session {
  idHash: string;
  userId: string;
  companyId: string;
  expiresAt: Date;
}

export interface Project {
  id: string;
  companyId: string;
  name: string;
  address: string | null;
  /** Calendar start date, as YYYY-MM-DD (no time zone). */
  startDate: string | null;
  /** Money is always in cents, an integer. */
  plannedValueCents: number | null;
  createdBy: string | null;
  /** Name of the person who created it, for the project data screen. */
  createdByName: string | null;
  createdAt: Date;
  /** Filled in when the project is archived; an archived project leaves the home screen. */
  archivedAt: Date | null;
}

export interface NewProject {
  name: string;
  address?: string | null;
  startDate?: string | null;
  plannedValueCents?: number | null;
}

export type ProjectChanges = Partial<NewProject>;

export type EntryType = 'despesa' | 'receita';

export type ExpenseCategory = 'material' | 'mao_de_obra' | 'projeto_e_taxas' | 'equipamento' | 'outros';
export type IncomeCategory = 'parcela_caixa' | 'recurso_proprio' | 'outros';
export type Category = ExpenseCategory | IncomeCategory;

export interface Entry {
  id: string;
  companyId: string;
  projectId: string;
  type: EntryType;
  category: Category;
  /** Always above zero; the type says whether it came in or went out. */
  amountCents: number;
  /** Calendar date, YYYY-MM-DD. */
  date: string;
  description: string | null;
  /** Stage of the expense (issue 105, Pro only). null is "Sem etapa"; income is always null. */
  stageId: string | null;
  /** Current stage name (renaming changes it here too), even if the stage was archived. */
  stageName: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: Date;
  updatedBy: string | null;
  updatedByName: string | null;
  updatedAt: Date | null;
}

export interface NewEntry {
  projectId: string;
  type: EntryType;
  category: Category;
  amountCents: number;
  date: string;
  description?: string | null;
  /** Stage of the same project (issue 105). When changing, undefined keeps the current one. */
  stageId?: string | null;
}

export type EntryChanges = Partial<Omit<NewEntry, 'projectId'>>;

export interface EntryFilter {
  projectId: string;
  /** Dates as YYYY-MM-DD, both inclusive. */
  from?: string;
  to?: string;
  type?: EntryType;
  /** "outros" exists in both types: use it together with the type so they do not get mixed. */
  category?: Category;
}

export interface TotalByCategory {
  type: EntryType;
  category: Category;
  count: number;
  totalCents: number;
}

/** Sum of the expenses of a stage (issue 105). stageId null is "Sem etapa". */
export interface TotalByStage {
  stageId: string | null;
  /** Current name; null only in "Sem etapa". */
  name: string | null;
  /** Position in the progress list; null only in "Sem etapa". */
  position: number | null;
  archived: boolean;
  count: number;
  totalCents: number;
}

/** Stage of the project (#16). Weight and percentage go from 0 to 100. */
export interface Stage {
  id: string;
  companyId: string;
  projectId: string;
  name: string;
  /** Position in the list, from 0 onwards. */
  position: number;
  weight: number;
  percentComplete: number;
  updatedBy: string | null;
  updatedByName: string | null;
  updatedAt: Date | null;
}

/** One row of the stage list when saving. Without an id, it is a new stage (starts at 0%). */
export interface StageInList {
  id?: string;
  name: string;
  weight: number;
}

/** A change in the progress of a stage. The history is not edited. */
export interface ProgressChange {
  id: string;
  stageId: string;
  from: number;
  to: number;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: Date;
}

export interface ProgressResult {
  /**
   * salvo: it changed and entered the history. sem_mudanca: it was already at that value.
   * mudou_antes: someone changed the stage after the person opened the screen; nothing was saved.
   */
  status: 'salvo' | 'sem_mudanca' | 'mudou_antes';
  stage: Stage;
}

export type Weather = 'sol' | 'nublado' | 'chuva' | 'chuva_forte';

/** A day of the project diary (#14). Only one per project per day. */
export interface DiaryEntry {
  id: string;
  companyId: string;
  projectId: string;
  /** Calendar date, YYYY-MM-DD. */
  date: string;
  weather: Weather;
  /** People on the project, from 0 to 999. */
  crewSize: number;
  /** What was done, up to 500 characters. Plain text: the screen shows it escaped. */
  services: string;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: Date;
  updatedBy: string | null;
  updatedByName: string | null;
  updatedAt: Date | null;
}

export interface NewDiaryEntry {
  projectId: string;
  date: string;
  weather: Weather;
  crewSize: number;
  services: string;
}

export type DiaryEntryChanges = Partial<Omit<NewDiaryEntry, 'projectId'>>;

/** dia_ja_registrado: the project already has an entry on that date; nothing was saved. */
export type DiaryEntryResult = { status: 'salvo'; entry: DiaryEntry } | { status: 'dia_ja_registrado' };

export interface DiaryPage {
  /** Only days before this date (YYYY-MM-DD), to load more while scrolling. */
  before?: string;
  /** How many days, from 1 to 100. Default 20. */
  limit?: number;
}

/**
 * A person of the account crew (#73), valid for all projects. The name is
 * personal data: it only shows inside the app. The owner link and the PDF show only
 * the job title.
 */
export interface CrewMember {
  id: string;
  /** Up to 80 characters. */
  name: string;
  /** Up to 60 characters. */
  jobTitle: string;
  createdAt: Date;
  /** "Tirar da equipe" archives; the old days in which the person appears stay the same. */
  archivedAt: Date | null;
}

export interface NewCrewMember {
  name: string;
  jobTitle: string;
}

/** Who came on a diary day, with the job title they had on that day. */
export interface DayAttendance {
  memberId: string;
  jobTitle: string;
}

/** A line of "2 pedreiros, 1 servente" on the owner link. */
export interface JobTitleCount {
  jobTitle: string;
  count: number;
}

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

/**
 * A project photo (#13). The bytes live in storage; here live the object key
 * and the data checked on upload. The screen never receives the key: the photo
 * goes out through the /fotos/[id] route, which checks the session.
 */
export interface Photo {
  id: string;
  companyId: string;
  projectId: string;
  key: string;
  thumbnailKey: string;
  /** Type checked from the bytes on upload. It is what the route returns. */
  type: ImageType;
  thumbnailType: ImageType;
  /** Bytes. */
  size: number;
  thumbnailSize: number;
  width: number;
  height: number;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: Date;
  /** YYYY-MM-DD: the diary day the photo belongs to (#72), which may not be the upload day. */
  diaryDate: string;
}

export interface NewPhoto {
  projectId: string;
  key: string;
  thumbnailKey: string;
  type: ImageType;
  thumbnailType: ImageType;
  size: number;
  thumbnailSize: number;
  width: number;
  height: number;
  /** YYYY-MM-DD. The diary day open on screen, or today in São Paulo. */
  diaryDate: string;
}

/** Which company and which user are active in an operation. Always comes from the session. */
export interface CompanyContext {
  companyId: string;
  userId: string;
}

/**
 * Owner link of the project (#15). The database keeps only the token hash; the
 * token shows up once, right after being generated.
 */
export interface OwnerLink {
  id: string;
  projectId: string;
  validUntil: Date;
  createdAt: Date;
  createdByName: string | null;
}

/** A diary day as the owner sees it: without who registered it. */
export interface OwnerLinkDay {
  /** YYYY-MM-DD */
  date: string;
  weather: Weather;
  crewSize: number;
  services: string;
  /**
   * Job titles of the people marked on the day, with how many people in each, from
   * the most numerous to the least (#73). Never names. People who came without
   * a record count only in `crewSize`.
   */
  jobTitles: JobTitleCount[];
  /** Ids of the photos linked to that diary day, from oldest to newest. */
  photos: string[];
}

/**
 * What the public page shows. A closed list, built in the database: never
 * entries, address, planned amount or names of who registered.
 */
export interface OwnerLinkProject {
  project: string;
  company: string;
  /** YYYY-MM-DD */
  startDate: string | null;
  /** null when the project has no stages. */
  percent: number | null;
  totalSpentCents: number;
  updatedAt: Date | null;
  /** 10 days at a time, from newest to oldest. */
  days: OwnerLinkDay[];
  hasMoreDays: boolean;
}

export interface OwnerLinkPhoto {
  key: string;
  type: ImageType;
  thumbnailKey: string;
  thumbnailType: ImageType;
}

/** Subscription status at the billing gateway (#75, #79). */
export type SubscriptionStatus = 'teste' | 'ativa' | 'atrasada' | 'cancelada';

/**
 * Subscription of the company (#75). The app only reads: billing is what changes
 * it. Every company has one, born on Free. Which plan applies now comes from
 * `currentPlan` (src/domain/rules/plans.ts), not from the `plan` field alone.
 */
export interface Subscription {
  plan: 'free' | 'pro';
  status: SubscriptionStatus | null;
  trialEndsAt: Date | null;
  paidUntil: Date | null;
}

/** How Pro is paid (#79). */
export type ProBillingCycle = 'mensal' | 'anual';
export type PaymentMethod = 'cartao' | 'pix';

/**
 * What the app knows about the company billing (#79), besides the subscription.
 * Never the card number: only the last 4 digits, which the gateway returns.
 */
export interface BillingData {
  cycle: ProBillingCycle | null;
  paymentMethod: PaymentMethod | null;
  cardLast4: string | null;
  nextChargeAt: Date | null;
  /** Open charge at the gateway (Pix to pay or overdue payment). */
  pendingChargeId: string | null;
  gateway: string | null;
  gatewaySubscriptionId: string | null;
}

/**
 * What a gateway event changes in the subscription (#79). Only the keys present
 * change; `null` clears the field. It comes from what the app read in the gateway
 * API, never from the event body.
 */
export interface SubscriptionChange {
  plan?: 'free' | 'pro';
  status?: SubscriptionStatus | null;
  trialEndsAt?: Date | null;
  paidUntil?: Date | null;
  nextChargeAt?: Date | null;
  cycle?: ProBillingCycle | null;
  paymentMethod?: PaymentMethod | null;
  cardLast4?: string | null;
  pendingChargeId?: string | null;
}

/** A webhook event already checked against the gateway API (#79). */
export interface BillingEvent {
  gateway: string;
  eventId: string;
  type: string;
  /** How to find the company: the subscription already linked or the checkout that created it. */
  subscriptionId: string | null;
  checkoutId: string | null;
  customerId: string | null;
  change: SubscriptionChange;
}

export type EventResult = 'aplicado' | 'repetido' | 'sem_empresa';
