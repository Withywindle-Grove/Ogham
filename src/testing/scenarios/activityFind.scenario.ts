// What an activity's find is called (#1588; hard rule 5): the run of an activity and its log line name the find as the
// finder's pack names it, so an item that starts unidentified is named by its face, whoever does the activity. Both
// directions: no player reads the ring's truth, and a plain find reads its own name. The activity is done with the app's
// `applyActivity` command after the GM imports and attaches the invented pack, so the database's own copy rule
// (private.copy_item_details) runs on the find.
import { expect } from 'vitest';
import { applyActivity } from '../../modules/expedition/activityPlay.ts';
import { startExpedition } from '../../modules/expedition/play.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { HOODED_LANTERN, SECRETS, STILLED_HERON_RING, inventedPack } from './inventedPack.ts';
import { leaksIn, logRead, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'public.apply_activity (supabase/migrations/20261225020000_fix_1588_find_shown_name.sql)',
  test: 'supabase/tests/fix-1588-find-shown-name.test.ts',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

/** The GM does an activity for Player A's character that finds one of the pack's items, sent by its true name as the GM's device holds it. */
async function found(ctx: ScenarioContext, item: typeof STILLED_HERON_RING | typeof HOODED_LANTERN): Promise<{ campaignId: string; runId: string }> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Low Marsh' });
  const packId = await ctx.as('gm', importPack, { pack: inventedPack() });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item.id });
  if (!entry) throw new Error(`No entry ${item.id} in the invented pack (${ctx.side})`);
  await ctx.as('gm', startExpedition, { campaignId: campaign.id, mode: 'wilderness', place: 'The heron weir' });
  const run = await ctx.as('gm', applyActivity, {
    target: { campaignId: campaign.id, group: 1, mine: false, who: 'one', ownersNamed: [ctx.who('playerA').userId] },
    activity: { id: 'drag-the-weir', name: 'Drag the weir' },
    actorIds: [wren.id],
    finderId: wren.id,
    rolls: [],
    outcome: 'worked',
    spend: 0,
    yield: { item: { libraryEntryId: String(entry.id), name: item.name, category: item.category, weightCoin: null, slots: null, stack: 1 }, qty: 1 },
  });
  return { campaignId: campaign.id, runId: run.id };
}

/** The find's name as the run keeps it, as its pack line keeps it, and as each player's log says it. */
async function namesOf(ctx: ScenarioContext, { campaignId, runId }: { campaignId: string; runId: string }) {
  const [run] = await ctx.stored('activity_runs', { id: runId });
  const [line] = await ctx.stored('inventory_lines', { id: run?.yield_line_id });
  const inLog: unknown[] = [];
  // One person at a time: the stand-in has one sign-in.
  for (const who of PLAYERS) {
    inLog.push((await logRead(ctx, who, campaignId)).events.find((e) => e.targetTable === 'activity_runs' && e.targetId === runId)?.after?.yield_name);
  }
  return { run: run?.yield_name, line: line?.name, inLog };
}

export const scenarios: Scenario[] = [
  {
    says: "an activity's find that starts unidentified is named by its face on the run and in the log, though the GM's device sends its true name, and no player reads its truth",
    mirrors,
    async run(ctx) {
      const find = await found(ctx, STILLED_HERON_RING);
      const face = STILLED_HERON_RING.appearsAs;
      expect(await namesOf(ctx, find), `the run, the pack line and both players' logs name the face (${ctx.side})`).toEqual({ run: face, line: face, inLog: [face, face] });
      for (const who of PLAYERS) {
        expect(leaksIn((await logRead(ctx, who, find.campaignId)).all, SECRETS.ring), `${who} reads nothing of the truth (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    says: "an activity's plain find keeps its own name on the run, in the pack and in both players' logs",
    mirrors,
    async run(ctx) {
      const find = await found(ctx, HOODED_LANTERN);
      const { name } = HOODED_LANTERN;
      expect(await namesOf(ctx, find), `the run, the pack line and both players' logs name the lantern (${ctx.side})`).toEqual({ run: name, line: name, inLog: [name, name] });
    },
  },
];
