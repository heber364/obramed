import Link from 'next/link';
import { landing } from '@/i18n/pt-BR/landing';
import { landingFigures } from './landing-figures';

/** Logo: the yellow square and the name, a link to the landing itself. */
export function LandingBrand() {
  const T = landing(landingFigures()).brand;
  return (
    <Link className="landing__brand" href="/" aria-label={T.home}>
      <span className="landing__square" aria-hidden="true" />
      <span className="landing__brand-name" aria-hidden="true">
        {T.name}
      </span>
    </Link>
  );
}
