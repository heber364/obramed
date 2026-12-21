// As duas empresas de teste do teste de ponta a ponta (issue 130). Cada texto
// tem o nome da empresa, para o teste procurar qualquer resto da outra.

export const SENHA_DE_TESTE = 'senha-de-teste-e2e-1234';

export interface ContaDeTeste {
  chave: 'alfa' | 'beta';
  empresa: string;
  obra: string;
  despesa: string;
  diario: string;
}

export const CONTAS: readonly ContaDeTeste[] = [
  {
    chave: 'alfa',
    empresa: 'Construtora Alfa Teste',
    obra: 'Obra Alfa Teste',
    despesa: 'Cimento Alfa',
    diario: 'Laje Alfa concretada',
  },
  {
    chave: 'beta',
    empresa: 'Construtora Beta Teste',
    obra: 'Obra Beta Teste',
    despesa: 'Areia Beta',
    diario: 'Muro Beta levantado',
  },
];

/** Palavra que só aparece nos dados da conta. */
export const MARCA: Record<ContaDeTeste['chave'], string> = { alfa: 'Alfa', beta: 'Beta' };
