// Test environment (Vercel preview), issue 136. Pure helpers, no `server-only`,
// so `next.config.ts` can use them. VERCEL_ENV is set by Vercel on each deployment
// (production, preview or development); locally it does not exist.
//
// It is read straight from process.env, not through `@/lib/env`: that module
// validates DATABASE_URL too, and the static pages are built without it on the
// preview build. VERCEL_ENV is still declared (optional) in `@/lib/env`.

/** True only on the Vercel preview deployment. */
export function isPreviewEnvironment(vercelEnv: string | undefined = process.env.VERCEL_ENV): boolean {
  return vercelEnv === 'preview';
}

/** Keeps search engines away from the test copy of the app. None in production. */
export function previewRobotsHeaders(
  vercelEnv: string | undefined = process.env.VERCEL_ENV,
): { key: string; value: string }[] {
  return isPreviewEnvironment(vercelEnv) ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : [];
}
