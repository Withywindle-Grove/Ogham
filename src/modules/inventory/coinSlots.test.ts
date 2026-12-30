// Coin in slots, and the score that moves the limit (spec pack-tab, PKT11; pkb-40; #1872). Purposes, in plain words:
//   The app's one reading gives every case of the shared table (src/testing/coinSlotCases.ts) its load and its level's
//   word; the same table runs on the stand-in and on the real database (scenarios/coinInSlots.scenario.ts).
//   The load says which score moved the limit and by how much, and only when one did.
//   With two bands, coin counts in the stowed one and never in the equipped one, and the score moves the stowed limits, as
//   an item's carry bonus does; more coin slows a character whose hands are free.
//   Travel's banded speed counts the coin and the score. A purse or a score that the setting counts and that wasn't read
//   leaves the speed unknown; where the setting counts neither, nothing more is needed.
//   A setting asks for the scores only when it has such a rule.
// Invented rules, names and numbers only (hard rule 2).
import { describe, expect, it, vi } from 'vitest';
import { tierWords } from '../../app/packHelpers.ts';
import type { Db } from '../../core/supabase.ts';
import { COIN_SLOT_CASES, COIN_SLOT_RULES } from '../../testing/coinSlotCases.ts';
import { bandedSpeed, campaignLoad, readCarried } from './carriedReading.ts';
import { combineEncumbrance } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { loadLimitScores } from './limitScores.ts';

const WREN = 'actor-wren';
let next = 0;
const thing = (slots: number, equipped = false) =>
  ({ id: `line-${++next}`, actorId: WREN, name: 'Eel trap', category: 'gear', slots, weightCoin: 50, stack: 1, qty: 1, containerLineId: null, equipped, approval: 'approved', details: {}, perUnits: 1 }) as unknown as InventoryLine;

describe('the shared table, in the app', () => {
  it.each(COIN_SLOT_CASES)('$mode mode, $what: load $load, "$word"', (one) => {
    const rules = combineEncumbrance([COIN_SLOT_RULES[one.rules]]);
    const read = readCarried({
      campaign: campaignLoad(rules, one.mode),
      lines: [thing(1)],
      carrierId: WREN,
      purse: one.coins,
      scores: { fields: one.fields ?? {}, creation: one.made ? { scores: one.made } : {} },
    });
    expect({ load: read.weight, word: tierWords(read.load) }).toEqual({ load: one.load, word: one.word });
    expect(Number.isInteger(read.weight)).toBe(true);
  });
});

describe('what moved the limit', () => {
  const load = (grit: number) =>
    readCarried({ campaign: campaignLoad(combineEncumbrance([COIN_SLOT_RULES.score]), 'slot'), lines: [thing(1)], carrierId: WREN, purse: null, scores: { fields: { grit }, creation: {} } }).load;

  it('names the score and by how much, up or down, and says nothing of a score that moves nothing', () => {
    expect(load(16)).toMatchObject({ capacity: 6, added: 2, scoreMove: { ability: 'GRIT', score: 16, amount: 2 } });
    expect(load(5)).toMatchObject({ capacity: 3, added: -1, scoreMove: { ability: 'GRIT', score: 5, amount: -1 } });
    expect(load(4)).toMatchObject({ capacity: 4 });
    expect(load(4)).not.toHaveProperty('scoreMove');
    expect(load(4)).not.toHaveProperty('added');
  });
});

describe('two bands', () => {
  const section = {
    slot: {
      bands: {
        equipped: [
          { maxSlots: 2, speed: 50 },
          { maxSlots: 4, speed: 25 },
        ],
        stowed: [
          { maxSlots: 3, speed: 50 },
          { maxSlots: 6, speed: 15 },
        ],
      },
      coinsPerSlot: 100,
      overMax: 'Rooted',
    },
  };
  const banded = combineEncumbrance([section]);
  const scored = combineEncumbrance([{ ...section, scoreLimit: { ability: 'GRIT', table: [{ min: 13, add: 1 }] } }]);
  const lines = [thing(2, true), thing(2)];
  const read = (rules: typeof banded, herons: number, grit = 10) =>
    readCarried({ campaign: campaignLoad(rules, 'slot'), lines, carrierId: WREN, purse: { heron: herons }, scores: { fields: { grit }, creation: {} } });

  it('counts coin as stowed: the equipped band stays as it was, and the stowed one slows or stops the character', () => {
    expect(read(banded, 100)).toMatchObject({ weight: 5, speed: 50, load: { bands: [{ id: 'equipped', load: 2 }, { id: 'stowed', load: 3 }] } });
    expect(read(banded, 101)).toMatchObject({ weight: 6, speed: 15, load: { bands: [{ id: 'equipped', load: 2 }, { id: 'stowed', load: 4 }] } });
    expect(read(banded, 401)).toMatchObject({ tier: 'Rooted', speed: null });
  });

  it('moves the stowed limits by the score, and not the equipped ones', () => {
    expect(read(scored, 101, 12)).toMatchObject({ speed: 15 });
    expect(read(scored, 101, 13)).toMatchObject({ speed: 50, load: { bands: [{ id: 'equipped', capacity: 4 }, { id: 'stowed', capacity: 7 }], scoreMove: { amount: 1 } } });
  });

  it("gives travel the same speed, and an unknown one when a purse or a score it counts wasn't read", () => {
    const purses = new Map([[WREN, { heron: 101 }]]);
    const scores = new Map([[WREN, { fields: { grit: 13 }, creation: {} }]]);
    expect(bandedSpeed(banded, { lines, purses, scores: new Map() }, WREN)).toBe(15);
    expect(bandedSpeed(scored, { lines, purses, scores }, WREN)).toBe(50);
    // Not read at all, and read without this character's: unknown, never an empty purse.
    expect(bandedSpeed(banded, { lines, purses: null, scores: new Map() }, WREN)).toBeNull();
    expect(bandedSpeed(banded, { lines, purses: new Map(), scores: new Map() }, WREN)).toBeNull();
    expect(bandedSpeed(scored, { lines, purses, scores: null }, WREN)).toBeNull();
    expect(bandedSpeed(banded, { lines: null, purses, scores: new Map() }, WREN)).toBeNull();
    // Coin takes no slot here: no purse is needed.
    const plain = combineEncumbrance([{ slot: { bands: section.slot.bands } }]);
    expect(bandedSpeed(plain, { lines, purses: null, scores: new Map() }, WREN)).toBe(50);
  });
});

describe('the scores asked for', () => {
  it('asks nothing of the database where no score moves the limit', async () => {
    const from = vi.fn();
    expect(await loadLimitScores({ from } as unknown as Db, 'campaign-reedmouth', combineEncumbrance([COIN_SLOT_RULES.slots]))).toEqual(new Map());
    expect(from).not.toHaveBeenCalled();
  });
});
