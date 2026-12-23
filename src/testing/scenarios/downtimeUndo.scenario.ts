// An Undo never opens a secret check result by accident, and the Undo of Start downtime closes what it opened (#1589; hard
// rule 5): the result, its log line and a note on that line. A check undone before a Downtime stays closed at it.
import { expect } from 'vitest';
import { addNote, loadNotes } from '../../core/notes.ts';
import { undoEvent } from '../../core/undo.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { endDowntime, endExpedition, startDowntime, startExpedition } from '../../modules/expedition/play.ts';
import { loadCheckResults, recordCheck, revealCheck } from '../../modules/expedition/reminderPlay.ts';
import { logRead, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.revealed_by_downtime, private.opened_by_downtime, private.reveal_check_results, private.unreveal_check_results,private.refuse_downtime_under_way and private.expedition_rules (supabase/migrations/20261225030000_fix_1589_downtime_undo_checks.sql)',
  test: 'supabase/tests/fix-1589-downtime-undo-checks.test.ts',
};

const CHANGED_SINCE = "That's changed since. Undo the later change first.";
const PLAYERS: Who[] = ['playerA', 'playerB'];
const LISTEN = 'Listen at the bell';
const NOTE = 'The bell wardens heard them.';

/** A campaign in Adventure, with no expedition under way. */
async function adventure(ctx: ScenarioContext): Promise<string> {
  const { id } = await ctx.build.campaign();
  const [campaign] = await ctx.stored('campaigns', { id });
  if ((campaign?.mode ?? 'downtime') === 'downtime') await ctx.as('gm', endDowntime, { campaignId: id });
  return id;
}

const check = (ctx: ScenarioContext, campaignId: string, name = LISTEN) =>
  ctx.as('gm', recordCheck, { campaignId, record: { checkKey: 'gm:listen', name, source: 'gm', outcome: 'miss', modifiers: [] } });
const toDowntime = (ctx: ScenarioContext, campaignId: string) => ctx.as('gm', startDowntime, { campaignId, refills: {} });

/** The newest log line on one table's rows. */
async function newest(ctx: ScenarioContext, campaignId: string, table: string): Promise<string> {
  const lines = await ctx.stored('events', { campaign_id: campaignId, target_table: table });
  return String([...lines].sort((a, b) => Number(b.seq) - Number(a.seq))[0]!.id);
}
const undoNewest = async (ctx: ScenarioContext, campaignId: string, table: string) => ctx.undo('gm', { campaignId, eventId: await newest(ctx, campaignId, table) });

/** The GM's Undo of a line, and what it answers. */
const tryUndo = (ctx: ScenarioContext, campaignId: string, eventId: string) => ctx.read('gm', (db, user) => undoEvent(createAppRegistry(), db, user, campaignId, eventId, null));

/** What a player reads: the results' names, how many log lines on results, and the notes. */
async function reads(ctx: ScenarioContext, who: Who, campaignId: string) {
  const results = await ctx.read(who, (db) => loadCheckResults(db, campaignId));
  const notes = await ctx.read(who, (db) => loadNotes(db, campaignId));
  const { events } = await logRead(ctx, who, campaignId);
  return {
    results: (results ?? []).map((r) => r.name).sort(),
    lines: events.filter((e) => e.targetTable === 'check_results').length,
    notes: (notes ?? []).map((n) => n.text),
    noteLines: events.filter((e) => e.targetTable === 'notes').length,
  };
}
const NOTHING = { results: [], lines: 0, notes: [], noteLines: 0 };

