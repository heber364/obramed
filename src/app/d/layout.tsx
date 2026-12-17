import type { Metadata } from 'next';
import Link from 'next/link';
import { IconeCadeado } from '@/app/icones';

// Página do dono da obra (#15): pública, só leitura, sem barra inferior nem
// menu. O mesmo topo e rodapé para a obra, o link inválido e a espera.

export const metadata: Metadata = {
  title: 'OBRAMED',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function LayoutDaPaginaPublica({ children }: { children: React.ReactNode }) {
  return (
    <div className="pagina-publica">
      <header className="pagina-publica__topo">
        <span className="marca">
          <span className="marca__quadrado" aria-hidden="true" />
          OBRAMED
        </span>
        <span className="pagina-publica__so-leitura">
          <IconeCadeado />
          Só leitura
        </span>
      </header>
      {children}
      <footer className="pagina-publica__rodape">
        <p>
          Esta página é só para leitura. Quem tem o link consegue ver. Se ele chegou por engano, avise quem
          mandou.
        </p>
        <p className="pagina-publica__convite">
          <span>Feito com OBRAMED</span>
          <Link href="/" rel="noopener" prefetch={false}>
            Você também constrói?
          </Link>
        </p>
      </footer>
    </div>
  );
}
