import type { Entry, Project, TotalByCategory } from '../entities';
import type { CompanyRepositories } from '../repositories';
import { shiftMonth, isValidDate, formatDate, TIME_ZONE, monthBounds, monthOf, monthName } from '@/lib/dates';
import { summarizeTotals, categoryLabel, totalsOfType, type CategoryRow, type Summary } from './entries';
import { labels } from '@/i18n/pt-BR/labels';
import { expensesByStage, NO_STAGE, type StageRow } from './expense-by-stage';

// Financial report of the period (issue #12). Only the period and the numbers live
// here; the PDF drawing stays with the route that generates it.

/** The screen options: this month, the previous month, since the start or two dates. */
export type PeriodChoice = 'mes' | 'mes-anterior' | 'inicio' | 'datas';

export interface PeriodRequest {
  choice: PeriodChoice;
  /** Only for "datas": YYYY-MM-DD, both inclusive. */
  from?: string;
  to?: string;
}

export interface Period {
  /** Without `from` means no limit at the start (project without a start date). */
  from?: string;
  to: string;
  /** "Dezembro 2026", "Desde 02/09/2026" or "01/12/2026 a 16/12/2026". */
  label: string;
  /** Part of the file name: "2026-12", "inicio" or "2026-12-01-a-2026-12-16". */
  fileSuffix: string;
}

export type PeriodError = 'datas-invalidas' | 'datas-invertidas';

/**
 * Turns the screen choice into dates. `today` comes from `todayInSaoPaulo()`.
 * "Desde o início" uses the project start date; without it, it takes everything up to today.
 */
export function resolvePeriod(
  request: PeriodRequest,
  today: string,
  project: Pick<Project, 'startDate'>,
): Period | { error: PeriodError } {
  switch (request.choice) {
    case 'mes':
    case 'mes-anterior': {
      const month = request.choice === 'mes' ? monthOf(today) : shiftMonth(monthOf(today), -1);
      return { ...monthBounds(month), label: monthName(month), fileSuffix: month };
    }
    case 'inicio': {
      const startDate = project.startDate ?? undefined;
      return {
        from: startDate,
        to: today,
        label: startDate ? labels.period.since(formatDate(startDate)) : labels.period.sinceStart,
        fileSuffix: 'inicio',
      };
    }
    case 'datas': {
      const { from: from, to: to } = request;
      if (!from || !to || !isValidDate(from) || !isValidDate(to)) return { error: 'datas-invalidas' };
      if (from > to) return { error: 'datas-invertidas' };
      return {
        from: from,
        to: to,
        label: labels.period.range(formatDate(from), formatDate(to)),
        fileSuffix: `${from}-a-${to}`,
      };
    }
  }
}

export interface ReportRow extends CategoryRow {
  /** Share of the type total, in tenths of a percentage point: 382 = 38.2%. */
  tenthsOfPercent: number;
}

export interface ReportEntry {
  /** "16/12/2026". */
  date: string;
  type: 'Despesa' | 'Receita';
  category: string;
  description: string;
  /**
   * Stage column, Pro only (issue 105): the stage name, "Sem etapa", or "—" on
   * income. null on Free, which does not show the column.
   */
  stage: string | null;
  postedBy: string;
  /** Negative for expense, positive for income. */
  signedAmountCents: number;
}

export interface Report {
  project: string;
  period: string;
  /** "16/12/2026 às 21:40", in the São Paulo time zone. */
  generatedAt: string;
  summary: Summary;
  expenses: ReportRow[];
  totalExpenses: { count: number; totalCents: number };
  income: ReportRow[];
  totalIncome: { count: number; totalCents: number };
  /** "Investimento por etapa" section, Pro only (issue 105). null on Free. */
  expensesByStage: StageRow[] | null;
  /** From oldest to newest. */
  entries: ReportEntry[];
}

