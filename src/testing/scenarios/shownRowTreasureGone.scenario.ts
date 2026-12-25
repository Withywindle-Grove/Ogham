// A shown row that tells of treasure stays as it was shown when the treasure leaves the place (#1741;
// docs/specs/scene-build.md, SB3 and SB9): only the GM's eye takes it away. The give, Destroy and the gift outside the
// party are partOfAStack's and giveOutside's. Every name is invented.
import { expect } from 'vitest';
import { hideBookRow, loadBookRowEyes, loadShownBookRows, showBookRow, type BookRowInput } from '../../modules/expedition/bookRowShows.ts';
import { giveOutside } from '../../modules/expedition/hoardUnits.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { ARROWS, arrows, destroy, left, send, type Mill } from './partOfAStack.scenario.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'public.scene_place_rows in supabase/migrations/20261226021542_m1_1657_place_rows_shown.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };
const WORDS = 'Twelve reed arrows lie under a loose board, beside a wet cloak.';

/** The party at a mill whose row tells of the arrows and of more, and the row's address. */
async function atTheBoard(ctx: ScenarioContext): Promise<{ m: Mill; row: BookRowInput }> {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'drowned-mill', name: 'The Drowned Mill', version: '1.0.0', kind: 'adventure' },
      locations: [{ id: 'mill', name: 'The Drowned Mill', type: 'location', gm: { text: { blocks: [{ id: 'board', p: WORDS }] } } }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const mule = await ctx.build.character(campaign, { owner: 'playerA', name: 'Thistledown the mule', kind: 'animal' });
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const mill = await ctx.build.place(campaign, { name: 'The Drowned Mill', pack_id: packId, pack_entry_id: 'mill' });
  await ctx.build.visit(mill);
  return { m: { campaign, wren, ash, mule, mill }, row: { campaignId: campaign.id, placeId: mill.id, group: 1, rowId: 'board' } };
}

/** The three ways the last of a treasure leaves a place. */
const WAYS: [string, (ctx: ScenarioContext, m: Mill) => Promise<unknown>][] = [
  ['given to a character', (ctx, m) => send(ctx, m, m.wren, [ARROWS])],
  ['destroyed', (ctx, m) => destroy(ctx, m, arrows(12), 'Reed arrows')],
  ['given outside the party', (ctx, m) => ctx.as('gm', giveOutside, { campaignId: m.campaign.id, placeId: m.mill.id, to: 'Old Marrow the ferryman', units: [arrows(12)], name: 'Reed arrows' })],
];

export const scenarios: Scenario[] = WAYS.map(([way, leaves]) => ({
  // Purpose: when the last of a treasure leaves, by each of the three ways, both players read the shown row exactly as
  // before, so neither its words nor its absence tells them that something went; the GM's eye on it stays open, and
  // still hides it.
  says: `a shown row that tells of treasure reads the same once the treasure is ${way}, until the GM hides it`,
  mirrors,
  async run(ctx) {
    const { m, row } = await atTheBoard(ctx);
    const reads = (who: 'playerA' | 'playerB') => ctx.read(who, (db) => loadShownBookRows(db, m.campaign.id));
    await ctx.as('gm', showBookRow, row);
    const before = { playerA: await reads('playerA'), playerB: await reads('playerB') };
    expect(leaksIn(readText(before.playerA), [WORDS]), `shown first (${ctx.side})`).toEqual([WORDS]);
    const eyes = await ctx.read('gm', (db) => loadBookRowEyes(db, m.mill.id, 1));

    await leaves(ctx, m);
    expect((await left(ctx, 'gm', m))[0], `none left (${ctx.side})`).toBe(0);
    for (const who of ['playerA', 'playerB'] as const) expect(await reads(who), `${who}, once it is ${way} (${ctx.side})`).toEqual(before[who]);
    expect(await ctx.read('gm', (db) => loadBookRowEyes(db, m.mill.id, 1)), `the GM's eye (${ctx.side})`).toEqual(eyes);

    await ctx.as('gm', hideBookRow, row);
    for (const who of ['playerA', 'playerB'] as const) expect(leaksIn(readText(await reads(who)), [WORDS]), `${who}, hidden (${ctx.side})`).toEqual([]);
  },
}));
