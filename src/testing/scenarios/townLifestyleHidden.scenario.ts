// What nobody else learns of how a character lives (#2275; docs/specs/town.md, L9): the pick, its price and what is due are
// for the character's player and the GM. One who shares the room reads the same whether a way pays for it or coins do. While
// the switch is off, a player reads what they read in a setting that has no ways. The world: living.ts. Every name is invented.
import { expect } from 'vitest';
import { addCoin } from '../../modules/inventory/purse.ts';
import { carrierOf } from './buying.ts';
import { clockTo, dawn, dusk, masked, NOON, undoClock } from './dawns.ts';
import { allOf, ask, shareWith, taken } from './inns.ts';
import { atHome, ATTIC, COMMON, daysDue, DRIFTER, gmWays, lives, livingPaid, SILK, undoDay, undoPick, waysFor } from './living.ts';
import { leaksIn, type Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2275 (…_town_2275_lifestyle.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2275-lifestyle.test.ts' });
/** A long price, so no running number of a log line on a new database is the same. */
const PRICE = { bit: 7575757 };
const SECRET = { name: 'Heronish', id: 'fancy', rate: PRICE, option: 'fen-living=on', note: 'Down pillows.' };
const LIVING_WORDS = ['7575757', 'Heronish', 'Down pillows', 'lifestyle.', 'paidLate', '"due"', 'free with'];

/** Ash's player beside Wren, who lives in the dear way with a room that it pays for (`picks`), or in none. */
async function besideOne(ctx: Parameters<Scenario['run']>[0], picks: boolean) {
  const m = await atHome(ctx, { coins: PRICE, lifestyles: [SECRET, { name: 'Common', rate: '–', option: 'fen-living=on' }] });
  const reads: string[][] = [];
  if (picks) {
    await undoPick(ctx, 'playerA', m, await lives(ctx, m, COMMON));
    await lives(ctx, m, 'fancy');
    await taken(ctx, 'playerA', await ask(ctx, m, SILK));
  }
  return { m, reads, read: async () => reads.push(await masked(ctx, 'playerB', m)) };
}

export const scenarios: Scenario[] = [
  {
    says: 'while the switch is off, each player reads word for word what they read in a setting that has no ways: at noon, with a room, and after a dawn and a dusk',
    mirrors: mirrors('private.ways_of_living, public.lifestyles_for_players'),
    async run(ctx) {
      const world = async (lifestyles: Record<string, unknown>[]) => {
        const m = await atHome(ctx, { on: false, lifestyles });
        const reads: string[][] = [];
        const read = async () => {
          for (const who of ['playerA', 'playerB'] as const) reads.push(await masked(ctx, who, m));
        };
        await read();
        await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
        await read();
        await clockTo(ctx, m, dusk(1));
        await read();
        return reads;
      };
      const without = await world([]);
      for (const [at, read] of (await world([SECRET])).entries()) expect(read, `read ${at} (${ctx.side})`).toEqual(without[at]);
    },
  },
  {
    says: "another character's player reads the same, word for word, whether this one lives in a way that is changed, paid, taken back with the dawn and due, with a room free because of it, or in none",
    mirrors: mirrors('private.log_audience_lifestyle_picks, private.log_audience_lifestyle_days, the access rules of both tables'),
    async run(ctx) {
      const world = async (picks: boolean) => {
        const { m, reads, read } = await besideOne(ctx, picks);
        await read();
        await clockTo(ctx, m, dawn(1));
        await read();
        expect(await undoClock(ctx, m), ctx.side).toBeNull();
        await read();
        await clockTo(ctx, m, dawn(2));
        await read();
        expect([(await daysDue(ctx, 'playerA', m)).length, await daysDue(ctx, 'playerB', m)], ctx.side).toEqual([picks ? 1 : 0, []]);
        return reads;
      };
      const without = await world(false);
      for (const [at, read] of (await world(true)).entries()) expect(read, `read ${at} (${ctx.side})`).toEqual(without[at]);
    },
  },
  {
    says: "and the same when a day of it is paid late and that is taken back, at dusk, and with the clock back at noon; which ways there are, everyone may read, not who lives in one",
    mirrors: mirrors('private.log_audience_lifestyle_picks, private.log_audience_lifestyle_days, the access rules of both tables, public.lifestyles_for_players, public.lifestyles_for_gm'),
    async run(ctx) {
      const world = async (picks: boolean) => {
        const { m, reads, read } = await besideOne(ctx, picks);
        await clockTo(ctx, m, dawn(2));
        expect([(await daysDue(ctx, 'playerA', m)).length, await daysDue(ctx, 'playerB', m)], ctx.side).toEqual([picks ? 1 : 0, []]);
        await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: PRICE });
        if (picks) expect(await undoDay(ctx, 'playerA', m, await livingPaid(ctx, 'playerA', m, PRICE)), ctx.side).toBeNull();
        await read();
        await clockTo(ctx, m, dusk(2));
        await read();
        await clockTo(ctx, m, NOON);
        await read();
        if (picks) {
          // Which ways there are, everyone may read; not who lives in one, nor what it costs them.
          expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), ['lifestyle.', 'paidLate', '"due"', 'free with', SILK]), ctx.side).toEqual([]);
          expect([(await waysFor(ctx, 'playerB', m, m.h.ash))!.mine, await waysFor(ctx, 'playerB', m, m.h.wren), await waysFor(ctx, 'playerB', m, m.h.wren, 'playerA'), await gmWays(ctx, m, 'playerB'), await waysFor(ctx, 'outsider', m)], ctx.side).toEqual([null, null, null, null, null]);
        }
        return reads;
      };
      const without = await world(false);
      for (const [at, read] of (await world(true)).entries()) expect(read, `read ${at} (${ctx.side})`).toEqual(without[at]);
    },
  },
  {
    says: "one who shares the room reads the same, word for word, whether the payer's way of living pays for it or the payer's coins do, until it is lost",
    mirrors: mirrors('private.dawn_lodging'),
    async run(ctx) {
      const world = async (ref: string) => {
        // The same coins go at each dawn: 3 herons for the way, or for the room; the second dawn finds too few.
        const lifestyles = [{ name: 'Common', rate: { heron: 3 }, option: 'fen-living=on' }, { name: 'Drifter', rate: '–', option: 'fen-living=on' }];
        const m = await atHome(ctx, { coins: { heron: 4 }, lifestyles });
        await lives(ctx, m, ref);
        const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
        await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
        const reads: string[][] = [];
        for (const to of [dawn(1), dawn(2), dusk(2)]) {
          await clockTo(ctx, m, to);
          reads.push(await masked(ctx, 'playerB', m));
        }
        expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), LIVING_WORDS), ctx.side).toEqual([]);
        return reads;
      };
      const coins = await world(DRIFTER);
      for (const [at, read] of (await world(COMMON)).entries()) expect(read, `read ${at} (${ctx.side})`).toEqual(coins[at]);
    },
  },
];
