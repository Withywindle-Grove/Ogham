// What a dawn and a dusk tell, and whom (#2271; docs/specs/town.md, L9): the price, the coins, the night that is due and
// the notice are for the character's player and the GM. For everyone else the clock moved, and nothing more: no line, no
// count, no longer Undo. One who shares the room reads that it is over, never why. The world: dawns.ts. Every name is
// invented.
import { expect } from 'vitest';
import { addCoin } from '../../modules/inventory/purse.ts';
import { buyerOf, carrierOf, sentences } from './buying.ts';
import { atNoon, clockTo, dawn, dusk, NOON, notices, paidDue, undoClock, undoPay } from './dawns.ts';
import { allOf, ask, type Inns, shareWith, taken } from './inns.ts';
import { leaksIn, partsOf, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2271 (…_town_2271_dawn.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2271-dawn.test.ts' });
/** A long price, so no running number of a log line on a new database is the same. */
const PRICE = { bit: 7474747 };
const NOOK = { id: 'nook', name: 'The nook', price: PRICE, innList: 'lodging', sleeps: 2 };
/** Words that only a night's own readers may have. */
const NIGHT_WORDS = ['7474747', 'The nook', 'lodging.night', 'lodging.payNight', 'paidLate', '"due"', '"lost"', 'unpaid', 'advance'];

/** What a person reads, in parts, so two worlds can be compared: every id, time and count of a line is taken out, and the
 *  parts are sorted, as rows made at one time have no order of their own. */
const masked = async (ctx: ScenarioContext, who: Who, m: Inns): Promise<string[]> =>
  partsOf([m.h.wren, m.h.ash].reduce((all, c) => all.replaceAll(c.id, `the id of ${c.name}`), (await allOf(ctx, who, m)).join('\n'))
    .replace(/(?:\b[a-z]+(?:-[a-z]+)*-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[a-z]+(?:-[a-z]+)*-\d+\b/g, '#')
    .replace(/\d{4}-\d\d-\d\d[T ][\d:.]+(?:Z|[+-]\d\d(?::?\d\d)?)?/g, '@')
    .replace(/"(seq|tick)":\d+/g, '"$1":0')
    // A hash of the read beside it, ids included; that read is compared itself.
    .replace(/"mark":"[^"]*"/g, '"mark":"#"')).sort();

export const scenarios: Scenario[] = [
  {
    says: 'a player outside the room reads the same, word for word, whether another character has a room that is paid, due, paid late and lost, or no room at all: after a dawn, after its Undo, after a dusk, and after "Set the time"',
    mirrors: mirrors('private.log_audience_town_nights, the access rule of public.town_nights'),
    async run(ctx) {
      const world = async (room: boolean) => {
        const m = await atNoon(ctx, { coins: { bit: 7474747 }, rooms: [NOOK] });
        const reads: string[][] = [];
        const read = async () => reads.push(await masked(ctx, 'playerB', m));
        if (room) await taken(ctx, 'playerA', await ask(ctx, m, 'The nook'));
        await clockTo(ctx, m, dawn(1));
        await read();
        expect(await undoClock(ctx, m), ctx.side).toBeNull();
        await read();
        await clockTo(ctx, m, dawn(2));
        await read();
        expect((await notices(ctx, 'playerA', m)).length, ctx.side).toBe(room ? 1 : 0);
        expect(await notices(ctx, 'playerB', m), ctx.side).toEqual([]);
        await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: PRICE });
        await read();
        if (room) expect(await undoPay(ctx, 'playerA', m, await paidDue(ctx, 'playerA', m, PRICE)), ctx.side).toBeNull();
        await read();
        await clockTo(ctx, m, dusk(2));
        await read();
        await clockTo(ctx, m, NOON);
        await read();
        if (room) expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), NIGHT_WORDS.filter((w) => w !== 'The nook' && w !== 'advance' && w !== '7474747')), ctx.side).toEqual([]);
        return reads;
      };
      const without = await world(false);
      const withRoom = await world(true);
      for (const [at, read] of withRoom.entries()) expect(read, `read ${at} (${ctx.side})`).toEqual(without[at]);
    },
  },
  {
    says: "one who shares the room reads neither the price, nor the night that is due, nor who could not pay: only that the room is over; the one who pays reads no line of the other's",
    mirrors: mirrors('private.write_town_night'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { bit: 7474747 }, rooms: [NOOK] });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The nook'));
      await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
      const before = (await sentences(ctx, 'playerB', m)).length;
      await clockTo(ctx, m, dawn(2));
      expect(await notices(ctx, 'playerB', m), ctx.side).toEqual([]);
      expect((await sentences(ctx, 'playerB', m)).length, `the clock's line alone (${ctx.side})`).toBe(before + 1);
      await clockTo(ctx, m, dusk(2));
      const words = await sentences(ctx, 'playerB', m);
      expect(words.length, ctx.side).toBe(before + 3);
      expect(words.filter((s) => s.includes('room') && s.includes('over')), ctx.side).toEqual(['The room that Ash of the Reedmouth shared is over.']);
      // Ash is not at the inn, so its list with the price is not theirs to read either.
      expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), NIGHT_WORDS.filter((w) => w !== 'lodging.night' && w !== 'advance')), ctx.side).toEqual([]);
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.startsWith('The room that')), ctx.side).toEqual([]);
      expect((await notices(ctx, 'gm', m, 'playerB')).length, ctx.side).toBe(0);
      expect(buyerOf(m.h.ash).ownerUserId, ctx.side).not.toBe(m.h.wren.ownerId);
    },
  },
];
