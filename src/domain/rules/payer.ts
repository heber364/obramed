import { z } from 'zod';
import type { PixPayer } from '../billing';

// Who pays by Pix (issue 233). Checked on the server; goes only to the gateway.

function checkDigit(digits: number[], weights: number[]): number {
  const sum = digits.reduce((total, d, i) => total + d * weights[i]!, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** CPF with 11 digits and both check digits right (all-equal digits refused). */
export function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const n = [...digits].map(Number);
  const first = checkDigit(n.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = checkDigit(n.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return n[9] === first && n[10] === second;
}

/** CNPJ with 14 digits and both check digits right (all-equal digits refused). */
export function isValidCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false;
  const n = [...digits].map(Number);
  const first = checkDigit(n.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = checkDigit(n.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return n[12] === first && n[13] === second;
}

const document = z
  .string()
  .trim()
  .regex(/^[\d.\-/\s]+$/)
  .transform((v) => v.replace(/\D/g, ''))
  .refine((v) => isValidCpf(v) || isValidCnpj(v));

export const pixPayer = z.object({
  name: z.string().trim().min(2).max(100),
  document,
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
});

/** The payer from the form, or null if anything is wrong. */
export function readPixPayer(input: unknown): PixPayer | null {
  const parsed = pixPayer.safeParse(input);
  return parsed.success ? parsed.data : null;
}
