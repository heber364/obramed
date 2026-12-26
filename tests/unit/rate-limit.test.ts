import { describe, expect, it } from 'vitest';
import { MAX_PER_EMAIL, canTryLogin, recordLoginFailure, clearLoginFailures } from '@/auth/rate-limit';
import { createMemoryData } from '@/infra/memory/memory-data';

describe('login attempt limit', () => {
  it('blocks the email after the maximum of failures and releases on clearing', async () => {
    const { loginAttempts: loginAttempts } = createMemoryData();
    for (let i = 0; i < MAX_PER_EMAIL; i++) {
      expect(await canTryLogin(loginAttempts, 'a@b.com', '1.1.1.1')).toBe(true);
      await recordLoginFailure(loginAttempts, 'a@b.com', '1.1.1.1');
    }
    expect(await canTryLogin(loginAttempts, 'a@b.com', '1.1.1.1')).toBe(false);
    expect(await canTryLogin(loginAttempts, 'outro@b.com', '2.2.2.2')).toBe(true);
    await clearLoginFailures(loginAttempts, 'a@b.com');
    expect(await canTryLogin(loginAttempts, 'a@b.com', '1.1.1.1')).toBe(true);
  });
});
