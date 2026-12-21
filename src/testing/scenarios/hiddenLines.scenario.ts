// SC-5, a hidden item's earlier log lines (spec docs/specs/shared-scenarios.md; #1034 and #1033, review of PR 1060
// finding 2; #1062; hard rule 5): once the GM hides what was told of an item, or undoes the tell, the log lines that held
// it then are the GM's. Both directions: no player's read holds the true name, the GM reads every line, and a line made
// after the hide stays the players'. A tell's Undo makes its own line and every line on the item after it (a removal,
// that removal's Undo, a tell made again) the GM's. The item is made with the app's `addItem` command after the GM imports and
// attaches the invented pack, never by the builder, so the database's own copy rule runs; Undo goes through `ctx.undo`.
import { expect } from 'vitest';
import type { LogEvent } from '../../core/events.ts';
import { addItem, moveItem, removeItem, tellItem, untellItem, type CarrierRef, type LineRef } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { STILLED_HERON_RING, inventedPack } from './inventedPack.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.gm_only_event, last in supabase/migrations/20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql, read by the policy "events: read what you may see"',
  test: 'supabase/tests/pack10b-category-sent-back.test.ts C1; supabase/tests/pack10b-fix3.test.ts G1, G2',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

/** The ring's true name: what a tell gives the players, and what no player's read may hold once it is taken back. */
const TRUE_NAME = ['Ring of the stilled heron', 'stilled heron'];

interface Ring {
  campaignId: string;
  lineId: string;
  wren: CarrierRef;
  ash: CarrierRef;
}

/**
 * A campaign using the invented pack, Wren (Player A's) and Ash (Player B's) in it, the GM's add of the stilled heron
 * ring to Wren, then the GM's tell of its name, Player A's removal of it, and the GM's Undo of that removal.
 */
async function toldRemovedAndBack(ctx: ScenarioContext): Promise<Ring> {
  const campaign = await ctx.build.campaign();
  const wrenHandle = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ashHandle = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: inventedPack() });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: STILLED_HERON_RING.id });
  if (!entry) throw new Error(`No entry ${STILLED_HERON_RING.id} in the invented pack (${ctx.side})`);
  const carrier = (id: string, who: Who): CarrierRef => ({ campaignId: campaign.id, actorId: id, locationId: null, ownerUserId: ctx.who(who).userId, archived: false });
  const wren = carrier(wrenHandle.id, 'playerA');
  const ash = carrier(ashHandle.id, 'playerB');
  const line = await ctx.as('gm', addItem, {
    carrier: wren,
    item: { libraryEntryId: String(entry.id), name: STILLED_HERON_RING.name, category: STILLED_HERON_RING.category, weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });
  const ring: Ring = { campaignId: campaign.id, lineId: line.id, wren, ash };
  await ctx.as('gm', tellItem, { line: refOf(ring), fact: 'name' });
  await ctx.as('playerA', removeItem, { line: refOf(ring), qty: 1, of: 1 });
  await ctx.undo('gm', { campaignId: ring.campaignId, eventId: await ringLine(ctx, ring, 'inventory.remove') });
  return ring;
}

/** The ring as a command names it, on Wren (no version: the change does not depend on a copy). */
const refOf = (ring: Ring, carrier: CarrierRef = ring.wren): LineRef => ({ id: ring.lineId, carrier });

/** The newest log line of one type on the ring (the line Undo from the log takes back). */
const ringLine = (ctx: ScenarioContext, ring: Ring, type: string) => newestLine(ctx, { campaignId: ring.campaignId, table: 'inventory_lines', id: ring.lineId }, type);

/** The types of the person's log lines on the ring. */
const typesOn = (events: LogEvent[], ring: Ring) => events.filter((e) => e.targetTable === 'inventory_lines' && e.targetId === ring.lineId).map((e) => e.type);

