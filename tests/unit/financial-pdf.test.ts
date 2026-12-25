import { describe, expect, it } from 'vitest';
import {
  gerarPdfFinanceiro,
  MENOS,
  paraWinAnsi,
  percentual,
  reais,
} from '@/app/(app)/obras/[id]/relatorio/financial-pdf';
import type { Entry } from '@/domain/entities';
import { buildReport } from '@/domain/rules/report';

// Lê o texto de um PDF gerado sem compressão: a Helvetica do PDFKit escreve
// cada texto como trechos em hexadecimal (Windows-1252) dentro de [ ... ] TJ.
function textosDoPdf(bytes: Uint8Array): string[] {
  const pdf = new TextDecoder('latin1').decode(bytes);
  const win1252 = new TextDecoder('windows-1252');
  return [...pdf.matchAll(/\[([^\]]*)\]\s*TJ/g)].map((m) => {
    const hex = [...(m[1] ?? '').matchAll(/<([0-9a-f]*)>/gi)].map((h) => h[1]).join('');
    return win1252.decode(Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16)));
  });
}

function lancamentos(n: number): Entry[] {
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

function relatorio(n: number) {
  return buildReport({
    project: { name: 'Casa Teste' },
    period: { label: 'Dezembro 2026' },
    totals: [{ type: 'despesa', category: 'material', count: 6, totalCents: 972000 }],
    entries: lancamentos(n),
    generatedAt: new Date('2026-12-17T00:40:00Z'),
  });
}

describe('textos do PDF', () => {
  it('valores com o sinal que a Helvetica sabe escrever', () => {
    expect(reais(148000)).toBe('R$ 1.480,00');
    expect(reais(-148000)).toBe(`${MENOS}R$ 1.480,00`);
    expect(reais(5000000, true)).toBe('+R$ 50.000,00');
    expect(reais(0)).toBe('R$ 0,00');
    expect(percentual(393)).toBe('39,3%');
    expect(percentual(1000)).toBe('100,0%');
    expect(percentual(0)).toBe('0,0%');
  });

  it('troca o que a fonte não tem por "?", mas mantém os acentos', () => {
    expect(paraWinAnsi('Mão de obra, ação, Ç')).toBe('Mão de obra, ação, Ç');
    expect(paraWinAnsi('Pedreiro 😀 ok')).toBe('Pedreiro ? ok');
    expect(paraWinAnsi('a\u2212b')).toBe(`a${MENOS}b`);
    expect(paraWinAnsi('linha\num')).toBe('linha um');
  });
});

describe('PDF do relatório financeiro', () => {
  it('é um PDF com título, obra, período, totais e rodapé', async () => {
    const pdf = await gerarPdfFinanceiro(relatorio(3), { comprimir: false });
    expect(new TextDecoder('latin1').decode(pdf.bytes.slice(0, 5))).toBe('%PDF-');
    expect(pdf.paginas).toBe(1);
    const textos = textosDoPdf(pdf.bytes);
    for (const esperado of [
      'OBRAMED',
      'Relatório financeiro',
      'Casa Teste',
      'Período: Dezembro 2026',
      'Gerado em 16/12/2026 às 21:40',
      'Despesas por categoria',
      'Receitas por categoria',
      'Lançamentos do período',
      'Equipamento',
      `${MENOS}R$ 9.720,00`,
      'Página 1 de 1',
    ]) {
      expect(textos, esperado).toContain(esperado);
    }
  });

  it('sem lançamentos no período, diz isso', async () => {
    const pdf = await gerarPdfFinanceiro(relatorio(0), { comprimir: false });
    expect(textosDoPdf(pdf.bytes)).toContain('Nenhum lançamento neste período.');
  });

  it('lista longa quebra em páginas, repete o cabeçalho da tabela e numera todas', async () => {
    const pdf = await gerarPdfFinanceiro(relatorio(120), { comprimir: false });
    expect(pdf.paginas).toBeGreaterThan(2);
    const textos = textosDoPdf(pdf.bytes);
    expect(textos.filter((t) => t === 'Lançado por')).toHaveLength(pdf.paginas);
    for (let p = 1; p <= pdf.paginas; p++) expect(textos).toContain(`Página ${p} de ${pdf.paginas}`);
    expect(textos.filter((t) => t === 'Casa Teste · Dezembro 2026')).toHaveLength(pdf.paginas);
  });

  it('comprimido por padrão', async () => {
    const solto = await gerarPdfFinanceiro(relatorio(40), { comprimir: false });
    const comprimido = await gerarPdfFinanceiro(relatorio(40));
    expect(comprimido.bytes.length).toBeLessThan(solto.bytes.length);
  });
});

describe('PDF financeiro com despesa por etapa (issue 105)', () => {
  function relatorioDoPro() {
    const comEtapa = lancamentos(5).map((l, i) =>
      l.type === 'despesa'
        ? { ...l, stageId: i === 1 ? null : 'e1', stageName: i === 1 ? null : 'Alvenaria' }
        : l,
    );
    return buildReport({
      project: { name: 'Casa Teste' },
      period: { label: 'Dezembro 2026' },
      totals: [{ type: 'despesa', category: 'material', count: 4, totalCents: 40010 }],
      entries: comEtapa,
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

  it('no Pro, traz "Investimento por etapa" na página 1 e a coluna Etapa na lista da página 2', async () => {
    const pdf = await gerarPdfFinanceiro(relatorioDoPro(), { comprimir: false });
    expect(pdf.paginas).toBe(2);
    const textos = textosDoPdf(pdf.bytes);
    for (const esperado of [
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
      expect(textos, esperado).toContain(esperado);
    }
  });

  it('no Grátis, sai como antes: sem a seção e sem a coluna', async () => {
    const textos = textosDoPdf((await gerarPdfFinanceiro(relatorio(3), { comprimir: false })).bytes);
    expect(textos).not.toContain('Investimento por etapa');
    expect(textos).not.toContain('Etapa');
  });
});
