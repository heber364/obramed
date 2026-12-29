import Image from 'next/image';
import appAdd from './screens/app-add.webp';
import appProgress from './screens/app-progress.webp';
import appDiary from './screens/app-diary.webp';
import type { LandingText } from './landing-text';

const IMAGES = [appAdd, appProgress, appDiary];

/**
 * The three screens (Launch, Progress, Diary): a row of cards that scrolls sideways on a
 * phone and three columns from 64rem. Only CSS (scroll snap, a media query), no script. The scroll area is focusable so that a keyboard
 * user can move it. Each card shows the top of the real screen; the `alt` describes it all.
 */
export function LandingScreens({ T }: { T: LandingText }) {
  return (
    <section className="landing__screens" id="como-funciona" aria-labelledby="landing-screens-title">
      <div className="landing__screens-head">
        <h2 className="landing__title" id="landing-screens-title">
          {T.screens.title}
        </h2>
        <p className="landing__hint" aria-hidden="true">
          {T.screens.hint}
        </p>
      </div>
      <div className="landing__row" role="region" aria-label={T.screens.region} tabIndex={0}>
        <ul className="landing__cards">
          {T.screens.items.map((item, i) => (
            <li className="landing__card" key={item.title}>
              <div className="landing__card-media">
                <div className="landing__screen">
                  <Image
                    src={IMAGES[i]!}
                    alt={item.alt}
                    unoptimized
                    sizes="(min-width: 64rem) 390px, 230px"
                  />
                </div>
              </div>
              <h3 className="landing__card-title">{item.title}</h3>
              <p className="landing__item-text">{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
