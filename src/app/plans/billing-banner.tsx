import Link from 'next/link';
import { requireSession } from '@/auth/require-session';
import { returnNotice, planBand, type PlanBand, type GatewayReturn } from '@/domain/rules/plan-notices';
import { canChangePlan } from '@/domain/rules/plans';
import { dados } from '@/infra/data';
import { IconeAlerta, IconeOk, IconeRelogio } from '@/app/icons';
import { plans as T } from '@/i18n/pt-BR/plans';
import { ROTA_DO_PLANO } from './helpers';

// Faixa da cobrança no topo do Início da obra e o aviso de volta do Asaas
// (#79, designs das faixas e dos avisos).

const VOLTAS: ReadonlySet<string> = new Set<GatewayReturn>(['feito', 'sem-concluir', 'teste-pix']);

/** O `plano` da URL, se for uma volta conhecida. */
export function lerVolta(valor: string | undefined): GatewayReturn | null {
  return valor && VOLTAS.has(valor) ? (valor as GatewayReturn) : null;
}

async function carregar() {
  const sessao = await requireSession();
  return dados().forCompany(sessao, async (repos) => ({
    assinatura: await repos.subscription.forCompany(),
    cobranca: await repos.subscription.billing(),
    podeAssinar: canChangePlan(await repos.members.myRole()),
  }));
}

export async function FaixaDaCobranca() {
  const { assinatura, cobranca, podeAssinar } = await carregar();
  const faixa = planBand(assinatura, cobranca, podeAssinar, new Date());
  if (!faixa) return null;
  return <Faixa faixa={faixa} />;
}

export function Faixa({ faixa }: { faixa: PlanBand }) {
  const erro = faixa.type === 'atrasado';
  return (
    <div className={`faixa-do-plano${erro ? ' faixa-do-plano--erro' : ''}`} role={erro ? 'alert' : 'status'}>
      {erro ? <IconeAlerta /> : <IconeRelogio />}
      <div className="faixa-do-plano__texto">
        <p>{faixa.text}</p>
        {faixa.action === 'ver' && <Link href={ROTA_DO_PLANO}>{T.viewMyPlan}</Link>}
      </div>
      {faixa.action === 'pagar' && (
        <Link className="botao faixa-do-plano__botao" href={`${ROTA_DO_PLANO}/pagar`}>
          {T.payNow}
        </Link>
      )}
    </div>
  );
}

export async function AvisoDaVoltaDoAsaas({ volta }: { volta: GatewayReturn }) {
  const { assinatura, cobranca } = await carregar();
  const aviso = returnNotice(volta, assinatura, cobranca, new Date());
  const ok = aviso.tone === 'sucesso';
  return (
    <div className={`aviso aviso--${aviso.tone}`} role="status">
      {ok ? <IconeOk /> : <IconeAlerta />}
      <div className="aviso__corpo">
        <p>{aviso.text}</p>
        {aviso.tryAgain && (
          <Link className="link-forte" href={`${ROTA_DO_PLANO}/testar`}>
            {T.tryAgain}
          </Link>
        )}
      </div>
    </div>
  );
}
