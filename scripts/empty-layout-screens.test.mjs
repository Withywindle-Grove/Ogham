// Tests for scripts/empty-layout-screens.mjs (#1242). Purposes, as sentences:
// - The setup removes old pictures and sub-folders, and keeps the folder itself.
// - A missing folder is made, not an error.
// - The Chromium config names this setup, so a dropped line shows here (CI never runs that config).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyFolder } from './empty-layout-screens.mjs';

const made = [];
afterEach(() => {
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
});
function tmp() {
  const d = mkdtempSync(join(tmpdir(), 'ls-'));
  made.push(d);
  return d;
}

describe('emptyFolder', () => {
  it('removes old files and sub-folders but keeps the folder', () => {
    const dir = join(tmp(), 'layout-screens');
    mkdirSync(join(dir, 'sub'), { recursive: true });
    writeFileSync(join(dir, 'old.png'), 'x');
    writeFileSync(join(dir, 'sub', 'older.png'), 'x');
    expect(emptyFolder(dir)).toBe(2);
    expect(existsSync(dir)).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  });
  it('makes the folder when it is missing', () => {
    const dir = join(tmp(), 'nope');
    expect(emptyFolder(dir)).toBe(0);
    expect(existsSync(dir)).toBe(true);
  });
});

describe('chromium config', () => {
  it('names the empty-layout-screens setup', () => {
    expect(readFileSync('playwright.chromium.config.ts', 'utf8')).toContain("globalSetup: './scripts/empty-layout-screens.mjs'");
  });
});
