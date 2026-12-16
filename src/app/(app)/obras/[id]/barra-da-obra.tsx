import Link from 'next/link';
import { IconeDinheiro, IconeInicio } from '@/app/icones';

// Barra inferior das telas da obra. O Diário e o Avanço entram com as
// features 4 e 6.

export function BarraDaObra({ obraId, atual }: { obraId: string; atual: 'inicio' | 'dinheiro' }) {
  return (
    <nav className="barra-inferior" aria-label="Telas da obra">
      <Link href={`/obras/${obraId}`} aria-current={atual === 'inicio' ? 'page' : undefined}>
        <IconeInicio />
        Início
      </Link>
      <Link href={`/obras/${obraId}/dinheiro`} aria-current={atual === 'dinheiro' ? 'page' : undefined}>
        <IconeDinheiro />
        Dinheiro
      </Link>
    </nav>
  );
}
