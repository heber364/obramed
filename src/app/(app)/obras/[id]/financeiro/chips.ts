import { CATEGORIAS } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import type { Filtro } from './load';

// Chips de categoria do Financeiro, depois do "Todas". Ficam aqui para a tela e
// o esqueleto de carregamento mostrarem os mesmos (issue 129).

export const CHIPS: { filtro: Filtro; rotulo: string }[] = [
  ...CATEGORIAS.despesa.map((c) => ({
    filtro: { tipo: 'despesa' as const, categoria: c.valor },
    rotulo: c.valor === 'outros' ? T.chips.otherExpenses : c.rotulo,
  })),
  ...CATEGORIAS.receita.map((c) => ({
    filtro: { tipo: 'receita' as const, categoria: c.valor },
    rotulo: c.valor === 'outros' ? T.chips.otherIncome : c.rotulo,
  })),
];
