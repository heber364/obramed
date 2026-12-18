import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Assinatura } from '@/dominio/entidades';
import { telaDoCancelar } from '@/dominio/regras/avisos-do-plano';
import { cancelarOPro } from '../acoes';
import {
  AvisoDeErro,
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  lerErro,
} from '../telas-da-cobranca';

const SITUACOES_QUE_CANCELAM = new Set<Assinatura['situacao']>(['teste', 'ativa', 'atrasada']);

// Cancelar o teste ou a assinatura do Pro (#79, design Pl-cancelar). O
// design mostra uma folha por cima de Meu plano; aqui é uma tela, para
// funcionar sem JavaScript e no voltar do celular.
export default async function PaginaCancelar({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { assinatura } = await carregarParaODono();
  if (assinatura.plano !== 'pro' || !SITUACOES_QUE_CANCELAM.has(assinatura.situacao)) redirect('/plano');
  const erro = lerErro((await searchParams).erro);
  const { noTeste, titulo, texto } = telaDoCancelar(assinatura, new Date());

  return (
    <main>
      <CabecalhoDaCobranca titulo={titulo} voltar="/plano" />
      <form className="pilha" action={cancelarOPro}>
        <AvisoDeErro erro={erro} />
        <p>{texto}</p>
        <BarraDaCobranca>
          <button className="botao botao--perigo" type="submit">
            {noTeste ? 'Cancelar o teste' : 'Cancelar assinatura'}
          </button>
          <Link className="botao botao--secundario" href="/plano">
            Manter o Pro
          </Link>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
