// Healing at dawn in a town (#2274; docs/specs/town.md, TWN11; twn-38, twn-63): what waits for the player, what Heal adds, and
// what is refused. The way back is in townHealUndo.scenario.ts, what nobody else learns in townHealHidden.scenario.ts, the
// spells in townPrepare.scenario.ts; two devices at once are in supabase/tests/town-2274-heal.test.ts. The world: wakings.ts.
import { expect } from 'vitest';
import { grantBonusHp } from '../../modules/characters/hp.ts';
import { healInTown, wakingFor } from '../../modules/requests/townHeal.ts';
import { LIVING_OPTION } from '../lifestyleCases.ts';
import { buyerOf, sentences } from './buying.ts';
import { clockTo, dawn } from './dawns.ts';
import { lives, switched } from './living.ts';
import { atBed, endIt, nightOf, rests } from './rests.ts';
import { healed, heals, hpOf, hurt, undoWaking, waits, wakingOf, woken } from './wakings.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2274 (…_town_2274_heal.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2274-heal.test.ts' });
const night = (n: number, heal: unknown = 1) => ['night', dawn(n), heal];
const day = (n: number) => ['day', dawn(n), '1d4'];
const OVER = { done: false, message: "That rest can't heal any more. Nothing changed." };

export const scenarios: Scenario[] = [
  {
    says: 'after a night the player reads what it gives and heals by it once, and the GM can do it for them; the log says so',
    mirrors: mirrors('public.town_waking, public.heal_in_town'),
    async run(ctx) {
      for (const who of ['playerA', 'gm'] as const) {
        const m = await woken(ctx, 2);
        expect(await wakingOf(ctx, m, who), ctx.side).toEqual({ hp: 2, max: 6, heals: [{ id: expect.any(String), what: 'night', at: dawn(1), heal: 1, range: null }], prepare: true });
        const rolls = { [(await wakingOf(ctx, m, who))!.heals[0]!.id]: null };
        await healed(ctx, m, null, who);
        expect([await hpOf(ctx, m), await waits(ctx, m), wakingFor(await wakingOf(ctx, m), false)], ctx.side).toEqual([3, [3, [], true], null]);
        expect(await ctx.as(who, healInTown, { guest: buyerOf(m.h.wren), rolls }), ctx.side).toEqual(OVER);
        expect((await sentences(ctx, 'gm', m))[0], ctx.side).toContain(`${who === 'gm' ? 'You' : ''} healed ${m.h.wren.name} by 1 hit point after a rest in the town.`);
      }
    },
  },
  {
    says: 'the night and the full day both count, in one Heal; a die must be entered and be one the die can give, and a refusal changes nothing',
    mirrors: mirrors('public.heal_in_town, private.dice_range'),
    async run(ctx) {
      const m = await atBed(ctx);
      await hurt(ctx, m, -5);
      await rests(ctx, m, 'day');
      await clockTo(ctx, m, dawn(2));
      expect(await waits(ctx, m), ctx.side).toEqual([-5, [night(1), night(2), day(2)], true]);
      expect((await wakingOf(ctx, m))!.heals.map((h) => h.range), ctx.side).toEqual([null, null, { least: 1, most: 4 }]);
      expect(await heals(ctx, m, null), ctx.side).toEqual({ done: false, message: 'Enter the roll of 1d4 first. Nothing changed.' });
      for (const roll of [0, 5, -1, 2.5]) expect(await heals(ctx, m, roll), `${roll} (${ctx.side})`).toEqual({ done: false, message: '1d4 gives 1 to 4. Nothing changed.' });
      expect(await waits(ctx, m), ctx.side).toEqual([-5, [night(1), night(2), day(2)], true]);
      await healed(ctx, m, 4);
      expect(await waits(ctx, m), ctx.side).toEqual([1, [], true]);
    },
  },
  {
    says: 'a full day that is cut short gives its nights alone',
    mirrors: mirrors('private.town_heals'),
    async run(ctx) {
      const m = await atBed(ctx);
      await hurt(ctx, m, 1);
      const id = await rests(ctx, m, 'day');
      await clockTo(ctx, m, dawn(1));
      await endIt(ctx, 'gm', m, id);
      await clockTo(ctx, m, dawn(3));
      expect(await waits(ctx, m), ctx.side).toEqual([1, [night(1)], true]);
    },
  },
  {
    says: 'three nights slept before the player looks are healed in one tap, and a sum above the maximum stops at it; bonus hit points stay',
    mirrors: mirrors('public.heal_in_town'),
    async run(ctx) {
      for (const [hp, after] of [[1, 4], [4, 6]] as const) {
        const m = await atBed(ctx);
        await hurt(ctx, m, hp);
        await ctx.as('gm', grantBonusHp, { character: { ...buyerOf(m.h.wren), ownerType: 'user', approval: 'approved', archived: false }, amount: 3, source: { name: 'Moth song' }, ends: null });
        for (const n of [1, 2, 3]) {
          await rests(ctx, m, 'sleep');
          await clockTo(ctx, m, dawn(n));
        }
        expect(await waits(ctx, m), ctx.side).toEqual([hp, [night(1), night(2), night(3)], true]);
        await healed(ctx, m);
        expect([await waits(ctx, m), (await ctx.stored('actors', { id: m.h.wren.id }))[0]!.bonus_hp], ctx.side).toEqual([[after, [], true], 3]);
      }
    },
  },
  {
    says: 'a player who tapped before another night passed heals by what they saw, and that night stays open',
    mirrors: mirrors('public.heal_in_town'),
    async run(ctx) {
      const m = await woken(ctx, 1);
      const [seen] = (await wakingOf(ctx, m))!.heals;
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(2));
      expect(await ctx.as('playerA', healInTown, { guest: buyerOf(m.h.wren), rolls: { [seen!.id]: null } }), ctx.side).toEqual({ done: true, gainId: seen!.id });
      expect(await waits(ctx, m), ctx.side).toEqual([2, [night(2)], true]);
    },
  },
  {
    says: 'at full hit points nothing heals, and a night slept at full, or before the character was at full, is no store for a later wound',
    mirrors: mirrors('private.town_heals, public.heal_in_town'),
    async run(ctx) {
      const m = await woken(ctx, 6);
      expect([await waits(ctx, m), wakingFor(await wakingOf(ctx, m), false)], ctx.side).toEqual([[6, [], true], null]);
      const [gain] = await ctx.stored('town_rest_gains', { actor_id: m.h.wren.id });
      const tap = () => ctx.as('playerA', healInTown, { guest: buyerOf(m.h.wren), rolls: { [String(gain!.id)]: null } });
      expect(await tap(), ctx.side).toEqual({ done: false, message: `${m.h.wren.name} has all their hit points. Nothing changed.` });
      await hurt(ctx, m, 3);
      expect([await waits(ctx, m), await tap()], `a later wound (${ctx.side})`).toEqual([[3, [], true], OVER]);
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(2));
      expect(await waits(ctx, m), `the next night (${ctx.side})`).toEqual([3, [night(2)], true]);
      // Healed at the table, and hurt again.
      await hurt(ctx, m, 6);
      await hurt(ctx, m, 2);
      expect(await waits(ctx, m), ctx.side).toEqual([2, [], true]);
    },
  },
  {
    says: 'a character who was hurt or healed at the table, and never at full, keeps what the night gave',
    mirrors: mirrors('private.town_heals'),
    async run(ctx) {
      const m = await woken(ctx, 3);
      await hurt(ctx, m, 1);
      await hurt(ctx, m, 5);
      expect(await waits(ctx, m), ctx.side).toEqual([5, [night(1)], true]);
      await healed(ctx, m);
      await hurt(ctx, m, 2);
      expect(await waits(ctx, m), ctx.side).toEqual([2, [], true]);
    },
  },
  {
    says: 'the pack gives what it gave at the dawn: a way of living picked since changes nothing; a night that heals nothing has no row, and is no tile for one with no spells',
    mirrors: mirrors('public.town_waking'),
    async run(ctx) {
      const m = await atBed(ctx, {
        options: [LIVING_OPTION],
        lifestyles: [{ name: 'Fancy', rate: '–', option: 'fen-living=on', onGoodRest: [{ heal: '1d3' }] }, { name: 'Poor', rate: '–', option: 'fen-living=on', onGoodRest: [] }],
      });
      await hurt(ctx, m, 1);
      await switched(ctx, m, true);
      await lives(ctx, m, 'fancy');
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(1));
      await lives(ctx, m, 'poor');
      expect(await waits(ctx, m), ctx.side).toEqual([1, [night(1, '1d3')], true]);
      const first = await healed(ctx, m, 3);
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(2));
      expect([await waits(ctx, m), wakingFor(await wakingOf(ctx, m), false)], ctx.side).toEqual([[4, [], true], null]);
      expect(await undoWaking(ctx, 'playerA', m, first), ctx.side).toBeNull();

    },
  },
  {
    says: 'words that are no dice take any whole number from 0, as the app cannot say what they give',
    mirrors: mirrors('public.heal_in_town, private.dice_range'),
    async run(ctx) {
      const m = await atBed(ctx, { rules: nightOf('1d4 per level') });
      await hurt(ctx, m, 1);
      expect(await waits(ctx, m), `no night yet (${ctx.side})`).toBeNull();
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(1));
      expect((await wakingOf(ctx, m))!.heals, ctx.side).toMatchObject([{ heal: '1d4 per level', range: null }]);
      expect(await heals(ctx, m, -1), ctx.side).toEqual({ done: false, message: '1d4 per level gives 0 to 9999. Nothing changed.' });
      await healed(ctx, m, 0);
      expect(await waits(ctx, m), `a roll of 0 uses the night (${ctx.side})`).toEqual([1, [], true]);
    },
  },
  {
    says: "nobody but the character's player and the GM reads what waits, or heals",
    mirrors: mirrors('public.town_waking, private.inn_guest'),
    async run(ctx) {
      const m = await woken(ctx, 2);
      for (const who of ['playerB', 'outsider'] as const) {
        expect(await wakingOf(ctx, m, who), `${who} (${ctx.side})`).toBeNull();
        await ctx.refused(who, healInTown, { guest: buyerOf(m.h.wren), rolls: {} });
      }
    },
  },
];
