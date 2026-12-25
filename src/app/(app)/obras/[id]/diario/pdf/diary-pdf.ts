import PDFDocument from 'pdfkit';
import { coresDoPdf as cor } from '@/app/theme';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import type { PdfDay, PdfDiary, PdfPhoto } from '@/domain/rules/diary-pdf';
import { weatherLabel } from '@/domain/rules/diary';
import { shortDayLabel } from '@/lib/dates';
import { toWinAnsi, type GeneratedPdf } from '../../relatorio/financial-pdf';
import { daysRecorded } from './pdf-helpers';

export { daysRecorded as diasRegistrados };

// Draws the project diary as an A4 PDF, on the server (#74, board D2-pdf): ink band
// with the yellow rule, one block per day with weather, crew by role,
// what was done and the day's photos, and a footer with the page. It receives only what
// `buildDiaryPdf` gathered from the session's company; there is no data reading here.
// It uses the PDF reader's Helvetica, like the financial report.

const MM = 72 / 25.4;
const MARGIN = 15 * MM;
const WIDTH_A4 = 595.28;
const HEIGHT_A4 = 841.89;
const USABLE_WIDTH = WIDTH_A4 - 2 * MARGIN;
const FOOTER_HEIGHT = 24;
const CONTENT_LIMIT = HEIGHT_A4 - MARGIN - FOOTER_HEIGHT;

const FONT = 'Helvetica';
const BOLD = 'Helvetica-Bold';
const BODY = 10.5;

const DAY_BAND = 22;
const SLACK = 8;
const GAP_BETWEEN_PHOTOS = 6;
const PHOTOS_IN_ROW = 4;
const PHOTO_WIDTH = (USABLE_WIDTH - 2 * SLACK - (PHOTOS_IN_ROW - 1) * GAP_BETWEEN_PHOTOS) / PHOTOS_IN_ROW;
const PHOTO_HEIGHT = Math.round(PHOTO_WIDTH * 0.75);
const GAP_BETWEEN_DAYS = 12;

type Doc = PDFKit.PDFDocument;

/** "Sol · 6 na obra", "Chuva · ninguém na obra". */
export function daySummary(day: Pick<PdfDay, 'weather' | 'crewSize'>): string {
  const people = day.crewSize === 0 ? T.pdf.document.nobodyOnSite : T.pdf.document.onSite(day.crewSize);
  return `${weatherLabel(day.weather)} · ${people}`;
}

function header(doc: Doc, d: PdfDiary): void {
  const height = 34;
  doc.rect(0, 0, WIDTH_A4, height).fill(cor.tinta);
  doc.rect(0, height, WIDTH_A4, 4.5).fill(cor.destaque);
  doc
    .fillColor(cor.textoSobreTinta)
    .font(BOLD)
    .fontSize(16)
    .text('OBRAMED', MARGIN, 10, { lineBreak: false, characterSpacing: 1 });

  doc.y = height + 4.5 + 22;
  doc.fillColor(cor.texto).font(BOLD).fontSize(20).text(T.pdf.document.title, MARGIN);
  doc.moveDown(0.2);
  doc.font(BOLD).fontSize(14).text(toWinAnsi(d.project), { width: USABLE_WIDTH });
  doc.moveDown(0.2);
  doc.fillColor(cor.textoSuave).font(FONT).fontSize(12);
  doc.text(T.pdf.document.period(d.period.label, daysRecorded(d.days.length)));
  doc.text(T.pdf.document.generatedAt(d.generatedAt));
  doc.moveDown(1);
}

function bodyRows(day: PdfDay): { label?: string; text: string }[] {
  const rows: { label?: string; text: string }[] = [];
  if (day.crewLine) rows.push({ label: `${T.pdf.document.crewLabel} `, text: toWinAnsi(day.crewLine) });
  if (day.services.trim()) rows.push({ text: toWinAnsi(day.services.trim()) });
  if (rows.length === 0 && day.photos.length === 0) rows.push({ text: T.pdf.document.noNotes });
  return rows;
}

function dayHeight(doc: Doc, day: PdfDay): number {
  const width = USABLE_WIDTH - 2 * SLACK;
  let height = DAY_BAND + SLACK;
  for (const l of bodyRows(day)) {
    doc.font(FONT).fontSize(BODY);
    height += doc.heightOfString((l.label ?? '') + l.text, { width }) + 4;
  }
  if (day.photos.length > 0) height += PHOTO_HEIGHT + 4;
  return height + SLACK;
}

