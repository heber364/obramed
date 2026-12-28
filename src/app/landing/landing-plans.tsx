import Link from 'next/link';
import type { LandingText } from './landing-text';

function Items({ items }: { items: string[] }) {
  return (
    <ul className="landing__checks">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/** Plans: Grátis and Pro only. */
export function LandingPlans({ T }: { T: LandingText }) {
  const P = T.plans;
  return (
    <section className="landing__plans" id="planos">
      <h2 className="landing__title">{P.title}</h2>
      <article className="landing__plan">
        <div className="landing__plan-head landing__plan-head--between">
          <h3 className="landing__plan-name">{P.free.name}</h3>
          <p className="landing__price landing__price--small">{P.free.price}</p>
        </div>
        <Items items={P.free.items} />
        <Link className="botao botao--secundario" href="/cadastro">
          {T.startFree}
        </Link>
      </article>
      <article className="landing__plan landing__plan--pro">
        <div className="landing__plan-head">
          <h3 className="landing__plan-name">{P.pro.name}</h3>
          <span className="selo-pro">{P.pro.badge}</span>
        </div>
        <p className="landing__price">
          {P.pro.price} <span>{P.pro.priceNote}</span>
        </p>
        <Items items={P.pro.items} />
        <Link className="botao" href="/cadastro">
          {T.startTrial}
        </Link>
        <p className="landing__after-trial">{P.pro.afterTrial}</p>
        <p className="landing__ribbon">{P.pro.trial}</p>
      </article>
    </section>
  );
}
