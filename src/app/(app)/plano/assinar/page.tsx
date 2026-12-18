import { redirect } from 'next/navigation';
import { ESCOLHA } from '@/dominio/regras/avisos-do-plano';
import { podeAbrirCheckout } from '@/dominio/regras/cobranca';
import { IconeCadeado } from '@/app/icones';
import { irParaOPagamento } from '../acoes';
import {
  AvisoDeErro,
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  EscolhaDoCiclo,
  lerErro,
} from '../telas-da-cobranca';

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
        <p className="texto-suave">
          Você paga na página segura do Asaas, nosso parceiro de pagamento, com cartão ou Pix.
        </p>
        <BarraDaCobranca>
          <button className="botao" type="submit">
            <IconeCadeado />
            Continuar para o pagamento
          </button>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
