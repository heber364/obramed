import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { SubDaObra } from '../project-skeleton';

// Mesmo cabeçalho do Diário (issue 129).

export default function CarregandoDiario() {
  return (
    <main aria-busy="true">
      <header className="cabecalho-tela">
        <h1>{T.title}</h1>
        <SubDaObra />
      </header>
      <div className="pilha">
        <p className="so-leitor" role="status">
          {T.loading}
        </p>
        <ol className="linha-tempo" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <li key={n} className="linha-tempo__item">
              <span className="linha-tempo__marcador" />
              <span className="linha-tempo__dia">
                <span className="esqueleto esqueleto--rotulo" />
                <span className="esqueleto esqueleto--linha" />
                <span className="esqueleto esqueleto--linha" />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
