import Link from 'next/link';
import { HomeIcon, MoneyIcon, PlusIcon, DiaryIcon, ProgressIcon } from '../icons';
import type { LandingText } from './landing-text';

const TAB_ICONS = [HomeIcon, MoneyIcon, PlusIcon, DiaryIcon, ProgressIcon];

export function LandingHero({ T }: { T: LandingText }) {
  const phone = T.hero.phone;
  return (
    <section className="landing__hero landing__ink">
      <div className="landing__hero-text">
        <h1 className="landing__h1">
          {T.hero.title} <span className="landing__accent">{T.hero.titleEmphasis}</span>
        </h1>
        <p className="landing__lead">{T.hero.text}</p>
        <div className="landing__hero-action">
          <Link className="botao" href="/cadastro">
            {T.startFree}
          </Link>
          <p>{T.hero.note}</p>
        </div>
      </div>
      <div className="landing__phone-wrap">
        <div className="landing__phone" role="img" aria-label={phone.label}>
          <div className="landing__screen" aria-hidden="true">
            <div className="landing__screen-top">
              <p className="landing__screen-name">{phone.project}</p>
              <p className="landing__screen-day">{phone.day}</p>
            </div>
            <div className="landing__screen-body">
              <div className="landing__mini">
                <p className="landing__mini-label">{phone.progress}</p>
                <p className="landing__mini-number">{phone.progressValue}</p>
                <div className="landing__mini-bar">
                  <div />
                </div>
              </div>
              <div className="landing__mini">
                <p className="landing__mini-label">{phone.spent}</p>
                <p className="landing__mini-number">
                  <span>{phone.currency}</span> {phone.spentValue}
                </p>
              </div>
              <div className="landing__mini landing__mini--flat">
                <p className="landing__mini-label">{phone.today}</p>
                <p>{phone.todayValue}</p>
              </div>
            </div>
            <div className="landing__tabs">
              {phone.tabs.map((tab, i) => {
                const Icon = TAB_ICONS[i]!;
                return (
                  <span key={tab} data-on={i === 0 ? '' : undefined}>
                    <Icon />
                    {tab}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
