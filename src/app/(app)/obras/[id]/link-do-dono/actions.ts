'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { generateLinkToken, hashLinkToken } from '@/auth/token';
import { LINK_VALIDITIES, buildOwnerLink } from '@/domain/rules/owner-link';
import { data } from '@/infra/data';
import { requestOrigin, type ScreenLink } from './link-helpers';

// Owner link (#15): requireSession(), zod and data().forCompany(). A project from another
// company, archived or with an invalid id gives the same failure. The token only exists here
// and in the response to the engineer; the database keeps the hash.

const generateSchema = z.object({
  obraId: z.uuid(),
  validade: z.enum(LINK_VALIDITIES),
});

export type GenerateResponse = { ok: true; url: string; link: ScreenLink } | { ok: false };

export async function generateLink(form: FormData): Promise<GenerateResponse> {
  const session = await requireSession();
  const request = generateSchema.safeParse({ obraId: form.get('obraId'), validade: form.get('validade') });
  if (!request.success) return { ok: false };
  const h = await headers();
  const origin = requestOrigin(h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
  if (!origin) return { ok: false };

  const token = generateLinkToken();
  const link = await data().forCompany(session, (repos) =>
    buildOwnerLink(repos, request.data.obraId, hashLinkToken(token), request.data.validade),
  );
  if (!link) return { ok: false };
  revalidatePath(`/obras/${request.data.obraId}`, 'layout');
  return {
    ok: true,
    url: `${origin}/d/${token}`,
    link: {
      validUntil: link.validUntil.toISOString(),
      createdAt: link.createdAt.toISOString(),
      createdByName: link.createdByName,
    },
  };
}

const projectSchema = z.uuid();

export async function revokeLink(projectId: string): Promise<{ ok: boolean }> {
  const session = await requireSession();
  const id = projectSchema.safeParse(projectId);
  if (!id.success) return { ok: false };
  const revoked = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(id.data);
    if (!project || project.archivedAt) return false;
    return repos.ownerLinks.revoke(id.data);
  });
  if (revoked) revalidatePath(`/obras/${id.data}`, 'layout');
  return { ok: revoked };
}
