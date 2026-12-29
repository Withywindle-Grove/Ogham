// The way back of how a character lives (#2275; docs/specs/town.md, TWN12, L8): the Undo of a pick and of a day paid late, and
// the clock that goes back over a dawn, by its Undo or by "Set the time": each later day of living goes back with the rooms
// of its dawn, and passing the dawn again takes it again, never twice. The world: living.ts. Every name is invented.
import { expect } from 'vitest';
import { addCoin, spendCoin } from '../../modules/inventory/purse.ts';
import { carrierOf } from './buying.ts';
import { clockTo, dawn, dusk, HOUR, nightsOf, NOON, standing, undoClock } from './dawns.ts';
import { ask, taken } from './inns.ts';
import { atHome, ATTIC, COMMON, daysDue, daysOf, FANCY, heronsOf, lives, livingPaid, POOR, SILK, undoDay, undoPick, waysFor } from './living.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2275 (…_town_2275_lifestyle.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2275-lifestyle.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";

export const scenarios: Scenario[] = [
  {
    says: 'a step of three days takes the way and the better room at each dawn; one Undo, and "Set the time" to before the first dawn, put every coin and night back, and the same step takes the same again',
    mirrors: mirrors('private.take_back_lifestyle_days'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { crown: 1, heron: 9 } });
      await lives(ctx, m, COMMON);
      const silk = await taken(ctx, 'playerA', await ask(ctx, m, SILK));
      const before = await standing(ctx, m, silk);
      // 10 and 9 herons, less 7 a day: the third dawn's room is due.
      const after = [{ heron: 3 }, 3, null, null];
      for (const back of ['undo', 'set', 'undo'] as const) {
        await clockTo(ctx, m, dawn(3) + HOUR);
        expect([await standing(ctx, m, silk), (await daysOf(ctx, m)).length], `${back} (${ctx.side})`).toEqual([after, 3]);
        expect((await nightsOf(ctx, m)).map((n) => (n as unknown[])[2]), `${back} (${ctx.side})`).toEqual(['paid', 'paid', 'due']);
        if (back === 'undo') expect(await undoClock(ctx, m), ctx.side).toBeNull();
        else await clockTo(ctx, m, NOON + HOUR);
        expect([await standing(ctx, m, silk), await daysOf(ctx, m), await nightsOf(ctx, m)], `${back} (${ctx.side})`).toEqual([before, [], []]);
      }
      // "Set the time" back to between two dawns takes back the later ones alone, also when the coins changed since; its own Undo
      // goes forward again.
      await clockTo(ctx, m, dawn(2));
      expect(await standing(ctx, m, silk), ctx.side).toEqual([{ heron: 5 }, 2, null, null]);
      await ctx.as('playerA', spendCoin, { from: carrierOf(m.h.wren), coins: { heron: 1 } });
      await clockTo(ctx, m, dawn(1) + HOUR);
      expect([await standing(ctx, m, silk), (await daysOf(ctx, m)).length], ctx.side).toEqual([[{ heron: 11 }, 1, null, null], 1]);
      expect(await undoClock(ctx, m, 'time.set'), ctx.side).toBeNull();
      expect([await standing(ctx, m, silk), (await daysOf(ctx, m)).length], ctx.side).toEqual([[{ heron: 4 }, 2, null, null], 2]);
    },
  },
  {
    says: 'the way back over a dusk opens the room that was lost with an unpaid day, and the day is due again',
    mirrors: mirrors('private.take_back_lifestyle_days, private.dawn_lodging'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 1 } });
      await lives(ctx, m, COMMON);
      const attic = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await clockTo(ctx, m, dawn(1));
      await clockTo(ctx, m, dusk(2));
      expect((await standing(ctx, m, attic))[2], ctx.side).toBe('unpaid');
      expect(await undoClock(ctx, m), ctx.side).toBeNull();
      expect([(await standing(ctx, m, attic)).slice(1), (await daysDue(ctx, 'playerA', m)).map((d) => d.room)], ctx.side).toEqual([[1, null, null], [ATTIC]]);
    },
  },
  {
    says: "the Undo of a pick opens the one before it, for the player and the GM, and is refused after a later pick; days already taken stay",
    mirrors: mirrors('private.lifestyle_pick_rules, public.undoable_makings'),
    async run(ctx) {
      const m = await atHome(ctx);
      const first = await lives(ctx, m, COMMON);
      await clockTo(ctx, m, dawn(1));
      const second = await lives(ctx, m, FANCY);
      const mine = async () => (await waysFor(ctx, 'playerA', m))!.mine;
      expect(await undoPick(ctx, 'playerA', m, first), `a later pick (${ctx.side})`).toBe(CHANGED);
      expect(await undoPick(ctx, 'playerB', m, second), ctx.side).not.toBeNull();
      expect([await undoPick(ctx, 'playerA', m, second), await mine()], ctx.side).toEqual([null, COMMON]);
      const third = await lives(ctx, m, POOR);
      expect([await undoPick(ctx, 'gm', m, third), await mine()], ctx.side).toEqual([null, COMMON]);
      expect([await undoPick(ctx, 'playerA', m, first), await mine()], ctx.side).toEqual([null, null]);
      expect([await heronsOf(ctx, m), (await daysOf(ctx, m)).length], ctx.side).toEqual([98, 1]);
      await clockTo(ctx, m, dawn(2));
      expect(await heronsOf(ctx, m), `no pick (${ctx.side})`).toBe(98);
    },
  },
  {
    says: 'the Undo of a day paid late opens it again before its dusk and is refused after it; the Undo of the clock is refused whole while the day was paid late, or the purse changed, since',
    mirrors: mirrors('private.lifestyle_day_rules, private.take_back_lifestyle_days'),
    async run(ctx) {
      const m = await atHome(ctx, { coins: { heron: 1 } });
      await lives(ctx, m, COMMON);
      await clockTo(ctx, m, dawn(1));
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 9 } });
      for (const who of ['playerA', 'gm'] as const) {
        const day = await livingPaid(ctx, who, m, { heron: 2 });
        expect(await undoClock(ctx, m), `${who} (${ctx.side})`).toBe(CHANGED);
        expect(await undoDay(ctx, who, m, day), `${who} (${ctx.side})`).toBeNull();
        expect([await heronsOf(ctx, m), (await daysDue(ctx, 'playerA', m)).length], `${who} (${ctx.side})`).toEqual([10, 1]);
      }
      const day = await livingPaid(ctx, 'playerA', m, { heron: 2 });
      await clockTo(ctx, m, dusk(1));
      for (const who of ['playerA', 'gm'] as const) expect(await undoDay(ctx, who, m, day), `${who} (${ctx.side})`).toBe(CHANGED);
      await clockTo(ctx, m, dawn(2));
      expect(await heronsOf(ctx, m), ctx.side).toBe(6);
      await ctx.as('playerA', spendCoin, { from: carrierOf(m.h.wren), coins: { heron: 1 } });
      expect([await undoClock(ctx, m), await heronsOf(ctx, m), (await daysOf(ctx, m)).length], ctx.side).toEqual([CHANGED, 5, 2]);
      // "Set the time" asks nothing: the day paid late goes back with its coins too.
      await clockTo(ctx, m, NOON);
      expect([await heronsOf(ctx, m), await daysOf(ctx, m)], ctx.side).toEqual([9, []]);
    },
  },
];
