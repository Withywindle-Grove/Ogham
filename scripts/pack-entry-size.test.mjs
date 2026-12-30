// The pack checker on an entry over 256 KB (#1609): an error for every kind but a rules set, which gets a note. Invented
// content only. Each test's purpose is its first comment line.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { entrySizeErrors, entrySizeNotes, jsonbBytes, MAX_ENTRY_BYTES } from './pack-entry-size.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = (kind, notes) => ({ kind, packEntryId: 'reed', name: 'Reed', data: { id: 'reed', name: 'Reed', notes } });
const REST = jsonbBytes({ kind: 'item', pack_entry_id: 'reed', name: 'Reed', data: entry('item', '').data });

/** Runs the checker on a pack written to a folder of its own. */
const runOn = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'entry-size-'));
  try {
    const path = join(dir, 'fen.pack.json');
    writeFileSync(path, JSON.stringify(file));
    return spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), path], { cwd: CHECKOUT, encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const LONG = 'Reeds. '.repeat(45_000);
const FEN = { format: 'tabletop-pack', formatVersion: 4, meta: { id: 'fen-reeds', name: 'Fen reeds', version: '1', kind: 'setting' } };

describe('an entry over 256 KB', () => {
  it('is an error one byte over, with its kind and size, and none at the limit', () => {
    // Purpose: the limit is the largest size allowed, counted in bytes, not letters.
    expect(entrySizeErrors([entry('item', 'x'.repeat(MAX_ENTRY_BYTES - REST))])).toEqual([]);
    expect(entrySizeErrors([entry('item', 'x'.repeat(MAX_ENTRY_BYTES - REST + 1))])).toEqual([`item "reed": 257 KB; one entry can be at most 256 KB, so the app can't import this pack.`]);
    expect(entrySizeErrors([entry('item', 'é'.repeat(MAX_ENTRY_BYTES / 2))])).toHaveLength(1);
  });

  it('is an error for a map of many numbers, though its text is short', () => {
    // Purpose: the size is the database's, which holds a number in about five times its text (exact against the
    // database: supabase/tests/db-1609-pack-size-limit.test.ts).
    const map = { ...entry('map', ''), data: { shapes: Array.from({ length: 4_800 }, (_, n) => [n % 90, n % 60, 3, 2]) } };
    expect(JSON.stringify(map).length).toBeLessThan(MAX_ENTRY_BYTES / 4);
    expect(entrySizeErrors([map])).toEqual([expect.stringMatching(/^map "reed": 263 KB; /)]);
  });

  it('is a note for a rules set, never an error', () => {
    // Purpose: a rules set over the limit imports, so the checker must not refuse it.
    const rules = [entry('rulesSet', 'x'.repeat(900 * 1024)), entry('rulesSet', 'short')];
    expect(entrySizeErrors(rules)).toEqual([]);
    expect(entrySizeNotes(rules)).toEqual([expect.stringMatching(/^rulesSet "reed": 901 KB, .*gmReference panels may move to the top level/)]);
    expect(entrySizeNotes([entry('item', 'x'.repeat(900 * 1024))])).toEqual([]);
  });

  it('fails the check of the file; the same words in a panel of the rules set pass with the note', () => {
    // Purpose: the checker's exit code and printed lines say what the import will do.
    const refused = runOn({ ...FEN, items: [{ id: 'reed', name: 'Reed', category: 'gear', notes: LONG }] });
    expect(refused.stdout).toContain('item "reed": 308 KB; one entry can be at most 256 KB');
    expect(refused.status).toBe(1);
    const passed = runOn({ ...FEN, rulesSets: [{ id: 'fen-rules', name: 'Fen rules', gmReference: [{ id: 'reeds', title: 'Reeds', gmOnly: true, entries: [{ heading: 'Reeds', text: LONG }] }] }] });
    expect(passed.stdout).toContain('rulesSet "fen-rules": 308 KB');
    expect(passed.status).toBe(0);
  });
});
