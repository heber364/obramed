import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  dataNoTexto,
  fimDoTesteQueComecaAgora,
  pagueAte,
  precoNoTexto,
  textoDoTesteComPix,
} from '@/dominio/regras/avisos-do-plano';
import { comecarOTesteComPix } from '../../acoes';
import {
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  lerCiclo,
  ResumoDoTeste,
} from '../../telas-da-cobranca';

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
      <CabecalhoDaCobranca titulo="Teste o Pro com Pix" voltar={`/plano/testar/cartao?ciclo=${ciclo}`} />
      <form className="pilha" action={comecarOTesteComPix}>
        <input type="hidden" name="ciclo" value={ciclo} />
        <p>{textoDoTesteComPix(ciclo, fim)}</p>
        <ResumoDoTeste
          ciclo={ciclo}
          linhas={[
            ['Hoje', 'R$ 0,00'],
            ['Teste até', dataNoTexto(fim)],
            ['Primeiro Pix', `${precoNoTexto(ciclo)} em ${dataNoTexto(fim)}`],
            ['Pague até', dataNoTexto(pagueAte(fim))],
          ]}
        />
        <Link className="link-forte" href={`/plano/testar/cartao?ciclo=${ciclo}`}>
          Prefiro cartão
        </Link>
        <BarraDaCobranca>
          <button className="botao" type="submit">
            Começar o teste
          </button>
          <Link className="botao botao--secundario" href="/plano">
            Agora não
          </Link>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