function dayBlock(doc: Doc, day: PdfDay, photos: ReadonlyMap<string, PdfPhoto>): void {
  const height = dayHeight(doc, day);
  if (doc.y + height > CONTENT_LIMIT) doc.addPage();
  const y = doc.y;
  const width = USABLE_WIDTH - 2 * SLACK;

  doc.rect(MARGIN, y, USABLE_WIDTH, DAY_BAND).fill(cor.tinta);
  doc
    .fillColor(cor.textoSobreTinta)
    .font(BOLD)
    .fontSize(11)
    .text(shortDayLabel(day.date).toUpperCase(), MARGIN + SLACK, y + 6, { lineBreak: false });
  doc.fillColor(cor.destaque).text(daySummary(day).toUpperCase(), MARGIN + SLACK, y + 6, {
    width,
    align: 'right',
    lineBreak: false,
  });

  let cursor = y + DAY_BAND + SLACK;
  for (const l of bodyRows(day)) {
    doc.fillColor(cor.texto).fontSize(BODY);
    if (l.label) {
      doc.font(BOLD).text(l.label, MARGIN + SLACK, cursor, { width, continued: true });
      doc.font(FONT).text(l.text);
    } else {
      doc.font(FONT).text(l.text, MARGIN + SLACK, cursor, { width });
    }
    cursor = doc.y + 4;
  }

  if (day.photos.length > 0) {
    day.photos.forEach((f, i) => {
      const x = MARGIN + SLACK + i * (PHOTO_WIDTH + GAP_BETWEEN_PHOTOS);
      const read = photos.get(f.id);
      let drew = false;
      if (read) {
        try {
          doc.image(Buffer.from(read.bytes), x, cursor, {
            fit: [PHOTO_WIDTH, PHOTO_HEIGHT],
            align: 'center',
            valign: 'center',
          });
          drew = true;
        } catch {
          // Bytes that PDFKit cannot open become the gray box below.
        }
      }
      if (!drew) {
        doc.rect(x, cursor, PHOTO_WIDTH, PHOTO_HEIGHT).fill(cor.fundoDoCabecalho);
        doc
          .fillColor(cor.textoSuave)
          .font(FONT)
          .fontSize(9)
          .text(T.pdf.document.photoUnavailable, x, cursor + PHOTO_HEIGHT / 2 - 5, {
            width: PHOTO_WIDTH,
            align: 'center',
            lineBreak: false,
          });
      }
    });
    cursor += PHOTO_HEIGHT + 4;
  }

  const end = cursor + SLACK;
  doc
    .lineWidth(1.5)
    .strokeColor(cor.tinta)
    .rect(MARGIN, y, USABLE_WIDTH, end - y)
    .stroke();
  doc.x = MARGIN;
  doc.y = end + GAP_BETWEEN_DAYS;
}

function footers(doc: Doc): void {
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    // The footer stays inside the bottom margin: without this, PDFKit would open another page.
    doc.page.margins.bottom = 0;
    const y = HEIGHT_A4 - MARGIN - 10;
    doc.fillColor(cor.textoSuave).font(FONT).fontSize(9);
    doc.text(T.pdf.document.readOnly, MARGIN, y, {
      width: USABLE_WIDTH - 130,
      lineBreak: false,
    });
    doc.text(T.pdf.document.page(i - start + 1, count), MARGIN + USABLE_WIDTH - 130, y, {
      width: 130,
      align: 'right',
      lineBreak: false,
    });
  }
}

/** Generates the whole PDF in memory. `compress: false` only in tests, to read the text. */
export function generateDiaryPdf(
  d: PdfDiary,
  photos: ReadonlyMap<string, PdfPhoto>,
  options: { compress?: boolean } = {},
): Promise<GeneratedPdf> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
    bufferPages: true,
    compress: options.compress ?? true,
    info: {
      Title: toWinAnsi(T.pdf.document.metadataTitle(d.project, d.period.label)),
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

  header(doc, d);
  if (d.days.length === 0) {
    doc.fillColor(cor.textoSuave).font(FONT).fontSize(12).text(T.pdf.document.noDays, MARGIN);
  }
  for (const day of d.days) dayBlock(doc, day, photos);
  const pages = doc.bufferedPageRange().count;
  footers(doc);
  doc.end();
  return ready;
}

/** "diario-casa-rua-das-acacias-2026-12.pdf": no accent, space or symbol. */
export function fileName(project: string, suffix: string): string {
  const base = project
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return `diario-${base || 'obra'}-${suffix}.pdf`;
}
