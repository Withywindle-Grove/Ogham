// Tests for the pack checker's fields of the Pack tab (scripts/pack-things.mjs; PKT3 of docs/specs/pack-tab.md, #1868).
// Invented packs only: crowns, a Muscle score, bronze and bent things.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPackJson } from '../src/modules/library/packFile.ts';
import { thingNotes, thingReferenceNotes } from './pack-things.mjs';

/** An invented setting that writes every field the way 07 says. */
const good = () => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-rules', name: 'Fen rules' },
  rulesSets: [
    {
      id: 'fen',
      name: 'Fen',
      abilities: ['WIT', { key: 'MUS', name: 'Muscle' }],
      currency: [{ key: 'cr', label: 'crowns', valueInBase: 1, metal: 'gold' }],
      encumbrance: {
        mode: 'coin',
        coin: { unit: { one: 'stone', many: 'stones' }, tiers: [{ label: 'Light', max: 400, effect: 'Normal pace' }] },
        slot: { unit: { one: 'peg', many: 'pegs' }, coinsPerSlot: 100, tiers: [{ label: 'Light', maxSlots: 8, effect: 'Normal pace' }] },
        scoreLimit: { ability: 'MUS', table: [{ min: 3, add: -50 }, { min: 16, add: 50 }] },
        byOption: { 'load=pegs': { mode: 'slot', scoreLimit: { table: [{ min: 16, add: 1 }] } }, 'load=plain': { scoreLimit: { table: [] } } },
      },
    },
  ],
  conditions: [
    { id: 'weary', name: 'Weary', notes: 'Slow.' },
    { id: 'bent', name: 'Bent', appliesTo: 'item', notes: 'Hits less.', endsWith: 'Straighten it', next: 'broken', effects: { attack: -1, damage: -1, minDamage: 1 } },
    { id: 'broken', name: 'Broken', appliesTo: 'item', notes: 'No use.', stopsWorking: true, effects: { halfDamage: true, ac: -1 } },
    { id: 'bronze', name: 'Bronze', appliesTo: 'item', notes: 'Heavier by half.', endsWith: 'Remove', effects: { damage: -1 } },
  ],
});
const withLoad = (encumbrance) => ({ ...good(), rulesSets: [{ ...good().rulesSets[0], encumbrance }] });
const withCondition = (condition) => ({ ...good(), conditions: [...good().conditions, { id: 'odd', name: 'Odd', notes: 'Odd.', ...condition }] });

