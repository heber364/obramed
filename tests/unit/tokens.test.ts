// Garante que as telas usam os tokens de design, para que trocar a paleta do
// designer seja mudar um arquivo só (src/app/tokens.css).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tema } from '@/app/tema';

const SRC = path.resolve(import.meta.dirname, '..', '..', 'src');
const TOKENS = path.join(SRC, 'app', 'tokens.css');
const COR_SOLTA = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i;

function arquivos(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = path.join(pasta, e.name);
    return e.isDirectory() ? arquivos(caminho) : [caminho];
  });
}

function valorDoToken(nome: string): string | undefined {
  const css = readFileSync(TOKENS, 'utf8');
  return css.match(new RegExp(`${nome}:\\s*([^;]+);`))?.[1]?.trim();
}

describe('tokens de design', () => {
  it('nenhuma cor solta fora de tokens.css e tema.ts', () => {
    const permitidos = new Set([TOKENS, path.join(SRC, 'app', 'tema.ts')]);
    const comCorSolta = arquivos(SRC)
      .filter((a) => /\.(css|tsx?)$/.test(a) && !permitidos.has(a))
      .filter((a) => COR_SOLTA.test(readFileSync(a, 'utf8')))
      .map((a) => path.relative(SRC, a));
    expect(comCorSolta).toEqual([]);
  });

  it('tema.ts usa as mesmas cores de tokens.css', () => {
    expect(tema.corPrimaria).toBe(valorDoToken('--cor-primaria'));
    expect(tema.corFundo).toBe(valorDoToken('--cor-fundo'));
  });

  it('tokens.css define cor, fonte, espaço e raio', () => {
    for (const nome of ['--cor-primaria', '--fonte-base', '--espaco-4', '--raio-medio']) {
      expect(valorDoToken(nome), nome).toBeTruthy();
    }
  });
});
