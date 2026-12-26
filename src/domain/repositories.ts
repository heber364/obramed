import type {
  Subscription,
  ProBillingCycle,
  BillingData,
  BillingEvent,
  EventResult,
  EntryChanges,
  DiaryEntryChanges,
  Photo,
  ProjectChanges,
  CompanyContext,
  Stage,
  StageInList,
  EntryFilter,
  OwnerLinkPhoto,
  OwnerLink,
  Entry,
  ProgressChange,
  NewProject,
  NewCrewMember,
  NewPhoto,
  NewEntry,
  NewDiaryEntry,
  Project,
  OwnerLinkProject,
  DiaryPage,
  Role,
  CrewMember,
  DayAttendance,
  DiaryEntry,
  ProgressResult,
  DiaryEntryResult,
  Session,
  TotalByCategory,
  TotalByStage,
  User,
} from './entities';

/**
 * Data access ports. The features depend ONLY on these interfaces. What talks to
 * the database are the adapters in src/infra (today, Postgres).
 *
 * Why: switching database or access library becomes writing a new adapter that
 * passes the same contract tests (tests/contract/data.contract.ts), without
 * touching login, projects or screens.
 *
 * Isolation contract: everything reached through `forCompany` only sees and only
 * writes data of the context company. On Postgres this is guaranteed twice: by
 * the database RLS and by the explicit filter in the adapter. An adapter for a
 * database without RLS must guarantee it with the filter, and the contract tests check it.
 */

export interface UsersRepository {
  findByEmail(email: string): Promise<User | undefined>;
  findById(id: string): Promise<User | undefined>;
  /** Marks the email as confirmed. */
  markEmailVerified(userId: string, at: Date): Promise<void>;
  /**
   * Stores a new password hash (issue 212). Typing the code from the email proves the
   * person reads it, so the email is marked as confirmed too (keeps an earlier date).
   */
  resetPassword(userId: string, passwordHash: string, at: Date): Promise<void>;
}

export type EmailCodePurpose = 'confirm_email' | 'reset_password';

export interface EmailCode {
  id: string;
  userId: string;
  purpose: EmailCodePurpose;
  /** sha256 of the code plus the row id. The plain code is never stored. */
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  createdAt: Date;
}

export type NewEmailCode = Pick<EmailCode, 'id' | 'userId' | 'purpose' | 'codeHash' | 'expiresAt'>;

/** One-time codes sent by email (issue 211; the password reset reuses them). Global, like users. */
export interface EmailCodesRepository {
  /**
   * Cancels the earlier unused codes of the same user and purpose, deletes expired
   * rows and stores the new code. All together.
   */
  issue(code: NewEmailCode, now: Date): Promise<void>;
  /** The newest code of the user and purpose that is not used and not expired. */
  findActive(userId: string, purpose: EmailCodePurpose, now: Date): Promise<EmailCode | undefined>;
  /** Counts one more wrong try on the code and returns how many it has now. */
  addAttempt(id: string, max: number): Promise<number>;
  /** Marks the code as used. false if it was already used: a code works once. */
  use(id: string, now: Date): Promise<boolean>;
}

export interface SessionsRepository {
  create(session: Session): Promise<void>;
  find(idHash: string): Promise<Session | undefined>;
  remove(idHash: string): Promise<void>;
  /** Deletes every session of the user (after a password reset). */
  removeAllOfUser(userId: string): Promise<void>;
}

export interface LoginAttemptsRepository {
  /** How many attempts each key had since `since`. A key without attempts comes with 0. */
  countSince(keys: string[], since: Date): Promise<Record<string, number>>;
  record(keys: string[]): Promise<void>;
  clear(key: string): Promise<void>;
  /**
   * Records an attempt for the key, deletes its attempts from before `since` and returns
   * how many there were since `since`, counting this one. All together, so the table does
   * not grow with people who only visit (owner link).
   */
  recordAndCount(key: string, since: Date): Promise<number>;
}

