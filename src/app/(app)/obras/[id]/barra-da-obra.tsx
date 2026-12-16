import Link from 'next/link';
import { IconeAvanco, IconeDinheiro, IconeInicio } from '@/app/icones';

// Barra inferior das telas da obra. O Diário entra com a feature 4.

export type TelaDaObra = 'inicio' | 'dinheiro' | 'avanco';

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
      <Link href={`/obras/${obraId}/avanco`} aria-current={atualSe('avanco')}>
        <IconeAvanco />
        Avanço
      </Link>
    </nav>
  );
}
