// The pack checker's notes on the dungeon turn's pack fields (docs/specs/dungeon-turn.md, DT1, DT2, DT5; ticket #945):
// a malformed chance on a common player action or a hazard, a hazard's unknown `on`, a perStep movement without a
// formula, and a weather tag's icon outside the fixed set. Every pack, action, place and number here is invented.
import { describe, expect, it } from 'vitest';
import { dungeonTurnNotes } from './pack-dungeon-turn.mjs';
import { formatNotes } from './pack-format.mjs';

const actions = (list) => ({ rulesSets: [{ id: 'fen', exploration: { playerActions: list } }] });
const places = (hazards) => ({ locations: [{ id: 'gate', name: 'Gate hall', hazards }] });
const delve = (movement) => ({ rulesSets: [{ id: 'fen', exploration: { modes: [{ id: 'delve', step: { value: 1, unit: 'turn' }, movement }] } }] });

describe("a common player action's chance (DT2)", () => {
  // Purpose: a chance written the checks' way ({ die, on } or bare faces) earns no note; no chance earns none.
  it('says nothing of a well-written chance or none', () => {
    expect(dungeonTurnNotes(actions([
      { id: 'hark', name: 'Hark', chance: { die: 'd6', on: [1, 2] } },
      { id: 'shove', name: 'Shove', chance: [1] },
      { id: 'tap', name: 'Tap the walls' },
    ]))).toEqual([]);
  });

  // Purpose: a chance the app can't read, or one whose faces aren't on its die, is named, so the Pack Creator fixes it
  // before import (user story 55).
  it('names a malformed chance', () => {
    const notes = dungeonTurnNotes(actions([
      { id: 'a', name: 'Words', chance: 'one in six' },
      { id: 'b', name: 'No faces', chance: { die: 'd6', on: [] } },
      { id: 'c', name: 'Bad die', chance: { die: 'six', on: [1] } },
      { id: 'd', name: 'Off the die', chance: { die: 'd6', on: [0, 7] } },
      { id: 'e', name: 'Half a face', chance: [1.5] },
    ]));
    const at = (id) => `rulesSets: "fen", player action "${id}"`;
    expect(notes).toEqual([
      `${at('a')}: chance should be { "die": "d6", "on": [1, 2] } or a list of faces ([1, 2]); it reads as no roll.`,
      `${at('b')}: chance should be { "die": "d6", "on": [1, 2] } or a list of faces ([1, 2]); it reads as no roll.`,
      `${at('c')}: chance.die should be a die like "d6".`,
      `${at('d')}: chance has faces 0, 7, which aren't on a d6.`,
      `${at('e')}: chance should be { "die": "d6", "on": [1, 2] } or a list of faces ([1, 2]); it reads as no roll.`,
    ]);
  });
});

describe("a hazard's chance and on (DT5)", () => {
  // Purpose: a trap with a good chance and "on": "first", and a hazard with neither, earn no note.
  it('says nothing of a well-written trap', () => {
    expect(dungeonTurnNotes(places([{ name: 'Sinking flagstone', chance: { die: 'd6', on: [1, 2] }, on: 'first' }, { name: 'Loose beam' }]))).toEqual([]);
  });

  // Purpose: a hazard's malformed chance, and an "on" other than "first", are named.
  it('names a malformed chance and an unknown on', () => {
    expect(dungeonTurnNotes(places([{ name: 'Reed snare', chance: { on: 'one' }, on: 'last' }]))).toEqual([
      'locations: "gate", hazard "Reed snare": chance should be { "die": "d6", "on": [1, 2] } or a list of faces ([1, 2]); it reads as no roll.',
      'locations: "gate", hazard "Reed snare": on "last" isn\'t one the app knows (first); it reads as no one in particular.',
    ]);
  });
});

