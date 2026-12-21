// SC-3, a secret condition's status line (spec docs/specs/shared-scenarios.md; KG-2, review of #1062 nit 2; hard rule
// 5): a log line that holds a hidden part of a secret condition's status reaches no player while the part is hidden,
// reaches both players once it is shown, and is hidden again after a hide. Both directions. The status is put on with
// the app's `addStatus` command after the GM imports and attaches the invented pack, never by the builder, so the
// database's own add_status keeps the truth in the GM's table.
import { expect } from 'vitest';
import { loadLog, loadLogNames, type LogEvent } from '../../core/events.ts';
import { addStatus, hideStatusPart, showStatusPart, type CharacterStatus, type Condition, type StatusPart } from '../../modules/expedition/statusPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { HERON_FEVER, SECRETS, inventedPack } from './inventedPack.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';
import type { CharacterHandle } from './sceneBuilder.ts';

const mirrors = {
  rule: 'private.status_line_hidden and the policy "events: read what you may see" (supabase/migrations/20261212050000_kpg_review_secret_fixes.sql)',
  test: 'supabase/tests/kg2-secret-statuses.test.ts: "no player read holds the true name …", "while a part is shown, both players read the line …", "a hide hides a shown part again …"',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

/** The condition as the GM's device reads it: its truth. */
const heronFever: Condition = {
  id: HERON_FEVER.id,
  name: HERON_FEVER.name,
  icon: HERON_FEVER.icon,
  stacks: false,
  levels: HERON_FEVER.levels,
  defaultRounds: null,
  note: HERON_FEVER.notes,
};

interface PutOn {
  campaignId: string;
  wren: { id: string; campaignId: string; ownerUserId: string | null };
  status: CharacterStatus;
}

/** A campaign using the invented pack, Player A's character in it, and the GM's put-on of Heron fever on that character. */
async function putOn(ctx: ScenarioContext): Promise<PutOn> {
  const campaign = await ctx.build.campaign();
  const handle: CharacterHandle = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: inventedPack() });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const wren = { id: handle.id, campaignId: campaign.id, ownerUserId: handle.ownerId };
  const [status] = await ctx.as('gm', addStatus, {
    target: { campaignId: campaign.id, characters: [wren], secret: false },
    status: { name: HERON_FEVER.name, condition: heronFever, timer: null, secret: false },
  });
  if (!status) throw new Error(`Heron fever was not put on (${ctx.side})`);
  return { campaignId: campaign.id, wren, status };
}

/** The GM shows (or hides) one part of the status; answers the status as it is now. */
const showing = (ctx: ScenarioContext, put: PutOn, status: CharacterStatus, part: StatusPart, show = true) =>
  ctx.as('gm', show ? showStatusPart : hideStatusPart, { character: put.wren, status, part });

/** The newest line of a show or hide on the GM's table of the status's truth (the line Undo from the log takes back). */
async function newestLine(ctx: ScenarioContext, put: PutOn, type: 'status.show' | 'status.hide'): Promise<string> {
  const lines = await ctx.stored('events', { campaign_id: put.campaignId, target_table: 'status_hidden_parts', target_id: put.status.id, type });
  const newest = [...lines].sort((a, b) => Number(b.seq) - Number(a.seq))[0];
  if (!newest) throw new Error(`No ${type} line (${ctx.side})`);
  return String(newest.id);
}

/** The person's log (every level) and the log's names, as their device reads them. */
async function logRead(ctx: ScenarioContext, who: Who, campaignId: string): Promise<{ events: LogEvent[]; all: string }> {
  const read = await ctx.read(who, async (db, user) => ({ log: await loadLog(db, campaignId, { verbose: true }), names: await loadLogNames(db, campaignId, user.id) }));
  const all = JSON.stringify(read, (_key, value: unknown) => (value instanceof Map ? [...value.entries()] : value instanceof Set ? [...value] : value));
  return { events: read.log?.events ?? [], all };
}

const leaksIn = (read: string, secrets: readonly string[]) => secrets.filter((word) => read.includes(word));

/** The lines on the status a person reads: whether one put it on, and whether one names it by its true name. */
const onStatus = (events: LogEvent[], statusId: string) => {
  const lines = events.filter((e) => e.targetTable === 'character_statuses' && e.targetId === statusId);
  return { putOn: lines.some((e) => e.type === 'status.add'), named: lines.some((e) => e.after?.name === HERON_FEVER.name) };
};

export const scenarios: Scenario[] = [
  {
    says: "while a part of a secret condition's status is hidden, no player's log holds it: put on, and after a show of its name is undone",
    mirrors,
    async run(ctx) {
      const put = await putOn(ctx);
      for (const who of PLAYERS) {
        expect(leaksIn((await logRead(ctx, who, put.campaignId)).all, SECRETS.heronFever), `${who} reads nothing hidden once it is on (${ctx.side})`).toEqual([]);
      }
      await showing(ctx, put, put.status, 'name');
      await ctx.undo('gm', { campaignId: put.campaignId, eventId: await newestLine(ctx, put, 'status.show') });
      for (const who of PLAYERS) {
        expect(leaksIn((await logRead(ctx, who, put.campaignId)).all, SECRETS.heronFever), `${who} reads nothing hidden after the show's Undo (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    says: "once a part of a secret condition's status is shown, both players read the line that put it on and the show's line",
    mirrors,
    async run(ctx) {
      const put = await putOn(ctx);
      await showing(ctx, put, put.status, 'name');
      for (const who of PLAYERS) {
        const { events } = await logRead(ctx, who, put.campaignId);
        expect(onStatus(events, put.status.id), `${who} reads the put-on line and the show's line (${ctx.side})`).toEqual({ putOn: true, named: true });
      }
    },
  },
  {
    says: "a hide hides a shown part's lines again from every player's log, and its Undo from the log gives them back",
    mirrors,
    async run(ctx) {
      const put = await putOn(ctx);
      const shown = await showing(ctx, put, put.status, 'name');
      await showing(ctx, put, shown, 'name', false);
      for (const who of PLAYERS) {
        const { events, all } = await logRead(ctx, who, put.campaignId);
        expect(leaksIn(all, SECRETS.heronFever), `${who} reads nothing hidden after the hide (${ctx.side})`).toEqual([]);
        expect(onStatus(events, put.status.id), `${who} still reads the put-on line (${ctx.side})`).toEqual({ putOn: true, named: false });
      }
      await ctx.undo('gm', { campaignId: put.campaignId, eventId: await newestLine(ctx, put, 'status.hide') });
      for (const who of PLAYERS) {
        const { events } = await logRead(ctx, who, put.campaignId);
        expect(onStatus(events, put.status.id).named, `${who} reads the show's line again after the hide's Undo (${ctx.side})`).toBe(true);
      }
    },
  },
];
