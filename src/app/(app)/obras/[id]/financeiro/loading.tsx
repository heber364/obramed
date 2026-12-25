import { IconeAvancar, IconeOk, IconeRelatorio, IconeVoltar } from '@/app/icons';
import { money } from '@/i18n/pt-BR/money';
import { CHIPS } from './chips';
import { StoppedIcon, ProjectSubtitle, Text } from '../project-skeleton';

// Same header, month selector, totals and chips as Financeiro (issue 129).

export default function LoadingFinance() {
  return (
    <main aria-busy="true">
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{money.list.title}</h1>
          <ProjectSubtitle className="cabecalho-tela__titulo-curto" />
        </div>
        <StoppedIcon>
          <IconeRelatorio />
        </StoppedIcon>
      </header>
      <div className="pilha">
        <p className="so-leitor" role="status">
          {money.list.loading}
        </p>
        <div className="seletor-mes" aria-hidden="true">
          <span className="seletor-mes__seta">
            <IconeVoltar />
          </span>
          <p className="seletor-mes__nome">
            <Text width="curta" />
          </p>
          <span className="seletor-mes__seta" aria-disabled="true">
            <IconeAvancar />
          </span>
        </div>
        <div className="totais-mes" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`totais-mes__item${n === 3 ? ' totais-mes__item--saldo' : ''}`}>
              <p className="card__rotulo">
                <Text width="curta" />
              </p>
              <p className="totais-mes__numero">
                <Text />
              </p>
            </div>
          ))}
        </div>
        <div className="chips" aria-hidden="true">
          <span className="chips__chip" aria-current="true">
            <IconeOk />
            {money.list.all}
          </span>
          {CHIPS.map((c) => (
            <span key={c.label} className="chips__chip">
              {c.label}
            </span>
          ))}
        </div>
        <ul className="lista lista--colada" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((n) => (
            <li key={n} className="lancamento">
              <span className="esqueleto esqueleto--linha" />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
