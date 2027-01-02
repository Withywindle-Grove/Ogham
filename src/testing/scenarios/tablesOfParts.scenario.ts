// Who reads a table by the part of its pack (#553; ds4-Fd, Francis, 4 Dec 2026), and a rules set that keeps its optional
// rules' changes for the GM (#1633); hard rule 5. Both directions: the players read the one table and the other sections,
// and the GM reads everything.
import { expect } from 'vitest';
import { attachPack, loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const TREASURE = [{ min: 1, max: 2, result: 'A sunk chest', treasure: [{ text: 'Pins of eel bone', qty: 4 }] }];
const table = (id: string, more: Record<string, unknown>) => ({ id, name: id, die: 'd2', rows: [{ min: 1, max: 2, result: `The row of ${id}` }], ...more });

const FILE = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'Heronmere Callings', version: '1.0.0' },
  parts: [
    { id: 'callings', name: 'Callings', kind: 'rules' },
    { id: 'marsh-tools', name: 'Marsh tools', kind: 'toolkit' },
    { id: 'chapel', name: 'The sunk chapel', kind: 'adventure' },
  ],
  options: [{ id: 'hard-nights', name: 'Hard nights', default: 'on', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
  rulesSets: [
    { id: 'heron-rules', name: 'Heron rules', gmOnly: ['byOption'], healing: { perDay: 1 }, byOption: { 'hard-nights=on': { healing: { perDay: 7331 }, monsters: { note: 'They come at the seventh bell' } } } },
  ],
  tables: [
    table('reed-ways', { part: 'callings' }),
    table('kept-ways', { part: 'callings', gmOnly: true }),
    table('sunk-hoard', { part: 'callings', rows: TREASURE }),
    table('quay-talk', { part: 'callings', uses: ['world.rumours'] }),
    table('marsh-finds', { part: 'marsh-tools' }),
    table('crypt-noises', { part: 'chapel' }),
    table('bog-meetings', {}),
  ],
};

async function playing(ctx: ScenarioContext) {
  const campaign = await ctx.build.campaign();
  const read = readPackJson(JSON.stringify(FILE));
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  return async (who: Who) => (await ctx.read(who, (db) => loadCampaignEntries(db, campaign.id))) ?? [];
}

const PLAYERS: Who[] = ['playerA', 'playerB'];

export const scenarios: Scenario[] = [
  {
    says: 'a table in a rules part of its pack is read by the players, whole; one marked for the GM, one with treasure, a table of rumours, and one in a toolkit part, an adventure part or no part stay the GM\'s',
    mirrors: {
      rule: 'private.library_read (the mark "gmOnly": false, which src/modules/library/openTables.ts writes; supabase/migrations/20270102002240_gaps_1633_553_players_reads.sql for the tables stored before)',
      test: 'supabase/tests/gaps-1633-553-players-reads.test.ts T1, T2',
    },
    async run(ctx) {
      const entries = await playing(ctx);
      const tables = async (who: Who) => (await entries(who)).filter((e) => e.kind === 'table');
      for (const who of PLAYERS) {
        const seen = await tables(who);
        expect(seen.map((e) => e.packEntryId), `${who} reads the one table (${ctx.side})`).toEqual(['reed-ways']);
        expect(readText(seen), `${who} reads its rows (${ctx.side})`).toContain('The row of reed-ways');
      }
      const all = await tables('gm');
      expect(all.map((e) => e.packEntryId).sort(), `the GM reads them all (${ctx.side})`).toEqual(FILE.tables.map((t) => t.id).sort());
      expect(readText(all), `the GM keeps the treasure (${ctx.side})`).toContain('Pins of eel bone');
    },
  },
  {
    says: "what a rules set's optional rules change stays the GM's when its own gmOnly list names byOption",
    mirrors: {
      rule: 'private.visible_of (supabase/migrations/20270102002240_gaps_1633_553_players_reads.sql)',
      test: 'supabase/tests/gaps-1633-553-players-reads.test.ts B1, B2',
    },
    async run(ctx) {
      const entries = await playing(ctx);
      const rules = async (who: Who) => (await entries(who)).find((e) => e.kind === 'rulesSet');
      for (const who of PLAYERS) {
        const seen = await rules(who);
        expect(seen?.data, `${who} reads the rest of the rules (${ctx.side})`).toMatchObject({ healing: { perDay: 1 } });
        expect(seen?.data, `${who} reads no overrides (${ctx.side})`).not.toHaveProperty('byOption');
      }
      expect(readText(await rules('gm')), `the GM reads the overrides (${ctx.side})`).toContain('7331');
    },
  },
];
