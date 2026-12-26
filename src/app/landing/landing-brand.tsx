import Link from 'next/link';
import { landing } from '@/i18n/pt-BR/landing';
import { landingFigures } from './landing-figures';

/** Logo: yellow "OB" tile and the name, a link to the landing itself. */
export function LandingBrand() {
  const T = landing(landingFigures()).brand;
  return (
    <Link className="landing__brand" href="/" aria-label={T.home}>
      <span className="landing__tile" aria-hidden="true">
        {T.initials}
      </span>
      <span className="landing__brand-name" aria-hidden="true">
        {T.name}
      </span>
    </Link>
  );
}
