import type { LandingText } from './landing-text';

/** "Feita para o canteiro": dark block with three short items. */
export function LandingSite({ T }: { T: LandingText }) {
  return (
    <section className="landing__site">
      <h2 className="landing__tag landing__tag--yellow">{T.site.tag}</h2>
      <ul className="landing__site-list">
        {T.site.items.map((item) => (
          <li key={item.title}>
            <h3 className="landing__site-title">{item.title}</h3>
            <p>{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
