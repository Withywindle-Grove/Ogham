// The read behind Draw (#1871; docs/specs/pack-tab.md, PKT5; rulings pkb-27 and it-1; hard rule 5): a thing's own table
// (07, an item's `refs.tableId`) is read by name, and one row's words at a time, by the player whose character carries
// the thing once its true name is known, and by the GM. Never a part the pack marks for the GM, and nothing at all to
// another player, before the name is told, or from a table that is not one of use. Both directions in each. Read with
// the app's own loaders (src/modules/inventory/itemTable.ts). Invented names only.
import { expect } from 'vitest';
import { addItem, tellItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { loadItemTable, loadItemTableRow } from '../../modules/inventory/itemTable.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'public.item_table and private.without_gm_parts (supabase/migrations/20261230000010_pt_1871_who_reads_coin.sql)',
  test: 'supabase/tests/pt-1871-who-reads-coin.test.ts, "4. a thing\'s own table"',
};

const use = ['treasure.itemUse'];
const thing = (id: string, name: string, tableId: string, more: Record<string, unknown> = {}) => ({ id, name, category: 'gear', refs: { tableId }, ...more });

const PACK = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen Decks', version: '1.0.0' },
  items: [
    thing('heron-deck', 'Deck of herons', 'heron-draws'),
    thing('veiled-deck', 'Deck of drowned moons', 'heron-draws', { startsUnidentified: true, appearsAs: 'Damp cards' }),
    thing('bog-bag', 'Bog bag', 'bog-pulls'),
    thing('odd-idol', 'Odd idol', 'idol-found'),
    thing('odd-scroll', 'Odd scroll', 'scroll-reference'),
    thing('odd-box', 'Odd box', 'box-both'),
    thing('odd-jar', 'Odd jar', 'jar-marked'),
    { id: 'plain-rope', name: 'Plain rope', category: 'gear' },
  ],
  tables: [
    {
      id: 'heron-draws',
      name: 'Heron draws',
      uses: use,
      source: 'Fen Decks, p. 4',
      rows: [
        { key: 'Heron of reeds', result: 'The heron carries one word to a friend.' },
        { key: 'Moon of the drowned', result: 'The drowned moon wakes the eel queen.', gmOnly: true },
        { key: 'Toad king', result: 'The toad king owes you a night.', note: 'The toad king is lying.', gmOnly: ['note'] },
      ],
    },
    { id: 'bog-pulls', name: 'Bog pulls', uses: use, die: 'd4', columns: ['Pulled', 'Weight'], rows: [{ min: 1, max: 2, cells: ['A wet boot', 'Light'] }, { min: 3, max: 4, cells: ['A live eel', 'Heavy'] }] },
    { id: 'idol-found', name: 'Idol found', uses: ['treasure.itemFound'], rows: [{ min: 1, max: 1, result: 'The idol is a cursed tooth.' }] },
    { id: 'scroll-reference', name: 'Scroll reference', uses: ['treasure.itemReference'], rows: [{ min: 1, max: 1, result: 'The scroll names its maker.' }] },
    { id: 'box-both', name: 'Box both', uses: [...use, 'treasure.itemFound'], rows: [{ min: 1, max: 1, result: 'The box holds a tax bill.' }] },
    { id: 'jar-marked', name: 'Jar marked', uses: use, gmOnly: true, rows: [{ min: 1, max: 1, result: 'The jar hides a wasp.' }] },
  ],
};
/** Every word of the tables a player who may draw nothing must not read. */
const WORDS = ['Heron of reeds', 'one word to a friend', 'eel queen', 'Moon of the drowned', 'owes you a night', 'is lying', 'cursed tooth', 'names its maker', 'tax bill', 'wasp'];

