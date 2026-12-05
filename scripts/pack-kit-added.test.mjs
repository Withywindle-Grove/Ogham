// A kit's added lines in the pack checker (cl-5, spec creation-loop, ticket #610; 07 startingKits `added`): the lines
// marked `added: true` (a line the pack wrote where the book prints none) counted and listed per kit, and an `added`
// that is not a plain `true` noted. The importer keeps the mark. Every pack, kit and item is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readPackJson } from '../src/modules/library/packFile.ts';
import { kitAddedLines, kitAddedNotes } from './pack-kit-added.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ITEMS = [
  { id: 'eel-hooks', name: 'Eel hooks', weightCoin: 1 },
  { id: 'reed-rope', name: 'Reed rope', weightCoin: 5 },
  { id: 'waxed-coat', name: 'Waxed coat', weightCoin: 50 },
  { id: 'bog-sling', name: 'Bog sling', weightCoin: 5 },
];

/** An invented pack with a dredger's kit: one added line, one roll row with an added line, and a ferryman's kit with none. */
const pack = (dredgerAdded = true) => ({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'fen-kits', name: 'Fen kits', kind: 'setting' },
  items: ITEMS,
  startingKits: [
    {
      id: 'dredger-kit',
      name: 'Dredger’s kit',
      notes: 'If your class can’t use a spear, take a bog sling in its place.',
      items: [
        { itemId: 'reed-rope', qty: 1 },
        { itemId: 'eel-hooks', qty: 2, added: dredgerAdded },
      ],
      rolls: [
        {
          name: 'Armour',
          die: 'd6',
          rows: [
            { min: 1, max: 3, items: [] },
            { min: 4, max: 6, items: [{ itemId: 'waxed-coat', qty: 1, added: true }, { itemId: 'bog-sling', qty: 1 }] },
          ],
        },
      ],
    },
    { id: 'ferry-kit', name: 'Ferryman’s kit', items: [{ itemId: 'reed-rope', qty: 1 }] },
  ],
});

describe('a kit’s added lines, counted and listed (cl-5)', () => {
  // Purpose: each kit with added lines is listed once, with how many and which, a roll row's line named by its roll and
  // range; a kit with none is not listed.
  it('lists the dredger’s two added lines, the roll row’s by its roll, and leaves out the ferryman’s kit', () => {
    expect(kitAddedLines(pack())).toEqual(['Dredger’s kit: 2 added lines: eel-hooks ×2, waxed-coat (roll "Armour", 4–6)']);
  });

  // Purpose: an `added` that is not a plain true ("yes") is noted, and that line is not counted as added.
  it('notes added: "yes" and does not count it', () => {
    expect(kitAddedNotes(pack('yes'))).toEqual(['startingKits: "dredger-kit", line 2 (eel-hooks ×2): added should be true (a line the book doesn\'t print) or left out; "yes" is read as the book\'s own line.']);
    expect(kitAddedLines(pack('yes'))).toEqual(['Dredger’s kit: 1 added line: waxed-coat (roll "Armour", 4–6)']);
    expect(kitAddedNotes(pack())).toEqual([]);
  });

  // Purpose: the importer keeps the mark on a kit's line and on a roll row's line, so the stored entry still carries it.
  it('is kept by the importer', () => {
    const read = readPackJson(JSON.stringify(pack()));
    expect(read.ok).toBe(true);
    const kit = read.ok ? read.pack.entries.find((e) => e.kind === 'startingKit' && e.packEntryId === 'dredger-kit') : undefined;
    expect(kit?.data.items[1].added).toBe(true);
    expect(kit?.data.rolls[0].rows[1].items[0].added).toBe(true);
  });

  // Purpose: `npm run pack:check` prints the count and the list under its own heading, and the note among the format
  // notes; a pack with no added line prints no heading. The exit code stays 0 (notes only).
  it('is printed by pack:check', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-added-'));
    try {
      const marked = join(dir, 'marked.pack.json');
      const yes = join(dir, 'yes.pack.json');
      const plain = join(dir, 'plain.pack.json');
      writeFileSync(marked, JSON.stringify(pack()));
      writeFileSync(yes, JSON.stringify(pack('yes')));
      const none = pack(false);
      none.startingKits[0].items[1].added = undefined;
      none.startingKits[0].rolls[0].rows[1].items[0].added = undefined;
      writeFileSync(plain, JSON.stringify(none));
      const run = (file) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), file], { cwd: CHECKOUT, encoding: 'utf8' });
      const shown = run(marked);
      expect(shown.stdout).toContain('Added kit lines, per kit (2; lines the book doesn\'t print; reviewers read them):\n  - Dredger’s kit: 2 added lines: eel-hooks ×2, waxed-coat (roll "Armour", 4–6)');
      expect(shown.status).toBe(0);
      const noted = run(yes);
      expect(noted.stdout).toContain('startingKits: "dredger-kit", line 2 (eel-hooks ×2): added should be true');
      expect(noted.status).toBe(0);
      expect(run(plain).stdout).not.toContain('Added kit lines');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
