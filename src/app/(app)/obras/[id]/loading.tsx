import { IconeAjustes, IconeCompartilhar } from '@/app/icons';
import { projects } from '@/i18n/pt-BR/projects';
import { StoppedIcon, ProjectSubtitle, Text } from './project-skeleton';

const T = projects.loading;
const homeTexts = projects.home;

// Same header and same cards as the project Home (issue 129).

export default function LoadingProject() {
  return (
    <main aria-busy="true">
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1 className="cabecalho-tela__titulo-curto">
            <span className="so-leitor">{T.heading}</span>
            <Text width="longa" />
          </h1>
          <ProjectSubtitle />
        </div>
        <StoppedIcon>
          <IconeCompartilhar />
        </StoppedIcon>
        <StoppedIcon>
          <IconeAjustes />
        </StoppedIcon>
      </header>
      <div className="pilha">
        <p className="so-leitor" role="status">
          {T.status}
        </p>
        {[homeTexts.progress, homeTexts.totalSpent, homeTexts.balance].map((name) => (
          <div key={name} className="card card--esqueleto" aria-hidden="true">
            <p className="card__rotulo">
              <Text width="curta" />
            </p>
            <p className="card__numero">
              <Text />
            </p>
            <p className="card__legenda">
              <Text width="longa" />
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
