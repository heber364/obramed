import {
  AlertIcon,
  MoneyIcon,
  ReportIcon,
  DiaryIcon,
  ShareIcon,
  ProgressIcon,
  HomeIcon,
  ProjectIcon,
  CrewIcon,
} from '../icons';
import type { LandingText } from './landing-text';

const FEATURE_ICONS = [MoneyIcon, ReportIcon, DiaryIcon, ShareIcon, ProgressIcon, HomeIcon];
const AUDIENCE_ICONS = [ProjectIcon, CrewIcon];

function Heading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="landing__heading">
      <h2 className="landing__eyebrow">{eyebrow}</h2>
      <p className="landing__title" aria-hidden="true">
        {title}
      </p>
    </div>
  );
}

/** Pain, steps, features and audience. */
export function LandingSections({ T }: { T: LandingText }) {
  return (
    <>
      <section className="landing__section landing__pain">
        <div className="landing__pain-head">
          <h2 className="landing__title">{T.pain.title}</h2>
          <p className="landing__closing">{T.pain.closing}</p>
        </div>
        <ul className="landing__pain-list">
          {T.pain.items.map((item) => (
            <li key={item}>
              <AlertIcon />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing__section landing__white">
        <Heading eyebrow={T.steps.eyebrow} title={T.steps.title} />
        <ol className="landing__steps">
          {T.steps.items.map((step, i) => (
            <li key={step.title}>
              <span className="landing__number" aria-hidden="true">
                {i + 1}
              </span>
              <p>
                <b>{step.title}</b> {step.text}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing__section">
        <Heading eyebrow={T.features.eyebrow} title={T.features.title} />
        <ul className="landing__features">
          {T.features.items.map((item, i) => {
            const Icon = FEATURE_ICONS[i]!;
            return (
              <li className="card landing__feature" key={item.title}>
                <span className="landing__chip" aria-hidden="true">
                  <Icon />
                </span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            );
          })}
        </ul>
        <div className="landing__pro-strip landing__ink">
          <p className="landing__pro-title">{T.features.proTitle}</p>
          <ul>
            {T.features.proItems.map((item) => (
              <li key={item}>
                <span className="selo-pro">{T.features.proBadge}</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="landing__section landing__soft">
        <Heading eyebrow={T.audience.eyebrow} title={T.audience.title} />
        <div className="landing__audience">
          {T.audience.items.map((item, i) => {
            const Icon = AUDIENCE_ICONS[i]!;
            return (
              <article className="card landing__person" key={item.title}>
                <div className="landing__person-head">
                  <span className="landing__chip landing__chip--ink" aria-hidden="true">
                    <Icon />
                  </span>
                  <h3>{item.title}</h3>
                </div>
                <p>{item.text}</p>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
