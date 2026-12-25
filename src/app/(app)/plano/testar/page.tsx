import { redirect } from 'next/navigation';
import { CHOICE } from '@/domain/rules/plan-notices';
import { BarraDaCobranca, CabecalhoDaCobranca, carregarParaODono, EscolhaDoCiclo } from '../billing-screens';

// Testar o Pro por 14 dias (#79), passo 1: anual ou mensal. O formulário é um
// GET: a escolha só vai para a tela seguinte, nada muda ainda.
export default async function PaginaTestar() {
  const { assinatura } = await carregarParaODono();
  if (assinatura.trialEndsAt !== null || assinatura.plan === 'pro') redirect('/plano/assinar');

  return (
    <main>
      <CabecalhoDaCobranca titulo={CHOICE.title} voltar="/plano" />
      <form className="pilha" action="/plano/testar/cartao" method="get">
        <EscolhaDoCiclo />
        <BarraDaCobranca>
          <button className="botao" type="submit">
            {CHOICE.button}
          </button>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