export const scenarios: Scenario[] = [
  {
    says: "once the GM hides a told item's true name, its earlier lines (told, removed, the removal undone) hold it for no player, the GM reads every line, and a line made after the hide stays the players'",
    mirrors,
    async run(ctx) {
      const ring = await toldRemovedAndBack(ctx);
      // Whatever the Undo put back, the true name is told when the hide comes (told again if the Undo brought the face back).
      const [back] = await ctx.stored('inventory_lines', { id: ring.lineId });
      if (back?.identified === false) await ctx.as('gm', tellItem, { line: refOf(ring), fact: 'name' });
      expect(leaksIn((await logRead(ctx, 'playerA', ring.campaignId)).all, TRUE_NAME), `before the hide, Player A's log holds the true name told then (${ctx.side})`).toEqual(TRUE_NAME);
      await ctx.as('gm', untellItem, { line: refOf(ring), fact: 'name' });
      for (const who of PLAYERS) {
        expect(leaksIn((await logRead(ctx, who, ring.campaignId)).all, TRUE_NAME), `${who} reads no true name after the hide (${ctx.side})`).toEqual([]);
      }
      const gm = await logRead(ctx, 'gm', ring.campaignId);
      expect(typesOn(gm.events, ring), `the GM reads the removal, the tell and the hide (${ctx.side})`).toEqual(expect.arrayContaining(['inventory.remove', 'inventory.tell', 'inventory.untell']));
      expect(leaksIn(gm.all, TRUE_NAME), `the GM's log holds the true name (${ctx.side})`).toEqual(TRUE_NAME);
      // A line after the hide (Player A hands the ring to Ash) stays the players'.
      await ctx.as('playerA', moveItem, { line: refOf(ring), to: ring.ash, qty: 1, of: 1 });
      for (const who of PLAYERS) {
        expect(typesOn((await logRead(ctx, who, ring.campaignId)).events, ring), `${who} reads the move made after the hide (${ctx.side})`).toContain('inventory.move');
      }
    },
  },
  {
    says: "once the GM undoes a tell, its line and the lines made after it (the removal, its Undo, a tell made again) hold the true name for no player, and the GM reads them",
    mirrors,
    async run(ctx) {
      const ring = await toldRemovedAndBack(ctx);
      const firstTell = await ringLine(ctx, ring, 'inventory.tell');
      // On the real database, the removal's Undo puts the line back with a new insert (`undo_restore_drops`), and the copy
      // trigger, `private.copy_item_details`, runs on that insert: a line from an entry that starts unidentified comes back
      // as its face (identified false), as if never told. The first tell's Undo would then be refused ("That's changed
      // since": the line is no longer as the tell left it), so the GM tells the name again first, and the first tell's
      // Undo finds the line told. The stand-in's Undo puts the line back as the log kept it, told (drift line 2026-12-21,
      // #1542), so it needs no second tell; the branch reads the stored line, never the side.
      const [back] = await ctx.stored('inventory_lines', { id: ring.lineId });
      if (back?.identified === false) await ctx.as('gm', tellItem, { line: refOf(ring), fact: 'name' });
      expect(leaksIn((await logRead(ctx, 'playerA', ring.campaignId)).all, TRUE_NAME), `before the tell's Undo, Player A's log holds the true name told then (${ctx.side})`).toEqual(TRUE_NAME);
      await ctx.undo('gm', { campaignId: ring.campaignId, eventId: firstTell });
      for (const who of PLAYERS) {
        const { events, all } = await logRead(ctx, who, ring.campaignId);
        expect(leaksIn(all, TRUE_NAME), `${who} reads no true name after the tell's Undo (${ctx.side})`).toEqual([]);
        const types = typesOn(events, ring);
        expect(types, `${who} reads not the undone tell, nor a tell made after it (${ctx.side})`).not.toContain('inventory.tell');
        expect(types, `${who} reads not the removal made after the tell (${ctx.side})`).not.toContain('inventory.remove');
      }
      const gm = await logRead(ctx, 'gm', ring.campaignId);
      expect(typesOn(gm.events, ring), `the GM reads the tell and the removal (${ctx.side})`).toEqual(expect.arrayContaining(['inventory.tell', 'inventory.remove']));
      expect(leaksIn(gm.all, TRUE_NAME), `the GM's log holds the true name (${ctx.side})`).toEqual(TRUE_NAME);
    },
  },
];
