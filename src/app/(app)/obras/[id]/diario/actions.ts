'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { editDiaryEntry, timeline, createDiaryEntry, entryOfActiveProject } from '@/domain/rules/diary';
import { saveAttendance } from '@/domain/rules/crew';
import { attachPhotosToDay } from '@/domain/rules/photos';
import { data } from '@/infra/data';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndMonth, isValidDate, todayInSaoPaulo } from '@/lib/dates';
import { screenPhoto } from '../fotos/load';
import type { ScreenPhoto } from '../fotos/photo-helpers';
import { rowDay, type RowDay } from './diary-helpers';
import {
  readDayForm,
  readDayPhotos,
  readWhoCame,
  DIARY_MESSAGES,
  errorsSummary,
  type DayErrors,
} from './validation';

// Project diary actions (#14). Same pattern as the other features:
// 1. requireSession()  2. validate with zod  3. read/write only through
// data().forCompany(session, ...). The company comes from the session; the project id comes
// from the form, but the repository only accepts a project of the session's company.

export interface DayState {
  /** General message, at the top of the screen. */
  error?: string;
  /** One error per field. */
  errors?: DayErrors;
  /** The chosen date already has an entry: the screen shows "Abrir 15/12". */
  dayAlreadyRecorded?: string;
}

const idSchema = z.uuid();

/** Someone marked left the crew while the screen was open: undoes the whole day. */
class WhoCameChanged extends Error {}

const WHO_CAME_CHANGED = T.crewChanged;
const NO_PROJECT = T.projectGone;

function dayRecordedNotice(date: string): DayState {
  return { error: T.dayTaken(dayAndMonth(date)), dayAlreadyRecorded: date };
}

/**
 * Saves the day. Without `originalDate`, it is a new entry; with it, it edits the entry
 * of that day (and may change the date). Goes back to the timeline with the notice.
 */
export async function saveDay(previous: DayState, form: FormData): Promise<DayState> {
  const session = await requireSession();
  const projectId = idSchema.safeParse(form.get('obraId'));
  if (!projectId.success) return { error: NO_PROJECT };
  const original = form.get('dataOriginal');
  const originalDate = typeof original === 'string' && original !== '' ? original : undefined;
  if (originalDate !== undefined && !isValidDate(originalDate)) return { error: NO_PROJECT };
  const read = readDayForm(form);
  if (!read.ok) return { error: errorsSummary(read.errors), errors: read.errors };
  // With "Quem veio hoje" (#73), the crew number is marked + one-off people.
  const who = form.get('quem_veio') === '1' ? readWhoCame(form) : undefined;
  if (who && !who.ok) return { error: who.error, errors: { crew: who.error } };
  const day = {
    date: read.day.date,
    weather: read.day.weather,
    crewSize: who ? who.who.memberIds.length + who.who.oneOff : read.day.crew,
    services: read.day.services,
  };
  const photos = readDayPhotos(form);

  const today = todayInSaoPaulo();
  let result;
  try {
    result = await data().forCompany(session, async (repos) => {
      const saved =
        originalDate === undefined
          ? await createDiaryEntry(repos, { projectId: projectId.data, ...day }, today)
          : await editDiaryEntry(repos, projectId.data, originalDate, day, today);
      if (saved.status === 'salvo' && who) {
        const r = await saveAttendance(repos, projectId.data, saved.entry.date, {
          memberIds: who.who.memberIds,
          unregistered: who.who.oneOff,
        });
        if (r !== 'salva') throw new WhoCameChanged();
      }
      // The photos shown in the form go with the day, also if the date changed (#72).
      if (saved.status === 'salvo' && photos.length > 0)
        await attachPhotosToDay(repos, projectId.data, photos, saved.entry.date, today);
      return saved;
    });
  } catch (error) {
    if (error instanceof WhoCameChanged)
      return { error: WHO_CAME_CHANGED, errors: { crew: WHO_CAME_CHANGED } };
    throw error;
  }

  switch (result.status) {
    case 'sem_obra':
      return { error: NO_PROJECT };
    case 'data_futura':
      return { error: DIARY_MESSAGES.dataFutura, errors: { date: DIARY_MESSAGES.dataFutura } };
    case 'dia_ja_registrado':
      return dayRecordedNotice(read.day.date);
    case 'salvo': {
      const { projectId: id, date } = result.entry;
      revalidatePath(`/obras/${id}`, 'layout');
      const notice = originalDate === undefined ? 'registrado' : 'atualizado';
      redirect(`/obras/${id}/diario?${notice}=${date}`);
    }
  }
}

/**
 * When the date changes in the form: does the date already have an entry? The screen shows the
 * notice and disables Save before the person fills everything in.
 */
export async function dayHasEntry(projectId: string, date: string): Promise<boolean> {
  const session = await requireSession();
  const id = idSchema.safeParse(projectId);
  if (!id.success || !isValidDate(date)) return false;
  const diaryEntry = await data().forCompany(session, (repos) => entryOfActiveProject(repos, id.data, date));
  return diaryEntry !== undefined;
}

/**
 * Photos already on a date, for the form when the person picks another date
 * (issue 145). Project from another company, archived or invalid date: none.
 */
export async function photosOfDate(projectId: string, date: string): Promise<ScreenPhoto[]> {
  const session = await requireSession();
  const id = idSchema.safeParse(projectId);
  if (!id.success || !isValidDate(date)) return [];
  return data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(id.data);
    if (!project || project.archivedAt) return [];
    return (await repos.photos.listForDay(project.id, date)).map(screenPhoto);
  });
}

export type MoreDays = { ok: true; days: RowDay[]; nextBefore: string | undefined } | { ok: false };

/** Next page of the timeline, when scrolling. Project outside the company: ok false. */
export async function moreDays(projectId: string, before: string): Promise<MoreDays> {
  const session = await requireSession();
  const id = idSchema.safeParse(projectId);
  if (!id.success || !isValidDate(before)) return { ok: false };
  const page = await data().forCompany(session, (repos) => timeline(repos, id.data, before));
  if (!page) return { ok: false };
  return { ok: true, days: page.entries.map(rowDay), nextBefore: page.nextBefore };
}
