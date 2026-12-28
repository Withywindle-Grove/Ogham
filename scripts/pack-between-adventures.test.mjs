// Tests for the pack checker's rules for a town's time, rooms, coins and checks (scripts/pack-between-adventures.mjs;
// #2241; docs/specs/town.md, TWN1; Testing seam 1). Invented packs only.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { betweenAdventuresFindings } from './pack-between-adventures.mjs';

/** An invented river town's rules, written as 07 says: nothing to say. */
const good = () => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'reed-rules', name: 'Reed rules', kind: 'setting' },
  rulesSets: [
    {
      id: 'reed-rules-set',
      name: 'Reed rules',
      betweenAdventures: {
        option: 'reed-settlement',
        time: {
          parts: [
            { id: 'dawn', name: 'Dawn', hours: 4 },
            { id: 'day', name: 'Day', hours: 8 },
            { id: 'dusk', name: 'Dusk', hours: 4 },
            { id: 'night', name: 'Night', hours: 8 },
          ],
          startsAt: 4,
        },
        lodging: { pay: ['byDay', 'inAdvance', 'afterwards'] },
        coinChanging: true,
        checks: [
          { id: 'heron-day', name: 'Heron watch by day', parts: ['dawn', 'day', 'dusk'], chance: { die: 'd6', on: [1] } },
          { id: 'eel-night', name: 'Eels by night', parts: ['night'], chance: { die: 'd6', on: [1, 2] }, onlyWhen: 'active' },
        ],
      },
      settlement: {
        services: [
          { id: 'reed-changer', name: 'Reed changer', kind: 'change', sizes: ['Small town', 'City'], fee: { share: 3, unit: 'percent' } },
          { id: 'buy-gear', name: 'Buy gear', kind: 'buy' },
        ],
      },
      downtime: {
        storedPlaces: [
          { name: 'Heron strongbox', kind: 'safe', fee: { share: 2, unit: 'percent', freeAfter: 30 } },
          { name: 'Eel cellar', kind: 'cellar', fee: { sp: 5 }, freeAfter: { amount: 1, unit: 'month' } },
        ],
      },
    },
  ],
  images: [{ id: 'reedmouth-map', file: 'maps/reedmouth.webp', type: 'map', key: [{ mark: 1, name: 'The Reed Market' }, { mark: 'A', name: 'Heron gate' }] }],
});

const section = (pack) => pack.rulesSets[0].betweenAdventures;
const NO_DAWN_OR_DUSK = 'rulesSets: "reed-rules-set": betweenAdventures.time.parts: no part has the id "dawn" or "dusk"; the app takes that hour from the setting\'s daylight, else 06:00 for dawn and 18:00 for dusk.';

