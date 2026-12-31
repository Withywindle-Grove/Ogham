// Leaving a town with a room (#2272; docs/specs/town.md, TWN11, "Leaving"; twn-48, twn-70, twn-76): the question that Start
// expedition writes for one who goes, what the clock does until the answer, and the answer. What nobody else is told is in
// townLeavingHidden.scenario.ts, the Undo in townLeavingUndo.scenario.ts, two answers at once in
// supabase/tests/town-2272-leave.test.ts. The world: leavings.ts. Every name is invented.
import { expect } from 'vitest';
import { answerLeaving } from '../../modules/requests/townLeaving.ts';
import { buyerOf, coinsOf, refusal, sentences } from './buying.ts';
import { atNoon, clockTo, dawn, dusk, nightsOf, standing } from './dawns.ts';
import { ask, roomsOf, shareWith, taken } from './inns.ts';
import { leaveWith, leaveWithout } from './inTown.ts';
import { ATTIC, atHome, COMMON, lives, SILK } from './living.ts';
import { allLeave, answer, answered, asked, comeBack, questions, sharing, theQuestion, undoAnswer } from './leavings.ts';
import { atBed, rests, standingOf } from './rests.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2272 (…_town_2272_leave.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2272-leave.test.ts' });
const last = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102001620_town_last_repairs.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });
const SETTLED ={ bought: false, why: 'stock', message: 'That room was settled already. You paid nothing.' };
const HERONS = { heron: 100 };
const WREN = 'Wren of the Lantern Wardens';

