// First steps (issue 77): each step checks itself from the company data,
// and the list only shows what belongs to the session company.
import { randomUUID } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { readFirstSteps, summarizeSteps } from '@/domain/rules/first-steps';
import { createMemoryData } from '@/infra/memory/memory-data';
import { stepRoutes } from '@/app/(app)/primeiros-passos/routes';
import { firstSteps } from '@/i18n/pt-BR/first-steps';

vi.mock('@/app/(app)/primeiros-passos/actions', () => ({
  closeFirstSteps: async () => {},
  reopenFirstSteps: async () => {},
}));

const { FirstStepsList: FirstStepsList } = await import('@/app/(app)/primeiros-passos/list');

const PROJECT = '11111111-1111-4111-8111-111111111111';

async function createCompany(d: ReturnType<typeof createMemoryData>) {
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de Teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa Teste',
  });
  return { userId, companyId };
}

describe('reading the first steps', () => {
  it('account with no project: nothing done, the next one is creating the project', async () => {
    const d = createMemoryData();
    const a = await createCompany(d);
    const p = await d.forCompany(a, (r) => readFirstSteps(r));
    expect(p).toEqual({
      done: { obra: false, dia: false, foto: false, link: false },
      count: 0,
      next: 'obra',
    });
  });

  it("each action marks its step, and company B does not see A's", async () => {
    const d = createMemoryData();
    const a = await createCompany(d);
    const b = await createCompany(d);
    const project = await d.forCompany(a, (r) => r.projects.create({ name: 'Casa Teste' }));
    expect((await d.forCompany(a, (r) => readFirstSteps(r))).next).toBe('dia');

    await d.forCompany(a, (r) =>
      r.diary.create({
        projectId: project.id,
        date: '2026-12-16',
        weather: 'sol',
        crewSize: 2,
        services: 'Fundação',
      }),
    );
    await d.forCompany(a, (r) =>
      r.photos.create({
        projectId: project.id,
        key: `f/${randomUUID()}`,
        thumbnailKey: `m/${randomUUID()}`,
        type: 'image/jpeg',
        thumbnailType: 'image/jpeg',
        size: 100,
        thumbnailSize: 50,
        width: 24,
        height: 16,
        diaryDate: '2026-12-16',
      }),
    );
    let p = await d.forCompany(a, (r) => readFirstSteps(r));
    expect(p.done).toEqual({ obra: true, dia: true, foto: true, link: false });
    expect(p.next).toBe('link');

    await d.forCompany(a, (r) =>
      r.ownerLinks.generate(project.id, new Uint8Array(32).fill(7), new Date(Date.now() + 86_400_000)),
    );
    p = await d.forCompany(a, (r) => readFirstSteps(r));
    expect(p).toMatchObject({ count: 4, next: null });

    const fromB = await d.forCompany(b, (r) => readFirstSteps(r));
    expect(fromB.count).toBe(0);
  });

  it('summary: counts the done ones and finds the first one missing', () => {
    expect(summarizeSteps({ obra: true, dia: false, foto: true, link: false })).toEqual({
      done: { obra: true, dia: false, foto: true, link: false },
      count: 2,
      next: 'dia',
    });
  });
});

describe('texts and routes', () => {
  it('with no project, every button starts by creating the project', () => {
    expect(new Set(Object.values(stepRoutes(null)))).toEqual(new Set(['/obras?nova=1']));
  });

  it('with a project, each button leads to the right screen', () => {
    expect(stepRoutes(PROJECT)).toEqual({
      obra: '/obras?nova=1',
      dia: `/obras/${PROJECT}/diario/hoje`,
      foto: `/obras/${PROJECT}/fotos`,
      link: `/obras/${PROJECT}/link-do-dono`,
    });
    expect(firstSteps.progress(1, 4)).toBe('Primeiros passos, 1 de 4');
  });
});

describe('first steps card', () => {
  it('on Home: step 1 struck out, the next one highlighted and the ✕ to close', () => {
    const html = renderToStaticMarkup(
      createElement(FirstStepsList, {
        steps: summarizeSteps({ obra: true, dia: false, foto: false, link: false }),
        routes: stepRoutes(PROJECT),
        projectId: PROJECT,
      }),
    );
    expect(html).toContain('Primeiros passos');
    expect(html).toContain('Em poucos minutos sua obra está no celular.');
    expect(html).toContain('<s>Cadastre a sua obra. Só o nome e o endereço.</s>');
    expect(html).not.toContain('Criar obra');
    expect(html).toMatch(/primeiros-passos__passo--proximo[^]*Registrar o dia/);
    expect(html).toContain('aria-valuenow="1"');
    expect(html).toContain('width:25%');
    expect(html).toContain('aria-label="Fechar lista"');
    expect(html).toContain(`value="${PROJECT}"`);
  });

  it('on welcome: no ✕, the next one is creating the project', () => {
    const html = renderToStaticMarkup(
      createElement(FirstStepsList, {
        steps: summarizeSteps({ obra: false, dia: false, foto: false, link: false }),
        routes: stepRoutes(null),
      }),
    );
    expect(html).not.toContain('Fechar lista');
    expect(html).toContain('href="/obras?nova=1"');
    expect(html).toMatch(/primeiros-passos__passo--proximo[^]*Criar obra/);
  });

  it('all done: done message and the Close list button', () => {
    const html = renderToStaticMarkup(
      createElement(FirstStepsList, {
        steps: summarizeSteps({ obra: true, dia: true, foto: true, link: true }),
        routes: stepRoutes(PROJECT),
        projectId: PROJECT,
      }),
    );
    expect(html).toContain('primeiros-passos--pronto');
    expect(html).toContain('Pronto! Sua obra já está no OBRAMED. Agora é só registrar o dia a dia.');
    expect(html).toContain('>Fechar lista</button>');
    expect(html).not.toContain('<ol');
  });
});
