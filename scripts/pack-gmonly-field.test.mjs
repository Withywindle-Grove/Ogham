// Tests that the pack checker reads a gmOnly naming one labelled field ("fields.<label>") as 07 says (#179; G-70,
// ruled 2026-11-02, built #310): that field alone is kept from players, so the checker has nothing to say about it,
// and an author never hides the whole `fields` block to quiet it. The app's split agrees
// (supabase/migrations/20261130200000_g70_one_hidden_field.sql). Invented packs only.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** An invented supplement with one item whose fields and gmOnly are given. */
const withItem = (fields, gmOnly) => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'fen-keys', name: 'Fen keys', kind: 'supplement' },
  items: [{ id: 'eel-key', name: 'Eel-bone key', fields, gmOnly }],
});

/** Runs npm run pack:check on a pack, as the command does; returns what it printed and its exit code. */
const check = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-gmonly-field-'));
  const path = join(dir, 'fen-keys.pack.json');
  writeFileSync(path, JSON.stringify(file));
  const out = spawnSync('node', ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return { out: out.stdout, code: out.status };
};

describe('an item hiding one labelled field (#179)', () => {
  // Purpose: an item hiding one plain labelled field ("fields.Opens", not a fact's label), while its other field
  // reaches players, is read as hiding that field: the checker says nothing about it and passes.
  it('says nothing about "fields.Opens" on an item that has an Opens field', () => {
    const { out, code } = check(withItem({ Opens: 'The sluice gate', Weight: 'Light' }, ['fields.Opens']));
    expect(out).not.toContain('nothing is hidden');
    expect(out).not.toContain('fields.Opens');
    expect(code).toBe(0);
  });

  // Purpose: a label with a space in it ("fields.Found in") is read letter for letter, as 07 says.
  it('reads a label with a space in it', () => {
    const { out, code } = check(withItem({ 'Found in': 'The reed loft', Weight: 'Light' }, ['fields.Found in']));
    expect(out).not.toContain('nothing is hidden');
    expect(code).toBe(0);
  });

  // Purpose: the one case that still hides nothing, a label the item's fields don't hold (a wrong letter case), keeps
  // its warning, so the right words stay for the wrong case only.
  it('still warns on a label the item does not hold', () => {
    const { out } = check(withItem({ Opens: 'The sluice gate' }, ['fields.opens']));
    expect(out).toContain('  - items: "Eel-bone key" hides "fields.opens", but it has no field labelled "opens", so nothing is hidden. Name one of its own fields\' labels, like "fields.Opens".');
  });
});
