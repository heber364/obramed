import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  dataNoTexto,
  fimDoTesteQueComecaAgora,
  precoNoTexto,
  textoDoTesteComCartao,
} from '@/dominio/regras/avisos-do-plano';
import { IconeCadeado } from '@/app/icones';
import { irParaOPagamento } from '../../acoes';
import {
  AvisoDeErro,
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  lerCiclo,
  lerErro,
  ResumoDoTeste,
} from '../../telas-da-cobranca';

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
      <CabecalhoDaCobranca titulo="Teste o Pro por 14 dias" voltar="/plano/testar" />
      <form className="pilha" action={irParaOPagamento}>
        <input type="hidden" name="ciclo" value={ciclo} />
        <input type="hidden" name="comTeste" value="1" />
        <AvisoDeErro erro={erro} />
        <p>{textoDoTesteComCartao(ciclo, fim)}</p>
        <ResumoDoTeste
          ciclo={ciclo}
          linhas={[
            ['Hoje', 'R$ 0,00'],
            ['Teste até', dataNoTexto(fim)],
            ['Primeira cobrança', `${precoNoTexto(ciclo)} em ${dataNoTexto(fim)}`],
          ]}
        />
        <Link className="link-forte" href={`/plano/testar/pix?ciclo=${ciclo}`}>
          Prefiro pagar por Pix
        </Link>
        <BarraDaCobranca>
          <button className="botao" type="submit">
            <IconeCadeado />
            Continuar para o pagamento
          </button>
          <Link className="botao botao--secundario" href="/plano">
            Agora não
          </Link>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
