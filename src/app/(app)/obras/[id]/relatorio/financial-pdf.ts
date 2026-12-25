import PDFDocument from 'pdfkit';
import { coresDoPdf as cor } from '@/app/theme';
import type { StageRow } from '@/domain/rules/expense-by-stage';
import type { ReportRow, Report } from '@/domain/rules/report';
import { formatReais } from '@/lib/money';

// Draws the financial report as a PDF, on the server (issue #12, board "PDF do
// relatório (A4)"). Receives only what `buildReport` already gathered from the session's
// company; there is no data reading here.
//
// Uses the Helvetica every PDF reader already has, so it embeds no font. It
// only writes the Windows-1252 alphabet: the rest becomes "?" (see toWinAnsi).
// That is why the expense sign is the short dash "–", not the screen's "−".

const MM = 72 / 25.4;
const MARGIN = 15 * MM;
const WIDTH_A4 = 595.28;
const HEIGHT_A4 = 841.89;
const USABLE_WIDTH = WIDTH_A4 - 2 * MARGIN;
const FOOTER_HEIGHT = 24;
const CONTENT_LIMIT = HEIGHT_A4 - MARGIN - FOOTER_HEIGHT;

const BODY = 12;
const LIST = 10;
const FONT = 'Helvetica';
const BOLD = 'Helvetica-Bold';
const ITALIC = 'Helvetica-Oblique';

/** Expense sign: "–" (U+2013) exists in Helvetica; "−" (U+2212) does not. */
export const LESS = '\u2013';

// Characters outside Latin-1 that Windows-1252 also has.
const EXTRAS_WIN_ANSI = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

/**
 * Keeps only what the PDF's Helvetica can write. Name and description come from
 * whoever typed them and may have emoji or another alphabet: they become "?", instead of
 * coming out as garbage in the PDF.
 */
