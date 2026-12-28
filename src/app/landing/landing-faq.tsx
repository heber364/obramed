import type { LandingText } from './landing-text';

/** Questions, always open: no accordion, so no text is hidden and no script is needed. */
export function LandingFaq({ T }: { T: LandingText }) {
  return (
    <section className="landing__faq">
      <h2 className="landing__title">{T.faq.title}</h2>
      <ul>
        {T.faq.items.map((item) => (
          <li key={item.question}>
            <h3 className="landing__item-title landing__item-title--small">{item.question}</h3>
            <p className="landing__item-text">{item.answer}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
