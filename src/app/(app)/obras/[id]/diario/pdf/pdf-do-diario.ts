import PDFDocument from 'pdfkit';
import { coresDoPdf as cor } from '@/app/tema';
import type { DiaNoPdf, DiarioEmPdf, FotoParaOPdf } from '@/dominio/regras/diario-em-pdf';
import { rotuloDoClima } from '@/dominio/regras/diario';
import { rotuloCurtoDoDia } from '@/lib/datas';
import { paraWinAnsi, type PdfGerado } from '../../relatorio/pdf-financeiro';

// Desenha o diário de obra em PDF A4, no servidor (#74, board D2-pdf): faixa
// tinta com o filete amarelo, um bloco por dia com clima, equipe por função,
// o que foi feito e as fotos do dia, e rodapé com a página. Recebe só o que
// `montarDiarioEmPdf` juntou da empresa da sessão; aqui não há leitura de
// dados. Usa a Helvetica do leitor de PDF, como o relatório financeiro.

const MM = 72 / 25.4;
const MARGEM = 15 * MM;
const LARGURA_A4 = 595.28;
const ALTURA_A4 = 841.89;
const LARGURA_UTIL = LARGURA_A4 - 2 * MARGEM;
const ALTURA_RODAPE = 24;
const LIMITE_DO_CONTEUDO = ALTURA_A4 - MARGEM - ALTURA_RODAPE;

const FONTE = 'Helvetica';
const NEGRITO = 'Helvetica-Bold';
const CORPO = 10.5;

const FAIXA_DO_DIA = 22;
const FOLGA = 8;
const ESPACO_ENTRE_FOTOS = 6;
const FOTOS_NA_LINHA = 4;
const LARGURA_DA_FOTO =
  (LARGURA_UTIL - 2 * FOLGA - (FOTOS_NA_LINHA - 1) * ESPACO_ENTRE_FOTOS) / FOTOS_NA_LINHA;
const ALTURA_DA_FOTO = Math.round(LARGURA_DA_FOTO * 0.75);
const ESPACO_ENTRE_DIAS = 12;

type Doc = PDFKit.PDFDocument;

/** "Sol · 6 na obra", "Chuva · ninguém na obra". */
export function resumoDoDia(dia: Pick<DiaNoPdf, 'clima' | 'equipe'>): string {
  const gente = dia.equipe === 0 ? 'ninguém na obra' : `${dia.equipe} na obra`;
  return `${rotuloDoClima(dia.clima)} · ${gente}`;
}

/** "12 dias registrados", "1 dia registrado". */
export function diasRegistrados(n: number): string {
  return n === 1 ? '1 dia registrado' : `${n} dias registrados`;
}

function cabecalho(doc: Doc, d: DiarioEmPdf): void {
  const altura = 34;
  doc.rect(0, 0, LARGURA_A4, altura).fill(cor.tinta);
  doc.rect(0, altura, LARGURA_A4, 4.5).fill(cor.destaque);
  doc
    .fillColor(cor.textoSobreTinta)
    .font(NEGRITO)
    .fontSize(16)
    .text('OBRAMED', MARGEM, 10, { lineBreak: false, characterSpacing: 1 });

  doc.y = altura + 4.5 + 22;
  doc.fillColor(cor.texto).font(NEGRITO).fontSize(20).text('Diário de obra', MARGEM);
  doc.moveDown(0.2);
  doc.font(NEGRITO).fontSize(14).text(paraWinAnsi(d.obra), { width: LARGURA_UTIL });
  doc.moveDown(0.2);
  doc.fillColor(cor.textoSuave).font(FONTE).fontSize(12);
  doc.text(`Período: ${d.periodo.rotulo} · ${diasRegistrados(d.dias.length)}`);
  doc.text(`Gerado em ${d.geradoEm}`);
  doc.moveDown(1);
}

function linhasDoCorpo(dia: DiaNoPdf): { rotulo?: string; texto: string }[] {
  const linhas: { rotulo?: string; texto: string }[] = [];
  if (dia.linhaDaEquipe) linhas.push({ rotulo: 'Equipe: ', texto: paraWinAnsi(dia.linhaDaEquipe) });
  if (dia.servicos.trim()) linhas.push({ texto: paraWinAnsi(dia.servicos.trim()) });
  if (linhas.length === 0 && dia.fotos.length === 0) linhas.push({ texto: 'Sem anotações neste dia.' });
  return linhas;
}

function alturaDoDia(doc: Doc, dia: DiaNoPdf): number {
  const largura = LARGURA_UTIL - 2 * FOLGA;
  let altura = FAIXA_DO_DIA + FOLGA;
  for (const l of linhasDoCorpo(dia)) {
    doc.font(FONTE).fontSize(CORPO);
    altura += doc.heightOfString((l.rotulo ?? '') + l.texto, { width: largura }) + 4;
  }
  if (dia.fotos.length > 0) altura += ALTURA_DA_FOTO + 4;
  return altura + FOLGA;
}

