// How a character lives in a town (#2275; docs/specs/town.md, TWN12; twn-32, twn-35, twn-62): the switch, the pick, the rooms
// that are free, and the price of a day at dawn. What nobody else is told is in townLifestyleHidden.scenario.ts, the Undo in
// townLifestyleUndo.scenario.ts; two requests at once are in supabase/tests/town-2275-lifestyle.test.ts. The world: living.ts.
// Every name is invented.
import { expect } from 'vitest';
import { addCoin } from '../../modules/inventory/purse.ts';
import { payDay, pickLifestyle } from '../../modules/requests/townLifestyle.ts';
import { buyerOf, carrierOf, coinsOf, sentences } from './buying.ts';
import { clockTo, dawn, dusk, HOUR, nightsOf, notices, standing } from './dawns.ts';
import { ask, eat, innFor, taken, TOAD, type Way } from './inns.ts';
import { go, leaveWithout } from './inTown.ts';
import { atHome, ATTIC, COMMON, daysDue, daysOf, DRIFTER, FANCY, gmWays, heronsOf, lives, livingPaid, payLiving, pick, POOR, SILK, STRAW, switched, waysFor } from './living.ts';
import type { Scenario } from './scenario.ts';
import { eye } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2275 (…_town_2275_lifestyle.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2275-lifestyle.test.ts' });
const NOT_HERE = "That way of living isn't here now. Nothing changed.";
const WAYS = [
  { ref: POOR, name: 'Poor', note: 'Straw and thin soup.', price: null, printed: '–' },
  { ref: COMMON, name: 'Common', note: 'A bed and a bowl.', price: { heron: 2 }, printed: '' },
  { ref: FANCY, name: 'Fancy', note: '', price: { heron: 9 }, printed: '' },
  { ref: DRIFTER, name: 'Drifter', note: '', price: { heron: 1 }, printed: '' },
];

export const scenarios: Scenario[] = [
  {
    says: "the ways are off at the start: nobody reads or picks one; switched on, the character's player and the GM read them with their words and prices, a dash kept, and pick one for no coin, in the place of the one before",
    mirrors: mirrors('private.ways_of_living, public.pick_lifestyle, public.lifestyles_for_players, public.lifestyles_for_gm'),
    async run(ctx) {
      const m = await atHome(ctx, { on: false });
      expect([await waysFor(ctx, 'playerA', m), await gmWays(ctx, m)], ctx.side).toEqual([null, null]);
      for (const who of ['playerA', 'gm'] as const) expect(await pick(ctx, who, m, COMMON), `${who} (${ctx.side})`).toEqual({ picked: false, message: NOT_HERE });

      await switched(ctx, m, true);
      expect(await waysFor(ctx, 'playerA', m), ctx.side).toEqual({ ways: WAYS, mine: null });
      expect(await gmWays(ctx, m), ctx.side).toEqual({ ways: WAYS, living: [] });
      expect(await pick(ctx, 'playerA', m, 'silver'), ctx.side).toEqual({ picked: false, message: NOT_HERE });
      expect(await lives(ctx, m, COMMON), ctx.side).not.toBeNull();
      expect(await lives(ctx, m, COMMON), `the same again (${ctx.side})`).toBeNull();
      expect((await waysFor(ctx, 'playerA', m))!.mine, ctx.side).toBe(COMMON);
      await lives(ctx, m, FANCY, 'gm');
      expect([(await waysFor(ctx, 'playerA', m))!.mine, (await waysFor(ctx, 'gm', m, m.h.wren, 'playerA'))!.mine, (await gmWays(ctx, m))!.living], ctx.side).toEqual([FANCY, FANCY, [{ actorId: m.h.wren.id, ref: FANCY }]]);
      expect(await heronsOf(ctx, m), `no coin (${ctx.side})`).toBe(100);
      // The database's people have a run's own ending on their names.
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes('living')).map((s) => s.replace(/^gm-\S+/, 'gm')), ctx.side).toEqual([
        'gm chose a way of living for Wren of the Lantern Wardens: Fancy.', 'You chose a way of living for Wren of the Lantern Wardens: Common.',
      ]);
      await ctx.refused('playerB', pickLifestyle, { buyer: buyerOf(m.h.wren), ref: POOR });
      await ctx.refused('outsider', pickLifestyle, { buyer: buyerOf(m.h.wren), ref: POOR });
    },
  },
  {
    says: 'under each way, a room of its quality or a poorer one is free and a better one costs its whole price on top; with no pick, and under a way of no known quality, every room costs its price',
    mirrors: mirrors('private.lifestyle_covers, private.dawn_lodging'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 200 } });
      const PRICES: [string, number][] = [[STRAW, 1], [ATTIC, 3], [SILK, 5]];
      const pays: Way[] = [{ pay: 'byDay' }, { pay: 'inAdvance', nights: 4 }];
      let day = 0;
      let held = 200;
      for (const [ref, price, free] of [[null, 0, []], [POOR, 0, [STRAW]], [COMMON, 2, [STRAW, ATTIC]], [FANCY, 9, [STRAW, ATTIC, SILK]], [DRIFTER, 1, []]] as [string | null, number, string[]][]) {
        if (ref) await lives(ctx, m, ref);
        const rooms = (await innFor(ctx, m))!.rooms;
        expect(PRICES.map(([name]) => [name, rooms.find((r) => r.name === name)!.free]), `${ref} (${ctx.side})`).toEqual(PRICES.map(([name]) => [name, free.includes(name)]));
        for (const [name, night] of PRICES) {
          const isFree = free.includes(name);
          // A free room takes no coin at the tap, whatever the way to pay.
          const room = await taken(ctx, 'playerA', await ask(ctx, m, name), pays[isFree ? day % 2 : 0]);
          expect(await heronsOf(ctx, m), `${ref}, ${name}, taken (${ctx.side})`).toBe(held);
          expect((await innFor(ctx, m))!.mine, `${ref}, ${name} (${ctx.side})`).toMatchObject({ id: room, pay: 'byDay', nightsAhead: 0, free: isFree });
          day += 1;
          await clockTo(ctx, m, dawn(day));
          held -= price + (isFree ? 0 : night);
          expect([await heronsOf(ctx, m), (await standing(ctx, m, room))[1]], `${ref}, ${name}, at dawn (${ctx.side})`).toEqual([held, 1]);
        }
      }
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes('free with')).slice(-1), ctx.side).toEqual(['You took a room for Wren of the Lantern Wardens: Straw heap, free with their way of living.']);
    },
  },
  {
    says: 'a room of an inn with no quality is never free, food keeps its price, and a room paid in advance before the pick stays paid: nothing is given back and its nights are counted',
    mirrors: mirrors('public.take_town_room, public.town_inn_for_players'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 30 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC), { pay: 'inAdvance', nights: 2 });
      await lives(ctx, m, FANCY);
      expect([await heronsOf(ctx, m), (await innFor(ctx, m))!.mine!.free], ctx.side).toEqual([24, false]);
      await eat(ctx, 'playerA', await ask(ctx, m, 'Eel stew'));
      expect(await heronsOf(ctx, m), `the stew (${ctx.side})`).toBe(22);
      await clockTo(ctx, m, dawn(2));
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 4 }, 2, 'over', dawn(2)]);
      expect(await daysOf(ctx, m), ctx.side).toEqual([[dawn(1), FANCY, 'paid', { heron: 9 }, false], [dawn(2), FANCY, 'paid', { heron: 9 }, false]]);

      await eye(ctx, m, TOAD, true);
      await go(ctx, 'playerA', m, [m.h.wren], TOAD);
      expect((await innFor(ctx, m, { at: TOAD }))!.rooms.map((r) => r.free), ctx.side).toEqual([false]);
    },
  },
  {
    says: 'at each dawn in a town the way is asked first and then the room: with coin for one, the way is paid and the room is due; a room to pay afterwards that the way covers is counted; out of town nothing is asked',
    mirrors: mirrors('private.dawn_lodging, private.write_lifestyle_day'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 6 } });
      await lives(ctx, m, COMMON);
      const silk = await taken(ctx, 'playerA', await ask(ctx, m, SILK));
      await clockTo(ctx, m, dawn(1) - 1);
      expect(await heronsOf(ctx, m), `before dawn (${ctx.side})`).toBe(6);
      await clockTo(ctx, m, dawn(1));
      expect([await standing(ctx, m, silk), await daysDue(ctx, 'playerA', m)], ctx.side).toEqual([[{ heron: 4 }, 1, null, null], []]);
      expect((await notices(ctx, 'playerA', m)).map((n) => [n.name, n.price]), ctx.side).toEqual([[SILK, { heron: 5 }]]);
      await clockTo(ctx, m, dusk(1));
      expect((await standing(ctx, m, silk))[2], ctx.side).toBe('unpaid');

      const attic = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC), { pay: 'afterwards' });
      await clockTo(ctx, m, dawn(2));
      expect([await standing(ctx, m, attic), (await innFor(ctx, m))!.mine!.pay], ctx.side).toEqual([[{ heron: 2 }, 1, null, null], 'afterwards']);
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes('day of living')), ctx.side).toEqual(Array(2).fill('Wren of the Lantern Wardens paid a day of living: Common (2 heron).'));
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await clockTo(ctx, m, dawn(5));
      expect([await heronsOf(ctx, m), (await daysOf(ctx, m)).length], `gone (${ctx.side})`).toEqual([2, 2]);
    },
  },
  {
    says: 'a day that is not paid at dusk loses the room it made free, in the same words as an unpaid night, and the pick stays; with no such room nothing is lost, and the next dawn asks one day alone',
    mirrors: mirrors('private.dawn_lodging, public.lifestyle_days_due'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 1 } });
      await lives(ctx, m, COMMON);
      const attic = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await clockTo(ctx, m, dawn(1));
      expect([await standing(ctx, m, attic), await notices(ctx, 'playerA', m)], ctx.side).toEqual([[{ heron: 1 }, 1, null, null], []]);
      const due = { actorId: m.h.wren.id, name: 'Common', price: { heron: 2 }, dusk: dusk(1), room: ATTIC };
      for (const who of ['playerA', 'gm'] as const) expect(await daysDue(ctx, who, m), `${who} (${ctx.side})`).toMatchObject([due]);
      expect([(await daysDue(ctx, 'gm', m, 'playerA')).length, await daysDue(ctx, 'gm', m, 'playerB')], ctx.side).toEqual([1, []]);
      await clockTo(ctx, m, dusk(1));
      expect([await standing(ctx, m, attic), await daysDue(ctx, 'playerA', m), (await waysFor(ctx, 'playerA', m))!.mine], ctx.side).toEqual([[{ heron: 1 }, 1, 'unpaid', dusk(1)], [], COMMON]);
      expect(await payLiving(ctx, 'playerA', m, { heron: 2 }), ctx.side).toMatchObject({ bought: false, message: 'No day is due now. You paid nothing.' });
      expect((await sentences(ctx, 'playerA', m)).filter((s) => / (day of living|lost)\b/.test(s)), ctx.side).toEqual([
        'Wren of the Lantern Wardens lost a room with a night not paid: The attic.',
        'Wren of the Lantern Wardens could not pay a day of living: Common (2 heron). It is due before dusk.',
      ]);
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 1 } });
      await clockTo(ctx, m, dawn(2));
      expect(await daysOf(ctx, m), ctx.side).toEqual([[dawn(1), COMMON, 'due', { heron: 2 }, true], [dawn(2), COMMON, 'paid', { heron: 2 }, false]]);
      await clockTo(ctx, m, dusk(3));
      expect((await daysOf(ctx, m)).slice(2), ctx.side).toEqual([[dawn(3), COMMON, 'due', { heron: 2 }, false]]);
      expect((await nightsOf(ctx, m)).length, `nothing more lost (${ctx.side})`).toBe(2);
    },
  },
  {
    says: 'a day that is due is paid before dusk, once, at the sum that was read, by its player or the GM and nobody else: then the room stays',
    mirrors: mirrors('public.pay_lifestyle_day'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 1 } });
      await lives(ctx, m, COMMON);
      const attic = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await clockTo(ctx, m, dawn(1) + HOUR);
      expect(await payLiving(ctx, 'playerA', m, { heron: 2 }), ctx.side).toMatchObject({ bought: false, why: 'coins' });
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 6 } });
      expect(await payLiving(ctx, 'playerA', m, { heron: 1 }), ctx.side).toMatchObject({ bought: false, why: 'price', price: { heron: 2 } });
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, payDay, { buyer: buyerOf(m.h.wren), price: { heron: 2 } });
      await livingPaid(ctx, 'playerA', m, { heron: 2 });
      expect(await payLiving(ctx, 'gm', m, { heron: 2 }), `twice (${ctx.side})`).toMatchObject({ bought: false, message: 'No day is due now. You paid nothing.' });
      await clockTo(ctx, m, dusk(1) + HOUR);
      expect([await standing(ctx, m, attic), await daysOf(ctx, m)], ctx.side).toEqual([[{ heron: 5 }, 1, null, null], [[dawn(1), COMMON, 'paidLate', { heron: 2 }, true]]]);
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.startsWith('You paid')), ctx.side).toEqual(['You paid the day of living due for Wren of the Lantern Wardens: Common (2 heron).']);
    },
  },
  {
    says: 'each dawn takes what is so then: another pick, or the switch, between two dawns changes the next one and nothing before it; while the switch is off the pick rests and the room costs its price, and on again it counts again',
    mirrors: mirrors('private.lifestyles_now'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 50 } });
      await lives(ctx, m, COMMON);
      const attic = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      const steps: [string, () => Promise<unknown>, number][] = [
        ['common', async () => null, 2], ['drifter', () => lives(ctx, m, DRIFTER), 1 + 3], ['fancy', () => lives(ctx, m, FANCY), 9], ['off', () => switched(ctx, m, false), 3], ['on again', () => switched(ctx, m, true), 9],
      ];
      let held = 50;
      for (const [i, [says, change, cost]] of steps.entries()) {
        await change();
        if (says === 'off') expect([await waysFor(ctx, 'playerA', m), (await innFor(ctx, m))!.mine!.free], ctx.side).toEqual([null, false]);
        await clockTo(ctx, m, dawn(i + 1));
        held -= cost;
        expect(await heronsOf(ctx, m), `${says} (${ctx.side})`).toBe(held);
      }
      expect((await waysFor(ctx, 'playerA', m))!.mine, ctx.side).toBe(FANCY);
      expect((await daysOf(ctx, m)).map((d) => (d as unknown[])[1]), ctx.side).toEqual([COMMON, DRIFTER, FANCY, FANCY]);
      expect((await standing(ctx, m, attic)).slice(1), ctx.side).toEqual([5, null, null]);
    },
  },
  {
    says: 'a way with a dash takes no coin, has no notice and leaves no line of its own; the poor room is free with it, and is never lost',
    mirrors: mirrors('private.sum_to_pay, private.write_lifestyle_day'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 1 } });
      await lives(ctx, m, POOR);
      await clockTo(ctx, m, dawn(2));
      expect([await heronsOf(ctx, m), await daysOf(ctx, m), await daysDue(ctx, 'gm', m)], ctx.side).toEqual([1, [], []]);
      const straw = await taken(ctx, 'playerA', await ask(ctx, m, STRAW));
      await clockTo(ctx, m, dusk(4));
      expect([await standing(ctx, m, straw), await daysDue(ctx, 'gm', m)], ctx.side).toEqual([[{ heron: 1 }, 2, null, null], []]);
      expect(await daysOf(ctx, m), ctx.side).toEqual([[dawn(3), POOR, 'free', null, true], [dawn(4), POOR, 'free', null, true]]);
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 1 });
    },
  },
];
