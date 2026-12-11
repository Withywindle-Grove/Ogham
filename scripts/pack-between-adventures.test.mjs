// Tests for the pack checker's rules for life between adventures (scripts/pack-between-adventures.mjs; spec
// town-settlement, SM1, #1140; Testing seam 1). Invented packs only.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { betweenAdventuresFindings } from './pack-between-adventures.mjs';

/** An invented river town's rules, written as SM1 says: nothing to say. */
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
          block: { hours: 4, visits: 1 },
        },
        lodging: { pay: ['byDay', 'inAdvance', 'afterwards'] },
        coinChanging: true,
        checks: [
          { id: 'heron-day', name: 'Heron watch by day', parts: ['dawn', 'day', 'dusk'], chance: { die: 'd6', on: [1] } },
          { id: 'eel-night', name: 'Eels by night', parts: ['night'], chance: { die: 'd6', on: [1, 2] }, onlyWhen: 'activeNight' },
        ],
        procedure: [{ id: 'arrive', name: 'Arrive', icon: 'map-pin', kind: 'step', text: 'Name the gate.' }],
        actions: [
          { id: 'reed-rest', name: 'Rest', kind: 'settlement', at: ['lodging', 'bathhouse'], text: 'Rest a block.', source: 'p. 1' },
          { id: 'heron-banking', name: 'Heron banking', kind: 'downtime', text: 'Coins kept safe.' },
        ],
        book: { title: 'Reed rules', items: [{ id: 'reed-intro', text: 'Life in a river town.' }, { ref: 'reed-rest' }] },
      },
      settlement: {
        services: [
          { id: 'reed-changer', name: 'Reed changer', kind: 'change', sizes: ['Small town', 'City'], fee: { share: 3, unit: 'percent' } },
          { id: 'buy-gear', name: 'Buy gear', kind: 'buy' },
        ],
      },
      downtime: {
        storedPlaces: [
          { name: 'Heron strongbox', kind: 'safe', fee: { share: 2, unit: 'percent', freeAfter: 30 }, rulesRef: 'heron-banking' },
          { name: 'Eel cellar', kind: 'cellar', fee: { sp: 5 }, rulesRef: 'reed-intro' },
        ],
      },
    },
  ],
  locations: [
    { id: 'reedmouth', name: 'Reedmouth', public: true, settlement: { size: 'Small town' } },
    { id: 'reed-market', name: 'The Reed Market', key: '1', parentId: 'reedmouth', public: true },
  ],
  images: [{ id: 'reedmouth-map', file: 'maps/reedmouth.webp', type: 'map', locationIds: ['reedmouth'], public: true, key: [{ mark: 1, name: 'The Reed Market' }, { mark: 'A', name: 'Heron gate' }] }],
});

const section = (pack) => pack.rulesSets[0].betweenAdventures;

