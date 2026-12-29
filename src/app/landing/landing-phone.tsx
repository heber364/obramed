import Image, { type StaticImageData } from 'next/image';

interface LandingPhoneProps {
  src: StaticImageData;
  alt: string;
  /** Only the hero phone: preloaded, never lazy. The others load when the visitor scrolls. */
  priority?: boolean;
}

/**
 * Phone frame around a real app screen (an image exported from the design file, 2x).
 * `unoptimized` serves our file as it is: no Vercel image optimizer (it has a monthly
 * limit on the free plan) and the 780 x 1688 file is already small.
 */
export function LandingPhone({ src, alt, priority = false }: LandingPhoneProps) {
  return (
    <div className="landing__phone">
      <div className="landing__screen">
        <Image src={src} alt={alt} unoptimized priority={priority} sizes="(min-width: 64rem) 390px, 230px" />
      </div>
    </div>
  );
}
