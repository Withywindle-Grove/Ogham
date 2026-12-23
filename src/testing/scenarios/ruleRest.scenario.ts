// A condition that a place's rule puts on until a rest (#1954; docs/specs/scene-build.md, SB4, story 17): it ends when
// those people rest, as one put on with + Status does. The rest of a rule's hit is ruleHits.scenario.ts's; a trap's is
// trapState.scenario.ts's. Invented names.
import { expect } from 'vitest';
import { latestChange } from '../../core/undo.ts';
import { endNight, startNight } from '../../modules/expedition/groupNights.ts';
import { loadScene, startExpedition } from '../../modules/expedition/play.ts';
import type { RuleHit } from '../../modules/expedition/ruleHits.ts';
import { addStatus, readCondition } from '../../modules/expedition/statusPlay.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { readText, type Scenario, type Who } from './scenario.ts';
import { ACHE, atTheCellar, CHILLED, hit, hitOf, HUSH, kept, mirrors, newest, SINGED, SOAKED, statusesOf, targetOf, undoEvent } from './ruleHits.scenario.ts';

const MIGRATION = 'supabase/migrations/20261226010112_m14_1954_until_rest.sql';

export const scenarios: Scenario[] = [
  {
    says: 'a condition a rule puts on until a rest ends when those people rest, and one with a timer or with no end does not; until then one Undo, from the toast or the log, takes it off the same',
    mirrors: { ...mirrors('public.hit_by_rule'), rule: `private.condition_to_put_on, private.harm_people and public.hit_by_rule in ${MIGRATION}` },
    async run(ctx) {
      const t = await atTheCellar(ctx);
      const campaignId = t.campaign.id;
      await ctx.as('gm', startExpedition, { campaignId, mode: 'dungeon' });
      const soaked = hitOf(t, [[t.wren, 2], [t.moss, 0]], { condition: { id: SOAKED.id, untilRest: true } });
      const before = await kept(ctx, t);
      const doors: ((done: RuleHit) => Promise<string>)[] = [
        async (done) => String(await ctx.read('gm', (db, user) => latestChange(db, campaignId, 'rule.hit', user.id, { table: 'rule_hits', id: done.id }))),
        async () => (await newest(ctx, 'gm', t)).entry.main.id,
      ];
      for (const [at, door] of doors.entries()) {
        const done = await hit(ctx, soaked);
        expect((await statusesOf(ctx, t.moss)).map((s) => s.name), `door ${at + 1} (${ctx.side})`).toEqual([SOAKED.name]);
        await undoEvent(ctx, t, await door(done));
        expect(await kept(ctx, t), `door ${at + 1} (${ctx.side})`).toEqual(before);
      }

      // The record says it, and the status is the row + Status writes.
      const { id } = await hit(ctx, soaked);
      expect((await ctx.stored('rule_hits', { id }))[0]!.condition, ctx.side).toEqual({ id: SOAKED.id, name: SOAKED.name, untilRest: true });
      await ctx.as('gm', addStatus, { target: { campaignId, characters: [targetOf(t.ash)], secret: false }, status: { name: SOAKED.name, condition: readCondition(SOAKED.id, SOAKED), timer: null, untilRest: true, secret: false } });
      const lasts = async (c: CharacterHandle) => (await statusesOf(ctx, c)).map(({ name, source, secret, ends_at, total_seconds, unit, until_rest }) => ({ name, source, secret, ends_at, total_seconds, unit, until_rest }));
      expect(await lasts(t.wren), ctx.side).toEqual([{ name: SOAKED.name, source: 'condition', secret: false, ends_at: null, total_seconds: null, unit: null, until_rest: true }]);
      expect(await lasts(t.wren), `as + Status (${ctx.side})`).toEqual(await lasts(t.ash));

      // Two beside it that the rest leaves on: one with no end, one whose time is longer than the night.
      await hit(ctx, hitOf(t, [[t.wren, 0]], { condition: { id: SINGED.id } }));
      await hit(ctx, hitOf(t, [[t.moss, 0]], { condition: { id: CHILLED.id, timer: { seconds: 86400, unit: 'day' } } }));
      // An animal has no rest of its own, so the sheet's toast tells the GM to take it off.
      await hit(ctx, hitOf(t, [[t.heron, 0]], { condition: { id: SOAKED.id, untilRest: true } }));
      const clock = () => ctx.read('gm', async (db) => (await loadScene(db, campaignId))!.clock!);
      const night = await ctx.as('gm', startNight, { campaignId, group: 1, endsAt: (await clock()).seconds + 9 * 3600 });
      await ctx.as('gm', endNight, { campaignId, nightId: night.id, clock: await clock(), results: [] });
      for (const [c, left] of [[t.wren, SINGED.name], [t.moss, CHILLED.name]] as const) {
        expect((await statusesOf(ctx, c)).map((s) => s.name), `${c.name} (${ctx.side})`).toEqual([left]);
        const [ended] = (await ctx.stored('character_statuses', { actor_id: c.id })).filter((s) => !s.undone && s.ended_at !== null);
        expect(ended, `${c.name} (${ctx.side})`).toMatchObject({ name: SOAKED.name, end_reason: 'rested' });
      }
      expect((await statusesOf(ctx, t.heron)).map((s) => s.name), `the animal (${ctx.side})`).toEqual([SOAKED.name]);
    },
  },
  {
    says: "a length until a rest that is the GM's alone, by the pack or by the GM's device, is not put on: no player reads it in a status or a line, and the record says that no rest ends it",
    mirrors: { ...mirrors('private.condition_to_put_on'), rule: `private.condition_to_put_on in ${MIGRATION}` },
    async run(ctx) {
      const t = await atTheCellar(ctx);
      const campaign = { campaign_id: t.campaign.id };
      const read = (who: Who) => ctx.read(who, async (db) => readText([
        (await db.from('character_statuses').select('*').eq('campaign_id', t.campaign.id)).data,
        (await db.from('events').select('*').eq('campaign_id', t.campaign.id).in('type', ['rule.hit', 'character.harmed'])).data,
      ]));
      const told = /"until_rest": ?true/;
      for (const [who, condition] of [[t.wren, { id: HUSH.id, untilRest: true }], [t.heron, { id: ACHE.id, untilRest: true }], [t.ash, { id: SOAKED.id, untilRest: true, hidden: true }]] as const) {
        const done = await hit(ctx, hitOf(t, [[who, 0]], { condition }));
        expect(done.condition, `${condition.id} (${ctx.side})`).toMatchObject({ id: condition.id, untilRest: false });
        expect((await statusesOf(ctx, who)).map((s) => [s.name, s.until_rest, s.ends_at]), `${condition.id} (${ctx.side})`).toEqual([[done.condition!.name, false, null]]);
      }
      expect((await ctx.stored('rule_hits', campaign)).map((h) => Object.keys(h.condition as object).sort()), ctx.side).toEqual(Array(3).fill(['id', 'name']));
      for (const who of ['playerA', 'playerB'] as Who[]) expect(await read(who), `${who} (${ctx.side})`).not.toMatch(told);
      // The sweep finds it where it is told: an open length.
      await hit(ctx, hitOf(t, [[t.moss, 0]], { condition: { id: SOAKED.id, untilRest: true } }));
      expect(await read('playerA'), ctx.side).toMatch(told);
    },
  },
];