export const scenarios: Scenario[] = [
  {
    says: 'a room by the day: the start waits for nobody; without an answer no coin moves and no room is lost; the player keeps it for nights from the start on, all paid at once, and it ends with the last of them while they are away',
    mirrors: mirrors('private.leave_towns, public.answer_town_leaving, private.dawn_lodging'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HERONS });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await allLeave(ctx, m);
      const open = [ATTIC, 'byDay', { heron: 3 }, 0];
      expect([await asked(ctx, 'playerA', m), await asked(ctx, 'gm', m), await asked(ctx, 'gm', m, 'playerA')], ctx.side).toEqual([[open], [open], [open]]);
      await clockTo(ctx, m, dawn(2));
      expect([await asked(ctx, 'playerA', m), await standing(ctx, m, room), await nightsOf(ctx, m)], ctx.side).toEqual([[[ATTIC, 'byDay', { heron: 3 }, 2]], [HERONS, 0, null, null], []]);

      const question = await theQuestion(ctx, m);
      for (const nights of [1, 2]) expect(await refusal(answer(ctx, 'playerA', question, nights, m.h.wren)), ctx.side).toBe('Nights since you left: 2. Keep the room for more than that, or give it up.');
      expect(await refusal(answer(ctx, 'playerA', question, 102, m.h.wren)), ctx.side).toBe('You can keep the room for 3 to 101 nights.');
      expect((await answer(ctx, 'playerA', question, 4, m.h.wren, { heron: 2 })).bought, `another price (${ctx.side})`).toBe(false);
      await answered(ctx, 'playerA', m, 4);
      expect([await questions(ctx, 'gm', m), await standing(ctx, m, room)], ctx.side).toEqual([[], [{ heron: 88 }, 0, null, null]]);
      expect(await answer(ctx, 'gm', question, 0, m.h.wren), `the second answer (${ctx.side})`).toEqual(SETTLED);

      await clockTo(ctx, m, dusk(3));
      expect((await standing(ctx, m, room))[2], ctx.side).toBeNull();
      await clockTo(ctx, m, dawn(4));
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 88 }, 1, 'over', dawn(4)]);
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes(ATTIC)).slice(0, 3), ctx.side).toEqual([
        `The nights that ${WREN} paid for in advance are over: The attic.`, `You kept a room of ${WREN} for 4 nights: The attic (12 heron).`, `${WREN} left the town. A room waits for an answer: The attic.`,
      ]);
    },
  },
  {
    says: 'the GM answers first: the room is given up with no coin, after nights away too, and the player who comes second is told that it is settled',
    mirrors: mirrors('public.answer_town_leaving'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HERONS });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await allLeave(ctx, m);
      await clockTo(ctx, m, dawn(2));
      const question = await theQuestion(ctx, m);
      await answered(ctx, 'gm', m, 0);
      expect([await standing(ctx, m, room), await questions(ctx, 'playerA', m)], ctx.side).toEqual([[HERONS, 0, 'left', dawn(2)], []]);
      expect(await answer(ctx, 'playerA', question, 5, m.h.wren), ctx.side).toEqual(SETTLED);
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual(HERONS);
      expect(await sentences(ctx, 'gm', m), ctx.side).toContain(`You gave up a room of ${WREN}: The attic.`);
    },
  },
  {
    says: 'a room paid afterwards: the nights slept are due as one sum, it can not be kept, and with too few coins nothing changes and the party is on its way all the same',
    mirrors: mirrors('private.nights_owed, private.leaving_terms, public.answer_town_leaving'),
    async run(ctx) {
      for (const [coins, left] of [[{ heron: 100 }, { heron: 94 }], [{ heron: 5 }, null]] as const) {
        const m = await atNoon(ctx, { coins });
        const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC), { pay: 'afterwards' });
        await clockTo(ctx, m, dawn(2));
        await allLeave(ctx, m);
        await clockTo(ctx, m, dawn(3));
        expect(await asked(ctx, 'playerA', m), ctx.side).toEqual([[ATTIC, 'afterwards', { heron: 6 }, 2]]);
        const question = await theQuestion(ctx, m);
        expect(await refusal(answer(ctx, 'playerA', question, 3, m.h.wren)), ctx.side).toBe("This room is paid for the nights slept. You can't keep it.");
        const done = await answer(ctx, 'playerA', question, 0, m.h.wren);
        expect([done.bought, await coinsOf(ctx, m.h.wren), (await standing(ctx, m, room))[2], (await questions(ctx, 'playerA', m)).length], ctx.side).toEqual(left ? [true, left, 'left', 0] : [false, coins, null, 1]);
        if (left) expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes(ATTIC))[0], ctx.side).toBe(`You paid for 2 nights of ${WREN}: The attic (6 heron).`);
      }
    },
  },
  {
    says: 'nights paid in advance ask nothing and stay for the return; one who stays is asked nothing; a start from no town asks nothing',
    mirrors: mirrors('private.leave_towns'),
    async run(ctx) {
      const ahead = await atNoon(ctx, { coins: HERONS });
      const room = await taken(ctx, 'playerA', await ask(ctx, ahead, ATTIC), { pay: 'inAdvance', nights: 3 });
      await allLeave(ctx, ahead);
      expect([await questions(ctx, 'gm', ahead), (await standing(ctx, ahead, room))[2]], ctx.side).toEqual([[], null]);

      const stays = await atNoon(ctx, { coins: HERONS });
      const kept = await taken(ctx, 'playerA', await ask(ctx, stays, ATTIC));
      await leaveWithout(ctx, stays, stays.h.wren, stays.hut);
      await clockTo(ctx, stays, dawn(1));
      expect([await questions(ctx, 'gm', stays), await standing(ctx, stays, kept)], `one who stays pays as before (${ctx.side})`).toEqual([[], [{ heron: 97 }, 1, null, null]]);
      expect((await ctx.stored('town_leavings', { campaign_id: stays.h.campaign.id })).length, ctx.side).toBe(0);
    },
  },
  {
    says: 'a question that nobody answered is still open when they are in the town again: from then on each dawn takes the price of the day, the question counts only the nights not paid, a second start does not ask twice, and the nights kept follow those that are paid',
    mirrors: last('private.dawn_lodging, private.leaving_terms, public.answer_town_leaving'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HERONS });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await allLeave(ctx, m);
      const { id } = await theQuestion(ctx, m);
      await clockTo(ctx, m, dusk(1));
      await comeBack(ctx, m);
      await clockTo(ctx, m, dusk(2));
      expect([(await standing(ctx, m, room)).slice(0, 3), await nightsOf(ctx, m), await asked(ctx, 'playerA', m)], ctx.side).toEqual([
        [{ heron: 97 }, 1, null], [[dawn(2), 'Wren', 'paid', { heron: 3 }]], [[ATTIC, 'byDay', { heron: 3 }, 1]],
      ]);
      await allLeave(ctx, m);
      expect((await questions(ctx, 'gm', m)).map((q) => q.id), ctx.side).toEqual([id]);
      // The first night away and two more: the paid one between them is not paid again, and is not one of the three.
      await answered(ctx, 'playerA', m, 3);
      await clockTo(ctx, m, dawn(3));
      expect((await standing(ctx, m, room)).slice(0, 3), ctx.side).toEqual([{ heron: 88 }, 1, null]);
      await clockTo(ctx, m, dawn(4));
      expect((await standing(ctx, m, room)).slice(0, 3), ctx.side).toEqual([{ heron: 88 }, 2, 'over']);
    },
  },
  {
    says: 'back in the town with the question open and too few coins: the night is due at dawn, and the room is lost at dusk, as for one who never left; the question is over with it',
    mirrors: last('private.dawn_lodging'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 2 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await allLeave(ctx, m);
      const question = await theQuestion(ctx, m);
      await clockTo(ctx, m, dusk(1));
      expect((await standing(ctx, m, room))[2], `while away (${ctx.side})`).toBeNull();
      await comeBack(ctx, m);
      await clockTo(ctx, m, dawn(2));
      expect([await standing(ctx, m, room), await asked(ctx, 'playerA', m)], `the dawn (${ctx.side})`).toEqual([[{ heron: 2 }, 1, null, null], [[ATTIC, 'byDay', { heron: 3 }, 1]]]);
      await clockTo(ctx, m, dusk(2));
      expect([await standing(ctx, m, room), await questions(ctx, 'gm', m)], `the dusk (${ctx.side})`).toEqual([[{ heron: 2 }, 1, 'unpaid', dusk(2)], []]);
      expect(await answer(ctx, 'playerA', question, 0, m.h.wren), ctx.side).toMatchObject({ bought: false, message: 'That room is over. You paid nothing.' });
    },
  },
  {
    says: 'the GM sets the time back to before the answer, over a night that was paid after the return: its price comes back, and the nights kept are still as many as were paid for, not one more',
    mirrors: last('private.room_left'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HERONS });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await allLeave(ctx, m);
      await clockTo(ctx, m, dusk(1));
      await comeBack(ctx, m);
      await clockTo(ctx, m, dusk(2));
      // The night of dawn(2) was paid; the three kept are the one away and the two to come.
      await answered(ctx, 'playerA', m, 3);
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 88 });
      await clockTo(ctx, m, dusk(1));
      expect(await coinsOf(ctx, m.h.wren), `the time set back (${ctx.side})`).toEqual({ heron: 91 });
      await clockTo(ctx, m, dusk(2));
      expect((await standing(ctx, m, room)).slice(0, 3), `the second night (${ctx.side})`).toEqual([{ heron: 91 }, 1, null]);
      await clockTo(ctx, m, dawn(3));
      expect(await standing(ctx, m, room), `the third (${ctx.side})`).toEqual([{ heron: 91 }, 2, 'over', dawn(3)]);
    },
  },
  {
    says: 'answered after the return: to give the room up costs nothing for the nights away; to keep it pays for those that have no price yet and those to come; and that answer can not be undone once a night of it was slept, until the time is set back',
    mirrors: last('private.leaving_terms, public.answer_town_leaving, private.town_leaving_slept'),
    async run(ctx) {
      for (const keep of [0, 3]) {
        const m = await atNoon(ctx, { coins: HERONS });
        const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
        await allLeave(ctx, m);
        await clockTo(ctx, m, dusk(1));
        await comeBack(ctx, m);
        await clockTo(ctx, m, dusk(2));
        const id = await answered(ctx, 'playerA', m, keep);
        if (keep === 0) {
          expect((await standing(ctx, m, room)).slice(0, 3), ctx.side).toEqual([{ heron: 97 }, 1, 'left']);
          continue;
        }
        expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 88 });
        await clockTo(ctx, m, dawn(3));
        expect([await standing(ctx, m, room), (await nightsOf(ctx, m)).at(-1)], `a night of it (${ctx.side})`).toEqual([[{ heron: 88 }, 2, null, null], [dawn(3), 'Wren', 'counted', null]]);
        for (const who of ['playerA', 'gm'] as const) expect(await undoAnswer(ctx, who, m, id), `${who} (${ctx.side})`).toBe("That's changed since. Undo the later change first.");
        expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 88 });
        await clockTo(ctx, m, dusk(2));
        expect([await undoAnswer(ctx, 'playerA', m, id), await standing(ctx, m, room), await asked(ctx, 'playerA', m)], `the time set back (${ctx.side})`).toEqual([null, [{ heron: 97 }, 1, null, null], [[ATTIC, 'byDay', { heron: 3 }, 1]]]);
      }
    },
  },
  {
    says: 'a shared room: only its payer is asked; one who shares it and goes just leaves it; one who shares it and stays keeps the bed until the payer gives the room up',
    mirrors: mirrors('private.leave_towns, private.end_share_of'),
    async run(ctx) {
      for (const goes of ['both', 'payer', 'sharer'] as const) {
        const m = await atNoon(ctx, { coins: HERONS });
        const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
        await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
        if (goes === 'both') await allLeave(ctx, m);
        else await leaveWith(ctx, m, [goes === 'payer' ? m.h.wren : m.h.ash], m.hut);
        const of = `${goes} (${ctx.side})`;
        expect([(await asked(ctx, 'playerA', m)).length, await asked(ctx, 'playerB', m), await sharing(ctx, room), (await standing(ctx, m, room))[2]], of).toEqual([goes === 'sharer' ? 0 : 1, [], goes === 'payer' ? 1 : 0, null]);
        // What ends at the start is private; the start itself is everybody's news who goes.
        const [start] = (await ctx.stored('events', { campaign_id: m.h.campaign.id, type: 'expedition.start', target_table: 'expeditions' })).sort((a, b) => Number(b.seq) - Number(a.seq));
        const reads = (who: 'playerA' | 'playerB') => ctx.read(who, async (db) => (await db.from('events').select('*').eq('id', String(start!.id))).data!.length);
        if (goes === 'both') expect([await reads('playerA'), await reads('playerB')], of).toEqual([1, 1]);
        if (goes !== 'payer') continue;
        await clockTo(ctx, m, dusk(1));
        expect(await standing(ctx, m, room), of).toEqual([HERONS, 0, null, null]);
        await answered(ctx, 'playerA', m, 0);
        expect((await standing(ctx, m, room))[2], of).toBe('left');
      }
    },
  },
  {
    says: 'a room that is free because of the way of living is kept, or paid afterwards, for nothing; one above that way has its price',
    mirrors: mirrors('private.leaving_terms, private.nights_owed'),
    async run(ctx) {
      for (const [name, pay, price] of [[ATTIC, 'byDay', { heron: 0 }], [SILK, 'byDay', { heron: 5 }], [ATTIC, 'afterwards', { heron: 0 }]] as const) {
        const m = await atHome(ctx);
        await lives(ctx, m, COMMON);
        const room = await taken(ctx, 'playerA', await ask(ctx, m, name), { pay });
        if (pay === 'afterwards') await clockTo(ctx, m, dawn(1));
        const before = await coinsOf(ctx, m.h.wren);
        await allLeave(ctx, m);
        expect(await asked(ctx, 'playerA', m), ctx.side).toEqual([[name, pay, price, 0]]);
        await answered(ctx, 'playerA', m, pay === 'byDay' ? 2 : 0);
        expect([await coinsOf(ctx, m.h.wren), (await standing(ctx, m, room))[2]], ctx.side).toEqual([{ heron: before.heron! - 2 * price.heron }, pay === 'byDay' ? null : 'left']);
      }
    },
  },
  {
    says: 'a rest ends as they leave, with no word to the others; a room that is changed for another with nights not paid is asked about as well',
    mirrors: mirrors('private.leave_towns, private.end_town_rests'),
    async run(ctx) {
      const m = await atBed(ctx);
      const id = await rests(ctx, m, 'day');
      await allLeave(ctx, m);
      expect((await standingOf(ctx, id))[1], ctx.side).toBe('left');
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes(ATTIC))[0], ctx.side).toBe(`${WREN} left the town and rests no longer. A room waits for an answer: The attic.`);

      const two = await atNoon(ctx, { coins: HERONS });
      await taken(ctx, 'playerA', await ask(ctx, two, ATTIC), { pay: 'afterwards' });
      await clockTo(ctx, two, dawn(1));
      await taken(ctx, 'playerA', await ask(ctx, two, 'Reed bed'));
      await allLeave(ctx, two);
      expect((await asked(ctx, 'playerA', two)).map((q) => (q as unknown[]).slice(0, 2)).sort(), ctx.side).toEqual([['Reed bed', 'byDay'], [ATTIC, 'afterwards']]);
      expect((await roomsOf(ctx, two.h.wren)).length, ctx.side).toBe(2);
    },
  },
  {
    says: "another player answers nothing for a character who is not theirs, and an answer that is not a question's id gives nothing",
    mirrors: mirrors('public.answer_town_leaving'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HERONS });
      await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await allLeave(ctx, m);
      const question = await theQuestion(ctx, m);
      const send = { questionId: question.id, nights: 0, price: question.price };
      for (const guest of [m.h.wren, m.h.ash]) await expect(ctx.as('playerB', answerLeaving, { guest: { ...buyerOf(guest), ownerUserId: m.h.ash.ownerId }, ...send }), ctx.side).rejects.toThrow("You don't have permission to do that.");
      await expect(ctx.as('playerA', answerLeaving, { guest: buyerOf(m.h.wren), ...send, questionId: m.h.wren.id }), ctx.side).rejects.toThrow("You don't have permission to do that.");
      expect((await questions(ctx, 'playerA', m)).length, ctx.side).toBe(1);
    },
  },
];
