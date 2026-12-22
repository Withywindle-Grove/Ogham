// Names every object inherits (`constructor`, `prototype`, `__proto__`) in a pack file (#1599): never a part, never read,
// at the top level or inside an entry. Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../brand.ts';
import { movementOf } from '../characters/movement.ts';
import { raceScores } from '../characters/creation.ts';
import { forClass } from '../characters/firstSpells.ts';
import { savesOf, skillsOf } from '../characters/play.ts';
import { timeUnits } from '../expedition/clock.ts';
import { isTreasure } from '../inventory/encumbrance.ts';
import { hiddenFacts } from '../inventory/hiddenFacts.ts';
import { withEntryBlocks } from '../inventory/lineItem.ts';
import { weaponModesOf } from '../inventory/weaponModes.ts';
import { raceClassLimit } from './classLimits.ts';
import { readPackJson } from './packFile.ts';
import { readPackMarkdown } from './packMarkdown.ts';
import { FORBIDDEN_STEPS } from './patchPath.ts';
import { classReachNotes } from './raceReach.ts';

/** The pack as text: `__proto__` is written into the JSON by hand, as a file would hold it (an object literal can't). */
const file = (parts: string) =>
  `{ "format": "tabletop-pack", "formatVersion": 2, "meta": { "name": "River Rules", "version": "0.2", "kind": "setting" }, "items": [{ "id": "lantern", "name": "Lantern" }]${parts} }`;
const read = (parts: string) => {
  const result = readPackJson(file(parts));
  if (!result.ok) throw new Error(result.message);
  return result.pack;
};
const unknownPart = (name: string) => `"${name}" isn't a part ${BRAND.appName} knows; it was left out.`;

describe('inherited names in a pack file', () => {
  // Purpose: a part with an inherited name is an unknown part, said once in the usual words, and the rest still imports.
  it.each(FORBIDDEN_STEPS)('leaves out a top-level "%s" as an unknown part', (name) => {
    const pack = read(`, "${name}": [{ "id": "bog-lurker", "name": "Bog lurker" }]`);
    expect(pack.warnings).toEqual([unknownPart(name)]);
    expect(pack.problems).toEqual([]);
    expect(pack.entries.map((e) => e.packEntryId)).toEqual(['lantern']);
  });

  // Purpose: the same name inside an entry, inside a list in it or in the meta is taken out before anything reads it, and
  // said once however often it is written.
  it.each(FORBIDDEN_STEPS)('takes a nested "%s" out of an entry and the meta, and says so once', (name) => {
    const odd = `"${name}": { "hp": 9 }`;
    const pack = read(`, "statBlocks": [{ "id": "bog-lurker", "name": "Bog lurker", ${odd}, "fields": { "Move": "60 ft", ${odd} }, "attacks": [{ "name": "Bite", ${odd} }] }]`);
    expect(pack.warnings).toEqual([unknownPart(name)]);
    const data = pack.entries.find((e) => e.packEntryId === 'bog-lurker')!.data;
    // Read as text: toEqual passes over an own "__proto__".
    expect(JSON.stringify(data)).toBe('{"id":"bog-lurker","name":"Bog lurker","fields":{"Move":"60 ft"},"attacks":[{"name":"Bite"}]}');

    const inMeta = readPackJson(file('').replace('"kind"', `"licence": { "by": "Wren", ${odd} }, "kind"`));
    expect(inMeta.ok && JSON.stringify(inMeta.pack.meta.extra)).toBe('{"licence":{"by":"Wren"}}');
    expect(inMeta.ok && inMeta.pack.warnings).toEqual([unknownPart(name)]);
  });

  // Purpose: a rules set's "__proto__" can't slip sections in when the rules sets are merged (Object.assign follows it).
  it('gives the merged rules sets nothing from "__proto__"', () => {
    const pack = read(', "rulesSets": [{ "id": "river", "name": "River", "__proto__": { "saveCategories": [{ "key": "D", "name": "Drowning" }] } }]');
    const rules = pack.entries.filter((e) => e.kind === 'rulesSet').map((e) => e.data);
    expect(savesOf({ 'saves.D': 12 }, rules).map((s) => s.name)).toEqual(['Save D']);
  });

  // Purpose: a file nested very deeply is still searched to the bottom, not stopped by the search itself.
  it('searches a deeply nested entry', () => {
    const deep = 20_000;
    const pack = read(`, "conditions": [{ "id": "soaked", "name": "Soaked", "more": ${'['.repeat(deep)}{ "constructor": 1 }${']'.repeat(deep)} }]`);
    expect(pack.warnings).toContain(unknownPart('constructor'));
  });

  // Purpose: hiding a field with an inherited name hides nothing, so the author is told, as for any field not there.
  it('says a gmOnly naming "constructor" hides nothing', () => {
    const pack = read(', "spells": [{ "id": "marsh-light", "name": "Marsh light", "gmOnly": ["constructor"] }]');
    expect(pack.warnings).toEqual([`spells: "Marsh light" hides "constructor", which isn't one of its own fields, so nothing is hidden. Name a field of the entry itself, like "fields".`]);
  });

  // Purpose: a Markdown stat line with an inherited name is left out and said once, "__proto__" as the other two.
  it.each(FORBIDDEN_STEPS)('leaves out a Markdown stat line "%s"', (name) => {
    const result = readPackMarkdown(`# Pack: River Rules\n\n## statblock: Bog lurker\nMove: 60 ft\n${name}: 9\n\n## statblock: Fen shade\n${name}: 9\n`);
    expect(result.ok && result.pack.warnings).toEqual([unknownPart(name)]);
    expect(result.ok && result.pack.entries[0]!.data.fields).toEqual({ Move: '60 ft' });
  });

  // Purpose: a Markdown value with an inherited name as its coin or time unit is never taken as a known one, and the name is
  // said once though both readers leave it out.
  it('takes no Markdown coin or time unit named "constructor"', () => {
    const result = readPackMarkdown('# Pack: River Rules\n\n## item: Lantern\nvalue: 1 constructor\n\n## statblock: Bog lurker\nconstructor: 9\n\n## light: Torch\nduration: 6 constructor\n');
    expect(result.ok && result.pack.warnings).toEqual([
      'light "Torch": duration "6 constructor" needs a number and a unit, like "6 turns"; it was left out.',
      unknownPart('constructor'),
    ]);
  });

  // Purpose: a Markdown heading with an inherited name is an unknown kind of entry, said in the usual words.
  it('leaves out a Markdown entry of kind "constructor"', () => {
    const result = readPackMarkdown('# Pack: River Rules\n\n## item: Lantern\ncategory: gear\n\n## constructor: Bog lurker\nhp: 9\n');
    expect(result.ok && result.pack.warnings).toEqual([`"constructor" isn't a kind of entry ${BRAND.appName} knows; "Bog lurker" was left out.`]);
  });
});

