import PDFDocument from 'pdfkit';
import { coresDoPdf as cor } from '@/app/tema';
import type { LinhaPorEtapa } from '@/dominio/regras/despesa-por-etapa';
import type { LinhaDoRelatorio, Relatorio } from '@/dominio/regras/relatorio';
import { formatarReais } from '@/lib/dinheiro';

// Desenha o relatório financeiro em PDF, no servidor (issue #12, board "PDF do
// relatório (A4)"). Recebe só o que `montarRelatorio` já juntou da empresa da
// sessão; aqui não há leitura de dados.
//
// Usa a Helvetica que todo leitor de PDF já tem, então não embute fonte. Ela
// só escreve o alfabeto do Windows-1252: o resto vira "?" (veja paraWinAnsi).
// Por isso o sinal de despesa é o travessão curto "–", e não o "−" da tela.

const MM = 72 / 25.4;
const MARGEM = 15 * MM;
const LARGURA_A4 = 595.28;
const ALTURA_A4 = 841.89;
const LARGURA_UTIL = LARGURA_A4 - 2 * MARGEM;
const ALTURA_RODAPE = 24;
const LIMITE_DO_CONTEUDO = ALTURA_A4 - MARGEM - ALTURA_RODAPE;

const CORPO = 12;
const LISTA = 10;
const FONTE = 'Helvetica';
const NEGRITO = 'Helvetica-Bold';
const ITALICO = 'Helvetica-Oblique';

/** Sinal de despesa: "–" (U+2013) existe na Helvetica; "−" (U+2212) não. */
export const MENOS = '\u2013';

// Caracteres fora do Latin-1 que o Windows-1252 também tem.
const EXTRAS_WIN_ANSI = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

/**
 * Deixa só o que a Helvetica do PDF sabe escrever. Nome e descrição vêm de
 * quem digitou e podem ter emoji ou outro alfabeto: viram "?", em vez de
 * sair como lixo no PDF.
 */
