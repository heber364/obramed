'use client';

import Link from 'next/link';
import { useSelectedLayoutSegments } from 'next/navigation';
import { IconeAvanco, IconeDiario, IconeDinheiro, IconeInicio, IconeMais } from '@/app/icones';
import { EsconderComTeclado } from './esconder-com-teclado';
import { telaDaObra, type TelaDaObra } from './tela-da-obra';

// Barra flutuante das telas da obra (página 16 do canvas): afastada das
// bordas, cantos de --raio-flutuante e o Lançar amarelo no centro, onde o
// polegar alcança com uma mão. Some com o teclado aberto.
//
// Ela mora no layout da obra (issue 128), e não em cada tela: o Next não
// desmonta o layout ao trocar de aba, então a barra fica parada e só o meio da
// tela troca. A aba marcada sai do endereço.

export type { TelaDaObra };

export function BarraDaObra({ obraId, soConsulta }: { obraId: string; soConsulta: boolean }) {
  const atual = telaDaObra(useSelectedLayoutSegments());
  if (!atual) return null;
  return <AbasDaObra obraId={obraId} atual={atual} soConsulta={soConsulta} />;
}

export function AbasDaObra({
  obraId,
  atual,
  soConsulta,
}: {
  obraId: string;
  atual: TelaDaObra;
  soConsulta: boolean;
}) {
  const atualSe = (tela: TelaDaObra) => (atual === tela ? 'page' : undefined);
  const mais = (
    <span className="barra-inferior__mais" aria-hidden="true">
      <IconeMais />
    </span>
  );
  return (
    <>
      <div className="barra-inferior__esmaecer" aria-hidden="true" />
      <nav className="barra-inferior" aria-label="Telas da obra">
        <Link href={`/obras/${obraId}`} aria-current={atualSe('inicio')}>
          <IconeInicio />
          Início
        </Link>
        <Link href={`/obras/${obraId}/financeiro`} aria-current={atualSe('financeiro')}>
          <IconeDinheiro />
          Financeiro
        </Link>
        {soConsulta ? (
          <span
            className="barra-inferior__lancar"
            aria-disabled="true"
            aria-label="Lançar despesa ou receita"
          >
            <span className="barra-inferior__vaga" aria-hidden="true" />
            {mais}
            <span className="barra-inferior__rotulo">Lançar</span>
          </span>
        ) : (
          <Link
            className="barra-inferior__lancar"
            href={`/obras/${obraId}/lancar`}
            aria-label="Lançar despesa ou receita"
          >
            <span className="barra-inferior__vaga" aria-hidden="true" />
            {mais}
            <span className="barra-inferior__rotulo">Lançar</span>
          </Link>
        )}
        <Link href={`/obras/${obraId}/diario`} aria-current={atualSe('diario')}>
          <IconeDiario />
          Diário
        </Link>
        <Link href={`/obras/${obraId}/avanco`} aria-current={atualSe('avanco')}>
          <IconeAvanco />
          Avanço
        </Link>
      </nav>
      <EsconderComTeclado />
    </>
  );
}
