// Party XP, read (the level-up loop, LU3, #826; spec level-up-loop, "The readers" `partyXpOf` and "Where party XP is
// fed"; Seam 1, the app's rules without a screen; rulings lu-1 to lu-7, lu-9). Invented packs and names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { xpRulesOf, xpSourcesOf } from '../library/levelUpRules.ts';
import type { InventoryLine } from '../inventory/inventory.ts';
import type { PartyXpLine } from './partyXp.ts';
import { foesXpOf, partyXpOf, partyXpWords, standingLine, treasureGivesXp, treasureToCount } from './partyXpRead.ts';

const line = (over: Partial<PartyXpLine>): PartyXpLine => ({
  id: over.id ?? `line-${Math.random()}`,
  campaignId: 'camp-1',
  source: 'foes',
  amount: 10,
  what: 'Bog lurker',
  from: null,
  sharedIn: null,
  removed: false,
  undone: false,
  version: 1,
  createdAt: '2026-12-11T05:00:00Z',
  ...over,
});

const carried = (over: Partial<InventoryLine> & { details?: Record<string, unknown> }): InventoryLine =>
  ({
    id: over.id ?? 'inv-1',
    campaignId: 'camp-1',
    actorId: 'wren',
    locationId: null,
    name: 'Silver chalice',
    category: 'treasure',
    weightCoin: 10,
    slots: null,
    stack: null,
    qty: 1,
    containerLineId: null,
    equipped: false,
    howGot: 'found',
    cost: '',
    notes: '',
    sourcePackId: null,
    sourceEntryId: null,
    chargesLeft: null,
    chargesHidden: false,
    chargesUsed: 0,
    spentShown: false,
    pinned: false,
    atHandHidden: false,
    approval: 'approved',
    perUnits: 1,
    version: 1,
    baseArmourId: null,
    libraryEntryId: null,
    ...over,
    details: over.details ?? { value: { gp: 50 } },
  }) as InventoryLine;

const fen = [{ currency: [{ key: 'gp', label: 'Gold', valueInBase: 10 }, { key: 'sp', label: 'Silver', valueInBase: 1 }], xp: { treasure: { perGp: 1 } } }];
const encumbrance = { treasureWeights: { treasure: 1 } };

describe('partyXpOf: the buckets of party XP', () => {
  // Purpose (lu-6, 75-A2): one bucket per source, the core three first and a pack's own after, each with its lines and
  // sum, and the total of every line still waiting.
  it('gives one bucket per source in the pack’s order, each with its lines and sum, and the total', () => {
    const sources = xpSourcesOf([{ xp: { sources: [{ id: 'exploration', name: 'Exploration' }] } }]);
    const view = partyXpOf(
      [line({ id: 'a', source: 'exploration', amount: 20, what: 'The hidden shrine' }), line({ id: 'b', amount: 35 }), line({ id: 'c', amount: 5, what: 'Reed hag' })],
      sources,
    );
    expect(view.buckets.map((b) => [b.source.id, b.sum, b.lines.map((l) => l.id)])).toEqual([
      ['foes', 40, ['b', 'c']],
      ['treasure', 0, []],
      ['gm', 0, []],
      ['exploration', 20, ['a']],
    ]);
    expect(view.total).toBe(60);
  });

  // Purpose (05, lu-1): a line taken out, undone or already shared is not waiting: it is in no bucket and not counted.
  it('leaves out a line taken out, undone or shared', () => {
    const view = partyXpOf([line({ amount: 7 }), line({ amount: 100, removed: true }), line({ amount: 100, undone: true }), line({ amount: 100, sharedIn: 'share-1' })], xpSourcesOf([]));
    expect(view.total).toBe(7);
    expect(view.buckets[0]!.lines).toHaveLength(1);
    expect(standingLine(line({ removed: true }))).toBe(false);
  });

  // Purpose: a line of a source no attached pack names any more (a pack taken off) still shows, in a bucket of its
  // own after the pack's, by its id, so no XP goes missing.
  it('keeps a line whose source no pack names any more, in its own bucket last', () => {
    const view = partyXpOf([line({ source: 'songs', amount: 3 })], xpSourcesOf([]));
    expect(view.buckets.at(-1)).toMatchObject({ source: { id: 'songs', name: 'songs', core: false }, sum: 3 });
    expect(view.total).toBe(3);
  });

  // Purpose (lu-3, 75-A2): the treasure carried but not counted yet is named, as given.
  it('carries the treasure not counted yet', () => {
    expect(partyXpOf([], xpSourcesOf([]), ['the silver chalice']).notCounted).toEqual(['the silver chalice']);
    expect(partyXpOf([], xpSourcesOf([])).total).toBe(0);
  });
});

