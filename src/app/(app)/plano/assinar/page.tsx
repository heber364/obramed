import { redirect } from 'next/navigation';
import { CHOICE } from '@/domain/rules/plan-notices';
import { canOpenCheckout } from '@/domain/rules/billing';
import { IconeCadeado } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';
import { irParaOPagamento } from '../actions';
import {
  AvisoDeErro,
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  EscolhaDoCiclo,
  lerErro,
} from '../billing-screens';

const T = plans.billing;

// Assinar o Pro sem teste, ou voltar a assinar (#79): anual ou mensal e a
// página de pagamento do Asaas (cartão ou Pix, cobrado hoje).
export default async function PaginaAssinar({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { assinatura, cobranca } = await carregarParaODono();
  if (!canOpenCheckout(assinatura, cobranca.paymentMethod, new Date())) redirect('/plano');
  const erro = lerErro((await searchParams).erro);

  return (
    <main>
      <CabecalhoDaCobranca titulo={CHOICE.title} voltar="/plano" />
      <form className="pilha" action={irParaOPagamento}>
        <input type="hidden" name="comTeste" value="0" />
        <AvisoDeErro erro={erro} />
        <EscolhaDoCiclo marcado={cobranca.cycle ?? 'anual'} />
        <p className="texto-suave">{T.subscribeNotice}</p>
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
