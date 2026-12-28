/**
 * Guard against the wrong URL: in the test environment (preview), the migration and
 * the login check receive the production Neon endpoint in FORBIDDEN_ENDPOINT and
 * stop if the URL points to it. So a production URL pasted by mistake in place of
 * the test one never runs a PR migration in production.
 *
 * On Neon, the pooler and the direct host of the same database only differ by "-pooler":
 * ep-abc-123-pooler.sa-east-1.aws.neon.tech and ep-abc-123.sa-east-1.aws.neon.tech.
 * That is why the comparison uses the endpoint (ep-abc-123), not the whole host.
 * The endpoint is not a secret: it shows in the Neon dashboard and grants no access.
 */

/** Endpoint of a Neon host, URL or endpoint, in lowercase and without "-pooler". */
export function neonEndpoint(value: string): string {
  let host = value.trim().toLowerCase();
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname;
    } catch {
      return '';
    }
  }
  const first = host.split('.')[0] ?? '';
  return first.replace(/-pooler$/, '');
}

/**
 * Stops with an error if `url` points to the forbidden endpoint. With no forbidden endpoint
 * (production, CI and local machine), it does nothing.
 */
export function checkDatabaseAllowed(url: string, forbidden: string | undefined): void {
  if (!forbidden?.trim()) return;
  const target = neonEndpoint(url);
  const blocked = neonEndpoint(forbidden);
  if (!blocked) throw new Error('FORBIDDEN_ENDPOINT does not look like a Neon endpoint');
  if (!target || target === blocked) {
    throw new Error('This URL points to the forbidden (production) database. Nothing was done.');
  }
}
