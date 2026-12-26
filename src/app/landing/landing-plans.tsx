import Link from 'next/link';
import { CheckIcon, StarIcon } from '../icons';
import type { LandingText } from './landing-text';

function Items({ items }: { items: string[] }) {
  return (
    <ul className="landing__checks">
      {items.map((item) => (
        <li key={item}>
          <CheckIcon />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Plans (Grátis and Pro only) and the trial strip. */
export function LandingPlans({ T }: { T: LandingText }) {
  const P = T.plans;
  return (
    <>
      <section className="landing__section" id="planos">
        <div className="landing__heading">
          <h2 className="landing__eyebrow">{P.eyebrow}</h2>
          <p className="landing__title" aria-hidden="true">
            {P.title}
          </p>
        </div>
        <div className="landing__plans">
          <article className="card landing__plan">
            <h3>{P.free.name}</h3>
            <p className="landing__price">{P.free.price}</p>
            <p className="landing__price-note">{P.free.priceNote}</p>
            <p className="landing__who">{P.free.who}</p>
            <Items items={P.free.items} />
            <Link className="botao botao--secundario landing__plan-button" href="/cadastro">
              {T.startFree}
            </Link>
          </article>
          <article className="card landing__plan landing__plan--pro">
            <div className="landing__plan-head">
              <h3>{P.pro.name}</h3>
              <span className="selo-pro">{T.features.proBadge}</span>
            </div>
            <p className="landing__price">
              {P.pro.price}
              <span>{P.pro.perMonth}</span>
            </p>
            <p className="landing__price-note">{P.pro.priceNote}</p>
            <p className="landing__who">{P.pro.who}</p>
            <Items items={P.pro.items} />
            <p>
              <span className="landing__tag">{P.pro.trialTag}</span>
            </p>
            <Link className="botao landing__plan-button" href="/cadastro">
              {T.startTrial}
            </Link>
          </article>
        </div>
        <div className="landing__plans-note">
          <p>{P.note}</p>
          <div className="landing__pay" aria-hidden="true">
            {P.payments.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="landing__section landing__ink landing__trial">
        <div className="landing__trial-box">
          <h2 className="landing__title landing__title--trial">
            {T.trial.title} <span className="selo-pro landing__selo-on-ink">{T.trial.badge}</span>
          </h2>
          <p>{T.trial.text}</p>
          <Link className="botao landing__trial-button" href="/cadastro">
            <StarIcon />
            {T.startTrial}
          </Link>
        </div>
      </section>
    </>
  );
}