export const scenarios: Scenario[] = [
  {
    says: 'Undo of Start downtime closes the secret check results it opened, their log lines and the notes on them, and an Undo of that Undo opens them again; what the GM showed by hand stays open',
    mirrors,
    async run(ctx) {
      const campaignId = await adventure(ctx);
      await check(ctx, campaignId);
      await ctx.as('gm', addNote, { campaignId, text: NOTE, annotatesEventId: await newest(ctx, campaignId, 'check_results') });
      await toDowntime(ctx, campaignId);
      const all = { results: [LISTEN], lines: 1, notes: [NOTE], noteLines: 1 };
      for (const who of PLAYERS) expect(await reads(ctx, who, campaignId), `${who}, in Downtime (${ctx.side})`).toEqual(all);

      await undoNewest(ctx, campaignId, 'campaigns');
      for (const who of PLAYERS) expect(await reads(ctx, who, campaignId), `${who}, once Downtime is undone (${ctx.side})`).toEqual(NOTHING);
      expect(await reads(ctx, 'gm', campaignId), `the GM, once Downtime is undone (${ctx.side})`).toEqual(all);

      await undoNewest(ctx, campaignId, 'campaigns');
      for (const who of PLAYERS) expect(await reads(ctx, who, campaignId), `${who}, once that Undo is undone (${ctx.side})`).toEqual(all);
      await undoNewest(ctx, campaignId, 'campaigns');
      for (const who of PLAYERS) expect(await reads(ctx, who, campaignId), `${who}, after the third Undo (${ctx.side})`).toEqual(NOTHING);

      const shown = await check(ctx, campaignId, 'Shown by hand');
      await ctx.as('gm', revealCheck, { campaignId, result: shown });
      await toDowntime(ctx, campaignId);
      await undoNewest(ctx, campaignId, 'campaigns');
      expect((await reads(ctx, 'playerA', campaignId)).results, `Player A, with one shown by hand (${ctx.side})`).toEqual(['Shown by hand']);
    },
  },
  {
    says: 'a secret check undone before Start downtime stays closed at that Downtime, its log lines too, and one opened by a Downtime that was undone comes back closed',
    mirrors,
    async run(ctx) {
      const campaignId = await adventure(ctx);
      await check(ctx, campaignId);
      await undoNewest(ctx, campaignId, 'check_results');
      await toDowntime(ctx, campaignId);
      expect(await reads(ctx, 'playerA', campaignId), `undone before Downtime (${ctx.side})`).toEqual(NOTHING);

      const other = await adventure(ctx);
      await check(ctx, other);
      await toDowntime(ctx, other);
      await undoNewest(ctx, other, 'check_results');
      await undoNewest(ctx, other, 'campaigns');
      await undoNewest(ctx, other, 'check_results');
      expect(await reads(ctx, 'playerA', other), `put back after Downtime was undone (${ctx.side})`).toEqual(NOTHING);
    },
  },
  {
    says: 'a secret check undone at a Start downtime and put back after it is not opened by an Undo that goes back into that Downtime, and closes again when the next Downtime, which opened it, is undone',
    mirrors,
    async run(ctx) {
      const campaignId = await adventure(ctx);
      await check(ctx, campaignId);
      await undoNewest(ctx, campaignId, 'check_results');
      await toDowntime(ctx, campaignId);
      await undoNewest(ctx, campaignId, 'check_results');
      await undoNewest(ctx, campaignId, 'campaigns');
      await undoNewest(ctx, campaignId, 'campaigns');
      expect(await reads(ctx, 'playerA', campaignId), `once the Undo of Start downtime is undone (${ctx.side})`).toEqual(NOTHING);

      await ctx.as('gm', endDowntime, { campaignId });
      await undoNewest(ctx, campaignId, 'campaigns');
      expect(await reads(ctx, 'playerA', campaignId), `once End downtime is undone (${ctx.side})`).toEqual(NOTHING);

      await ctx.as('gm', endDowntime, { campaignId });
      await toDowntime(ctx, campaignId);
      expect((await reads(ctx, 'playerA', campaignId)).results, `at the next Start downtime (${ctx.side})`).toEqual([LISTEN]);
      await undoNewest(ctx, campaignId, 'campaigns');
      expect(await reads(ctx, 'playerA', campaignId), `once that next one is undone (${ctx.side})`).toEqual(NOTHING);
    },
  },
  {
    says: "no Undo leaves an expedition under way in Downtime: Undo of End expedition after Start downtime, and Undo of End downtime during an expedition, are refused and open nothing, and Undo of the Start expedition that ended Downtime works",
    mirrors,
    async run(ctx) {
      const campaignId = await adventure(ctx);
      const expedition = await ctx.as('gm', startExpedition, { campaignId, mode: 'dungeon' });
      await ctx.as('gm', endExpedition, { campaignId, expedition });
      const ended = await newest(ctx, campaignId, 'expeditions');
      await toDowntime(ctx, campaignId);
      expect(await tryUndo(ctx, campaignId, ended), `Undo of End expedition (${ctx.side})`).toMatchObject({ ok: false, message: CHANGED_SINCE });

      await ctx.as('gm', endDowntime, { campaignId });
      const endedDowntime = await newest(ctx, campaignId, 'campaigns');
      await ctx.as('gm', startExpedition, { campaignId, mode: 'dungeon' });
      await check(ctx, campaignId);
      expect(await tryUndo(ctx, campaignId, endedDowntime), `Undo of End downtime (${ctx.side})`).toMatchObject({ ok: false, message: CHANGED_SINCE });
      expect(await reads(ctx, 'playerA', campaignId), `Player A, after both (${ctx.side})`).toEqual(NOTHING);

      const other = await adventure(ctx);
      await toDowntime(ctx, other);
      await ctx.as('gm', startExpedition, { campaignId: other, mode: 'dungeon' });
      await undoNewest(ctx, other, 'expeditions');
      expect(await ctx.stored('campaigns', { id: other }), `back in Downtime (${ctx.side})`).toMatchObject([{ mode: 'downtime' }]);
    },
  },
  {
    says: 'an Undo that goes back into Downtime, of a Start expedition or of End downtime, opens no secret check recorded since; it opens at the next Start downtime',
    mirrors,
    async run(ctx) {
      const campaignId = await adventure(ctx);
      await toDowntime(ctx, campaignId);
      await ctx.as('gm', startExpedition, { campaignId, mode: 'dungeon' });
      await check(ctx, campaignId);
      await undoNewest(ctx, campaignId, 'expeditions');
      expect(await reads(ctx, 'playerA', campaignId), `once the Start expedition is undone (${ctx.side})`).toEqual(NOTHING);

      await ctx.as('gm', endDowntime, { campaignId });
      await undoNewest(ctx, campaignId, 'campaigns');
      expect(await reads(ctx, 'playerA', campaignId), `once End downtime is undone (${ctx.side})`).toEqual(NOTHING);

      await ctx.as('gm', endDowntime, { campaignId });
      await toDowntime(ctx, campaignId);
      expect(await reads(ctx, 'playerA', campaignId), `at the next Start downtime (${ctx.side})`).toEqual({ ...NOTHING, results: [LISTEN], lines: 1 });
    },
  },
];
