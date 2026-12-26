import { randomUUID } from 'node:crypto';
import { orderOfTotalsByStage } from '@/domain/rules/expense-by-stage';
import { projectPercent } from '@/domain/rules/stages';
import { trialEndsAt } from '@/domain/rules/billing';
import { todayInSaoPaulo } from '@/lib/dates';
import {
  SubscriptionInOtherStatus,
  TRIAL_DAYS,
  PlanLimit,
  ReadOnlyProject,
  OnlyOwnerChangesPlan,
  TrialAlreadyUsed,
  projectLimit,
  readOnlyProjects,
  currentPlan,
} from '@/domain/rules/plans';
import type {
  Photo,
  Subscription,
  BillingData,
  OwnerLinkDay,
  Stage,
  EntryFilter,
  JobTitleCount,
  Entry,
  ProgressChange,
  Project,
  Role,
  CrewMember,
  DayAttendance,
  DiaryEntry,
  Session,
  TotalByCategory,
  TotalByStage,
  User,
} from '@/domain/entities';
import type {
  PhotosRepository,
  Data,
  DiaryRepository,
  CrewRepository,
  EmailCode,
  StagesRepository,
} from '@/domain/repositories';

/** The in-memory adapter, with what only tests use. */
export interface MemoryData extends Data {
  /** Plays the role of billing (#79): changes a company's subscription. */
  changeSubscription(companyId: string, subscription: Subscription): void;
}

/**
 * In-memory adapter for the same ports. It serves fast tests and proves that the
 * interfaces do not depend on Postgres: it passes the same contract tests. It has
 * no RLS, so isolation comes only from the companyId filter, as it would have to be
 * on any database without RLS.
 */