describe('treasure: whether it gives XP, and what a return to a settlement counts', () => {
  // Purpose (07, 04 treasureXp): the pack's perGp above 0 gives treasure XP, and the campaign's Treasure gives XP can
  // turn it off.
  it('follows the pack’s perGp unless the campaign turns it off', () => {
    expect(treasureGivesXp(xpRulesOf(fen), null)).toEqual({ gives: true, perGp: 1 });
    expect(treasureGivesXp(xpRulesOf(fen), true)).toEqual({ gives: true, perGp: 1 });
    expect(treasureGivesXp(xpRulesOf(fen), false)).toEqual({ gives: false, perGp: 1 });
  });

  // Purpose (#2428): with no figure in the pack, or 0, treasure gives no XP whatever the campaign's setting says, for
  // each shape of `xp` that packs hold (#2293): with sources, with none, and no `xp` at all.
  it.each([
    ['an xp with sources', { xp: { sources: [{ id: 'exploration', name: 'Exploration' }] } }],
    ['an xp with no sources', { xp: { rounding: 'down' } }],
    ['no xp', {}],
    ['a figure of 0', { xp: { treasure: { perGp: 0 } } }],
  ])('gives none with no figure in the pack: %s', (_shape, rules) => {
    const rulesSets = [{ currency: fen[0]!.currency, ...rules }];
    for (const treasureXp of [true, false, null]) {
      expect(treasureGivesXp(xpRulesOf(rulesSets), treasureXp)).toEqual({ gives: false, perGp: 0 });
      expect(count([carried({})], { rulesSets, treasureXp })).toEqual({ count: [], notCounted: [] });
    }
  });

  // Purpose (#2428): a figure of 1 goes on as before: 30 gold gives 30 XP, with the setting on or absent.
  it('gives 30 XP for 30 gold with a figure of 1', () => {
    for (const treasureXp of [true, null]) {
      expect(count([carried({ id: 'cup', details: { value: { gp: 30 } } })], { treasureXp }).count).toEqual([{ lineId: 'cup', name: 'Silver chalice', xp: 30 }]);
    }
  });

  const count = (lines: InventoryLine[], over: { rulesSets?: Record<string, unknown>[]; counted?: string[]; carriers?: string[]; choices?: Record<string, string>; treasureXp?: boolean | null } = {}) =>
    treasureToCount({
      lines,
      carriers: new Set(over.carriers ?? ['wren']),
      counted: new Map((over.counted ?? []).map((id) => [id, 1])),
      rulesSets: over.rulesSets ?? fen,
      encumbrance,
      treasureXp: over.treasureXp ?? null,
      choices: over.choices ?? {},
    });

  // Purpose (lu-3): each treasure the group carries gives its worth in gold times perGp, times how many there are.
  it('counts each treasure the group carries at its worth in gold, times how many', () => {
    const found = count([carried({ id: 'cup', qty: 2, details: { value: { gp: 50 } } }), carried({ id: 'ring', name: 'Reed ring', details: { value: { gp: 3, sp: 5 } } })]);
    expect(found.count).toEqual([
      { lineId: 'cup', name: 'Silver chalice', xp: 100 },
      { lineId: 'ring', name: 'Reed ring', xp: 3 },
    ]);
  });

  // Purpose (#2229): a treasure a modifier makes worth more gives that much more.
  it('counts a treasure at its worth times its modifiers’', () => {
    const gilt = { kind: 'custom' as const, id: 'x1', name: 'Gilt', words: '', effects: { attack: 0, damage: 0, ac: 0, weight: 0, value: 3 } };
    expect(count([carried({ id: 'cup', qty: 2, details: { value: { gp: 50 } }, conditions: [gilt] })]).count).toEqual([{ lineId: 'cup', name: 'Silver chalice', xp: 300 }]);
  });

  // Purpose (lu-3, story 9): a treasure already counted counts nothing on a second return.
  it('counts a treasure once', () => {
    expect(count([carried({ id: 'cup' })], { counted: ['cup'] }).count).toEqual([]);
  });

  // Purpose (lu-3, LU7b): of a stack partly counted before, only the units not counted yet give XP.
  it('counts only the units of a stack not counted yet', () => {
    const found = count([carried({ id: 'cup', qty: 3, details: { value: { gp: 50 } } })], { counted: ['cup'] });
    expect(found).toEqual({ count: [{ lineId: 'cup', name: 'Silver chalice', xp: 100 }], notCounted: ['Silver chalice'] });
  });

  // Purpose: only what the arriving group carries counts; gear, a line waiting for the GM and worthless treasure do not.
  it('counts only treasure with a worth that the group carries', () => {
    const found = count([
      carried({ id: 'away', actorId: 'bram' }),
      carried({ id: 'rope', category: 'gear', name: 'Rope' }),
      carried({ id: 'wait', approval: 'pending' }),
      carried({ id: 'dull', details: {} }),
      carried({ id: 'stash', actorId: null, locationId: 'stash-1' }),
    ]);
    expect(found.count).toEqual([]);
  });

  // Purpose (lu-7, story 10): magical treasure counts only where the setting says so, or while its option is on.
  it('counts magical treasure only where the setting says so', () => {
    const magic = carried({ id: 'orb', name: 'Glimmer orb', details: { value: { gp: 40 }, bonus: 1 } });
    expect(count([magic]).count).toEqual([]);
    const always = [{ ...fen[0], xp: { treasure: { perGp: 1, magical: true } } }];
    expect(count([magic], { rulesSets: always }).count).toHaveLength(1);
    const byOption = [{ ...fen[0], xp: { treasure: { perGp: 1, magical: { option: 'glimmer-xp' } } } }];
    expect(count([magic], { rulesSets: byOption }).count).toEqual([]);
    expect(count([magic], { rulesSets: byOption, choices: { 'glimmer-xp': 'on' } }).count).toHaveLength(1);
  });

  // Purpose: with treasure giving no XP nothing is counted and nothing is named as waiting.
  it('counts nothing when treasure gives no XP', () => {
    expect(count([carried({})], { treasureXp: false })).toEqual({ count: [], notCounted: [] });
  });

  // Purpose (75-A2): the treasure carried and not counted yet is named, the counted left out.
  it('names the treasure carried and not counted yet', () => {
    const found = count([carried({ id: 'cup' }), carried({ id: 'ring', name: 'Reed ring' })], { counted: ['ring'], carriers: ['wren', 'bram'] });
    expect(found.notCounted).toEqual(['Silver chalice']);
  });
});

