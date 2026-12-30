// The dawn in a town opens the secret results that wait (#2683; twn-83; L13): nothing tells of one before it; the dawn opens
// those of the characters in towns and of nobody on the road; what players have read stays open when the clock goes back;
// and a town's own encounter check is never opened by it. The world: returns.ts. Every name is invented.
import { expect } from 'vitest';
import { addNote, loadNotes } from '../../core/notes.ts';
import { setDawnAndDusk } from '../../modules/expedition/dawnAndDusk.ts';
import { endDowntime, startDowntime } from '../../modules/expedition/play.ts';
import { leaveWithout } from './inTown.ts';
import { allRead, backTo, check, clockTo, homeFromTheGate, wayRead } from './returns.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { Market } from './stiltMarket.ts';

const mirrors = (rule = 'private.dawn_results') => ({ rule: `${rule} in the migration of #2683 (…_town_2683_dawn_and_stayed.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2683-dawn-and-stayed.test.ts' });
const HOUR = 3600;
const KNOCK = 'A knock below';
const PLAYERS: Who[] = ['playerA', 'playerB'];
const results = async (ctx: ScenarioContext, who: Who, m: Market) => (await wayRead(ctx, who, m)).results;
const undoClock = async (ctx: ScenarioContext, m: Market, type: string) => {
  const campaignId = m.h.campaign.id;
  const [clock] = await ctx.stored('campaign_clocks', { campaign_id: campaignId });
  await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'campaign_clocks', id: String(clock!.id) }, type) });
};
const undoDowntime = async (ctx: ScenarioContext, m: Market) =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'campaigns', id: m.h.campaign.id }, 'downtime.start') });

export const scenarios: Scenario[] = [
  {
    says: "before the dawn no read of a player tells of a waiting result, not even that there is one; the dawn, at the GM's own hour, opens it for both players with its line and the GM's note",
    mirrors: mirrors('private.dawn_results, private.note_opened_by_dawn'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const campaignId = m.h.campaign.id;
      await ctx.as('gm', setDawnAndDusk, { campaignId, hours: { dawn: 8 * HOUR, dusk: 20 * HOUR } });
      const lines = async (who: Who) => (await logRead(ctx, who, campaignId)).events.length;
      const quiet = [await lines('playerA'), await lines('playerB')];
      const id = await check(ctx, m, KNOCK);
      await ctx.as('gm', addNote, { campaignId, text: 'The knock was a barge.', annotatesEventId: await newestLine(ctx, { campaignId, table: 'check_results', id }, 'check.record') });
      const SAID = [KNOCK, 'The knock was a barge.', id, 'gm:listen'];
      for (const who of PLAYERS) expect(leaksIn(await allRead(ctx, who, m), SAID), `${who}, as it waits (${ctx.side})`).toEqual([]);
      expect([await lines('playerA'), await lines('playerB')], `no line more (${ctx.side})`).toEqual(quiet);
      await clockTo(ctx, m, 7 * HOUR);
      for (const who of PLAYERS) expect(leaksIn(await allRead(ctx, who, m), SAID), `${who}, an hour before the dawn (${ctx.side})`).toEqual([]);

      await clockTo(ctx, m, 8 * HOUR);
      for (const who of PLAYERS) {
        expect(await wayRead(ctx, who, m), `${who}, at the dawn (${ctx.side})`).toEqual({ lines: ['check_results'], notes: ['The knock was a barge.'], noteLines: 1, results: [KNOCK] });
        expect((await ctx.read(who, (db) => loadNotes(db, campaignId)))?.length, `${who} (${ctx.side})`).toBe(1);
      }
    },
  },
  {
    says: "a dawn opens nothing of a trip that is on the road, nor of one whose people are not all in a town; it opens when they are, and one who stayed elsewhere hears of it when the group is back",
    mirrors: mirrors('private.dawn_results, private.check_result_untold'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      await check(ctx, m, KNOCK);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await check(ctx, m, 'Wet boots');
      await clockTo(ctx, m, 7 * HOUR);
      for (const who of PLAYERS) expect(await results(ctx, who, m), `${who}, a dawn on the road (${ctx.side})`).toEqual([]);

      // Another town: the travellers' dawn there opens their own, and Ash, who stays, reads nothing of it.
      const den = await m.h.place('shrine', { settlement: { size: 'Village' } });
      await backTo(ctx, m, den);
      await clockTo(ctx, m, 31 * HOUR);
      expect(await results(ctx, 'playerA', m), `the one who travels (${ctx.side})`).toEqual([KNOCK, 'Wet boots']);
      expect(await results(ctx, 'playerB', m), `the one who stays: the one from before the trip (${ctx.side})`).toEqual([KNOCK]);
      expect(leaksIn(await allRead(ctx, 'playerB', m), ['Wet boots']), `by any read (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a clock that goes back closes nothing: "Set the time", the Undo of the advance and the Undo of a later Start downtime leave an opened result open; an Undo that moves the clock on opens none',
    mirrors: mirrors('private.dawn_results, private.opened_by_downtime'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const campaignId = m.h.campaign.id;
      await check(ctx, m, KNOCK);
      await clockTo(ctx, m, 7 * HOUR);
      await undoClock(ctx, m, 'time.advanceBy');
      expect(await results(ctx, 'playerA', m), `the advance undone (${ctx.side})`).toEqual([KNOCK]);
      await clockTo(ctx, m, 31 * HOUR);
      await check(ctx, m, 'Wet boots');
      await clockTo(ctx, m, 5 * HOUR);
      expect(await results(ctx, 'playerA', m), `the time set back (${ctx.side})`).toEqual([KNOCK]);
      await undoClock(ctx, m, 'time.set');
      expect(await results(ctx, 'playerA', m), `that undone: past a dawn again, by an Undo (${ctx.side})`).toEqual([KNOCK]);

      await ctx.as('gm', startDowntime, { campaignId, refills: {} });
      expect(await results(ctx, 'playerA', m), `Start downtime opens the rest, as before (${ctx.side})`).toEqual([KNOCK, 'Wet boots']);
      await undoDowntime(ctx, m);
      expect(await results(ctx, 'playerA', m), `and its Undo closes its own alone (${ctx.side})`).toEqual([KNOCK]);
      expect((await ctx.stored('campaigns', { id: campaignId }))[0]!.mode, ctx.side).toBe('adventure');
      await ctx.as('gm', startDowntime, { campaignId, refills: {} });
      await ctx.as('gm', endDowntime, { campaignId });
      expect(await results(ctx, 'playerB', m), `after another Downtime (${ctx.side})`).toEqual([KNOCK, 'Wet boots']);
    },
  },
  {
    says: "a dawn opens neither a town's own encounter check nor a result that was undone",
    mirrors: mirrors('private.dawn_results, private.town_check_stays_gm'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const campaignId = m.h.campaign.id;
      const patrol = await check(ctx, m, 'A patrol with lanterns', { checkKey: `town:${m.market.id}:lamps-out` });
      const undone = await check(ctx, m, 'Wet boots');
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'check_results', id: undone }, 'check.record') });
      const quiet = (await logRead(ctx, 'playerA', campaignId)).events.length;
      await clockTo(ctx, m, 55 * HOUR);
      for (const who of PLAYERS) expect(leaksIn(await allRead(ctx, who, m), ['A patrol with lanterns', patrol, 'Wet boots', undone]), `${who} (${ctx.side})`).toEqual([]);
      expect((await logRead(ctx, 'playerA', campaignId)).events.length, `the clock's own line alone (${ctx.side})`).toBe(quiet + 1);
      expect((await ctx.stored('check_results', { campaign_id: campaignId })).map((r) => r.revealed), ctx.side).toEqual([false, false]);
    },
  },
];
