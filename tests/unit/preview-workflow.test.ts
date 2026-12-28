// The test environment workflow (.github/workflows/preview.yml) runs code from
// the preview branch with the test database secrets. These rules keep it away
// from production (#149: it now runs on pushes to preview).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const preview = readFileSync(path.join(ROOT, '.github', 'workflows', 'preview.yml'), 'utf8');
const withoutComments = preview
  .split('\n')
  .filter((line) => !line.trimStart().startsWith('#'))
  .join('\n');

describe('preview workflow', () => {
  it('uses the preview environment and never the production one', () => {
    expect(withoutComments).toMatch(/^ {4}environment: preview$/m);
    expect(withoutComments).not.toMatch(/producao/);
  });

  it('reads only secrets named for the preview', () => {
    const secrets = [...withoutComments.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1]);
    expect(secrets.length).toBeGreaterThan(0);
    for (const name of secrets) expect(name).toMatch(/^PREVIEW_/);
  });

  it('turns on the production endpoint guard in the check, the migration and the login check', () => {
    const guards = withoutComments.match(/FORBIDDEN_ENDPOINT: \$\{\{ vars\.ENDPOINT_DE_PRODUCAO \}\}/g) ?? [];
    expect(guards.length).toBeGreaterThanOrEqual(3);
    expect(withoutComments).toContain('*"$FORBIDDEN_ENDPOINT"*)');
  });

  it('runs only on the preview branch', () => {
    expect(withoutComments).toMatch(/^ {2}push:\n {4}branches: \[preview\]$/m);
    expect(withoutComments).toContain("if: github.ref == 'refs/heads/preview'");
    expect(withoutComments).not.toMatch(/refs\/heads\/main|branches: \[[^\]]*main/);
  });

  it('never pushes to a branch and only reads the repository', () => {
    expect(withoutComments).not.toContain('git push');
    expect(withoutComments).not.toMatch(/contents: write|statuses: write/);
  });
});
