// The pack checker's notes on the level-up loop's shapes (spec level-up-loop, LU1, Seam 1: the checker's notes).
// Invented packs only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { levelUpNotes } from './pack-level-up.mjs';
import { formatNotes } from './pack-format.mjs';

const rules = (fields) => ({ rulesSets: [{ id: 'fen', ...fields }] });

describe('the level-up notes', () => {
  it('finds nothing to say about a pack that writes every shape the way 07 says', () => {
    const pack = {
      ...rules({
        xp: { sources: [{ id: 'foes', name: 'Beasts' }], treasure: { perGp: 1, magical: { option: 'glimmer-xp' } }, shares: { hireling: 0 }, retainerShare: 0.5, maxOneLevelPerSession: true, excess: 'lost' },
        levelUp: { gates: [{ kind: 'place' }, { kind: 'requirement', id: 'mentoring', name: 'Mentoring', option: 'mentors', weeks: { roll: '1d4' }, cost: { coin: 100, perWeek: true }, by: { sameClass: true }, alone: { weeksTimes: 2, costTimes: 1 }, xpWhile: 'lost', inDowntime: true }] },
      }),
      classes: [{ id: 'lantern-warden', abilities: [{ name: 'Reed song', byLevel: [{ level: 1, range: 'near' }, { level: 5, range: 'far' }] }], progression: [{ level: 10, hpGain: { fixed: 2, addCon: false } }] }],
      locations: [{ id: 'mill' }],
      npcs: [{ id: 'old-reed', locationId: 'mill', mentor: { classes: ['lantern-warden'], level: 6, trainsTo: 5 } }],
      traitLists: [{ id: 'knacks', atLevels: [1, 5], forClasses: ['lantern-warden'] }],
      fieldTemplates: [{ id: 'fen-sheet', fields: [{ key: 'knacks', label: 'Knacks', type: 'list', from: 'knacks' }] }],
    };
    expect(levelUpNotes(pack)).toEqual([]);
  });

  it('names a pack’s own XP source as a gap the GM alone feeds, and a source with no id or name', () => {
    expect(levelUpNotes(rules({ xp: { sources: [{ id: 'shrines', name: 'Shrines' }, { name: 'Nameless' }, { id: 'songs' }, 'x'] } }))).toEqual([
      'rulesSets: "fen", XP source "shrines" is the pack\'s own: the app can\'t feed it yet, so only the GM puts XP in its bucket (11 G-299).',
      'rulesSets: "fen": xp.sources, entry 2 has no id; it isn\'t read.',
      'rulesSets: "fen", XP source "songs" has no name; party XP would show its id.',
      'rulesSets: "fen", XP source "songs" is the pack\'s own: the app can\'t feed it yet, so only the GM puts XP in its bucket (11 G-299).',
      'rulesSets: "fen": xp.sources, entry 4 has no id; it isn\'t read.',
    ]);
  });

  it('checks magical treasure, shares, the excess and the one-level limit', () => {
    const notes = levelUpNotes(rules({ xp: { treasure: { perGp: 1, magical: 'sometimes' }, shares: { hireling: 2, retainer: 0.5 }, excess: 'banked', maxOneLevelPerSession: 'yes' } }));
    expect(notes).toEqual([
      'rulesSets: "fen": xp.treasure.magical should be true, false or { "option": "<option id>" }; it is read as false (magical treasure gives no XP).',
      'rulesSets: "fen": xp.shares.hireling should be a fraction from 0 to 1; it is read as 0 (no share).',
      'rulesSets: "fen": xp.shares.retainer isn\'t read; a retainer\'s share is xp.retainerShare (hireling is the one key).',
      'rulesSets: "fen": xp.excess "banked" isn\'t one of lost, kept; it is read as lost.',
      'rulesSets: "fen": xp.maxOneLevelPerSession should be true or false.',
      'rulesSets: "fen": xp.excess is read only with xp.maxOneLevelPerSession: true.',
    ]);
  });

  it('says how levelUp.when is mapped, and that it isn’t read beside gates', () => {
    expect(levelUpNotes(rules({ levelUp: { when: 'downtime' } }))).toEqual(['rulesSets: "fen": levelUp.when "downtime" is read as one time gate; write levelUp.gates: [{ "kind": "time" }].']);
    expect(levelUpNotes(rules({ levelUp: { when: 'anyTime' } }))).toEqual(['rulesSets: "fen": levelUp.when "anyTime" is read as no gate; it can go.']);
    expect(levelUpNotes(rules({ levelUp: { when: 'downtime', gates: [] } }))).toEqual(['rulesSets: "fen": levelUp.when isn\'t read beside levelUp.gates; it can go.']);
  });

  it('names a gate it can’t read, and each training field in the wrong shape', () => {
    expect(levelUpNotes(rules({ levelUp: { gates: 'town' } }))).toEqual(['rulesSets: "fen": levelUp.gates should be a list like [{ "kind": "place" }, { "kind": "time" }]; no gate is read.']);
    const notes = levelUpNotes(rules({
      levelUp: { gates: [{ kind: 'season' }, { kind: 'place', option: 3, note: 4 }, { kind: 'requirement', weeks: { roll: 'often' }, cost: { coin: 'lots' }, by: { sameClass: 'yes' }, alone: { weeksTimes: 0 }, xpWhile: 'halved', inDowntime: 'yes' }] },
    }));
    expect(notes).toEqual([
      'rulesSets: "fen", level gate 1: kind "season" isn\'t one of place, time, requirement; it isn\'t read.',
      'rulesSets: "fen", level gate 2: option should be an option id ("training" or "training=on"), or a list of them.',
      'rulesSets: "fen", level gate 2: note should be words.',
      'rulesSets: "fen", level gate 3 (requirement) has no id.',
      'rulesSets: "fen", level gate 3 (requirement) has no name; the notice\'s row would have no words.',
      'rulesSets: "fen", level gate 3 (requirement): weeks should be { "roll": "1d4" } or { "set": 2 } (a whole number of 1 or more); it isn\'t read.',
      'rulesSets: "fen", level gate 3 (requirement): cost should be { "coin": <whole number>, "perWeek": true, "timesLevel"?: true }; it isn\'t read.',
      'rulesSets: "fen", level gate 3 (requirement): by.sameClass should be true or false.',
      'rulesSets: "fen", level gate 3 (requirement): alone should be { "weeksTimes": <number>, "costTimes": <number> }, both above 0; a missing one is read as 1.',
      'rulesSets: "fen", level gate 3 (requirement): xpWhile "halved" isn\'t one of lost, kept; it is read as kept.',
      'rulesSets: "fen", level gate 3 (requirement): inDowntime should be true or false.',
    ]);
  });

  it('checks a person’s mentor: its shape, its place and its classes', () => {
    const pack = {
      classes: [{ id: 'lantern-warden' }],
      locations: [{ id: 'mill' }],
      npcs: [
        { id: 'a', mentor: { level: 'high' } },
        { id: 'b', mentor: { classes: ['reed-witch'], level: 4, trainsTo: 0 } },
        { id: 'c', locationId: 'tower', mentor: { classes: 'any', level: 4 } },
      ],
    };
    expect(levelUpNotes(pack)).toEqual([
      'npcs: "a": mentor should be { "classes": [class ids] | "any", "level": <whole number>, "trainsTo"?: <level>, "placeId"?: <place id> }; the person isn\'t listed as a mentor.',
      'npcs: "b": mentor: trainsTo should be a level, a whole number of 1 or more; it isn\'t read.',
      'npcs: "b": mentor has no placeId and the person no locationId: the GM\'s list shows no place to go.',
      'npcs: "b": mentor names class "reed-witch", which isn\'t a class in this pack (fine if another attached pack has it).',
      'npcs: "c": mentor: place "tower" isn\'t a place in this pack (fine if another attached pack has it).',
    ]);
  });

  it('checks an ability’s own byLevel rows, a trait list with later levels and no classes, and hpGain with no addCon', () => {
    const pack = {
      classes: [{
        id: 'k',
        abilities: [{ name: 'Odd', byLevel: [{ range: 'near' }] }, { name: 'Flat', byLevel: [{ level: 1 }, { level: 1 }] }],
        progression: [{ level: 9, hpGain: { fixed: 1 } }, { level: 10, hpGain: { fixed: 1 } }],
      }],
      traitLists: [{ id: 'knacks', atLevels: [1, 5] }],
      fieldTemplates: [{ id: 'fen-sheet', fields: [{ key: 'knacks', label: 'Knacks', type: 'list', from: 'knacks' }] }],
    };
    expect(levelUpNotes(pack)).toEqual([
      'classes: "k", ability "Odd": byLevel should be a list of rows, each with a whole level of 1 or more ([{ "level": 1, … }, { "level": 5, … }]); a row without one isn\'t read at level-up.',
      'classes: "k", ability "Flat": byLevel\'s rows all share one level; level-up shows no change.',
      'traitLists: "knacks": atLevels with no forClasses; every class picks from it at those levels (if only some classes do, write forClasses: [class ids]).',
      'classes: "k": hpGain on 2 progression rows has no addCon; it is read as false (the CON modifier isn\'t added).',
    ]);
  });

  // Purpose (#2569): the roll at each level reaches players' devices only with every table it opens there; a second
  // table is easy to forget, and two tables that name each other don't stop the check. A table with no rows, or a roll
  // that can give nothing at all, is said too.
  it('checks the roll at each level, its second tables too', () => {
    const roll = (tables) => levelUpNotes({ classes: [{ id: 'k', spellcasting: { runeRoll: 'new-sign' } }], tables });
    expect(roll([{ id: 'new-sign', gmOnly: false, rows: [{ roll: '1', result: 'Nothing' }, { roll: '2', result: 'A sign', spells: ['marsh-door'] }] }])).toEqual([]);
    expect(roll([{ id: 'new-sign', gmOnly: false, rows: [{ roll: '1-6', tableId: 'bright' }] }, { id: 'bright', gmOnly: false, rows: [] }])).toEqual([
      'classes: "k": spellcasting.runeRoll: "bright" has no rows; the roll can\'t be made.',
      'classes: "k": spellcasting.runeRoll: no row of its tables has "spells"; every roll would give nothing.',
    ]);
    const klass = (runeRoll) => ({ id: 'k', spellcasting: { runeRoll } });
    const tables = [
      { id: 'new-sign', gmOnly: false, rows: [{ roll: '2-3', result: 'Nothing' }, { roll: '4-6', tableId: 'bright' }, { roll: '7-8', tableId: 'lost' }] },
      { id: 'bright', rows: [{ roll: '1-4', tableId: 'new-sign' }] },
    ];
    expect(levelUpNotes({ classes: [klass('new-sign')], tables })).toEqual([
      'classes: "k": spellcasting.runeRoll: "bright" is a table players can\'t read; write "gmOnly": false on the table so the level-up page can show it.',
      'classes: "k": spellcasting.runeRoll: "lost" isn\'t a table in this pack (fine if another attached pack has it, marked "gmOnly": false).',
    ]);
    expect(levelUpNotes({ classes: [klass(['new-sign'])], tables })).toEqual(['classes: "k": spellcasting.runeRoll should be one table id; no roll is offered at a level.']);
  });

  // Purpose (#2641): a challenge or new words that the level-up page can't show are named; right ones say nothing.
  it('checks a level’s challenge, and the new words of an ability or a power', () => {
    const pack = (challenge, note) => ({ classes: [{ id: 'k', progression: [{ level: 9, challenge }] }], spells: [{ id: 'reed-hands', byLevel: [{ level: 3, note }] }] });
    expect(levelUpNotes(pack('Win the great lantern.', 'They hold a rope.'))).toEqual([]);
    expect(levelUpNotes(pack(true, 3))).toEqual([
      'spells: "reed-hands": byLevel, level 3: note should be the new words of that level; it isn\'t shown.',
      'classes: "k": level 9 challenge should be the book\'s words on what must be won for that level; none is shown.',
    ]);
  });

  // Purpose (#2569): a language level the app can't read is offered to nobody, so the checker says so.
  it('checks a class’s languages at set levels', () => {
    const pack = (languagesAtLevels, list = [{ id: 'eelish', name: 'Eelish' }]) => ({ rulesSets: [{ id: 'fen', languages: { list } }], classes: [{ id: 'k', languagesAtLevels }] });
    expect(levelUpNotes(pack({ levels: [4, 8], from: ['eelish'] }))).toEqual([]);
    expect(levelUpNotes(pack({ levels: ['4'] }))).toEqual(['classes: "k": languagesAtLevels should be { "levels": [whole levels], "from"?: [language ids], "also"?: [language ids] }; no language is offered at a level.']);
    expect(levelUpNotes(pack({ levels: [4], from: 'eelish', also: ['heronspeech'] }))).toEqual([
      'classes: "k": languagesAtLevels: from should be a list of language ids.',
      'classes: "k": languagesAtLevels: also "heronspeech" isn\'t in this pack\'s languages.list (fine if another attached pack has it).',
    ]);
    // A pack with no list of its own names another pack's: nothing to say.
    expect(levelUpNotes(pack({ levels: [4], from: ['heronspeech'] }, []))).toEqual([]);
  });

  it('runs inside the format notes', () => {
    expect(formatNotes(rules({ levelUp: { when: 'anyTime' } }))).toContain('rulesSets: "fen": levelUp.when "anyTime" is read as no gate; it can go.');
  });
});
