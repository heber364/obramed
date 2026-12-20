// Barra flutuante e teclado. No iPhone, o position: fixed não acompanha o
// teclado: a barra ficaria por cima do campo ou do botão de salvar. A área
// visível da tela (window.visualViewport) encolhe quando o teclado abre; com um
// campo de texto em foco e a área bem menor que a maior já vista, o teclado
// está aberto e a barra some.

/** Quanto a área visível precisa encolher para contar como teclado (px). */
export const ENCOLHIMENTO_DO_TECLADO = 150;

export function tecladoAberto({
  alturaVisivel,
  alturaSemTeclado,
  editando,
}: {
  alturaVisivel: number;
  alturaSemTeclado: number;
  editando: boolean;
}): boolean {
  return editando && alturaSemTeclado - alturaVisivel > ENCOLHIMENTO_DO_TECLADO;
}

const ENTRADAS_SEM_TECLADO = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/** O elemento em foco abre o teclado? (campo de texto, número, data digitada, área de texto). */
export function abreTeclado(
  elemento: { tagName: string; type?: string; isContentEditable?: boolean } | null,
): boolean {
  if (!elemento) return false;
  if (elemento.isContentEditable) return true;
  const tag = elemento.tagName.toLowerCase();
  if (tag === 'textarea') return true;
  if (tag !== 'input') return false;
  return !ENTRADAS_SEM_TECLADO.has((elemento.type ?? 'text').toLowerCase());
}
