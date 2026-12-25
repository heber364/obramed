import { CATEGORIES } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import type { Filtro } from './load';

// Chips de categoria do Financeiro, depois do "Todas". Ficam aqui para a tela e
// o esqueleto de carregamento mostrarem os mesmos (issue 129).

export const CHIPS: { filtro: Filtro; rotulo: string }[] = [
  ...CATEGORIES.despesa.map((c) => ({
    filtro: { tipo: 'despesa' as const, categoria: c.value },
    rotulo: c.value === 'outros' ? T.chips.otherExpenses : c.label,
  })),
  ...CATEGORIES.receita.map((c) => ({
    filtro: { tipo: 'receita' as const, categoria: c.value },
    rotulo: c.value === 'outros' ? T.chips.otherIncome : c.label,
  })),
];
