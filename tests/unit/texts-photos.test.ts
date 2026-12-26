import { todayInSaoPaulo } from '@/lib/dates';
import { describe, expect, it } from 'vitest';
import {
  REJECTION_REASONS,
  groupByDay,
  descriptionToDelete,
  shrunkSides,
  rejectionReason,
  sentAt,
  photoLabel,
  failuresText,
  rejectionsText,
  uploadText,
  photosTotal,
} from '@/app/(app)/obras/[id]/fotos/photo-helpers';

const photo = (id: string, createdAt: string, diaryDate = todayInSaoPaulo(new Date(createdAt))) => ({
  id,
  createdAt,
  createdByName: 'Paulo Lima',
  diaryDate,
});

describe('photo screen texts', () => {
  it('groups by the diary day, not the upload day (issue 72)', () => {
    const groups = groupByDay(
      [photo('a', '2026-12-16T12:24:00Z'), photo('b', '2026-12-16T13:00:00Z', '2026-12-15')],
      '2026-12-16',
    );
    expect(groups.map((g) => [g.label, g.photos.map((f) => f.id)])).toEqual([
      ['Hoje · 16/12', ['a']],
      ['Ontem · 15/12', ['b']],
    ]);
    // Uploaded on day 16 for day 15: the name carries the diary day, without the upload time.
    expect(photoLabel(1, groups[1]!.photos[0]!)).toBe('Foto 1 de 15/12');
  });

  it('groups by day in São Paulo, newest on top', () => {
    const groups = groupByDay(
      [
        photo('a', '2026-12-16T12:24:00Z'),
        photo('b', '2026-12-16T02:30:00Z'), // 23h30 of day 15 in São Paulo
        photo('c', '2026-12-12T15:00:00Z'),
      ],
      '2026-12-16',
    );
    expect(groups.map((g) => [g.label, g.photos.map((f) => f.id)])).toEqual([
      ['Hoje · 16/12', ['a']],
      ['Ontem · 15/12', ['b']],
      ['Sáb · 12/12', ['c']],
    ]);
  });

  it('names each photo by date and time', () => {
    const f = photo('a', '2026-12-16T12:24:00Z');
    expect(photoLabel(3, f)).toBe('Foto 3 de 16/12, 09h24');
    expect(sentAt(f)).toBe('Quarta, 16/12 · 09h24');
    expect(descriptionToDelete(f)).toBe('Foto de quarta, 16/12, às 09h24.');
    expect(photosTotal(1)).toBe('1 foto');
    expect(photosTotal(24)).toBe('24 fotos');
  });

  it('refuses on the phone what is not a photo or is over 25 MB', () => {
    expect(rejectionReason({ type: 'image/jpeg', size: 3_000_000 })).toBeUndefined();
    expect(rejectionReason({ type: 'image/heic', size: 3_000_000 })).toBeUndefined();
    expect(rejectionReason({ type: 'application/pdf', size: 10 })).toBe(REJECTION_REASONS.tipo);
    expect(rejectionReason({ type: 'image/svg+xml', size: 10 })).toBe(REJECTION_REASONS.tipo);
    expect(rejectionReason({ type: 'image/gif', size: 10 })).toBe(REJECTION_REASONS.tipo);
    expect(rejectionReason({ type: 'image/png', size: 26 * 1024 * 1024 })).toBe(REJECTION_REASONS.grande);
  });

  it('reduces the longer side without enlarging a small photo', () => {
    expect(shrunkSides(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(shrunkSides(3024, 4032, 400)).toEqual({ width: 300, height: 400 });
    expect(shrunkSides(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });

  it('counts the upload, the failures and the refusals', () => {
    expect(uploadText(1, 5)).toBe('Enviando 2 de 5 fotos');
    expect(uploadText(5, 5)).toBe('Enviando 5 de 5 fotos');
    expect(uploadText(0, 1)).toBe('Enviando 1 foto');
    expect(failuresText(1)).toBe('1 foto não enviou.');
    expect(failuresText(2)).toBe('2 fotos não enviaram.');
    expect(rejectionsText(2, 3)).toEqual({
      title: '2 arquivos não entraram',
      detail: 'As outras 3 fotos estão sendo enviadas.',
    });
    expect(rejectionsText(1, 1).detail).toBe('A outra foto está sendo enviada.');
  });
});
