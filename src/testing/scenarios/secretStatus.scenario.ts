// SC-3, a secret condition's status line (spec docs/specs/shared-scenarios.md; KG-2, review of #1062 nit 2; hard rule
// 5): a log line that holds a hidden part of a secret condition's status reaches no player while the part is hidden,
// reaches both players once it is shown, and is hidden again after a hide. Both directions. The status is put on with
// the app's `addStatus` command after the GM imports and attaches the invented pack, never by the builder, so the
// database's own add_status keeps the truth in the GM's table.
import { expect } from 'vitest';
import type { LogEvent } from '../../core/events.ts';
import { addStatus, hideStatusPart, showStatusPart, stepStatus, toCharacterStatus, type CharacterStatus, type Condition, type StatusPart } from '../../modules/expedition/statusPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { HERON_FEVER, SECRETS, inventedPack } from './inventedPack.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';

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
const statusLine = (ctx: ScenarioContext, put: PutOn, type: 'status.show' | 'status.hide') =>
  newestLine(ctx, { campaignId: put.campaignId, table: 'status_hidden_parts', id: put.status.id }, type);

/** The lines on the status a person reads: whether one put it on, and whether one names it by its true name. */
const onStatus = (events: LogEvent[], statusId: string) => {
  const lines = events.filter((e) => e.targetTable === 'character_statuses' && e.targetId === statusId);
  return { putOn: lines.some((e) => e.type === 'status.add'), named: lines.some((e) => e.after?.name === HERON_FEVER.name) };
};

/** A person asks the database itself to end the status, past the app's own check: the error's code, or null when it did. */
const ends = (ctx: ScenarioContext, who: Who, status: CharacterStatus, by: 'remove_status' | 'step_status') =>
  ctx.read(who, async (db) => (await (by === 'remove_status' ? db.rpc(by, { status: status.id }) : db.rpc(by, { status: status.id, step: -1 }))).error?.code ?? null);

export const scenarios: Scenario[] = [
  {
    // Purpose: a player can't end a curse they can't read (kpgc-2, #1273), by Remove or by the step down that ends it;
    // the database refuses it, not only the screen. Their other steps, and the GM's Remove, go through.
    says: "a secret condition's status is the GM's alone to end while a part of it is hidden",
    mirrors: { rule: 'public.remove_status and public.step_status (supabase/migrations/, …_db_1273_secret_status_end_and_reminder_table.sql)', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const put = await putOn(ctx);
      const stored = async () => (await ctx.stored('character_statuses', { id: put.status.id }))[0]!;
      expect(await ends(ctx, 'playerA', put.status, 'remove_status'), ctx.side).toBe('42501');
      expect(await ends(ctx, 'playerA', put.status, 'step_status'), ctx.side).toBe('42501');
      expect(await stored(), ctx.side).toMatchObject({ ended_at: null, level: 0 });
      const up = await ctx.as('playerA', stepStatus, { character: put.wren, status: put.status, step: 1 });
      expect(await ends(ctx, 'playerA', up, 'step_status'), `a step down that ends nothing (${ctx.side})`).toBeNull();
      expect(await stored(), ctx.side).toMatchObject({ ended_at: null, level: 0 });
      expect(await ends(ctx, 'gm', put.status, 'remove_status'), ctx.side).toBeNull();
      expect((await stored()).end_reason, ctx.side).toBe('removed');
    },
  },
  {
    // Purpose: the same when a rest (Push on) puts the secret condition on, whose row says "rest" and not "condition".
    // One that a rest puts on by its name alone, with no such condition in the setting, stays its player's to end.
    says: "a secret condition's status that a rest puts on is the GM's alone to end too, and one with no condition is not",
    mirrors: { rule: 'private.gm_alone_ends (supabase/migrations/, …_db_1273_secret_status_end_and_reminder_table.sql)', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const put = await putOn(ctx);
      const ash = await ctx.build.character({ id: put.campaignId } as CampaignHandle, { owner: 'playerA', name: 'Ash of the Reed Bank' });
      const push = async (name: string, id: string) => {
        const args = { campaign: put.campaignId, actors: [ash.id], status_name: name, condition_id: id, source: 'rest' };
        const { data, error } = await ctx.read('gm', async (db) => db.rpc('add_status', args));
        expect(error, ctx.side).toBeNull();
        return toCharacterStatus((data as Record<string, unknown>[])[0]!);
      };
      const secret = await push(HERON_FEVER.name, HERON_FEVER.id);
      expect(secret, ctx.side).toMatchObject({ source: 'rest', conditionId: null });
      expect(await ends(ctx, 'playerA', secret, 'remove_status'), ctx.side).toBe('42501');
      expect(await ends(ctx, 'playerA', secret, 'step_status'), ctx.side).toBe('42501');
      const plain = await push('Footsore', 'footsore-in-no-pack');
      expect(plain, ctx.side).toMatchObject({ source: 'rest', conditionId: null });
      expect(await ends(ctx, 'playerA', plain, 'remove_status'), ctx.side).toBeNull();
    },
  },
  {
    // Purpose: the other direction: with nothing hidden any more, its player ends it as any other status.
    says: "once every part of a secret condition's status is shown, its player ends it",
    mirrors: { rule: 'public.remove_status (supabase/migrations/, …_db_1273_secret_status_end_and_reminder_table.sql)', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const put = await putOn(ctx);
      let status = put.status;
      for (const part of ['name', 'notes', 'level:0'] as const) status = await showing(ctx, put, status, part);
      expect(await ends(ctx, 'playerA', status, 'remove_status'), `one level is still hidden (${ctx.side})`).toBe('42501');
      status = await showing(ctx, put, status, 'level:1');
      expect(await ends(ctx, 'playerA', status, 'remove_status'), ctx.side).toBeNull();
    },
  },
  {
    says: "while a part of a secret condition's status is hidden, no player's log holds it: put on, and after a show of its name is undone",
    mirrors,
    async run(ctx) {
      const put = await putOn(ctx);
      for (const who of PLAYERS) {
        expect(leaksIn((await logRead(ctx, who, put.campaignId)).all, SECRETS.heronFever), `${who} reads nothing hidden once it is on (${ctx.side})`).toEqual([]);
      }
      await showing(ctx, put, put.status, 'name');
      await ctx.undo('gm', { campaignId: put.campaignId, eventId: await statusLine(ctx, put, 'status.show') });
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
      await ctx.undo('gm', { campaignId: put.campaignId, eventId: await statusLine(ctx, put, 'status.hide') });
      for (const who of PLAYERS) {
        const { events } = await logRead(ctx, who, put.campaignId);
        expect(onStatus(events, put.status.id).named, `${who} reads the show's line again after the hide's Undo (${ctx.side})`).toBe(true);
      }
    },
  },
];
