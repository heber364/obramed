// Issue 244: "Continuar no Pro" shows the payer fields only when Pix is selected. Card shows none.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.join(__dirname, '..', '..');
const page = readFileSync(path.join(root, 'src/app/(app)/plano/continuar/page.tsx'), 'utf8');
const css = readFileSync(path.join(root, 'src/app/components.css'), 'utf8');
const actions = readFileSync(path.join(root, 'src/app/(app)/plano/actions.ts'), 'utf8');

describe('payer fields on "Continuar no Pro"', () => {
  it('hides the payer fieldset while Card is selected', () => {
    expect(page).toContain('pix-payer-fields');
    expect(css).toMatch(
      /form:has\(input\[name='forma'\]\[value='cartao'\]:checked\) \.pix-payer-fields\s*\{\s*display: none;/,
    );
  });

  it('keeps Pix selected after a payer error, so the fields and the error show together', () => {
    expect(page).toContain("defaultChecked={error !== 'payer'}");
    expect(page).toContain("defaultChecked={error === 'payer'}");
  });

  it('has no required payer field that could block the card submit', () => {
    const fieldset = page.slice(page.indexOf('pix-payer-fields'), page.indexOf('T.howLong'));
    expect(fieldset).not.toMatch(/\brequired\b/);
  });

  it('turns off browser validation so hidden Pix inputs cannot block a Card submit', () => {
    expect(page).toMatch(/<form[^>]*action=\{goToPayment\}[^>]*noValidate/);
  });

  it('reads the payer fields only on the Pix path', () => {
    expect(actions).toMatch(/forma === 'pix'\s*\?\s*readPixPayer/);
  });
});