export interface ProjectsRepository {
  /** All projects of the company, archived included, from newest to oldest. */
  list(): Promise<Project[]>;
  /** Only non-archived projects, from newest to oldest. */
  listActive(): Promise<Project[]>;
  countActive(): Promise<number>;
  /** A project of another company comes back as undefined, like one that does not exist. */
  find(id: string): Promise<Project | undefined>;
  create(data: NewProject): Promise<Project>;
  /** Returns undefined if the project does not exist or belongs to another company. */
  update(id: string, data: ProjectChanges): Promise<Project | undefined>;
  /** true if archived now; false if it does not exist, belongs to another company or was already archived. */
  archive(id: string): Promise<boolean>;
}

/**
 * Income and expenses. A deleted entry does not show in any read, but it stays
 * stored with who deleted it and when.
 */
export interface EntriesRepository {
  /** From newest to oldest (date, then the time it was recorded). */
  list(filter: EntryFilter): Promise<Entry[]>;
  /** An entry of another company or deleted comes back as undefined. */
  find(id: string): Promise<Entry | undefined>;
  /**
   * undefined if the project does not exist or belongs to another company, or if stageId
   * is not a stage of that project. Active or not, the rule checks it.
   */
  create(data: NewEntry): Promise<Entry | undefined>;
  /**
   * Stores who changed it and when. undefined if it does not exist, belongs to another company,
   * was deleted, or if stageId is not a stage of the entry project.
   */
  update(id: string, data: EntryChanges): Promise<Entry | undefined>;
  /** Marks as deleted, with who and when. false if it does not exist, belongs to another company or was already deleted. */
  delete(id: string): Promise<boolean>;
  /** Count and sum by type and category; only categories with entries show up. */
  totalsByCategory(filter: EntryFilter): Promise<TotalByCategory[]>;
  /**
   * Count and sum of expenses by stage (issue 105), income left out. Only stages with
   * expenses show up, archived too, and "Sem etapa" (stageId null).
   */
  totalsByStage(filter: EntryFilter): Promise<TotalByStage[]>;
  /**
   * The stage of the last expense recorded on the project (by the time it was recorded),
   * if it is still active. null if there is no expense, if the last one has no stage
   * or if its stage was archived.
   */
  lastExpenseStage(projectId: string): Promise<string | null>;
}

/** Stages of the project and the progress history of each one. */
export interface StagesRepository {
  /** Active stages of the project, in order. A project of another company comes back empty. */
  list(projectId: string): Promise<Stage[]>;
  /** Active stage; from another company or removed comes back as undefined. */
  find(id: string): Promise<Stage | undefined>;
  /**
   * Saves the whole list, in the given order: updates name, weight and order of those
   * with an id, creates those without an id at 0% and removes (archives) those left out.
   * undefined if the project does not belong to the company or if some id is not an active
   * stage of that project; in that case nothing changes. The sum of weights is checked in the rule.
   */
  saveList(projectId: string, list: StageInList[]): Promise<Stage[] | undefined>;
  /**
   * Changes the percentage and records it in the history, with who and when. With
   * `expected`, it only saves if the stage is still at that value.
   * undefined if the stage does not exist, belongs to another company or was removed.
   */
  updateProgress(id: string, percent: number, expected?: number): Promise<ProgressResult | undefined>;
  /** From newest to oldest. Also valid for a removed stage. */
  history(stageId: string): Promise<ProgressChange[]>;
}

/** Project diary: one entry per project per day. */
export interface DiaryRepository {
  /** From the newest day to the oldest. A project of another company comes back empty. */
  list(projectId: string, page?: DiaryPage): Promise<DiaryEntry[]>;
  /** The project entry on that day; from another company comes back as undefined. */
  findByDate(projectId: string, date: string): Promise<DiaryEntry | undefined>;
  /**
   * undefined if the project does not exist or belongs to another company. If the project
   * already has an entry on that date, dia_ja_registrado comes back and nothing is saved, even
   * when two people save the same day at the same time.
   */
  create(data: NewDiaryEntry): Promise<DiaryEntryResult | undefined>;
  /**
   * Stores who changed it and when. undefined if it does not exist or belongs to another
   * company. Moving to a date that already has an entry returns
   * dia_ja_registrado and nothing changes.
   */
  update(id: string, data: DiaryEntryChanges): Promise<DiaryEntryResult | undefined>;
}