describe('inherited names looked up in a table a pack fills', () => {
  // Purpose: a class whose id is an inherited name is not in a race's class table unless the race names it, so it stays
  // closed, and the checker doesn't say the race already names it.
  it('keeps a class with the id "constructor" closed to a race that does not list it', () => {
    const race = { classMaxLevels: { 'lantern-warden': 8 } };
    expect(raceClassLimit(race, 'constructor')).toMatchObject({ open: false, closedBy: 'unlisted' });
    const entries = [
      { kind: 'race', packEntryId: 'reedfolk', name: 'Reedfolk', data: race },
      { kind: 'class', packEntryId: 'constructor', name: 'Raft builder', data: { raceMaxLevels: { reedfolk: 4 } } },
    ] as const;
    expect(classReachNotes([...entries])).toEqual([]);
  });

  // Purpose: a spell field that doesn't differ by class reads the same for a class with the id "constructor", and a rules
  // set's own time length with that id still counts.
  it('reads a spell field and a time length for the id "constructor"', () => {
    const duration = { value: 6, unit: 'turn' };
    expect(forClass(duration, ['constructor'])).toBe(duration);
    const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 }, [{ id: 'constructor', name: 'Bell', seconds: 1800, showOnClock: false }]);
    expect(units.constructor).toBe(1800);
  });

  // Purpose: a race's change to a score nobody has ("toString") changes nothing, so no words are stored among the scores.
  it('gives a character no score named "toString"', () => {
    const race = { kind: 'race', packEntryId: 'reedfolk', name: 'Reedfolk', data: { abilityModifiers: { STR: 1, toString: 1 } } } as unknown as Parameters<typeof raceScores>[1];
    const { scores } = raceScores({ STR: 10 }, race);
    expect(Object.entries(scores)).toEqual([['STR', 11]]);
  });

  // Purpose: a pack's own skill, field or weapon key that is spelled like an inherited name is still shown or carried.
  it('keeps a skill, a hidden field and a weapon key named "toString"', () => {
    expect(skillsOf({ 'skills.toString': 2 }, { skills: { die: 'd6', names: {} } })).toHaveLength(1);

    const line = { identified: true, revealedFields: ['name', 'magic'], category: 'gear', chargesHidden: false, details: { fields: {} } } as unknown as Parameters<typeof hiddenFacts>[0];
    expect(hiddenFacts(line, { fields: { toString: 'Cold' }, gmOnly: ['fields.toString'] }).map((f) => f.id)).toContain('fields.toString');

    expect(withEntryBlocks({ weapon: { damage: '1d6' } }, { weapon: { damage: '1d6', toString: 'x' } }).fromEntry).toEqual(['weapon.toString']);
  });

  // Purpose: words a pack writes as a value (a weapon's button, a layout's movement fill, an item's category) match only the
  // app's or the pack's own names, never an inherited one.
  it('matches no button, movement mode or treasure category named "constructor"', () => {
    const list = [{ id: 'held', name: 'Held' }, { id: 'thrown', name: 'Thrown' }];
    expect(weaponModesOf({ weapon: { modes: { button: 'grip', list } } })).not.toBeNull();
    expect(weaponModesOf({ weapon: { modes: { button: 'constructor', list } } })).toBeNull();

    const fields = [{ key: 'odd', label: 'Odd', fill: 'movement.constructor' }];
    const movement = movementOf({ rulesSets: [{ movement: { default: 50 } }], race: null, raceName: null, filled: {}, load: null, fields });
    expect(movement.rows.map((r) => r.label)).not.toContain('Odd');

    expect(isTreasure({ category: 'gem' }, { treasureWeights: { gem: 1 } })).toBe(true);
    expect(isTreasure({ category: 'constructor' }, { treasureWeights: { gem: 1 } })).toBe(false);
  });
});
