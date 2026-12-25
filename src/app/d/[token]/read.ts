import 'server-only';
import { cache } from 'react';
import { z } from 'zod';
import { hashLinkToken, LINK_TOKEN_FORMAT } from '@/auth/token';
import type { OwnerLinkProject } from '@/domain/entities';
import { data } from '@/infra/data';
import { isValidDate } from '@/lib/dates';

// Reading the owner page (issue 15): no session. The token format is checked with
// zod before going to the database, and the database only receives the hash. An expired,
// revoked, wrong or archived-project link all give undefined.

const tokenSchema = z.string().regex(LINK_TOKEN_FORMAT);

export function hashOfToken(token: string): Buffer | undefined {
  const t = tokenSchema.safeParse(token);
  return t.success ? hashLinkToken(t.data) : undefined;
}

export function dayBeforeValid(before: unknown): string | undefined {
  return typeof before === 'string' && isValidDate(before) ? before : undefined;
}

/** One trip to the database per request, shared between the page and the metadata. */
export const tokenProject = cache(
  async (token: string, before?: string): Promise<OwnerLinkProject | undefined> => {
    const hash = hashOfToken(token);
    if (!hash) return undefined;
    return data().publicReader.projectForLink(hash, before);
  },
);