describe('foesXpOf: a stat block’s XP', () => {
  // Purpose (lu-2): the stat block's XP figure is read as the pack writes it, times how many were beaten.
  it('reads the XP the pack writes, as a field or its own figure, times the count', () => {
    expect(foesXpOf({ name: 'Bog lurker', fields: { XP: '35' } }, 2)).toBe(70);
    expect(foesXpOf({ name: 'Bog lurker', fields: { xp: 1250 } }, 1)).toBe(1250);
    expect(foesXpOf({ name: 'Bog lurker', fields: { 'XP value': '1,250' } }, 1)).toBe(1250);
    expect(foesXpOf({ name: 'Bog lurker', xp: 9 }, 3)).toBe(27);
  });

  // Purpose: a figure that is not a whole number, or none, gives null (never a guess).
  it('gives null for no figure, or one it cannot read', () => {
    expect(foesXpOf({ name: 'Bog lurker', fields: { AC: '6' } }, 1)).toBeNull();
    expect(foesXpOf({ name: 'Bog lurker', fields: { XP: 'varies' } }, 1)).toBeNull();
    expect(foesXpOf({ name: 'Bog lurker', fields: { XP: '35' } }, 0)).toBeNull();
  });
});

describe('partyXpWords: the pack’s own words for the pop-up', () => {
  // Purpose (75-A2): the pack's words on how XP is won (its place gate's and its treasure note), with the gate's page.
  it('takes the place gate’s words and page, then the treasure note', () => {
    const words = partyXpWords([{ levelUp: { gates: [{ kind: 'place', note: 'Experience is won by those who come home.', source: 'p. 31' }] }, xp: { treasure: { perGp: 1, note: 'Treasure counts once.' } } }]);
    expect(words).toEqual({ rule: ['Experience is won by those who come home.', 'Treasure counts once.'], page: 'p. 31' });
  });

  // Purpose: a pack that says nothing gives no words and no page.
  it('gives nothing when the pack says nothing', () => {
    expect(partyXpWords([{}])).toEqual({ rule: [], page: null });
  });
});
