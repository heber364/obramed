// App icon "Stencil OB" (issue 68): the files exist in the right size,
// the manifest lists the four PNGs and the iPhone icon has no transparency.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';

const ROOT_DIR = path.resolve(import.meta.dirname, '..', '..');

/** Width, height and color type of a PNG, read from the IHDR header. */
function png(filePath: string) {
  const payload = readFileSync(path.join(ROOT_DIR, filePath));
  expect(payload.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: payload.readUInt32BE(16), height: payload.readUInt32BE(20), colorType: payload[25] };
}

describe('app icon (issue 68)', () => {
  it.each([
    ['public/icones/icone-192.png', 192],
    ['public/icones/icone-512.png', 512],
    ['public/icones/icone-maskable-192.png', 192],
    ['public/icones/icone-maskable-512.png', 512],
    ['src/app/apple-icon.png', 180],
  ])('%s tem %i px', (filePath, side) => {
    const { width, height } = png(filePath);
    expect([width, height]).toEqual([side, side]);
  });

  it('the iPhone icon has no transparency (iOS paints the background black)', () => {
    // Color type 2 is RGB with no alpha channel.
    expect(png('src/app/apple-icon.png').colorType).toBe(2);
  });

  it('the manifest lists the regular PNGs and the 192 and 512 maskable ones', () => {
    const icons = manifest().icons ?? [];
    expect(icons.map((i) => [i.src, i.sizes, i.purpose ?? 'any'])).toEqual([
      ['/icones/icone-192.png', '192x192', 'any'],
      ['/icones/icone-512.png', '512x512', 'any'],
      ['/icones/icone-maskable-192.png', '192x192', 'maskable'],
      ['/icones/icone-maskable-512.png', '512x512', 'maskable'],
    ]);
    for (const icon of icons) expect(existsSync(path.join(ROOT_DIR, 'public', icon.src))).toBe(true);
  });

  it('the favicon has 16 and 32 px in the same file', () => {
    const ico = readFileSync(path.join(ROOT_DIR, 'src/app/favicon.ico'));
    expect(ico.readUInt16LE(2)).toBe(1); // icon type
    const howMany = ico.readUInt16LE(4);
    const sides = Array.from({ length: howMany }, (_, i) => ico[6 + i * 16] || 256).sort((a, b) => a - b);
    expect(sides).toEqual([16, 32]);
  });

  it('the vector favicon uses only the ink and the yellow', () => {
    const svg = readFileSync(path.join(ROOT_DIR, 'src/app/icon.svg'), 'utf8');
    const colors = new Set(svg.match(/#[0-9a-f]{6}/gi)?.map((c) => c.toLowerCase()));
    expect([...colors].sort()).toEqual(['#161616', '#ffc20e']);
  });
});
