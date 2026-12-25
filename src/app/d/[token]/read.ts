import 'server-only';
import { cache } from 'react';
import { z } from 'zod';
import { hashLinkToken, LINK_TOKEN_FORMAT } from '@/auth/token';
import type { OwnerLinkProject } from '@/domain/entities';
import { dados } from '@/infra/data';
import { isValidDate } from '@/lib/dates';

// Leitura da página do dono (#15): sem sessão. O formato do token é conferido
// com zod antes de ir ao banco, e o banco só recebe o hash. Link vencido,
// revogado, errado ou de obra arquivada dão todos undefined.

const tokenSchema = z.string().regex(LINK_TOKEN_FORMAT);

export function hashDoToken(token: string): Buffer | undefined {
  const t = tokenSchema.safeParse(token);
  return t.success ? hashLinkToken(t.data) : undefined;
}

export function diaAntesValido(antes: unknown): string | undefined {
  return typeof antes === 'string' && isValidDate(antes) ? antes : undefined;
}

/** Uma ida ao banco por requisição, dividida entre a página e os metadados. */
export const obraDoToken = cache(
  async (token: string, antes?: string): Promise<OwnerLinkProject | undefined> => {
    const hash = hashDoToken(token);
    if (!hash) return undefined;
    return dados().publicReader.projectForLink(hash, antes);
  },
);
