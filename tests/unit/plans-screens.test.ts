// Plan screens (issue 75): texts of the Pro invite, photos-running-out notice,
// and the badge and the invite as the design asked.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProInvitation } from '@/app/plans/pro-invite';
import { ProBadge } from '@/app/plans/pro-badge';
import {
  missingPhotosNotice,
  invitationButton,
  INVITATIONS,
  photosUntilNotice,
  photoSlots,
} from '@/app/plans/helpers';
import { PHOTOS_PER_PROJECT_ON_FREE, ACTIVE_PROJECTS_ON_FREE } from '@/domain/rules/plans';

describe('Pro invite', () => {
  it('offers the trial while the company has not used it; then, subscribe', () => {
    expect(invitationButton(false)).toBe('Testar o Pro por 14 dias');
    expect(invitationButton(true)).toBe('Assinar o Pro');
  });

  it('uses the domain numbers in the limit texts', () => {
    expect(INVITATIONS.obras.title).toBe(`Você já tem ${ACTIVE_PROJECTS_ON_FREE} obras ativas`);
    expect(INVITATIONS.fotos.title).toBe(`Esta obra chegou a ${PHOTOS_PER_PROJECT_ON_FREE} fotos`);
  });

  it('shows the PRO badge, the try button and the secondary one that was asked for', () => {
    const html = renderToStaticMarkup(
      createElement(ProInvitation, {
        reason: 'obras',
        trialUsed: false,
        canSubscribe: true,
        secondary: { label: 'Arquivar uma obra', href: '/obras' },
        onClose: () => {},
      }),
    );
    expect(html).toContain('class="selo-pro"');
    expect(html).toContain('Você já tem 3 obras ativas');
    expect(html).toContain('href="/plano"');
    expect(html).toContain('Testar o Pro por 14 dias');
    expect(html).toContain('Arquivar uma obra');
  });

  it('without a secondary, the bottom button is "Agora não"', () => {
    const html = renderToStaticMarkup(
      createElement(ProInvitation, {
        reason: 'fotos',
        trialUsed: true,
        canSubscribe: true,
        onClose: () => {},
      }),
    );
    expect(html).toContain('Assinar o Pro');
    expect(html).toContain('Agora não');
  });

  it('whoever cannot subscribe sees the text asking the person in charge, with no buttons', () => {
    const html = renderToStaticMarkup(
      createElement(ProInvitation, {
        reason: 'pesos',
        trialUsed: false,
        canSubscribe: false,
        onClose: () => {},
      }),
    );
    expect(html).toContain('Para usar esta função, peça ao responsável pela conta para assinar o Pro.');
    expect(html).not.toContain('href="/plano"');
    expect(html).not.toContain('Agora não');
  });

  it('the badge is just the PRO text, with a name for the screen reader', () => {
    expect(renderToStaticMarkup(createElement(ProBadge))).toBe(
      '<span class="selo-pro" aria-label="do plano Pro">PRO</span>',
    );
  });
});

describe('photos on Free', () => {
  it('counts the slots removing the kept ones and those being uploaded', () => {
    expect(photoSlots(30, 25, 3)).toBe(2);
    expect(photoSlots(30, 29, 3)).toBe(0);
    expect(photoSlots(null, 500, 3)).toBeNull();
  });

  it('warns from 5 photos to the limit and stops warning at the limit', () => {
    expect(photosUntilNotice(30, 24)).toBeNull();
    expect(photosUntilNotice(30, 25)).toBe(5);
    expect(photosUntilNotice(30, 29)).toBe(1);
    expect(photosUntilNotice(30, 30)).toBeNull();
    expect(photosUntilNotice(null, 29)).toBeNull();
  });

  it('the notice uses the singular when one is missing', () => {
    expect(missingPhotosNotice(5)).toBe('Faltam 5 fotos nesta obra no plano grátis.');
    expect(missingPhotosNotice(1)).toBe('Falta 1 foto nesta obra no plano grátis.');
  });
});
