// Money in OBRAMED is always an integer number of cents. These functions
// convert between what a person types or reads (R$ 250.000,00) and cents.

const MAX_CENTS = Number.MAX_SAFE_INTEGER;

/**
 * Reads an amount typed in reais, the Brazilian way: "250.000,00", "250000",
 * "1.234,5" or "R$ 80,00". Returns the cents, or undefined if it is not a
 * valid number. The dot separates thousands; the comma separates cents.
 */
export function reaisToCents(text: string): number | undefined {
  const cleaned = text.replace(/^\s*R\$\s*/i, '').trim();
  // Thousands with a dot (optional, in groups of 3) and up to 2 digits after the comma.
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(cleaned);
  if (!m) return undefined;
  const wholePart = (m[1] ?? '').replaceAll('.', '');
  const cents = (m[2] ?? '').padEnd(2, '0');
  const total = Number(wholePart) * 100 + Number(cents);
  return Number.isSafeInteger(total) && total <= MAX_CENTS ? total : undefined;
}

const reaisFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 25000000 → "250.000,00" (without the "R$", which the screen shows smaller beside it). */
export function formatReais(cents: number): string {
  return reaisFormat.format(Math.abs(cents) / 100);
}
