// Public landing page (issue 78). Server Components only: no script of our own,
// no third-party request. Text in src/i18n/pt-BR/landing.ts.
import { landing } from '@/i18n/pt-BR/landing';
import { LandingHero } from './landing-hero';
import { LandingSections } from './landing-sections';
import { LandingPlans } from './landing-plans';
import { LandingFaq } from './landing-faq';
import { LandingBrand } from './landing-brand';
import { landingFigures } from './landing-figures';
import Link from 'next/link';
import './landing.css';

export function Landing() {
  const T = landing(landingFigures());
  return (
    <div className="landing">
      <header className="landing__bar landing__ink">
        <LandingBrand />
        <Link className="landing__enter" href="/entrar">
          {T.signIn}
        </Link>
      </header>
      <main>
        <LandingHero T={T} />
        <span className="faixa-zebrada" aria-hidden="true" />
        <LandingSections T={T} />
        <span className="faixa-zebrada" aria-hidden="true" />
        <LandingPlans T={T} />
        <LandingFaq T={T} />
        <section className="landing__section landing__call">
          <h2 className="landing__title landing__title--call">{T.finalCall.title}</h2>
          <p className="landing__call-text">{T.finalCall.text}</p>
          <Link className="botao landing__call-button" href="/cadastro">
            {T.startFree}
          </Link>
        </section>
      </main>
      <footer className="landing__footer landing__ink">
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
