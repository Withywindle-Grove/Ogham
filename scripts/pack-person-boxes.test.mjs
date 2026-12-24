// The pack checker's notes on a person's box (spb-1, #2058). When the GM shows a person's box, players get the name and
// the description for players, so the checker says when there is no such description, and when a box that looks like a
// person's doesn't say so. Every name is invented.
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { personBoxNotes } from './pack-person-boxes.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(CHECKOUT, 'scripts', 'fixtures', 'pack-format-for-the-scene.fixture.json');

const wren = (more = {}) => ({ id: 'wren', name: 'Wren', playerView: { description: 'A tall figure in a wet coat.' }, ...more });
const box = (more = {}) => ({ id: 'keeper', title: 'Wren, Lantern Warden', box: [{ p: 'Tired.' }], tap: { npc: 'wren' }, ...more });
const pack = (npcs, blocks) => ({ npcs, locations: [{ id: 'mill', gm: { text: { blocks } } }] });
const NO_WORDS = 'npcs: "wren" has a box the GM can show and no playerView.description players may read; shown, the box gives players the name alone.';
const NO_TAP = 'locations: "mill": gm.text block 1: the box "Wren, Lantern Warden" has the name of person "wren" and no "tap": { "npc": "wren" }; shown, its words go to the players whole.';

