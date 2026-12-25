import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Bug 222: on iPhone (WebKit) the discard notice of the Post sheet opened stretched to the
// whole screen height. The notice was a <dialog> nested inside the tall sheet <dialog>, and
// its grid had no height of its own, so the rows stretched. WebKit does not run here (the
// Playwright project is Chromium), so these tests guard the two causes in the source.

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const sheet = readFileSync(path.join(ROOT, 'src/app/(app)/obras/[id]/lancar/entry-sheet.tsx'), 'utf8');
const css = readFileSync(path.join(ROOT, 'src/app/components.css'), 'utf8');

describe('discard notice of the Post sheet (bug 222)', () => {
  it('is a sibling of the sheet dialog, not nested inside it', () => {
    const noticeAt = sheet.indexOf('className="aviso-de-descarte"');
    expect(noticeAt).toBeGreaterThan(0);
    const before = sheet.slice(0, noticeAt);
    const opened = (before.match(/<dialog\b/g) ?? []).length;
    const closed = (before.match(/<\/dialog>/g) ?? []).length;
    // Every <dialog> opened before the notice is already closed, except the notice's own tag.
    expect(opened - closed).toBe(1);
  });

  it('sizes to its content, with no stretched grid rows', () => {
    const rule = /\.aviso-de-descarte \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('height: fit-content;');
    expect(rule).toContain('align-content: start;');
    expect(rule).toMatch(/max-height: calc\(100dvh/);
    expect(rule).toContain('overflow-y: auto;');
  });
});
