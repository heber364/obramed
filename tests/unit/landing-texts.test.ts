import { describe, expect, it } from 'vitest';
import { landingFigures } from '@/app/landing/landing-figures';
import { PRO_PRICES } from '@/domain/rules/billing';
import { landing } from '@/i18n/pt-BR/landing';

describe('landing texts (issue 78)', () => {
  const T = landing(landingFigures());

  it('shows the prices from the domain constants', () => {
    expect(T.plans.pro.price).toBe('R$ 79,90');
    expect(T.plans.pro.priceNote).toBe('ou R$ 799/ano');
    expect(T.plans.note).toContain('R$ 799 e economiza R$ 159,80');
    expect(T.seo.description).toContain('R$ 79,90/mês');
  });

  it('the yearly saving is still two months, as the text says', () => {
    expect(12 * PRO_PRICES.mensal - PRO_PRICES.anual).toBe(2 * PRO_PRICES.mensal);
    expect(T.plans.note).toContain('o mesmo que dois meses');
  });

  it('shows the limits and trial days from the constants', () => {
    expect(T.plans.free.items[0]).toBe('Até 3 obras ativas');
    expect(T.plans.free.items[3]).toBe('Diário com até 30 fotos por obra');
    expect(T.startTrial).toBe('Testar o Pro por 14 dias');
    expect(T.hero.note).toContain('até 3 obras');
  });

  it('changing a figure changes the text', () => {
    const other = landing({
      freeProjects: 5,
      freePhotos: 50,
      trialDays: 7,
      monthly: '99,90',
      yearly: '999',
      saving: '199,80',
    });
    expect(other.plans.pro.price).toBe('R$ 99,90');
    expect(other.plans.note).toContain('R$ 999 e economiza R$ 199,80');
    expect(other.plans.free.items[0]).toBe('Até 5 obras ativas');
    expect(other.features.proItems[1]).toBe('Mais de 50 fotos por obra');
    expect(other.trial.title).toBe('Teste o Pro por 7 dias');
    expect(other.faq.items[6]!.answer).toContain('além da 5ª');
  });

  it('does not say the trial asks for a card, and promises nothing the app lacks', () => {
    const all = JSON.stringify(T);
    expect(T.trial.text).toContain('sem cartão e sem Pix');
    expect(all).not.toMatch(/Construtora|offline|ilimitad|CNPJ|Termos|Contato/);
    expect(all).not.toContain('a confirmar');
  });
});
