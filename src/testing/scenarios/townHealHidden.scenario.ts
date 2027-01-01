// What nobody else learns of a waking in a town (#2274; docs/specs/town.md, L9): that a tile waits, that somebody healed or
// prepared, and how much. Another player reads the same word for word as when nobody does. The rows of a character and of its
// spells are open to the party as built, so the hit points are masked here and the spells prepared are those that were ready.
// The world: wakings.ts. Every name is invented.
import { expect } from 'vitest';
import { setSpells } from '../../modules/characters/magicState.ts';
import { buyerOf } from './buying.ts';
import { masked } from './dawns.ts';
import { allOf, type Inns } from './inns.ts';
import { nightOf } from './rests.ts';
import { healed, hurt, LAMP, prepared, undoWaking, woken } from './wakings.ts';
import { leaksIn, logRead, type Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2274 (…_town_2274_heal.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2274-heal.test.ts' });
const WORDS = ['town.heal', 'town.prepareSpells', 'town_rest_gains', '7171717'];
const withoutHp = (parts: string[]) => parts.map((part) => part.replace(/"(hp_current|hpCurrent)":\d+/g, '"$1":0')).sort();

export const scenarios: Scenario[] = [
  {
    says: "another character's player reads the same word for word whether this one heals, prepares spells and has both undone, or leaves the tile",
    mirrors: mirrors('private.log_audience_actors, private.own_room_undone (as built)'),
    async run(ctx) {
      const world = async (acts: boolean) => {
        const m: Inns = await woken(ctx, 2, { rules: nightOf('1d7171717') });
        await ctx.as('gm', setSpells, { character: buyerOf(m.h.wren), ready: [LAMP] });
        const reads: string[][] = [];
        let id = '';
        const steps = [
          async () => undefined,
          async () => (id = await healed(ctx, m, 4)),
          async () => expect(await undoWaking(ctx, 'playerA', m, id), ctx.side).toBeNull(),
          async () => (id = await prepared(ctx, m, [LAMP])),
          async () => expect(await undoWaking(ctx, 'gm', m, id, 'town.prepareSpells'), ctx.side).toBeNull(),
        ];
        for (const step of steps) {
          if (acts) await step();
          reads.push(withoutHp(await masked(ctx, 'playerB', m)));
        }
        if (acts) expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), WORDS), ctx.side).toEqual([]);
        if (acts) expect(leaksIn((await logRead(ctx, 'playerA', m.h.campaign.id)).all, WORDS.slice(0, 2)), `their own (${ctx.side})`).toEqual(WORDS.slice(0, 2));
        return reads;
      };
      const [without, acting] = [await world(false), await world(true)];
      for (const [at, read] of acting.entries()) expect(read, `read ${at} (${ctx.side})`).toEqual(without[at]);
    },
  },
  {
    says: 'a change of hit points at the table, and its Undo, reach the same readers as before',
    mirrors: mirrors('private.log_audience_actors'),
    async run(ctx) {
      const m = await woken(ctx, 2);
      for (const who of ['playerA', 'gm'] as const) await hurt(ctx, m, who === 'gm' ? 4 : 3, { who });
      const [line] = (await ctx.stored('events', { campaign_id: m.h.campaign.id, target_id: m.h.wren.id, type: 'character.setHp' })).sort((a, b) => Number(b.seq) - Number(a.seq));
      await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: String(line!.id) });
      const read = async (who: 'playerA' | 'playerB' | 'gm') => (await logRead(ctx, who, m.h.campaign.id)).events.filter((e) => e.targetId === m.h.wren.id && e.targetTable === 'actors').map((e) => e.type).sort();
      expect([await read('playerB'), await read('playerA')], ctx.side).toEqual([await read('gm'), await read('gm')]);
      expect(await read('playerB'), ctx.side).toEqual(expect.arrayContaining(['character.setHp', 'event.undo']));
    },
  },
];
