// What harm takes from people, case by case (M14 of the Scene build, #1911; docs/specs/scene-build.md, SB4): the database's
// one step for it (private.harm_people), which a place's rule and a sprung trap (#1796) share, held to the app's own rule
// (splitHpChange). Who reads what, and the rest of a rule's hit, are ruleHits.scenario.ts's. Invented names.
import { expect } from 'vitest';
import { bonusHpNow, shownHp, splitHpChange } from '../../modules/characters/hp.ts';
import { atTheCellar, hit, hitOf, kept, mirrors, refusal } from './ruleHits.scenario.ts';
import type { Scenario } from './scenario.ts';
import type { CharacterHandle } from './sceneBuilder.ts';

export const scenarios: Scenario[] = [
  {
    says: "damage takes the bonus hit points first, then hit points, below 0 too, as the app's own rule does; a bonus whose time has come counts as none, and no current number means full",
    mirrors: mirrors('private.harm_people'),
    async run(ctx) {
      const t = await atTheCellar(ctx);
      // [current, most, bonus, its end on the clock (now is 0), until a rest, damage] then [current, bonus] after.
      const cases: [number | null, number | null, number | null, number | null, boolean, number, number | null, number | null][] = [
        [6, 6, null, null, false, 0, 6, null],
        [6, 6, null, null, false, 4, 2, null],
        [6, 6, null, null, false, 9, -3, null],
        [-2, 6, null, null, false, 1, -3, null],
        [9, 6, null, null, false, 2, 7, null],
        [6, null, null, null, false, 2, 4, null],
        [null, 6, null, null, false, 0, null, null],
        [null, 6, null, null, false, 2, 4, null],
        [6, 6, 5, null, true, 0, 6, 5],
        [6, 6, 5, null, true, 3, 6, 2],
        [6, 6, 5, 600, false, 5, 6, null],
        [6, 6, 5, 600, false, 8, 3, null],
        [6, 6, 5, 0, false, 2, 4, 5],
        [null, 6, 5, null, true, 3, 6, 2],
        [null, 6, 5, null, true, 7, 4, null],
        [null, null, null, null, false, 0, null, null],
      ];
      const people: [CharacterHandle, number][] = [];
      for (const [at, [hp, max, bonus, ends, rest, damage]] of cases.entries()) {
        const source = bonus === null ? null : { name: 'Lamp ward' };
        people.push([await ctx.build.character(t.campaign, { owner: 'gm', name: `Reed ${at}`, hp_current: hp, hp_max: max, bonus_hp: bonus, bonus_hp_source: source, bonus_hp_until_rest: rest, bonus_hp_ends_at: ends }), damage]);
      }
      await hit(ctx, hitOf(t, people));
      for (const [at, [hp, max, bonus, ends, rest, damage, hpAfter, bonusAfter]] of cases.entries()) {
        const says = `case ${at} (${ctx.side})`;
        const [row] = await ctx.stored('actors', { id: people[at]![0].id });
        expect([row!.hp_current, row!.bonus_hp ?? null], says).toEqual([hpAfter, bonusAfter]);
        // None left clears all of it, so a rest or the clock finds nothing to end.
        const left = bonusAfter === null ? [null, false, null] : [{ name: 'Lamp ward' }, rest, ends];
        expect([row!.bonus_hp_source ?? null, row!.bonus_hp_until_rest, row!.bonus_hp_ends_at ?? null], says).toEqual(left);
        if (damage === 0) continue;
        const held = bonusHpNow({ bonus_hp: bonus, bonus_hp_source: null, bonus_hp_until_rest: rest, bonus_hp_ends_at: ends }, 0)?.amount ?? 0;
        const split = splitHpChange({ bonus: held, hp: shownHp(hp, max)!, change: -damage });
        expect([split.hp, held === 0 ? bonus : split.bonus || null], `${says}, the app's rule`).toEqual([hpAfter, bonusAfter]);
      }
      // No number at all to take it from: refused by name, and nobody before them loses anything.
      const before = await kept(ctx, t);
      const blank = people.at(-1)![0];
      expect(await refusal(ctx, hitOf(t, [[t.wren, 2], [blank, 1], [t.ash, 2]])), ctx.side).toBe(`${blank.name} has no hit points written down. Write them down first, or take 0.`);
      expect(await kept(ctx, t), ctx.side).toEqual(before);
    },
  },
];