const timeInSaoPaulo = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** 2026-12-17T00:40Z → "16/12/2026 às 21:40". */
export function formatGeneratedAt(when: Date): string {
  const p = Object.fromEntries(timeInSaoPaulo.formatToParts(when).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}`;
}

/**
 * Share of a total in tenths of a percentage point, rounding to the nearest.
 * A zero total gives zero (a category without entries shows up with 0%).
 */
export function tenthsOfPercent(part: number, total: number): number {
  return total > 0 ? Math.round((part * 1000) / total) : 0;
}

function rowsOfType(totals: readonly TotalByCategory[], type: 'despesa' | 'receita') {
  const rows = totalsOfType(totals, type);
  const total = rows.reduce(
    (sum, l) => ({
      count: sum.count + l.count,
      totalCents: sum.totalCents + l.totalCents,
    }),
    { count: 0, totalCents: 0 },
  );
  return {
    rows: rows.map((l) => ({
      ...l,
      tenthsOfPercent: tenthsOfPercent(l.totalCents, total.totalCents),
    })),
    total,
  };
}

/** Gathers what the PDF shows. `entries` comes from `list`, from newest to oldest. */
export function buildReport(input: {
  project: Pick<Project, 'name'>;
  period: Pick<Period, 'label'>;
  totals: readonly TotalByCategory[];
  entries: readonly Entry[];
  generatedAt: Date;
  /** The rows by stage on Pro; null or absent on Free. */
  expensesByStage?: StageRow[] | null;
}): Report {
  const byStage = input.expensesByStage ?? null;
  const expenses = rowsOfType(input.totals, 'despesa');
  const income = rowsOfType(input.totals, 'receita');
  return {
    project: input.project.name,
    period: input.period.label,
    generatedAt: formatGeneratedAt(input.generatedAt),
    summary: summarizeTotals(input.totals),
    expenses: expenses.rows,
    totalExpenses: expenses.total,
    income: income.rows,
    totalIncome: income.total,
    expensesByStage: byStage,
    entries: [...input.entries].reverse().map((l) => ({
      date: formatDate(l.date),
      type: l.type === 'despesa' ? 'Despesa' : 'Receita',
      category: categoryLabel(l.type, l.category),
      description: l.description ?? '',
      stage: byStage === null ? null : l.type === 'receita' ? '—' : (l.stageName ?? NO_STAGE),
      postedBy: l.createdByName ?? '',
      signedAmountCents: l.type === 'despesa' ? -l.amountCents : l.amountCents,
    })),
  };
}

/**
 * Reads and builds the report of an active project of the company. Runs inside
 * `forCompany`. A project from another company, archived or nonexistent gives
 * undefined; an impossible period gives the error.
 */
export async function projectReport(
  repos: CompanyRepositories,
  projectId: string,
  request: PeriodRequest,
  today: string,
  now: Date,
): Promise<{ report: Report; period: Period } | { error: PeriodError } | undefined> {
  const project = await repos.projects.find(projectId);
  if (!project || project.archivedAt) return undefined;
  const period = resolvePeriod(request, today, project);
  if ('error' in period) return period;
  const filter = { projectId: project.id, from: period.from, to: period.to };
  const totals = await repos.entries.totalsByCategory(filter);
  const entries = await repos.entries.list(filter);
  // The total by stage is Pro: on Free it returns null and the PDF comes out without the section.
  const byStage = await expensesByStage(repos, filter, now);
  return {
    report: buildReport({
      project: project,
      period: period,
      totals: totals,
      entries: entries,
      generatedAt: now,
      expensesByStage: byStage,
    }),
    period: period,
  };
}

/** The "Despesas de [mês]" card of the report screen (issue 105). */
export interface ExpensesSummary {
  count: number;
  totalCents: number;
  /** "Por categoria" tab, for every plan. */
  byCategory: ReportRow[];
  /** "Por etapa" tab, Pro only. null on Free: the sum by stage does not leave the server. */
  byStage: StageRow[] | null;
}

/**
 * Reads the expense summary of the period of an active project of the company,
 * inside `forCompany`. A project from another company, archived or nonexistent
 * gives undefined; an impossible period gives the error.
 */
export async function expensesSummary(
  repos: CompanyRepositories,
  projectId: string,
  request: PeriodRequest,
  today: string,
  now: Date,
): Promise<ExpensesSummary | { error: PeriodError } | undefined> {
  const project = await repos.projects.find(projectId);
  if (!project || project.archivedAt) return undefined;
  const period = resolvePeriod(request, today, project);
  if ('error' in period) return period;
  const filter = { projectId: project.id, from: period.from, to: period.to };
  const expenses = rowsOfType(await repos.entries.totalsByCategory(filter), 'despesa');
  return {
    count: expenses.total.count,
    totalCents: expenses.total.totalCents,
    byCategory: expenses.rows,
    byStage: await expensesByStage(repos, filter, now),
  };
}
