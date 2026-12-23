import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  dataNoTexto,
  fimDoTesteQueComecaAgora,
  pagueAte,
  precoNoTexto,
  textoDoTesteComPix,
} from '@/domain/rules/plan-notices';
import { plans } from '@/i18n/pt-BR/plans';
import { comecarOTesteComPix } from '../../actions';
import {
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  lerCiclo,
  ResumoDoTeste,
} from '../../billing-screens';

const T = plans.trial;

// Testar o Pro com Pix (#79, design Pl-teste-pix): começa já, sem cartão. No
// fim do teste aparece o Pix para continuar.
export default async function PaginaTesteComPix({
  searchParams,
}: {
  searchParams: Promise<{ ciclo?: string }>;
}) {
  const { assinatura } = await carregarParaODono();
  if (assinatura.testeAte !== null || assinatura.plano === 'pro') redirect('/plano/assinar');
  const ciclo = lerCiclo((await searchParams).ciclo);
  const fim = fimDoTesteQueComecaAgora(new Date());

  return (
    <main>
      <CabecalhoDaCobranca titulo={T.pixTitle} voltar={`/plano/testar/cartao?ciclo=${ciclo}`} />
      <form className="pilha" action={comecarOTesteComPix}>
        <input type="hidden" name="ciclo" value={ciclo} />
        <p>{textoDoTesteComPix(ciclo, fim)}</p>
        <ResumoDoTeste
          ciclo={ciclo}
          linhas={[
            [T.today, T.todayAmount],
            [T.trialUntil, dataNoTexto(fim)],
            [T.firstPix, T.priceOn(precoNoTexto(ciclo), dataNoTexto(fim))],
            [T.payUntil, dataNoTexto(pagueAte(fim))],
          ]}
        />
        <Link className="link-forte" href={`/plano/testar/cartao?ciclo=${ciclo}`}>
          {T.preferCard}
        </Link>
        <BarraDaCobranca>
          <button className="botao" type="submit">
            {T.start}
          </button>
          <Link className="botao botao--secundario" href="/plano">
            {plans.notNow}
          </Link>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
