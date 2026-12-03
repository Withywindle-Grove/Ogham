// Treasure tied to its item (A-I1, lb-24; spec adventure-format, B5, ticket #376): `pack:check` warns on a treasure line
// with no itemId whose words name an item of the pack, or with --stack of another pack of the stack. Every pack, place,
// item and coin is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { treasureItemNotes } from './pack-treasure-items.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A pack as the checker holds it: its name, its file, its items as the reader's entries. */
const packOf = (file) => ({
  name: file.meta.name,
  file,
  entries: (file.items ?? []).map((data) => ({ kind: 'item', packEntryId: data.id, name: data.name, data })),
});
const LANTERN = { id: 'lantern-of-wardens', name: 'Lantern of Wardens', category: 'gear' };
const mill = (treasure, items = [LANTERN]) => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'sunken-mill', name: 'The Sunken Mill', kind: 'adventure', code: 'sm' },
  items,
  locations: [{ id: 'sm-wheel-room', name: 'The wheel room', key: '3', treasure }],
});

describe('a treasure line naming an item by its words, with no itemId', () => {
  // Purpose: a hoard line "a tarnished Lantern of Wardens" with no itemId, in a pack holding the item "Lantern of
  // Wardens", gives one warning naming the line and the item, and how to tie them.
  it('is warned on, naming the line and the item', () => {
    const notes = treasureItemNotes([packOf(mill([{ text: 'a tarnished Lantern of Wardens', hoard: 'Under the wheel' }]))]);
    expect(notes).toEqual([
      'locations: "sm-wheel-room": treasure 1: "a tarnished Lantern of Wardens" has no itemId, and its words name the item "Lantern of Wardens" (lantern-of-wardens). If it is that item, give it "itemId": "lantern-of-wardens": the app reads the itemId alone, so without it the hoard hands out a one-off by its words.',
    ]);
  });

  // Purpose: the same line with its itemId gives no warning, and a line whose words name no item gives none.
  it('is silent with its itemId, and on a line naming nothing', () => {
    expect(treasureItemNotes([packOf(mill([{ text: 'a tarnished Lantern of Wardens', itemId: 'lantern-of-wardens' }]))])).toEqual([]);
    expect(treasureItemNotes([packOf(mill([{ text: 'Forty herons in a sock', coins: { heron: 40 } }]))])).toEqual([]);
  });

  // Purpose: names are compared by the checker's same-name rule (capitals and spaces don't count) and as whole words, so
  // "Lanterns of Wardensmoor" doesn't hold "Lantern of Wardens", and a link mark is read as its words.
  it('compares by the same-name rule, whole words only', () => {
    expect(treasureItemNotes([packOf(mill([{ text: 'A LANTERN  of  wardens, cracked' }]))])).toHaveLength(1);
    expect(treasureItemNotes([packOf(mill([{ text: 'Two Lanterns of Wardensmoor' }]))])).toEqual([]);
    expect(treasureItemNotes([packOf(mill([{ text: 'The [[item:lantern-of-wardens|Lantern of Wardens]]' }]))])).toHaveLength(1);
  });

  // Purpose: a table row's treasure line is read as a place's is, and named by its table and row.
  it("warns on a table row's treasure too", () => {
    const file = { ...mill([]), tables: [{ id: 'sm-wheel-finds', name: 'Wheel finds', die: 'd6', rows: [{ min: 1, max: 6, result: 'Something glints', treasure: [{ text: 'Lantern of Wardens' }] }] }] };
    expect(treasureItemNotes([packOf(file)])).toEqual([expect.stringMatching(/^tables: "sm-wheel-finds", row 1: treasure 1: "Lantern of Wardens" has no itemId/)]);
  });

  // Purpose: across a stack, a setting's item matched by an adventure's treasure line is warned on, naming both packs;
  // checked alone the adventure says nothing of it, and the stack never repeats what checking alone said.
  it("warns across a stack on another pack's item, and only there", () => {
    const setting = packOf({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules' }, items: [LANTERN] });
    const adventure = packOf(mill([{ text: 'a tarnished Lantern of Wardens' }], [{ id: 'sm-mill-key', name: 'Mill key' }]));
    expect(treasureItemNotes([adventure])).toEqual([]);
    expect(treasureItemNotes([setting, adventure], { across: true })).toEqual([
      expect.stringMatching(/^The Sunken Mill: locations: "sm-wheel-room": treasure 1: "a tarnished Lantern of Wardens" has no itemId, and its words name the item "Lantern of Wardens" \(lantern-of-wardens, from Fen rules\)/),
    ]);
    const both = packOf(mill([{ text: 'a tarnished Lantern of Wardens' }]));
    expect(treasureItemNotes([both], { across: true })).toEqual([]);
  });
});

describe('pack:check on treasure lines', () => {
  // Purpose: the command prints the warning among a file's format notes and, with --stack, in the stack's own section;
  // a warning keeps the exit code at 0.
  it('prints the warnings alone and with --stack, and keeps the exit code', () => {
    const dir = mkdtempSync(join(tmpdir(), 'treasure-items-'));
    try {
      const setting = join(dir, '1-fen.pack.json');
      const adventure = join(dir, '2-mill.pack.json');
      writeFileSync(setting, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'rules' }, items: [LANTERN] }));
      writeFileSync(adventure, JSON.stringify(mill([{ text: 'a tarnished Lantern of Wardens' }, { text: 'The mill key', itemId: 'sm-mill-key' }], [{ id: 'sm-mill-key', name: 'Mill key', category: 'gear' }])));
      const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });
      const alone = run(adventure);
      expect(alone.stdout).not.toContain('has no itemId');
      expect(alone.status).toBe(0);
      const stacked = run('--stack', setting, adventure);
      expect(stacked.stdout).toContain("Treasure lines naming another pack's item, with no itemId (1):");
      expect(stacked.stdout).toContain('(lantern-of-wardens, from Fen rules)');
      expect(stacked.status).toBe(0);
      writeFileSync(adventure, JSON.stringify(mill([{ text: 'a tarnished Lantern of Wardens' }])));
      const own = run(adventure);
      expect(own.stdout).toContain('"a tarnished Lantern of Wardens" has no itemId, and its words name the item "Lantern of Wardens" (lantern-of-wardens)');
      expect(own.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
