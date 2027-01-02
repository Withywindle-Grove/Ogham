// Treasure here's stacks (srp-8; docs/specs/scene-build.md, SB9; #1672): what is left of each, its words, its worth and
// what went. Invented coins (herons, bits), things and people only.
import { describe, expect, it } from 'vitest';
import type { LogEvent } from '../../core/events.ts';
import type { Denomination } from '../inventory/coinWords.ts';
import { goneUnits, sendOf } from './findSend.ts';
import type { CoinRow, HoardRow, ThingRow } from './hoard.ts';
import { ALL, type DestroyedUnits, type RowUnits } from './hoardUnits.ts';
import { canGive, giveTitle, givingOf, someWorth, stacksLeft, stackWords, stackWorth, takeOf, treasureGone, type GivableStack } from './treasureHere.ts';

const COINS: Denomination[] = [
  { key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons' },
  { key: 'bit', label: 'bits', unitName: 'bit', pluralName: 'bits' },
];
const SHED = 'shed';

const thing = (entry: number, text: string, extra: Partial<ThingRow> = {}): ThingRow => ({
  kind: 'thing', entry, text, itemId: null, worth: null, valuedAs: 'lot', qty: 1, magic: null, noticed: null, ...extra,
});
const coin = (entry: number, coins: Record<string, number>, extra: Partial<CoinRow> = {}): CoinRow => ({
  kind: 'coin',
  entry,
  text: 'A purse',
  amounts: Object.entries(coins).map(([key, amount]) => ({ key, amount, words: `${amount} ${key}s` })),
  coins,
  readAs: null,
  notCoins: [],
  ...extra,
});

const ROWS: HoardRow[] = [
  thing(0, 'Silver ring'),
  thing(1, 'Storm flask', { qty: 12, worth: { heron: 2 }, valuedAs: 'each' }),
  coin(2, { heron: 34, bit: 7 }),
  thing(3, 'Torches (6)', { qty: 2, pieces: 12, worth: { heron: 3 } }),
];

/** One send's GM line, as the database writes it: the rows it named, with the units it counted. */
const send = (seq: number, to: string | null, units: RowUnits[], rows = [...new Set(units.map((u) => u.key))]): LogEvent => ({
  id: `e${seq}`, seq, type: 'find.give', level: 'simple', actorUserId: 'gm', targetTable: 'places', targetId: SHED, before: null, after: { rows, units }, fiat: false,
  reason: JSON.stringify({ find: { to, placeId: SHED } }), revertsEventId: null, requestId: `r${seq}`, createdAt: '2026-12-22T10:00:00Z',
}) as unknown as LogEvent;
const back = (seq: number, of: string): LogEvent => ({ ...send(seq, null, []), type: 'find.undo', reason: null, revertsEventId: of });

const here = (events: LogEvent[] = [], destroyed: DestroyedUnits[] = [], rows = ROWS) => stacksLeft(rows, goneUnits(events, destroyed, SHED), COINS);
const said = (events: LogEvent[] = [], destroyed: DestroyedUnits[] = []) => here(events, destroyed).map((s) => stackWords(s));
const stack = (id: string) => here().find((s) => s.id === id) as GivableStack;

describe('what is left at a place, as stacks (#1672)', () => {
  // Purpose: one stack a thing and one a coin, in the pack's order, each with its count.
  it('reads each thing and each coin as a stack', () => {
    expect(here().map((s) => [s.id, s.left])).toEqual([['0:thing', 1], ['1:thing', 12], ['2:coin:heron', 34], ['2:coin:bit', 7], ['3:thing', 12]]);
    expect(said()).toEqual(['silver ring', '12 storm flask', '34 herons', '7 bits', '2 torches (6)']);
  });

  // Purpose: a part sent, a part destroyed and a part given outside the party all come off the count; a stack with none
  // left goes; a send taken back counts for nothing.
  it('counts what went, however it went', () => {
    const flasks = (qty: number): RowUnits => ({ key: '1:thing', qty, of: 12 });
    const outside = (key: string, qty: number, of?: string): DestroyedUnits => ({ placeId: SHED, key, qty, ...(of ? { coin: of } : {}) });
    const events = [send(1, 'wren', [flasks(5)]), send(2, null, [{ key: '2:coin', coin: 'bit', qty: 7, of: 7 }])];
    expect(said(events, [outside('1:thing', 3), outside('2:coin', 4, 'heron'), outside('0:thing', 1)])).toEqual(['4 storm flask', '30 herons', '2 torches (6)']);
    expect(said([...events, back(3, 'e1')])).toEqual(['silver ring', '12 storm flask', '34 herons', '2 torches (6)']);
  });

  // Purpose: coin the setting has no word for stays on the list in the book's words and can't be given; a coin row the
  // book writes with 0 is no stack.
  it('keeps coin the setting does not know, and leaves out coin of 0', () => {
    const rows = [coin(0, {}, { text: '9 zz', notCoins: ['zz'] } as Partial<CoinRow>), coin(1, { heron: 0 })];
    const stacks = here([], [], rows);
    expect(stacks.map((s) => [s.kind, stackWords(s), canGive(s)])).toEqual([['unknownCoin', '9 zz', false]]);
  });

  // Purpose: a give takes from its own stack alone: 5 herons of a purse of herons and bits leave the bits.
  it('takes some of one stack and nothing of another', () => {
    const sent = sendOf(ROWS, new Map(), takeOf(stack('2:coin:heron'), 5));
    expect(sent.coins).toEqual({ heron: 5 });
    expect(sent.things).toEqual([]);
    expect(sent.rows).toEqual([{ key: '2:coin', coin: 'heron', qty: 5, of: 34 }]);
  });
});

describe('the words (#1672, 97-G27)', () => {
  // Purpose: the title names what goes, as a sentence would: "the" for one thing, never before a count or an article.
  it('titles the Give sheet', () => {
    const doll = here([], [], [thing(0, 'A rag doll.')])[0] as GivableStack;
    expect(giveTitle(stack('0:thing'), 1)).toBe('Give the silver ring');
    expect(giveTitle(stack('1:thing'), 5)).toBe('Give 5 storm flask');
    expect(giveTitle(stack('2:coin:heron'), 12)).toBe('Give 12 herons');
    expect(giveTitle(doll, 1)).toBe('Give a rag doll');
  });

  // Purpose (pk-5): the title's count is of single pieces, so a bundle's title says what they come from, whole or broken.
  it('titles a bundle by its pieces', () => {
    expect([12, 7].map((n) => giveTitle(stack('3:thing'), n))).toEqual(['Give 12 from torches (6)', 'Give 7 from torches (6)']);
  });

  // Purpose: a bundle counts its single pieces once some of them go (KG-6): 7 of 12 torches are not "7 torches (6)".
  it('counts a bundle in pieces once it is broken', () => {
    expect(stackWords(stack('3:thing'), 7)).toBe('torches (6) ×7');
    expect(stackWords(stack('3:thing'), 12)).toBe('2 torches (6)');
  });

  // Purpose (pg-1, #2360): the worth of each and of all that is left; a price that does not divide says only what the
  // whole lot is, or was, worth.
  it('says a stack’s worth, each and in all, and never a share that does not divide', () => {
    const left = here([send(1, 'wren', [{ key: '1:thing', qty: 5, of: 12 }, { key: '3:thing', qty: 1, of: 12 }])]);
    expect(stackWorth(stack('1:thing'), COINS)).toBe('2 herons each, 24 herons in all');
    expect(stackWorth(left.find((s) => s.id === '1:thing')!, COINS)).toBe('2 herons each, 14 herons in all');
    expect(stackWorth(stack('3:thing'), COINS)).toBe('3 herons in all');
    expect(stackWorth(left.find((s) => s.id === '3:thing')!, COINS)).toBe('12 of them were worth 3 herons');
    expect(stackWorth(stack('0:thing'), COINS)).toBeNull();
  });

  // Purpose (#2360, F38): what each of a lot is worth is the same before and after a part of it went; one thing alone
  // says its worth and no "each".
  it('says one worth for each of a lot, however many are left', () => {
    const beads = [thing(0, 'Reed bead', { qty: 40, worth: { heron: 2000 } }), thing(1, 'Bell', { worth: { heron: 100 } })];
    const worthAfter = (gone: number) => stackWorth(here(gone ? [send(1, 'wren', [{ key: '0:thing', qty: gone, of: 40 }])] : [], [], beads)[0]!, COINS);
    expect([0, 30, 39].map(worthAfter)).toEqual(['50 herons each, 2,000 herons in all', '50 herons each, 500 herons in all', '50 herons']);
    expect(stackWorth(here([], [], beads)[1]!, COINS)).toBe('100 herons');
  });

  // Purpose (#2360; hard rule 8): a price that divides only in the setting's smaller coins is said in them; one that
  // does not divide at all is never rounded.
  it('shares a price out in smaller coins', () => {
    const worth = COINS.map((c) => ({ ...c, valueInBase: c.key === 'heron' ? 10 : 1 }));
    const lot = (qty: number, heron: number) => here([], [], [thing(0, 'Pearl', { qty, worth: { heron } })])[0]!;
    expect(stackWorth(lot(4, 2), worth)).toBe('5 bits each, 2 herons in all');
    expect(stackWorth(lot(3, 100), worth)).toBe('100 herons in all');
  });

  // Purpose (#2384; hard rule 8): the number picked says what so many are worth, in smaller coins where it must be; none for
  // coin, for a thing with no price, and for a lot that does not divide, all of it too.
  it('says what the number picked is worth, and nothing where one’s worth is not known', () => {
    const worth = COINS.map((c) => ({ ...c, valueInBase: c.key === 'heron' ? 10 : 1 }));
    const lot = (qty: number, heron: number) => here([], [], [thing(0, 'Pearl', { qty, worth: { heron } })])[0]!;
    expect([1, 3, 8].map((n) => someWorth(lot(8, 400), n, worth))).toEqual(['50 herons', '150 herons', '400 herons']);
    expect(someWorth(lot(4, 2), 3, worth)).toBe('1 heron, 5 bits');
    expect([1, 2, 3].map((n) => someWorth(lot(3, 100), n, worth))).toEqual([null, null, null]);
    expect([someWorth(stack('2:coin:heron'), 5, worth), someWorth(stack('0:thing'), 1, worth)]).toEqual([null, null]);
  });
});

describe('what went (#1672)', () => {
  const gone = (events: LogEvent[], destroyed: DestroyedUnits[] = []) => treasureGone(ROWS, goneUnits(events, destroyed, SHED), COINS, events, SHED);

  // Purpose: each send that stands is one line with its words and who got it, oldest first; one taken back is not there.
  it('lists the sends that stand', () => {
    const events = [
      send(1, 'wren', [{ key: '1:thing', qty: 5, of: 12 }, { key: '2:coin', coin: 'heron', qty: 34, of: 34 }]),
      send(2, null, [{ key: '0:thing', qty: 1, of: 1 }]),
      back(3, 'e2'),
      // A send from before counts were kept names its row alone: all of it went.
      send(4, null, [], ['3:thing']),
    ];
    expect(gone(events).sends.map((s) => [s.to, s.words])).toEqual([['wren', '5 storm flask, 34 herons'], [null, '2 torches (6)']]);
  });

  // Purpose: a row is gone only once nothing is left; its takers are named each once, and none once some of it left the
  // party's hands (destroyed, or given to someone outside).
  it('names who took a row that is all gone, or nobody', () => {
    const flasks = (seq: number, to: string | null, qty: number) => send(seq, to, [{ key: '1:thing', qty, of: 12 }]);
    expect([...gone([flasks(1, 'wren', 5)]).gone]).toEqual([]);
    expect([...gone([flasks(1, 'wren', 5), flasks(2, null, 3), flasks(3, 'wren', 4)]).gone]).toEqual([['1:thing', ['wren', null]]]);
    expect([...gone([flasks(1, 'wren', 5)], [{ placeId: SHED, key: '1:thing', qty: 7 }]).gone]).toEqual([['1:thing', 'none']]);
  });

  // Purpose (#2383): what a hoard's rows can give, which the card draws. Something left that can be given comes first; all
  // given says so only where some went to the party; a send taken back brings the sign back; nothing at all has neither.
  it('says whether rows still give, were given, or neither', () => {
    const giving = (rows: HoardRow[], events: LogEvent[] = [], destroyed: DestroyedUnits[] = []) => givingOf(rows, here(events, destroyed), gone(events, destroyed));
    const [ring, flasks, purse] = ROWS as [HoardRow, HoardRow, HoardRow];
    const some = send(1, 'wren', [{ key: '1:thing', qty: 5, of: 12 }]);
    const rest = send(2, null, [{ key: '1:thing', qty: 7, of: 12 }]);
    const lost = (qty: number): DestroyedUnits => ({ placeId: SHED, key: '1:thing', qty });
    expect(giving([flasks])).toBe('toGive');
    expect(giving([flasks], [some])).toBe('toGive');
    expect(giving([flasks], [some, rest])).toBe('given');
    expect(giving([flasks], [some, rest, back(3, 'e2')])).toBe('toGive');
    expect(giving([flasks], [some], [lost(7)])).toBe('given');
    expect(giving([flasks], [], [lost(12)])).toBe('none');
    // Another hoard's rows change nothing, and one coin of a purse left still gives.
    expect(giving([ring], [some, rest])).toBe('toGive');
    expect(giving([purse], [send(1, 'wren', [{ key: '2:coin', coin: 'heron', qty: 34, of: 34 }])])).toBe('toGive');
    expect(giving([])).toBe('none');
  });

  // Purpose: the last of a stack can be sent by the count that was shown (ALL is the row's own), never more than it has.
  it('takes no more than a row has', () => {
    expect(sendOf(ROWS, new Map(), takeOf(stack('1:thing'), 99)).rows).toEqual([{ key: '1:thing', qty: 12, of: 12 }]);
    expect(sendOf(ROWS, new Map(), ALL).rows).toHaveLength(5);
  });
});