export function paraWinAnsi(texto: string): string {
  let saida = '';
  for (const c of texto.normalize('NFC')) {
    const n = c.codePointAt(0) ?? 0;
    if (n === 0x09 || n === 0x0a || n === 0x0d) saida += ' ';
    else if ((n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || EXTRAS_WIN_ANSI.has(c)) saida += c;
    else if (n === 0x2212) saida += MENOS;
    else saida += '?';
  }
  return saida;
}

/** "R$ 1.480,00"; com sinal: "+R$ 50.000,00" ou "–R$ 1.480,00". */
export function reais(centavos: number, comSinal = false): string {
  const sinal = !comSinal ? (centavos < 0 ? MENOS : '') : centavos < 0 ? MENOS : '+';
  return `${sinal}R$ ${formatarReais(centavos)}`;
}

/** 382 → "38,2%". */
export function percentual(decimos: number): string {
  return `${Math.floor(decimos / 10)},${decimos % 10}%`;
}

interface Coluna {
  titulo: string;
  largura: number;
  alinhar?: 'left' | 'right';
}

type Doc = PDFKit.PDFDocument;

function cabecalhoDaPrimeiraPagina(doc: Doc, r: Relatorio): void {
  const altura = 34;
  doc.rect(0, 0, LARGURA_A4, altura).fill(cor.tinta);
  doc.rect(0, altura, LARGURA_A4, 4.5).fill(cor.destaque);
  doc
    .fillColor(cor.textoSobreTinta)
    .font(NEGRITO)
    .fontSize(16)
    .text('OBRAMED', MARGEM, 10, { lineBreak: false, characterSpacing: 1 });

  doc.y = altura + 4.5 + 22;
  doc.fillColor(cor.texto).font(NEGRITO).fontSize(20).text('Relatório financeiro', MARGEM);
  doc.moveDown(0.2);
  doc.font(NEGRITO).fontSize(14).text(paraWinAnsi(r.obra), { width: LARGURA_UTIL });
  doc.moveDown(0.2);
  doc.fillColor(cor.textoSuave).font(FONTE).fontSize(CORPO).text(`Período: ${r.periodo}`);
  doc.text(`Gerado em ${r.geradoEm}`);
  doc.moveDown(1);
}

function caixasDeTotais(doc: Doc, r: Relatorio): void {
  const espaco = 10;
  const largura = (LARGURA_UTIL - 2 * espaco) / 3;
  const altura = 52;
  const y = doc.y;
  const caixas: [string, string, boolean][] = [
    ['Entrou', reais(r.resumo.entrouCentavos, true), false],
    ['Saiu', reais(-r.resumo.saiuCentavos), false],
    ['Saldo', reais(r.resumo.saldoCentavos), true],
  ];
  caixas.forEach(([rotulo, valor, forte], i) => {
    const x = MARGEM + i * (largura + espaco);
    doc
      .lineWidth(forte ? 2 : 1)
      .strokeColor(forte ? cor.tinta : cor.borda)
      .rect(x, y, largura, altura)
      .stroke();
    doc
      .fillColor(cor.textoSuave)
      .font(FONTE)
      .fontSize(10)
      .text(rotulo, x + 8, y + 8, { width: largura - 16, lineBreak: false });
    doc
      .fillColor(cor.texto)
      .font(NEGRITO)
      .fontSize(14)
      .text(valor, x + 8, y + 26, { width: largura - 16, align: 'right', lineBreak: false });
  });
  doc.x = MARGEM;
  doc.y = y + altura + 20;
}

/** Garante espaço para `altura`; se não couber, abre página nova. */
function caber(doc: Doc, altura: number): boolean {
  if (doc.y + altura <= LIMITE_DO_CONTEUDO) return false;
  doc.addPage();
  return true;
}

function linhaDeTabela(
  doc: Doc,
  colunas: readonly Coluna[],
  celulas: readonly string[],
  opcoes: {
    tamanho: number;
    negrito?: boolean;
    italico?: boolean;
    fundo?: string;
    corDe?: (i: number) => string;
  },
): void {
  doc.font(opcoes.negrito ? NEGRITO : opcoes.italico ? ITALICO : FONTE).fontSize(opcoes.tamanho);
  const folga = 4;
  const alturas = colunas.map((c, i) =>
    doc.heightOfString(celulas[i] ?? '', { width: c.largura - 2 * folga }),
  );
  const altura = Math.max(...alturas) + 2 * folga;
  const y = doc.y;
  if (opcoes.fundo) doc.rect(MARGEM, y, LARGURA_UTIL, altura).fill(opcoes.fundo);
  let x = MARGEM;
  colunas.forEach((c, i) => {
    doc.fillColor(opcoes.corDe?.(i) ?? cor.texto).text(celulas[i] ?? '', x + folga, y + folga, {
      width: c.largura - 2 * folga,
      align: c.alinhar ?? 'left',
    });
    x += c.largura;
  });
  doc
    .lineWidth(0.5)
    .strokeColor(cor.borda)
    .moveTo(MARGEM, y + altura)
    .lineTo(MARGEM + LARGURA_UTIL, y + altura)
    .stroke();
  doc.x = MARGEM;
  doc.y = y + altura;
}

function alturaDaLinha(
  doc: Doc,
  colunas: readonly Coluna[],
  celulas: readonly string[],
  tamanho: number,
): number {
  doc.font(FONTE).fontSize(tamanho);
  return (
    Math.max(...colunas.map((c, i) => doc.heightOfString(celulas[i] ?? '', { width: c.largura - 8 }))) + 8
  );
}

function titulo(doc: Doc, texto: string): void {
  caber(doc, 60);
  doc.fillColor(cor.texto).font(NEGRITO).fontSize(14).text(texto, MARGEM);
  doc.moveDown(0.3);
}

const COLUNAS_POR_CATEGORIA: Coluna[] = [
  { titulo: 'Categoria', largura: LARGURA_UTIL - 90 - 130 - 90 },
  { titulo: 'Lançamentos', largura: 90, alinhar: 'right' },
  { titulo: 'Total', largura: 130, alinhar: 'right' },
  { titulo: '% do total', largura: 90, alinhar: 'right' },
];

function tabelaPorCategoria(
  doc: Doc,
  nome: string,
  linhas: readonly LinhaDoRelatorio[],
  total: { quantidade: number; totalCentavos: number },
): void {
  titulo(doc, nome);
  linhaDeTabela(
    doc,
    COLUNAS_POR_CATEGORIA,
    COLUNAS_POR_CATEGORIA.map((c) => c.titulo),
    { tamanho: CORPO, negrito: true, fundo: cor.fundoDoCabecalho },
  );
  for (const l of linhas) {
    caber(doc, 24);
    linhaDeTabela(
      doc,
      COLUNAS_POR_CATEGORIA,
      [l.rotulo, String(l.quantidade), reais(l.totalCentavos), percentual(l.decimosDePercentual)],
      { tamanho: CORPO },
    );
  }
  caber(doc, 24);
  doc
    .lineWidth(1.5)
    .strokeColor(cor.tinta)
    .moveTo(MARGEM, doc.y)
    .lineTo(MARGEM + LARGURA_UTIL, doc.y)
    .stroke();
  linhaDeTabela(
    doc,
    COLUNAS_POR_CATEGORIA,
    [
      'Total',
      String(total.quantidade),
      reais(total.totalCentavos),
      total.totalCentavos > 0 ? '100,0%' : '0,0%',
    ],
    { tamanho: CORPO, negrito: true },
  );
  doc.moveDown(1.2);
}

const COLUNAS_POR_ETAPA: Coluna[] = [
  { ...COLUNAS_POR_CATEGORIA[0]!, titulo: 'Etapa' },
  ...COLUNAS_POR_CATEGORIA.slice(1),
];

/** "Fundação", "Reboco (arquivada)" ou "Sem etapa". */
function nomeNoPdf(l: LinhaPorEtapa): string {
  return paraWinAnsi(l.arquivada ? `${l.nome} (arquivada)` : l.nome);
}

/**
 * Seção "Investimento por etapa", só no Pro (issue 105, E-pdf-1): todas as
 * etapas ativas na ordem do Avanço, as arquivadas com gasto e "Sem etapa" no
 * fim, separada por uma linha forte e em itálico.
 */
function tabelaPorEtapa(doc: Doc, linhas: readonly LinhaPorEtapa[]): void {
  titulo(doc, 'Investimento por etapa');
  linhaDeTabela(
    doc,
    COLUNAS_POR_ETAPA,
    COLUNAS_POR_ETAPA.map((c) => c.titulo),
    { tamanho: CORPO, negrito: true, fundo: cor.fundoDoCabecalho },
  );
  const total = { quantidade: 0, totalCentavos: 0 };
  for (const l of linhas) {
    caber(doc, 24);
    const semEtapa = l.etapaId === null;
    if (semEtapa)
      doc
        .lineWidth(1.5)
        .strokeColor(cor.tinta)
        .moveTo(MARGEM, doc.y)
        .lineTo(MARGEM + LARGURA_UTIL, doc.y)
        .stroke();
    linhaDeTabela(
      doc,
      COLUNAS_POR_ETAPA,
      [nomeNoPdf(l), String(l.quantidade), reais(l.totalCentavos), percentual(l.decimosDePercentual)],
      { tamanho: CORPO, italico: semEtapa },
    );
    total.quantidade += l.quantidade;
    total.totalCentavos += l.totalCentavos;
  }
  caber(doc, 24);
  doc
    .lineWidth(1.5)
    .strokeColor(cor.tinta)
    .moveTo(MARGEM, doc.y)
    .lineTo(MARGEM + LARGURA_UTIL, doc.y)
    .stroke();
  linhaDeTabela(
    doc,
    COLUNAS_POR_ETAPA,
    [
      'Total',
      String(total.quantidade),
      reais(total.totalCentavos),
      total.totalCentavos > 0 ? '100,0%' : '0,0%',
    ],
    { tamanho: CORPO, negrito: true },
  );
  doc.moveDown(1.2);
}

const COLUNAS_DA_LISTA: Coluna[] = [
  { titulo: 'Data', largura: 62 },
  { titulo: 'Tipo', largura: 52 },
  { titulo: 'Categoria', largura: 76 },
  { titulo: 'Descrição', largura: LARGURA_UTIL - 62 - 52 - 76 - 84 - 92 },
  { titulo: 'Lançado por', largura: 84 },
  { titulo: 'Valor', largura: 92, alinhar: 'right' },
];

/** No Pro, a lista ganha a coluna Etapa, depois da Categoria (issue 105, E-pdf-2). */
const COLUNAS_DA_LISTA_COM_ETAPA: Coluna[] = [
  { titulo: 'Data', largura: 56 },
  { titulo: 'Tipo', largura: 46 },
  { titulo: 'Categoria', largura: 70 },
  { titulo: 'Etapa', largura: 72 },
  { titulo: 'Descrição', largura: LARGURA_UTIL - 56 - 46 - 70 - 72 - 70 - 84 },
  { titulo: 'Lançado por', largura: 70 },
  { titulo: 'Valor', largura: 84, alinhar: 'right' },
];

function cabecalhoDaLista(doc: Doc, colunas: readonly Coluna[]): void {
  linhaDeTabela(
    doc,
    colunas,
    colunas.map((c) => c.titulo),
    { tamanho: LISTA, negrito: true, fundo: cor.fundoDoCabecalho },
  );
}

function listaDoPeriodo(doc: Doc, r: Relatorio): void {
  const comEtapa = r.despesasPorEtapa !== null;
  const colunas = comEtapa ? COLUNAS_DA_LISTA_COM_ETAPA : COLUNAS_DA_LISTA;
  titulo(doc, 'Lançamentos do período');
  if (r.lancamentos.length === 0) {
    doc
      .fillColor(cor.textoSuave)
      .font(FONTE)
      .fontSize(CORPO)
      .text('Nenhum lançamento neste período.', MARGEM);
    return;
  }
  cabecalhoDaLista(doc, colunas);
  const colunaDoValor = colunas.length - 1;
  for (const l of r.lancamentos) {
    const celulas = [
      l.data,
      l.tipo,
      l.categoria,
      ...(comEtapa ? [paraWinAnsi(l.etapa ?? '')] : []),
      paraWinAnsi(l.descricao),
      paraWinAnsi(l.lancadoPor),
      reais(l.valorComSinalCentavos, true),
    ];
    // O cabeçalho da tabela se repete em cada página nova.
    if (caber(doc, alturaDaLinha(doc, colunas, celulas, LISTA))) cabecalhoDaLista(doc, colunas);
    linhaDeTabela(doc, colunas, celulas, {
      tamanho: LISTA,
      corDe: (i) => (i === colunaDoValor && l.valorComSinalCentavos > 0 ? cor.sucesso : cor.texto),
    });
  }
}

function rodapes(doc: Doc, r: Relatorio): void {
  const { start, count } = doc.bufferedPageRange();
  const esquerda = paraWinAnsi(`${r.obra} · ${r.periodo}`);
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    // O rodapé fica dentro da margem de baixo: sem isso o PDFKit abriria outra página.
    doc.page.margins.bottom = 0;
    const y = ALTURA_A4 - MARGEM - 10;
    doc.fillColor(cor.textoSuave).font(FONTE).fontSize(9);
    doc.text(esquerda, MARGEM, y, { width: LARGURA_UTIL - 90, lineBreak: false, ellipsis: true });
    doc.text(`Página ${i - start + 1} de ${count}`, MARGEM + LARGURA_UTIL - 90, y, {
      width: 90,
      align: 'right',
      lineBreak: false,
    });
  }
}

