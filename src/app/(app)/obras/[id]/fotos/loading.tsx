import { IconeVoltar } from '@/app/icons';
import { photos as T } from '@/i18n/pt-BR/photos';
import { StoppedIcon, ProjectSubtitle } from '../project-skeleton';

// Same header as Fotos (issue 129).

export default function LoadingPhotos() {
  return (
    <main aria-busy="true">
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <StoppedIcon>
          <IconeVoltar />
        </StoppedIcon>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <ProjectSubtitle />
        </div>
      </header>
      <div className="pilha">
        <p className="so-leitor" role="status">
          {T.loading}
        </p>
        <span className="esqueleto esqueleto--rotulo" aria-hidden="true" />
        <ul className="fotos-grade" aria-hidden="true">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <li key={n}>
              <span className="foto-miniatura esqueleto" />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
