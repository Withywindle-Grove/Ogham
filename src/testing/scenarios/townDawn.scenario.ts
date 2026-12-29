// Dawn and dusk take the price of a room in a town (#2271; docs/specs/town.md, TWN11, TWN1): each night counted once, in
// order; the night that is due, paid before dusk; and the hours. What nobody is told is in townDawnHidden.scenario.ts, the
// Undo in townDawnUndo.scenario.ts; two requests at once are in supabase/tests/town-2271-dawn.test.ts. The world: dawns.ts.
// Every name is invented.
import { expect } from 'vitest';
import { setDawnAndDusk } from '../../modules/expedition/dawnAndDusk.ts';
import { atNoon, clockTo, dawn, DAY, dusk, HOUR, nightsOf, NOON, notices, paidDue, payDue, standing } from './dawns.ts';
import { addCoin } from '../../modules/inventory/purse.ts';
import { payNight } from '../../modules/requests/townNights.ts';
import { buyerOf, carrierOf, coinsOf, sentences } from './buying.ts';
import { ask, innFor, REST, roomsOf, shareWith, taken } from './inns.ts';
import { go, leaveWithout } from './inTown.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2271 (…_town_2271_dawn.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2271-dawn.test.ts' });
const ATTIC = { heron: 3 };

export const scenarios: Scenario[] = [
  {
    says: 'at dawn a night is counted and its price taken, once: a clock that stops exactly on dawn and moves on takes nothing more, and dusk takes nothing; the player and the GM read who paid what',
    mirrors: mirrors('private.town_dawn, private.dawn_lodging'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 7 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(1) - 1);
      expect(await standing(ctx, m, room), `one second before dawn (${ctx.side})`).toEqual([{ heron: 7 }, 0, null, null]);
      await clockTo(ctx, m, dawn(1));
      expect(await standing(ctx, m, room), `on dawn (${ctx.side})`).toEqual([{ heron: 4 }, 1, null, null]);
      await clockTo(ctx, m, dawn(2) - 1);
      expect(await standing(ctx, m, room), `past dusk (${ctx.side})`).toEqual([{ heron: 4 }, 1, null, null]);
      expect(await nightsOf(ctx, m), ctx.side).toEqual([[dawn(1), 'Wren', 'paid', ATTIC]]);
      expect(await notices(ctx, 'gm', m), ctx.side).toEqual([]);
      for (const who of ['playerA', 'gm'] as const)
        expect((await sentences(ctx, who, m)).filter((s) => s.includes(' night')), `${who} (${ctx.side})`).toEqual(['Wren of the Lantern Wardens paid a night: The attic (3 heron).']);
    },
  },
  {
    says: 'three dawns in one step are three nights, each with change from any coin; when the coin runs out the night is due and the room is lost at the next dusk, and no later dawn counts',
    mirrors: mirrors('private.write_town_night'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { crown: 1, heron: 5 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(3));
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 6 }, 3, null, null]);
      await clockTo(ctx, m, dawn(9));
      expect(await standing(ctx, m, room), `on the way (${ctx.side})`).toEqual([{}, 6, 'unpaid', dusk(6)]);
      expect(await nightsOf(ctx, m), ctx.side).toEqual([
        ...[1, 2, 3, 4, 5].map((n) => [dawn(n), 'Wren', 'paid', ATTIC]),
        [dawn(6), 'Wren', 'due', ATTIC],
        [dusk(6), 'Wren', 'lost', null],
      ]);
      expect((await innFor(ctx, m))!.mine, ctx.side).toBeNull();
    },
  },
  {
    says: 'with too little coin nothing is taken and the night is due: its player reads it from anywhere in the town, and the GM; paid before dusk, at the sum that was read, the room stays; with nothing due nothing is paid',
    mirrors: mirrors('public.pay_town_night, public.town_nights_due'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 2 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      expect(await payDue(ctx, 'playerA', m, ATTIC), ctx.side).toMatchObject({ bought: false, message: 'No night is due now. You paid nothing.' });
      await clockTo(ctx, m, dawn(1) + HOUR);
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 2 }, 1, null, null]);
      await go(ctx, 'playerA', m, [m.h.wren], null);
      const due = [{ actorId: m.h.wren.id, roomId: room, name: 'The attic', price: ATTIC, dusk: dusk(1) }];
      for (const who of ['playerA', 'gm'] as const) expect(await notices(ctx, who, m), `${who} (${ctx.side})`).toEqual(due);
      expect(await notices(ctx, 'gm', m, 'playerA'), ctx.side).toEqual(due);
      expect(await notices(ctx, 'gm', m, 'playerB'), ctx.side).toEqual([]);

      expect(await payDue(ctx, 'playerA', m, ATTIC), ctx.side).toMatchObject({ bought: false });
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 5 } });
      expect(await payDue(ctx, 'playerA', m, { heron: 1 }), ctx.side).toMatchObject({ bought: false, message: 'The price is different now. You paid nothing.' });
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 7 });
      await ctx.refused('playerB', payNight,{ buyer: buyerOf(m.h.wren), price: ATTIC });
      await paidDue(ctx, 'playerA', m, ATTIC);
      expect(await notices(ctx, 'playerA', m), ctx.side).toEqual([]);
      expect(await payDue(ctx, 'playerA', m, ATTIC), `twice (${ctx.side})`).toMatchObject({ bought: false, message: 'No night is due now. You paid nothing.' });
      await clockTo(ctx, m, dusk(1) + HOUR);
      expect(await standing(ctx, m, room), `past dusk (${ctx.side})`).toEqual([{ heron: 4 }, 1, null, null]);
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes(' night')), ctx.side).toEqual([
        'You paid the night due for Wren of the Lantern Wardens: The attic (3 heron).',
        'Wren of the Lantern Wardens could not pay a night: The attic (3 heron). It is due before dusk.',
      ]);
    },
  },
  {
    says: 'nights paid in advance are counted, and the room is over at the last of them, also in the middle of a step; a room paid afterwards is counted and takes no coin; a free room costs nothing',
    mirrors: mirrors('private.dawn_lodging'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 6 }, rooms: [{ id: 'porch', name: 'The porch', price: { heron: 0 }, innList: 'lodging', sleeps: 2 }] });
      const ahead = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'), { pay: 'inAdvance', nights: 2 });
      await clockTo(ctx, m, dawn(1));
      expect(await standing(ctx, m, ahead), ctx.side).toEqual([{}, 1, null, null]);
      await clockTo(ctx, m, dawn(4));
      expect(await standing(ctx, m, ahead), ctx.side).toEqual([{}, 2, 'over', dawn(2)]);
      expect(await nightsOf(ctx, m), ctx.side).toEqual([[dawn(1), 'Wren', 'counted', null], [dawn(2), 'Wren', 'over', null]]);

      const after = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'), { pay: 'afterwards' });
      await clockTo(ctx, m, dusk(6));
      expect(await standing(ctx, m, after), ctx.side).toEqual([{}, 2, null, null]);
      const free = await taken(ctx, 'playerA', await ask(ctx, m, 'The porch'));
      await clockTo(ctx, m, dusk(8));
      expect(await standing(ctx, m, free), ctx.side).toEqual([{}, 2, null, null]);
      expect(await roomsOf(ctx, m.h.wren), ctx.side).toEqual([['The attic', 'afterwards', 0, 'another'], ['The attic', 'inAdvance', 2, 'over'], ['The porch', 'byDay', 0, null]]);
    },
  },
  {
    says: 'a room taken exactly at dawn, or just before dusk, pays from the next dawn; a character who left the town is not counted, pays nothing and loses nothing',
    mirrors: mirrors('private.town_dawn, private.town_where'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 7 } });
      await clockTo(ctx, m, dawn(1));
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dusk(1) - 1);
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 7 }, 0, null, null]);
      const bed = await taken(ctx, 'playerA', await ask(ctx, m, 'Reed bed'));
      await clockTo(ctx, m, dawn(2) - 1);
      expect(await standing(ctx, m, bed), ctx.side).toEqual([{ heron: 7 }, 0, null, null]);
      await clockTo(ctx, m, dawn(2));
      expect(await standing(ctx, m, bed), ctx.side).toEqual([{ heron: 6 }, 1, null, null]);

      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await clockTo(ctx, m, dusk(5));
      expect(await standing(ctx, m, bed), `gone (${ctx.side})`).toEqual([{ heron: 6 }, 1, null, null]);
    },
  },
  {
    says: 'a room that two share is counted and paid once, by the one who pays, also when the other has a room of their own; when it ends, the one who shares has a line of their own with the same words for both ways',
    mirrors: mirrors('private.write_town_night, private.room_sharers'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 4 } });
      const said = async () => (await sentences(ctx, 'playerB', m)).filter((s) => s.startsWith('The room that'));
      const over = 'The room that Ash of the Reedmouth shared is over.';
      const attic = await ask(ctx, m, 'The attic');
      const room = await taken(ctx, 'playerA', attic);
      await go(ctx, 'playerB', m, [m.h.ash], REST);
      const ashes = await taken(ctx, 'playerB', { ...attic, buyer: buyerOf(m.h.ash) }, { pay: 'afterwards' });
      await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
      await clockTo(ctx, m, dawn(1));
      expect([await standing(ctx, m, room), (await standing(ctx, m, ashes))[1]], ctx.side).toEqual([[{ heron: 1 }, 1, null, null], 1]);
      await clockTo(ctx, m, dusk(2));
      expect(await nightsOf(ctx, m, [m.h.wren, m.h.ash]), ctx.side).toEqual([
        [dawn(1), 'Ash', 'counted', null], [dawn(1), 'Wren', 'paid', ATTIC],
        [dawn(2), 'Ash', 'counted', null], [dawn(2), 'Wren', 'due', ATTIC],
        [dusk(2), 'Ash', 'ended', null], [dusk(2), 'Wren', 'lost', null],
      ]);
      expect(await said(), `lost (${ctx.side})`).toEqual([over]);
      expect((await innFor(ctx, m, { who: 'playerB', character: m.h.ash }))!.shared, ctx.side).toBeNull();

      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 2 } });
      const ahead = await taken(ctx, 'playerA', attic, { pay: 'inAdvance', nights: 1 });
      await shareWith(ctx, 'playerA', m.h.wren, ahead, [m.h.ash]);
      await clockTo(ctx, m, dawn(3));
      expect(await standing(ctx, m, ahead), ctx.side).toEqual([{}, 1, 'over', dawn(3)]);
      expect(await said(), `over (${ctx.side})`).toEqual([over, over]);
    },
  },
  {
    says: "the setting's parts of the day say when dawn is, the GM's own hours win, and new hours count from the next dawn or dusk: today's dawn does not come twice, and a night that is due waits for the new dusk",
    mirrors: mirrors('private.dawn_and_dusk, public.set_dawn_and_dusk'),
    async run(ctx) {
      const time = { startsAt: 4, parts: [{ id: 'dawn', name: 'Glim', hours: 4 }, { id: 'day', name: 'Toil', hours: 8 }, { id: 'dusk', name: 'Dim', hours: 4 }, { id: 'night', name: 'Hush', hours: 8 }] };
      const m = await atNoon(ctx, { coins: { heron: 4 }, time });
      const campaignId = m.h.campaign.id;
      const at = (n: number, hour: number) => (2 + n) * DAY + hour * HOUR;
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, at(1, 4));
      expect(await standing(ctx, m, room), `the part's dawn (${ctx.side})`).toEqual([{ heron: 1 }, 1, null, null]);
      // Dawn today at 04:00 is past; the GM's own is 07:00.
      await ctx.as('gm', setDawnAndDusk, { campaignId, hours: { dawn: 7 * HOUR, dusk: 20 * HOUR } });
      await clockTo(ctx, m, at(1, 12));
      expect(await standing(ctx, m, room), `not twice (${ctx.side})`).toEqual([{ heron: 1 }, 1, null, null]);
      await clockTo(ctx, m, at(2, 7));
      expect((await notices(ctx, 'playerA', m)).map((n) => n.dusk), ctx.side).toEqual([at(2, 20)]);
      await ctx.as('gm', setDawnAndDusk, { campaignId, hours: { dawn: 7 * HOUR, dusk: 22 * HOUR } });
      await clockTo(ctx, m, at(2, 21));
      expect((await notices(ctx, 'playerA', m)).map((n) => n.dusk), ctx.side).toEqual([at(2, 22)]);
      // Taken away: the pack's dusk (16:00) is past today, so today keeps the one it had (22:00).
      await ctx.as('gm', setDawnAndDusk, { campaignId, hours: null });
      await clockTo(ctx, m, at(3, 0) - 1);
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 1 }, 2, 'unpaid', at(2, 22)]);
      expect(NOON, ctx.side).toBe(at(0, 12));
      for (const who of ['playerA', 'outsider'] as const) await ctx.refused(who, setDawnAndDusk, { campaignId, hours: null });
    },
  },
];
