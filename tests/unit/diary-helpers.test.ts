import { describe, expect, it } from 'vitest';
import {
  avisoDeLetras,
  avisoDeSalvo,
  climaPelaTecla,
  contagemDeLetras,
  equipeDigitada,
  equipeMaisUm,
  palavraDaEquipe,
  rodapeDoDia,
} from '@/app/(app)/obras/[id]/diario/diary-helpers';

describe('textos das telas do diário', () => {
  it('avisa o dia salvo e ignora data inválida', () => {
    expect(avisoDeSalvo({ registrado: '2026-12-16' })).toBe('Dia 16/12 registrado.');
    expect(avisoDeSalvo({ atualizado: '2026-12-15' })).toBe('Dia 15/12 atualizado.');
    expect(avisoDeSalvo({ registrado: '<script>' })).toBeUndefined();
    expect(avisoDeSalvo({ registrado: '2026-02-30' })).toBeUndefined();
    expect(avisoDeSalvo({})).toBeUndefined();
  });

  it('monta o rodapé com quem registrou e editou, na hora de São Paulo', () => {
    const base = {
      data: '2026-12-15',
      criadoPorNome: 'Paulo Lima',
      criadoEm: new Date('2026-12-15T20:40:00Z'),
      alteradoPorNome: null,
      alteradoEm: null,
    };
    expect(rodapeDoDia(base)).toBe('Registrado por Paulo Lima às 17h40.');
    expect(
      rodapeDoDia({ ...base, alteradoPorNome: 'Paulo Lima', alteradoEm: new Date('2026-12-15T21:02:00Z') }),
    ).toBe('Registrado por Paulo Lima às 17h40. Editado às 18h02.');
    expect(
      rodapeDoDia({ ...base, alteradoPorNome: 'Ana Souza', alteradoEm: new Date('2026-12-16T11:10:00Z') }),
    ).toBe('Registrado por Paulo Lima às 17h40. Editado por Ana Souza em 16/12, 08h10.');
    expect(rodapeDoDia({ ...base, criadoPorNome: null })).toBe('Registrado às 17h40.');
  });

  it('troca o clima pelas setas, dando a volta', () => {
    expect(climaPelaTecla(undefined, 'ArrowRight')).toBe('sol');
    expect(climaPelaTecla('sol', 'ArrowRight')).toBe('nublado');
    expect(climaPelaTecla('chuva_forte', 'ArrowDown')).toBe('sol');
    expect(climaPelaTecla('sol', 'ArrowLeft')).toBe('chuva_forte');
    expect(climaPelaTecla(undefined, 'ArrowUp')).toBe('chuva_forte');
    expect(climaPelaTecla('chuva', 'Home')).toBe('sol');
    expect(climaPelaTecla('sol', 'End')).toBe('chuva_forte');
    expect(climaPelaTecla('sol', 'a')).toBeNull();
  });

  it('mantém a equipe entre 0 e 999', () => {
    expect(equipeDigitada('12a')).toBe('12');
    expect(equipeDigitada('')).toBe('');
    expect(equipeDigitada('1234')).toBe('123');
    expect(equipeDigitada('007')).toBe('7');
    expect(equipeMaisUm('0', -1)).toBe('0');
    expect(equipeMaisUm('', 1)).toBe('1');
    expect(equipeMaisUm('999', 1)).toBe('999');
    expect(equipeMaisUm('5', -1)).toBe('4');
    expect(palavraDaEquipe('1')).toBe('pessoa');
    expect(palavraDaEquipe('0')).toBe('pessoas');
  });

  it('conta as letras e só avisa o leitor de tela perto do fim', () => {
    expect(contagemDeLetras('a'.repeat(62))).toBe('62 de 500');
    expect(avisoDeLetras('a'.repeat(449))).toBe('');
    expect(avisoDeLetras('a'.repeat(450))).toBe('Faltam 50 letras.');
    expect(avisoDeLetras('a'.repeat(499))).toBe('Falta 1 letra.');
    expect(avisoDeLetras('a'.repeat(500))).toBe('Chegou ao limite de letras.');
  });
});
