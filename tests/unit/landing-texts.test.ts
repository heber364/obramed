import { describe, expect, it } from 'vitest';
import { landingFigures } from '@/app/landing/landing-figures';
import { landing } from '@/i18n/pt-BR/landing';

describe('landing texts (issues 78 and 260)', () => {
  const T = landing(landingFigures());

  it('shows the prices from the domain constants', () => {
    expect(T.plans.pro.price).toBe('R$ 79,90');
    expect(T.plans.pro.priceNote).toBe('/mês ou R$ 799/ano');
    expect(T.seo.description).toContain('R$ 79,90/mês');
  });

  it('shows the limits and trial days from the constants', () => {
    expect(T.plans.free.items[0]).toBe('Até 3 obras ativas');
    expect(T.plans.free.items[3]).toBe('Até 30 fotos por obra');
    expect(T.plans.pro.trial).toBe('14 dias grátis, sem cartão');
    expect(T.freeNote).toBe('Grátis até 3 obras. Sem cartão.');
    expect(T.faq.items[0]!.answer).toContain('14 dias');
  });

  it('changing a figure changes the text', () => {
    const other = landing({
      freeProjects: 5,
      freePhotos: 50,
      trialDays: 7,
      monthly: '99,90',
      yearly: '999',
    });
    expect(other.plans.pro.price).toBe('R$ 99,90');
    expect(other.plans.pro.priceNote).toBe('/mês ou R$ 999/ano');
    expect(other.plans.free.items[0]).toBe('Até 5 obras ativas');
    expect(other.plans.pro.items[1]).toBe('Fotos sem o limite de 50 por obra');
    expect(other.plans.pro.trial).toBe('7 dias grátis, sem cartão');
    expect(other.faq.items[0]!.answer).toContain('7 dias');
  });

  it('promises nothing the app lacks and shows no page that does not exist yet', () => {
    const all = JSON.stringify(T);
    expect(all).not.toMatch(/Construtora|offline|fotos ilimitadas|CNPJ|Termos|Privacidade|Contato/);
    expect(all).not.toContain('a confirmar');
    expect(T.screens.items).toHaveLength(3);
  });

  it('keeps the title in normal case, the CSS shows it in capitals', () => {
    expect(T.hero.title).toBe('Sua obra');
    expect(T.hero.titleAccent).toBe('no bolso.');
    expect(`${T.hero.title}${T.hero.titleAccent}`).not.toMatch(/[A-ZÁÉÍÓÚ]{4,}/);
    expect(T.screens.items.map((item) => item.title)).toEqual(['Lançar', 'Avanço', 'Diário']);
  });
});