describe('the betweenAdventures section and the fields of SM1', () => {
  // Purpose: an invented pack written as SM1 says earns no error and no note.
  it('accepts the section and the fields on an invented pack', () => {
    expect(betweenAdventuresFindings(good())).toEqual({ errors: [], notes: [] });
  });

  // Purpose: a pack without any of these fields says nothing new.
  it('says nothing about a pack without them', () => {
    expect(betweenAdventuresFindings({ rulesSets: [{ id: 'plain', settlement: { services: [{ id: 'x', name: 'X', kind: 'buy' }] } }] })).toEqual({ errors: [], notes: [] });
    expect(betweenAdventuresFindings(null)).toEqual({ errors: [], notes: [] });
  });

  // Purpose: part hours must fill the day, else the app's clock can't place the parts.
  it('refuses part hours that do not sum to the day', () => {
    const pack = good();
    section(pack).time.parts[1].hours = 12;
    expect(betweenAdventuresFindings(pack).errors).toEqual(['rulesSets: "reed-rules-set": betweenAdventures.time.parts: the parts\' hours sum to 28, not the day\'s 24.']);
  });

  // Purpose: a block must divide each part, else a part holds a broken block.
  it('refuses a block that does not divide a part', () => {
    const pack = good();
    section(pack).time.block.hours = 3;
    expect(betweenAdventuresFindings(pack).errors).toEqual([
      'rulesSets: "reed-rules-set": betweenAdventures.time.parts "dawn": its 4 hours don\'t divide into blocks of 3.',
      'rulesSets: "reed-rules-set": betweenAdventures.time.parts "day": its 8 hours don\'t divide into blocks of 3.',
      'rulesSets: "reed-rules-set": betweenAdventures.time.parts "dusk": its 4 hours don\'t divide into blocks of 3.',
      'rulesSets: "reed-rules-set": betweenAdventures.time.parts "night": its 8 hours don\'t divide into blocks of 3.',
    ]);
  });

  // Purpose: bad part, start and block shapes are errors the app can't read.
  it('refuses a part with no id or hours, a bad start hour and a bad block', () => {
    const pack = good();
    section(pack).time = { parts: [{ name: 'All day', hours: 24 }, { id: 'odd', name: 'Odd', hours: 0 }], startsAt: 24, block: { hours: 0 } };
    expect(betweenAdventuresFindings(pack).errors).toEqual([
      'rulesSets: "reed-rules-set": betweenAdventures.time.parts "All day" has no id.',
      'rulesSets: "reed-rules-set": betweenAdventures.time.parts "odd": hours should be a whole number of 1 or more.',
      'rulesSets: "reed-rules-set": betweenAdventures.time.startsAt should be the hour the first part starts, a whole number from 0 to 23.',
      'rulesSets: "reed-rules-set": betweenAdventures.time.block should be { hours, visits }, its hours a whole number of 1 or more.',
    ]);
  });

  // Purpose: a way to pay the app doesn't know is named.
  it('names an unknown way to pay', () => {
    const pack = good();
    section(pack).lodging.pay = ['byDay', 'onCredit'];
    expect(betweenAdventuresFindings(pack).errors).toEqual(['rulesSets: "reed-rules-set": betweenAdventures.lodging.pay: "onCredit" isn\'t a way to pay the app knows (byDay, inAdvance, afterwards).']);
  });

  // Purpose: entries need an id and a name, one id each; a book's ref must name an action of the section.
  it('refuses entries with no id or name, two ids alike, and a ref to nothing', () => {
    const pack = good();
    section(pack).actions.push({ id: 'reed-rest', name: 'Rest again', kind: 'settlement' });
    section(pack).checks.push({ name: 'No id', parts: ['day'], chance: { die: 'd6', on: [1] } });
    section(pack).book.items.push({ ref: 'reed-swim' });
    expect(betweenAdventuresFindings(pack).errors).toEqual([
      'rulesSets: "reed-rules-set": betweenAdventures.checks "No id" has no id.',
      'rulesSets: "reed-rules-set": betweenAdventures.actions has two entries with the id "reed-rest"; each needs its own.',
      'rulesSets: "reed-rules-set": betweenAdventures.book item 3: its ref "reed-swim" names no action of the section.',
    ]);
  });

  // Purpose: likely slips are notes, never a failed check.
  it('notes coinChanging, a check part, a chance, an action kind and place types, and an empty book item', () => {
    const pack = good();
    const s = section(pack);
    s.coinChanging = 'yes';
    s.checks[0].parts = ['day', 'noon'];
    s.checks[1].chance = { die: 'd6' };
    s.actions[0].kind = 'routine';
    s.actions[0].at = 'lodging';
    s.book.items.push({ id: 'blank' });
    const { errors, notes } = betweenAdventuresFindings(pack);
    expect(errors).toEqual([]);
    expect(notes).toEqual([
      'rulesSets: "reed-rules-set": betweenAdventures.coinChanging: write true, or leave it out for no changing of coins (ts-58).',
      'rulesSets: "reed-rules-set": betweenAdventures.checks "heron-day": the part "noon" names no part of the section\'s time.',
      'rulesSets: "reed-rules-set": betweenAdventures.checks "eel-night": chance should be { die, on }, a die and the list of rolls that hit.',
      'rulesSets: "reed-rules-set": betweenAdventures.actions "reed-rest": kind should be "settlement" or "downtime".',
      'rulesSets: "reed-rules-set": betweenAdventures.actions "reed-rest": at should be a list of place types.',
      'rulesSets: "reed-rules-set": betweenAdventures.book item 3 has neither text nor a ref.',
    ]);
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

  // Purpose: a stored place's fee shape and its rulesRef are checked; a ref may sit in another pack, so it's a note.
  it("checks a stored place's fee and rulesRef", () => {
    const pack = good();
    pack.rulesSets[0].downtime.storedPlaces = [
      { name: 'Odd fee', kind: 'safe', fee: { share: 2, freeAfter: -1 } },
      { name: 'Lost ref', kind: 'safe', fee: '1 gp', rulesRef: 'reed-swim' },
    ];
    expect(betweenAdventuresFindings(pack).notes).toEqual([
      'rulesSets: "reed-rules-set".downtime.storedPlaces "Odd fee": fee should be an amount, or { share, unit: "percent", freeAfter? }.',
      'rulesSets: "reed-rules-set".downtime.storedPlaces "Lost ref": rulesRef "reed-swim" names no book item or action in this pack (it may be in another pack of the stack).',
    ]);
  });

  // Purpose: the public mark is only `true`, and only on a settlement or its place or a map; a map's key needs mark and name.
  it('checks the public mark and a map key', () => {
    const pack = good();
    pack.locations.push({ id: 'far-hill', name: 'Far hill', public: true }, { id: 'reed-gate', name: 'Reed gate', parentId: 'reedmouth', public: 'yes' });
    pack.images[0].public = 1;
    pack.images[0].key.push({ mark: 2 }, 'odd');
    expect(betweenAdventuresFindings(pack).notes).toEqual([
      'locations: "far-hill": public marks a settlement or a place in one; this place is neither, so the mark does nothing.',
      'locations: "reed-gate": public should be true, or left out.',
      'images: "reedmouth-map": public should be true, or left out.',
      'images: "reedmouth-map": key line 3 should be { mark, name }; the app leaves it out.',
      'images: "reedmouth-map": key line 4 should be { mark, name }; the app leaves it out.',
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

  // Purpose: an error fails the check (exit 1) and is printed; a good pack passes with no word about the section.
  it('fails on an error and passes the invented pack', () => {
    const pack = good();
    section(pack).time.block.hours = 3;
    section(pack).checks[0].onHit = { tableId: 'eel-troubles' };
    const bad = run(pack);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain("its 4 hours don't divide into blocks of 3.");
    expect(bad.stdout).toContain('onHit.tableId "eel-troubles" names no table in this pack');
    const fine = run(good());
    expect(fine.stdout).not.toContain('betweenAdventures');
    expect(fine.status).toBe(0);
  }, 60_000);
});
