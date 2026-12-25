import Link from 'next/link';
import { requireSession } from '@/auth/require-session';
import { returnNotice, planBand, type PlanBand, type GatewayReturn } from '@/domain/rules/plan-notices';
import { canChangePlan } from '@/domain/rules/plans';
import { data } from '@/infra/data';
import { AlertIcon, CheckIcon, ClockIcon } from '@/app/icons';
import { plans as T } from '@/i18n/pt-BR/plans';
import { PLAN_ROUTE } from './helpers';

// Billing strip at the top of the project Home and the Asaas return notice
// (issue 79, designs of the strips and notices).

const RETURNS: ReadonlySet<string> = new Set<GatewayReturn>(['feito', 'sem-concluir', 'teste-pix']);

/** The URL `plano` value, if it is a known return. */
export function readReturn(amount: string | undefined): GatewayReturn | null {
  return amount && RETURNS.has(amount) ? (amount as GatewayReturn) : null;
}

async function load() {
  const session = await requireSession();
  return data().forCompany(session, async (repos) => ({
    assinatura: await repos.subscription.forCompany(),
    cobranca: await repos.subscription.billing(),
    podeAssinar: canChangePlan(await repos.members.myRole()),
  }));
}

export async function BillingBanner() {
  const { assinatura, cobranca, podeAssinar } = await load();
  const banner = planBand(assinatura, cobranca, podeAssinar, new Date());
  if (!banner) return null;
  return <Banner banner={banner} />;
}

export function Banner({ banner: banner }: { banner: PlanBand }) {
  const error = banner.type === 'atrasado';
  return (
    <div
      className={`faixa-do-plano${error ? ' faixa-do-plano--erro' : ''}`}
      role={error ? 'alert' : 'status'}
    >
      {error ? <AlertIcon /> : <ClockIcon />}
      <div className="faixa-do-plano__texto">
        <p>{banner.text}</p>
        {banner.action === 'ver' && <Link href={PLAN_ROUTE}>{T.viewMyPlan}</Link>}
      </div>
      {banner.action === 'pagar' && (
        <Link className="botao faixa-do-plano__botao" href={`${PLAN_ROUTE}/pagar`}>
          {T.payNow}
        </Link>
      )}
    </div>
  );
}

export async function AsaasReturnNotice({ back: back }: { back: GatewayReturn }) {
  const { assinatura, cobranca } = await load();
  const notice = returnNotice(back, assinatura, cobranca, new Date());
  const ok = notice.tone === 'sucesso';
  return (
    <div className={`aviso aviso--${notice.tone}`} role="status">
      {ok ? <CheckIcon /> : <AlertIcon />}
      <div className="aviso__corpo">
        <p>{notice.text}</p>
        {notice.tryAgain && (
          <Link className="link-forte" href={`${PLAN_ROUTE}/testar`}>
            {T.tryAgain}
          </Link>
        )}
      </div>
    </div>
  );
}
