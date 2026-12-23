import Link from 'next/link';
import { IconeFechar, IconeOk } from '@/app/icons';
import { PASSOS, type Passo, type PrimeirosPassos } from '@/domain/rules/first-steps';
import { fecharPrimeirosPassos } from './actions';
import { firstSteps as T } from '@/i18n/pt-BR/first-steps';

/**
 * Cartão "Primeiros passos" (#77, boards P-boas-vindas, P-inicio, P-concluido).
 * Sem obraId (boas-vindas), não tem como fechar. Fechar é um formulário com
 * Server Action: funciona sem JavaScript.
 */
export function ListaDePrimeirosPassos({
  passos,
  rotas,
  obraId,
}: {
  passos: PrimeirosPassos;
  rotas: Record<Passo, string>;
  obraId?: string;
}) {
  const fechar = (rotulo: 'icone' | 'botao') =>
    obraId && (
      <form action={fecharPrimeirosPassos}>
        <input type="hidden" name="obraId" value={obraId} />
        {rotulo === 'icone' ? (
          <button type="submit" className="botao-icone" aria-label={T.close}>
            <IconeFechar />
          </button>
        ) : (
          <button type="submit" className="botao botao--secundario">
            {T.close}
          </button>
        )}
      </form>
    );

  if (passos.proximo === null) {
    return (
      <section className="card primeiros-passos primeiros-passos--pronto" aria-labelledby="passos-titulo">
        <div className="primeiros-passos__topo">
          <span className="primeiros-passos__marca primeiros-passos__marca--feito" aria-hidden="true">
            <IconeOk />
          </span>
          <h2 id="passos-titulo" className="primeiros-passos__titulo">
            {T.title}
          </h2>
        </div>
        <p>{T.allDone}</p>
        {fechar('botao')}
      </section>
    );
  }

  return (
    <section className="card primeiros-passos" aria-labelledby="passos-titulo">
      <div className="primeiros-passos__topo">
        <div>
          <h2 id="passos-titulo" className="primeiros-passos__titulo">
            {T.title}
          </h2>
          <p className="primeiros-passos__sub">{T.subtitle}</p>
        </div>
        {fechar('icone')}
      </div>
      <span
        className="progresso"
        role="progressbar"
        aria-valuenow={passos.quantos}
        aria-valuemin={0}
        aria-valuemax={PASSOS.length}
        aria-label={T.progress(passos.quantos, PASSOS.length)}
      >
        <span className="progresso__barra" style={{ width: `${(passos.quantos / PASSOS.length) * 100}%` }} />
      </span>
      <ol className="primeiros-passos__lista">
        {PASSOS.map((passo, i) => {
          const feito = passos.feitos[passo];
          const proximo = passos.proximo === passo;
          const { text: texto, button: botao } = T.steps[passo];
          return (
            <li
              key={passo}
              className={`primeiros-passos__passo${proximo ? ' primeiros-passos__passo--proximo' : ''}`}
            >
              <span
                className={`primeiros-passos__marca${feito ? ' primeiros-passos__marca--feito' : ''}`}
                aria-hidden="true"
              >
                {feito ? <IconeOk /> : i + 1}
              </span>
              {feito ? (
                <span className="primeiros-passos__texto">
                  <s>{texto}</s> <span className="so-leitor">{T.stepDone}</span>
                </span>
              ) : (
                <>
                  <span className="primeiros-passos__texto">{texto}</span>
                  <Link
                    className={`botao primeiros-passos__botao${proximo ? '' : ' botao--secundario'}`}
                    href={rotas[passo]}
                  >
                    {botao}
                  </Link>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
