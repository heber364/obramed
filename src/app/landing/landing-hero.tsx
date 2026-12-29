import Link from 'next/link';
import appHome from './screens/app-home.webp';
import { LandingPhone } from './landing-phone';
import type { LandingText } from './landing-text';

/**
 * Dark opening, like a site sign: the promise in two lines, the main button and the
 * Home screen of the app in an open yellow frame. The crop is made in CSS.
 */
export function LandingHero({ T }: { T: LandingText }) {
  return (
    <section className="landing__hero">
      <div className="landing__hero-text">
        <p className="landing__tag">{T.hero.tag}</p>
        <h1 className="landing__h1">
          {T.hero.title}
          <span className="landing__h1-accent">{T.hero.titleAccent}</span>
        </h1>
        <p className="landing__lead">{T.hero.text}</p>
        <div className="landing__action">
          <Link className="botao" href="/cadastro">
            {T.startFree}
          </Link>
          <p className="landing__note">{T.freeNote}</p>
        </div>
      </div>
      <div className="landing__stage">
        <LandingPhone src={appHome} alt={T.hero.alt} priority />
      </div>
    </section>
  );
}
