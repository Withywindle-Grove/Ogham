// What a camp's night gives at Next day: spells, uses and why spells may fail, in the request that moves the clock and
// closes the camp. What each one gets is worked out in the app (src/app/campMorning.ts; stepAdvance.test.ts); what "Sleep"
// gives is groupNights.scenario.ts's. Every name is invented.
import { expect } from 'vitest';
import { castSpell, setSpells } from '../../modules/characters/magicState.ts';
import { useAbility } from '../../modules/characters/playState.ts';
import { openCamp } from '../../modules/expedition/campPlay.ts';
import { loadSpellRisk, nightResultsSent, type NightResult } from '../../modules/expedition/groupNights.ts';
import { advanceTime } from '../../modules/expedition/play.ts';
import type { Json } from '../../core/database.types.ts';
import { atTheTable, kept, later, newestWords, readClock, refOf, split, undoFromLog } from './groupNights.scenario.ts';
import { logRead, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'public.apply_camps and private.give_night_results in supabase/migrations/20270102002160_camp_gives_spells_back.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

const DAY = 24 * 3600;
const LAMP = { spell: 'mire-lamp-7q', level: 1 };
const BIRD = 'Bird friend';
type Table = Awaited<ReturnType<typeof atTheTable>>;

/** Ash has cast a spell and used an ability, and group 1 has made camp. */
async function inCamp(ctx: ScenarioContext) {
  const t = await atTheTable(ctx);
  await ctx.as('gm', setSpells, { character: refOf(t.ash), ready: [LAMP], chosen: null });
  await ctx.as('playerB', castSpell, { character: refOf(t.ash), level: LAMP.level, spell: LAMP.spell });
  await ctx.as('playerB', useAbility, { character: refOf(t.ash), ability: BIRD, spent: 1, of: 1 });
  const camp = await ctx.as('gm', openCamp, { target: { campaignId: t.campaign.id, group: 1, mine: false }, day: 0 });
  return { t, camp };
}
const nextDay = async (ctx: ScenarioContext, t: Table, camp: string, results: NightResult[]) =>
  ctx.as('gm', advanceTime, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds: DAY, camps: [camp], gave: nightResultsSent(results) });
const play = async (ctx: ScenarioContext, id: string) => {
  const [row] = await ctx.stored('character_play', { actor_id: id });
  return [row?.spells_cast, row?.uses_spent];
};
const applied = async (ctx: ScenarioContext, t: Table) => (await ctx.stored('camps', { campaign_id: t.campaign.id })).map((c) => c.applied_at !== null);

export const scenarios: Scenario[] = [
  {
    says: "the day after a camp gives spells and uses back in the clock's own request; only that player and the GM read what came back; one Undo takes back the clock, the camp and the spells, and is refused once a spell of the new day is cast",
    mirrors,
    async run(ctx) {
      const { t, camp } = await inCamp(ctx);
      const before = await kept(ctx, t);
      expect(await play(ctx, t.ash.id), ctx.side).toEqual([{ [`1:${LAMP.spell}`]: 1 }, { [BIRD]: 1 }]);
      const results: NightResult[] = [{ characterId: t.ash.id, well: true, spells: { ready: [LAMP] }, uses: [BIRD], spellRisk: 'watch' }, { characterId: t.wren.id, well: true, spells: { ready: [LAMP] } }];
      await nextDay(ctx, t, camp.id, results);
      expect([await play(ctx, t.ash.id), await applied(ctx, t), (await readClock(ctx, t)).seconds], ctx.side).toEqual([[{}, {}], [true], DAY]);
      expect(await ctx.read('playerB', (db) => loadSpellRisk(db, t.ash.id)), ctx.side).toBe('watch');

      // What came back is its player's and the GM's.
      for (const who of ['gm', 'playerB'] as const) expect(await newestWords(ctx, who, t), `${who} (${ctx.side})`).toContain(`${t.ash.name}: spells ready`);
      const own = (await logRead(ctx, 'playerA', t.campaign.id)).events.filter((e) => e.type === 'night.slept').map((e) => e.targetId);
      expect(new Set(own), `another player reads their own alone (${ctx.side})`).toEqual(new Set([t.wren.id]));

      await undoFromLog(ctx, 'gm', t);
      expect([await kept(ctx, t), await applied(ctx, t)], `taken back (${ctx.side})`).toEqual([{ ...before, play: expect.anything() }, [false]]);
      expect(await play(ctx, t.ash.id), `taken back (${ctx.side})`).toEqual([{ [`1:${LAMP.spell}`]: 1 }, { [BIRD]: 1 }]);

      await nextDay(ctx, t, camp.id, results);
      await ctx.as('playerB', castSpell, { character: refOf(t.ash), level: LAMP.level, spell: LAMP.spell });
      const move = (await logRead(ctx, 'gm', t.campaign.id)).events.find((e) => e.type === 'time.advance')!;
      await expect(ctx.undo('gm', { campaignId: t.campaign.id, eventId: move.id }), ctx.side).rejects.toThrow("A spell of the new day is cast already, so the night can't be undone.");
    },
  },
  {
    says: 'a camp gives nothing to one who is not in it, nothing twice, and nothing to whoever sends no results, as the app of before does',
    mirrors,
    async run(ctx) {
      const { t, camp } = await inCamp(ctx);
      const spent = [{ [`1:${LAMP.spell}`]: 1 }, { [BIRD]: 1 }];
      const back: NightResult = { characterId: t.ash.id, well: true, spells: { ready: [LAMP] }, uses: [BIRD] };
      await split(ctx, t);
      await nextDay(ctx, t, camp.id, [back]);
      expect([await play(ctx, t.ash.id), await applied(ctx, t)], `Ash left the group (${ctx.side})`).toEqual([spent, [true]]);

      // The camp is closed already: the same camp gives no second morning.
      await nextDay(ctx, t, camp.id, [{ ...back, characterId: t.wren.id, spells: { ready: [LAMP] } }]);
      expect((await ctx.stored('character_play', { actor_id: t.wren.id }))[0]?.prepared ?? [], ctx.side).toEqual([]);

      const own = await ctx.as('gm', openCamp, { target: { campaignId: t.campaign.id, group: 1, mine: false }, day: 2 });
      const { error } = await ctx.read('gm', async (db) => db.rpc('apply_camps', { campaign: t.campaign.id, camps: [own.id] }));
      expect([error, await applied(ctx, t)], ctx.side).toEqual([null, [true, true]]);
      await later(ctx, t, 60);
    },
  },
  {
    says: "results that can't be read, and those a camp does not give (healing, a condition, what stays on), are refused whole; a player is refused",
    mirrors,
    async run(ctx) {
      const { t, camp } = await inCamp(ctx);
      const one = { actor: t.ash.id, well: true };
      const send = (who: 'gm' | 'playerB', results: Json) => ctx.read(who, async (db) => (await db.rpc('apply_camps', { campaign: t.campaign.id, camps: [camp.id], results })).error?.message);
      const bad: Json[] = [{}, [{ well: true }], [one, one], [{ ...one, heal: 1 }], [{ actor: t.ash.id, well: false, conditions: [{ name: 'Sore-boned' }] }], [{ actor: t.ash.id, well: false, bonusStays: true }]];
      for (const results of bad) expect(await send('gm', results), `${JSON.stringify(results)} (${ctx.side})`).toBe("That night can't be read.");
      expect(await send('playerB', [one]), ctx.side).toBe("You don't have permission to do that.");
      expect(await applied(ctx, t), ctx.side).toEqual([false]);
    },
  },
];
