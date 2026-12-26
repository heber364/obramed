import { DownIcon } from '../icons';
import type { LandingText } from './landing-text';

/** Questions with details/summary: they open with no script and work with the keyboard. */
export function LandingFaq({ T }: { T: LandingText }) {
  const half = Math.ceil(T.faq.items.length / 2);
  const columns = [T.faq.items.slice(0, half), T.faq.items.slice(half)];
  return (
    <section className="landing__section">
      <h2 className="landing__title">{T.faq.title}</h2>
      <div className="landing__faq">
        {columns.map((column, c) => (
          <div key={c}>
            {column.map((item, i) => (
              <details className="landing__question" key={item.question} open={c === 0 && i === 0}>
                <summary>
                  <span>{item.question}</span>
                  <DownIcon />
                </summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
