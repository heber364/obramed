import Link from 'next/link';
import { IconeAvanco, IconeDiario, IconeDinheiro, IconeInicio, IconeMais } from '@/app/icones';
import { obraEstaSoConsulta } from '@/app/planos/so-consulta';
import { EsconderComTeclado } from './esconder-com-teclado';

// Barra flutuante das telas da obra (página 16 do canvas): afastada das
// bordas, cantos de --raio-flutuante e o Lançar amarelo no centro, onde o
// polegar alcança com uma mão. Some com o teclado aberto.

export type TelaDaObra = 'inicio' | 'financeiro' | 'diario' | 'avanco';

export async function BarraDaObra({ obraId, atual }: { obraId: string; atual: TelaDaObra }) {
  const soConsulta = await obraEstaSoConsulta(obraId);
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
