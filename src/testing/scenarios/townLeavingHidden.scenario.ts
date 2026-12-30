// What nobody else learns of leaving a town with a room (#2272; docs/specs/town.md, L9): that there was a room, a question, a
// sum and an answer are for the character's player and the GM. Another player reads the same word for word as when Wren had
// no room. The world: leavings.ts. Every name is invented.
import { expect } from 'vitest';
import { atNoon, clockTo, dawn, dusk, masked } from './dawns.ts';
import { allOf, ask, type Inns, leaveIt, shareWith, taken, type Way } from './inns.ts';
import { leaveWith } from './inTown.ts';
import { ATTIC } from './living.ts';
import { allLeave, answered, questions, undoAnswer, undoStart } from './leavings.ts';
import { rests } from './rests.ts';
import { leaksIn, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2272 (…_town_2272_leave.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2272-leave.test.ts' });
const SECRET = { id: 'moth-room', name: 'Moth room 7373739', price: { heron: 1 }, per: 'night', innList: 'lodging', sleeps: 2 };
const WORDS = ['town.leave', 'lodging.answerLeaving', 'until_seconds', '7373739'];

/** Each step in two worlds: one where Wren has a room and answers for it, one where Wren has none. `act` is done only in the first. */
type Steps = (m: Inns, act: (run: () => Promise<unknown>) => Promise<void>, both: (run: () => Promise<unknown>) => Promise<void>) => Promise<void>;
async function sameForAsh(ctx: ScenarioContext, way: Way, steps: Steps): Promise<void> {
  const world = async (roomed: boolean) => {
    const m = await atNoon(ctx, { coins: { heron: 100 }, rooms: [SECRET] });
    const reads: string[][] = [];
    const both = async (run: () => Promise<unknown>) => {
      await run();
      reads.push(await masked(ctx, 'playerB', m));
    };
    const act = (run: () => Promise<unknown>) => both(async () => (roomed ? run() : undefined));
    // Taking it is #2269's to hide (townInnHidden.scenario.ts): no read of its own here.
    if (roomed) await taken(ctx, 'playerA', await ask(ctx, m, SECRET.name), way);
    await steps(m, act, both);
    if (roomed) expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), WORDS), ctx.side).toEqual([]);
    return reads;
  };
  const [without, roomed] = [await world(false), await world(true)];
  for (const [at, read] of roomed.entries()) expect(read, `read ${at} (${ctx.side})`).toEqual(without[at]);
}

export const scenarios: Scenario[] = [
  // Each has three or four reads: more would come near a scenario's twenty seconds on the database.
  ...(['byDay', 'afterwards'] as const).flatMap((pay): Scenario[] => [
    {
      says: `another player reads the same word for word whether one who leaves had a room (${pay}) and a rest, whose question stays open until the start is undone, or nothing`,
      mirrors: mirrors('private.leave_towns, private.start_undone, private.log_audience_town_leavings, the access rules of public.town_leavings'),
      run: (ctx) =>
        sameForAsh(ctx, { pay }, async (m, act, both) => {
          await act(() => rests(ctx, m, 'sleep'));
          await both(() => allLeave(ctx, m));
          await both(async () => {
            await clockTo(ctx, m, dusk(1));
            expect(await undoStart(ctx, m), ctx.side).toBeNull();
          });
        }),
    },
    {
      says: `another player reads the same word for word whether one who left a room (${pay}) has an answer, its Undo and another answer, and the start is undone after it, or there was no room`,
      mirrors: mirrors('public.answer_town_leaving, private.start_undone, private.log_audience_town_leavings'),
      run: (ctx) =>
        sameForAsh(ctx, { pay }, async (m, act, both) => {
          let id = '';
          await both(() => allLeave(ctx, m));
          await act(async () => {
            id = await answered(ctx, 'gm', m, 0);
          });
          await act(async () => {
            expect(await undoAnswer(ctx, 'gm', m, id), ctx.side).toBeNull();
            await answered(ctx, 'playerA', m, pay === 'byDay' ? 2 : 0);
          });
          await both(async () => {
            await clockTo(ctx, m, dawn(2));
            expect(await undoStart(ctx, m), ctx.side).toBeNull();
          });
        }),
    },
  ]),
  {
    says: 'another player who stays in the town reads the same word for word whether the one who left had a room, kept it and lost it at its end, or had none',
    mirrors: mirrors('private.leave_towns, private.dawn_lodging'),
    run: (ctx) =>
      sameForAsh(ctx, { pay: 'byDay' }, async (m, act, both) => {
        await both(() => leaveWith(ctx, m, [m.h.wren], m.hut));
        await act(() => answered(ctx, 'playerA', m, 1));
        await both(() => clockTo(ctx, m, dawn(1)));
      }),
  },
  {
    says: 'one who shares the room and leaves learns no question, sum or answer of its payer; the read is for the player and the GM alone',
    mirrors: mirrors('public.town_rooms_left, private.end_share_of'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 100 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
      await allLeave(ctx, m);
      await answered(ctx, 'playerA', m, 3);
      const told = await ctx.read('playerB', async (db) => (await db.from('town_leavings').select('*').eq('campaign_id', m.h.campaign.id)).data);
      // Their own line alone: that they left a bed, with no word on whose room it was.
      expect(told!.map(({ actor_id, room_id }) => ({ actor_id, room_id })), ctx.side).toEqual([{ actor_id: m.h.ash.id, room_id: null }]);
      expect(await questions(ctx, 'playerB', m), ctx.side).toEqual([]);

      const open = await atNoon(ctx, { coins: { heron: 100 } });
      const shared = await taken(ctx, 'playerA', await ask(ctx, open, ATTIC));
      await shareWith(ctx, 'playerA', open.h.wren, shared, [open.h.ash]);
      await leaveIt(ctx, 'playerB', open.h.ash, shared);
      await allLeave(ctx, open);
      expect([(await questions(ctx, 'playerA', open)).length, (await questions(ctx, 'gm', open, 'playerA')).length], ctx.side).toEqual([1, 1]);
      expect([await questions(ctx, 'playerB', open), await questions(ctx, 'playerB', open, 'playerA'), await questions(ctx, 'gm', open, 'playerB'), await questions(ctx, 'outsider', open)], ctx.side).toEqual([[], [], [], []]);
    },
  },
];
