import type { Lancamento } from '@/dominio/entidades';
import { rotuloDaCategoria } from '@/dominio/regras/lancamentos';
import { formatarData, hojeEmSaoPaulo } from '@/lib/datas';
import { formatarReais } from '@/lib/dinheiro';

// Textos das telas de dinheiro. Funções puras, testadas em
// tests/unit/textos-dinheiro.test.ts. O sinal vai no texto; a cor só reforça.

/** "−R$ 1.480,00" ou "+R$ 50.000,00". */
export function valorComSinal(l: Pick<Lancamento, 'tipo' | 'valorCentavos'>): string {
  return `${l.tipo === 'receita' ? '+' : '−'}R$ ${formatarReais(l.valorCentavos)}`;
}

/** "Despesa" ou "Receita". */
export function nomeDoTipo(l: Pick<Lancamento, 'tipo'>): string {
  return l.tipo === 'receita' ? 'Receita' : 'Despesa';
}

/** "R$ 1.480,00 · Material · 10/12/2026 · Cimento" (sem descrição, só os três primeiros). */
export function resumoDoLancamento(
  l: Pick<Lancamento, 'tipo' | 'categoria' | 'valorCentavos' | 'data' | 'descricao'>,
): string {
  return [
    `R$ ${formatarReais(l.valorCentavos)}`,
    rotuloDaCategoria(l.tipo, l.categoria),
    formatarData(l.data),
    l.descricao,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "Ana, em 16/12/2026" ou "Em 16/12/2026" quando o nome não está mais disponível. */
export function quemEQuando(nome: string | null, instante: Date): string {
  // O instante está em UTC; a data mostrada é a de São Paulo.
  const data = formatarData(hojeEmSaoPaulo(instante));
  return nome ? `${nome}, em ${data}` : `Em ${data}`;
}
