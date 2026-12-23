// PF7 of spec pack-format-for-the-scene (#1563): the pack checker's notes on a hook's giver, a rumours table's roll
// line and the adventuring mark, run on the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json
// (the test seam, pfs-1). Every name is invented. Counts only this row's notes: other rows add their own to the pack.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hookRumourNotes } from './pack-pf7-hooks-rumours.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(CHECKOUT, 'scripts', 'fixtures', 'pack-format-for-the-scene.fixture.json');
const pack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });

describe('the checker on the test pack (PF7)', () => {
  // Purpose: pack:check prints a note for each wrong hook giver, the rumours table with no roll line, a suits or a
  // giver not in its shape and a rulesFor the app doesn't know; none for the hooks and table written right,
  // and the exit code stays 0.
  it('notes each wrong hook, rumours table and mark, and only those, with exit code 0', () => {
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    for (const note of [
      'adventureHooks: "sl-both-givers": has both giverNpcId and giver; the person is the giver and giver is not read. Keep one.',
      'adventureHooks: "sl-far-giver": giver.placeId "sl-nowhere" isn\'t a place in this pack; the giver is read with no place.',
      'tables: "sl-quiet-rumours": a rumours table should have a description, its roll line in the book\'s words',
      'adventureHooks: "sl-nameless-giver": giver should be { "name", "role"?, "placeId"? }, with a name; it reads as no giver.',
      'adventureHooks: "sl-odd-suits": suits should be words or { "blocks": [ … ] }; it is left out.',
      'gmReference: "sl-odd-mark": rulesFor "weather" isn\'t a mark the app knows; the marks are "gear", "adventuring" and "character". It is read as no mark.',
    ])
      expect(result.stdout).toContain(note);
    for (const right of ['"sl-lost-lamp"', '"sl-ferry-call"', '"sl-fen-rumours"', '"sl-adventuring"']) expect(result.stdout).not.toContain(right);
    expect(hookRumourNotes(pack())).toHaveLength(3);
  });

  // Purpose: the notes come from what the pack writes: with the giverNpcId gone, the hook with both is no longer
  // named, and with a description the rumours table is not; a pack with no hooks or tables has none.
  it('names nothing once each is written right', () => {
    const fixed = pack();
    delete fixed.adventureHooks.find((h) => h.id === 'sl-both-givers').giverNpcId;
    fixed.adventureHooks.find((h) => h.id === 'sl-far-giver').giver.placeId = 'sl-loft';
    fixed.tables.find((t) => t.id === 'sl-quiet-rumours').description = 'Roll 1d6.';
    expect(hookRumourNotes(fixed)).toEqual([]);
    expect(hookRumourNotes({ meta: { kind: 'adventure' } })).toEqual([]);
    expect(hookRumourNotes(null)).toEqual([]);
  });
});
