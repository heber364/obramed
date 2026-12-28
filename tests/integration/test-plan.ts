/**
 * Turns Pro on in a test company (issue 75). The app does not change the plan (it only reads
 * subscriptions); in production the webhook changes it. In the tests, the database owner
 * (MIGRATION_DATABASE_URL) plays the webhook. Only for TEST databases.
 */
import { Client } from 'pg';

async function withOwner<T>(perform: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL! });
  await client.connect();
  try {
    return await perform(client);
  } finally {
    await client.end();
  }
}

/** Pro pago até daqui a 30 dias. */
export function enablePro(companyId: string): Promise<void> {
  return withOwner(async (c) => {
    await c.query(
      `update subscriptions set plan = 'pro', status = 'ativa', paid_until = now() + interval '30 days',
              updated_at = now()
        where company_id = $1`,
      [companyId],
    );
  });
}

/** Changes the subscription by hand, as the webhook would. */
export function changeSubscription(
  companyId: string,
  fields: {
    plan: 'free' | 'pro';
    status: string | null;
    trial_ends_at?: string | null;
    paid_until?: string | null;
  },
): Promise<void> {
  return withOwner(async (c) => {
    await c.query(
      `update subscriptions set plan = $2::plan, status = $3::subscription_status,
              trial_ends_at = $4::timestamptz, paid_until = $5::timestamptz, updated_at = now()
        where company_id = $1`,
      [companyId, fields.plan, fields.status, fields.trial_ends_at ?? null, fields.paid_until ?? null],
    );
  });
}
