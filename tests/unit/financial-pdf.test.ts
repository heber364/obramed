import { describe, expect, it } from 'vitest';
import {
  generatePdfFinance,
  LESS,
  toWinAnsi,
  percent,
  pdfMoney,
} from '@/app/(app)/obras/[id]/relatorio/financial-pdf';
import type { Entry } from '@/domain/entities';
import { buildReport } from '@/domain/rules/report';

// Reads the text of a PDF generated without compression: PDFKit's Helvetica writes
// each text as hexadecimal chunks (Windows-1252) inside [ ... ] TJ.
function pdfTexts(bytes: Uint8Array): string[] {
  const pdf = new TextDecoder('latin1').decode(bytes);
  const win1252 = new TextDecoder('windows-1252');
  return [...pdf.matchAll(/\[([^\]]*)\]\s*TJ/g)].map((m) => {
    const hex = [...(m[1] ?? '').matchAll(/<([0-9a-f]*)>/gi)].map((h) => h[1]).join('');
    return win1252.decode(Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16)));
  });
}

function entries(n: number): Entry[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `id-${i}`,
    companyId: 'empresa-de-teste',
    projectId: 'obra-de-teste',
    type: i % 5 === 0 ? 'receita' : 'despesa',
    category: i % 5 === 0 ? 'parcela_caixa' : 'material',
    amountCents: 10000 + i,
    date: '2026-12-10',
    description: i % 2 ? 'Cimento e areia para a laje' : null,
    stageId: null,
    stageName: null,
    createdBy: null,
    createdByName: 'Pessoa de teste',
    createdAt: new Date('2026-12-10T12:00:00Z'),
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
  }));
}

function report(n: number) {
  return buildReport({
    project: { name: 'Casa Teste' },
    period: { label: 'Dezembro 2026' },
    totals: [{ type: 'despesa', category: 'material', count: 6, totalCents: 972000 }],
    entries: entries(n),
    generatedAt: new Date('2026-12-17T00:40:00Z'),
  });
}

describe('PDF texts', () => {
  it('amounts with the sign Helvetica can write', () => {
    expect(pdfMoney(148000)).toBe('R$ 1.480,00');
    expect(pdfMoney(-148000)).toBe(`${LESS}R$ 1.480,00`);
    expect(pdfMoney(5000000, true)).toBe('+R$ 50.000,00');
    expect(pdfMoney(0)).toBe('R$ 0,00');
    expect(percent(393)).toBe('39,3%');
    expect(percent(1000)).toBe('100,0%');
    expect(percent(0)).toBe('0,0%');
  });

  it('replaces what the font lacks with "?", but keeps the accents', () => {
    expect(toWinAnsi('Mão de obra, ação, Ç')).toBe('Mão de obra, ação, Ç');
    expect(toWinAnsi('Pedreiro 😀 ok')).toBe('Pedreiro ? ok');
    expect(toWinAnsi('a\u2212b')).toBe(`a${LESS}b`);
    expect(toWinAnsi('linha\num')).toBe('linha um');
  });
});

describe('financial report PDF', () => {
  it('is a PDF with title, project, period, totals and footer', async () => {
    const pdf = await generatePdfFinance(report(3), { compress: false });
    expect(new TextDecoder('latin1').decode(pdf.bytes.slice(0, 5))).toBe('%PDF-');
    expect(pdf.pages).toBe(1);
    const texts = pdfTexts(pdf.bytes);
    for (const expected of [
      'OBRAMED',
      'Relatório financeiro',
      'Casa Teste',
      'Período: Dezembro 2026',
      'Gerado em 16/12/2026 às 21:40',
      'Despesas por categoria',
      'Receitas por categoria',
      'Lançamentos do período',
      'Equipamento',
      `${LESS}R$ 9.720,00`,
      'Página 1 de 1',
    ]) {
      expect(texts, expected).toContain(expected);
    }
  });

  it('with no entries in the period, says so', async () => {
    const pdf = await generatePdfFinance(report(0), { compress: false });
    expect(pdfTexts(pdf.bytes)).toContain('Nenhum lançamento neste período.');
  });

  it('a long list breaks into pages, repeats the table header and numbers them all', async () => {
    const pdf = await generatePdfFinance(report(120), { compress: false });
    expect(pdf.pages).toBeGreaterThan(2);
    const texts = pdfTexts(pdf.bytes);
    expect(texts.filter((t) => t === 'Lançado por')).toHaveLength(pdf.pages);
    for (let p = 1; p <= pdf.pages; p++) expect(texts).toContain(`Página ${p} de ${pdf.pages}`);
    expect(texts.filter((t) => t === 'Casa Teste · Dezembro 2026')).toHaveLength(pdf.pages);
  });

  it('compressed by default', async () => {
    const loose = await generatePdfFinance(report(40), { compress: false });
    const compressed = await generatePdfFinance(report(40));
    expect(compressed.bytes.length).toBeLessThan(loose.bytes.length);
  });
});

describe('financial PDF with expense by stage (issue 105)', () => {
  function proReport() {
    const withStage = entries(5).map((l, i) =>
      l.type === 'despesa'
        ? { ...l, stageId: i === 1 ? null : 'e1', stageName: i === 1 ? null : 'Alvenaria' }
        : l,
    );
    return buildReport({
      project: { name: 'Casa Teste' },
      period: { label: 'Dezembro 2026' },
      totals: [{ type: 'despesa', category: 'material', count: 4, totalCents: 40010 }],
      entries: withStage,
      generatedAt: new Date('2026-12-17T00:40:00Z'),
      expensesByStage: [
        {
          stageId: 'e1',
          name: 'Alvenaria',
          archived: false,
          count: 3,
          totalCents: 30009,
          tenthsOfPercent: 750,
        },
        {
          stageId: 'e0',
          name: 'Reboco',
          archived: true,
          count: 0,
          totalCents: 0,
          tenthsOfPercent: 0,
        },
        {
          stageId: null,
          name: 'Sem etapa',
          archived: false,
          count: 1,
          totalCents: 10001,
          tenthsOfPercent: 250,
        },
      ],
    });
  }

  it('on Pro, brings "Investimento por etapa" on page 1 and the Stage column in the list on page 2', async () => {
    const pdf = await generatePdfFinance(proReport(), { compress: false });
    expect(pdf.pages).toBe(2);
    const texts = pdfTexts(pdf.bytes);
    for (const expected of [
      'Investimento por etapa',
      'Alvenaria',
      'Reboco (arquivada)',
      'Sem etapa',
      '75,0%',
      'Receitas e lançamentos do período continuam na próxima página.',
      'Etapa',
      '—',
      'Página 2 de 2',
    ]) {
      expect(texts, expected).toContain(expected);
    }
  });

  it('on Free, it comes out as before: without the section and the column', async () => {
    const texts = pdfTexts((await generatePdfFinance(report(3), { compress: false })).bytes);
    expect(texts).not.toContain('Investimento por etapa');
    expect(texts).not.toContain('Etapa');
  });
});
