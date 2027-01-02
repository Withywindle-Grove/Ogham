// SC-5, a hidden item's earlier log lines (spec docs/specs/shared-scenarios.md; #1034 and #1033, review of PR 1060
// finding 2; #1062; hard rule 5): once the GM hides what was told of an item, or undoes the tell, the log lines that held
// it then are the GM's. Both directions: no player's read holds the true name, the GM reads every line, and a line made
// after the hide stays the players'. A tell's Undo makes its own line and every line on the item after it (a removal and
// that removal's Undo) the GM's. The Undo of a removal gives the item back as it was, told facts included, and a line
// merged into a stack comes back as that stack stands now (#1510). The items are made with the app's `addItem` command
// after the GM imports and attaches the invented pack, never by the builder, so the database's own copy rule runs; Undo
// goes through `ctx.undo`.
import { expect } from 'vitest';
import type { LogEvent } from '../../core/events.ts';
import { addItem, moveItem, removeItem, tellItem, untellItem, type CarrierRef, type LineRef } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { BITTERN_ARROWS, CURLEW_DARTS, STILLED_HERON_RING, inventedPack } from './inventedPack.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.gm_only_event, last in supabase/migrations/20261223040000_fix_1726_log_read_cost.sql, read by the policy "events: read what you may see"',
  test: 'supabase/tests/pack10b-category-sent-back.test.ts C1; supabase/tests/pack10b-fix3.test.ts G1, G2',
};
const mirrorsBack = {
  rule: 'private.copy_item_details, last in supabase/migrations/20261225010000_fix_1510_undo_removal_told.sql',
  test: 'supabase/tests/fix-1510-undo-removal-told.test.ts M3',
};
const mirrorsMerged = {
  rule: 'private.gm_only_event, last in supabase/migrations/20270102001474_fix_1992_merged_line_log.sql',
  test: 'supabase/tests/fix-1992-merged-line-log.test.ts L1, L3, L5, L6, L7',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

/** The ring's true name: what a tell gives the players, and what no player's read may hold once it is taken back. */
const TRUE_NAME = ['Ring of the stilled heron', 'stilled heron'];

interface Party {
  campaignId: string;
  wren: CarrierRef;
  ash: CarrierRef;
  /** The GM's add of one of the invented pack's items to a carrier: the new line's id. */
  give(item: { id: string; name: string; category: string }, to: CarrierRef, qty: number): Promise<string>;
}

interface Ring extends Party {
  lineId: string;
}

/** A campaign using the invented pack, with Wren (Player A's) and Ash (Player B's) in it. */
async function party(ctx: ScenarioContext): Promise<Party> {
  const campaign = await ctx.build.campaign();
  const wrenHandle = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ashHandle = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: inventedPack() });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const carrier = (id: string, who: Who): CarrierRef => ({ campaignId: campaign.id, actorId: id, locationId: null, ownerUserId: ctx.who(who).userId, archived: false });
  return {
    campaignId: campaign.id,
    wren: carrier(wrenHandle.id, 'playerA'),
    ash: carrier(ashHandle.id, 'playerB'),
    async give(item, to, qty) {
      const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item.id });
      if (!entry) throw new Error(`No entry ${item.id} in the invented pack (${ctx.side})`);
      const line = await ctx.as('gm', addItem, {
        carrier: to,
        item: { libraryEntryId: String(entry.id), name: item.name, category: item.category, weightCoin: null, slots: null, stack: 1 },
        qty,
        howGot: 'found',
      });
      return line.id;
    },
  };
}

/**
 * The stilled heron ring on Wren, then the GM's tell of its name, Player A's removal of it, and the GM's Undo of that
 * removal: the ring is back with its true name still told (#1510).
 */
