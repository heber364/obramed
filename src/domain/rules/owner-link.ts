import type { OwnerLink } from '../entities';
import type { CompanyRepositories, LoginAttemptsRepository } from '../repositories';

// Rules for the project owner link (#15). The token is generated and hashed
// outside here (src/auth/token.ts); the domain only sees the hash.

const DAY_MS = 86_400_000;

/**
 * How long the link is valid. "Until the project is archived" also has a cap of
 * 1 year (decision by Héber); the database refuses more than that.
 */
export const VALIDITY_DAYS = {
  '90_dias': 90,
  '30_dias': 30,
  ate_arquivar: 365,
} as const;

export type Validity = keyof typeof VALIDITY_DAYS;

export const LINK_VALIDITIES = Object.keys(VALIDITY_DAYS) as Validity[];

export function validUntilFor(validity: Validity, now: Date = new Date()): Date {
  return new Date(now.getTime() + VALIDITY_DAYS[validity] * DAY_MS);
}

export function linkExpired(link: Pick<OwnerLink, 'validUntil'>, now: Date = new Date()): boolean {
  return link.validUntil.getTime() <= now.getTime();
}

/**
 * Generates the project link, revoking the previous one. Runs inside `forCompany`.
 * undefined if the project does not exist, belongs to another company or is archived.
 */
export async function buildOwnerLink(
  repos: Pick<CompanyRepositories, 'ownerLinks'>,
  projectId: string,
  tokenHash: Uint8Array,
  validity: Validity,
  now: Date = new Date(),
): Promise<OwnerLink | undefined> {
  return repos.ownerLinks.generate(projectId, tokenHash, validUntilFor(validity, now));
}

/** Archives the project and revokes the owner link in the same unit of work. */
export async function archiveProject(
  repos: Pick<CompanyRepositories, 'projects' | 'ownerLinks'>,
  projectId: string,
): Promise<boolean> {
  const archived = await repos.projects.archive(projectId);
  if (archived) await repos.ownerLinks.revoke(projectId);
  return archived;
}

/**
 * Public page limit: 60 visits per IP every 10 minutes (architect review).
 * Every response counts, including an invalid link and the preview image, so
 * that someone testing tokens in bulk does not get through.
 *
 * Photos count in a separate limit of 600: a page opens up to 30 thumbnails,
 * and counting each one in the page limit would lock the owner out on the
 * second visit. Whoever tests tokens through the photo route also hits it.
 */
export const VISITS_PER_IP = 60;
export const PHOTOS_PER_IP = 600;
export const VISIT_WINDOW_MS = 10 * 60 * 1000;

export type Visit = 'pagina' | 'foto';

/** Records the visit and says whether it still fits in the limit. */
export async function visitWithinLimit(
  repo: LoginAttemptsRepository,
  ip: string,
  now: Date = new Date(),
  visit: Visit = 'pagina',
): Promise<boolean> {
  const visits = await repo.recordAndCount(
    visit === 'foto' ? `link-foto:${ip}` : `link:${ip}`,
    new Date(now.getTime() - VISIT_WINDOW_MS),
  );
  return visits <= (visit === 'foto' ? PHOTOS_PER_IP : VISITS_PER_IP);
}

/**
 * Headers of every response under /d/*. no-referrer is the most important: the
 * token is in the URL and the footer leads to the landing page.
 */
export const LINK_HEADERS: Readonly<Record<string, string>> = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};
