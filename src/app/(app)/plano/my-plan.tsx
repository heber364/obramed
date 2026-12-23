import Link from 'next/link';
import { AVISO_PARA_QUEM_NAO_E_DONO, type MeuPlano, type SituacaoDoMeuPlano } from '@/domain/rules/my-plan';
import { SeloPro } from '@/app/plans/pro-badge';
import { plans } from '@/i18n/pt-BR/plans';
import { caminhoDaAcao } from '@/app/plans/helpers';

const T = plans.myPlan;

const COR_DA_ETIQUETA: Record<SituacaoDoMeuPlano, string> = {
  gratis: '',
  teste: 'etiqueta--alerta',
  pro: 'etiqueta--sucesso',
  atrasado: 'etiqueta--erro',
  cancelado: '',
};

/** Corpo de Meu plano (#76): situação, uso e o botão da situação (só para o dono). */
export function CorpoDoMeuPlano({ plano }: { plano: MeuPlano }) {
  const { botao } = plano;
  return (
    <div className="pilha">
      <section className="card meu-plano__topo" aria-label={T.status}>
        {plano.etiqueta && (
          <div className="meu-plano__selos">
            <SeloPro />
            <span className={`etiqueta ${COR_DA_ETIQUETA[plano.situacao]}`}>{plano.etiqueta}</span>
          </div>
        )}
        <p className="meu-plano__frase">{plano.frase}</p>
      </section>

      <section className="card meu-plano__uso" aria-labelledby="uso-titulo">
        <h2 id="uso-titulo" className="card__rotulo">
          {T.usage}
        </h2>
        <dl>
          {plano.uso.map((linha) => (
            <div key={linha.rotulo}>
              <dt>{linha.rotulo}</dt>
              <dd>{linha.valor}</dd>
            </div>
          ))}
        </dl>
        <span className="progresso progresso--fina" aria-hidden="true">
          <span className="progresso__barra" style={{ width: `${plano.espacoUsadoPorcento}%` }} />
        </span>
      </section>

      <section className={`meu-plano__acao${botao?.perigo ? ' meu-plano__acao--perigo' : ''}`}>
        {botao ? (
          <Link className="botao" href={caminhoDaAcao(botao.acao)}>
            {botao.rotulo}
          </Link>
        ) : (
          <p className="meu-plano__aviso">{AVISO_PARA_QUEM_NAO_E_DONO}</p>
        )}
      </section>
    </div>
  );
}
