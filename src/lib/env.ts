import 'server-only';
import { z } from 'zod';

// Reads and validates the environment variables once, on first read. If
// something is missing, it stops with zod's clear message. Nothing here is
// exposed to the browser (no NEXT_PUBLIC_ prefix).
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().startsWith('postgres'),
  // Set by Vercel on each deployment. "preview" shows the test-environment strip and
  // asks search engines not to index (issue 136). Absent locally.
  VERCEL_ENV: z.enum(['production', 'preview', 'development']).optional().catch(undefined),
  // Private Vercel Blob for photos (issue 13). Optional: with neither set, in
  // production the photo upload answers that it is not turned on yet.
  BLOB_READ_WRITE_TOKEN: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  BLOB_STORE_ID: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  // Pro billing through the Asaas sandbox (issue 79). Optional: without the
  // key, the screens say the subscription is not turned on yet; without the
  // token, the webhook answers 503. Héber sets both on Vercel as Sensitive.
  ASAAS_API_KEY: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  ASAAS_WEBHOOK_TOKEN: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  // Email confirmation with a 6-digit code (issue 211). Off by default: while there
  // is no own domain, Resend only delivers to Héber, so requiring it in production
  // would block every other sign-up. "true" only on the Vercel Preview.
  EMAIL_VERIFICATION_REQUIRED: z
    .string()
    .optional()
    .transform((v) => v?.trim().toLowerCase() === 'true'),
  // Email through Resend (issue 210). Optional: without the key, the in-memory
  // adapter is used (local and CI). While there is no own domain, Resend only
  // sends from onboarding@resend.dev to the account owner, so the allow-list
  // (comma-separated) keeps every other address from being sent. Unset or blank
  // means no filter. Héber sets the key on Vercel as Sensitive, Preview only.
  RESEND_API_KEY: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  EMAIL_FROM: z
    .string()
    .optional()
    .transform((v) => v || 'OBRAMED <onboarding@resend.dev>'),
  EMAIL_ALLOWED_RECIPIENTS: z
    .string()
    .optional()
    .transform((v) => {
      const list = (v ?? '')
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);
      return list.length > 0 ? list : undefined;
    }),
});

type Env = z.infer<typeof schema>;

let loaded: Env | undefined;

/**
 * The variables are validated on first read, not when the module loads.
 * `next build` loads the routes to collect their configuration, and the
 * Vercel preview build has no DATABASE_URL (it only exists in Production).
 * Validating on load broke every preview build. On the first request that
 * uses `env`, a missing variable still stops with zod's message.
 */
export const env: Readonly<Env> = new Proxy({} as Env, {
  get(_target, key) {
    loaded ??= schema.parse(process.env);
    return loaded[key as keyof Env];
  },
});