describe("the checker's notes on a person's box", () => {
  // Purpose: pack:check itself prints the note (the module is wired in), and the exit code stays 0.
  it('prints the note for the test pack, with exit code 0', () => {
    const result = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), FIXTURE], { cwd: CHECKOUT, encoding: 'utf8' });
    expect(result.stdout).toContain(NO_WORDS.replace('"wren"', '"sl-npc-wren"'));
    expect(result.status).toBe(0);
  });

  // Purpose: a boxed person with no words for players is noted once, whichever way the words are missing, and by an old id too.
  it('notes a boxed person with no description players may read', () => {
    expect(personBoxNotes(pack([wren()], [box()]))).toEqual([]);
    for (const more of [{ playerView: undefined }, { playerView: { description: ' ' } }, { gmOnly: ['playerView'] }]) {
      expect(personBoxNotes(pack([wren(more)], [box(), box({ id: 'again' })])), JSON.stringify(more)).toEqual([NO_WORDS]);
    }
    expect(personBoxNotes(pack([wren({ playerView: {}, replaces: ['old-wren'] })], [box({ tap: { npc: 'old-wren' } })]))).toEqual([NO_WORDS]);
  });

  // Purpose: a box of a person the pack keeps for the GM can't be shown (the database refuses it), so that is said; a
  // name for players lets a person with a hidden name be shown.
  it('notes a box of a person the pack keeps for the GM', () => {
    const KEPT = 'npcs: "wren" has a box with an id, and gmOnly keeps the person or the name for the GM; the box can\'t be shown to players.';
    for (const gmOnly of [true, null, ['name']]) expect(personBoxNotes(pack([wren({ gmOnly })], [box()])), JSON.stringify(gmOnly)).toEqual([KEPT]);
    for (const gmOnly of [false, [], ['gm']]) expect(personBoxNotes(pack([wren({ gmOnly })], [box()])), JSON.stringify(gmOnly)).toEqual([]);
    expect(personBoxNotes(pack([wren({ gmOnly: ['name'], playerView: { name: 'A wet traveller', description: 'Tall.' } })], [box()]))).toEqual([]);
  });

  // Purpose: a box titled with a person's name and not marked as that person's is noted, since players would read its words.
  it("notes a box with a person's name that isn't marked as theirs", () => {
    expect(personBoxNotes(pack([wren()], [box({ tap: undefined })]))).toEqual([NO_TAP]);
    expect(personBoxNotes(pack([wren()], [box({ tap: { item: 'lamp' } })]))).toEqual([NO_TAP]);
    // A longer word is not the name.
    expect(personBoxNotes(pack([wren()], [box({ tap: undefined, title: "Wrenfield's tides" })]))).toEqual([]);
  });

  // Purpose: a name for players that can't be given is noted, however it fails; one left out or blank is not.
  it('notes a name for players that players can never be given', () => {
    const told = 'npcs: "wren": playerView.name should be words, 200 characters or fewer, and not kept by gmOnly; until then players get no name for them at all.';
    const named = (name, more) => personBoxNotes(pack([wren({ playerView: { name, description: 'Tall.' }, ...more })], []));
    for (const name of [undefined, null, ' ', 'A wet traveller', 'x'.repeat(200)]) expect(named(name), String(name)).toEqual([]);
    for (const name of [7, ['A wet traveller'], 'x'.repeat(201)]) expect(named(name), String(name)).toEqual([told]);
    expect(named('A wet traveller', { gmOnly: ['playerView'] })).toEqual([told]);
    expect(named('Wren in a wet coat')).toEqual(['npcs: "wren": playerView.name has the printed name in it, so players read the name it should hide.']);
  });

  // Purpose: the printed name of a person with a name for players is noted where players would read it: the description,
  // the picture's words, a row the GM can show. Not in the person's own box (its words never go out), in a row with no
  // id, inside a longer word, as a common word (no capital), or for a person with no name for players.
  it('notes the printed name where players would read it', () => {
    const veiled = wren({ playerView: { name: 'A wet traveller', description: 'WREN, soaked.' }, imageAlt: 'Wren at the door' });
    const rows = [
      box({ box: [{ p: 'Wren is tired.' }] }),
      { id: 'door', p: 'The door is Wren’s.' },
      { p: 'Wren lies.' },
      { id: 'field', lead: 'Wrenfield', text: 'A wren sings in the reeds.' },
      { id: 'list', list: ['A lamp', { text: 'A letter to Wren' }], tap: { npc: 'wren' } },
    ];
    expect(personBoxNotes(pack([veiled], rows))).toEqual([
      'npcs: "wren": playerView.description and imageAlt has the printed name, and players read it; write it with playerView.name.',
      'npcs: "wren": 2 rows the GM can show has the printed name ("mill" block 2; "mill" block 5); shown, players read it.',
    ]);
    expect(personBoxNotes(pack([wren()], rows))).toEqual([]);
  });

  // Purpose: a creature with a name for players gets the same notes. The title of its own box is replaced by that name, so
  // it is not noted; the box's other words, and another creature's box, are. A stat line never goes out.
  it("notes a creature's printed name where players would read it", () => {
    const king = (more = {}) => ({ id: 'king', name: 'Drowned King', playerView: { name: 'A pale rider' }, ...more });
    const boxOf = (id, title, p) => ({ id, title, box: [{ p }, { statLine: 'Drowned King: armour 3', statBlockId: id }] });
    const notes = (creature, blocks) => personBoxNotes({ ...pack([], blocks), statBlocks: [creature] });
    expect(notes(king(), [boxOf('king', 'Drowned King', 'Reeds hang from his spurs.')])).toEqual([]);
    expect(notes(king(), [boxOf('king', 'Rider', 'The Drowned King.'), boxOf('hound', 'Hound of the Drowned King', 'It barks.')])).toEqual([
      'statBlocks: "king": 2 rows the GM can show has the printed name ("mill" block 1; "mill" block 2); shown, players read it.',
    ]);
    expect(notes(king({ playerView: { name: 7 } }), [])).toEqual(['statBlocks: "king": playerView.name should be words, 200 characters or fewer, and not kept by gmOnly; until then players get no name for them at all.']);
    expect(notes(king({ playerView: undefined }), [boxOf('king', 'Drowned King', 'The Drowned King.')])).toEqual([]);
  });

  // Purpose: a person with a name for players may have a stat block under the printed name; an encounter and the XP name
  // them by it, so it needs a name for players of its own. A short name counts as a printed name.
  it("notes a stat block and a short name that give a person's printed name", () => {
    const veiled = wren({ shortName: 'The Warden', playerView: { name: 'A wet traveller', description: 'The Warden, soaked.' } });
    const notes = (creature) => personBoxNotes({ ...pack([veiled], []), statBlocks: [creature] });
    const told = 'npcs: "wren": playerView.description has the printed name, and players read it; write it with playerView.name.';
    expect(notes({ id: 'wren-stats', name: 'wren ' })).toEqual([
      'statBlocks: "wren-stats" is person "wren", who has a playerView.name, and has none of its own; players read the stat block\'s name in an encounter and in the party\'s XP.',
      told,
    ]);
    // One whose name the pack keeps for the GM is given to nobody; one the person names is theirs under any name.
    expect(notes({ id: 'wren-stats', name: 'Wren', gmOnly: ['name'] })).toEqual([told]);
    expect(personBoxNotes({ ...pack([{ ...veiled, statBlockId: 'odd' }], []), statBlocks: [{ id: 'odd', name: 'Lantern Warden' }] })).toHaveLength(2);
    expect(notes({ id: 'wren-stats', name: 'Wren', playerView: { name: 'A wet traveller' } })).toEqual([told]);
    expect(notes({ id: 'wren-stats', name: 'A warden', shortName: 'the warden' })).toHaveLength(2);
    // A short name inside the name for players is no fault, and hides no other note.
    expect(personBoxNotes(pack([wren({ shortName: 'Traveller', playerView: { name: 'A wet Traveller', description: 'Wren, soaked.' } })], []))).toEqual([told]);
    expect(personBoxNotes(pack([wren()], [box({ title: 'Wren-green hearth', tap: undefined })]))).toEqual([]);
  });

  // Purpose: what players can never be shown is not noted, nor a person with no box.
  it('says nothing of a box with no id, a danger box, a row that is no box, or a person with no box', () => {
    const none = wren({ playerView: undefined });
    expect(personBoxNotes(pack([none], [box({ id: undefined }), box({ tap: { fight: ['wren-stats'] } }), { id: 'row', lead: 'Wren', text: 'Asleep.', tap: { npc: 'wren' } }]))).toEqual([]);
    expect(personBoxNotes(null)).toEqual([]);
  });
});