async function toldRemovedAndBack(ctx: ScenarioContext): Promise<Ring> {
  const table = await party(ctx);
  const ring: Ring = { ...table, lineId: await table.give(STILLED_HERON_RING, table.wren, 1) };
  await ctx.as('gm', tellItem, { line: refOf(ring), fact: 'name' });
  await ctx.as('playerA', removeItem, { line: refOf(ring), qty: 1, of: 1 });
  await ctx.undo('gm', { campaignId: ring.campaignId, eventId: await ringLine(ctx, ring, 'inventory.remove') });
  const [back] = await ctx.stored('inventory_lines', { id: ring.lineId });
  expect({ identified: back?.identified, name: back?.name }, `the removal's Undo brings the ring back told (${ctx.side})`).toEqual({ identified: true, name: STILLED_HERON_RING.name });
  return ring;
}

/** The ring as a command names it, on Wren (no version: the change does not depend on a copy). */
const refOf = (ring: Ring, carrier: CarrierRef = ring.wren): LineRef => ({ id: ring.lineId, carrier });

/** The newest log line of one type on a line (the line Undo from the log takes back). */
const lineOn = (ctx: ScenarioContext, campaignId: string, id: string, type: string) => newestLine(ctx, { campaignId, table: 'inventory_lines', id }, type);
const ringLine = (ctx: ScenarioContext, ring: Ring, type: string) => lineOn(ctx, ring.campaignId, ring.lineId, type);

/** The types of the person's log lines on the ring. */
const typesOn = (events: LogEvent[], ring: Ring) => events.filter((e) => e.targetTable === 'inventory_lines' && e.targetId === ring.lineId).map((e) => e.type);

/**
 * Six of an item (arrows) on Wren and two on Ash, both told their true name, the two then handed to Wren: one stack of eight. With
 * `toldAgain`, the stack's tell is undone and made again before the two are handed over.
 */
async function toldAndMerged(ctx: ScenarioContext, partFirst: boolean, { toldAgain = false, item = BITTERN_ARROWS as { id: string; name: string; category: string } } = {}) {
  const table = await party(ctx);
  const stack = await table.give(item, table.wren, 6);
  const part = await table.give(item, table.ash, 2);
  const tells = [
    { id: stack, carrier: table.wren },
    { id: part, carrier: table.ash },
  ];
  for (const line of partFirst ? [...tells].reverse() : tells) await ctx.as('gm', tellItem, { line, fact: 'name' });
  if (toldAgain) {
    await ctx.undo('gm', { campaignId: table.campaignId, eventId: await lineOn(ctx, table.campaignId, stack, 'inventory.tell') });
    await ctx.as('gm', tellItem, { line: tells[0]!, fact: 'name' });
  }
  await ctx.as('playerB', moveItem, { line: { id: part, carrier: table.ash }, to: table.wren, qty: 2, of: 2 });
  expect(await ctx.stored('inventory_lines', { id: part }), `the two arrows joined the stack (${ctx.side})`).toEqual([]);
  return { campaignId: table.campaignId, wren: table.wren, stack, part };
}

/** The items whose tell a person reads in the log. */
const tellsRead = async (ctx: ScenarioContext, who: Who, campaignId: string) =>
  (await logRead(ctx, who, campaignId)).events.filter((e) => e.type === 'inventory.tell').map((e) => e.targetId);
/** The newest Undo on a line. */
const undoOn = async (ctx: ScenarioContext, campaignId: string, id: string) => {
  const undone = (await logRead(ctx, 'gm', campaignId)).events.filter((e) => e.targetId === id && e.revertsEventId);
  return undone.sort((a, b) => b.seq - a.seq)[0]!.id;
};

