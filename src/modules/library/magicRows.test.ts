// PF5 of spec pack-format-for-the-scene (#1561; G-311; srp-5): a magic item as rows, read through the import (the test
// seam, pfs-1): the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json is read by the importer's
// own reader, and the readers read the place entries it keeps. Every name is invented.
import { describe, expect, it } from 'vitest';
import { hoardRows } from '../expedition/hoard.ts';
import { composePackPlace, magicItemOf } from '../expedition/placeFromPack.ts';
import type { PackEntry } from './packFile.ts';
import { readPackFile } from './packMarkdown.ts';
import fixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { magicRowsOf, magicWordsOf } from './magicRows.ts';

function imported(text = fixture): { entries: PackEntry[]; warnings: string[]; problems: string[] } {
  const read = readPackFile('pack-format-for-the-scene.pack.json', text);
  if (!read.ok) throw new Error(read.message);
  return { entries: read.pack.entries, warnings: read.pack.warnings, problems: read.pack.problems };
}
const placeOf = (entries: PackEntry[], id: string) => entries.find((e) => e.kind === 'location' && e.packEntryId === id)!.data;
const treasureOf = (entries: PackEntry[], id: string) => placeOf(entries, id).treasure as Record<string, unknown>[];
// The arrival's dagger line, found by its words: other rows of this spec add treasure lines to the same place.
const daggerOf = (entries: PackEntry[]) => treasureOf(entries, 'sl-arrival').find((t) => t.text === 'Green glass dagger')!;

describe('the rows of a magic item written right', () => {
  // Purpose: the importer keeps a magic item's properties on the GM's place entry, and the reader gives the GM the name
  // row, then each property row with its id and lead in the book's order, and the thing's face name for the players.
  it('returns the name row, each property row with its id, and the face name', () => {
    const rows = magicRowsOf(daggerOf(imported().entries));
    expect(rows).toEqual({
      face: 'Green glass dagger',
      rows: [
        { kind: 'name', id: '', text: 'Sliver of the Slate Mere', lead: '' },
        { kind: 'property', id: 'sl-dagger-keen', text: 'Its edge never dulls.', lead: 'Keen' },
        { kind: 'property', id: 'sl-dagger-glow', text: 'Held under water, it glows green.', lead: '' },
      ],
    });
  });

  // Purpose: a line with no magic item, and a magic item with no properties (an old pack), give no rows: the readers
  // keep no fallback for old packs (the spec's "How this loop is cut").
  it('gives no rows for a plain line or a magic item without properties', () => {
    expect(magicRowsOf(treasureOf(imported().entries, 'sl-arrival')[0]!)).toBeNull();
    expect(magicRowsOf({ text: 'A cup', magicItem: { name: 'Cup of the Mere', text: 'Never empties.' } })).toBeNull();
  });
});

describe('the rows of a magic item written wrong', () => {
  // Purpose: properties that aren't a list give no rows; a property with no id or no text, or one whose id an earlier
  // property has, is not a row, and the first of a repeated id stays.
  it('skips each property the checker names, keeping the first of a repeated id', () => {
    const [ring, flute] = treasureOf(imported().entries, 'sl-loft');
    expect(magicRowsOf(ring!)).toBeNull();
    expect(magicRowsOf(flute!)?.rows.map((r) => [r.id, r.text])).toEqual([
      ['', 'Flute of the Fen'],
      ['sl-flute-calm', 'Calms a beast that hears it.'],
      ['sl-flute-heron', "Calls herons to the player's hand."],
    ]);
  });
});

describe("each reader of a magic item reads the properties joined when its text is left out", () => {
  // Purpose: magicItemOf, which the place's pieces, the hoard and a person's held line all read through, takes the
  // properties' words joined by a space when the item's `text` is left out, and its `text` when given.
  it('reads the joined properties, or the text when given', () => {
    const dagger = daggerOf(imported().entries);
    expect(magicItemOf(dagger)).toEqual({ name: 'Sliver of the Slate Mere', text: 'Its edge never dulls. Held under water, it glows green.', noticed: 'Cold, and wet though the hut is dry.' });
    expect(magicWordsOf({ text: 'Never empties.', properties: [{ id: 'a', text: 'Hums.' }] })).toBe('Never empties.');
  });

  // Purpose: the place made from the imported arrival carries the magic item's truth as a piece led by its real name,
  // in the properties' words joined, right after the dagger's own piece.
  it("makes the magic item's piece from the joined properties", () => {
    const { entries } = imported();
    const made = composePackPlace({ packId: 'pack-format-for-the-scene', packEntryId: 'sl-arrival', name: 'Arrival', data: placeOf(entries, 'sl-arrival') });
    if (!made.ok) throw new Error(made.message);
    const at = made.parts.pieces.findIndex((p) => p.lead === 'Sliver of the Slate Mere');
    expect(made.parts.pieces[at - 1]!.body).toBe('Green glass dagger');
    expect(made.parts.pieces[at]!.body).toBe('Its edge never dulls. Held under water, it glows green.');
  });

  // Purpose: the hoard reader names the dagger's magic item by its real name, which it gave no name before PF5 when
  // the item's text was left out.
  it("names the dagger's magic item in its hoard row", () => {
    const { entries } = imported();
    const hoard = hoardRows({ kind: 'treasure', text: 'Green glass dagger' }, placeOf(entries, 'sl-arrival'), [], new Set(['sl-glass-dagger']));
    expect(hoard.rows).toEqual([expect.objectContaining({ kind: 'thing', text: 'Green glass dagger', magic: 'Sliver of the Slate Mere' })]);
  });
});

describe('a magic item in a table open to players (hard rule 5)', () => {
  // Purpose: a table marked "gmOnly": false whose row carries a magic item with properties never keeps it: the importer
  // leaves the row's whole treasure out (#308 ruled A) and says so, so no row of the item reaches a player.
  it('is refused at import', () => {
    const pack = JSON.parse(fixture) as Record<string, unknown>;
    pack.tables = [
      {
        id: 'sl-finds', name: 'Finds in the fen', die: 'd6', gmOnly: false,
        rows: [{ min: 1, max: 6, result: 'A green blade', treasure: [{ text: 'Green glass dagger', magicItem: { name: 'Sliver of the Slate Mere', properties: [{ id: 'sl-dagger-keen', text: 'Its edge never dulls.' }] } }] }],
      },
    ];
    const { entries, warnings } = imported(JSON.stringify(pack));
    const table = entries.find((e) => e.packEntryId === 'sl-finds')!.data;
    expect(JSON.stringify(table)).not.toMatch(/Sliver|edge never dulls|treasure/);
    expect(warnings).toContain(`tables: "Finds in the fen" is open to players ("gmOnly": false), so row 1's treasure would reach them; it was left out. Take "gmOnly": false off to keep it: the table is then the GM's.`);
  });
});