function blocoDoDia(doc: Doc, dia: DiaNoPdf, fotos: ReadonlyMap<string, FotoParaOPdf>): void {
  const altura = alturaDoDia(doc, dia);
  if (doc.y + altura > LIMITE_DO_CONTEUDO) doc.addPage();
  const y = doc.y;
  const largura = LARGURA_UTIL - 2 * FOLGA;

  doc.rect(MARGEM, y, LARGURA_UTIL, FAIXA_DO_DIA).fill(cor.tinta);
  doc
    .fillColor(cor.textoSobreTinta)
    .font(NEGRITO)
    .fontSize(11)
    .text(rotuloCurtoDoDia(dia.data).toUpperCase(), MARGEM + FOLGA, y + 6, { lineBreak: false });
  doc.fillColor(cor.destaque).text(resumoDoDia(dia).toUpperCase(), MARGEM + FOLGA, y + 6, {
    width: largura,
    align: 'right',
    lineBreak: false,
  });

  let cursor = y + FAIXA_DO_DIA + FOLGA;
  for (const l of linhasDoCorpo(dia)) {
    doc.fillColor(cor.texto).fontSize(CORPO);
    if (l.rotulo) {
      doc.font(NEGRITO).text(l.rotulo, MARGEM + FOLGA, cursor, { width: largura, continued: true });
      doc.font(FONTE).text(l.texto);
    } else {
      doc.font(FONTE).text(l.texto, MARGEM + FOLGA, cursor, { width: largura });
    }
    cursor = doc.y + 4;
  }

  if (dia.fotos.length > 0) {
    dia.fotos.forEach((f, i) => {
      const x = MARGEM + FOLGA + i * (LARGURA_DA_FOTO + ESPACO_ENTRE_FOTOS);
      const lida = fotos.get(f.id);
      let desenhou = false;
      if (lida) {
        try {
          doc.image(Buffer.from(lida.bytes), x, cursor, {
            fit: [LARGURA_DA_FOTO, ALTURA_DA_FOTO],
            align: 'center',
            valign: 'center',
          });
          desenhou = true;
        } catch {
          // Bytes que o PDFKit não abre viram o quadro cinza abaixo.
        }
      }
      if (!desenhou) {
        doc.rect(x, cursor, LARGURA_DA_FOTO, ALTURA_DA_FOTO).fill(cor.fundoDoCabecalho);
        doc
          .fillColor(cor.textoSuave)
          .font(FONTE)
          .fontSize(9)
          .text('Foto indisponível', x, cursor + ALTURA_DA_FOTO / 2 - 5, {
            width: LARGURA_DA_FOTO,
            align: 'center',
            lineBreak: false,
          });
      }
    });
    cursor += ALTURA_DA_FOTO + 4;
  }

  const fim = cursor + FOLGA;
  doc
    .lineWidth(1.5)
    .strokeColor(cor.tinta)
    .rect(MARGEM, y, LARGURA_UTIL, fim - y)
    .stroke();
  doc.x = MARGEM;
  doc.y = fim + ESPACO_ENTRE_DIAS;
}

function rodapes(doc: Doc): void {
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    // O rodapé fica dentro da margem de baixo: sem isso o PDFKit abriria outra página.
    doc.page.margins.bottom = 0;
    const y = ALTURA_A4 - MARGEM - 10;
    doc.fillColor(cor.textoSuave).font(FONTE).fontSize(9);
    doc.text('Documento só para leitura. Não tem valores nem lançamentos.', MARGEM, y, {
      width: LARGURA_UTIL - 130,
      lineBreak: false,
    });
    doc.text(`Página ${i - start + 1} de ${count} · OBRAMED`, MARGEM + LARGURA_UTIL - 130, y, {
      width: 130,
      align: 'right',
      lineBreak: false,
    });
  }
}

/** Gera o PDF inteiro em memória. `comprimir: false` só nos testes, para ler o texto. */
export function gerarPdfDoDiario(
  d: DiarioEmPdf,
  fotos: ReadonlyMap<string, FotoParaOPdf>,
  opcoes: { comprimir?: boolean } = {},
): Promise<PdfGerado> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGEM, bottom: MARGEM, left: MARGEM, right: MARGEM },
    bufferPages: true,
    compress: opcoes.comprimir ?? true,
    info: {
      Title: paraWinAnsi(`Diário de obra · ${d.obra} · ${d.periodo.rotulo}`),
      Producer: 'OBRAMED',
      Creator: 'OBRAMED',
    },
  });
  const partes: Buffer[] = [];
  const pronto = new Promise<PdfGerado>((resolve, reject) => {
    doc.on('data', (parte: Buffer) => partes.push(parte));
    doc.on('error', reject);
    doc.on('end', () => resolve({ bytes: new Uint8Array(Buffer.concat(partes)), paginas }));
  });

  cabecalho(doc, d);
  if (d.dias.length === 0) {
    doc
      .fillColor(cor.textoSuave)
      .font(FONTE)
      .fontSize(12)
      .text('Nenhum dia registrado neste período.', MARGEM);
  }
  for (const dia of d.dias) blocoDoDia(doc, dia, fotos);
  const paginas = doc.bufferedPageRange().count;
  rodapes(doc);
  doc.end();
  return pronto;
}

/** "diario-casa-rua-das-acacias-2026-12.pdf": sem acento, espaço nem símbolo. */
export function nomeDoArquivo(obra: string, sufixo: string): string {
  const base = obra
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return `diario-${base || 'obra'}-${sufixo}.pdf`;
}