export function createMemoryData(): MemoryData {
  const users = new Map<string, User>();
  const sessions = new Map<string, Session>();
  const emailCodes: (EmailCode & { usedAt: Date | null })[] = [];
  const attempts: { key: string; at: Date }[] = [];
  const members: { companyId: string; userId: string; role: Role; at: number }[] = [];
  const companies = new Map<string, string>();
  const subscriptions = new Map<string, Subscription>();
  // Mirror of the billing columns (migration 0011) and of the processed events.
  const charges = new Map<string, BillingData & { checkoutId: string | null; customerId: string | null }>();
  const processedEvents = new Set<string>();
  const emptyBilling = () => ({
    cycle: null,
    paymentMethod: null,
    cardLast4: null,
    nextChargeAt: null,
    pendingChargeId: null,
    gateway: null,
    gatewaySubscriptionId: null,
    checkoutId: null,
    customerId: null,
  });
  const billingOf = (companyId: string) => {
    let c = charges.get(companyId);
    if (!c) {
      c = emptyBilling();
      charges.set(companyId, c);
    }
    return c;
  };
  const projects: Project[] = [];
  const entries: (Entry & { deletedAt: Date | null; deletedBy: string | null })[] = [];
  const stages: (Stage & { archivedAt: Date | null; createdAt: Date })[] = [];
  const history: (ProgressChange & { companyId: string })[] = [];
  const diary: DiaryEntry[] = [];
  const people: (CrewMember & { companyId: string })[] = [];
  const attendances: (DayAttendance & { companyId: string; entryId: string })[] = [];
  const files: (Photo & { deletedAt: Date | null; deletedBy: string | null })[] = [];
  const links: {
    id: string;
    companyId: string;
    projectId: string;
    tokenHash: string;
    validUntil: Date;
    createdBy: string | null;
    createdAt: Date;
    revokedAt: Date | null;
  }[] = [];
  let clock = 0;
  // Clock that only moves forward: two things created in the same millisecond
  // still stay in order.
  const now = () => new Date(Date.now() + clock++);
  const hex = (hash: Uint8Array) => Buffer.from(hash).toString('hex');
  const validLink = (hash: Uint8Array) =>
    hash.length === 32
      ? links.find((l) => l.tokenHash === hex(hash) && l.revokedAt === null && l.validUntil > new Date())
      : undefined;

  return {
    billing: {
      // Mirror of aplicar_evento_de_cobranca (migration 0011).
      async applyEvent(e) {
        const key = `${e.gateway}\u0000${e.eventId}`;
        const find = (field: 'gatewaySubscriptionId' | 'checkoutId', value: string | null) =>
          value === null
            ? undefined
            : [...charges.entries()].find(([, c]) => c.gateway === e.gateway && c[field] === value)?.[0];
        const companyId = find('gatewaySubscriptionId', e.subscriptionId) ?? find('checkoutId', e.checkoutId);
        if (processedEvents.has(key)) return 'repetido';
        processedEvents.add(key);
        if (companyId === undefined) return 'sem_empresa';

        const m = e.change;
        const a = subscriptions.get(companyId)!;
        const c = billingOf(companyId);
        if (e.subscriptionId !== null) c.gatewaySubscriptionId = e.subscriptionId;
        if (e.customerId !== null) c.customerId = e.customerId;
        if (m.plan !== undefined) a.plan = m.plan;
        if (m.status !== undefined) a.status = m.status;
        // Same as the SQL (0014): a trial end that is already set is never pushed later or erased.
        if (m.trialEndsAt !== undefined) {
          const dates = [a.trialEndsAt, m.trialEndsAt].filter((d): d is Date => d !== null);
          a.trialEndsAt = dates.length === 0 ? null : new Date(Math.min(...dates.map((d) => d.getTime())));
        }
        if (m.paidUntil !== undefined) a.paidUntil = m.paidUntil;
        if (m.nextChargeAt !== undefined) c.nextChargeAt = m.nextChargeAt;
        if (m.cycle !== undefined) c.cycle = m.cycle;
        if (m.paymentMethod !== undefined) c.paymentMethod = m.paymentMethod;
        if (m.cardLast4 !== undefined) c.cardLast4 = m.cardLast4;
        if (m.pendingChargeId !== undefined) c.pendingChargeId = m.pendingChargeId;
        return 'aplicado';
      },
    },
    users: {
      async findByEmail(email) {
        const user = [...users.values()].find((u) => u.email === email);
        return user && { ...user };
      },
      async findById(id) {
        const user = users.get(id);
        return user && { ...user };
      },
      async markEmailVerified(userId, at) {
        const user = users.get(userId);
        if (user) user.emailVerifiedAt = at;
      },
      async resetPassword(userId, passwordHash, at) {
        const user = users.get(userId);
        if (!user) return;
        user.passwordHash = passwordHash;
        user.emailVerifiedAt ??= at;
      },
    },
    emailCodes: {
      async issue(code, now) {
        for (const c of emailCodes) {
          if (c.userId === code.userId && c.purpose === code.purpose && !c.usedAt) c.usedAt = now;
        }
        for (let i = emailCodes.length - 1; i >= 0; i--) {
          if (emailCodes[i]!.expiresAt < now) emailCodes.splice(i, 1);
        }
        emailCodes.push({ ...code, attempts: 0, createdAt: now, usedAt: null });
      },
      async findActive(userId, purpose, now) {
        const found = emailCodes
          .filter((c) => c.userId === userId && c.purpose === purpose && !c.usedAt && c.expiresAt > now)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
        if (!found) return undefined;
        return {
          id: found.id,
          userId: found.userId,
          purpose: found.purpose,
          codeHash: found.codeHash,
          expiresAt: found.expiresAt,
          attempts: found.attempts,
          createdAt: found.createdAt,
        };
      },
      async addAttempt(id, max) {
        const c = emailCodes.find((x) => x.id === id);
        if (!c || c.attempts >= max) return max;
        c.attempts += 1;
        return c.attempts;
      },
      async use(id, now) {
        const c = emailCodes.find((x) => x.id === id);
        if (!c || c.usedAt) return false;
        c.usedAt = now;
        return true;
      },
    },
    sessions: {
      async create(s) {
        sessions.set(s.idHash, { ...s });
      },
      async find(idHash) {
        const s = sessions.get(idHash);
        return s && { ...s };
      },
      async remove(idHash) {
        sessions.delete(idHash);
      },
      async removeAllOfUser(userId) {
        for (const [key, s] of sessions) if (s.userId === userId) sessions.delete(key);
      },
    },
    loginAttempts: {
      async countSince(keys, since) {
        return Object.fromEntries(
          keys.map((c) => [c, attempts.filter((t) => t.key === c && t.at > since).length]),
        );
      },
      async record(keys) {
        for (const key of keys) attempts.push({ key: key, at: new Date() });
      },
      async clear(key) {
        for (let i = attempts.length - 1; i >= 0; i--) if (attempts[i]?.key === key) attempts.splice(i, 1);
      },
      async recordAndCount(key, since) {
        for (let i = attempts.length - 1; i >= 0; i--) {
          const t = attempts[i];
          if (t?.key === key && t.at <= since) attempts.splice(i, 1);
        }
        attempts.push({ key: key, at: new Date() });
        return attempts.filter((t) => t.key === key && t.at > since).length;
      },
    },
    publicReader: {
      // Same rule as the obra_do_link and foto_do_link functions (migration 0007).
      async projectForLink(tokenHash, daysBefore) {
        const link = validLink(tokenHash);
        if (!link || (daysBefore !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(daysBefore))) return undefined;
        const project = projects.find((o) => o.id === link.projectId && o.companyId === link.companyId);
        if (!project || project.archivedAt !== null) return undefined;
        const ofProject = <T extends { companyId: string; projectId: string }>(x: T) =>
          x.companyId === link.companyId && x.projectId === link.projectId;

        const activeEntries = entries.filter((l) => ofProject(l) && l.deletedAt === null);
        const activeStages = stages.filter((e) => ofProject(e) && e.archivedAt === null);
        const diaryEntries = diary.filter(ofProject);
        const photos = files.filter((a) => ofProject(a) && a.deletedAt === null);
        const moments = [
          ...activeEntries.map((l) => l.updatedAt ?? l.createdAt),
          ...diaryEntries.map((d) => d.updatedAt ?? d.createdAt),
          ...activeStages.map((e) => e.updatedAt ?? e.createdAt),
          ...photos.map((a) => a.createdAt),
        ].map((d) => d.getTime());

        const today = todayInSaoPaulo();
        const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
        const before = daysBefore === undefined || daysBefore > tomorrow ? tomorrow : daysBefore;
        const page =
          before <= '2000-01-01'
            ? []
            : diaryEntries
                .filter((d) => d.date < before)
                .sort((a, b) => (a.date < b.date ? 1 : -1))
                .slice(0, 11);
        const days: OwnerLinkDay[] = page.slice(0, 10).map((d) => ({
          date: d.date,
          weather: d.weather,
          crewSize: d.crewSize,
          services: d.services,
          jobTitles: dayJobTitles(attendances.filter((p) => p.entryId === d.id)),
          photos: photos
            .filter((a) => a.diaryDate === d.date)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
            .map((a) => a.id),
        }));
        return {
          project: project.name,
          company: companies.get(link.companyId) ?? '',
          startDate: project.startDate,
          percent: projectPercent(activeStages),
          totalSpentCents: activeEntries
            .filter((l) => l.type === 'despesa')
            .reduce((s, l) => s + l.amountCents, 0),
          updatedAt: moments.length > 0 ? new Date(Math.max(...moments)) : null,
          days: days,
          hasMoreDays: page.length > 10,
        };
      },
      async photoForLink(tokenHash, photoId) {
        const link = validLink(tokenHash);
        if (!link) return undefined;
        const project = projects.find((o) => o.id === link.projectId && o.companyId === link.companyId);
        const a = files.find(
          (x) =>
            x.id === photoId &&
            x.companyId === link.companyId &&
            x.projectId === link.projectId &&
            x.deletedAt === null,
        );
        if (!project || project.archivedAt !== null || !a) return undefined;
        return {
          key: a.key,
          type: a.type,
          thumbnailKey: a.thumbnailKey,
          thumbnailType: a.thumbnailType,
        };
      },
    },
    async createAccount(c) {
      if ([...users.values()].some((u) => u.email === c.email)) return 'email_em_uso';
      users.set(c.userId, {
        id: c.userId,
        email: c.email,
        name: c.name,
        passwordHash: c.passwordHash,
        emailVerifiedAt: null,
      });
      companies.set(c.companyId, c.companyName);
      subscriptions.set(c.companyId, { plan: 'free', status: null, trialEndsAt: null, paidUntil: null });
      members.push({ companyId: c.companyId, userId: c.userId, role: 'dono', at: clock++ });
      return 'criada';
    },
    changeSubscription(companyId, subscription) {
      if (!companies.has(companyId)) throw new Error('empresa não existe');
      subscriptions.set(companyId, { ...subscription });
    },
    async companiesOfUser(userId) {
      return members
        .filter((m) => m.userId === userId)
        .sort((a, b) => a.at - b.at)
        .map((m) => m.companyId);
    },
    async forCompany(ctx, fn) {
      const { companyId, userId } = ctx;
      const ofCompany = (id: string) => projects.find((o) => o.id === id && o.companyId === companyId);

      // Mirror of the plan triggers (migration 0010): creating beyond the limit gives
      // PlanLimit (OB001); changing a read-only project, or something of it, gives
      // ReadOnlyProject (OB002). Archiving and reading stay free.
      const companySubscription = (): Subscription =>
        subscriptions.get(companyId) ?? { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
      const currentLimit = () => projectLimit(currentPlan(companySubscription(), new Date()));
      const requireOwner = () => {
        const m = members.find((x) => x.companyId === companyId && x.userId === userId);
        if (m?.role !== 'dono') throw new OnlyOwnerChangesPlan();
      };
      const activeOfCompany = () =>
        projects.filter((o) => o.companyId === companyId && o.archivedAt === null);
      const requireEditable = (projectId: string) => {
        if (readOnlyProjects(activeOfCompany(), currentLimit()).has(projectId)) throw new ReadOnlyProject();
      };
      const nameOf = (id: string | null) => (id ? (users.get(id)?.name ?? null) : null);
      const copy = (o: Project): Project => ({ ...o, createdByName: nameOf(o.createdBy) });
      const newestFirst = (a: Project, b: Project) => b.createdAt.getTime() - a.createdAt.getTime();

      const activeEntry = (id: string) =>
        entries.find((l) => l.id === id && l.companyId === companyId && l.deletedAt === null);
      const copyEntry = (l: Entry): Entry => ({
        id: l.id,
        companyId: l.companyId,
        projectId: l.projectId,
        type: l.type,
        category: l.category,
        amountCents: l.amountCents,
        date: l.date,
        description: l.description,
        stageId: l.stageId,
        // Current name, even for an archived stage (issue 105).
        stageName:
          l.stageId === null
            ? null
            : (stages.find((e) => e.id === l.stageId && e.companyId === companyId)?.name ?? null),
        createdBy: l.createdBy,
        createdByName: nameOf(l.createdBy),
        createdAt: l.createdAt,
        updatedBy: l.updatedBy,
        updatedByName: nameOf(l.updatedBy),
        updatedAt: l.updatedAt,
      });
      const filtered = (f: EntryFilter) =>
        entries.filter(
          (l) =>
            l.companyId === companyId &&
            l.deletedAt === null &&
            l.projectId === f.projectId &&
            (f.from === undefined || l.date >= f.from) &&
            (f.to === undefined || l.date <= f.to) &&
            (f.type === undefined || l.type === f.type) &&
            (f.category === undefined || l.category === f.category),
        );

      const activeStage = (id: string) =>
        stages.find((e) => e.id === id && e.companyId === companyId && e.archivedAt === null);
      // The composite key from 0012: stage of the same company and project, active or not.
      const stageBelongsToProject = (stageId: string, projectId: string) =>
        stages.some((e) => e.id === stageId && e.companyId === companyId && e.projectId === projectId);
      // The lancamentos_etapa_so_em_despesa check from 0012.
      const requireStageOnlyOnExpense = (type: string, stageId: string | null) => {
        if (stageId !== null && type !== 'despesa')
          throw new Error('violates check constraint "lancamentos_etapa_so_em_despesa"');
      };
      const copyStage = (e: Stage): Stage => ({
        id: e.id,
        companyId: e.companyId,
        projectId: e.projectId,
        name: e.name,
        position: e.position,
        weight: e.weight,
        percentComplete: e.percentComplete,
        updatedBy: e.updatedBy,
        updatedByName: nameOf(e.updatedBy),
        updatedAt: e.updatedAt,
      });
      const listStages = (projectId: string) =>
        stages
          .filter((e) => e.companyId === companyId && e.projectId === projectId && e.archivedAt === null)
          .sort((a, b) => a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime())
          .map(copyStage);

      const stagesRepo: StagesRepository = {
        async list(projectId) {
          return listStages(projectId);
        },
        async find(id) {
          const e = activeStage(id);
          return e && copyStage(e);
        },
        async saveList(projectId, items) {
          if (!ofCompany(projectId)) return undefined;
          requireEditable(projectId);
          const existing = stages.filter(
            (e) => e.companyId === companyId && e.projectId === projectId && e.archivedAt === null,
          );
          // Check everything before changing anything.
          const kept = items.flatMap((e) => (e.id === undefined ? [] : [e.id]));
          if (new Set(kept).size !== kept.length) return undefined;
          if (kept.some((id) => !existing.some((e) => e.id === id))) return undefined;

          for (const e of existing) if (!kept.includes(e.id)) e.archivedAt = new Date();
          for (const [order, item] of items.entries()) {
            const current = existing.find((e) => e.id === item.id);
            if (!current) {
              stages.push({
                id: randomUUID(),
                companyId: companyId,
                projectId: projectId,
                name: item.name,
                position: order,
                weight: item.weight,
                percentComplete: 0,
                updatedBy: null,
                updatedByName: null,
                updatedAt: null,
                archivedAt: null,
                createdAt: now(),
              });
            } else if (
              current.name !== item.name ||
              current.weight !== item.weight ||
              current.position !== order
            ) {
              current.name = item.name;
              current.weight = item.weight;
              current.position = order;
              current.updatedBy = userId;
              current.updatedAt = new Date();
            }
          }
          return listStages(projectId);
        },
        async updateProgress(id, percent, expected) {
          const e = activeStage(id);
          if (!e) return undefined;
          requireEditable(e.projectId);
          const previousPercent = e.percentComplete;
          if (expected !== undefined && expected !== previousPercent)
            return { status: 'mudou_antes', stage: copyStage(e) };
          if (previousPercent === percent) return { status: 'sem_mudanca', stage: copyStage(e) };
          e.percentComplete = percent;
          e.updatedBy = userId;
          e.updatedAt = new Date();
          history.push({
            id: randomUUID(),
            companyId,
            stageId: id,
            from: previousPercent,
            to: percent,
            createdBy: userId,
            createdByName: null,
            createdAt: now(),
          });
          return { status: 'salvo', stage: copyStage(e) };
        },
        async history(stageId) {
          return history
            .filter((h) => h.companyId === companyId && h.stageId === stageId)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map((h) => ({
              id: h.id,
              stageId: h.stageId,
              from: h.from,
              to: h.to,
              createdBy: h.createdBy,
              createdByName: nameOf(h.createdBy),
              createdAt: h.createdAt,
            }));
        },
      };

      const copyDiaryEntry = (r: DiaryEntry): DiaryEntry => ({
        ...r,
        createdByName: nameOf(r.createdBy),
        updatedByName: nameOf(r.updatedBy),
      });
      const diaryEntryOfDay = (projectId: string, date: string) =>
        diary.find((r) => r.companyId === companyId && r.projectId === projectId && r.date === date);

      const diaryRepo: DiaryRepository = {
        async list(projectId, page = {}) {
          if (page.before !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(page.before)) return [];
          const limit = Math.min(Math.max(Math.trunc(page.limit ?? 20), 1), 100);
          return diary
            .filter(
              (r) =>
                r.companyId === companyId &&
                r.projectId === projectId &&
                (page.before === undefined || r.date < page.before),
            )
            .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
            .slice(0, limit)
            .map(copyDiaryEntry);
        },
        async findByDate(projectId, date) {
          const r = diaryEntryOfDay(projectId, date);
          return r && copyDiaryEntry(r);
        },
        async create(d) {
          if (!ofCompany(d.projectId)) return undefined;
          requireEditable(d.projectId);
          if (diaryEntryOfDay(d.projectId, d.date)) return { status: 'dia_ja_registrado' };
          const r: DiaryEntry = {
            id: randomUUID(),
            companyId: companyId,
            projectId: d.projectId,
            date: d.date,
            weather: d.weather,
            crewSize: d.crewSize,
            services: d.services,
            createdBy: userId,
            createdByName: null,
            createdAt: now(),
            updatedBy: null,
            updatedByName: null,
            updatedAt: null,
          };
          diary.push(r);
          return { status: 'salvo', entry: copyDiaryEntry(r) };
        },
        async update(id, d) {
          const r = diary.find((x) => x.id === id && x.companyId === companyId);
          if (!r) return undefined;
          const changes = Object.entries(d).filter(([, v]) => v !== undefined);
          if (changes.length === 0) return { status: 'salvo', entry: copyDiaryEntry(r) };
          requireEditable(r.projectId);
          if (d.date !== undefined && d.date !== r.date && diaryEntryOfDay(r.projectId, d.date))
            return { status: 'dia_ja_registrado' };
          if (d.date !== undefined) r.date = d.date;
          if (d.weather !== undefined) r.weather = d.weather;
          if (d.crewSize !== undefined) r.crewSize = d.crewSize;
          if (d.services !== undefined) r.services = d.services;
          r.updatedBy = userId;
          r.updatedAt = now();
          return { status: 'salvo', entry: copyDiaryEntry(r) };
        },
      };

      const companyMember = (id: string) => people.find((p) => p.id === id && p.companyId === companyId);
      const copyMember = (p: (typeof people)[number]): CrewMember => ({
        id: p.id,
        name: p.name,
        jobTitle: p.jobTitle,
        createdAt: p.createdAt,
        archivedAt: p.archivedAt,
      });
      const byName = (a: { name: string; id: string }, b: { name: string; id: string }) => {
        const x = a.name.toLowerCase();
        const y = b.name.toLowerCase();
        return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : 1;
      };
      const attendanceOf = (entryId: string): DayAttendance[] =>
        attendances
          .filter((p) => p.companyId === companyId && p.entryId === entryId)
          .map((p) => ({ p, pessoa: companyMember(p.memberId)! }))
          .sort((a, b) => byName(a.pessoa, b.pessoa))
          .map(({ p }) => ({ memberId: p.memberId, jobTitle: p.jobTitle }));
      const crewRepo: CrewRepository = {
        async list(options = {}) {
          return people
            .filter((p) => p.companyId === companyId && (options.withArchived || p.archivedAt === null))
            .sort(byName)
            .map(copyMember);
        },
        async find(id) {
          const p = companyMember(id);
          return p && copyMember(p);
        },
        async create(input) {
          const p = {
            id: randomUUID(),
            companyId,
            name: input.name,
            jobTitle: input.jobTitle,
            createdAt: now(),
            archivedAt: null,
          };
          people.push(p);
          return copyMember(p);
        },
        async update(id, input) {
          const p = companyMember(id);
          if (!p || p.archivedAt !== null) return undefined;
          if (input.name !== undefined) p.name = input.name;
          if (input.jobTitle !== undefined) p.jobTitle = input.jobTitle;
          return copyMember(p);
        },
        async archive(id) {
          const p = companyMember(id);
          if (!p || p.archivedAt !== null) return false;
          p.archivedAt = now();
          return true;
        },
        async restore(id) {
          const p = companyMember(id);
          if (!p || p.archivedAt === null) return false;
          p.archivedAt = null;
          return true;
        },
        async attendanceForEntry(entryId) {
          return attendanceOf(entryId);
        },
        async saveAttendance(entryId, memberIds) {
          const diaryEntry = diary.find((d) => d.id === entryId && d.companyId === companyId);
          const ids = [...new Set(memberIds)];
          if (!diaryEntry || !ids.every((id) => companyMember(id))) return false;
          for (let i = attendances.length - 1; i >= 0; i--) {
            const p = attendances[i]!;
            if (p.companyId === companyId && p.entryId === entryId && !ids.includes(p.memberId))
              attendances.splice(i, 1);
          }
          for (const id of ids) {
            const already = attendances.some(
              (p) => p.companyId === companyId && p.entryId === entryId && p.memberId === id,
            );
            if (!already)
              attendances.push({ companyId, entryId, memberId: id, jobTitle: companyMember(id)!.jobTitle });
          }
          return true;
        },
        async previousAttendance(projectId, date) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
          const previous = diary
            .filter(
              (d) =>
                d.companyId === companyId &&
                d.projectId === projectId &&
                d.date < date &&
                attendances.some((p) => p.companyId === companyId && p.entryId === d.id),
            )
            .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
          return previous ? attendanceOf(previous.id).map((p) => p.memberId) : [];
        },
      };

      const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const visibleFile = (a: (typeof files)[number]) => a.companyId === companyId && a.deletedAt === null;
      const copyFile = (a: (typeof files)[number]): Photo => {
        const copy: Photo & { deletedAt?: Date | null; deletedBy?: string | null } = {
          ...a,
          createdByName: nameOf(a.createdBy),
        };
        delete copy.deletedAt;
        delete copy.deletedBy;
        return copy;
      };
      const filesRepo: PhotosRepository = {
        async list(projectId) {
          return files
            .filter((a) => visibleFile(a) && a.projectId === projectId)
            .sort(
              (a, b) =>
                b.diaryDate.localeCompare(a.diaryDate) || b.createdAt.getTime() - a.createdAt.getTime(),
            )
            .map(copyFile);
        },
        async listForDay(projectId, date) {
          return files
            .filter((a) => visibleFile(a) && a.projectId === projectId && a.diaryDate === date)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map(copyFile);
        },
        async find(id) {
          const a = files.find((x) => x.id === id && visibleFile(x));
          return a && copyFile(a);
        },
        async create(d) {
          if (!UUID.test(d.projectId) || !ofCompany(d.projectId)) return undefined;
          requireEditable(d.projectId);
          // Like the database unique constraint: a repeated key is an error, not a result.
          if (files.some((a) => a.key === d.key || a.thumbnailKey === d.thumbnailKey))
            throw new Error('chave de arquivo repetida');
          const a = {
            id: randomUUID(),
            companyId,
            ...d,
            createdBy: userId,
            createdByName: null,
            createdAt: now(),
            deletedAt: null,
            deletedBy: null,
          };
          files.push(a);
          return copyFile(a);
        },
        async delete(id) {
          const a = files.find((x) => x.id === id && visibleFile(x));
          if (!a) return false;
          requireEditable(a.projectId);
          a.deletedAt = now();
          a.deletedBy = userId;
          return true;
        },
        async moveToDay(id, date) {
          const a = files.find((x) => x.id === id && visibleFile(x));
          if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
          requireEditable(a.projectId);
          a.diaryDate = date;
          return true;
        },
        async usedSpace() {
          return files.filter(visibleFile).reduce((sum, a) => sum + a.size + a.thumbnailSize, 0);
        },
      };

      const currentLink = (projectId: string) =>
        links.find((l) => l.companyId === companyId && l.projectId === projectId && l.revokedAt === null);
      const revokeLink = (projectId: string) => {
        const l = currentLink(projectId);
        if (l) l.revokedAt = new Date();
        return l !== undefined;
      };
      const copyLink = (l: (typeof links)[number]) => ({
        id: l.id,
        projectId: l.projectId,
        validUntil: l.validUntil,
        createdAt: l.createdAt,
        createdByName: nameOf(l.createdBy),
      });

      return fn({
        ownerLinks: {
          async current(projectId) {
            const l = currentLink(projectId);
            return l && copyLink(l);
          },
          async generate(projectId, tokenHash, validUntil) {
            const o = ofCompany(projectId);
            if (!o || o.archivedAt !== null || tokenHash.length !== 32) return undefined;
            const createdAt = now();
            if (validUntil <= createdAt || validUntil.getTime() > createdAt.getTime() + 366 * 86_400_000)
              throw new Error('validade fora da regra');
            if (links.some((l) => l.tokenHash === hex(tokenHash))) throw new Error('token repetido');
            revokeLink(projectId);
            const l = {
              id: randomUUID(),
              companyId,
              projectId,
              tokenHash: hex(tokenHash),
              validUntil,
              createdBy: userId ?? null,
              createdAt,
              revokedAt: null,
            };
            links.push(l);
            return copyLink(l);
          },
          async revoke(projectId) {
            return revokeLink(projectId);
          },
        },
        subscription: {
          async forCompany() {
            return { ...companySubscription() };
          },
          async billing() {
            const { checkoutId: _c, customerId: _cl, ...rest } = billingOf(companyId);
            void _c;
            void _cl;
            return { ...rest };
          },
          // Mirrors of the migration 0011 functions.
          async startCheckout(gateway, checkoutId, withTrial) {
            requireOwner();
            if (withTrial && companySubscription().trialEndsAt !== null) throw new TrialAlreadyUsed();
            const c = billingOf(companyId);
            c.gateway = gateway;
            c.checkoutId = checkoutId;
          },
          // Mirror of link_pix_subscription (migration 0015).
          async linkPixSubscription(gateway, customerId, subscriptionId, cycle) {
            requireOwner();
            const sub = companySubscription();
            const status = sub.status;
            if (status === 'ativa' || status === 'atrasada') throw new SubscriptionInOtherStatus();
            const c = billingOf(companyId);
            const trialRunning = sub.trialEndsAt !== null && sub.trialEndsAt.getTime() > Date.now();
            if (status === 'teste' && trialRunning && c.gatewaySubscriptionId !== null) {
              throw new SubscriptionInOtherStatus();
            }
            c.gateway = gateway;
            c.customerId = customerId;
            c.gatewaySubscriptionId = subscriptionId;
            c.cycle = cycle;
            c.paymentMethod = 'pix';
          },
          async startTrial() {
            requireOwner();
            const a = companySubscription();
            if (a.trialEndsAt !== null) throw new TrialAlreadyUsed();
            if (currentPlan(a, new Date()) === 'pro') throw new SubscriptionInOtherStatus();
            const end = trialEndsAt(new Date());
            subscriptions.set(companyId, { plan: 'pro', status: 'teste', trialEndsAt: end, paidUntil: null });
            Object.assign(billingOf(companyId), {
              nextChargeAt: null,
              cycle: null,
              paymentMethod: null,
              cardLast4: null,
              pendingChargeId: null,
            });
            return end;
          },
          async startPixTrial(cycle) {
            requireOwner();
            const a = companySubscription();
            if (a.trialEndsAt !== null) throw new TrialAlreadyUsed();
            if (currentPlan(a, new Date()) === 'pro') throw new SubscriptionInOtherStatus();
            const end = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
            subscriptions.set(companyId, { plan: 'pro', status: 'teste', trialEndsAt: end, paidUntil: end });
            Object.assign(billingOf(companyId), {
              nextChargeAt: end,
              cycle,
              paymentMethod: 'pix',
              cardLast4: null,
              pendingChargeId: null,
            });
            return end;
          },
          async cancel() {
            requireOwner();
            const a = companySubscription();
            if (a.plan !== 'pro' || a.status === null || a.status === 'cancelada') {
              throw new SubscriptionInOtherStatus();
            }
            const until = (a.status === 'teste' ? a.trialEndsAt : a.paidUntil) as Date;
            subscriptions.set(companyId, { ...a, status: 'cancelada', paidUntil: until });
            Object.assign(billingOf(companyId), {
              nextChargeAt: null,
              pendingChargeId: null,
              checkoutId: null,
            });
            return until;
          },
        },
        members: {
          async myRole() {
            return members.find((m) => m.companyId === companyId && m.userId === userId)?.role;
          },
        },
        stages: stagesRepo,
        diary: diaryRepo,
        crew: crewRepo,
        photos: filesRepo,
        projects: {
          async list() {
            return projects
              .filter((o) => o.companyId === companyId)
              .sort(newestFirst)
              .map(copy);
          },
          async listActive() {
            return projects
              .filter((o) => o.companyId === companyId && o.archivedAt === null)
              .sort(newestFirst)
              .map(copy);
          },
          async countActive() {
            return projects.filter((o) => o.companyId === companyId && o.archivedAt === null).length;
          },
          async find(id) {
            const o = ofCompany(id);
            return o && copy(o);
          },
          async create(d) {
            const limit = currentLimit();
            if (limit !== null && activeOfCompany().length >= limit) throw new PlanLimit();
            const project: Project = {
              id: randomUUID(),
              companyId: companyId,
              name: d.name,
              address: d.address ?? null,
              startDate: d.startDate ?? null,
              plannedValueCents: d.plannedValueCents ?? null,
              createdBy: userId,
              createdByName: null,
              createdAt: now(),
              archivedAt: null,
            };
            projects.push(project);
            return copy(project);
          },
          async update(id, d) {
            const o = ofCompany(id);
            if (!o) return undefined;
            if (o.archivedAt === null) requireEditable(o.id);
            if (d.name !== undefined) o.name = d.name;
            if (d.address !== undefined) o.address = d.address;
            if (d.startDate !== undefined) o.startDate = d.startDate;
            if (d.plannedValueCents !== undefined) o.plannedValueCents = d.plannedValueCents;
            return copy(o);
          },
          async archive(id) {
            const o = ofCompany(id);
            if (!o || o.archivedAt !== null) return false;
            o.archivedAt = new Date();
            return true;
          },
        },
        entries: {
          async list(filter) {
            return filtered(filter)
              .sort((a, b) =>
                a.date === b.date ? b.createdAt.getTime() - a.createdAt.getTime() : a.date < b.date ? 1 : -1,
              )
              .map(copyEntry);
          },
          async find(id) {
            const l = activeEntry(id);
            return l && copyEntry(l);
          },
          async create(d) {
            if (!ofCompany(d.projectId)) return undefined;
            requireEditable(d.projectId);
            const stageId = d.stageId ?? null;
            if (stageId !== null && !stageBelongsToProject(stageId, d.projectId)) return undefined;
            requireStageOnlyOnExpense(d.type, stageId);
            const l: (typeof entries)[number] = {
              id: randomUUID(),
              companyId: companyId,
              projectId: d.projectId,
              type: d.type,
              category: d.category,
              amountCents: d.amountCents,
              date: d.date,
              description: d.description ?? null,
              stageId: stageId,
              stageName: null,
              createdBy: userId,
              createdByName: null,
              createdAt: now(),
              updatedBy: null,
              updatedByName: null,
              updatedAt: null,
              deletedAt: null,
              deletedBy: null,
            };
            entries.push(l);
            return copyEntry(l);
          },
          async update(id, d) {
            const l = activeEntry(id);
            if (!l) return undefined;
            requireEditable(l.projectId);
            if (
              d.stageId !== undefined &&
              d.stageId !== null &&
              !stageBelongsToProject(d.stageId, l.projectId)
            )
              return undefined;
            requireStageOnlyOnExpense(d.type ?? l.type, d.stageId === undefined ? l.stageId : d.stageId);
            if (d.type !== undefined) l.type = d.type;
            if (d.category !== undefined) l.category = d.category;
            if (d.amountCents !== undefined) l.amountCents = d.amountCents;
            if (d.date !== undefined) l.date = d.date;
            if (d.description !== undefined) l.description = d.description;
            if (d.stageId !== undefined) l.stageId = d.stageId;
            if (Object.values(d).some((v) => v !== undefined)) {
              l.updatedBy = userId;
              l.updatedAt = new Date();
            }
            return copyEntry(l);
          },
          async delete(id) {
            const l = activeEntry(id);
            if (!l) return false;
            requireEditable(l.projectId);
            l.deletedAt = new Date();
            l.deletedBy = userId;
            return true;
          },
          async totalsByCategory(filter) {
            const totals = new Map<string, TotalByCategory>();
            for (const l of filtered(filter)) {
              const key = `${l.type}:${l.category}`;
              const t = totals.get(key) ?? {
                type: l.type,
                category: l.category,
                count: 0,
                totalCents: 0,
              };
              t.count += 1;
              t.totalCents += l.amountCents;
              totals.set(key, t);
            }
            return [...totals.values()].sort((a, b) =>
              a.type === b.type ? a.category.localeCompare(b.category) : a.type.localeCompare(b.type),
            );
          },
          async totalsByStage(filter) {
            const totals = new Map<string | null, TotalByStage>();
            for (const l of filtered({ ...filter, type: 'despesa' })) {
              const stage =
                l.stageId === null
                  ? undefined
                  : stages.find((e) => e.id === l.stageId && e.companyId === companyId);
              const t = totals.get(l.stageId) ?? {
                stageId: l.stageId,
                name: stage?.name ?? null,
                position: stage?.position ?? null,
                archived: stage ? stage.archivedAt !== null : false,
                count: 0,
                totalCents: 0,
              };
              t.count += 1;
              t.totalCents += l.amountCents;
              totals.set(l.stageId, t);
            }
            return [...totals.values()].sort(orderOfTotalsByStage);
          },
          async lastExpenseStage(projectId) {
            const last = entries
              .filter(
                (l) =>
                  l.companyId === companyId &&
                  l.projectId === projectId &&
                  l.type === 'despesa' &&
                  l.deletedAt === null,
              )
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
            if (!last || last.stageId === null) return null;
            return activeStage(last.stageId) ? last.stageId : null;
          },
        },
      });
    },
  };
}

/** Same grouping as the obra_do_link function (migration 0009): most numerous first, ties by name. */
function dayJobTitles(attendances: readonly DayAttendance[]): JobTitleCount[] {
  const counts = new Map<string, number>();
  for (const p of attendances) counts.set(p.jobTitle, (counts.get(p.jobTitle) ?? 0) + 1);
  return [...counts]
    .map(([jobTitle, count]) => ({ jobTitle, count }))
    .sort((a, b) => b.count - a.count || (a.jobTitle < b.jobTitle ? -1 : 1));
}
