import type { Metadata } from 'next';
import Link from 'next/link';
import { LockIcon } from '@/app/icons';

// Project owner page (issue 15): public, read-only, with no bottom bar or menu.
// The same header and footer for the project, the invalid link and the wait.

export const metadata: Metadata = {
  title: 'OBRAMED',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function PublicPageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pagina-publica">
      <header className="pagina-publica__topo">
        <span className="marca">
          <span className="marca__quadrado" aria-hidden="true" />
          OBRAMED
        </span>
        <span className="pagina-publica__so-leitura">
          <LockIcon />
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
