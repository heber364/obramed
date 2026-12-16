import Link from 'next/link';
import { IconeAvanco, IconeDiario, IconeDinheiro, IconeInicio } from '@/app/icones';

// Barra inferior das telas da obra.

export type TelaDaObra = 'inicio' | 'dinheiro' | 'diario' | 'avanco';

export function BarraDaObra({ obraId, atual }: { obraId: string; atual: TelaDaObra }) {
  const atualSe = (tela: TelaDaObra) => (atual === tela ? 'page' : undefined);
  return (
    <nav className="barra-inferior" aria-label="Telas da obra">
      <Link href={`/obras/${obraId}`} aria-current={atualSe('inicio')}>
        <IconeInicio />
        Início
      </Link>
      <Link href={`/obras/${obraId}/dinheiro`} aria-current={atualSe('dinheiro')}>
        <IconeDinheiro />
        Dinheiro
      </Link>
      <Link href={`/obras/${obraId}/diario`} aria-current={atualSe('diario')}>
        <IconeDiario />
        Diário
      </Link>
      <Link href={`/obras/${obraId}/avanco`} aria-current={atualSe('avanco')}>
        <IconeAvanco />
        Avanço
      </Link>
    </nav>
  );
}
