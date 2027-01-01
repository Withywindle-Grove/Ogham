// Coins stored in a town (#2268; docs/specs/town.md, TWN10; twn-42, twn-49, twn-68, twn-77): each deposit has its own day,
// the oldest leave first, and a withdrawal with a fee due waits for the GM. Who learns of it is in
// townStoredHidden.scenario.ts, the Undo in townStoredUndo.scenario.ts. The world: storing.ts. Every name is invented.
import { expect } from 'vitest';
import { addCoin, type Coins } from '../../modules/inventory/purse.ts';
import { storeCoins } from '../../modules/requests/storedCoins.ts';
import { carrierOf, coinsOf, refusal } from './buying.ts';
import { CHANGER, changing, VAULT } from './changing.ts';
import { go, leaveWithout } from './inTown.ts';
import type { Scenario } from './scenario.ts';
import { eye, SMITHY } from './stiltMarket.ts';
import { ask, cancel, done, give, left, morning, noon, readStore, readStores, store, storing, take, these, time, vault, WREN } from './storing.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2268 (…_town_2268_stored_coins.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2268-stored-coins.test.ts' });
const NOBODY = 'Nobody stores coins there.';
const OTHER = 'The fee is different now. No coins were moved.';
const WORTHS = { crown: 100, heron: 10, bit: 1 };
/** A year of 52 days: the clock starts on the 15th of its last month, so the third day is the 17th. */
const YEAR = { id: 'fen-year', name: 'Fen year', months: [{ name: 'Reedmonth', days: 31 }, { name: 'Mistmonth', days: 20, extraDays: [{ id: 'lantern', name: 'Lanternsday' }] }], defaultStart: { month: 2, day: 15 } };

