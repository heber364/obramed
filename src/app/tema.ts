// Cores que o navegador e o sistema do celular leem fora do CSS: a cor da
// barra do navegador (themeColor) e o fundo da tela de abertura do app
// instalado (manifest). Precisam ser iguais a --cor-primaria e --cor-fundo em
// tokens.css (o teste tests/unit/tokens.test.ts confere).
export const tema = {
  corPrimaria: '#ffc20e',
  corFundo: '#f4f2ed',
} as const;

// Cores do relatório em PDF, que é desenhado no servidor e não lê CSS. Cada
// uma espelha um token de tokens.css (o mesmo teste confere).
export const coresDoPdf = {
  /** --cor-tinta: faixa do topo e linha do total. */
  tinta: '#161616',
  /** --cor-primaria: o filete amarelo, o único amarelo do PDF. */
  destaque: '#ffc20e',
  /** --cor-texto-sobre-tinta: a marca na faixa do topo. */
  textoSobreTinta: '#f4f2ed',
  /** --cor-texto */
  texto: '#161616',
  /** --cor-texto-suave: rótulos, período e rodapé. */
  textoSuave: '#4a4843',
  /** --cor-borda: linhas das tabelas e das caixas. */
  borda: '#6b6862',
  /** --cor-superficie-desativada: fundo do cabeçalho das tabelas. */
  fundoDoCabecalho: '#e9e6df',
  /** --cor-sucesso: valor de receita. */
  sucesso: '#1e7a3c',
} as const;

/** Qual token de tokens.css cada cor do PDF espelha. */
export const tokensDasCoresDoPdf: Record<keyof typeof coresDoPdf, string> = {
  tinta: '--cor-tinta',
  destaque: '--cor-primaria',
  textoSobreTinta: '--cor-texto-sobre-tinta',
  texto: '--cor-texto',
  textoSuave: '--cor-texto-suave',
  borda: '--cor-borda',
  fundoDoCabecalho: '--cor-superficie-desativada',
  sucesso: '--cor-sucesso',
};
