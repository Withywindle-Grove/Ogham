// SC-2, an unidentified item's face (spec docs/specs/shared-scenarios.md; K22a, MG-4 ⚑ 1, #1034; hard rule 5): a line
// the GM adds from a pack entry that starts unidentified is stored as its face at its making, and no read of a player's
// (the Player tab's lines, the log and its names) holds its true name or true category. Both directions: the players
// read the face, and a plain item reads its own name. The items are made with the app's `addItem` command, never the
// builder, so the database's own copy rule (private.copy_item_details) runs.
import { expect } from 'vitest';
import { loadLog, loadLogNames } from '../../core/events.ts';
import { addItem, loadInventory, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { HOODED_LANTERN, REED_WARBLER_RING, SECRETS, STILLED_HERON_RING, inventedPack } from './inventedPack.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.copy_item_details (supabase/migrations/20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql; K22a, 20261122100000_k22_unidentified_face.sql)',
  test: 'supabase/tests/pack10b-fix3.test.ts F1 to F4; supabase/tests/pack10b-category-sent-back.test.ts A1, A2',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

type Pack = { id: string; name: string; category: string };

const REED_PIPE = { id: 'pipe-01', name: 'Pipe of the reed bed', category: 'pipe', appearsAs: 'Hollow reed' };

/** A pack whose category starts unidentified only under an option, by that option's default. */
function packWithOption(choice: 'on' | 'off'): ReadPack {
  const pipes = { id: 'pipe', name: 'Pipes', singular: 'Pipe' };
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Heronmere Pipes', version: '1.0.0' },
      options: [{ id: 'quiet-pipes', name: 'Quiet pipes', default: choice, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
      rulesSets: [{ id: 'pipe-rules', name: 'Pipe rules', itemCategories: [pipes], byOption: { 'quiet-pipes=on': { itemCategories: [{ ...pipes, unidentified: true }] } } }],
      items: [REED_PIPE],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A campaign using the invented pack (or the pack given), Player A's character in it, and the GM's add of one of the pack's items to it. */
async function added(ctx: ScenarioContext, item: Pack, pack: ReadPack = inventedPack()): Promise<{ campaignId: string; lineId: string }> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item.id });
  if (!entry) throw new Error(`No entry ${item.id} in the invented pack (${ctx.side})`);
  const carrier: CarrierRef = { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false };
  // What the GM's device sends: the true name and category. The database makes the line's face itself.
  const line = await ctx.as('gm', addItem, {
    carrier,
    item: { libraryEntryId: String(entry.id), name: item.name, category: item.category, weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });
  return { campaignId: campaign.id, lineId: line.id };
}

/** Everything a person reads of the campaign's items: the Player tab's lines, the log (every level) and the log's names. */
async function everythingRead(ctx: ScenarioContext, who: Who, campaignId: string): Promise<string> {
  const read = await ctx.read(who, async (db, user) => ({
    lines: await loadInventory(db, campaignId),
    log: await loadLog(db, campaignId, { verbose: true }),
    names: await loadLogNames(db, campaignId, user.id),
  }));
  return readText(read);
}

/** The name each player reads on the Player tab for the line. */
async function playerLineName(ctx: ScenarioContext, who: Who, campaignId: string, lineId: string): Promise<string | undefined> {
  const inventory = await ctx.read(who, (db) => loadInventory(db, campaignId));
  return inventory?.lines.find((line) => line.id === lineId)?.name;
}

export const scenarios: Scenario[] = [
  {
    says: 'an item from an entry that starts unidentified is stored as its face at its making: not identified, its look and what they notice, the face\'s category, and nothing of its truth',
    mirrors,
    async run(ctx) {
      const { lineId } = await added(ctx, STILLED_HERON_RING);
      const [line] = await ctx.stored('inventory_lines', { id: lineId });
      expect(line, `the line is stored (${ctx.side})`).toBeDefined();
      expect(
        { identified: line!.identified, name: line!.name, appearsAs: line!.appears_as, noticed: line!.noticed, category: line!.category, copy: (line!.item_data as { category?: unknown }).category },
        `the stored line is the face (${ctx.side})`,
      ).toEqual({ identified: false, name: STILLED_HERON_RING.appearsAs, appearsAs: STILLED_HERON_RING.appearsAs, noticed: STILLED_HERON_RING.noticed, category: 'ring', copy: 'ring' });
      expect(leaksIn(JSON.stringify(line), SECRETS.ring), `the stored line holds nothing of the truth (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "no player's read holds an unidentified item's true name or true category: both players read its face on the Player tab, and the log and its names hold only the face",
    mirrors,
    async run(ctx) {
      const { campaignId, lineId } = await added(ctx, STILLED_HERON_RING);
      for (const who of PLAYERS) {
        expect(await playerLineName(ctx, who, campaignId, lineId), `${who} reads the face's name (${ctx.side})`).toBe(STILLED_HERON_RING.appearsAs);
        expect(leaksIn(await everythingRead(ctx, who, campaignId), SECRETS.ring), `${who} reads nothing of the truth (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    says: "an unidentified magic item with no look of its own is named by its face's word while \"magic\" is hidden, and no player's read holds its true name or true category",
    mirrors,
    async run(ctx) {
      const { campaignId, lineId } = await added(ctx, REED_WARBLER_RING);
      const [line] = await ctx.stored('inventory_lines', { id: lineId });
      expect(
        { identified: line!.identified, name: line!.name, category: line!.category, copy: (line!.item_data as { category?: unknown }).category },
        `the stored line is the face, named by its word (${ctx.side})`,
      ).toEqual({ identified: false, name: 'Ring', category: 'ring', copy: 'ring' });
      for (const who of PLAYERS) {
        expect(await playerLineName(ctx, who, campaignId, lineId), `${who} reads the face's word (${ctx.side})`).toBe('Ring');
        expect(leaksIn(await everythingRead(ctx, who, campaignId), SECRETS.warblerRing), `${who} reads nothing of the truth (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    says: "a category marked unidentified by an option in play: the item is stored as its face, and as itself while the option is off",
    mirrors: {
      rule: 'private.unidentified_categories (supabase/migrations/20261225160000_audit_70_categories_in_play.sql)',
      test: 'supabase/tests/audit-70-categories-in-play.test.ts',
    },
    async run(ctx) {
      const hidden = await added(ctx, REED_PIPE, packWithOption('on'));
      const [face] = await ctx.stored('inventory_lines', { id: hidden.lineId });
      expect({ identified: face!.identified, name: face!.name }, `the option on: the face (${ctx.side})`).toEqual({ identified: false, name: 'Hollow reed' });
      for (const who of PLAYERS) {
        expect(leaksIn(await everythingRead(ctx, who, hidden.campaignId), ['Pipe of the reed bed']), `${who} reads nothing of the truth (${ctx.side})`).toEqual([]);
      }
      const plain = await added(ctx, REED_PIPE, packWithOption('off'));
      const [line] = await ctx.stored('inventory_lines', { id: plain.lineId });
      expect({ identified: line!.identified, name: line!.name }, `the option off: the item itself (${ctx.side})`).toEqual({ identified: true, name: REED_PIPE.name });
    },
  },
  {
    says: 'a plain item from the pack is stored identified, as itself, and both players read its own name',
    mirrors,
    async run(ctx) {
      const { campaignId, lineId } = await added(ctx, HOODED_LANTERN);
      const [line] = await ctx.stored('inventory_lines', { id: lineId });
      expect(
        { identified: line!.identified, name: line!.name, appearsAs: line!.appears_as, category: line!.category },
        `the stored line is the item itself (${ctx.side})`,
      ).toEqual({ identified: true, name: HOODED_LANTERN.name, appearsAs: '', category: HOODED_LANTERN.category });
      for (const who of PLAYERS) {
        expect(await playerLineName(ctx, who, campaignId, lineId), `${who} reads its own name (${ctx.side})`).toBe(HOODED_LANTERN.name);
      }
    },
  },
];
