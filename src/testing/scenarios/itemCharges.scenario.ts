// An unidentified item's charges (#1995; dg-7, hard rule 5): from its making, its line says that it has charges and
// nothing more (no dice, no unit, a count for the GM alone), until its true name or its charges are told; hidden again,
// they go again and the GM keeps the count. Both directions: once told, both players read them. The setting shows
// charges to their holder. The item is made with the app's `addItem` command, so the database's own copy rule runs.
import { expect } from 'vitest';
import { loadLog, loadLogNames } from '../../core/events.ts';
import { setCharges } from '../../modules/inventory/charges.ts';
import { addItem, loadInventory, tellItem, untellItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { INVENTED_PACK, SECRETS, TURNING_EEL_RING, inventedPack } from './inventedPack.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.item_face_data, private.hide_face_charges, public.tell_item, public.untell_item (supabase/migrations/20261226000420_fix_1995_face_charges.sql)',
  test: 'supabase/tests/fix-1995-face-charges.test.ts',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

/** A campaign using the invented pack (over `below`, when given), and the GM's add of the ring with charges to Player A's character. */
async function added(ctx: ScenarioContext, pack: ReadPack = inventedPack(), below: ReadPack | null = null) {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  if (below) await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: await ctx.as('gm', importPack, { pack: below }) });
  const packId = await ctx.as('gm', importPack, { pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: TURNING_EEL_RING.id });
  if (!entry) throw new Error(`No entry ${TURNING_EEL_RING.id} in the invented pack (${ctx.side})`);
  const carrier: CarrierRef = { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false };
  const line = await ctx.as('gm', addItem, {
    carrier,
    item: { libraryEntryId: String(entry.id), name: TURNING_EEL_RING.name, category: TURNING_EEL_RING.category, weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });
  return { campaignId: campaign.id, line: { id: line.id, carrier } };
}

/** What makes the setting hide charges, or leaves it in doubt: each beside a rules set that shows them. */
const HIDES: Record<string, { rules?: Record<string, unknown>; more?: Record<string, unknown> }> = {
  "the set's own optional rule": { rules: { byOption: { 'secret-counts=on': { magicItems: { charges: { hidden: true } } } } } },
  'an option the database cannot tell of, on the set, over one that hides them': {
    rules: { option: 'deep-counts=on' },
    more: { options: [{ id: 'deep-counts', name: 'Deep counts', default: 'on', requires: { 'secret-counts': 'on' }, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }] },
  },
  'a patch on the field': {
    more: { patches: [{ id: 'counts-kept', name: 'Counts kept', byOption: 'secret-counts=on', match: { kind: 'rulesSet' }, change: { 'magicItems.charges.hidden': true } }] },
  },
};

