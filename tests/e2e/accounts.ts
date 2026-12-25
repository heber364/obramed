// The two test companies of the end-to-end test (issue 130). Every text
// has the company name, so the test can look for any leftover of the other one.

export const TEST_PASSWORD = 'senha-de-teste-e2e-1234';

export interface TestAccount {
  key: 'alpha' | 'beta';
  company: string;
  project: string;
  expense: string;
  diary: string;
}

export const ACCOUNTS: readonly TestAccount[] = [
  {
    key: 'alpha',
    company: 'Construtora Alfa Teste',
    project: 'Obra Alfa Teste',
    expense: 'Cimento Alfa',
    diary: 'Laje Alfa concretada',
  },
  {
    key: 'beta',
    company: 'Construtora Beta Teste',
    project: 'Obra Beta Teste',
    expense: 'Areia Beta',
    diary: 'Muro Beta levantado',
  },
];

/** Word that only appears in the account's data. */
export const BRAND: Record<TestAccount['key'], string> = { alpha: 'Alfa', beta: 'Beta' };
