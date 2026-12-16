// Cores que o navegador e o sistema do celular leem fora do CSS: a cor da
// barra do navegador (themeColor) e o fundo da tela de abertura do app
// instalado (manifest). Precisam ser iguais a --cor-primaria e --cor-fundo em
// tokens.css. Provisórias até o design entregar a paleta.
export const tema = {
  corPrimaria: '#334155',
  corFundo: '#f6f7f8',
} as const;
