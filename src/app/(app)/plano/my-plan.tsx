import Link from 'next/link';
import { NOT_OWNER_NOTICE, type MyPlan, type MyPlanStatus } from '@/domain/rules/my-plan';
import { ProBadge } from '@/app/plans/pro-badge';
import { plans } from '@/i18n/pt-BR/plans';
import { actionPath } from '@/app/plans/helpers';

const T = plans.myPlan;

const LABEL_COLOR: Record<MyPlanStatus, string> = {
  gratis: '',
  teste: 'etiqueta--alerta',
  pro: 'etiqueta--sucesso',
  atrasado: 'etiqueta--erro',
  cancelado: '',
};

/** Body of My plan (issue 76): status, usage and the status button (owner only). */
export function MyPlanBody({ plan: plan }: { plan: MyPlan }) {
  const { button: button } = plan;
  return (
    <div className="pilha">
      <section className="card meu-plano__topo" aria-label={T.status}>
        {plan.badge && (
          <div className="meu-plano__selos">
            <ProBadge />
            <span className={`etiqueta ${LABEL_COLOR[plan.status]}`}>{plan.badge}</span>
          </div>
        )}
        <p className="meu-plano__frase">{plan.sentence}</p>
      </section>

      <section className="card meu-plano__uso" aria-labelledby="uso-titulo">
        <h2 id="uso-titulo" className="card__rotulo">
          {T.usage}
        </h2>
        <dl>
          {plan.usage.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        <span className="progresso progresso--fina" aria-hidden="true">
          <span className="progresso__barra" style={{ width: `${plan.usedSpacePercent}%` }} />
        </span>
      </section>

      <section className={`meu-plano__acao${button?.danger ? ' meu-plano__acao--perigo' : ''}`}>
        {button ? (
          <Link className="botao" href={actionPath(button.action)}>
            {button.label}
          </Link>
        ) : (
          <p className="meu-plano__aviso">{NOT_OWNER_NOTICE}</p>
        )}
      </section>
    </div>
  );
}
