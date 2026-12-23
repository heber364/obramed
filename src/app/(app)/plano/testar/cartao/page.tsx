import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  dataNoTexto,
  fimDoTesteQueComecaAgora,
  precoNoTexto,
  textoDoTesteComCartao,
} from '@/domain/rules/plan-notices';
import { IconeCadeado } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';
import { irParaOPagamento } from '../../actions';
import {
  AvisoDeErro,
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  lerCiclo,
  lerErro,
  ResumoDoTeste,
} from '../../billing-screens';

const T = plans.trial;

// Testar o Pro com cartão (#79, design Pl-teste-comecar): o cartão é
// cadastrado na página do Asaas e a primeira cobrança é no 14º dia.
export default async function PaginaTesteComCartao({
  searchParams,
}: {
  searchParams: Promise<{ ciclo?: string; erro?: string }>;
}) {
  const { assinatura } = await carregarParaODono();
  if (assinatura.testeAte !== null || assinatura.plano === 'pro') redirect('/plano/assinar');
  const busca = await searchParams;
  const ciclo = lerCiclo(busca.ciclo);
  const erro = lerErro(busca.erro);
  const fim = fimDoTesteQueComecaAgora(new Date());

  return (
    <main>
      <CabecalhoDaCobranca titulo={T.cardTitle} voltar="/plano/testar" />
      <form className="pilha" action={irParaOPagamento}>
        <input type="hidden" name="ciclo" value={ciclo} />
        <input type="hidden" name="comTeste" value="1" />
        <AvisoDeErro erro={erro} />
        <p>{textoDoTesteComCartao(ciclo, fim)}</p>
        <ResumoDoTeste
          ciclo={ciclo}
          linhas={[
            [T.today, T.todayAmount],
            [T.trialUntil, dataNoTexto(fim)],
            [T.firstCharge, T.priceOn(precoNoTexto(ciclo), dataNoTexto(fim))],
          ]}
        />
        <Link className="link-forte" href={`/plano/testar/pix?ciclo=${ciclo}`}>
          {T.preferPix}
        </Link>
        <BarraDaCobranca>
          <button className="botao" type="submit">
            <IconeCadeado />
            {plans.billing.continueToPayment}
          </button>
          <Link className="botao botao--secundario" href="/plano">
            {plans.notNow}
          </Link>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
