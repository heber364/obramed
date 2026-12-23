import { IconeAjustes, IconeCompartilhar } from '@/app/icons';
import { projects } from '@/i18n/pt-BR/projects';
import { IconeParado, SubDaObra, Texto } from './project-skeleton';

const T = projects.loading;
const home = projects.home;

// Mesmo cabeçalho e mesmos cards do Início da obra (issue 129).

export default function CarregandoObra() {
  return (
    <main aria-busy="true">
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1 className="cabecalho-tela__titulo-curto">
            <span className="so-leitor">{T.heading}</span>
            <Texto largura="longa" />
          </h1>
          <SubDaObra />
        </div>
        <IconeParado>
          <IconeCompartilhar />
        </IconeParado>
        <IconeParado>
          <IconeAjustes />
        </IconeParado>
      </header>
      <div className="pilha">
        <p className="so-leitor" role="status">
          {T.status}
        </p>
        {[home.progress, home.totalSpent, home.balance].map((nome) => (
          <div key={nome} className="card card--esqueleto" aria-hidden="true">
            <p className="card__rotulo">
              <Texto largura="curta" />
            </p>
            <p className="card__numero">
              <Texto />
            </p>
            <p className="card__legenda">
              <Texto largura="longa" />
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
