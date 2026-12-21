import type { ReactNode } from 'react';

// Peças dos esqueletos de carregamento das telas da obra (issue 129). O
// esqueleto usa as mesmas classes da tela de verdade (cabeçalho, subtítulo,
// cards), com blocos parados no lugar do texto. Um bloco dentro de um
// parágrafo ocupa a altura de uma linha daquele texto, então a tela chega sem
// empurrar nada. O esqueleto não sabe o nome da obra: o subtítulo vira um bloco
// do mesmo tamanho.

/** Bloco no lugar de uma palavra ou número, com a altura da linha do texto. */
export function Texto({ largura = 'media' }: { largura?: 'curta' | 'media' | 'longa' }) {
  return <span className={`esqueleto esqueleto--texto esqueleto--${largura}`} aria-hidden="true" />;
}

/** O subtítulo do cabeçalho, onde a tela mostra o nome da obra. */
export function SubDaObra({ classe = '' }: { classe?: string }) {
  return (
    <p className={`cabecalho-tela__sub ${classe}`.trim()} aria-hidden="true">
      <Texto />
    </p>
  );
}

/** Ícone do cabeçalho no mesmo lugar, sem ação enquanto a tela carrega. */
export function IconeParado({ children }: { children: ReactNode }) {
  return (
    <span className="botao-icone" aria-hidden="true">
      {children}
    </span>
  );
}
