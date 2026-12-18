import { redirect } from 'next/navigation';
import { ESCOLHA } from '@/dominio/regras/avisos-do-plano';
import {
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  EscolhaDoCiclo,
} from '../telas-da-cobranca';

// Testar o Pro por 14 dias (#79), passo 1: anual ou mensal. O formulário é um
// GET: a escolha só vai para a tela seguinte, nada muda ainda.
export default async function PaginaTestar() {
  const { assinatura } = await carregarParaODono();
  if (assinatura.testeAte !== null || assinatura.plano === 'pro') redirect('/plano/assinar');

  return (
    <main>
      <CabecalhoDaCobranca titulo={ESCOLHA.titulo} voltar="/plano" />
      <form className="pilha" action="/plano/testar/cartao" method="get">
        <EscolhaDoCiclo />
        <BarraDaCobranca>
          <button className="botao" type="submit">
            {ESCOLHA.botao}
          </button>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
