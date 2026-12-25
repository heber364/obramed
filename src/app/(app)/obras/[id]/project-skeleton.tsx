import type { ReactNode } from 'react';

// Pieces of the loading skeletons of the project screens (issue 129). The
// skeleton uses the same classes as the real screen (header, subtitle,
// cards), with still blocks in place of the text. A block inside a
// paragraph takes the height of one line of that text, so the screen arrives without
// pushing anything. The skeleton does not know the project name: the subtitle becomes a block
// of the same size.

/** Block in place of a word or number, with the text line height. */
export function Text({ width = 'media' }: { width?: 'curta' | 'media' | 'longa' }) {
  return <span className={`esqueleto esqueleto--texto esqueleto--${width}`} aria-hidden="true" />;
}

/** The header subtitle, where the screen shows the project name. */
export function ProjectSubtitle({ className = '' }: { className?: string }) {
  return (
    <p className={`cabecalho-tela__sub ${className}`.trim()} aria-hidden="true">
      <Text />
    </p>
  );
}

/** Header icon in the same place, without action while the screen loads. */
export function StoppedIcon({ children }: { children: ReactNode }) {
  return (
    <span className="botao-icone" aria-hidden="true">
      {children}
    </span>
  );
}
