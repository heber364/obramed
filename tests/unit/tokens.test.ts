// Garante que as telas usam os tokens de design, para que trocar a paleta do
// designer seja mudar um arquivo só (src/app/tokens.css).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { coresDoPdf, tema, tokensDasCoresDoPdf } from '@/app/theme';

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

// Luminância relativa e contraste como o WCAG 2.1 define.
function canal(hex: string, inicio: number): number {
  const c = parseInt(hex.slice(inicio, inicio + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminancia(hex: string): number {
  return 0.2126 * canal(hex, 1) + 0.7152 * canal(hex, 3) + 0.0722 * canal(hex, 5);
}

function contraste(frente: string, fundo: string): number {
  const [a, b] = [luminancia(frente), luminancia(fundo)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function cor(nome: string): string {
  const valor = valorDoToken(nome);
  if (!valor || !/^#[0-9a-f]{6}$/i.test(valor)) throw new Error(`${nome} precisa ser hex de 6 dígitos`);
  return valor;
}

// Pares que aparecem nas telas. Texto pede 4,5:1; borda de controle e foco, 3:1.
const PARES_DE_TEXTO: [string, string][] = [
  ['--cor-texto-sobre-primaria', '--cor-primaria'],
  ['--cor-texto-sobre-primaria', '--cor-primaria-pressionada'],
  ['--cor-texto', '--cor-fundo'],
  ['--cor-texto', '--cor-superficie'],
  ['--cor-texto', '--cor-destaque-suave'],
  ['--cor-texto-suave', '--cor-fundo'],
  ['--cor-texto-suave', '--cor-superficie'],
  ['--cor-texto-suave', '--cor-superficie-desativada'],
  ['--cor-texto-sobre-tinta', '--cor-tinta'],
  ['--cor-destaque-sobre-tinta', '--cor-tinta'],
  ['--cor-superficie', '--cor-tinta'],
  ['--cor-tinta', '--cor-fundo'],
  ['--cor-tinta', '--cor-superficie'],
  ['--cor-tinta', '--cor-primaria'],
  ['--cor-sucesso', '--cor-fundo'],
  ['--cor-sucesso', '--cor-superficie'],
  ['--cor-alerta', '--cor-fundo'],
  ['--cor-alerta', '--cor-superficie'],
  ['--cor-erro', '--cor-fundo'],
  ['--cor-erro', '--cor-superficie'],
];
const PARES_DE_CONTORNO: [string, string][] = [
  ['--cor-borda', '--cor-fundo'],
  ['--cor-borda', '--cor-superficie'],
  ['--cor-foco', '--cor-fundo'],
  ['--cor-foco', '--cor-primaria'],
  ['--cor-borda-forte', '--cor-fundo'],
  ['--cor-borda-forte', '--cor-superficie'],
];

describe('tokens de design', () => {
  it('nenhuma cor solta fora de tokens.css e theme.ts', () => {
    const permitidos = new Set([TOKENS, path.join(SRC, 'app', 'theme.ts')]);
    const comCorSolta = arquivos(SRC)
      .filter((a) => /\.(css|tsx?)$/.test(a) && !permitidos.has(a))
      .filter((a) => COR_SOLTA.test(readFileSync(a, 'utf8')))
      .map((a) => path.relative(SRC, a));
    expect(comCorSolta).toEqual([]);
  });

  it('theme.ts usa as mesmas cores de tokens.css', () => {
    expect(tema.corPrimaria).toBe(valorDoToken('--cor-primaria'));
    expect(tema.corFundo).toBe(valorDoToken('--cor-fundo'));
  });

  it.each(Object.entries(tokensDasCoresDoPdf))('a cor %s do PDF é igual ao token %s', (cor, token) => {
    expect(coresDoPdf[cor as keyof typeof coresDoPdf]).toBe(valorDoToken(token));
  });

  it('tokens.css define cor, fonte, espaço e raio', () => {
    for (const nome of ['--cor-primaria', '--fonte-base', '--espaco-4', '--raio-medio', '--raio-flutuante']) {
      expect(valorDoToken(nome), nome).toBeTruthy();
    }
  });

  it.each(PARES_DE_TEXTO)('texto %s sobre %s tem contraste de pelo menos 4,5:1', (frente, fundo) => {
    expect(contraste(cor(frente), cor(fundo))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(PARES_DE_CONTORNO)('contorno %s sobre %s tem contraste de pelo menos 3:1', (frente, fundo) => {
    expect(contraste(cor(frente), cor(fundo))).toBeGreaterThanOrEqual(3);
  });
});
