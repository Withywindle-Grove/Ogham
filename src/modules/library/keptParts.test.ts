// An adventure's timeline and premades (07 §10, §11; A-F1, A-F2), its changelog (07 §1, A-F7) and a stat block printed
// on two pages (07 §12, A-F6): spec adventure-format B3, ticket #374. Invented packs only.
import { describe, expect, it } from 'vitest';
import { readPackJson, type ReadPack } from './packFile.ts';
import { KEPT_PARTS, keptPartNotes, readChangelog } from './keptParts.ts';

/** An invented adventure with a timeline beat, two premades, a changelog and a stat block printed twice. */
const adventure = () => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: {
    id: 'sunken-mill',
    name: 'The Sunken Mill',
    kind: 'adventure',
    code: 'sm',
    changelog: [
      { version: '1.0', date: '2026-11-20', text: 'First release.' },
      { version: '1.1', date: '2026-12-01', text: 'The Bog lurker printed once.' },
    ],
  },
  statBlocks: [{ id: 'sm-bog-lurker', name: 'Bog lurker', hp: '3d8', source: ['p. 12', 'p. 40'] }],
  timeline: [{ id: 'sm-beat-day3', day: 3, gm: 'Day 3: the mill wheel stops.', source: 'p. 9' }],
  premades: [
    { id: 'sm-pre-pell', name: 'Pell', classRef: 'river-rules:lantern-warden', level: 1, itemRefs: ['river-rules:rope-50ft'], use: 'replacement', source: 'p. 78' },
    { id: 'sm-pre-ferret', name: 'Ferret named Pell', classRef: 'river-rules:lantern-warden', level: 2, use: 'retainer' },
  ],
});

const read = (file: unknown): ReadPack => {
  const result = readPackJson(JSON.stringify(file));
  if (!result.ok) throw new Error(result.message);
  return result.pack;
};

describe('the timeline and premades are read and checked, not stored (07 §10, §11)', () => {
  // Purpose: an adventure with a timeline and two premades imports with neither in the library, and one note each says
  // they are kept in the pack for the app to read later; nothing calls them unknown.
  it('leaves both out of the library with one note each', () => {
    const pack = read(adventure());
    expect(pack.entries.map((e) => e.kind)).toEqual(['statBlock']);
    expect(pack.warnings.filter((w) => w.includes('kept in the pack'))).toEqual([
      'timeline: 1 beat, kept in the pack; the app reads it later.',
      'premades: 2 premades, kept in the pack; the app reads it later.',
    ]);
    expect(pack.warnings.filter((w) => w.includes("isn't a part"))).toEqual([]);
    expect(pack.warnings).toHaveLength(2);
  });

  // Purpose: the two parts the reader knows this way are the timeline and the premades.
  it('names the timeline and the premades as the parts kept', () => {
    expect(KEPT_PARTS).toEqual(['timeline', 'premades']);
  });

  // Purpose: a beat on day 0 or day 2.5, and a beat with no GM words, are each noted, as 07 §10 shapes a beat.
  it("notes a beat's day that isn't a whole number from 1, and a beat without gm words", () => {
    const file = { ...adventure(), timeline: [{ id: 'a', day: 0, gm: 'Too soon.' }, { id: 'b', day: 2.5, gm: 'Half a day.' }, { id: 'c', day: 4 }, { id: 'd', day: 5, gm: '  ' }] };
    expect(keptPartNotes(file).filter((n) => !n.includes('kept in the pack'))).toEqual([
      'timeline: "a": day 0 isn\'t a whole number from 1; a beat falls on the adventure\'s day 1, 2, 3 and so on.',
      'timeline: "b": day 2.5 isn\'t a whole number from 1; a beat falls on the adventure\'s day 1, 2, 3 and so on.',
      'timeline: "c" has no gm words; write what happens that day for the GM.',
      'timeline: "d" has no gm words; write what happens that day for the GM.',
    ]);
  });

  // Purpose: a premade's level that isn't a whole number, a use outside 07 §11's words, and a reference not written
  // "<pack id>:<id>" are each noted.
  it("notes a premade's level, use and badly written references", () => {
    const file = {
      ...adventure(),
      premades: [
        { id: 'p1', name: 'Pell', classRef: 'river-rules:lantern-warden', level: 1.5, use: 'sidekick' },
        { id: 'p2', name: 'Hild', classRef: 'lantern-warden', level: '2', itemRefs: ['river-rules:rope-50ft', 'rope', 7] },
      ],
    };
    expect(keptPartNotes(file).filter((n) => !n.includes('kept in the pack'))).toEqual([
      'premades: "p1": level 1.5 isn\'t a whole number.',
      'premades: "p1": use "sidekick" isn\'t one of "replacement" or "retainer".',
      'premades: "p2": classRef "lantern-warden" isn\'t written "<pack id>:<id>", like "river-rules:lantern-warden".',
      'premades: "p2": level "2" isn\'t a whole number.',
      'premades: "p2": itemRefs "rope" isn\'t written "<pack id>:<id>", like "river-rules:rope-50ft".',
      'premades: "p2": itemRefs 7 isn\'t written "<pack id>:<id>", like "river-rules:rope-50ft".',
    ]);
  });

  // Purpose: 07's own shape for a premade's use is a list (AS-T2, `"use": ["replacement", "retainer"]`), so a list of
  // 07 §11's words draws no note (#1099).
  it("reads a premade's use written as a list of 07 §11's words with no note", () => {
    const file = { ...adventure(), premades: [{ id: 'p1', name: 'Pell', use: ['replacement', 'retainer'] }] };
    expect(keptPartNotes(file).filter((n) => !n.includes('kept in the pack'))).toEqual([]);
  });

  // Purpose: one word still reads; a list or a word holding anything else is noted, naming the odd word, and an empty
  // list is noted (#1099).
  it("notes a premade's use list that holds an odd word or no word", () => {
    const file = {
      ...adventure(),
      premades: [
        { id: 'p1', name: 'Pell', use: 'retainer' },
        { id: 'p2', name: 'Hild', use: ['replacement', 'cook'] },
        { id: 'p3', name: 'Edda', use: 'cook' },
        { id: 'p4', name: 'Oswy', use: [] },
        { id: 'p5', name: 'Wren', use: ['retainer'] },
        { id: 'p6', name: 'Brin', use: [' replacement ', 'retainer'] },
        { id: 'p7', name: 'Tarn', use: ['retainer', 3] },
      ],
    };
    expect(keptPartNotes(file).filter((n) => !n.includes('kept in the pack'))).toEqual([
      'premades: "p2": use "cook" isn\'t one of "replacement" or "retainer".',
      'premades: "p3": use "cook" isn\'t one of "replacement" or "retainer".',
      'premades: "p4": use [] names no use; write "replacement", "retainer" or both.',
      'premades: "p7": use 3 isn\'t one of "replacement" or "retainer".',
    ]);
  });

  // Purpose: a premade whose classRef is null is read as having none (07 §11, "Missing class: freeform"), so it draws
  // no note about how a classRef is written; a classRef written wrongly is still noted.
  it('reads a premade with classRef null as having no class, with no note', () => {
    const file = { ...adventure(), premades: [{ id: 'p1', name: 'Pell', classRef: null, level: 1, use: 'replacement' }, { id: 'p2', name: 'Hild', classRef: 'lantern-warden' }] };
    expect(keptPartNotes(file).filter((n) => !n.includes('kept in the pack'))).toEqual([
      'premades: "p2": classRef "lantern-warden" isn\'t written "<pack id>:<id>", like "river-rules:lantern-warden".',
    ]);
  });

  // Purpose: a timeline or premades that isn't a list is noted, and still nothing is stored.
  it('notes a part that is not a list', () => {
    const pack = read({ ...adventure(), timeline: { day: 3 } });
    expect(pack.warnings).toContain("timeline: should be a list; it was left out.");
    expect(pack.entries.map((e) => e.kind)).toEqual(['statBlock']);
  });
});

