// Public landing page (issues 78, 260 and 261), "V2 Placa" board, phone and desktop layouts. Server
// Components only: no script of our own, no third-party request. Text in
// src/i18n/pt-BR/landing.ts. Order of the sections: docs landing.md.
import Link from 'next/link';
import { landing } from '@/i18n/pt-BR/landing';
import { LandingHero } from './landing-hero';
import { LandingScreens } from './landing-screens';
import { LandingSite } from './landing-site';
import { LandingPlans } from './landing-plans';
import { LandingFaq } from './landing-faq';
import { LandingBrand } from './landing-brand';
import { landingFigures } from './landing-figures';
import './landing.css';

export function Landing() {
  const T = landing(landingFigures());
  return (
    <div className="landing">
      <span className="faixa-zebrada landing__zebra" aria-hidden="true" />
      <header className="landing__bar">
        <LandingBrand />
        <nav className="landing__nav" aria-label={T.nav.label}>
          <Link className="landing__nav-link" href="#como-funciona">
            {T.nav.how}
          </Link>
          <Link className="landing__nav-link" href="#planos">
            {T.nav.plans}
          </Link>
          <Link className="landing__enter" href="/entrar">
            {T.signIn}
          </Link>
          <Link className="botao landing__bar-cta" href="/cadastro">
            {T.startFree}
          </Link>
        </nav>
      </header>
      <main>
        <LandingHero T={T} />
        <LandingScreens T={T} />
        <LandingSite T={T} />
        <LandingPlans T={T} />
        <LandingFaq T={T} />
        <span className="faixa-zebrada landing__zebra" aria-hidden="true" />
        <section className="landing__call">
          <h2 className="landing__call-title">{T.finalCall.title}</h2>
          <Link className="botao landing__call-button" href="/cadastro">
            {T.startFree}
          </Link>
          <p className="landing__note">{T.freeNote}</p>
        </section>
      </main>
      <footer className="landing__footer">
        <LandingBrand />
        <ul className="landing__footer-links">
          <li>
            <Link href="/entrar">{T.signIn}</Link>
          </li>
          <li>
            <Link href="/cadastro">{T.createAccount}</Link>
          </li>
        </ul>
        <p className="landing__copyright">{T.footer.copyright}</p>
      </footer>
    </div>
  );
}
