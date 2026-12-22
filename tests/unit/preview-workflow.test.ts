// O workflow do ambiente de teste (.github/workflows/preview.yml) roda código de
// PR com os segredos do banco de teste. Estas regras impedem que ele chegue à
// produção ou rode código de fora do repositório.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const preview = readFileSync(path.join(RAIZ, '.github', 'workflows', 'preview.yml'), 'utf8');
const semComentarios = preview
  .split('\n')
  .filter((linha) => !linha.trimStart().startsWith('#'))
  .join('\n');

describe('workflow do preview', () => {
  it('usa o ambiente preview e nunca o de produção', () => {
    expect(semComentarios).toMatch(/^ {4}environment: preview$/m);
    expect(semComentarios).not.toMatch(/producao/);
  });

  it('só lê segredos com nome próprio do preview', () => {
    const segredos = [...semComentarios.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1]);
    expect(segredos.length).toBeGreaterThan(0);
    for (const nome of segredos) expect(nome).toMatch(/^PREVIEW_/);
  });

  it('liga a trava do endpoint de produção na migração e na conferência', () => {
    const travas = semComentarios.match(/ENDPOINT_PROIBIDO: \$\{\{ vars\.ENDPOINT_DE_PRODUCAO \}\}/g) ?? [];
    expect(travas.length).toBeGreaterThanOrEqual(2);
  });

  it('roda só a partir da main e recusa PR de fork', () => {
    expect(semComentarios).toContain("if: github.ref == 'refs/heads/main'");
    expect(semComentarios).toContain('.head.repo.full_name');
  });

  it('nunca empurra para outra branch além da preview', () => {
    const pushes = semComentarios.match(/git push[^\n]*/g) ?? [];
    expect(pushes.length).toBeGreaterThan(0);
    for (const p of pushes) expect(p).toMatch(/:refs\/heads\/preview"?$/);
  });
});
