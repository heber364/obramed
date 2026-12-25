import Link from 'next/link';
import { CloseIcon, CheckIcon } from '@/app/icons';
import { STEPS, type Step, type FirstSteps } from '@/domain/rules/first-steps';
import { closeFirstSteps } from './actions';
import { firstSteps as T } from '@/i18n/pt-BR/first-steps';

/**
 * "First steps" card (issue 77, boards P-boas-vindas, P-inicio, P-concluido).
 * With no projectId (welcome), it cannot be closed. Closing is a form with a
 * Server Action: it works without JavaScript.
 */
export function FirstStepsList({
  steps: steps,
  routes: routes,
  projectId: obraId,
}: {
  steps: FirstSteps;
  routes: Record<Step, string>;
  projectId?: string;
}) {
  const close = (label: 'icone' | 'botao') =>
    obraId && (
      <form action={closeFirstSteps}>
        <input type="hidden" name="obraId" value={obraId} />
        {label === 'icone' ? (
          <button type="submit" className="botao-icone" aria-label={T.close}>
            <CloseIcon />
          </button>
        ) : (
          <button type="submit" className="botao botao--secundario">
            {T.close}
          </button>
        )}
      </form>
    );

  if (steps.next === null) {
    return (
      <section className="card primeiros-passos primeiros-passos--pronto" aria-labelledby="passos-titulo">
        <div className="primeiros-passos__topo">
          <span className="primeiros-passos__marca primeiros-passos__marca--feito" aria-hidden="true">
            <CheckIcon />
          </span>
          <h2 id="passos-titulo" className="primeiros-passos__titulo">
            {T.title}
          </h2>
        </div>
        <p>{T.allDone}</p>
        {close('botao')}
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
        {close('icone')}
      </div>
      <span
        className="progresso"
        role="progressbar"
        aria-valuenow={steps.count}
        aria-valuemin={0}
        aria-valuemax={STEPS.length}
        aria-label={T.progress(steps.count, STEPS.length)}
      >
        <span className="progresso__barra" style={{ width: `${(steps.count / STEPS.length) * 100}%` }} />
      </span>
      <ol className="primeiros-passos__lista">
        {STEPS.map((step, i) => {
          const done = steps.done[step];
          const next = steps.next === step;
          const { text: text, button: button } = T.steps[step];
          return (
            <li
              key={step}
              className={`primeiros-passos__passo${next ? ' primeiros-passos__passo--proximo' : ''}`}
            >
              <span
                className={`primeiros-passos__marca${done ? ' primeiros-passos__marca--feito' : ''}`}
                aria-hidden="true"
              >
                {done ? <CheckIcon /> : i + 1}
              </span>
              {done ? (
                <span className="primeiros-passos__texto">
                  <s>{text}</s> <span className="so-leitor">{T.stepDone}</span>
                </span>
              ) : (
                <>
                  <span className="primeiros-passos__texto">{text}</span>
                  <Link
                    className={`botao primeiros-passos__botao${next ? '' : ' botao--secundario'}`}
                    href={routes[step]}
                  >
                    {button}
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