describe('a perStep movement (DT1)', () => {
  // Purpose: a perStep with its formula (and a familiar formula) earns no note; another kind is not this check's.
  it('says nothing of a perStep with a formula', () => {
    expect(dungeonTurnNotes(delve({ kind: 'perStep', formula: 'speed', familiarFormula: 'speed * 3', unit: 'ft' }))).toEqual([]);
    expect(dungeonTurnNotes(delve({ kind: 'budget', name: 'Travel points' }))).toEqual([]);
  });

  // Purpose: a perStep without a formula is named (the turn tile would show no figure), as is a familiar formula that
  // isn't words.
  it('names a perStep without a formula, and a familiarFormula that is not words', () => {
    expect(dungeonTurnNotes(delve({ kind: 'perStep', familiarFormula: 7 }))).toEqual([
      'rulesSets: "fen", mode "delve" movement: a perStep movement needs a formula of speed ("speed"); without it the turn shows no distance.',
      'rulesSets: "fen", mode "delve" movement: familiarFormula should be a formula of speed, like the formula.',
    ]);
  });
});

describe("a weather tag's icon (DT2)", () => {
  // Purpose: an icon from the fixed set earns no note; another word is named, as the tile would show the cloud.
  it('names an icon outside the fixed set, on the rules set and on a mode', () => {
    const pack = {
      rulesSets: [{
        id: 'fen',
        weather: { tags: { drizzle: { name: 'Drizzle', icon: 'rain' }, murk: { name: 'Murk', icon: 'lantern' } } },
        exploration: { modes: [{ id: 'roam', step: { value: 1, unit: 'day' }, weather: { tags: { gale: { name: 'Gale', icon: 'gust' } } } }] },
      }],
    };
    expect(dungeonTurnNotes(pack)).toEqual([
      'rulesSets: "fen" weather, tag "murk": icon "lantern" isn\'t one of clear, cloudy, rain, storm, snow, fog, wind, cold, heat; the tile shows the cloud.',
      'rulesSets: "fen", mode "roam" weather, tag "gale": icon "gust" isn\'t one of clear, cloudy, rain, storm, snow, fog, wind, cold, heat; the tile shows the cloud.',
    ]);
  });
});

describe("a weather row's icon (#2459)", () => {
  // Purpose: a row of a weather table earns no note for one of the nine words or none; another word is named, on a table
  // the pack's rules name and on one with the use world.weather; any other table's rows are not this check's.
  it('names an icon outside the fixed set on the rows of a weather table alone', () => {
    const rows = [{ roll: 1, result: 'Baking', icon: 'heat' }, { roll: 2, result: 'Dull' }, { roll: 3, result: 'Gloom', icon: 'lantern' }];
    const pack = {
      rulesSets: [{ id: 'fen', weather: { tables: { any: 'fen-sky' } } }],
      tables: [
        { id: 'fen-sky', name: 'Fen sky', die: 'd3', rows },
        { id: 'moor-sky', name: 'Moor sky', die: 'd3', uses: ['world.weather'], rows: [{ roll: 1, result: 'Still', icon: 7 }] },
        { id: 'finds', name: 'Finds', die: 'd3', rows },
      ],
    };
    const shows = "isn't one of clear, cloudy, rain, storm, snow, fog, wind, cold, heat; it reads as none, so a tag's icon or the cloud shows.";
    expect(formatNotes(pack).filter((note) => note.includes('icon'))).toEqual([`tables: "fen-sky", row 3: icon "lantern" ${shows}`, `tables: "moor-sky", row 1: icon 7 ${shows}`]);
  });
});

// Purpose: nothing a pack writes makes the checker fail.
it('is forgiving of shapes it does not know', () => {
  for (const file of [{}, { rulesSets: 'x', locations: 7 }, { rulesSets: [null, { exploration: { playerActions: 'x', modes: [null] } }], locations: [null, { hazards: 'x' }] }]) {
    expect(dungeonTurnNotes(file)).toEqual([]);
  }
});
