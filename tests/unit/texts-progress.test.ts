import { describe, expect, it } from 'vitest';
import {
  updatedNotice,
  changedBeforeNotice,
  projectEffect,
  stageLabel,
} from '@/app/(app)/obras/[id]/avanco/notices';
import type { ProgressChange } from '@/domain/entities';
import { percentAtStartOfDay, dayVariation } from '@/domain/rules/stages';
import { dayAndTime, startOfDayInSaoPaulo } from '@/lib/dates';

describe('progress texts', () => {
  it('row name for the screen reader', () => {
    expect(stageLabel('Revestimentos', 50, 12)).toBe('Revestimentos, 50% feito, peso 12% da obra');
    expect(stageLabel('Fundação', 100, 10)).toBe('Fundação, pronta, peso 10% da obra');
  });

  it('notice after saving and effect before saving', () => {
    expect(updatedNotice('Revestimentos', 60, 63)).toBe('Revestimentos em 60%. A obra está em 63%.');
    expect(projectEffect(62, 63)).toBe('A obra vai de 62% para 63%.');
    expect(projectEffect(62, 62)).toBe('A obra continua em 62%.');
    expect(projectEffect(null, null)).toBeNull();
  });

  it('the notice of who changed first uses the first name', () => {
    expect(changedBeforeNotice('Revestimentos', 60, 'Paulo Lima')).toBe(
      'Paulo mudou Revestimentos para 60% agora há pouco. Confira antes de salvar.',
    );
    expect(changedBeforeNotice('Pisos', 30, null)).toBe(
      'Outra pessoa mudou Pisos para 30% agora há pouco. Confira antes de salvar.',
    );
  });
});

describe('progress of the day', () => {
  const change = (stageId: string, from: number, target: number, createdAtValue: string): ProgressChange => ({
    id: `${stageId}-${createdAtValue}`,
    stageId: stageId,
    from: from,
    to: target,
    createdBy: null,
    createdByName: null,
    createdAt: new Date(createdAtValue),
  });

  it('the day starts at São Paulo midnight and the time shows in its zone', () => {
    expect(startOfDayInSaoPaulo(new Date('2026-12-16T02:30:00Z')).toISOString()).toBe(
      '2026-12-15T03:00:00.000Z',
    );
    expect(startOfDayInSaoPaulo(new Date('2026-12-16T20:40:00Z')).toISOString()).toBe(
      '2026-12-16T03:00:00.000Z',
    );
    expect(dayAndTime(new Date('2026-12-16T20:40:00Z'))).toBe('16/12, 17h40');
  });

  it('brings each stage changed today back to the value before the first change of the day', () => {
    const start = new Date('2026-12-16T03:00:00Z');
    const stages = [
      { id: 'a', weight: 50, percentComplete: 80 },
      { id: 'b', weight: 50, percentComplete: 40 },
    ];
    const histories = new Map([
      [
        'a',
        [
          change('a', 60, 80, '2026-12-16T18:00:00Z'),
          change('a', 50, 60, '2026-12-16T12:00:00Z'),
          change('a', 0, 50, '2026-12-15T12:00:00Z'),
        ],
      ],
      ['b', [change('b', 0, 40, '2026-12-14T12:00:00Z')]],
    ]);
    // Start of the day: a at 50, b at 40 → 45%. Now: 80 and 40 → 60%.
    expect(percentAtStartOfDay(stages, histories, start)).toBe(45);
    expect(dayVariation(45, 60)).toBe('Subiu de 45% hoje');
    expect(dayVariation(60, 45)).toBe('Desceu de 60% hoje');
    expect(dayVariation(60, 60)).toBeNull();
    expect(dayVariation(null, 60)).toBeNull();
  });
});
