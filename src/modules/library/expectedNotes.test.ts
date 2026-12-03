// The reader's import notes tagged expected or not (spec supplement-import, ticket #320; I4; ⚑ B-3 ruled A: the tag,
// the list and the checker's grouping, no screen yet). Every pack and name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { EXPECTED_NOTES, expectedNotesHead, groupImportNotes, tagImportNotes } from './expectedNotes.ts';
import { readPackJson } from './packFile.ts';

const file = (extra: Record<string, unknown>) =>
  JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-supplement', name: 'Fen supplement' }, ...extra });

const warningsOf = (extra: Record<string, unknown>) => {
  const read = readPackJson(file(extra));
  if (!read.ok) throw new Error(read.message);
  return read.pack.warnings;
};

/** One invented pack per line of the expected list, each holding the shape that line is about. */
const PRODUCES: Record<string, Record<string, unknown>> = {
  'format-only-part': { overlays: [{ id: 'bog-lurker-overlay' }], items: [{ id: 'reed-lamp', name: 'Reed lamp' }] },
  'race-in-another-pack': { classes: [{ id: 'lantern-warden', name: 'Lantern Warden', raceMaxLevels: { 'race-reedfolk': 9 } }] },
  'races-in-another-pack': {
    options: [{ id: 'fen-method', name: 'Fen method', ruleKey: 'creation-method', choices: [{ id: 'reed-roll', races: 'required' }] }],
  },
};

/** A supplement with one real note (a part the app doesn't know) and three expected ones (two race ids, races required). */
const supplement = {
  fenGossip: [],
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', raceMaxLevels: { 'race-reedfolk': 9, 'race-stone-kin': 7 } }],
  options: [{ id: 'fen-method', name: 'Fen method', ruleKey: 'creation-method', choices: [{ id: 'reed-roll', races: 'required' }] }],
};

describe('the expected import notes', () => {
  // Purpose: the list names only notes the reader really writes, so no line of it is dead and none drifts from the
  // reader's words unseen: for each line, an invented pack makes the reader write a note that line tags expected.
  it.each(EXPECTED_NOTES.map((line) => [line.id, line] as const))('"%s" is a note the reader can produce', (id, line) => {
    const pack = PRODUCES[id];
    expect(pack, `an invented pack for "${id}"`).toBeDefined();
    const written = warningsOf(pack!);
    expect(written.some((note) => line.matches.test(note))).toBe(true);
    expect(tagImportNotes(written).some((note) => note.expected)).toBe(true);
  });

  // Purpose: every invented pack above belongs to a line of the list, so a line taken out takes its pack with it.
  it('has an invented pack for each line and no other', () => {
    expect(Object.keys(PRODUCES).sort()).toEqual(EXPECTED_NOTES.map((line) => line.id).sort());
  });

  // Purpose: a pack with one real and three expected notes is tagged so: the real one not expected, the three expected.
  it('tags one real and three expected notes in an invented supplement', () => {
    const tagged = tagImportNotes(warningsOf(supplement));
    expect(tagged.filter((note) => !note.expected).map((note) => note.text)).toEqual([`"fenGossip" isn't a part Tome knows; it was left out.`]);
    expect(tagged.filter((note) => note.expected)).toHaveLength(3);
  });

  // Purpose: grouping puts the real notes first, then the expected ones, each group in the reader's own order.
  it('groups the real notes first, each group in the order read', () => {
    const notes = ['b expected', 'a real', 'c expected', 'd real'];
    const isB = /expected$/;
    const tagged = notes.map((text) => ({ text, expected: isB.test(text) }));
    expect(groupImportNotes(notes, (text) => tagged.find((t) => t.text === text)!.expected)).toEqual({
      real: ['a real', 'd real'],
      expected: ['b expected', 'c expected'],
    });
  });

  // Purpose: a note the list doesn't name is a real one, so a fault the Pack Creator must fix is never folded away;
  // the notes setting-format added (kinds, tags, startsOn) among them.
  it('leaves every other note real', () => {
    const notes = [
      `statBlocks: "Bog lurker" has kinds that aren't a list of words; left out.`,
      `parts: "Fen lore": the tag "[marsh]" is written without brackets: "marsh". It is read the same.`,
      `parts: "Fen lore" has startsOn "yes"; it is true or false. It is read as false.`,
      `rulesSets: "river": defaultRace names "hill-folk", which isn't one of this pack's races. Another attached pack must supply it.`,
    ];
    expect(tagImportNotes(notes).every((note) => !note.expected)).toBe(true);
  });

  // Purpose: the fold's one line says how many notes it holds (User story 21), "1 expected note" for one.
  it('heads the fold with its count', () => {
    expect(expectedNotesHead(3)).toBe('3 expected notes');
    expect(expectedNotesHead(1)).toBe('1 expected note');
  });
});
