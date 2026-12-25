// Issue 130: the project screens stay 30 seconds in the open app's memory, and
// no screen or data goes to the device storage (a construction-site phone is often
// shared by more than one person).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../../next.config';

const ROOT_DIR = path.resolve(__dirname, '../..');

function files(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(path.join(folder, e.name)) : [path.join(folder, e.name)],
  );
}

describe('project tabs cache', () => {
  it('keeps the dynamic screens for 30 seconds, with the reason in next.config', () => {
    expect(config.experimental?.staleTimes).toEqual({ dynamic: 30 });
    const font = readFileSync(path.join(ROOT_DIR, 'next.config.ts'), 'utf8');
    const before = font.slice(0, font.indexOf('staleTimes'));
    expect(before).toMatch(/issue 130/);
    expect(before).toMatch(/troca-de-conta/);
  });

  it('nothing goes to localStorage, sessionStorage or IndexedDB', () => {
    const usages = files(path.join(ROOT_DIR, 'src'))
      .filter((f) => /\.(ts|tsx|js|jsx)$/.test(f))
      .filter((f) => /\b(localStorage|sessionStorage|indexedDB)\b/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(ROOT_DIR, f));
    expect(usages).toEqual([]);
  });

  it('signing out is still a Server Action that deletes the cookie', () => {
    // This is what makes Next clear the screens memory on sign-out. The end-to-end test
    // checks the effect in the browser.
    const actions = readFileSync(path.join(ROOT_DIR, 'src/auth/actions.ts'), 'utf8');
    expect(actions.startsWith("'use server'")).toBe(true);
    expect(actions).toMatch(/export async function signOut\(\)[\s\S]*?endSession\(\)/);
    const session = readFileSync(path.join(ROOT_DIR, 'src/auth/session.ts'), 'utf8');
    expect(session).toMatch(/export async function endSession[\s\S]*?jar\.delete\(SESSION_COOKIE\)/);
  });
});
