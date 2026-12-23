// Issue 130: as telas da obra ficam 30 segundos na memória da app aberta, e
// nada de tela ou de dado vai para o armazenamento do aparelho (celular de
// obra costuma ser de mais de uma pessoa).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../../next.config';

const RAIZ = path.resolve(__dirname, '../..');

function arquivos(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? arquivos(path.join(pasta, e.name)) : [path.join(pasta, e.name)],
  );
}

describe('cache das abas da obra', () => {
  it('guarda as telas dinâmicas por 30 segundos, com o porquê no next.config', () => {
    expect(config.experimental?.staleTimes).toEqual({ dynamic: 30 });
    const fonte = readFileSync(path.join(RAIZ, 'next.config.ts'), 'utf8');
    const antes = fonte.slice(0, fonte.indexOf('staleTimes'));
    expect(antes).toMatch(/issue 130/);
    expect(antes).toMatch(/troca-de-conta/);
  });

  it('nada vai para localStorage, sessionStorage ou IndexedDB', () => {
    const usos = arquivos(path.join(RAIZ, 'src'))
      .filter((f) => /\.(ts|tsx|js|jsx)$/.test(f))
      .filter((f) => /\b(localStorage|sessionStorage|indexedDB)\b/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(RAIZ, f));
    expect(usos).toEqual([]);
  });

  it('sair continua sendo uma Server Action que apaga o cookie', () => {
    // É o que faz o Next limpar a memória das telas ao sair. O teste de ponta
    // a ponta confere o efeito no navegador.
    const acoes = readFileSync(path.join(RAIZ, 'src/auth/actions.ts'), 'utf8');
    expect(acoes.startsWith("'use server'")).toBe(true);
    expect(acoes).toMatch(/export async function sair\(\)[\s\S]*?encerrarSessao\(\)/);
    const sessao = readFileSync(path.join(RAIZ, 'src/auth/session.ts'), 'utf8');
    expect(sessao).toMatch(/export async function encerrarSessao[\s\S]*?jar\.delete\(COOKIE_SESSAO\)/);
  });
});
