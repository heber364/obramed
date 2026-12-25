import { todayInSaoPaulo } from '@/lib/dates';
import { describe, expect, it } from 'vitest';
import {
  MOTIVOS_DA_RECUSA,
  agruparPorDia,
  descricaoParaApagar,
  ladosReduzidos,
  motivoDaRecusa,
  quandoFoiEnviada,
  rotuloDaFoto,
  textoDasFalhas,
  textoDasRecusas,
  textoDoEnvio,
  totalDeFotos,
} from '@/app/(app)/obras/[id]/fotos/photo-helpers';

const foto = (id: string, criadoEm: string, dataDoDiario = todayInSaoPaulo(new Date(criadoEm))) => ({
  id,
  criadoEm,
  criadoPorNome: 'Paulo Lima',
  dataDoDiario,
});

describe('textos das telas de fotos', () => {
  it('agrupa pelo dia do diário, não pelo dia do envio (#72)', () => {
    const grupos = agruparPorDia(
      [foto('a', '2026-12-16T12:24:00Z'), foto('b', '2026-12-16T13:00:00Z', '2026-12-15')],
      '2026-12-16',
    );
    expect(grupos.map((g) => [g.rotulo, g.fotos.map((f) => f.id)])).toEqual([
      ['Hoje · 16/12', ['a']],
      ['Ontem · 15/12', ['b']],
    ]);
    // Enviada no dia 16 para o dia 15: o nome traz o dia do diário, sem a hora do envio.
    expect(rotuloDaFoto(1, grupos[1]!.fotos[0]!)).toBe('Foto 1 de 15/12');
  });

  it('agrupa por dia em São Paulo, mais nova em cima', () => {
    const grupos = agruparPorDia(
      [
        foto('a', '2026-12-16T12:24:00Z'),
        foto('b', '2026-12-16T02:30:00Z'), // 23h30 do dia 15 em São Paulo
        foto('c', '2026-12-12T15:00:00Z'),
      ],
      '2026-12-16',
    );
    expect(grupos.map((g) => [g.rotulo, g.fotos.map((f) => f.id)])).toEqual([
      ['Hoje · 16/12', ['a']],
      ['Ontem · 15/12', ['b']],
      ['Sáb · 12/12', ['c']],
    ]);
  });

  it('dá nome a cada foto pela data e hora', () => {
    const f = foto('a', '2026-12-16T12:24:00Z');
    expect(rotuloDaFoto(3, f)).toBe('Foto 3 de 16/12, 09h24');
    expect(quandoFoiEnviada(f)).toBe('Quarta, 16/12 · 09h24');
    expect(descricaoParaApagar(f)).toBe('Foto de quarta, 16/12, às 09h24.');
    expect(totalDeFotos(1)).toBe('1 foto');
    expect(totalDeFotos(24)).toBe('24 fotos');
  });

  it('recusa no celular o que não é foto ou passa de 25 MB', () => {
    expect(motivoDaRecusa({ type: 'image/jpeg', size: 3_000_000 })).toBeUndefined();
    expect(motivoDaRecusa({ type: 'image/heic', size: 3_000_000 })).toBeUndefined();
    expect(motivoDaRecusa({ type: 'application/pdf', size: 10 })).toBe(MOTIVOS_DA_RECUSA.tipo);
    expect(motivoDaRecusa({ type: 'image/svg+xml', size: 10 })).toBe(MOTIVOS_DA_RECUSA.tipo);
    expect(motivoDaRecusa({ type: 'image/gif', size: 10 })).toBe(MOTIVOS_DA_RECUSA.tipo);
    expect(motivoDaRecusa({ type: 'image/png', size: 26 * 1024 * 1024 })).toBe(MOTIVOS_DA_RECUSA.grande);
  });

  it('reduz o lado maior sem aumentar foto pequena', () => {
    expect(ladosReduzidos(4032, 3024, 2048)).toEqual({ largura: 2048, altura: 1536 });
    expect(ladosReduzidos(3024, 4032, 400)).toEqual({ largura: 300, altura: 400 });
    expect(ladosReduzidos(800, 600, 2048)).toEqual({ largura: 800, altura: 600 });
  });

  it('conta o envio, as falhas e as recusas', () => {
    expect(textoDoEnvio(1, 5)).toBe('Enviando 2 de 5 fotos');
    expect(textoDoEnvio(5, 5)).toBe('Enviando 5 de 5 fotos');
    expect(textoDoEnvio(0, 1)).toBe('Enviando 1 foto');
    expect(textoDasFalhas(1)).toBe('1 foto não enviou.');
    expect(textoDasFalhas(2)).toBe('2 fotos não enviaram.');
    expect(textoDasRecusas(2, 3)).toEqual({
      titulo: '2 arquivos não entraram',
      detalhe: 'As outras 3 fotos estão sendo enviadas.',
    });
    expect(textoDasRecusas(1, 1).detalhe).toBe('A outra foto está sendo enviada.');
  });
});