/**
 * Account crew (#73) and who came on each diary day. A person is never deleted:
 * removing from the crew archives.
 */
export interface CrewRepository {
  /** By name. Without `withArchived`, only those in the crew. */
  list(options?: { withArchived?: boolean }): Promise<CrewMember[]>;
  /** From another company comes back as undefined. Archived comes back, with archivedAt. */
  find(id: string): Promise<CrewMember | undefined>;
  create(data: NewCrewMember): Promise<CrewMember>;
  /** Changes name or job title. undefined if it does not exist, belongs to another company or was removed from the crew. */
  update(id: string, data: Partial<NewCrewMember>): Promise<CrewMember | undefined>;
  /** Removes from the crew. false if it does not exist, belongs to another company or was already removed. */
  archive(id: string): Promise<boolean>;
  /** Puts back someone who was removed. false if it does not exist, belongs to another company or is already in the crew. */
  restore(id: string): Promise<boolean>;
  /** Who came on the day, by name. An entry of another company comes back empty. */
  attendanceForEntry(entryId: string): Promise<DayAttendance[]>;
  /**
   * Replaces the list of who came on the day. Those who stay keep the job title of the day;
   * those who join get the job title they have today in the record. Does not touch the
   * `crewSize` number of the entry: that is up to the rule. false, and nothing changes, if the
   * entry or some person does not belong to the company.
   */
  saveAttendance(entryId: string, memberIds: readonly string[]): Promise<boolean>;
  /**
   * Who came on the last day before `date` that has someone marked, for
   * "repetir a equipe de ontem". Empty if no earlier day has any.
   */
  previousAttendance(projectId: string, date: string): Promise<string[]>;
}

/**
 * Project photos. A deleted photo does not show in any read, but the row
 * stays stored with who deleted it and when.
 */
export interface PhotosRepository {
  /**
   * Photos of the project, from the newest diary day to the oldest and, on the same
   * day, from the last uploaded to the first. A project of another company comes back empty.
   */
  list(projectId: string): Promise<Photo[]>;
  /** Photos of a diary day (YYYY-MM-DD), in the same order as `list`. */
  listForDay(projectId: string, date: string): Promise<Photo[]>;
  /** A photo of another company or deleted comes back as undefined. */
  find(id: string): Promise<Photo | undefined>;
  /** undefined if the project does not exist or belongs to another company. */
  create(data: NewPhoto): Promise<Photo | undefined>;
  /** Marks as deleted, with who and when. false if it does not exist, belongs to another company or was already deleted. */
  delete(id: string): Promise<boolean>;
  /** Links the photo to another diary day. false if it does not exist, belongs to another company or was deleted. */
  moveToDay(id: string, date: string): Promise<boolean>;
  /** Bytes of the company non-deleted photos (photo and thumbnail), for the quota. */
  usedSpace(): Promise<number>;
}

/** Owner link of the project (#15): one active link per project. */
export interface OwnerLinksRepository {
  /** The non-revoked link of the project, expired or not. A project of another company comes back as undefined. */
  current(projectId: string): Promise<OwnerLink | undefined>;
  /**
   * Revokes the current link (if any) and stores the new one, together. undefined if the
   * project does not exist, belongs to another company or is archived; then nothing changes.
   */
  generate(projectId: string, tokenHash: Uint8Array, validUntil: Date): Promise<OwnerLink | undefined>;
  /** true if revoked now; false if there was no active link or the project belongs to another company. */
  revoke(projectId: string): Promise<boolean>;
}

/**
 * The only read without a session: the owner page. Receives only the token hash.
 * Every link that is not valid (wrong, expired, revoked, archived project) gives the
 * same answer: undefined.
 */
