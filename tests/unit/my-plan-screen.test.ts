// My plan screen (issue 76): the body shows the status, the usage and the right button, and
// whoever is not the owner sees the notice in place of the button.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MyPlanBody } from '@/app/(app)/plano/my-plan';
import { actionPath } from '@/app/plans/helpers';
import type { Subscription } from '@/domain/entities';
import { NOT_OWNER_NOTICE, myPlan } from '@/domain/rules/my-plan';

const NOW = new Date('2026-12-18T18:00:00Z');
const MB = 1024 * 1024;
const usage = { activeProjects: 2, usedSpace: 120 * MB };
const free: Subscription = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
const inTrial: Subscription = {
  plan: 'pro',
  status: 'teste',
  trialEndsAt: new Date('2026-12-25T12:00:00Z'),
  paidUntil: null,
};

function screen(subscription: Subscription, dbRole: 'dono' | 'admin' | 'membro') {
  return renderToStaticMarkup(createElement(MyPlanBody, { plan: myPlan(subscription, usage, dbRole, NOW) }));
}

describe('My plan screen', () => {
  it('each button leads to the screen of its action', () => {
    expect(actionPath('testar')).toBe('/plano/testar');
    expect(actionPath('cancelar-teste')).toBe('/plano/cancelar-teste');
  });

  it('on free, no badge, with the usage and the try button for the owner', () => {
    const html = screen(free, 'dono');
    expect(html).not.toContain('selo-pro');
    expect(html).toContain('Você está no plano grátis.');
    expect(html).toContain('2 de 3');
    expect(html).toContain('href="/plano/testar"');
    expect(html).not.toContain('meu-plano__acao--perigo');
  });

  it('on trial, shows the badge and the label, and cancelling stays in the danger area', () => {
    const html = screen(inTrial, 'dono');
    expect(html).toContain('class="selo-pro"');
    expect(html).toContain('etiqueta--alerta');
    expect(html).toContain('Em teste');
    expect(html).toContain('meu-plano__acao--perigo');
    expect(html).toContain('href="/plano/cancelar-teste"');
  });

  it('whoever is not the owner sees the notice and no button to change the plan', () => {
    for (const dbRole of ['admin', 'membro'] as const) {
      const html = screen(inTrial, dbRole);
      expect(html).toContain(NOT_OWNER_NOTICE);
      expect(html).not.toContain('href="/plano/');
    }
  });

  it('the space bar goes from 0 to 100%', () => {
    const html = screen(free, 'dono');
    expect(html).toMatch(/progresso__barra" style="width:\d+(\.\d+)?%"/);
  });
});
