import Link from 'next/link';
import { redirect } from 'next/navigation';
import { GatewayUnavailable, type GatewayCharge, type ChargePix } from '@/domain/billing';
import { dateInText, PIX, priceInText } from '@/domain/rules/plan-notices';
import { canOpenCheckout } from '@/domain/rules/billing';
import { gatewayDeCobranca } from '@/infra/billing';
import { IconeCadeado } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';
import { irParaOPagamento } from '../actions';
import {
  AvisoDeErro,
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  lerErro,
} from '../billing-screens';
import { CodigoPix } from './pix-code';

const T = plans.billing;

const EM_ABERTO = new Set<GatewayCharge['status']>(['pendente', 'atrasada']);

// Pagar agora (#79). Três casos:
// - Pix do mês em aberto: o QR code e o copia e cola, aqui no app;
// - cartão recusado: a fatura do Asaas, para pagar com outro cartão ou Pix;
// - fim do teste com Pix: a página de pagamento do Asaas (ele pede o CPF).
export default async function PaginaPagar({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { assinatura, cobranca } = await carregarParaODono();
  let erro = lerErro((await searchParams).erro);
  const gateway = gatewayDeCobranca();

  let pix: ChargePix | null = null;
  if (cobranca.pendingChargeId && gateway) {
    let fatura: string | null = null;
    try {
      const pendente = await gateway.findCharge(cobranca.pendingChargeId);
      if (pendente && !pendente.removed && EM_ABERTO.has(pendente.status)) {
        if (pendente.method === 'pix') pix = await gateway.chargePix(pendente.id);
        else fatura = pendente.invoiceUrl;
      }
    } catch (e) {
      if (!(e instanceof GatewayUnavailable)) throw e;
      erro = 'asaas';
    }
    if (fatura) redirect(fatura);
  }

  if (pix) {
    return (
      <main>
        <CabecalhoDaCobranca titulo={PIX.title} voltar="/plano" />
        <div className="pilha">
          <p>{PIX.text}</p>
          {/* O QR code vem do Asaas como PNG; o CSP já aceita imagem data:. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="pix__qr"
            src={`data:image/png;base64,${pix.qrCodePngBase64}`}
            alt={T.pixQrAlt}
            width={240}
            height={240}
          />
          {pix.expiresAt && <p className="texto-suave">{T.validUntil(dateInText(pix.expiresAt))}</p>}
          <CodigoPix codigo={pix.copyPaste} />
        </div>
      </main>
    );
  }

  if (!canOpenCheckout(assinatura, cobranca.paymentMethod, new Date())) {
    if (erro) {
      return (
        <main>
          <CabecalhoDaCobranca titulo={T.payTitle} voltar="/plano" />
          <div className="pilha">
            <AvisoDeErro erro={erro} />
            <Link className="botao botao--secundario" href="/plano/pagar">
              {plans.tryAgain}
            </Link>
          </div>
        </main>
      );
    }
    redirect('/plano');
  }

  const ciclo = cobranca.cycle ?? 'mensal';
  return (
    <main>
      <CabecalhoDaCobranca titulo={T.payTitle} voltar="/plano" />
      <form className="pilha" action={irParaOPagamento}>
        <input type="hidden" name="ciclo" value={ciclo} />
        <input type="hidden" name="comTeste" value="0" />
        <input type="hidden" name="tela" value="pagar" />
        <AvisoDeErro erro={erro} />
        <p>{T.payNotice(priceInText(ciclo))}</p>
        <BarraDaCobranca>
          <button className="botao" type="submit">
            <IconeCadeado />
            {T.continueToPayment}
          </button>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
