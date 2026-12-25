import Link from 'next/link';
import { NOT_OWNER_NOTICE, type MyPlan, type MyPlanStatus } from '@/domain/rules/my-plan';
import { SeloPro } from '@/app/plans/pro-badge';
import { plans } from '@/i18n/pt-BR/plans';
import { caminhoDaAcao } from '@/app/plans/helpers';

const T = plans.myPlan;

const COR_DA_ETIQUETA: Record<MyPlanStatus, string> = {
  gratis: '',
  teste: 'etiqueta--alerta',
  pro: 'etiqueta--sucesso',
  atrasado: 'etiqueta--erro',
  cancelado: '',
};

/** Corpo de Meu plano (#76): situação, uso e o botão da situação (só para o dono). */
export function CorpoDoMeuPlano({ plano }: { plano: MyPlan }) {
  const { button: botao } = plano;
  return (
    <div className="pilha">
      <section className="card meu-plano__topo" aria-label={T.status}>
        {plano.badge && (
          <div className="meu-plano__selos">
            <SeloPro />
            <span className={`etiqueta ${COR_DA_ETIQUETA[plano.status]}`}>{plano.badge}</span>
          </div>
        )}
        <p className="meu-plano__frase">{plano.sentence}</p>
      </section>

      <section className="card meu-plano__uso" aria-labelledby="uso-titulo">
        <h2 id="uso-titulo" className="card__rotulo">
          {T.usage}
        </h2>
        <dl>
          {plano.usage.map((linha) => (
            <div key={linha.label}>
              <dt>{linha.label}</dt>
              <dd>{linha.value}</dd>
            </div>
          ))}
        </dl>
        <span className="progresso progresso--fina" aria-hidden="true">
          <span className="progresso__barra" style={{ width: `${plano.usedSpacePercent}%` }} />
        </span>
      </section>

      <section className={`meu-plano__acao${botao?.danger ? ' meu-plano__acao--perigo' : ''}`}>
        {botao ? (
          <Link className="botao" href={caminhoDaAcao(botao.action)}>
            {botao.label}
          </Link>
        ) : (
          <p className="meu-plano__aviso">{NOT_OWNER_NOTICE}</p>
        )}
      </section>
    </div>
  );
}
