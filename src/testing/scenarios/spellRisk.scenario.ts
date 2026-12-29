// A caster's spells that may fail after a bad night or a watch (#2426; docs/specs/big-test-repairs.md, BT11). Why they may
// fail is kept for that character until its next good night with no watch, and is that player's and the GM's alone: no
// other player reads the row, a line of it or a word of it. One Undo of the night puts back what was there. The words are
// the pack's and are not here; the rest of a night is groupNights.scenario.ts's.
import { expect } from 'vitest';
import { loadSpellRisk, type NightResult } from '../../modules/expedition/groupNights.ts';
import { endExpedition, loadScene } from '../../modules/expedition/play.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { atTheTable, lieDown, morning, readClock, undoFromLog, undoFromToast } from './groupNights.scenario.ts';

const MIGRATION = 'supabase/migrations/20270102000370_scene_2426_spell_risk.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

type Table = Awaited<ReturnType<typeof atTheTable>>;
const slept = (c: CharacterHandle, well: boolean, spellRisk?: NightResult['spellRisk']): NightResult => ({ characterId: c.id, well, ...(spellRisk ? { spellRisk } : {}) });
const sleep = async (ctx: ScenarioContext, t: Table, ...results: NightResult[]) => {
  const night = await lieDown(ctx, t);
  await morning(ctx, t, night, results);
  return night;
};
const riskOf = (ctx: ScenarioContext, who: Who, c: CharacterHandle) => ctx.read(who, (db) => loadSpellRisk(db, c.id));
/** The row past the access rules: why, and whether it names an expedition. */
const kept = async (ctx: ScenarioContext, c: CharacterHandle) => (await ctx.stored('spell_risks', { actor_id: c.id })).map((r) => [r.reason, r.expedition_id !== null]);

export const scenarios: Scenario[] = [
  {
    says: "a watch in a good night puts a caster's spells at risk until the next good night with no watch, and only that player and the GM read it, in the row or in the log",
    mirrors: mirrors('public.end_night, private.set_spell_risk and the policy of public.spell_risks'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await sleep(ctx, t, slept(t.ash, true, 'watch'), slept(t.wren, true));
      for (const who of ['gm', 'playerB'] as const) expect(await riskOf(ctx, who, t.ash), `${who} (${ctx.side})`).toBe('watch');
      expect(await riskOf(ctx, 'playerA', t.ash), `another player (${ctx.side})`).toBeNull();
      const rows = (who: Who) => ctx.read(who, async (db) => (await db.from('spell_risks').select('*').eq('campaign_id', t.campaign.id)).data ?? []);
      expect([(await rows('gm')).length, (await rows('playerB')).length, (await rows('playerA')).length], ctx.side).toEqual([1, 1, 0]);
      const told = async (who: Who) => readText(await ctx.read(who, async (db) => (await db.from('events').select('*').eq('campaign_id', t.campaign.id)).data ?? []));
      expect(await told('playerB'), `its own player (${ctx.side})`).toContain('watch');
      for (const mark of ['spell_risks', 'watch', 'badRest', 'spellRisk']) expect(await told('playerA'), `${mark} (${ctx.side})`).not.toContain(mark);

      // One who slept well with no watch never had a row.
      expect(await kept(ctx, t.wren), ctx.side).toEqual([]);
      await sleep(ctx, t, slept(t.ash, true));
      expect([await riskOf(ctx, 'playerB', t.ash), await kept(ctx, t.ash)], `the next good night (${ctx.side})`).toEqual([null, [[null, false]]]);
    },
  },
  {
    says: 'one Undo of a night, by each door, puts back why the spells might fail before it: another reason, or none',
    mirrors: mirrors('public.end_night and private.set_spell_risk (undone by its night.slept line)'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const first = await sleep(ctx, t, slept(t.ash, false, 'badRest'));
      expect(await riskOf(ctx, 'playerB', t.ash), ctx.side).toBe('badRest');
      await undoFromToast(ctx, t, first);
      expect(await riskOf(ctx, 'playerB', t.ash), `none before (${ctx.side})`).toBeNull();
      await morning(ctx, t, first, [slept(t.ash, false, 'badRest')]);
      const doors = [(night: Awaited<ReturnType<typeof lieDown>>) => undoFromToast(ctx, t, night), () => undoFromLog(ctx, 'gm', t)];
      const night = await lieDown(ctx, t);
      for (const undo of doors) {
        for (const [result, after] of [[slept(t.ash, true, 'watch'), 'watch'], [slept(t.ash, true), null]] as const) {
          await morning(ctx, t, night, [result]);
          expect(await riskOf(ctx, 'playerB', t.ash), ctx.side).toBe(after);
          await undo(night);
          expect(await riskOf(ctx, 'playerB', t.ash), `put back (${ctx.side})`).toBe('badRest');
        }
      }
    },
  },
  {
    says: 'a bad night that the setting gives no risk for leaves the risk as it was, a night the character is not in too, and the end of the expedition ends it',
    mirrors: mirrors('public.end_night and the policy of public.spell_risks'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await sleep(ctx, t, slept(t.ash, true, 'watch'));
      await sleep(ctx, t, slept(t.ash, false));
      await sleep(ctx, t, slept(t.wren, true));
      expect(await riskOf(ctx, 'playerB', t.ash), ctx.side).toBe('watch');
      const { expedition } = (await ctx.read('gm', (db) => loadScene(db, t.campaign.id)))!;
      await ctx.as('gm', endExpedition, { campaignId: t.campaign.id, expedition: expedition! });
      for (const who of ['gm', 'playerB'] as const) expect(await riskOf(ctx, who, t.ash), `the expedition is over (${ctx.side})`).toBeNull();
    },
  },
  {
    says: 'a night is refused whole for a reason it does not know, and for a bad night of one who slept well; no one writes the risk by hand',
    mirrors: mirrors('private.night_result_ok and the grants of public.spell_risks'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const night = await lieDown(ctx, t);
      const clock = await readClock(ctx, t);
      const send = (part: Record<string, unknown>) =>
        ctx.read('gm', async (db) => (await db.rpc('end_night', { campaign: t.campaign.id, night: night.id, seen_version: clock.version, results: [{ actor: t.ash.id, ...part }] as never })).error?.message);
      for (const part of [{ well: true, spellRisk: 'badRest' }, { well: false, spellRisk: 'rain' }, { well: true, spellRisk: null }, { well: true, spellRisk: true }]) {
        expect(await send(part), `${JSON.stringify(part)} (${ctx.side})`).toBe("That night can't be read.");
      }
      expect(await kept(ctx, t.ash), ctx.side).toEqual([]);
      for (const who of ['gm', 'playerB'] as const) {
        const written = await ctx.read(who, async (db) => (await db.from('spell_risks').update({ reason: null } as never).eq('actor_id', t.ash.id)).error);
        expect(written, `${who} (${ctx.side})`).not.toBeNull();
      }
    },
  },
];