export interface PublicReader {
  /** `daysBefore` (YYYY-MM-DD): the next diary page, days before this date. */
  projectForLink(tokenHash: Uint8Array, daysBefore?: string): Promise<OwnerLinkProject | undefined>;
  /** Only a non-deleted photo of the link project. */
  photoForLink(tokenHash: Uint8Array, photoId: string): Promise<OwnerLinkPhoto | undefined>;
}

/** Who belongs to the company (#76). Today only the role of the session person is read. */
export interface MembersRepository {
  /**
   * Role of the session person in this company: only the owner changes the plan.
   * undefined if that person does not belong to the company.
   */
  myRole(): Promise<Role | undefined>;
}

/**
 * The subscription of the context company. The app never writes directly: the methods
 * that change go through database functions that check whether the session person is
 * the account owner (#76, #79). The plan only becomes Pro through the Pix trial or the
 * gateway webhook.
 */
export interface SubscriptionsRepository {
  /** The one of the context company. No row (should not happen): Free. */
  forCompany(): Promise<Subscription>;
  /** Cycle, payment method, card last digits and open charge (#79). */
  billing(): Promise<BillingData>;
  /**
   * The owner went to the gateway payment page: stores the checkout so the webhook
   * finds the company. Does not change the plan. `withTrial` with the trial already
   * used gives TesteJaUsado; a non-owner, SoODonoMudaOPlano.
   */
  startCheckout(gateway: string, checkoutId: string, withTrial: boolean): Promise<void>;
  /**
   * The owner created a Pix subscription at the gateway (issue 233): stores the gateway ids, the
   * cycle and the method 'pix', so the webhook finds the company. Never changes the plan, the
   * status or the dates. Owner only; with Pro already running, SubscriptionInOtherStatus.
   */
  linkPixSubscription(
    gateway: string,
    customerId: string,
    subscriptionId: string,
    cycle: ProBillingCycle,
  ): Promise<void>;
  /**
   * Starts the 14 days of Pro with no card and no Pix (issue 201). Returns the end of the
   * trial (the last instant of day 14, São Paulo). After it the account goes back to Free
   * with no grace. Once per company (TrialAlreadyUsed); owner only.
   */
  startTrial(): Promise<Date>;
  /** Starts the 14 days of Pro without a card. Returns the end of the trial. */
  startPixTrial(cycle: ProBillingCycle): Promise<Date>;
  /**
   * Cancels: Pro holds until the end of the trial or paid period. Call after the gateway
   * confirmed the cancellation. Returns until when Pro holds.
   */
  cancel(): Promise<Date>;
}

/**
 * Gateway webhook entry (#79), outside any session. Discards the repeated event
 * and applies the change to the company of the subscription or checkout.
 */
export interface BillingRepository {
  applyEvent(event: BillingEvent): Promise<EventResult>;
}

/** Repositories that only exist inside a company. */
export interface CompanyRepositories {
  projects: ProjectsRepository;
  entries: EntriesRepository;
  stages: StagesRepository;
  diary: DiaryRepository;
  crew: CrewRepository;
  photos: PhotosRepository;
  ownerLinks: OwnerLinksRepository;
  subscription: SubscriptionsRepository;
  members: MembersRepository;
}

export interface NewAccount {
  userId: string;
  email: string;
  name: string;
  passwordHash: string;
  companyId: string;
  companyName: string;
}

export interface Data {
  users: UsersRepository;
  sessions: SessionsRepository;
  loginAttempts: LoginAttemptsRepository;
  emailCodes: EmailCodesRepository;
  publicReader: PublicReader;
  /** Only for the billing gateway webhook (#79). */
  billing: BillingRepository;

  /** Creates user, company and membership as owner, all or nothing. */
  createAccount(account: NewAccount): Promise<'criada' | 'email_em_uso'>;

  /** Companies the user takes part in, from oldest to newest. */
  companiesOfUser(userId: string): Promise<string[]>;

  /**
   * The only door to company data. Everything `fn` does happens in a unit of work
   * (a transaction, on Postgres) tied to the context company.
   */
  forCompany<T>(context: CompanyContext, work: (repos: CompanyRepositories) => Promise<T>): Promise<T>;
}
