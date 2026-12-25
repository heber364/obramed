import { MAX_AMOUNT_CENTS } from '@/domain/rules/entries';

// Amount keypad: the person types by the cents. 1, 4, 8, 0, 0 gives
// R$ 148,00; one more 0 gives R$ 1.480,00. Pure function, the same for the on-screen
// keypad and the physical keyboard.

export type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | 'apagar';

export function isKey(text: string): text is Key {
  return /^(\d|00|apagar)$/.test(text);
}

/** New amount in cents after the key. Going over the ceiling changes nothing. */
export function applyKey(cents: number, key: Key): number {
  if (key === 'apagar') return Math.floor(cents / 10);
  const next = key === '00' ? cents * 100 : cents * 10 + Number(key);
  return next <= MAX_AMOUNT_CENTS ? next : cents;
}
