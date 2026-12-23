// Dinheiro no OBRAMED é sempre inteiro em centavos. Estas funções convertem
// entre o que a pessoa digita ou lê (R$ 250.000,00) e os centavos.

const MAXIMO_CENTAVOS = Number.MAX_SAFE_INTEGER;

/**
 * Lê um valor digitado em reais, no jeito brasileiro: "250.000,00", "250000",
 * "1.234,5" ou "R$ 80,00". Devolve os centavos, ou undefined se não for um
 * número válido. Ponto é separador de milhar; vírgula, de centavos.
 */
export function reaisParaCentavos(texto: string): number | undefined {
  const limpo = texto.replace(/^\s*R\$\s*/i, '').trim();
  // Milhares com ponto (opcional, em grupos de 3) e até 2 casas depois da vírgula.
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(limpo);
  if (!m) return undefined;
  const inteiros = (m[1] ?? '').replaceAll('.', '');
  const centavos = (m[2] ?? '').padEnd(2, '0');
  const total = Number(inteiros) * 100 + Number(centavos);
  return Number.isSafeInteger(total) && total <= MAXIMO_CENTAVOS ? total : undefined;
}

const formatoReais = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 25000000 → "250.000,00" (sem o "R$", que a tela mostra menor ao lado). */
export function formatarReais(centavos: number): string {
  return formatoReais.format(Math.abs(centavos) / 100);
}
