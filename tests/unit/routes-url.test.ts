import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Guard for the rule "the URL the user sees stays pt-BR" (issue 251). The folders of
// src/app make up the URL, so renaming one by mistake would break links already sent
// (owner links, the Asaas webhook). Route groups, @slots and (.) interceptors are
// not part of the URL; the name of a dynamic parameter is not either, so every
// parameter is shown as ":param".

const APP = path.join(process.cwd(), 'src', 'app');

function urlsIn(folder: string, segments: string[]): string[] {
  const entries = readdirSync(folder, { withFileTypes: true });
  const here = entries.some((e) => e.isFile() && /^(page\.tsx|route\.ts)$/.test(e.name))
    ? ['/' + segments.join('/')]
    : [];
  const below = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('@') && !e.name.startsWith('(.'))
    .flatMap((e) => {
      const isGroup = /^\(.*\)$/.test(e.name);
      const segment = e.name.replace(/^\[\[?\.\.\..+?\]\]?$/, ':param*').replace(/^\[.+\]$/, ':param');
      return urlsIn(path.join(folder, e.name), isGroup ? segments : [...segments, segment]);
    });
  return [...here, ...below];
}

const PUBLIC_URLS = [
  '/',
  '/api/cobranca/asaas',
  '/cadastro',
  '/confirmar-email',
  '/d/:param',
  '/d/:param/foto/:param',
  '/d/:param/foto/:param/miniatura',
  '/d/espera',
  '/entrar',
  '/esqueci-a-senha',
  '/esqueci-a-senha/codigo',
  '/fotos/:param',
  '/fotos/:param/miniatura',
  '/obras',
  '/obras/:param',
  '/obras/:param/avanco',
  '/obras/:param/avanco/:param/historico',
  '/obras/:param/avanco/etapas',
  '/obras/:param/avanco/modelo',
  '/obras/:param/dados',
  '/obras/:param/dados/editar',
  '/obras/:param/diario',
  '/obras/:param/diario/:param',
  '/obras/:param/diario/:param/editar',
  '/obras/:param/diario/hoje',
  '/obras/:param/diario/pdf',
  '/obras/:param/diario/pdf/arquivo',
  '/obras/:param/dinheiro/:param*',
  '/obras/:param/equipe',
  '/obras/:param/equipe/:param',
  '/obras/:param/equipe/fora',
  '/obras/:param/equipe/nova',
  '/obras/:param/financeiro',
  '/obras/:param/financeiro/:param',
  '/obras/:param/financeiro/:param/editar',
  '/obras/:param/fotos',
  '/obras/:param/fotos/enviar',
  '/obras/:param/lancar',
  '/obras/:param/lancar/valor',
  '/obras/:param/link-do-dono',
  '/obras/:param/relatorio',
  '/obras/:param/relatorio/pdf',
  '/obras/:param/relatorio/resumo',
  '/plano',
  '/plano/assinar',
  '/plano/cancelar',
  '/plano/cancelar-teste',
  '/plano/continuar',
  '/plano/pagar',
  '/plano/retorno',
  '/plano/testar',
  '/plano/voltar',
];

describe('public URLs', () => {
  it('stay exactly the pt-BR ones (no URL folder renamed)', () => {
    expect(urlsIn(APP, []).sort()).toEqual([...PUBLIC_URLS].sort());
  });

  it('use English names for the dynamic parameters', () => {
    const names = (folder: string): string[] =>
      readdirSync(folder, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .flatMap((e) => [e.name, ...names(path.join(folder, e.name))]);
    const params = names(APP).filter((n) => /^\[/.test(n));
    const portuguese = ['lancamentoId', 'etapaId', 'pessoaId', 'data', 'resto', 'caminho'];
    expect(
      params.filter((p) => portuguese.some((w) => p.includes(`[${w}]`) || p.includes(`...${w}]`))),
    ).toEqual([]);
    expect(names(APP).filter((n) => n === '@folha')).toEqual([]);
  });
});