export const scenarios: Scenario[] = [
  {
    says: 'coins stored on two days keep each its own day; a withdrawal takes all of the first and a part of the second, and a fee is due on the part that is not free yet',
    mirrors: mirrors('public.store_coins_in_town, public.take_stored_coins, private.stored_out'),
    async run(ctx) {
      const m = await storing(ctx);
      await done(ctx, store(ctx, 'playerA', these(m, 40)));
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 60 });
      await time(ctx, m, noon(5));
      await done(ctx, store(ctx, 'playerA', these(m, 24)));
      await time(ctx, m, noon(32));
      const coins = { heron: [{ count: 40, since: noon(0), freeAt: morning(30), free: true }, { count: 24, since: noon(5), freeAt: morning(35), free: false }] };
      expect(await readStore(ctx, m), ctx.side).toEqual({ coins, request: null, fee: { share: 10 }, worths: WORTHS });
      expect(await readStores(ctx, m), ctx.side).toEqual({ open: true, fee: { share: 10 }, worths: WORTHS, held: [{ townId: m.market.id, actorId: m.h.wren.id, coins, request: null }] });
      // 50: the 40 are free, and 10 of the 24 are not.
      expect(await take(ctx, 'playerA', these(m, 50)), ctx.side).toEqual({ done: false, why: 'fee', fee: { heron: 1 }, get: { heron: 49 }, message: OTHER });
      expect(await left(ctx, m), ctx.side).toEqual([40, 24]);
      await time(ctx, m, morning(35));
      await done(ctx, take(ctx, 'playerA', these(m, 50)));
      expect([await coinsOf(ctx, m.h.wren), await left(ctx, m)], ctx.side).toEqual([{ heron: 86 }, [14]]);
      await done(ctx, take(ctx, 'gm', these(m, 14)));
      expect([await coinsOf(ctx, m.h.wren), await readStore(ctx, m), (await readStores(ctx, m))?.held], `all of it (${ctx.side})`).toEqual([{ heron: 100 }, { coins: {}, request: null, fee: { share: 10 }, worths: WORTHS }, []]);
    },
  },
  {
    says: 'the free time ends when a day starts: a second before it the fee is due, and from then on none is',
    mirrors: mirrors('private.stored_free_at'),
    async run(ctx) {
      for (const [freeAfter, days] of [[{ amount: 2, unit: 'days' }, 2], [3, 3], [{ amount: 1, unit: 'week' }, 7]] as const) {
        const m = await storing(ctx, { ...VAULT, fee: { share: 10 }, freeAfter });
        await done(ctx, store(ctx, 'playerA', these(m, 40)));
        await time(ctx, m, morning(days) - 1);
        expect(await take(ctx, 'playerA', these(m, 40)), `tomorrow (${ctx.side})`).toMatchObject({ done: false, why: 'fee', fee: { heron: 4 } });
        await time(ctx, m, morning(days));
        await done(ctx, take(ctx, 'playerA', these(m, 40)));
        expect(await coinsOf(ctx, m.h.wren), `today (${ctx.side})`).toEqual({ heron: 100 });
      }
    },
  },
  {
    says: "a month is the calendar's: the same day of the next month, over the end of a year too, and the last day of a month that is shorter",
    mirrors: mirrors('private.months_on'),
    async run(ctx) {
      const m = await changing(ctx, { storedPlaces: [vault({ share: 10, freeAfter: { amount: 1, unit: 'month' } })], coins: { heron: 100 }, more: { calendars: [YEAR] } });
      await time(ctx, m, noon(0));
      // The 17th of Mistmonth, which has 21 days with Lanternsday; free on the 17th of Reedmonth.
      await done(ctx, store(ctx, 'playerA', these(m, 1)));
      // The 31st of Reedmonth; free on Mistmonth's last day, Lanternsday.
      await time(ctx, m, noon(35));
      await done(ctx, store(ctx, 'playerA', these(m, 1)));
      // Lanternsday itself; free on the 21st of the next Reedmonth.
      await time(ctx, m, noon(56));
      await done(ctx, store(ctx, 'playerA', these(m, 1)));
      expect((await readStore(ctx, m))?.coins.heron?.map((d) => [d.since, d.freeAt]), ctx.side).toEqual([[noon(0), morning(21)], [noon(35), morning(56)], [noon(56), morning(77)]]);
    },
  },
  {
    says: 'a withdrawal with a fee due waits for the GM: its player reads that it waits and can cancel, a second one is refused, and at the confirm the coins move with the fee that the GM set',
    mirrors: mirrors('public.ask_stored_coins, public.cancel_stored_coins, public.give_stored_coins'),
    async run(ctx) {
      const m = await storing(ctx);
      await done(ctx, store(ctx, 'playerA', these(m, 64)));
      expect(await ask(ctx, 'playerA', m, these(m, 64), { heron: 6 }), `another fee (${ctx.side})`).toEqual({ done: false, why: 'fee', fee: { heron: 6, bit: 4 }, get: { heron: 57, bit: 6 }, message: OTHER });
      const first = await done(ctx, ask(ctx, 'playerA', m, these(m, 40)));
      const waits = { id: first, coin: 'heron', count: 40, sum: { fee: { heron: 4 }, get: { heron: 36 } } };
      expect((await readStore(ctx, m))?.request, ctx.side).toEqual(waits);
      expect((await readStores(ctx, m))?.held.map((h) => h.request), ctx.side).toEqual([waits]);
      expect([await coinsOf(ctx, m.h.wren), await left(ctx, m)], `nothing moved (${ctx.side})`).toEqual([{ heron: 36 }, [64]]);
      expect(await refusal(ask(ctx, 'playerA', m, these(m, 10))), ctx.side).toBe('Stored coins wait for the GM already. Cancel that first.');
      await cancel(ctx, 'playerA', m, first);
      expect((await readStore(ctx, m))?.request, ctx.side).toBeNull();
      expect(await refusal(give(ctx, m, first, { heron: 4 })), `cancelled (${ctx.side})`).toBe("That request doesn't wait any more.");
      const second = await done(ctx, ask(ctx, 'playerA', m, these(m, 40)));
      await done(ctx, give(ctx, m, second, { heron: 4 }, { heron: 2, bit: 5 }));
      expect([await coinsOf(ctx, m.h.wren), await left(ctx, m), (await readStore(ctx, m))?.request], ctx.side).toEqual([{ heron: 73, bit: 5 }, [24], null]);
      expect(await refusal(cancel(ctx, 'playerA', m, second)), `given (${ctx.side})`).toBe("That request doesn't wait any more.");
      // The GM asks for the player too, and takes no fee.
      const third = await done(ctx, ask(ctx, 'gm', m, these(m, 24)));
      await done(ctx, give(ctx, m, third, { heron: 2, bit: 4 }, { heron: 0 }));
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 97, bit: 5 });
    },
  },
  {
    says: 'the confirm works the fee out again: free by then, it says so; more fee than the coins, a coin that is not the setting’s, or fewer coins there than were asked for change nothing',
    mirrors: mirrors('public.give_stored_coins, private.stored_out_now'),
    async run(ctx) {
      const m = await storing(ctx);
      await done(ctx, store(ctx, 'playerA', these(m, 40)));
      await time(ctx, m, noon(5));
      await done(ctx, store(ctx, 'playerA', these(m, 20)));
      const id = await done(ctx, ask(ctx, 'playerA', m, these(m, 60)));
      const before = [await coinsOf(ctx, m.h.wren), await left(ctx, m)];
      expect(await refusal(give(ctx, m, id, { heron: 6 }, { crown: 7 })), ctx.side).toBe('The fee is more than the coins taken out.');
      for (const fee of [{ pebble: 1 }, { heron: -1 }, { heron: 0.5 }] as Coins[]) expect(await refusal(give(ctx, m, id, { heron: 6 }, fee)), `${JSON.stringify(fee)} (${ctx.side})`).toBe("A fee is a whole number of the setting's coins, 0 or more.");
      await time(ctx, m, morning(30));
      expect(await give(ctx, m, id, { heron: 6 }), `the first are free (${ctx.side})`).toEqual({ done: false, why: 'fee', fee: { heron: 2 }, get: { heron: 58 }, message: OTHER });
      expect([await coinsOf(ctx, m.h.wren), await left(ctx, m)], ctx.side).toEqual(before);
      // Those that are free go out meanwhile: what is left no longer covers the request.
      await done(ctx, take(ctx, 'playerA', these(m, 40)));
      expect((await readStore(ctx, m))?.request, ctx.side).toEqual({ id, coin: 'heron', count: 60, sum: null });
      expect(await give(ctx, m, id, { heron: 2 }), ctx.side).toEqual({ done: false, why: 'coins', has: 20, message: `${WREN} has 20 heron stored.` });
      expect([await coinsOf(ctx, m.h.wren), await left(ctx, m), (await readStore(ctx, m))?.request?.id], ctx.side).toEqual([{ heron: 80 }, [20], id]);
      await cancel(ctx, 'gm', m, id);
      const last = await done(ctx, ask(ctx, 'playerA', m, these(m, 20)));
      await time(ctx, m, morning(35));
      expect(await give(ctx, m, last, { heron: 2 }), `all free (${ctx.side})`).toMatchObject({ why: 'fee', fee: {} });
      await done(ctx, give(ctx, m, last, {}));
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 100 });
    },
  },
  {
    says: 'more coins than the purse or the store holds, and more than the purse can hold, are answers that name the number; no coin moves',
    mirrors: mirrors('public.store_coins_in_town, public.take_stored_coins'),
    async run(ctx) {
      const m = await storing(ctx, VAULT, { heron: 64, bit: 999_999_999 });
      expect(await store(ctx, 'playerA', these(m, 65)), ctx.side).toEqual({ done: false, why: 'coins', has: 64, message: `${WREN} has 64 heron.` });
      expect(await refusal(store(ctx, 'playerA', these(m, 1, 'pebble'))), ctx.side).toBe("Those coins can't be stored.");
      for (const count of [0, -1]) expect(await refusal(store(ctx, 'playerA', these(m, count))), `${count} (${ctx.side})`).toBe('Say how many: a whole number, 1 or more.');
      await done(ctx, store(ctx, 'playerA', these(m, 5, 'bit')));
      expect(await take(ctx, 'playerA', these(m, 6, 'bit')), ctx.side).toEqual({ done: false, why: 'coins', has: 5, message: `${WREN} has 5 bit stored.` });
      expect(await take(ctx, 'playerA', these(m, 1)), ctx.side).toEqual({ done: false, why: 'coins', has: 0, message: `${WREN} has 0 heron stored.` });
      // A place with no fee: the coins move at the tap, and there is nothing to ask the GM.
      expect(await ask(ctx, 'playerA', m, these(m, 5, 'bit')), ctx.side).toMatchObject({ done: false, why: 'fee', fee: {} });
      await done(ctx, take(ctx, 'playerA', these(m, 5, 'bit')));
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 64, bit: 999_999_999 });
      await done(ctx, store(ctx, 'playerA', these(m, 5, 'bit')));
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { bit: 5 } });
      expect(await take(ctx, 'playerA', these(m, 5, 'bit')), ctx.side).toEqual({ done: false, why: 'full', message: `${WREN} can't hold more than 999,999,999 bit.` });
      expect(await left(ctx, m, 'bit'), ctx.side).toEqual([5]);
    },
  },
  {
    says: 'the fee may be an amount, in words or in coins, due once a time and never more than the coins; a fee that names no coin of the setting is none, and one with no free time is due always',
    mirrors: mirrors('private.stored_rule'),
    async run(ctx) {
      const read = [];
      for (const place of [vault('1 heron 5 bit'), vault({ bit: 15, freeAfter: 1 }), vault('by the job'), vault('5 pebble'), vault({ share: 3, unit: 'week' }), VAULT]) {
        const m = await storing(ctx, place);
        await done(ctx, store(ctx, 'playerA', these(m, 1)));
        const said = await readStore(ctx, m);
        read.push([said?.fee ?? null, said?.coins.heron?.[0]?.freeAt ?? null, (await take(ctx, 'playerA', these(m, 1))).done]);
      }
      expect(read, ctx.side).toEqual([
        [{ coins: { heron: 1, bit: 5 } }, null, false],
        [{ coins: { bit: 15 } }, morning(1), false],
        [null, null, true],
        [null, null, true],
        [null, null, true],
        [null, null, true],
      ]);
    },
  },
  {
    says: 'coins are stored only at a money changer that the player may know of, in a setting with a place for them, by a character in that town; the coins of one who left stay, and no other town has them',
    mirrors: mirrors('private.coin_store_town, private.store_visit'),
    async run(ctx) {
      const none = await changing(ctx, { coinChanging: true, coins: { heron: 5 } });
      expect(await readStore(ctx, none), `no stored place (${ctx.side})`).toBeNull();
      expect(await refusal(store(ctx, 'playerA', these(none, 1))), `no stored place (${ctx.side})`).toBe(NOBODY);
      expect((await readStores(ctx, none))?.open, ctx.side).toBe(false);

      const m = await storing(ctx);
      await done(ctx, store(ctx, 'playerA', these(m, 40)));
      const waits = await done(ctx, ask(ctx, 'playerA', m, these(m, 10)));
      await eye(ctx, m, CHANGER, false);
      expect(await readStore(ctx, m), `shut (${ctx.side})`).toBeNull();
      expect(await refusal(store(ctx, 'playerA', these(m, 1))), `shut (${ctx.side})`).toBe(NOBODY);
      expect(await refusal(store(ctx, 'playerA', { ...these(m, 1), key: 'service:no-such' })), `not there (${ctx.side})`).toBe(NOBODY);
      await done(ctx, store(ctx, 'gm', these(m, 1)));
      await eye(ctx, m, CHANGER, true);
      // Ash stays in the town, and Wren leaves it.
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect(await readStore(ctx, m), `away (${ctx.side})`).toBeNull();
      for (const move of [store, take]) expect(await refusal(move(ctx, 'playerA', these(m, 1))), `away (${ctx.side})`).toBe(NOBODY);
      expect(await refusal(ask(ctx, 'playerA', m, these(m, 1), { bit: 1 })), `away (${ctx.side})`).toBe(NOBODY);
      expect(await refusal(give(ctx, m, waits, { heron: 1 })), `away (${ctx.side})`).toBe(`${WREN} isn't in that town. The coins stay there.`);
      expect((await readStores(ctx, m))?.held.map((h) => [h.actorId, h.coins.heron?.map((d) => d.count), h.request?.id]), `the coins stay (${ctx.side})`).toEqual([[m.h.wren.id, [40, 1], waits]]);
      await ctx.refused('playerB', storeCoins, these(m, 1));
      expect((await readStore(ctx, m, { who: 'playerB', character: m.h.ash }))?.coins, `Ash has none (${ctx.side})`).toEqual({});
    },
  },
];