export function toWinAnsi(text: string): string {
  let exit = '';
  for (const c of text.normalize('NFC')) {
    const n = c.codePointAt(0) ?? 0;
    if (n === 0x09 || n === 0x0a || n === 0x0d) exit += ' ';
    else if ((n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || EXTRAS_WIN_ANSI.has(c)) exit += c;
    else if (n === 0x2212) exit += LESS;
    else exit += '?';
  }
  return exit;
}

/** "R$ 1.480,00"; with sign: "+R$ 50.000,00" or "–R$ 1.480,00". */
export function pdfMoney(cents: number, withSign = false): string {
  const sign = !withSign ? (cents < 0 ? LESS : '') : cents < 0 ? LESS : '+';
  return `${sign}R$ ${formatReais(cents)}`;
}

/** 382 → "38,2%". */
export function percent(tenths: number): string {
  return `${Math.floor(tenths / 10)},${tenths % 10}%`;
}

interface Column {
  title: string;
  width: number;
  align?: 'left' | 'right';
}

type Doc = PDFKit.PDFDocument;

function firstPageHeader(doc: Doc, r: Report): void {
  const height = 34;
  doc.rect(0, 0, WIDTH_A4, height).fill(cor.tinta);
  doc.rect(0, height, WIDTH_A4, 4.5).fill(cor.destaque);
  doc
    .fillColor(cor.textoSobreTinta)
    .font(BOLD)
    .fontSize(16)
    .text('OBRAMED', MARGIN, 10, { lineBreak: false, characterSpacing: 1 });

  doc.y = height + 4.5 + 22;
  doc.fillColor(cor.texto).font(BOLD).fontSize(20).text('Relatório financeiro', MARGIN);
  doc.moveDown(0.2);
  doc.font(BOLD).fontSize(14).text(toWinAnsi(r.project), { width: USABLE_WIDTH });
  doc.moveDown(0.2);
  doc.fillColor(cor.textoSuave).font(FONT).fontSize(BODY).text(`Período: ${r.period}`);
  doc.text(`Gerado em ${r.generatedAt}`);
  doc.moveDown(1);
}

function totalsBoxes(doc: Doc, r: Report): void {
  const gap = 10;
  const width = (USABLE_WIDTH - 2 * gap) / 3;
  const height = 52;
  const y = doc.y;
  const boxes: [string, string, boolean][] = [
    ['Entrou', pdfMoney(r.summary.incomeCents, true), false],
    ['Saiu', pdfMoney(-r.summary.expenseCents), false],
    ['Saldo', pdfMoney(r.summary.balanceCents), true],
  ];
  boxes.forEach(([label, amount, strong], i) => {
    const x = MARGIN + i * (width + gap);
    doc
      .lineWidth(strong ? 2 : 1)
      .strokeColor(strong ? cor.tinta : cor.borda)
      .rect(x, y, width, height)
      .stroke();
    doc
      .fillColor(cor.textoSuave)
      .font(FONT)
      .fontSize(10)
      .text(label, x + 8, y + 8, { width: width - 16, lineBreak: false });
    doc
      .fillColor(cor.texto)
      .font(BOLD)
      .fontSize(14)
      .text(amount, x + 8, y + 26, { width: width - 16, align: 'right', lineBreak: false });
  });
  doc.x = MARGIN;
  doc.y = y + height + 20;
}

/** Ensures room for `height`; if it does not fit, opens a new page. */
function fit(doc: Doc, height: number): boolean {
  if (doc.y + height <= CONTENT_LIMIT) return false;
  doc.addPage();
  return true;
}

function tableRow(
  doc: Doc,
  columns: readonly Column[],
  cells: readonly string[],
  options: {
    size: number;
    bold?: boolean;
    italic?: boolean;
    background?: string;
    colorOf?: (i: number) => string;
  },
): void {
  doc.font(options.bold ? BOLD : options.italic ? ITALIC : FONT).fontSize(options.size);
  const slack = 4;
  const heights = columns.map((c, i) => doc.heightOfString(cells[i] ?? '', { width: c.width - 2 * slack }));
  const height = Math.max(...heights) + 2 * slack;
  const y = doc.y;
  if (options.background) doc.rect(MARGIN, y, USABLE_WIDTH, height).fill(options.background);
  let x = MARGIN;
  columns.forEach((c, i) => {
    doc.fillColor(options.colorOf?.(i) ?? cor.texto).text(cells[i] ?? '', x + slack, y + slack, {
      width: c.width - 2 * slack,
      align: c.align ?? 'left',
    });
    x += c.width;
  });
  doc
    .lineWidth(0.5)
    .strokeColor(cor.borda)
    .moveTo(MARGIN, y + height)
    .lineTo(MARGIN + USABLE_WIDTH, y + height)
    .stroke();
  doc.x = MARGIN;
  doc.y = y + height;
}

function rowHeight(doc: Doc, columns: readonly Column[], cells: readonly string[], size: number): number {
  doc.font(FONT).fontSize(size);
  return Math.max(...columns.map((c, i) => doc.heightOfString(cells[i] ?? '', { width: c.width - 8 }))) + 8;
}

function title(doc: Doc, text: string): void {
  fit(doc, 60);
  doc.fillColor(cor.texto).font(BOLD).fontSize(14).text(text, MARGIN);
  doc.moveDown(0.3);
}

const COLUMNS_BY_CATEGORY: Column[] = [
  { title: 'Categoria', width: USABLE_WIDTH - 90 - 130 - 90 },
  { title: 'Lançamentos', width: 90, align: 'right' },
  { title: 'Total', width: 130, align: 'right' },
  { title: '% do total', width: 90, align: 'right' },
];

function tableByCategory(
  doc: Doc,
  name: string,
  rows: readonly ReportRow[],
  total: { count: number; totalCents: number },
): void {
  title(doc, name);
  tableRow(
    doc,
    COLUMNS_BY_CATEGORY,
    COLUMNS_BY_CATEGORY.map((c) => c.title),
    { size: BODY, bold: true, background: cor.fundoDoCabecalho },
  );
  for (const l of rows) {
    fit(doc, 24);
    tableRow(
      doc,
      COLUMNS_BY_CATEGORY,
      [l.label, String(l.count), pdfMoney(l.totalCents), percent(l.tenthsOfPercent)],
      { size: BODY },
    );
  }
  fit(doc, 24);
  doc
    .lineWidth(1.5)
    .strokeColor(cor.tinta)
    .moveTo(MARGIN, doc.y)
    .lineTo(MARGIN + USABLE_WIDTH, doc.y)
    .stroke();
  tableRow(
    doc,
    COLUMNS_BY_CATEGORY,
    ['Total', String(total.count), pdfMoney(total.totalCents), total.totalCents > 0 ? '100,0%' : '0,0%'],
    { size: BODY, bold: true },
  );
  doc.moveDown(1.2);
}

const COLUMNS_BY_STAGE: Column[] = [
  { ...COLUMNS_BY_CATEGORY[0]!, title: 'Etapa' },
  ...COLUMNS_BY_CATEGORY.slice(1),
];

/** "Fundação", "Reboco (arquivada)" or "Sem etapa". */
function pdfName(l: StageRow): string {
  return toWinAnsi(l.archived ? `${l.name} (arquivada)` : l.name);
}

/**
 * "Investimento por etapa" section, Pro only (issue 105, E-pdf-1): all active
 * stages in the Progress order, the archived ones with spending and "Sem etapa" at the
 * end, separated by a strong line and in italics.
 */
function tableByStage(doc: Doc, rows: readonly StageRow[]): void {
  title(doc, 'Investimento por etapa');
  tableRow(
    doc,
    COLUMNS_BY_STAGE,
    COLUMNS_BY_STAGE.map((c) => c.title),
    { size: BODY, bold: true, background: cor.fundoDoCabecalho },
  );
  const total = { count: 0, totalCents: 0 };
  for (const l of rows) {
    fit(doc, 24);
    const noStage = l.stageId === null;
    if (noStage)
      doc
        .lineWidth(1.5)
        .strokeColor(cor.tinta)
        .moveTo(MARGIN, doc.y)
        .lineTo(MARGIN + USABLE_WIDTH, doc.y)
        .stroke();
    tableRow(
      doc,
      COLUMNS_BY_STAGE,
      [pdfName(l), String(l.count), pdfMoney(l.totalCents), percent(l.tenthsOfPercent)],
      { size: BODY, italic: noStage },
    );
    total.count += l.count;
    total.totalCents += l.totalCents;
  }
  fit(doc, 24);
  doc
    .lineWidth(1.5)
    .strokeColor(cor.tinta)
    .moveTo(MARGIN, doc.y)
    .lineTo(MARGIN + USABLE_WIDTH, doc.y)
    .stroke();
  tableRow(
    doc,
    COLUMNS_BY_STAGE,
    ['Total', String(total.count), pdfMoney(total.totalCents), total.totalCents > 0 ? '100,0%' : '0,0%'],
    { size: BODY, bold: true },
  );
  doc.moveDown(1.2);
}

const LIST_COLUMNS: Column[] = [
  { title: 'Data', width: 62 },
  { title: 'Tipo', width: 52 },
  { title: 'Categoria', width: 76 },
  { title: 'Descrição', width: USABLE_WIDTH - 62 - 52 - 76 - 84 - 92 },
  { title: 'Lançado por', width: 84 },
  { title: 'Valor', width: 92, align: 'right' },
];

/** On Pro, the list gets the Etapa column, after Categoria (issue 105, E-pdf-2). */
const LIST_COLUMNS_WITH_STAGE: Column[] = [
  { title: 'Data', width: 56 },
  { title: 'Tipo', width: 46 },
  { title: 'Categoria', width: 70 },
  { title: 'Etapa', width: 72 },
  { title: 'Descrição', width: USABLE_WIDTH - 56 - 46 - 70 - 72 - 70 - 84 },
  { title: 'Lançado por', width: 70 },
  { title: 'Valor', width: 84, align: 'right' },
];

function listHeader(doc: Doc, columns: readonly Column[]): void {
  tableRow(
    doc,
    columns,
    columns.map((c) => c.title),
    { size: LIST, bold: true, background: cor.fundoDoCabecalho },
  );
}

function periodList(doc: Doc, r: Report): void {
  const withStage = r.expensesByStage !== null;
  const columns = withStage ? LIST_COLUMNS_WITH_STAGE : LIST_COLUMNS;
  title(doc, 'Lançamentos do período');
  if (r.entries.length === 0) {
    doc.fillColor(cor.textoSuave).font(FONT).fontSize(BODY).text('Nenhum lançamento neste período.', MARGIN);
    return;
  }
  listHeader(doc, columns);
  const amountColumn = columns.length - 1;
  for (const l of r.entries) {
    const cells = [
      l.date,
      l.type,
      l.category,
      ...(withStage ? [toWinAnsi(l.stage ?? '')] : []),
      toWinAnsi(l.description),
      toWinAnsi(l.postedBy),
      pdfMoney(l.signedAmountCents, true),
    ];
    //     // The table header repeats on each new page.
    if (fit(doc, rowHeight(doc, columns, cells, LIST))) listHeader(doc, columns);
    tableRow(doc, columns, cells, {
      size: LIST,
      colorOf: (i) => (i === amountColumn && l.signedAmountCents > 0 ? cor.sucesso : cor.texto),
    });
  }
}

function footers(doc: Doc, r: Report): void {
  const { start, count } = doc.bufferedPageRange();
  const left = toWinAnsi(`${r.project} · ${r.period}`);
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    //     // The footer stays inside the bottom margin: without this PDFKit would open another page.
    doc.page.margins.bottom = 0;
    const y = HEIGHT_A4 - MARGIN - 10;
    doc.fillColor(cor.textoSuave).font(FONT).fontSize(9);
    doc.text(left, MARGIN, y, { width: USABLE_WIDTH - 90, lineBreak: false, ellipsis: true });
    doc.text(`Página ${i - start + 1} de ${count}`, MARGIN + USABLE_WIDTH - 90, y, {
      width: 90,
      align: 'right',
      lineBreak: false,
    });
  }
}

