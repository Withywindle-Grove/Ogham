// Two columns of rows that players read (the Scene's final review, N3 and N5; hard rule 5): the table of a check's result
// and of a reminder, and a status's "until a rest". Neither may say what the pack keeps for the GM. Names invented.
import { expect } from 'vitest';
import { addReminder, editReminder, recordCheck, setCheckRoll } from '../../modules/expedition/reminderPlay.ts';
import { addStatus, readCondition } from '../../modules/expedition/statusPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { ACHE, atTheCellar, HUSH, SOAKED, statusesOf, targetOf } from './ruleHits.scenario.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261227000037_scene_review_table_and_rest_kept.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const rows = [{ min: 1, max: 4, result: 'A wet boot' }];
const NIGHT = 'what-isolde-left-behind';
const CELLAR = 'isolde-below-the-floor';

function packOf(id: string, tables: readonly Row[]): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id, name: `The pack ${id}`, version: '1.0.0', kind: 'adventure' }, tables }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A campaign with two packs in play that share a table's id, the second one above the first. */
async function withTables(ctx: ScenarioContext) {
  const campaign = await ctx.build.campaign({ mode: 'adventure' });
  await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const table = (id: string) => ({ id, name: 'Left behind', die: 'd4', rows });
  const packs: string[] = [];
  for (const pack of [packOf('the-sluice', [table(NIGHT), table(CELLAR)]), packOf('the-weir', [table(NIGHT)])]) {
    packs.push(await ctx.as('gm', importPack, { pack }));
    await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: packs.at(-1)! });
  }
  // Each pack's own rows only: a read stops at 1,000 rows, and a shared database can hold more tables than that (#2552).
  const entries = (await Promise.all(packs.map((pack_id) => ctx.stored('library_entries', { kind: 'table', pack_id })))).flat();
  const rowsNamed = (id: string) => entries.filter((e) => e.pack_entry_id === id).map((e) => String(e.id));
  const playerReads = async (table: 'check_results' | 'reminders') => {
    const { data } = await ctx.read('playerA', async (db) => db.from(table).select('*').eq('campaign_id', campaign.id));
    return { rows: (data ?? []) as Row[], all: readText(data) + (await logRead(ctx, 'playerA', campaign.id)).all };
  };
  return { campaign, rowsNamed, playerReads };
}

