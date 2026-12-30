// The way back of a healing in a town (#2274; docs/specs/town.md, TWN11, L8): its Undo, and the clock that goes back over the
// dawn, by its Undo or by "Set the time". The world: wakings.ts. Every name is invented.
import { expect } from 'vitest';
import { clockTo, dawn, NOON, undoClock } from './dawns.ts';
import { HUSH, healed, hpOf, hurt, LAMP, prepared, spellsOf, undoWaking, waits, woken } from './wakings.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2274 (…_town_2274_heal.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2274-heal.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const night = (n: number) => ['night', dawn(n), 1];

export const scenarios: Scenario[] = [
  {
    says: 'the Undo of a healing puts the hit points and the night back, once, for the player and for the GM; it can be healed again',
    mirrors: mirrors('private.town_rest_gain_rules, private.town_heals'),
    async run(ctx) {
      for (const [who, hp] of [['playerA', 2], ['gm', 5]] as const) {
        const m = await woken(ctx, hp);
        const id = await healed(ctx, m, null, who);
        expect(await undoWaking(ctx, 'playerB', m, id), ctx.side).not.toBeNull();
        // From 5 the healing went to the maximum; one that was undone is not counted.
        expect([await undoWaking(ctx, who, m, id), await waits(ctx, m)], `${who} (${ctx.side})`).toEqual([null, [hp, [night(1)], true]]);
        expect(await undoWaking(ctx, who, m, id), ctx.side).toBe('That was already undone.');
        await healed(ctx, m);
        expect(await hpOf(ctx, m), ctx.side).toBe(hp + 1);
      }
    },
  },
  {
    says: 'the Undo is refused when the hit points changed since',
    mirrors: mirrors('private.undo_body (as built)'),
    async run(ctx) {
      const m = await woken(ctx, 2);
      const id = await healed(ctx, m);
      await hurt(ctx, m, 1);
      expect([await undoWaking(ctx, 'playerA', m, id), await waits(ctx, m)], ctx.side).toEqual([CHANGED, [1, [], true]]);
    },
  },
  {
    says: 'a dawn that goes back takes a night that was not used with it, by Undo and by "Set the time"; the same dawn gives it again, once',
    mirrors: mirrors('private.take_back_town_rests'),
    async run(ctx) {
      const m = await woken(ctx, 2);
      expect([await undoClock(ctx, m), await waits(ctx, m)], ctx.side).toEqual([null, null]);
      await clockTo(ctx, m, dawn(1));
      expect(await waits(ctx, m), ctx.side).toEqual([2, [night(1)], true]);
      await clockTo(ctx, m, NOON);
      expect(await waits(ctx, m), ctx.side).toBeNull();
    },
  },
  {
    says: 'after a healing, or a preparation, the Undo of the clock is refused; "Set the time" goes through and leaves the hit points and the spells, whose own Undo is then refused',
    mirrors: mirrors('private.take_back_town_rests, private.town_rest_gain_rules'),
    async run(ctx) {
      const m = await woken(ctx, 2);
      const id = await healed(ctx, m);
      expect([await undoClock(ctx, m), await hpOf(ctx, m)], ctx.side).toEqual([CHANGED, 3]);
      await clockTo(ctx, m, NOON);
      expect([await hpOf(ctx, m), await waits(ctx, m), await undoWaking(ctx, 'playerA', m, id)], ctx.side).toEqual([3, null, CHANGED]);

      const spells = await woken(ctx, 6);
      const night1 = await prepared(ctx, spells, [LAMP, HUSH]);
      expect(await undoClock(ctx, spells), ctx.side).toBe(CHANGED);
      await clockTo(ctx, spells, NOON);
      expect([await spellsOf(ctx, spells), await undoWaking(ctx, 'playerA', spells, night1, 'town.prepareSpells')], ctx.side).toEqual([[[LAMP, HUSH], null, {}, true], CHANGED]);
      // The rest is open again, so the next dawn is a new night, with a preparation of its own.
      await clockTo(ctx, spells, dawn(1));
      expect(await waits(ctx, spells), ctx.side).toEqual([6, [], true]);
    },
  },
];
