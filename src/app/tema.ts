// Cores que o navegador e o sistema do celular leem fora do CSS: a cor da
// barra do navegador (themeColor) e o fundo da tela de abertura do app
// instalado (manifest). Precisam ser iguais a --cor-primaria e --cor-fundo em
// tokens.css (o teste tests/unit/tokens.test.ts confere).
export const tema = {
  corPrimaria: '#ffc20e',
  corFundo: '#f4f2ed',
} as const;
