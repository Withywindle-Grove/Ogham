// Entry `replaces` (F4, sp-16, design/rulings/loop7-supplement-packs-2026-11-30.md; spec supplement-format, ticket
// #305): any entry may list the ids it had before; the reader keeps the list and gives a map from each old id to its
// new entry (for spec B's Update). A rename is never ambiguous: an old id still present, the entry's own id, or an id
// two entries both claim is refused (story 19). Invented names.
import { describe, expect, it } from 'vitest';
import { readPackJson } from './packFile.ts';
import { replacedBy, replacesErrors } from './replaces.ts';

const pack = (races: unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fen rules', kind: 'setting' }, races, ...extra });
const entriesOf = (text: string) => {
  const read = readPackJson(text);
  if (!read.ok) throw new Error(read.message);
  return read.pack.entries;
};

describe('an entry renamed with replaces', () => {
  // Purpose: renaming "Ash-kin" to "Ash-born" with replaces gives a map from the old id to the new entry.
  it('maps the old id to the new entry', () => {
    const entries = entriesOf(pack([{ id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] }]));
    const map = replacedBy(entries);
    expect(map.get('race/ash-kin')?.packEntryId).toBe('ash-born');
    expect(map.get('race/ash-kin')?.name).toBe('Ash-born');
    expect(map.size).toBe(1);
  });

  // Purpose: the reader keeps the entry's replaces list as written, so a stored pack still has it.
  it('keeps the list on the entry', () => {
    const entries = entriesOf(pack([{ id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin', 'cinder-kin'] }]));
    expect(entries[0]!.data.replaces).toEqual(['ash-kin', 'cinder-kin']);
    expect([...replacedBy(entries).keys()]).toEqual(['race/ash-kin', 'race/cinder-kin']);
  });

  // Purpose: an old id is the kind's own, so an item and a kindred may each replace the same old id.
  it('keeps kinds apart', () => {
    const entries = entriesOf(pack([{ id: 'ash-born', name: 'Ash-born', replaces: ['ash'] }], { items: [{ id: 'ash-cake', name: 'Ash cake', replaces: ['ash'] }] }));
    expect(replacedBy(entries).get('race/ash')?.packEntryId).toBe('ash-born');
    expect(replacedBy(entries).get('item/ash')?.packEntryId).toBe('ash-cake');
    expect(replacesErrors(entries)).toEqual([]);
  });

  // Purpose: a pack with no replaces gives an empty map and no refusal, as before.
  it('is empty without replaces', () => {
    const entries = entriesOf(pack([{ id: 'ash-born', name: 'Ash-born' }]));
    expect(replacedBy(entries).size).toBe(0);
    expect(replacesErrors(entries)).toEqual([]);
  });
});

describe('a replaces list that is not neatly written (#483)', () => {
  // Purpose: a stored list with a padded id, a number and words that are no id gives the one real id, trimmed. The
  // database reads the same list the same way (private.old_ids_of; supabase/tests/batch3-old-ids.test.ts).
  it('trims a padded id, and takes nothing that is not an id', () => {
    const entries = entriesOf(pack([{ id: 'ash-born', name: 'Ash-born', replaces: ['  ash-kin ', 3, 'Not An Id', ''] }]));
    expect([...replacedBy(entries).keys()]).toEqual(['race/ash-kin']);
  });
});

describe('a replaces the checker refuses (story 19)', () => {
  // Purpose: a replaces naming an id still present in the pack is refused, and left out of the map.
  it('refuses an id still present', () => {
    const entries = entriesOf(pack([{ id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] }, { id: 'ash-kin', name: 'Ash-kin' }]));
    expect(replacesErrors(entries)).toEqual(['races: "ash-born": replaces names "ash-kin", which is still in this pack; an old id must be gone, or the rename is ambiguous.']);
    expect(replacedBy(entries).size).toBe(0);
  });

  // Purpose: a replaces naming the entry's own id is refused, and left out of the map.
  it("refuses the entry's own id", () => {
    const entries = entriesOf(pack([{ id: 'ash-born', name: 'Ash-born', replaces: ['ash-born'] }]));
    expect(replacesErrors(entries)).toEqual(['races: "ash-born": replaces names its own id; an entry can\'t replace itself.']);
    expect(replacedBy(entries).size).toBe(0);
  });

  // Purpose: an old id two entries both claim is refused, naming both, and neither gets it in the map.
  it('refuses an id two entries claim', () => {
    const entries = entriesOf(
      pack([
        { id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] },
        { id: 'ember-folk', name: 'Ember folk', replaces: ['ash-kin', 'coal-kin'] },
      ]),
    );
    expect(replacesErrors(entries)).toEqual(['races: "ash-kin" is claimed by both "ash-born" and "ember-folk" in replaces; an old id may go to one entry only.']);
    expect(replacedBy(entries).has('race/ash-kin')).toBe(false);
    expect(replacedBy(entries).get('race/coal-kin')?.packEntryId).toBe('ember-folk');
  });

  // Purpose: a replaces that isn't a list of ids is refused, so a slip of the pen never hides a rename.
  it('refuses a replaces that is not a list of ids', () => {
    const entries = entriesOf(pack([{ id: 'ash-born', name: 'Ash-born', replaces: 'ash-kin' }, { id: 'ember-folk', name: 'Ember folk', replaces: [3] }]));
    expect(replacesErrors(entries)).toEqual([
      'races: "ash-born": replaces should be a list of old ids, like ["<old id>"].',
      'races: "ember-folk": replaces entry 1 should be an old id (lowercase letters, digits and dashes).',
    ]);
    expect(replacedBy(entries).size).toBe(0);
  });
});
