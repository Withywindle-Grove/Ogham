// The parts of an unidentified item its face leaves out (#2047; K22a, hard rule 5): the face holds only the parts on its
// list, so a part that says what the item is, or one the app has no word for, reaches no player until it may be known.
// How it recharges comes with its charges or its true name; every other part once nothing is hidden. Both directions:
// what the thing looks like and weighs is read from its making, and once told everything is. The item is made with the
// app's `addItem` command, so the database's own copy rule runs.
import { expect } from 'vitest';
import { loadLog, loadLogNames } from '../../core/events.ts';
import { loadRecharging } from '../../modules/expedition/recharging.ts';
import { recharge as addCharges, setCharges } from '../../modules/inventory/charges.ts';
import { addItem, loadInventory, tellItem, untellItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { SECRETS, SLEEPING_BITTERN_RING, WADING_CRAKE_RING, inventedPack } from './inventedPack.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.face_keys, private.late_parts, private.item_face_data, public.tell_item, public.untell_item (supabase/migrations/20261226020620_fix_2047_face_parts.sql)',
  test: 'supabase/tests/fix-2047-face-parts.test.ts',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];
const { blurb, recharge, marshLore } = SLEEPING_BITTERN_RING;

/** A campaign using the invented pack, and the GM's add of the ring to Player A's character. */
async function added(ctx: ScenarioContext, ring: { id: string; name: string; category: string } = SLEEPING_BITTERN_RING) {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: inventedPack() });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: ring.id });
  if (!entry) throw new Error(`No entry ${ring.id} in the invented pack (${ctx.side})`);
  const carrier: CarrierRef = { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false };
  const line = await ctx.as('gm', addItem, {
    carrier,
    item: { libraryEntryId: String(entry.id), name: ring.name, category: ring.category, weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });
  return { campaignId: campaign.id, line: { id: line.id, carrier } };
}

/** What this person's device reads of the line's copy of the item. */
async function copyRead(ctx: ScenarioContext, who: Who, campaignId: string, lineId: string): Promise<Record<string, unknown>> {
  const inventory = await ctx.read(who, (db) => loadInventory(db, campaignId));
  return inventory?.lines.find((l) => l.id === lineId)?.details ?? {};
}

/** The left-out parts named in what a person reads of the line, the log and its names. */
async function leaks(ctx: ScenarioContext, who: Who, campaignId: string) {
  const read = await ctx.read(who, async (db, user) => ({
    lines: await loadInventory(db, campaignId),
    log: await loadLog(db, campaignId, { verbose: true }),
    names: await loadLogNames(db, campaignId, user.id),
  }));
  return leaksIn(readText(read), SECRETS.bitternRing);
}

export const scenarios: Scenario[] = [
  {
    says: "no player reads a part of an unidentified item that its face leaves out, one the app has no word for included; its look and its weight they read, and the GM's timed recharges still find it",
    mirrors,
    async run(ctx) {
      const { campaignId, line } = await added(ctx);
      for (const who of PLAYERS) {
        expect(await copyRead(ctx, who, campaignId, line.id), `${who} reads the face (${ctx.side})`).toEqual({
          id: SLEEPING_BITTERN_RING.id,
          category: 'ring',
          looks: SLEEPING_BITTERN_RING.looks,
          weightCoin: SLEEPING_BITTERN_RING.weightCoin,
          charges: {},
        });
        expect(await leaks(ctx, who, campaignId), `${who} reads nothing of the rest (${ctx.side})`).toEqual([]);
        expect(await ctx.read(who, (db) => loadRecharging(db, campaignId)), `${who} is told of no recharge (${ctx.side})`).toEqual([]);
      }
      const found = await ctx.read('gm', (db) => loadRecharging(db, campaignId));
      expect(found.map((r) => [r.lineId, r.recharge]), `the GM's timed recharges (${ctx.side})`).toEqual([[line.id, recharge]]);
    },
  },
  {
    says: 'how an item recharges comes with its charges, the other parts only once nothing of it is hidden; hidden again, they all go',
    mirrors,
    async run(ctx) {
      const { campaignId, line } = await added(ctx);
      await ctx.as('gm', tellItem, { line, fact: 'charges' });
      for (const who of PLAYERS) {
        const copy = await copyRead(ctx, who, campaignId, line.id);
        expect(copy.recharge, `${who} reads how it recharges (${ctx.side})`).toEqual(recharge);
        expect([copy.blurb, copy.marshLore], `${who} reads no other part yet (${ctx.side})`).toEqual([undefined, undefined]);
      }
      await ctx.as('gm', tellItem, { line, fact: 'everything' });
      for (const who of PLAYERS) {
        expect(await copyRead(ctx, who, campaignId, line.id), `${who} reads every part (${ctx.side})`).toMatchObject({ blurb, recharge, marshLore });
      }
      await ctx.as('gm', untellItem, { line, fact: 'everything' });
      for (const who of PLAYERS) expect(await leaks(ctx, who, campaignId), `${who} reads them no more (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the Undo of a tell is refused while a recharge by the item's own dice since stands on it, and not for a roll of other dice",
    mirrors: { ...mirrors, rule: 'the trigger refuse_recharged_untell (supabase/migrations/20261226020620_fix_2047_face_parts.sql)' },
    async run(ctx) {
      const { campaignId, line } = await added(ctx, WADING_CRAKE_RING);
      await ctx.as('gm', setCharges, { line, value: 2, hidden: false });
      const undo = async (type: string) => {
        const lines = await ctx.stored('events', { target_id: line.id, type });
        await ctx.undo('gm', { campaignId, eventId: String([...lines].sort((a, b) => Number(b.seq) - Number(a.seq))[0]!.id) });
      };
      const wordsRead = (who: Who) => ctx.read(who, async (db) => (await db.from('inventory_lines').select('last_roll').eq('id', line.id)).data?.[0]?.last_roll ?? null);
      await ctx.as('gm', tellItem, { line, fact: 'name' });
      await ctx.as('gm', addCharges, { line, amount: 13, hidden: false, roll: '6d13 → 13' });
      await expect(undo('inventory.tell'), `refused after the recharge (${ctx.side})`).rejects.toThrow("That's changed since. Undo the later change first.");
      await undo('inventory.recharge');
      await undo('inventory.tell');
      for (const who of PLAYERS) expect([await wordsRead(who), (await copyRead(ctx, who, campaignId, line.id)).recharge], `${who} reads no dice (${ctx.side})`).toEqual([null, undefined]);
      await ctx.as('gm', tellItem, { line, fact: 'name' });
      await ctx.as('gm', addCharges, { line, amount: 3, hidden: false, roll: '2d4 → 3' });
      await undo('inventory.tell');
      for (const who of PLAYERS) expect(await wordsRead(who), `${who} still reads the other roll (${ctx.side})`).toBe('2d4 → 3');
    },
  },
];