describe('meta.changelog is read and kept (07 §1)', () => {
  // Purpose: the changelog reads into the pack's meta as `changelog`, and stays in `extra` so it is stored with the pack.
  it('reads each entry into the meta and keeps it in extra', () => {
    const pack = read(adventure());
    expect(pack.meta.changelog).toEqual([
      { version: '1.0', date: '2026-11-20', text: 'First release.' },
      { version: '1.1', date: '2026-12-01', text: 'The Bog lurker printed once.' },
    ]);
    expect(pack.meta.extra.changelog).toEqual(adventure().meta.changelog);
  });

  // Purpose: an entry without a version, a date written "1 Dec 2026", and an entry without words are each noted.
  it('notes a missing version, a date not written 2026-12-01, and a missing text', () => {
    const { notes } = readChangelog([{ date: '2026-11-20', text: 'First release.' }, { version: '1.1', date: '1 Dec 2026', text: 'Tidied.' }, { version: '1.2', date: '2026-12-02' }, 'loose words']);
    expect(notes).toEqual([
      'meta.changelog: entry 1 has no version.',
      'meta.changelog: entry 2 has the date "1 Dec 2026"; write it like 2026-12-01.',
      'meta.changelog: entry 3 has no text; say what changed.',
      "meta.changelog: entry 4 isn't an entry; it was left out.",
    ]);
  });

  // Purpose: a pack without a changelog has none in its meta, as today.
  it('gives a pack without one no changelog', () => {
    const file = adventure();
    delete (file.meta as Record<string, unknown>).changelog;
    expect(read(file).meta.changelog).toBeUndefined();
  });
});

describe('a stat block printed on two pages (07 §12)', () => {
  // Purpose: a stat block whose source is a list of pages reads as one entry, its pages kept as written.
  it('reads as one entry', () => {
    const blocks = read(adventure()).entries.filter((e) => e.kind === 'statBlock');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.data.source).toEqual(['p. 12', 'p. 40']);
  });
});