export const scenarios: Scenario[] = [
  {
    says: "once the GM hides a told item's true name, its earlier lines (told, removed, the removal undone) hold it for no player, the GM reads every line, and a line made after the hide stays the players'",
    mirrors,
    async run(ctx) {
      const ring = await toldRemovedAndBack(ctx);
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
    says: 'once the GM undoes a tell, its line and the lines made after it (the removal, its Undo) hold the true name for no player, and the GM reads them',
    mirrors,
    async run(ctx) {
      const ring = await toldRemovedAndBack(ctx);
      expect(leaksIn((await logRead(ctx, 'playerA', ring.campaignId)).all, TRUE_NAME), `before the tell's Undo, Player A's log holds the true name told then (${ctx.side})`).toEqual(TRUE_NAME);
      await ctx.undo('gm', { campaignId: ring.campaignId, eventId: await ringLine(ctx, ring, 'inventory.tell') });
      for (const who of PLAYERS) {
        const { events, all } = await logRead(ctx, who, ring.campaignId);
        expect(leaksIn(all, TRUE_NAME), `${who} reads no true name after the tell's Undo (${ctx.side})`).toEqual([]);
        const types = typesOn(events, ring);
        expect(types, `${who} reads not the undone tell (${ctx.side})`).not.toContain('inventory.tell');
        expect(types, `${who} reads not the removal made after the tell (${ctx.side})`).not.toContain('inventory.remove');
      }
      const gm = await logRead(ctx, 'gm', ring.campaignId);
      expect(typesOn(gm.events, ring), `the GM reads the tell and the removal (${ctx.side})`).toEqual(expect.arrayContaining(['inventory.tell', 'inventory.remove']));
      expect(leaksIn(gm.all, TRUE_NAME), `the GM's log holds the true name (${ctx.side})`).toEqual(TRUE_NAME);
    },
  },
  {
    says: "a told line merged into a told stack comes back, when the GM undoes the move, as the stack stands: told while the stack is told, and with nothing told once the stack's tell is undone",
    mirrors: mirrorsBack,
    async run(ctx) {
      for (const tellUndone of [false, true]) {
        const table = await party(ctx);
        const stack = await table.give(BITTERN_ARROWS, table.wren, 6);
        await ctx.as('gm', tellItem, { line: { id: stack, carrier: table.wren }, fact: 'name' });
        const part = await table.give(BITTERN_ARROWS, table.ash, 2);
        await ctx.as('gm', tellItem, { line: { id: part, carrier: table.ash }, fact: 'name' });
        await ctx.as('playerB', moveItem, { line: { id: part, carrier: table.ash }, to: table.wren, qty: 2, of: 2 });
        expect(await ctx.stored('inventory_lines', { id: part }), `the two arrows joined the stack (${ctx.side})`).toEqual([]);
        if (tellUndone) await ctx.undo('gm', { campaignId: table.campaignId, eventId: await lineOn(ctx, table.campaignId, stack, 'inventory.tell') });
        await ctx.undo('gm', { campaignId: table.campaignId, eventId: await lineOn(ctx, table.campaignId, stack, 'inventory.move') });
        const [back] = await ctx.stored('inventory_lines', { id: part });
        expect({ qty: back?.qty, identified: back?.identified, name: back?.name }, `the two arrows, the stack's tell ${tellUndone ? 'undone' : 'standing'} (${ctx.side})`).toEqual({
          qty: 2, identified: !tellUndone, name: tellUndone ? BITTERN_ARROWS.appearsAs : BITTERN_ARROWS.name,
        });
        for (const who of PLAYERS) {
          const told = leaksIn((await logRead(ctx, who, table.campaignId)).all, [BITTERN_ARROWS.name]);
          expect(told, `${who}'s log, the stack's tell ${tellUndone ? 'undone' : 'standing'} (${ctx.side})`).toEqual(tellUndone ? [] : [BITTERN_ARROWS.name]);
        }
      }
    },
  },
  {
    says: "once the GM undoes a stack's tell, the log lines of a line merged into it hold the true name for no player, whichever of the two was told first; the GM reads them, and the Undo of that Undo gives them back",
    mirrors: mirrorsMerged,
    async run(ctx) {
      for (const partFirst of [true, false]) {
        const { campaignId, stack, part } = await toldAndMerged(ctx, partFirst);
        const order = `the ${partFirst ? 'part' : 'stack'} told first (${ctx.side})`;
        const before = await tellsRead(ctx, 'playerB', campaignId);
        expect(before, `Player B reads both tells before, ${order}`).toEqual(expect.arrayContaining([stack, part]));
        await ctx.undo('gm', { campaignId, eventId: await lineOn(ctx, campaignId, stack, 'inventory.tell') });
        for (const who of PLAYERS) {
          expect(leaksIn((await logRead(ctx, who, campaignId)).all, [BITTERN_ARROWS.name]), `${who} reads no true name, ${order}`).toEqual([]);
          expect(await tellsRead(ctx, who, campaignId), `${who} reads neither tell, ${order}`).toEqual([]);
        }
        expect(await tellsRead(ctx, 'gm', campaignId), `the GM reads both tells, ${order}`).toEqual(expect.arrayContaining([stack, part]));
        await ctx.undo('gm', { campaignId, eventId: await undoOn(ctx, campaignId, stack) });
        for (const who of PLAYERS) expect((await tellsRead(ctx, who, campaignId)).sort(), `${who} reads both tells again, ${order}`).toEqual([...before].sort());
      }
    },
  },
  {
    says: "a part split off a stack, handed back and made again by the GM's Undo comes back with nothing told once the stack's tell is undone, and no player's log holds the true name, also after two more Undos",
    mirrors: { ...mirrorsMerged, test: 'supabase/tests/fix-1992-merged-line-log.test.ts L10, L12' },
    async run(ctx) {
      const table = await party(ctx);
      const { campaignId } = table;
      const stack = await table.give(BITTERN_ARROWS, table.wren, 8);
      const part = (await ctx.as('playerA', moveItem, { line: { id: stack, carrier: table.wren }, to: table.ash, qty: 2, of: 8 })).id;
      await ctx.as('gm', tellItem, { line: { id: part, carrier: table.ash }, fact: 'name' });
      await ctx.as('gm', tellItem, { line: { id: stack, carrier: table.wren }, fact: 'name' });
      await ctx.as('playerB', moveItem, { line: { id: part, carrier: table.ash }, to: table.wren, qty: 2, of: 2 });
      expect(await ctx.stored('inventory_lines', { id: part }), `the part joined the stack (${ctx.side})`).toEqual([]);
      const move = await lineOn(ctx, campaignId, stack, 'inventory.move');
      const noneReads = async (when: string) => {
        for (const who of PLAYERS) expect(leaksIn((await logRead(ctx, who, campaignId)).all, [BITTERN_ARROWS.name]), `${who}, ${when} (${ctx.side})`).toEqual([]);
      };
      await ctx.undo('gm', { campaignId, eventId: await lineOn(ctx, campaignId, stack, 'inventory.tell') });
      await noneReads('the tell undone');
      for (let more = 0; more < 2; more += 1) await ctx.undo('gm', { campaignId, eventId: await undoOn(ctx, campaignId, stack) });
      await noneReads('undone again');
      await ctx.undo('gm', { campaignId, eventId: move });
      const [back] = await ctx.stored('inventory_lines', { id: part });
      expect({ qty: back?.qty, identified: back?.identified, name: back?.name }, `the part made again (${ctx.side})`).toEqual({ qty: 2, identified: false, name: BITTERN_ARROWS.appearsAs });
      await noneReads('the part made again');
    },
  },
  {
    says: "what more was told of a stack after a merge, once undone, takes no older log line of the merged line from the players; nor does a tell undone and made again before the merge",
    mirrors: mirrorsMerged,
    async run(ctx) {
      const later = await toldAndMerged(ctx, true, { item: CURLEW_DARTS });
      await ctx.as('gm', tellItem, { line: { id: later.stack, carrier: later.wren }, fact: 'everything' });
      await ctx.undo('gm', { campaignId: later.campaignId, eventId: await lineOn(ctx, later.campaignId, later.stack, 'inventory.tell') });
      const earlier = await toldAndMerged(ctx, true, { toldAgain: true });
      for (const { campaignId, part } of [later, earlier]) {
        for (const who of PLAYERS) expect(await tellsRead(ctx, who, campaignId), `${who} still reads the part's tell (${ctx.side})`).toContain(part);
      }
    },
  },
];
