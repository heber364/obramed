import { describe, expect, it } from 'vitest';
import {
  lettersNotice,
  savedNotice,
  weatherByKey,
  lettersCount,
  typedCrew,
  crewPlusOne,
  crewWord,
  dayFooter,
} from '@/app/(app)/obras/[id]/diario/diary-helpers';

describe('diary screen texts', () => {
  it('warns about the saved day and ignores an invalid date', () => {
    expect(savedNotice({ registrado: '2026-12-16' })).toBe('Dia 16/12 registrado.');
    expect(savedNotice({ atualizado: '2026-12-15' })).toBe('Dia 15/12 atualizado.');
    expect(savedNotice({ registrado: '<script>' })).toBeUndefined();
    expect(savedNotice({ registrado: '2026-02-30' })).toBeUndefined();
    expect(savedNotice({})).toBeUndefined();
  });

  it('builds the footer with who recorded and edited, in São Paulo time', () => {
    const base = {
      date: '2026-12-15',
      createdByName: 'Paulo Lima',
      createdAt: new Date('2026-12-15T20:40:00Z'),
      updatedByName: null,
      updatedAt: null,
    };
    expect(dayFooter(base)).toBe('Registrado por Paulo Lima às 17h40.');
    expect(
      dayFooter({ ...base, updatedByName: 'Paulo Lima', updatedAt: new Date('2026-12-15T21:02:00Z') }),
    ).toBe('Registrado por Paulo Lima às 17h40. Editado às 18h02.');
    expect(
      dayFooter({ ...base, updatedByName: 'Ana Souza', updatedAt: new Date('2026-12-16T11:10:00Z') }),
    ).toBe('Registrado por Paulo Lima às 17h40. Editado por Ana Souza em 16/12, 08h10.');
    expect(dayFooter({ ...base, createdByName: null })).toBe('Registrado às 17h40.');
  });

  it('swaps the weather with the arrows, wrapping around', () => {
    expect(weatherByKey(undefined, 'ArrowRight')).toBe('sol');
    expect(weatherByKey('sol', 'ArrowRight')).toBe('nublado');
    expect(weatherByKey('chuva_forte', 'ArrowDown')).toBe('sol');
    expect(weatherByKey('sol', 'ArrowLeft')).toBe('chuva_forte');
    expect(weatherByKey(undefined, 'ArrowUp')).toBe('chuva_forte');
    expect(weatherByKey('chuva', 'Home')).toBe('sol');
    expect(weatherByKey('sol', 'End')).toBe('chuva_forte');
    expect(weatherByKey('sol', 'a')).toBeNull();
  });

  it('keeps the crew between 0 and 999', () => {
    expect(typedCrew('12a')).toBe('12');
    expect(typedCrew('')).toBe('');
    expect(typedCrew('1234')).toBe('123');
    expect(typedCrew('007')).toBe('7');
    expect(crewPlusOne('0', -1)).toBe('0');
    expect(crewPlusOne('', 1)).toBe('1');
    expect(crewPlusOne('999', 1)).toBe('999');
    expect(crewPlusOne('5', -1)).toBe('4');
    expect(crewWord('1')).toBe('pessoa');
    expect(crewWord('0')).toBe('pessoas');
  });

  it('counts the letters and only warns the screen reader near the end', () => {
    expect(lettersCount('a'.repeat(62))).toBe('62 de 500');
    expect(lettersNotice('a'.repeat(449))).toBe('');
    expect(lettersNotice('a'.repeat(450))).toBe('Faltam 50 letras.');
    expect(lettersNotice('a'.repeat(499))).toBe('Falta 1 letra.');
    expect(lettersNotice('a'.repeat(500))).toBe('Chegou ao limite de letras.');
  });
});