export const scenarios: Scenario[] = [
  {
    // Purpose: a player who reads a result, or its log lines, finds no id of the pack's table, which is often its printed
    // title. The row keeps the library row's id, by which the GM's app finds the table. An id no table has is not kept.
    says: "a check's result keeps its table by the library row's id: no player reads the pack's own id",
    mirrors: mirrors('public.set_check_roll'),
    async run(ctx) {
      const { campaign, rowsNamed, playerReads } = await withTables(ctx);
      const result = await ctx.as('gm', recordCheck, { campaignId: campaign.id, record: { checkKey: 'sluice-check', name: 'Night prowlers', source: 'location', outcome: 'hit', modifiers: [], secret: false } });
      const roll = (to: typeof result, tableId: string) => ctx.as('gm', setCheckRoll, { campaignId: campaign.id, result: to, tableId, roll: '1–4', rowText: 'A wet boot' });
      const first = await roll(result, CELLAR);
      expect(rowsNamed(CELLAR), ctx.side).toEqual([first.tableId]);
      // Of two packs with the id, one of their rows; sent again by the row's id, the same.
      const second = await roll(first, NIGHT);
      expect(rowsNamed(NIGHT), ctx.side).toContain(second.tableId);
      const again = await roll(second, second.tableId!);
      expect(again.tableId, ctx.side).toBe(second.tableId);
      const { rows: read, all } = await playerReads('check_results');
      expect(read.map((r) => r.table_id), `what Player A reads (${ctx.side})`).toEqual([second.tableId]);
      expect(leaksIn(all, [NIGHT, CELLAR, String(second.tableId)]), `what Player A reads (${ctx.side})`).toEqual([second.tableId]);
      // Undo puts the first table back (the roll sent again changed nothing).
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'check_results', id: result.id }, 'check.setRoll') });
      const [undone] = await ctx.stored('check_results', { id: result.id });
      expect(undone!.table_id, ctx.side).toBe(first.tableId);

      const other = await ctx.as('gm', recordCheck, { campaignId: campaign.id, record: { checkKey: 'sluice-check', name: 'Night prowlers', source: 'location', outcome: 'hit', modifiers: [], secret: false } });
      expect((await roll(other, 'isolde-in-no-pack')).tableId, `a table no pack in play has (${ctx.side})`).toBeNull();
    },
  },
  {
    // Purpose: the same for a reminder every player reads, when it is made and when its table changes. One stored before
    // is supabase/tests/m5-reminders.test.ts's.
    says: "a public reminder keeps its table by the library row's id: no player reads the pack's own id",
    mirrors: mirrors('public.add_reminder and public.edit_reminder'),
    async run(ctx) {
      const { campaign, rowsNamed, playerReads } = await withTables(ctx);
      const campaignId = campaign.id;
      const fields = { label: 'Listen at the sluice', kind: 'check' as const, encounterCheck: true, every: { value: 2, unit: 'turn' }, isPublic: true, chance: null, tableId: CELLAR, note: null };
      const made = await ctx.as('gm', addReminder, { campaignId, fields });
      expect(rowsNamed(CELLAR), ctx.side).toEqual([made.tableId]);
      const renamed = await ctx.as('gm', editReminder, { campaignId, reminder: made, changes: { label: 'Listen at the weir' } });
      expect(renamed.tableId, `another field changed (${ctx.side})`).toBe(made.tableId);
      const moved = await ctx.as('gm', editReminder, { campaignId, reminder: renamed, changes: { tableId: NIGHT } });
      expect(rowsNamed(NIGHT), ctx.side).toContain(moved.tableId);
      const { rows: read, all } = await playerReads('reminders');
      expect(read, ctx.side).toHaveLength(1);
      expect(leaksIn(all, [NIGHT, CELLAR]), `what Player A reads (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: + Status puts a condition whose length the pack keeps for the GM on with no "until a rest" on the row or in
    // the log, by each mark a pack has for it, and for one the device sends as secret. An open length still says it.
    says: "+ Status writes no 'until a rest' that is the GM's alone, and still writes an open one",
    mirrors: mirrors('public.add_status'),
    async run(ctx) {
      const t = await atTheCellar(ctx);
      const campaignId = t.campaign.id;
      const give = (who: typeof t.wren, entry: { id: string; name: string }, secret = false) =>
        ctx.as('gm', addStatus, { target: { campaignId, characters: [targetOf(who)], secret }, status: { name: entry.name, condition: readCondition(entry.id, entry), timer: null, untilRest: true, secret } });
      const read = (who: Who) => ctx.read(who, async (db) => readText([
        (await db.from('character_statuses').select('*').eq('campaign_id', campaignId)).data,
        (await db.from('events').select('*').eq('campaign_id', campaignId).eq('type', 'status.add')).data,
      ]));
      const told = /"until_rest": ?true/;
      await give(t.wren, HUSH);
      await give(t.wren, ACHE);
      await give(t.ash, SOAKED, true);
      expect((await statusesOf(ctx, t.wren)).map((s) => [s.name, s.until_rest, s.ends_at]).sort(), ctx.side).toEqual([[HUSH.name, false, null], [ACHE.name, false, null]].sort());
      expect((await statusesOf(ctx, t.ash)).map((s) => s.until_rest), ctx.side).toEqual([false]);
      for (const who of ['playerA', 'playerB'] as Who[]) expect(await read(who), `${who} (${ctx.side})`).not.toMatch(told);
      await give(t.moss, SOAKED);
      expect(await read('playerA'), `an open length (${ctx.side})`).toMatch(told);
    },
  },
];