/** A campaign using the pack, Player A's character in it, and what gives it one of the pack's things. */
async function fenDecks(ctx: ScenarioContext) {
  const read = readPackJson(JSON.stringify(PACK));
  if (!read.ok) throw new Error(read.message);
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [stash] = await ctx.stored('locations', { campaign_id: campaign.id, kind: 'stash' });
  const onWren: CarrierRef = { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false };
  const inStash: CarrierRef = { campaignId: campaign.id, actorId: null, locationId: String(stash?.id), ownerUserId: null, archived: false };
  const give = async (item: string, carrier: CarrierRef = onWren) => {
    const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item, kind: 'item' });
    const line = await ctx.as('gm', addItem, { carrier, item: { libraryEntryId: String(entry!.id), name: item, category: 'gear', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
    return { id: line.id, carrier };
  };
  return { give, inStash };
}
const table = (ctx: ScenarioContext, who: Who, lineId: string) => ctx.read(who, (db) => loadItemTable(db, lineId));
const row = (ctx: ScenarioContext, who: Who, lineId: string, at: number) => ctx.read(who, (db) => loadItemTableRow(db, lineId, at));
/** Everything these reads tell this person of a thing's table: the names, and each row by its place. */
const allOf = async (ctx: ScenarioContext, who: Who, lineId: string) => readText([await table(ctx, who, lineId), ...(await Promise.all([0, 1, 2, 3].map((at) => row(ctx, who, lineId, at))))]);

export const scenarios: Scenario[] = [
  {
    says: "a deck's holder reads the names of its rows and one row's words at a time, never a row or a note marked for the GM; the GM reads them all",
    mirrors,
    async run(ctx) {
      const { give } = await fenDecks(ctx);
      const deck = await give('heron-deck');
      expect(await table(ctx, 'playerA', deck.id), ctx.side).toEqual({ die: null, rows: [{ at: 0, roll: null, name: 'Heron of reeds' }, { at: 2, roll: null, name: 'Toad king' }] });
      expect(await row(ctx, 'playerA', deck.id, 2), ctx.side).toEqual({ at: 2, roll: null, name: 'Toad king', words: [{ lead: null, text: 'The toad king owes you a night.' }], source: 'Fen Decks, p. 4' });
      expect(await row(ctx, 'playerA', deck.id, 1), `the marked row (${ctx.side})`).toBe('none');
      expect(await row(ctx, 'playerA', deck.id, 9), `no such row (${ctx.side})`).toBe('none');
      expect(leaksIn(await allOf(ctx, 'playerA', deck.id), ['eel queen', 'Moon of the drowned', 'is lying']), ctx.side).toEqual([]);
      expect(leaksIn(await allOf(ctx, 'gm', deck.id), ['eel queen', 'Moon of the drowned', 'is lying']), ctx.side).toHaveLength(3);
    },
  },
  {
    says: "the names come alone: the list holds no row's words",
    mirrors,
    async run(ctx) {
      const { give } = await fenDecks(ctx);
      const deck = await give('heron-deck');
      for (const who of ['playerA', 'gm'] as const) expect(leaksIn(readText(await table(ctx, who, deck.id)), ['one word to a friend', 'owes you a night', 'eel queen']), `${who} (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a table with a die is read with its rolls, and its row's other cells under their columns",
    mirrors,
    async run(ctx) {
      const { give } = await fenDecks(ctx);
      const bag = await give('bog-bag');
      expect(await table(ctx, 'playerA', bag.id), ctx.side).toEqual({ die: 'd4', rows: [{ at: 0, roll: '1–2', name: 'A wet boot' }, { at: 1, roll: '3–4', name: 'A live eel' }] });
      expect(await row(ctx, 'playerA', bag.id, 1), ctx.side).toEqual({ at: 1, roll: '3–4', name: 'A live eel', words: [{ lead: 'Weight', text: 'Heavy' }], source: null });
    },
  },
  {
    says: "an unidentified thing's table is closed to its holder until the GM tells its true name; the GM reads it before",
    mirrors,
    async run(ctx) {
      const { give } = await fenDecks(ctx);
      const deck = await give('veiled-deck');
      expect(await table(ctx, 'playerA', deck.id), `before the name (${ctx.side})`).toBe('none');
      expect(leaksIn(await allOf(ctx, 'playerA', deck.id), WORDS), ctx.side).toEqual([]);
      expect(await table(ctx, 'gm', deck.id), ctx.side).not.toBe('none');
      await ctx.as('gm', tellItem, { line: deck, fact: 'name' });
      expect(await table(ctx, 'playerA', deck.id), `after the name (${ctx.side})`).toMatchObject({ rows: [{ name: 'Heron of reeds' }, { name: 'Toad king' }] });
      expect(await table(ctx, 'playerB', deck.id), ctx.side).toBe('none');
    },
  },
  {
    says: "another player and an outsider read nothing of a thing's table, and nobody holds what lies in the stash but the GM",
    mirrors,
    async run(ctx) {
      const { give, inStash } = await fenDecks(ctx);
      const deck = await give('heron-deck');
      for (const who of ['playerB', 'outsider'] as const) {
        expect(await table(ctx, who, deck.id), `${who} (${ctx.side})`).toBe('none');
        expect(leaksIn(await allOf(ctx, who, deck.id), WORDS), `${who} (${ctx.side})`).toEqual([]);
      }
      const shared = await give('heron-deck', inStash);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(await table(ctx, who, shared.id), `${who}, the stash (${ctx.side})`).toBe('none');
      expect(await table(ctx, 'gm', shared.id), ctx.side).not.toBe('none');
    },
  },
  {
    says: 'a table of what was found, one the GM reads, one marked for the GM, and a thing with no table give the holder nothing; the GM reads only a table of use',
    mirrors,
    async run(ctx) {
      const { give } = await fenDecks(ctx);
      for (const [item, forGm] of [['odd-idol', false], ['odd-scroll', false], ['odd-box', true], ['odd-jar', true], ['plain-rope', false]] as const) {
        const line = await give(item);
        expect(leaksIn(await allOf(ctx, 'playerA', line.id), WORDS), `${item} (${ctx.side})`).toEqual([]);
        expect([await table(ctx, 'playerA', line.id), (await table(ctx, 'gm', line.id)) !== 'none'], `${item} (${ctx.side})`).toEqual(['none', forGm]);
      }
    },
  },
];