/** The invented pack in a setting that shows charges, "Secret counts" on or off, and `more` that hides them or may. */
function countsPack(choice: 'on' | 'off', { rules = {}, more = {} }: (typeof HIDES)[string]): ReadPack {
  const [set] = INVENTED_PACK.rulesSets;
  const option = { id: 'secret-counts', name: 'Secret counts', default: choice, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] };
  const read = readPackJson(
    JSON.stringify({
      ...INVENTED_PACK,
      ...more,
      rulesSets: [{ ...set, magicItems: { charges: { hidden: false } }, ...rules }],
      options: [option, ...((more.options as unknown[] | undefined) ?? [])],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A pack of one rules set that hides charges, below the invented pack. */
function hidingPack(): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Quiet counts' }, rulesSets: [{ id: 'quiet-counts', name: 'Quiet counts', magicItems: { charges: { hidden: true } } }] }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** The line's charges as this person's device reads them. */
async function chargesRead(ctx: ScenarioContext, who: Who, campaignId: string, lineId: string) {
  const inventory = await ctx.read(who, (db) => loadInventory(db, campaignId));
  const line = inventory?.lines.find((l) => l.id === lineId);
  return { block: line?.details.charges, hidden: line?.chargesHidden, left: line?.chargesLeft };
}

export const scenarios: Scenario[] = [
  {
    says: "no player's read holds the dice or the unit of an unidentified item's charges: its line says only that it has some, their count the GM's",
    mirrors,
    async run(ctx) {
      const { campaignId, line } = await added(ctx);
      for (const who of PLAYERS) {
        expect(await chargesRead(ctx, who, campaignId, line.id), `${who} reads that it has charges (${ctx.side})`).toEqual({ block: {}, hidden: true, left: null });
        const read = await ctx.read(who, async (db, user) => ({
          lines: await loadInventory(db, campaignId),
          log: await loadLog(db, campaignId, { verbose: true }),
          names: await loadLogNames(db, campaignId, user.id),
        }));
        expect(leaksIn(readText(read), SECRETS.eelCharges), `${who} reads nothing of them (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    says: "where the setting shows charges, an item's true name tells its charges and their count; the name hidden again takes both, and the GM keeps the count",
    mirrors,
    async run(ctx) {
      const { campaignId, line } = await added(ctx);
      await ctx.as('gm', tellItem, { line, fact: 'name' });
      await ctx.as('playerA', setCharges, { line, value: 9, hidden: false, roll: '7d9+2 → 9' });
      for (const who of PLAYERS) {
        expect(await chargesRead(ctx, who, campaignId, line.id), `${who} reads them once told (${ctx.side})`).toEqual({ block: TURNING_EEL_RING.charges, hidden: false, left: 9 });
      }
      await ctx.as('gm', untellItem, { line, fact: 'everything' });
      for (const who of PLAYERS) {
        expect(await chargesRead(ctx, who, campaignId, line.id), `${who} reads them no more (${ctx.side})`).toEqual({ block: {}, hidden: true, left: null });
        const log = await ctx.read(who, (db) => loadLog(db, campaignId, { verbose: true }));
        expect(leaksIn(readText(log), SECRETS.eelCharges), `${who}'s log holds them no more (${ctx.side})`).toEqual([]);
      }
      const [stored] = await ctx.stored('inventory_lines', { id: line.id });
      expect(stored!.last_roll, `the roll's words are off the line (${ctx.side})`).toBeNull();
      const [kept] = await ctx.stored('inventory_line_secrets', { id: line.id });
      expect({ total: kept?.charges_total, roll: kept?.last_roll }, `the GM keeps the count (${ctx.side})`).toEqual({ total: 9, roll: '7d9+2 → 9' });
    },
  },
  {
    says: "an item's true name never tells the GM's count where an optional rule, a patch or a doubt may hide charges; with that rule off it does",
    mirrors: { ...mirrors, rule: 'private.charges_hidden_for (supabase/migrations/20261226000000_fix_1994_rules_set_option_off.sql)', test: 'supabase/tests/fix-1994-rules-set-option-off.test.ts' },
    async run(ctx) {
      const told = async (pack: ReadPack, below: ReadPack | null) => {
        const { campaignId, line } = await added(ctx, pack, below);
        await ctx.as('gm', setCharges, { line, value: 5, hidden: true });
        await ctx.as('gm', tellItem, { line, fact: 'name' });
        return chargesRead(ctx, 'playerA', campaignId, line.id);
      };
      for (const [what, more] of Object.entries(HIDES)) {
        const below = more.rules?.option ? hidingPack() : null;
        expect(await told(countsPack('on', more), below), `${what} (${ctx.side})`).toEqual({ block: TURNING_EEL_RING.charges, hidden: true, left: null });
        if (!below) expect(await told(countsPack('off', more), null), `${what}, off (${ctx.side})`).toEqual({ block: TURNING_EEL_RING.charges, hidden: false, left: 5 });
      }
    },
  },
  {
    says: "the Undo of a tell is refused while a count its holder rolled since stands on the item, so the item's dice never stay on a hidden line",
    mirrors: { ...mirrors, rule: 'private.refuse_rolled_untell (supabase/migrations/20261226000420_fix_1995_face_charges.sql)' },
    async run(ctx) {
      const { campaignId, line } = await added(ctx);
      await ctx.as('gm', tellItem, { line, fact: 'name' });
      await ctx.as('playerA', setCharges, { line, value: 9, hidden: false, roll: '7d9+2 → 9' });
      const undo = async (type: string) => {
        const [event] = await ctx.stored('events', { target_id: line.id, type });
        await ctx.undo('gm', { campaignId, eventId: String(event!.id) });
      };
      await expect(undo('inventory.tell'), `refused after the roll (${ctx.side})`).rejects.toThrow("That's changed since. Undo the later change first.");
      expect(await chargesRead(ctx, 'playerA', campaignId, line.id), `nothing changed (${ctx.side})`).toEqual({ block: TURNING_EEL_RING.charges, hidden: false, left: 9 });
      await undo('inventory.setCharges');
      await undo('inventory.tell');
      for (const who of PLAYERS) {
        expect(await chargesRead(ctx, who, campaignId, line.id), `${who} reads them no more (${ctx.side})`).toEqual({ block: {}, hidden: true, left: null });
      }
      const [stored] = await ctx.stored('inventory_lines', { id: line.id });
      expect(leaksIn(JSON.stringify(stored), SECRETS.eelCharges), `the line holds nothing of them (${ctx.side})`).toEqual([]);
    },
  },
];
