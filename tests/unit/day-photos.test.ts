// "Fotos do dia" no formulário do diário (#72): contador, limite de 10,
// leitura dos ids no servidor e a lista que a tela mostra.
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { lerFotosDoDia } from '@/app/(app)/obras/[id]/diario/validation';
import { fotosNaTela, serverPhotosForDate } from '@/app/(app)/obras/[id]/diario/day-photos';
import {
  DIA_CHEIO,
  contagemDoDia,
  faixaDoItem,
  vagasNoDia,
} from '@/app/(app)/obras/[id]/fotos/photo-helpers';
import { PHOTOS_PER_DAY } from '@/domain/rules/photos';

const foto = (id: string, dataDoDiario = '2026-12-16') => ({
  id,
  criadoEm: '2026-12-16T12:00:00.000Z',
  criadoPorNome: null,
  dataDoDiario,
});

describe('textos do "Fotos do dia"', () => {
  it('conta até 10 por dia', () => {
    expect(PHOTOS_PER_DAY).toBe(10);
    expect(contagemDoDia(4)).toBe('4 de 10');
    expect(DIA_CHEIO).toBe('O dia já tem 10 fotos.');
  });

  it('as vagas descontam as que estão no dia e as que estão subindo', () => {
    expect(vagasNoDia(4, 0)).toBe(6);
    expect(vagasNoDia(4, 3)).toBe(3);
    expect(vagasNoDia(9, 1)).toBe(0);
    // A galeria pode ter posto mais de 10 no dia: nunca fica negativo.
    expect(vagasNoDia(12, 0)).toBe(0);
  });

  it('a faixa diz em que pé está o envio', () => {
    const item = { uid: 1, nome: 'a.jpg', previa: 'blob:x', progresso: 40, erro: undefined };
    expect(faixaDoItem({ ...item, estado: 'fila' })).toBe('Na fila');
    expect(faixaDoItem({ ...item, estado: 'enviando' })).toBe('Enviando 40%');
    expect(faixaDoItem({ ...item, estado: 'falhou' })).toBe('Não enviou');
  });
});

describe('lista que a tela mostra', () => {
  it('junta servidor e enviadas sem repetir e sem as apagadas', () => {
    const a = foto('a');
    const b = foto('b');
    const c = foto('c', '2026-12-15');
    expect(fotosNaTela([a, b], [b, c], new Set(['a'])).map((f) => f.id)).toEqual(['b', 'c']);
  });
});

describe('server photos for the chosen date (issue 145)', () => {
  const today = foto('today', '2026-12-22');
  const sunday = foto('sunday', '2026-12-20');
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

describe('ids das fotos no formulário', () => {
  function form(ids: string[]) {
    const f = new FormData();
    for (const id of ids) f.append('foto', id);
    return f;
  }

  it('lê os ids sem repetir', () => {
    const id = randomUUID();
    expect(lerFotosDoDia(form([id, id]))).toEqual([id]);
    expect(lerFotosDoDia(form([]))).toEqual([]);
  });

  it('id inválido ou lista grande demais: nenhuma foto muda de dia', () => {
    expect(lerFotosDoDia(form([randomUUID(), 'não é id']))).toEqual([]);
    expect(lerFotosDoDia(form(Array.from({ length: 101 }, () => randomUUID())))).toEqual([]);
  });
});

describe('tela do "Fotos do dia"', () => {
  async function tela(n: number) {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { FotosDoDia } = await import('@/app/(app)/obras/[id]/diario/day-photos');
    const fotos = Array.from({ length: n }, () => foto(randomUUID()));
    return {
      fotos,
      html: renderToStaticMarkup(
        createElement(FotosDoDia, {
          obraId: randomUUID(),
          data: '2026-12-16',
          fotos,
          aoMudarEnvio: () => {},
        }),
      ),
    };
  }

  it('mostra o contador, as miniaturas e manda os ids com o dia', async () => {
    const { fotos, html } = await tela(4);
    expect(html).toContain('4 de 10');
    expect(html).toContain('Tirar foto');
    expect(html).toContain('Galeria');
    for (const f of fotos) {
      expect(html).toContain(`name="foto" value="${f.id}"`);
      expect(html).toContain(`/fotos/${f.id}/miniatura`);
    }
  });

  it('com 10 fotos, some o tirar foto e a tela diz que o dia está cheio', async () => {
    const { html } = await tela(10);
    expect(html).toContain('10 de 10');
    expect(html).not.toContain('Tirar foto');
    expect(html).toContain('O dia já tem 10 fotos. Mais fotos vão pela galeria da obra.');
  });
});