export interface GeneratedPdf {
  bytes: Uint8Array;
  pages: number;
}

/** Generates the whole PDF in memory. `compress: false` only in tests, to read the text. */
export function generatePdfFinance(r: Report, options: { compress?: boolean } = {}): Promise<GeneratedPdf> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
    bufferPages: true,
    compress: options.compress ?? true,
    info: {
      Title: toWinAnsi(`Relatório financeiro · ${r.project} · ${r.period}`),
      Producer: 'OBRAMED',
      Creator: 'OBRAMED',
    },
  });
  const parts: Buffer[] = [];
  const ready = new Promise<GeneratedPdf>((resolve, reject) => {
    doc.on('data', (part: Buffer) => parts.push(part));
    doc.on('error', reject);
    doc.on('end', () => resolve({ bytes: new Uint8Array(Buffer.concat(parts)), pages }));
  });

  firstPageHeader(doc, r);
  totalsBoxes(doc, r);
  tableByCategory(doc, 'Despesas por categoria', r.expenses, r.totalExpenses);
  if (r.expensesByStage) {
    //     // On Pro, the first page holds the expenses; income and the list
    //     // follow on the next page (issue 105, E-pdf-1 and E-pdf-2).
    tableByStage(doc, r.expensesByStage);
    doc
      .fillColor(cor.textoSuave)
      .font(FONT)
      .fontSize(BODY)
      .text('Receitas e lançamentos do período continuam na próxima página.', MARGIN);
    doc.addPage();
  }
  tableByCategory(doc, 'Receitas por categoria', r.income, r.totalIncome);
  periodList(doc, r);
  const pages = doc.bufferedPageRange().count;
  footers(doc, r);
  doc.end();
  return ready;
}
