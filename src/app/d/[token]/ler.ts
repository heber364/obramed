import 'server-only';
import { cache } from 'react';
import { z } from 'zod';
import { hashDoTokenDoLink, FORMATO_DO_TOKEN_DO_LINK } from '@/auth/token';
import type { ObraDoLink } from '@/dominio/entidades';
import { dados } from '@/infra/dados';
import { ehDataValida } from '@/lib/datas';

// Leitura da página do dono (#15): sem sessão. O formato do token é conferido
// com zod antes de ir ao banco, e o banco só recebe o hash. Link vencido,
// revogado, errado ou de obra arquivada dão todos undefined.

const tokenSchema = z.string().regex(FORMATO_DO_TOKEN_DO_LINK);

export function hashDoToken(token: string): Buffer | undefined {
  const t = tokenSchema.safeParse(token);
  return t.success ? hashDoTokenDoLink(t.data) : undefined;
}

export function diaAntesValido(antes: unknown): string | undefined {
  return typeof antes === 'string' && ehDataValida(antes) ? antes : undefined;
}

/** Uma ida ao banco por requisição, dividida entre a página e os metadados. */
export const obraDoToken = cache(async (token: string, antes?: string): Promise<ObraDoLink | undefined> => {
  const hash = hashDoToken(token);
  if (!hash) return undefined;
  return dados().publico.obraDoLink(hash, antes);
});
