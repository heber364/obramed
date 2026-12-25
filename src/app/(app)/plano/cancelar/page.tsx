import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Subscription } from '@/domain/entities';
import { cancelScreen } from '@/domain/rules/plan-notices';
import { plans } from '@/i18n/pt-BR/plans';
import { cancelarOPro } from '../actions';
import {
  AvisoDeErro,
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  lerErro,
} from '../billing-screens';

const T = plans.billing;

const SITUACOES_QUE_CANCELAM = new Set<Subscription['status']>(['teste', 'ativa', 'atrasada']);

// Cancelar o teste ou a assinatura do Pro (#79, design Pl-cancelar). O
// design mostra uma folha por cima de Meu plano; aqui é uma tela, para
// funcionar sem JavaScript e no voltar do celular.
export default async function PaginaCancelar({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { assinatura } = await carregarParaODono();
  if (assinatura.plan !== 'pro' || !SITUACOES_QUE_CANCELAM.has(assinatura.status)) redirect('/plano');
  const erro = lerErro((await searchParams).erro);
  const { onTrial: noTeste, title: titulo, text: texto } = cancelScreen(assinatura, new Date());

  return (
    <main>
      <CabecalhoDaCobranca titulo={titulo} voltar="/plano" />
      <form className="pilha" action={cancelarOPro}>
        <AvisoDeErro erro={erro} />
        <p>{texto}</p>
        <BarraDaCobranca>
          <button className="botao botao--perigo" type="submit">
            {noTeste ? T.cancelTrial : T.cancelSubscription}
          </button>
          <Link className="botao botao--secundario" href="/plano">
            {T.keepPro}
          </Link>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
