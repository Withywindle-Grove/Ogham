// The title of a table in a check's record (#2155; docs/07-content-packs.md §2, `playerView.name`; hard rule 5): the GM's
// device records a check under its table's name, and a rolled row after the names of the tables it went through. What the
// record holds is the title players read: the printed one, unless the pack holds one for players. Names invented.
import { expect } from 'vitest';
import { recordCheck, setCheckRoll } from '../../modules/expedition/reminderPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021025_scene_2155_check_titles.sql';
const mirrors = { rule: `private.check_players_titles in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/hidden-canary.test.ts' };

const rows = [{ min: 1, max: 4, result: 'A wet boot' }];
const table = (id: string, name: string, more: Row = {}): Row => ({ id, name, die: 'd4', rows, ...more });
const NIGHT = 'What Isolde left behind';
const CELLAR = 'What Isolde left behind: the cellar';
const GUESTS = 'Isolde’s [[rule:drowned|drowned]] guests';
const TABLES = [
  table('night', NIGHT, { playerView: { name: 'Night on the water' } }),
  table('cellar', CELLAR, { playerView: { name: 'Below the floor' } }),
  table('guests', GUESTS, { playerView: { name: 'Guests' } }),
  table('odd', 'Isolde by number', { playerView: { name: 7 } }),
  table('wrong-key', 'Isolde by title', { playerView: { title: 'By the wrong key' } }),
  table('no-object', 'Isolde by a word', { playerView: 'A word' }),
  table('kept', 'Isolde kept', { gmOnly: ['name'] }),
  table('birds', 'Reed birds'),
  table('songs', 'Reed songs', { playerView: { name: ' ' } }),
];

function packOf(id: string, tables: readonly Row[]): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id, name: `The pack ${id}`, version: '1.0.0', kind: 'adventure' }, tables }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A campaign with the pack in play; a second pack, imported and not in play, holds a table too. */
async function withTables(ctx: ScenarioContext) {
  const campaign = await ctx.build.campaign({ mode: 'adventure' });
  await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: await ctx.as('gm', importPack, { pack: packOf('the-sluice', TABLES) }) });
  await ctx.as('gm', importPack, { pack: packOf('the-weir', [table('birds', 'Reed birds', { playerView: { name: 'Not in play' } })]) });
  const record = (name: string) =>
    ctx.as('gm', recordCheck, { campaignId: campaign.id, record: { checkKey: 'sluice-check', name, source: 'location', outcome: 'hit', modifiers: [], secret: false } });
  /** Every record as Player A's device reads it, and their log. */
  const playerReads = async () => {
    const { data } = await ctx.read('playerA', async (db) => db.from('check_results').select('*').eq('campaign_id', campaign.id));
    return { rows: (data ?? []) as Row[], all: readText(data) + (await logRead(ctx, 'playerA', campaign.id)).all };
  };
  return { campaign, record, playerReads };
}

export const scenarios: Scenario[] = [
  {
    // Purpose: a check with no name of its own goes by its table's. The record, and so its log line, holds the title for
    // players; "Encounter check" where the pack's one can't be used. A check's own name, a table with no title for
    // players (or a blank one) and a table of a pack not in play change nothing.
    says: "a check recorded under its table's name holds the title players read",
    mirrors,
    async run(ctx) {
      const { record, playerReads } = await withTables(ctx);
      const cases: Array<[sent: string, reads: string]> = [
        [NIGHT, 'Night on the water'],
        [CELLAR, 'Below the floor'],
        [GUESTS, 'Guests'],
        ['Isolde’s drowned guests', 'Guests'],
        ['Isolde by number', 'Encounter check'],
        ['Isolde by title', 'Encounter check'],
        ['Isolde by a word', 'Encounter check'],
        ['Isolde kept', 'Encounter check'],
        ['Reed birds', 'Reed birds'],
        ['Reed songs', 'Reed songs'],
        ['Night prowlers', 'Night prowlers'],
        ['Reed birds: at dusk', 'Reed birds: at dusk'],
      ];
      for (const [sent, reads] of cases) expect((await record(sent)).name, `${sent} (${ctx.side})`).toBe(reads);
      const { rows: read, all } = await playerReads();
      expect(read.map((r) => r.name).sort(), `Player A's rows (${ctx.side})`).toEqual(cases.map(([, reads]) => reads).sort());
      expect(leaksIn(all, ['Isolde', 'Night on the water']), `what Player A reads (${ctx.side})`).toEqual(['Night on the water']);
    },
  },
  {
    // Purpose: a rolled row records the tables it went through, then its words ("Abbey › Mortal: Pilgrims"). Each table
    // stands there under the title players read; one with no title that can be used is left out; the row's own words never
    // change, also where they hold a colon. The longest printed title is read first, so one that begins another's doesn't
    // take its place. Undo puts back the words the record had.
    says: "a rolled row's words name each table it went through by the title players read",
    mirrors,
    async run(ctx) {
      const { campaign, record, playerReads } = await withTables(ctx);
      const cases: Array<[sent: string, reads: string]> = [
        [`${NIGHT}: A wet boot`, 'Night on the water: A wet boot'],
        [`${CELLAR}: A wet boot`, 'Below the floor: A wet boot'],
        [`Reed birds › ${NIGHT}: A wet boot`, 'Reed birds › Night on the water: A wet boot'],
        [`${NIGHT} › ${GUESTS}: Two guests: both wet`, 'Night on the water › Guests: Two guests: both wet'],
        [`${NIGHT} › Isolde by number: A wet boot`, 'Night on the water: A wet boot'],
        ['Isolde kept: A wet boot', 'A wet boot'],
        ['Reed birds: Reed songs: loud', 'Reed birds: Reed songs: loud'],
        [`${NIGHT} › Reed songs: A wet boot`, 'Night on the water › Reed songs: A wet boot'],
      ];
      for (const [sent, reads] of cases) {
        const set = await ctx.as('gm', setCheckRoll, { campaignId: campaign.id, result: await record('Night prowlers'), tableId: 'night', roll: '1–4', rowText: sent });
        expect(set.rowText, `${sent} (${ctx.side})`).toBe(reads);
      }
      const first = await ctx.as('gm', setCheckRoll, { campaignId: campaign.id, result: await record('Night prowlers'), tableId: 'night', roll: '1–4', rowText: `${NIGHT}: First` });
      await ctx.as('gm', setCheckRoll, { campaignId: campaign.id, result: first, tableId: 'birds', roll: '1–4', rowText: 'Reed birds: Second' });
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'check_results', id: first.id }, 'check.setRoll') });
      const { rows: read, all } = await playerReads();
      expect(read.find((r) => r.id === first.id)?.row_text, `the second roll undone (${ctx.side})`).toBe('Night on the water: First');
      expect(leaksIn(all, ['Isolde', 'Night on the water']), `what Player A reads (${ctx.side})`).toEqual(['Night on the water']);
    },
  },
];
