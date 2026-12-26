// Bug 112: the "First steps" bar did not grow when a step was completed. The bar
// is a <span> with the width in % in the style; a <span> is inline, and width does
// not apply to an inline element. The calculation was right (1 of 4 = 25%),
// but on screen only the border of the bar showed.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { summarizeSteps } from '@/domain/rules/first-steps';
import { stepRoutes } from '@/app/(app)/primeiros-passos/routes';

vi.mock('@/app/(app)/primeiros-passos/actions', () => ({
  closeFirstSteps: async () => {},
  reopenFirstSteps: async () => {},
}));

const { FirstStepsList: FirstStepsList } = await import('@/app/(app)/primeiros-passos/list');

const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', 'src', 'app', 'components.css'),
  'utf8',
);

function rule(selector: string): string {
  const start = CSS.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`regra ${selector} não existe em components.css`);
  return CSS.slice(start, CSS.indexOf('}', start));
}

const PROJECT = '11111111-1111-4111-8111-111111111111';

describe('progress bar (bug 112)', () => {
  it.each(['.progresso', '.progresso__barra'])('%s is a block, so the width in %% applies', (selector) => {
    expect(rule(selector)).toContain('display: block;');
  });

  it.each([
    [{ obra: true, dia: false, foto: false, link: false }, '25%'],
    [{ obra: true, dia: true, foto: false, link: false }, '50%'],
    [{ obra: true, dia: true, foto: true, link: false }, '75%'],
  ])('nos Primeiros passos, a barra acompanha os passos feitos (%o → %s)', (doneOnes, width) => {
    const html = renderToStaticMarkup(
      createElement(FirstStepsList, {
        steps: summarizeSteps(doneOnes),
        routes: stepRoutes(PROJECT),
        projectId: PROJECT,
      }),
    );
    expect(html).toContain(`class="progresso__barra" style="width:${width}"`);
  });
});
