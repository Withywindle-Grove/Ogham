// PF5 of spec pack-format-for-the-scene (#1561; G-311): the pack checker's notes on a magic item as rows, run on the
// invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam, pfs-1). Its arrival holds
// a magic item written right; its loft holds each wrong. Every name is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hiddenScanFindings } from './pack-hidden-scan.mjs';
import { magicRowFindings, magicRowNotes } from './pack-magic-rows.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(CHECKOUT, 'scripts', 'fixtures', 'pack-format-for-the-scene.fixture.json');
const pack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });
const RING = 'locations: "sl-loft": treasure 1';
const FLUTE = 'locations: "sl-loft": treasure 2';

describe('the checker on the magic items of the test pack', () => {
  // Purpose: pack:check prints one note for each wrong shape of properties in the loft, none for the arrival's magic
  // item written right (its text left out, its properties standing for it), and the exit code stays 0.
  it('notes each wrong property, and only those, with exit code 0', () => {
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    for (const note of [
      `${RING}: magicItem's properties should be a list of { id, text, lead? }, one row each; the item has no rows.`,
      `${FLUTE}: magicItem's property 2: id "sl-flute-calm" is also an earlier property's in this item, so it is not a row.`,
      `${FLUTE}: magicItem's property 3 has no id, so it is not a row (an id the GM's shown row keeps across versions).`,
      `${FLUTE}: magicItem's property 4 has no text, so it is not a row.`,
    ])
      expect(result.stdout).toContain(note);
    expect(result.stdout).not.toMatch(/sl-arrival": treasure \d+: magicItem/);
    expect(magicRowNotes(pack())).toHaveLength(4);
    expect(magicRowFindings(pack())).toEqual([]);
  });

  // Purpose: a property's lead that shares a word with the item's name is a warning of the hidden scan (the GM may
  // show a property before the name); a name word the face shows anyway ("flute", in "A reed flute") is passed over,
  // and a lead that names nothing ("Keen", "Heron call") is said nothing about: the test pack as written has no such
  // warning, and its flute's last lead rewritten to name the item has one.
  it("warns on a property's lead that names the item", () => {
    const leadsOf = (file) => hiddenScanFindings(file).filter((f) => /property ".*" lead/.test(f.text));
    expect(leadsOf(pack())).toEqual([]);
    const named = pack();
    named.locations[3].treasure[1].magicItem.properties[4].lead = 'Flute of the fen';
    expect(leadsOf(named)).toEqual([
      { level: 'warning', text: `${FLUTE}: magicItem's property "sl-flute-heron" lead shares "fen" with its name; the GM may show a property before the name, so the lead names only the property.` },
    ]);
  });

  // Purpose: a property's id that shares a word with the item's name is a warning too (a shown row's id reaches the
  // players' devices before the name does); a word the face shows ("dagger") is passed over, and so is the pack's own
  // code before the id, even where the name holds the same word.
  it("warns on a property's id that names the item", () => {
    const idsOf = (file) => hiddenScanFindings(file).filter((f) => /property ".*" id/.test(f.text));
    expect(idsOf(pack())).toEqual([]);
    const named = pack();
    const dagger = named.locations[2].treasure.findIndex((t) => t.text === 'Green glass dagger');
    named.locations[2].treasure[dagger].magicItem.properties[0].id = 'sl-sliver-keen';
    expect(idsOf(named)).toEqual([
      { level: 'warning', text: `locations: "sl-arrival": treasure ${dagger + 1}: magicItem's property "sl-sliver-keen" id shares "sliver" with its name; the GM may show a property before the name, so the id names only the property.` },
    ]);
    named.locations[2].treasure[dagger].magicItem.name = 'Dagger of the Slate Mere';
    named.locations[2].treasure[dagger].magicItem.properties[0].id = 'sl-dagger-keen';
    expect(idsOf(named)).toEqual([]);
    const coded = pack();
    coded.meta.code = 'mere';
    coded.locations[2].treasure[dagger].magicItem.properties[0].id = 'mere-dagger-keen';
    expect(idsOf(coded)).toEqual([]);
  });
});

describe('a magic item in a table open to players (hard rule 5)', () => {
  // Purpose: a table marked "gmOnly": false whose row carries a magic item is an error of pack:check, naming the row,
  // and the exit code is 1; the same table kept the GM's is no error.
  it('is an error, with exit code 1', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pf5-'));
    try {
      const open = pack();
      const table = {
        id: 'sl-finds', name: 'Finds in the fen', die: 'd6', description: 'What the fen gives up.',
        rows: [{ min: 1, max: 6, result: 'A green blade', treasure: [{ text: 'Green glass dagger', magicItem: { name: 'Sliver of the Slate Mere', properties: [{ id: 'sl-dagger-keen', text: 'Its edge never dulls.' }] } }] }],
      };
      open.tables = [{ ...table, gmOnly: false }];
      const file = join(dir, 'open.pack.json');
      writeFileSync(file, JSON.stringify(open));
      const result = run(file);
      expect(result.status).toBe(1);
      expect(result.stdout).toContain(
        `Error: tables: "sl-finds", row 1: treasure 1: a magic item in a table open to players ("gmOnly": false) would show them its rows, so the app won't import it. Take "gmOnly": false off: the table is then the GM's.`,
      );
      expect(magicRowFindings({ ...open, tables: [table] })).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
