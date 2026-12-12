// Tests for scripts/empty-layout-screens.mjs (#1242). Purposes, as sentences:
// - The setup removes old pictures and sub-folders, and keeps the folder itself.
// - A missing folder is made, not an error.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyFolder } from './empty-layout-screens.mjs';

describe('emptyFolder', () => {
  it('removes old files and sub-folders but keeps the folder', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'ls-')), 'layout-screens');
    mkdirSync(join(dir, 'sub'), { recursive: true });
    writeFileSync(join(dir, 'old.png'), 'x');
    writeFileSync(join(dir, 'sub', 'older.png'), 'x');
    expect(emptyFolder(dir)).toBe(2);
    expect(existsSync(dir)).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  });
  it('makes the folder when it is missing', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'ls-')), 'nope');
    expect(emptyFolder(dir)).toBe(0);
    expect(existsSync(dir)).toBe(true);
  });
});
