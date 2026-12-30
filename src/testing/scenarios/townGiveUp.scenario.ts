// A room with a night not paid is given up (#2271; docs/specs/town.md, TWN11; the picture M96; L9, L10): what ends, what
// stays, who may, the Undo, and what nobody else is told. The world: dawns.ts. Every name is invented.
import { expect } from 'vitest';
import { addCoin } from '../../modules/inventory/purse.ts';
import { giveUpRoom } from '../../modules/requests/townNights.ts';
import { buyerOf, carrierOf, sentences } from './buying.ts';
import { atNoon, clockTo, dawn, dusk, giveUp, HOUR, masked, nightsOf, notices, paidDue, standing, undoGiveUp } from './dawns.ts';
import { allOf, ask, innFor, REST, shareWith, taken } from './inns.ts';
import { go } from './inTown.ts';
import { allLeave, questions } from './leavings.ts';
import { atBed, gainsOf, rests } from './rests.ts';
import { leaksIn, type Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration …_town_2271_give_up_room.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2271-give-up.test.ts' });
const ATTIC = { heron: 3 };
const NOTHING_DUE = 'No night is due for that room now. Nothing changed.';
const CHANGED = "That's changed since. Undo the later change first.";

export const scenarios: Scenario[] = [
  {
    says: 'a room with a night not paid is given up by its player or the GM: no coin moves, nothing is due any more, and no later dusk or dawn counts; its Undo brings the room back with its night due',
    mirrors: mirrors('public.give_up_town_room'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 2 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(1) + HOUR);
      const due = await notices(ctx, 'playerA', m);
      expect(due.length, ctx.side).toBe(1);
      for (const who of ['playerA', 'gm'] as const) {
        expect(await giveUp(ctx, who, room, m.h.wren), `${who} (${ctx.side})`).toBeNull();
        expect(await standing(ctx, m, room), `${who} (${ctx.side})`).toEqual([{ heron: 2 }, 1, 'unpaid', dawn(1) + HOUR]);
        expect([await notices(ctx, 'playerA', m), await notices(ctx, 'gm', m), (await innFor(ctx, m))!.mine], `${who} (${ctx.side})`).toEqual([[], [], null]);
        for (const reader of ['playerA', 'gm'] as const) expect((await sentences(ctx, reader, m)).join(' '), `${reader} (${ctx.side})`).toContain('gave up a room for Wren of the Lantern Wardens, with a night not paid: The attic.');
        expect(await undoGiveUp(ctx, who, m, room), `${who} (${ctx.side})`).toBeNull();
        expect([await standing(ctx, m, room), await notices(ctx, 'playerA', m)], `${who} (${ctx.side})`).toEqual([[{ heron: 2 }, 1, null, null], due]);
      }
      expect(await giveUp(ctx, 'playerA', room, m.h.wren), ctx.side).toBeNull();
      await clockTo(ctx, m, dawn(3));
      expect(await standing(ctx, m, room), `later (${ctx.side})`).toEqual([{ heron: 2 }, 1, 'unpaid', dawn(1) + HOUR]);
      expect(await nightsOf(ctx, m), ctx.side).toEqual([[dawn(1), 'Wren', 'due', ATTIC]]);
    },
  },
  {
    says: "only a room with a night due is given up: one that is paid, one that was given up already and another character's get no more than a refusal, and nothing changes; another player may not",
    mirrors: mirrors('public.give_up_town_room'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 4 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      expect(await giveUp(ctx, 'playerA', room, m.h.wren), `nothing due yet (${ctx.side})`).toBe(NOTHING_DUE);
      await clockTo(ctx, m, dawn(2));
      await ctx.refused('playerB', giveUpRoom, { guest: buyerOf(m.h.wren), roomId: room });
      expect(await giveUp(ctx, 'playerB', room, m.h.ash), `another's room (${ctx.side})`).toBe(NOTHING_DUE);
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 9 } });
      await paidDue(ctx, 'playerA', m, ATTIC);
      expect(await giveUp(ctx, 'playerA', room, m.h.wren), `paid (${ctx.side})`).toBe(NOTHING_DUE);
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 7 }, 2, null, null]);
    },
  },
  {
    says: 'a room left behind with the party is not given up here: its question at Start expedition ends it',
    mirrors: mirrors('public.give_up_town_room'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 2 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(1));
      await allLeave(ctx, m);
      expect(await giveUp(ctx, 'playerA', room, m.h.wren), ctx.side).toBe("Wren of the Lantern Wardens isn't in that town.");
      expect((await standing(ctx, m, room))[2], ctx.side).toBeNull();
    },
  },
  {
    says: 'the Undo is refused after the dusk that would have ended the room, and while another room was taken since',
    mirrors: mirrors('private.town_room_given_up_undone'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 2 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(1));
      expect(await giveUp(ctx, 'playerA', room, m.h.wren), ctx.side).toBeNull();
      await taken(ctx, 'playerA', await ask(ctx, m, 'Reed bed'), { pay: 'afterwards' });
      expect(await undoGiveUp(ctx, 'playerA', m, room), `another room (${ctx.side})`).toBe(CHANGED);

      const late = await atNoon(ctx, { coins: { heron: 2 } });
      const lateRoom = await taken(ctx, 'playerA', await ask(ctx, late, 'The attic'));
      await clockTo(ctx, late, dawn(1));
      expect(await giveUp(ctx, 'playerA', lateRoom, late.h.wren), ctx.side).toBeNull();
      await clockTo(ctx, late, dusk(1) - 1);
      expect(await undoGiveUp(ctx, 'playerA', late, lateRoom), `before dusk (${ctx.side})`).toBeNull();
      expect(await giveUp(ctx, 'playerA', lateRoom, late.h.wren), ctx.side).toBeNull();
      await clockTo(ctx, late, dusk(1));
      for (const who of ['playerA', 'gm'] as const) expect(await undoGiveUp(ctx, who, late, lateRoom), `${who} after dusk (${ctx.side})`).toBe(CHANGED);
      expect((await standing(ctx, late, lateRoom))[2], ctx.side).toBe('unpaid');
    },
  },
  {
    says: 'the Undo is refused once its guest has left the town, where no question was asked for the room',
    mirrors: mirrors('private.town_room_given_up_undone'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 2 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(1));
      expect(await giveUp(ctx, 'playerA', room, m.h.wren), ctx.side).toBeNull();
      await allLeave(ctx, m);
      for (const who of ['playerA', 'gm'] as const) expect(await undoGiveUp(ctx, who, m, room), `${who} (${ctx.side})`).toBe(CHANGED);
      expect([(await standing(ctx, m, room))[2], await questions(ctx, 'playerA', m)], ctx.side).toEqual(['unpaid', []]);
    },
  },
  {
    says: 'a rest that began in the room gives no healing at the next dawn once the room is given up, for the one who paid and one who shares, as when dusk ends it; undone and paid, it heals',
    mirrors: mirrors('public.give_up_town_room'),
    async run(ctx) {
      const healed = async (then: 'given up' | 'lost at dusk' | 'undone and paid') => {
        const m = await atBed(ctx, { coins: { heron: 2 } });
        const room = String((await ctx.stored('town_rooms', { campaign_id: m.h.campaign.id, actor_id: m.h.wren.id }))[0]!.id);
        await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
        await go(ctx, 'playerB', m, [m.h.ash], REST);
        await clockTo(ctx, m, dawn(1) + HOUR);
        await rests(ctx, m, 'sleep');
        await rests(ctx, m, 'sleep', 'playerB', m.h.ash);
        if (then !== 'lost at dusk') expect(await giveUp(ctx, 'playerA', room, m.h.wren), ctx.side).toBeNull();
        if (then === 'undone and paid') {
          expect(await undoGiveUp(ctx, 'playerA', m, room), ctx.side).toBeNull();
          await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 9 } });
          await paidDue(ctx, 'playerA', m, ATTIC);
        }
        await clockTo(ctx, m, dawn(2));
        return [await gainsOf(ctx, m), await gainsOf(ctx, m, m.h.ash)];
      };
      expect(await healed('lost at dusk'), ctx.side).toEqual([[], []]);
      expect(await healed('given up'), ctx.side).toEqual([[], []]);
      const night = [[dawn(2), 'night', 1]];
      expect(await healed('undone and paid'), ctx.side).toEqual([night, night]);
    },
  },
  {
    says: 'who shares the room is out of it when it is given up, and in it again by the Undo; they read the same as when the one who pays took another room, and never why',
    mirrors: mirrors('private.room_sharers'),
    async run(ctx) {
      const world = async (ends: 'given up' | 'another room') => {
        const m = await atNoon(ctx, { coins: { heron: 2 } });
        const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
        await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
        await go(ctx, 'playerB', m, [m.h.ash], REST);
        await clockTo(ctx, m, dawn(1));
        const shares = async () => (await innFor(ctx, m, { who: 'playerB', character: m.h.ash }))!.shared;
        const inIt = await shares();
        expect(inIt?.payerId, ctx.side).toBe(m.h.wren.id);
        if (ends === 'given up') {
          expect(await giveUp(ctx, 'playerA', room, m.h.wren), ctx.side).toBeNull();
          expect(await shares(), ctx.side).toBeNull();
          expect(await undoGiveUp(ctx, 'playerA', m, room), ctx.side).toBeNull();
          expect(await shares(), ctx.side).toEqual(inIt);
          expect(await giveUp(ctx, 'playerA', room, m.h.wren), ctx.side).toBeNull();
        } else await taken(ctx, 'playerA', await ask(ctx, m, 'Reed bed'), { pay: 'afterwards' });
        expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), ['lodging.giveUpRoom', 'gaveUp', '"unpaid"', '"due"']), ctx.side).toEqual([]);
        return masked(ctx, 'playerB', m);
      };
      expect(await world('given up'), ctx.side).toEqual(await world('another room'));
    },
  },
  {
    says: 'a player outside the room reads the same, word for word, whether another character gave a room up, undid it, or never had one',
    mirrors: mirrors('public.give_up_town_room'),
    async run(ctx) {
      const world = async (room: boolean) => {
        const m = await atNoon(ctx, { coins: { heron: 2 } });
        const id = room ? await taken(ctx, 'playerA', await ask(ctx, m, 'The attic')) : '';
        await clockTo(ctx, m, dawn(1));
        const reads: string[][] = [];
        const read = async () => reads.push(await masked(ctx, 'playerB', m));
        if (room) expect(await giveUp(ctx, 'playerA', id, m.h.wren), ctx.side).toBeNull();
        await read();
        if (room) expect(await undoGiveUp(ctx, 'playerA', m, id), ctx.side).toBeNull();
        await read();
        return reads;
      };
      expect(await world(true), ctx.side).toEqual(await world(false));
    },
  },
];
