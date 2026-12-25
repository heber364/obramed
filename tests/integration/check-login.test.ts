import { describe, expect, it } from 'vitest';
import { verifyAppLogin } from '../../scripts/check-app-login';

describe('application login check', () => {
  it('accepts the app login', async () => {
    expect(await verifyAppLogin(process.env.DATABASE_URL!)).toEqual([]);
  });

  it('refuses the migration login, which owns the tables and ignores RLS', async () => {
    const problems = await verifyAppLogin(process.env.MIGRATION_DATABASE_URL!);
    expect(problems.length).toBeGreaterThan(0);
  });
});
