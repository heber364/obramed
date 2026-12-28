import appAdd from './screens/app-add.webp';
import appProgress from './screens/app-progress.webp';
import appDiary from './screens/app-diary.webp';
import { LandingPhone } from './landing-phone';
import type { LandingText } from './landing-text';

const IMAGES = [appAdd, appProgress, appDiary];

/** The three numbered screens: Launch, Progress and Diary. Lazy images, no script. */
export function LandingScreens({ T }: { T: LandingText }) {
  return (
    <section className="landing__screens" id="como-funciona" aria-labelledby="landing-screens-title">
      <h2 className="landing__screens-title so-leitor" id="landing-screens-title">
        {T.screens.title}
      </h2>
      {T.screens.items.map((item, i) => (
        <article className="landing__screen-item" key={item.title}>
          <p className="landing__number" aria-hidden="true">
            {i + 1}
          </p>
          <h3 className="landing__item-title">{item.title}</h3>
          <p className="landing__item-text">{item.text}</p>
          <div className="landing__item-phone">
            <LandingPhone src={IMAGES[i]!} alt={item.alt} />
          </div>
        </article>
      ))}
    </section>
  );
}