/** The command on packs written to a folder of their own. */
function run(...packs) {
  const folder = mkdtempSync(join(tmpdir(), 'pack-things-'));
  try {
    const files = packs.map((pack, i) => join(folder, `p${i}.pack.json`));
    packs.forEach((pack, i) => writeFileSync(files[i], JSON.stringify(pack)));
    const { stdout, status } = spawnSync('node', ['scripts/check-pack.mjs', ...files], { encoding: 'utf8' });
    return { stdout, status };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe('the load’s fields', () => {
  // Purpose: a pack that writes every field as 07 says, a byOption's part and its empty table included, gets no line.
  it('is silent on the shapes of 07', () => {
    expect(thingNotes(good())).toEqual([]);
    expect(thingReferenceNotes([good()])).toEqual([]);
  });

  // Purpose: a unit without both words, and a coinsPerSlot below 1 or not whole, are each named with what the app does.
  it('warns on a unit or a coinsPerSlot the app can’t read', () => {
    expect(thingNotes(withLoad({ coin: { unit: 'stones' }, slot: { unit: { one: 'peg' }, coinsPerSlot: 0 } }))).toEqual([
      'Warning: rulesSets: "fen": encumbrance: coin.unit should be { "one", "many" } in words; the app says "coins".',
      'Warning: rulesSets: "fen": encumbrance: slot.unit should be { "one", "many" } in words; the app says "slots".',
      'Warning: rulesSets: "fen": encumbrance: slot.coinsPerSlot should be a whole number of 1 or more; without one coin takes no slot.',
    ]);
  });

  // Purpose: two rows with one min are named once, by the min, wherever the section stands.
  it('warns on two rows of a scoreLimit with one min', () => {
    const twice = { table: [{ min: 16, add: 1 }, { min: 16, add: 2 }, { min: 16, add: 3 }, { min: 3, add: 0 }] };
    expect(thingNotes(withLoad({ scoreLimit: { ability: 'MUS', ...twice } }))).toEqual(['Warning: rulesSets: "fen": encumbrance: scoreLimit.table has two rows with min 16; the app reads the first.']);
    expect(thingNotes(withLoad({ byOption: { 'load=pegs': { scoreLimit: twice } } }))).toEqual([expect.stringContaining('encumbrance, byOption "load=pegs": scoreLimit.table has two rows with min 16')]);
    const top = good();
    top.rulesSets[0].byOption = { 'load=pegs': { encumbrance: { scoreLimit: twice } } };
    expect(thingNotes(top)).toEqual([expect.stringContaining('encumbrance, byOption "load=pegs": scoreLimit.table has two rows with min 16')]);
  });

  // Purpose: a scoreLimit of another shape is said, never passed over.
  it('warns on a scoreLimit of another shape', () => {
    for (const scoreLimit of [[], null]) expect(thingNotes(withLoad({ scoreLimit }))).toEqual([expect.stringMatching(/scoreLimit should be \{.*To switch the rule off, write "table": \[\]\./)]);
    expect(thingNotes(withLoad({ scoreLimit: {} }))).toEqual([expect.stringContaining('scoreLimit.ability should be'), expect.stringContaining('scoreLimit.table should be a list')]);
    expect(thingNotes(withLoad({ scoreLimit: { ability: 'MUS', table: [{ min: 16, add: 1.5 }] } }))).toEqual([expect.stringContaining('scoreLimit.table should be a list')]);
  });

  // Purpose: a pack on top of one it requires may give the table alone, as the app then takes the ability from the pack below.
  it('is silent on a supplement’s table with no ability of its own', () => {
    const table = [{ min: 15, add: 40 }];
    expect(thingNotes({ ...withLoad({ scoreLimit: { table } }), meta: { id: 'reed-zine', requires: [{ packId: 'fen-rules' }] } })).toEqual([]);
    expect(thingNotes(withLoad({ scoreLimit: { table } }))).toHaveLength(1);
  });

  // Purpose: an empty table is the off switch, so a pack that requires none may write it with no ability.
  it('is silent on an empty table with no ability', () => {
    expect(thingNotes(withLoad({ scoreLimit: { table: [] } }))).toEqual([]);
  });

  // Purpose: a supplement's table that no pack given with it has an ability for is said, as the app then reads no rule; its
  // empty table is not, nor one checked alone.
  it('warns on a table when no pack given names an ability', () => {
    const supplement = (table) => ({ ...withLoad({ scoreLimit: { table } }), meta: { id: 'reed-zine', requires: [{ packId: 'fen-rules' }] } });
    const rows = supplement([{ min: 15, add: 40 }]);
    expect(thingReferenceNotes([withLoad({}), rows], true)).toEqual(['Warning: rulesSets: "fen": encumbrance: scoreLimit has a table, but no scoreLimit in any of these packs names an ability; the app reads none.']);
    expect(thingReferenceNotes([good(), rows], true)).toEqual([]);
    expect(thingReferenceNotes([withLoad({}), supplement([])], true)).toEqual([]);
    expect(thingReferenceNotes([rows])).toEqual([]);
  });

  // Purpose: the rule that counts things in place of weight is not built, so its mode gets one warning.
  it('warns on the mode "items"', () => {
    expect(thingNotes(withLoad({ mode: 'items', bands: 'x' }))).toEqual([expect.stringContaining('encumbrance: mode "items" (things counted in place of weight) is not built; the app reads no mode from it. Write "none", "armour", "coin" or "slot".')]);
  });

  // Purpose: an ability no rules set names is a warning, in a byOption too.
  it('warns on a scoreLimit with an ability it does not know', () => {
    const file = withLoad({ scoreLimit: { ability: 'Muscle', table: [{ min: 16, add: 50 }] }, byOption: { 'load=pegs': { scoreLimit: { ability: 'WIT' } }, 'load=x': { scoreLimit: { ability: 'GRIT' } } } });
    expect(thingReferenceNotes([file])).toEqual([
      'Warning: rulesSets: "fen": encumbrance: scoreLimit names the ability "Muscle", which isn\'t in the abilities of this pack.',
      'Warning: rulesSets: "fen": encumbrance, byOption "load=x": scoreLimit names the ability "GRIT", which isn\'t in the abilities of this pack.',
    ]);
  });
});

describe('conditions for things', () => {
  // Purpose: the fields only things have are named on a condition that is not for things.
  it('warns on effects on a condition that is not for things', () => {
    expect(thingNotes(withCondition({ effects: { attack: -1 } }))).toEqual(['Warning: conditions: "odd" has effects but is not for things; nothing reads that without "appliesTo": "item".']);
    expect(thingNotes(withCondition({ appliesTo: 'character', next: 'bent', stopsWorking: true }))).toEqual([expect.stringContaining('"odd" has next, stopsWorking but is not for things')]);
  });

  // Purpose: each field of another shape is said by its name, an effect the format does not have included.
  it('warns on a field of another shape', () => {
    const notes = thingNotes(withCondition({ appliesTo: 'item', endsWith: '', stopsWorking: 'yes', effects: { attack: '-1', weight: 2, halfDamage: 1, minDamage: -1 } }));
    expect(notes.map((n) => n.replace('Warning: conditions: "odd": ', '').split(' ')[0])).toEqual(['endsWith', 'stopsWorking', 'effects.weight', 'effects.attack', 'effects.halfDamage', 'effects.minDamage']);
    expect(thingNotes(withCondition({ appliesTo: 'item', effects: 'worse' }))).toEqual([expect.stringContaining('effects should be an object of attack, damage, ac, halfDamage, minDamage')]);
  });

  // Purpose: a next that names nothing, or a character's condition, is a warning.
  it('warns on a next that names no condition for things', () => {
    expect(thingReferenceNotes([withCondition({ appliesTo: 'item', next: 'shattered' })])).toEqual(['Warning: conditions: "odd": next "shattered" names no condition for things in this pack.']);
    expect(thingReferenceNotes([withCondition({ appliesTo: 'item', next: 'weary' })])).toHaveLength(1);
  });
});

describe('the command', () => {
  const materials = [{ id: 'bronze', name: 'Bronze', costFactor: 0.5 }];

  // Purpose: a pack that still has materials imports whole, and the checker says once that a condition replaces them.
  it('lets a pack with materials import, with one warning', () => {
    const old = good();
    old.rulesSets[0].materials = materials;
    const read = readPackJson(JSON.stringify(old));
    expect(read.ok && read.pack.problems).toEqual([]);
    expect(read.ok && read.pack.entries.find((e) => e.kind === 'rulesSet').data.materials).toEqual(materials);
    const { stdout, status } = run(old);
    expect(status).toBe(0);
    expect(stdout.match(/reads nothing from materials/g)).toHaveLength(1);
  });

  // Purpose: a supplement's next and score that its setting has are said when it is checked alone, and not when both are given;
  // one that neither has is said once, among the Library notes.
  it('looks in every pack given together', () => {
    const supplement = {
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'reed-zine', name: 'Reed zine', kind: 'homebrew', requires: [{ packId: 'fen-rules' }] },
      rulesSets: [{ id: 'reed', name: 'Reed', encumbrance: { scoreLimit: { ability: 'MUS', table: [{ min: 16, add: 50 }] } } }],
      conditions: [
        { id: 'chipped', name: 'Chipped', appliesTo: 'item', notes: 'Blunt.', next: 'broken' },
        { id: 'damp', name: 'Damp', appliesTo: 'item', notes: 'Wet.', next: 'mouldy' },
      ],
    };
    const alone = run(supplement).stdout;
    expect(alone).toContain('scoreLimit names the ability "MUS", which isn\'t in the abilities of this pack (fine if a pack it requires has it: check them together).');
    expect(alone).toContain('"chipped": next "broken" names no condition for things in this pack (fine if a pack it requires has it: check them together).');
    const both = run(good(), supplement).stdout;
    expect(both).not.toMatch(/scoreLimit names|"chipped": next/);
    expect(both.match(/"damp": next "mouldy" names no condition for things in any of these packs\./g)).toHaveLength(1);
    expect(both.match(/"damp": next/g)).toHaveLength(1);
  });
});
