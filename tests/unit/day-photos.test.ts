// "Photos of the day" in the diary form (issue 72): counter, limit of 10,
// reading the ids on the server and the list the screen shows.
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { readDayPhotos } from '@/app/(app)/obras/[id]/diario/validation';
import { photosOnScreen, serverPhotosForDate } from '@/app/(app)/obras/[id]/diario/day-photos';
import { FULL_DAY, dayCount, itemBand, slotsOnDay } from '@/app/(app)/obras/[id]/fotos/photo-helpers';
import { PHOTOS_PER_DAY } from '@/domain/rules/photos';

const photo = (id: string, diaryDate = '2026-12-16') => ({
  id,
  createdAt: '2026-12-16T12:00:00.000Z',
  createdByName: null,
  diaryDate,
});

describe('texts of "Fotos do dia"', () => {
  it('counts up to 10 per day', () => {
    expect(PHOTOS_PER_DAY).toBe(10);
    expect(dayCount(4)).toBe('4 de 10');
    expect(FULL_DAY).toBe('O dia já tem 10 fotos.');
  });

  it('the slots discount those already on the day and those being uploaded', () => {
    expect(slotsOnDay(4, 0)).toBe(6);
    expect(slotsOnDay(4, 3)).toBe(3);
    expect(slotsOnDay(9, 1)).toBe(0);
    // The gallery may have put more than 10 on the day: it never goes negative.
    expect(slotsOnDay(12, 0)).toBe(0);
  });

  it('the strip says where the upload stands', () => {
    const item = { uid: 1, name: 'a.jpg', preview: 'blob:x', progress: 40, error: undefined };
    expect(itemBand({ ...item, state: 'fila' })).toBe('Na fila');
    expect(itemBand({ ...item, state: 'enviando' })).toBe('Enviando 40%');
    expect(itemBand({ ...item, state: 'falhou' })).toBe('Não enviou');
  });
});

describe('list the screen shows', () => {
  it('joins server and sent ones without repeating and without the deleted ones', () => {
    const a = photo('a');
    const b = photo('b');
    const c = photo('c', '2026-12-15');
    expect(photosOnScreen([a, b], [b, c], new Set(['a'])).map((f) => f.id)).toEqual(['b', 'c']);
  });
});

describe('server photos for the chosen date (issue 145)', () => {
  const today = photo('today', '2026-12-22');
  const sunday = photo('sunday', '2026-12-20');
  const fetchedToday = { date: '2026-12-22', photos: [today] };

  it('new day, same date: shows the photos loaded for today', () => {
    expect(
      serverPhotosForDate({
        followsTheDay: false,
        loaded: [today],
        fetched: fetchedToday,
        date: '2026-12-22',
      }),
    ).toEqual([today]);
  });

  it('new day, another date: does not carry the photos of today along', () => {
    expect(
      serverPhotosForDate({
        followsTheDay: false,
        loaded: [today],
        fetched: fetchedToday,
        date: '2026-12-20',
      }),
    ).toEqual([]);
  });

  it('new day, another date: shows the photos that date already has', () => {
    expect(
      serverPhotosForDate({
        followsTheDay: false,
        loaded: [today],
        fetched: { date: '2026-12-20', photos: [sunday] },
        date: '2026-12-20',
      }),
    ).toEqual([sunday]);
  });

  it('editing a day: the photos follow the record when its date changes', () => {
    expect(
      serverPhotosForDate({
        followsTheDay: true,
        loaded: [sunday],
        fetched: fetchedToday,
        date: '2026-12-21',
      }),
    ).toEqual([sunday]);
  });
});

describe('photo ids in the form', () => {
  function form(ids: string[]) {
    const f = new FormData();
    for (const id of ids) f.append('foto', id);
    return f;
  }

  it('reads the ids without repeating', () => {
    const id = randomUUID();
    expect(readDayPhotos(form([id, id]))).toEqual([id]);
    expect(readDayPhotos(form([]))).toEqual([]);
  });

  it('invalid id or a list that is too big: no photo changes day', () => {
    expect(readDayPhotos(form([randomUUID(), 'não é id']))).toEqual([]);
    expect(readDayPhotos(form(Array.from({ length: 101 }, () => randomUUID())))).toEqual([]);
  });
});

describe('"Fotos do dia" screen', () => {
  async function screen(n: number) {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { DayPhotos: DayPhotos } = await import('@/app/(app)/obras/[id]/diario/day-photos');
    const photos = Array.from({ length: n }, () => photo(randomUUID()));
    return {
      photos,
      html: renderToStaticMarkup(
        createElement(DayPhotos, {
          projectId: randomUUID(),
          date: '2026-12-16',
          photos: photos,
          onChangeUpload: () => {},
        }),
      ),
    };
  }

  it('shows the counter, the thumbnails and sends the ids with the day', async () => {
    const { photos, html } = await screen(4);
    expect(html).toContain('4 de 10');
    expect(html).toContain('Tirar foto');
    expect(html).toContain('Galeria');
    for (const f of photos) {
      expect(html).toContain(`name="foto" value="${f.id}"`);
      expect(html).toContain(`/fotos/${f.id}/miniatura`);
    }
  });

  it('with 10 fotos, the take-photo button disappears and the screen says the day is full', async () => {
    const { html } = await screen(10);
    expect(html).toContain('10 de 10');
    expect(html).not.toContain('Tirar foto');
    expect(html).toContain('O dia já tem 10 fotos. Mais fotos vão pela galeria da obra.');
  });
});