describe("the betweenAdventures section and the town's fields", () => {
  // Purpose: an invented pack written as 07 says earns no error and no note.
  it('accepts the section and the fields on an invented pack', () => {
    expect(betweenAdventuresFindings(good())).toEqual({ errors: [], notes: [] });
  });

  // Purpose: a pack without any of these fields says nothing new.
  it('says nothing about a pack without them', () => {
    expect(betweenAdventuresFindings({ rulesSets: [{ id: 'plain', settlement: { services: [{ id: 'x', name: 'X', kind: 'buy' }] }, downtime: { storedPlaces: [{ name: 'Bare hut' }] } }] })).toEqual({ errors: [], notes: [] });
    expect(betweenAdventuresFindings(null)).toEqual({ errors: [], notes: [] });
  });

  // Purpose: part hours must fill the day, else the app's clock can't place the parts.
  it('refuses part hours that do not sum to the day', () => {
    const pack = good();
    section(pack).time.parts[1].hours = 12;
    expect(betweenAdventuresFindings(pack).errors).toEqual(['rulesSets: "reed-rules-set": betweenAdventures.time.parts: the parts\' hours sum to 28, not the day\'s 24.']);
  });

  // Purpose: bad part and start shapes are errors the app can't read.
  it('refuses a part with no id or hours, and a bad start hour', () => {
    const pack = good();
    section(pack).time = { parts: [{ name: 'All day', hours: 24 }, { id: 'odd', name: 'Odd', hours: 0 }], startsAt: 24 };
    expect(betweenAdventuresFindings(pack).errors).toEqual([
      'rulesSets: "reed-rules-set": betweenAdventures.time.startsAt should be the hour the first part starts, a whole number from 0 to 23.',
      'rulesSets: "reed-rules-set": betweenAdventures.time.parts "All day" has no id.',
      'rulesSets: "reed-rules-set": betweenAdventures.time.parts "odd": hours should be a whole number of 1 or more.',
    ]);
  });

  // Purpose: a section, a time, a list of parts and a lodging of the wrong kind are each named, and never stop the checker.
  it('refuses a section, a time, parts and a lodging of the wrong kind', () => {
    const errorsWith = (change) => {
      const pack = good();
      change(pack);
      return betweenAdventuresFindings(pack).errors;
    };
    expect(errorsWith((p) => (p.rulesSets[0].betweenAdventures = 'busy'))).toEqual(['rulesSets: "reed-rules-set": betweenAdventures should be an object.']);
    expect(errorsWith((p) => (section(p).time = 'all day'))).toEqual(['rulesSets: "reed-rules-set": betweenAdventures.time should be { parts, startsAt }.']);
    expect(errorsWith((p) => (section(p).time.parts = 'day'))).toEqual(['rulesSets: "reed-rules-set": betweenAdventures.time.parts should be a list.']);
    expect(errorsWith((p) => (section(p).lodging = ['byDay']))).toEqual(['rulesSets: "reed-rules-set": betweenAdventures.lodging should be { pay }, pay a list of ways to pay (byDay, inAdvance, afterwards).']);
  });

  // Purpose: the app finds dawn and dusk by the parts' ids, so parts without them get a note that says what it does.
  it('notes parts with no dawn or no dusk', () => {
    const pack = good();
    section(pack).checks = [];
    section(pack).time = { parts: [{ id: 'all', name: 'Whole day', hours: 24 }] };
    expect(betweenAdventuresFindings(pack)).toEqual({ errors: [], notes: [NO_DAWN_OR_DUSK] });
    section(pack).time = { parts: [{ id: 'dawn', name: 'Dawn', hours: 24 }] };
    expect(betweenAdventuresFindings(pack).notes).toEqual([NO_DAWN_OR_DUSK.replace('"dawn" or "dusk"', '"dusk"')]);
  });

  // Purpose: a way to pay the app doesn't know is named.
  it('names an unknown way to pay', () => {
    const pack = good();
    section(pack).lodging.pay = ['byDay', 'onCredit'];
    expect(betweenAdventuresFindings(pack).errors).toEqual(['rulesSets: "reed-rules-set": betweenAdventures.lodging.pay: "onCredit" isn\'t a way to pay the app knows (byDay, inAdvance, afterwards).']);
  });

  // Purpose: a check needs an id and a name, and one id each.
  it('refuses checks with no id or name, and two ids alike', () => {
    const pack = good();
    const chance = { die: 'd6', on: [1] };
    section(pack).checks.push({ id: 'eel-night', name: 'Eels again', chance }, { name: 'No id', parts: ['day'], chance }, { id: 'no-name', chance });
    expect(betweenAdventuresFindings(pack).errors).toEqual([
      'rulesSets: "reed-rules-set": betweenAdventures.checks has two entries with the id "eel-night"; each needs its own.',
      'rulesSets: "reed-rules-set": betweenAdventures.checks "No id" has no id.',
      'rulesSets: "reed-rules-set": betweenAdventures.checks "no-name" has no name.',
    ]);
  });

  // Purpose: likely slips are notes, never a failed check.
  it('notes coinChanging, a check part and a chance', () => {
    const pack = good();
    const s = section(pack);
    s.coinChanging = 'yes';
    s.checks[0].parts = ['day', 'noon'];
    s.checks[1].chance = { die: 'd6' };
    const { errors, notes } = betweenAdventuresFindings(pack);
    expect(errors).toEqual([]);
    expect(notes).toEqual([
      'rulesSets: "reed-rules-set": betweenAdventures.coinChanging: write true, or leave it out for no changing of coins (ts-58).',
      'rulesSets: "reed-rules-set": betweenAdventures.checks "heron-day": the part "noon" names no part of the section\'s time.',
      'rulesSets: "reed-rules-set": betweenAdventures.checks "eel-night": chance should be { die, on }, a die and the list of rolls that hit.',
    ]);
  });

  // Purpose: a check here waits on "active" alone; the two older words get a note to write it, another word one that
  // says the check always runs.
  it("notes a check's onlyWhen that isn't active", () => {
    const pack = good();
    section(pack).checks[0].onlyWhen = 'outDay';
    section(pack).checks[1].onlyWhen = 'rainy';
    expect(betweenAdventuresFindings(pack)).toEqual({
      errors: [],
      notes: [
        'rulesSets: "reed-rules-set": betweenAdventures.checks "heron-day": onlyWhen "outDay" is a mode\'s word; here it reads as "active", so write that.',
        'rulesSets: "reed-rules-set": betweenAdventures.checks "eel-night": onlyWhen should be "active", or left out; the app reads "rainy" as always.',
      ],
    });
  });

  // Purpose: a check's onHit.tableId names its table (#1175): one this pack has is fine; one it lacks is a note, as it
  // may sit in another pack of the stack; an onHit that isn't an object is a note.
  it("checks the table a check's onHit names", () => {
    const pack = good();
    pack.tables = [{ id: 'heron-troubles', name: 'Heron troubles', rows: [] }];
    const s = section(pack);
    s.checks[0].onHit = { tableId: 'heron-troubles' };
    expect(betweenAdventuresFindings(pack)).toEqual({ errors: [], notes: [] });
    s.checks[0].onHit = { tableId: 'eel-troubles' };
    s.checks[1].onHit = 'eel-troubles';
    expect(betweenAdventuresFindings(pack)).toEqual({
      errors: [],
      notes: [
        'rulesSets: "reed-rules-set": betweenAdventures.checks "heron-day": onHit.tableId "eel-troubles" names no table in this pack (fine if another attached pack has it).',
        'rulesSets: "reed-rules-set": betweenAdventures.checks "eel-night": onHit should be { tableId }, the table a hit rolls.',
      ],
    });
  });

  // Purpose: a service's fee the app can't work out is an error; an unknown kind and bad sizes are notes.
  it("checks a service's kind, sizes and fee", () => {
    const pack = good();
    pack.rulesSets[0].settlement.services = [
      { id: 'odd-kind', name: 'Odd kind', kind: 'barter' },
      { id: 'odd-sizes', name: 'Odd sizes', kind: 'buy', sizes: 'City' },
      { id: 'odd-fee', name: 'Odd fee', kind: 'change', fee: 3 },
    ];
    expect(betweenAdventuresFindings(pack)).toEqual({
      errors: ['rulesSets: "reed-rules-set".settlement.services "odd-fee": fee should be { share, unit: "percent" }, share a number of 0 or more.'],
      notes: [
        'rulesSets: "reed-rules-set".settlement.services "odd-kind": kind "barter" isn\'t one the app knows (buy, sell, identify, store, loan, change, other); it reads as other.',
        'rulesSets: "reed-rules-set".settlement.services "odd-sizes": sizes should be a list of settlement sizes, the words a place\'s settlement.size uses.',
      ],
    });
  });

  // Purpose: a stored place's fee and its freeAfter are checked, the freeAfter in the fee or beside it; a unit the app
  // doesn't know would leave a fee that never ends, so the note says so.
  it("checks a stored place's fee and freeAfter", () => {
    const pack = good();
    pack.rulesSets[0].downtime.storedPlaces = [
      { name: 'Odd fee', kind: 'safe', fee: { share: -2 } },
      { name: 'Odd days', kind: 'safe', fee: { share: 2, freeAfter: -1 } },
      { name: 'Odd unit', kind: 'safe', fee: '1 gp', freeAfter: { amount: 1, unit: 'tide' } },
      { name: 'Weeks', kind: 'safe', fee: { sp: 1, freeAfter: { amount: 2, unit: 'weeks' } } },
    ];
    const after = 'freeAfter should be a whole number of days, or { amount, unit }, unit "day", "week" or "month"; the app leaves it out, so the fee never ends.';
    expect(betweenAdventuresFindings(pack).notes).toEqual([
      'rulesSets: "reed-rules-set".downtime.storedPlaces "Odd fee": fee should be an amount, or { share, unit: "percent" }.',
      `rulesSets: "reed-rules-set".downtime.storedPlaces "Odd days": ${after}`,
      `rulesSets: "reed-rules-set".downtime.storedPlaces "Odd unit": ${after}`,
    ]);
  });

  // Purpose: a line of a map's key needs a mark and a name; a key that is no list is named.
  it('checks a map key', () => {
    const pack = good();
    pack.images[0].key.push({ mark: 2 }, 'odd');
    pack.images.push({ id: 'far-map', type: 'map', key: 'none' });
    expect(betweenAdventuresFindings(pack).notes).toEqual([
      'images: "reedmouth-map": key line 3 should be { mark, name }; the app leaves it out.',
      'images: "reedmouth-map": key line 4 should be { mark, name }; the app leaves it out.',
      'images: "far-map": key should be a list of { mark, name }.',
    ]);
  });
});

describe('npm run pack:check prints them', () => {
  const run = (pack) => {
    const dir = mkdtempSync(join(tmpdir(), 'between-'));
    const file = join(dir, 'reed.pack.json');
    writeFileSync(file, JSON.stringify(pack));
    try {
      return spawnSync('node', ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  // Purpose: an error fails the check (exit 1) and is printed beside the notes; a good pack passes with no word about
  // the section.
  it('fails on an error and passes the invented pack', () => {
    const pack = good();
    section(pack).time.startsAt = 24;
    section(pack).checks[0].onHit = { tableId: 'eel-troubles' };
    const bad = run(pack);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain('betweenAdventures.time.startsAt should be the hour the first part starts');
    expect(bad.stdout).toContain('onHit.tableId "eel-troubles" names no table in this pack');
    const fine = run(good());
    expect(fine.stdout).not.toContain('betweenAdventures');
    expect(fine.status).toBe(0);
  }, 60_000);
});
