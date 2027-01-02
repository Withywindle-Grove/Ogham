// Prepare spells after a night in a town (#2274; docs/specs/town.md, TWN11; twn-51): who can, once after each night or several,
// what becomes ready, and the way back. The clock's way back is in townHealUndo.scenario.ts. The world: wakings.ts.
import { expect } from 'vitest';
import { castSpell, chooseSpells, setSpells } from '../../modules/characters/magicState.ts';
import { prepareInTown } from '../../modules/requests/townHeal.ts';
import { buyerOf, sentences } from './buying.ts';
import { clockTo, dawn } from './dawns.ts';
import type { Inns } from './inns.ts';
import { atBed, rests } from './rests.ts';
import { HUSH, healed, hurt, LAMP, prepared, prepares, spellsOf, undoWaking, waits, wakingOf, woken } from './wakings.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2274 (…_town_2274_heal.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2274-heal.test.ts' });
const later = (m: Inns) => ({ done: false, message: `${m.h.wren.name} can prepare spells after the next night. Nothing changed.` });
const TYPE = 'town.prepareSpells';
const casts = (ctx: ScenarioContext, m: Inns) => ctx.as('playerA', castSpell, { character: buyerOf(m.h.wren), spell: LAMP.spell, level: 1 });

export const scenarios: Scenario[] = [
  {
    says: 'a night alone changes no spell; Prepare makes the choice ready with no casts, once, for the player or the GM, and the log says so',
    mirrors: mirrors('public.prepare_in_town'),
    async run(ctx) {
      for (const who of ['playerA', 'gm'] as const) {
        const m = await atBed(ctx);
        await ctx.as('gm', setSpells, { character: buyerOf(m.h.wren), ready: [LAMP, LAMP] });
        await casts(ctx, m);
        const before = await spellsOf(ctx, m);
        expect(await prepares(ctx, m, [HUSH]), `no night yet (${ctx.side})`).toEqual(later(m));
        await rests(ctx, m, 'sleep');
        await clockTo(ctx, m, dawn(1));
        expect([await spellsOf(ctx, m), await waits(ctx, m)], ctx.side).toEqual([before, [6, [], true]]);
        await prepared(ctx, m, [HUSH, LAMP], { who });
        expect([await spellsOf(ctx, m), await waits(ctx, m), await prepares(ctx, m, [HUSH])], ctx.side).toEqual([[[HUSH, LAMP], null, {}, true], null, later(m)]);
        expect((await sentences(ctx, 'gm', m))[0], ctx.side).toContain(`${who === 'gm' ? 'You' : ''} prepared the spells of ${m.h.wren.name} after a night in the town.`);
      }
    },
  },
  {
    says: 'several nights are one preparation; one who chose before, or who changes nothing, gets the list as it stands; healing and preparing do not use each other up',
    mirrors: mirrors('public.prepare_in_town'),
    async run(ctx) {
      const m = await atBed(ctx);
      await hurt(ctx, m, 1);
      await ctx.as('gm', setSpells, { character: buyerOf(m.h.wren), ready: [LAMP] });
      await ctx.as('playerA', chooseSpells, { character: buyerOf(m.h.wren), chosen: [HUSH], slots: [2] });
      for (const n of [1, 2]) {
        await rests(ctx, m, 'sleep');
        await clockTo(ctx, m, dawn(n));
      }
      await prepared(ctx, m, null);
      expect([await spellsOf(ctx, m), (await wakingOf(ctx, m))!.heals.length, await prepares(ctx, m, null)], ctx.side).toEqual([[[HUSH], null, {}, true], 2, later(m)]);
      await healed(ctx, m);
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(3));
      await healed(ctx, m);
      expect(await waits(ctx, m), ctx.side).toEqual([4, [], true]);
      await prepared(ctx, m, null);
      expect([await spellsOf(ctx, m), await waits(ctx, m)], ctx.side).toEqual([[[HUSH], null, {}, true], null]);
    },
  },
  {
    says: 'a choice is checked as before a rest on an expedition; a spell of a lost book is not studied, and the choice that names it is kept',
    mirrors: mirrors('public.prepare_in_town, private.night_spells_ok'),
    async run(ctx) {
      const m = await woken(ctx, 6);
      await expect(prepares(ctx, m, [LAMP, HUSH, HUSH]), ctx.side).rejects.toThrow('Level 1 has 2 slots; take one off first.');
      await expect(prepares(ctx, m, [{ spell: ' ', level: 1 }]), ctx.side).rejects.toThrow('One of those spells is missing its name or level.');
      expect(await spellsOf(ctx, m), ctx.side).toBeNull();
      await prepared(ctx, m, [LAMP, HUSH], { limits: { lost: (spell) => spell === HUSH.spell } });
      expect(await spellsOf(ctx, m), ctx.side).toEqual([[LAMP], [LAMP, HUSH], {}, true]);
    },
  },
  {
    says: 'one with no spells has nothing to prepare, and the night stays open',
    mirrors: mirrors('public.prepare_in_town'),
    async run(ctx) {
      const m = await woken(ctx, 6);
      expect(await prepares(ctx, m, null, { slots: [] }), ctx.side).toEqual({ done: false, message: `${m.h.wren.name} has no spells to prepare. Nothing changed.` });
      expect([await spellsOf(ctx, m), await waits(ctx, m)], ctx.side).toEqual([null, [6, [], true]]);
    },
  },
  {
    says: 'the Undo puts back the old choice, the old casts and the right to prepare; it is refused once a spell was cast since',
    mirrors: mirrors('private.town_rest_gain_rules'),
    async run(ctx) {
      const m = await atBed(ctx);
      await ctx.as('gm', setSpells, { character: buyerOf(m.h.wren), ready: [LAMP, LAMP] });
      await casts(ctx, m);
      await ctx.as('playerA', chooseSpells, { character: buyerOf(m.h.wren), chosen: [LAMP, HUSH], slots: [2] });
      const before = await spellsOf(ctx, m);
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(1));
      const id = await prepared(ctx, m, [LAMP]);
      expect(await undoWaking(ctx, 'playerB', m, id, TYPE), ctx.side).not.toBeNull();
      expect([await undoWaking(ctx, 'playerA', m, id, TYPE), await spellsOf(ctx, m), await waits(ctx, m)], ctx.side).toEqual([null, before, [6, [], true]]);
      const again = await prepared(ctx, m, [LAMP]);
      await casts(ctx, m);
      expect(await undoWaking(ctx, 'playerA', m, again, TYPE), ctx.side).toMatch(/changed since|was cast since/);
      expect(await spellsOf(ctx, m), ctx.side).toEqual([[LAMP], null, { '1:mire-lamp': 1 }, true]);
    },
  },
  {
    says: "nobody but the character's player and the GM prepares them",
    mirrors: mirrors('private.inn_guest'),
    async run(ctx) {
      const m = await woken(ctx, 6);
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, prepareInTown, { guest: buyerOf(m.h.wren), chosen: [LAMP], slots: [1] });
      expect(await spellsOf(ctx, m), ctx.side).toBeNull();
    },
  },
];
