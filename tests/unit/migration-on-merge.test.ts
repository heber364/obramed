// Release flow (#149). The production migration runs on its own when a release
// (or hotfix) PR that Héber merges by hand lands on main: a merge made by a
// person is a push, and "Migrate production database" fires on pushes to main that
// change db/migrations/. A merge made with GITHUB_TOKEN would not fire it, so
// the auto-merge must never merge into main. If one of these rules changes
// without the others, production stops migrating or gets unreviewed code.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (file: string) => readFileSync(path.join(ROOT, '.github', 'workflows', file), 'utf8');
const withoutComments = (workflow: string) =>
  workflow
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');

/** The workflow's `on:` block, up to the next top-level key. */
function triggers(workflow: string): string {
  const start = workflow.search(/^on:\s*$/m);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = workflow.slice(start + 'on:'.length);
  const end = rest.search(/^\S/m);
  return end === -1 ? rest : rest.slice(0, end);
}

describe('production migration on merge', () => {
  const migrate = read('migrate-production.yml');
  const on = triggers(migrate);

  it('fires on pushes to main that change db/migrations/', () => {
    expect(on).toMatch(/^ {2}push:\n {4}branches: \[main\]\n {4}paths: \['db\/migrations\/\*\*'\]$/m);
  });

  it('can still be run by hand', () => {
    expect(on).toMatch(/^ {2}workflow_dispatch:/m);
  });

  it('the job accepts the push event from main', () => {
    expect(migrate).toContain("(github.event_name == 'push' && github.ref == 'refs/heads/main')");
  });
});

describe('auto-merge never reaches main', () => {
  const autoMerge = withoutComments(read('auto-merge.yml'));

  it('only looks for PRs to preview and checks the base again', () => {
    expect(autoMerge).toMatch(/^ {6}BASE: preview$/m);
    expect(autoMerge).toContain('-f base="$BASE"');
    expect(autoMerge).toContain('"$(jq -r .base.ref <<<"$pr")" != "$BASE"');
    expect(autoMerge).not.toMatch(/base=main|BASE: main/);
  });

  it('holds CI and agent rules for Héber', () => {
    const pattern = new RegExp(/SENSITIVE_PATHS: '([^']+)'/.exec(autoMerge)?.[1] ?? '$^');
    for (const file of ['.github/workflows/ci.yml', '.claude/agents/developer.md', 'CLAUDE.md']) {
      expect(pattern.test(file)).toBe(true);
    }
    // Everything else goes to preview on its own; production waits for the release.
    expect(pattern.test('db/migrations/0013_new.sql')).toBe(false);
    expect(pattern.test('src/app/page.tsx')).toBe(false);
  });

  it('never deletes the long-lived branches', () => {
    expect(autoMerge).toMatch(/main \| preview\) ;;/);
  });

  it('dispatches the test database migration after a merge', () => {
    expect(autoMerge).toContain('actions/workflows/preview.yml/dispatches');
  });
});

describe('release', () => {
  const release = withoutComments(read('release.yml'));

  it('fires on PRs to main and publishes only merged ones', () => {
    expect(triggers(release)).toMatch(/^ {2}pull_request:\n {4}branches: \[main\]$/m);
    expect(release).toContain("github.event.action == 'closed' && github.event.pull_request.merged == true");
  });

  it('accepts only "Release vX.Y.Z" titles from preview or hotfix branches', () => {
    expect(release).toContain('^Release\\ v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$');
    expect(release).toContain('"$HEAD" == preview');
    expect(release).toContain('^hotfix/[0-9]+-[a-z0-9-]+$');
  });

  it('does not check out or run code from the PR', () => {
    expect(release).not.toMatch(/actions\/checkout|npm /);
    // PR text reaches the shell only through env, never inline.
    const runBlocks = release
      .split(/^ {8}run: \|$/m)
      .slice(1)
      .join('\n');
    expect(runBlocks).not.toContain('${{');
  });
});
