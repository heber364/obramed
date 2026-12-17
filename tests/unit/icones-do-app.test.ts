// Ícone do app "Estêncil OB" (issue #68): os arquivos existem no tamanho certo,
// o manifesto lista os quatro PNGs e o ícone do iPhone não tem transparência.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');

/** Largura, altura e tipo de cor de um PNG, lidos do cabeçalho IHDR. */
function png(caminho: string) {
  const dados = readFileSync(path.join(RAIZ, caminho));
  expect(dados.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { largura: dados.readUInt32BE(16), altura: dados.readUInt32BE(20), tipoDeCor: dados[25] };
}

describe('ícone do app (#68)', () => {
  it.each([
    ['public/icones/icone-192.png', 192],
    ['public/icones/icone-512.png', 512],
    ['public/icones/icone-maskable-192.png', 192],
    ['public/icones/icone-maskable-512.png', 512],
    ['src/app/apple-icon.png', 180],
  ])('%s tem %i px', (caminho, lado) => {
    const { largura, altura } = png(caminho);
    expect([largura, altura]).toEqual([lado, lado]);
  });

  it('o ícone do iPhone não tem transparência (o iOS pinta o fundo de preto)', () => {
    // Tipo de cor 2 é RGB sem canal alfa.
    expect(png('src/app/apple-icon.png').tipoDeCor).toBe(2);
  });

  it('o manifesto lista os PNGs comuns e os maskable de 192 e 512', () => {
    const icones = manifest().icons ?? [];
    expect(icones.map((i) => [i.src, i.sizes, i.purpose ?? 'any'])).toEqual([
      ['/icones/icone-192.png', '192x192', 'any'],
      ['/icones/icone-512.png', '512x512', 'any'],
      ['/icones/icone-maskable-192.png', '192x192', 'maskable'],
      ['/icones/icone-maskable-512.png', '512x512', 'maskable'],
    ]);
    for (const icone of icones) expect(existsSync(path.join(RAIZ, 'public', icone.src))).toBe(true);
  });

  it('o favicon tem 16 e 32 px no mesmo arquivo', () => {
    const ico = readFileSync(path.join(RAIZ, 'src/app/favicon.ico'));
    expect(ico.readUInt16LE(2)).toBe(1); // tipo ícone
    const quantos = ico.readUInt16LE(4);
    const lados = Array.from({ length: quantos }, (_, i) => ico[6 + i * 16] || 256).sort((a, b) => a - b);
    expect(lados).toEqual([16, 32]);
  });

  it('o favicon em vetor usa só a tinta e o amarelo', () => {
    const svg = readFileSync(path.join(RAIZ, 'src/app/icon.svg'), 'utf8');
    const cores = new Set(svg.match(/#[0-9a-f]{6}/gi)?.map((c) => c.toLowerCase()));
    expect([...cores].sort()).toEqual(['#161616', '#ffc20e']);
  });
});