export interface PdfGerado {
  bytes: Uint8Array;
  paginas: number;
}

/** Gera o PDF inteiro em memória. `comprimir: false` só nos testes, para ler o texto. */
export function gerarPdfFinanceiro(r: Relatorio, opcoes: { comprimir?: boolean } = {}): Promise<PdfGerado> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGEM, bottom: MARGEM, left: MARGEM, right: MARGEM },
    bufferPages: true,
    compress: opcoes.comprimir ?? true,
    info: {
      Title: paraWinAnsi(`Relatório financeiro · ${r.obra} · ${r.periodo}`),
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

  cabecalhoDaPrimeiraPagina(doc, r);
  caixasDeTotais(doc, r);
  tabelaPorCategoria(doc, 'Despesas por categoria', r.despesas, r.totalDespesas);
  if (r.despesasPorEtapa) {
    // No Pro, a primeira página fica com as despesas; receitas e a lista
    // seguem na página seguinte (issue 105, E-pdf-1 e E-pdf-2).
    tabelaPorEtapa(doc, r.despesasPorEtapa);
    doc
      .fillColor(cor.textoSuave)
      .font(FONTE)
      .fontSize(CORPO)
      .text('Receitas e lançamentos do período continuam na próxima página.', MARGEM);
    doc.addPage();
  }
  tabelaPorCategoria(doc, 'Receitas por categoria', r.receitas, r.totalReceitas);
  listaDoPeriodo(doc, r);
  const paginas = doc.bufferedPageRange().count;
  rodapes(doc, r);
  doc.end();
  return pronto;
}
