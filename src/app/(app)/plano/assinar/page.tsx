import { redirect } from 'next/navigation';
import { ESCOLHA } from '@/domain/rules/plan-notices';
import { podeAbrirCheckout } from '@/domain/rules/billing';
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
  if (!podeAbrirCheckout(assinatura, cobranca.formaDePagamento, new Date())) redirect('/plano');
  const erro = lerErro((await searchParams).erro);

  return (
    <main>
      <CabecalhoDaCobranca titulo={ESCOLHA.titulo} voltar="/plano" />
      <form className="pilha" action={irParaOPagamento}>
        <input type="hidden" name="comTeste" value="0" />
        <AvisoDeErro erro={erro} />
        <EscolhaDoCiclo marcado={cobranca.ciclo ?? 'anual'} />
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
