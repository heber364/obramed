// Colors that the browser and the phone system read outside CSS: the browser bar
// color (themeColor) and the background of the installed app's splash screen
// (manifest). They must equal --cor-primaria and --cor-fundo in tokens.css
// (tests/unit/tokens.test.ts checks it).
export const theme = {
  corPrimaria: '#ffc20e',
  corFundo: '#f4f2ed',
} as const;

// Colors of the PDF report, which is drawn on the server and does not read CSS. Each
// one mirrors a token in tokens.css (the same test checks it).
export const pdfColors = {
  /** --cor-tinta: top strip and total line. */
  tinta: '#32302c',
  /** --cor-primaria: the yellow rule, the only yellow in the PDF. */
  destaque: '#ffc20e',
  /** --cor-texto-sobre-tinta: the brand on the top strip. */
  textoSobreTinta: '#f4f2ed',
  /** --cor-texto */
  texto: '#32302c',
  /** --cor-texto-suave: rótulos, período e rodapé. */
  textoSuave: '#4a4843',
  /** --cor-borda: lines of the tables and boxes. */
  borda: '#6b6862',
  /** --cor-superficie-desativada: background of the table header. */
  fundoDoCabecalho: '#e9e6df',
  /** --cor-sucesso: income value. */
  sucesso: '#1e7a3c',
} as const;

/** Which tokens.css token each PDF color mirrors. */
export const pdfColorTokens: Record<keyof typeof pdfColors, string> = {
  tinta: '--cor-tinta',
  destaque: '--cor-primaria',
  textoSobreTinta: '--cor-texto-sobre-tinta',
  texto: '--cor-texto',
  textoSuave: '--cor-texto-suave',
  borda: '--cor-borda',
  fundoDoCabecalho: '--cor-superficie-desativada',
  sucesso: '--cor-sucesso',
};
