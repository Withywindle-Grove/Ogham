// Part of a stack, and Destroy at a place (M5 of the Scene build, #1659; docs/specs/scene-build.md, SB9; hard rule 5).
// The first scenario is the leak: how many a treasure had, how many are left there and what was destroyed are the GM's
// alone. The rest: a stack given in parts, to an animal companion too; a give refused with how many are left; Send all
// to the party stash as one change; Destroy and its Undo; and the units as they come back. Every name is invented.
import { expect } from 'vitest';
import { loadLog } from '../../core/events.ts';
import { findOf, giveFind, goneUnits, sendOf, undoFind } from '../../modules/expedition/findSend.ts';
import type { HoardRow } from '../../modules/expedition/hoard.ts';
import { ALL, destroyTreasure, leftOf, loadDestroyed, unitKey, type RowUnits } from '../../modules/expedition/hoardUnits.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021544_m5_1659_part_of_a_stack.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m5-1659-part-of-a-stack.test.ts' });

const thing = (entry: number, text: string, qty: number): HoardRow => ({ kind: 'thing', entry, text, itemId: null, worth: null, valuedAs: 'lot', qty, magic: null, noticed: null }) as HoardRow;
export const ARROWS = thing(0, 'Reed arrows', 12);
const LETTERS = thing(1, 'Damp letters', 3);
export const COIN = { kind: 'coin', entry: 2, text: '34 herons', amounts: [], coins: { heron: 34 }, readAs: null, notCoins: [] } as HoardRow;
const HOARD = [ARROWS, LETTERS, COIN];
export const arrows = (qty: number): RowUnits => ({ key: '0:thing', qty, of: 12 });
export const letters = (qty: number): RowUnits => ({ key: '1:thing', qty, of: 3 });

export interface Mill {
  campaign: CampaignHandle;
  wren: CharacterHandle;
  ash: CharacterHandle;
  mule: CharacterHandle;
  mill: PlaceHandle;
}

/** A campaign that counts its coin in herons and gulls, Wren (Player A's) with a mule, Ash (Player B's), and the place with the hoard. */
export async function atTheMill(ctx: ScenarioContext): Promise<Mill> {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'reed-rules', name: 'Reed rules', version: '1.0.0', kind: 'adventure' }, adventureHooks: [{ id: 'mill', name: 'The mill', text: 'The wheel turns.', pays: 'Nothing' }] }));
  if (!read.ok) throw new Error(read.message);
  read.pack.entries.push({ kind: 'rulesSet', packEntryId: 'reed-rules', name: 'Reed rules', data: { id: 'reed-rules', name: 'Reed rules', currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }, { key: 'gull', label: 'gulls', valueInBase: 10 }] } });
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const mule = await ctx.build.character(campaign, { owner: 'playerA', name: 'Thistledown the mule', kind: 'animal' });
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const mill = await ctx.build.place(campaign, { name: 'The Drowned Mill', players_name: 'The old mill' });
  return { campaign, wren, ash, mule, mill };
}

/** The GM sends these rows, or `take` of each, to a carrier (null: the party stash). */
export const send = (ctx: ScenarioContext, m: Mill, to: CharacterHandle | null, rows: HoardRow[], take: (units: RowUnits) => number = ALL) =>
  ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: to?.id ?? null, placeId: m.mill.id, ...sendOf(rows, new Map(), take) });
export const destroy =(ctx: ScenarioContext, m: Mill, units: RowUnits, name: string) => ctx.as('gm', destroyTreasure, { campaignId: m.campaign.id, placeId: m.mill.id, units, name });
const undoSend = (ctx: ScenarioContext, m: Mill, eventId: string) => ctx.as('gm', undoFind, { campaignId: m.campaign.id, eventId });

/** How many of each row a person's device reads as left at the mill: the arrows, the letters, the coin. */
export const left = (ctx: ScenarioContext, who: Who, m: Mill) =>
  ctx.read(who, async (db) => {
    const log = await loadLog(db, m.campaign.id, { verbose: true });
    const gone = goneUnits(log!.events, (await loadDestroyed(db, m.campaign.id))!, m.mill.id);
    return ['0:thing', '1:thing', '2:coin'].map((key, i) => leftOf(gone)({ key, qty: 0, of: [12, 3, 34][i]!, ...(key === '2:coin' ? { coin: 'heron' } : {}) }));
  });
/** What a carrier holds: its things by name and count. */
const holds = async (ctx: ScenarioContext, by: Record<string, unknown>) => (await ctx.stored('inventory_lines', by)).map((l) => [l.name, l.qty]).sort();

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. After a part given and a part destroyed, no player's device reads how many the treasure had, how
    // many went of each row, that anything was destroyed or its name: not from the log, its names, or the table itself.
    // The GM's reads all of it.
    says: 'keeps how many were there, and what was destroyed, to the GM',
    mirrors: mirrors('policy "place units gone: the GM reads"; public.give_find'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      await send(ctx, m, m.wren, [ARROWS], () => 5);
      await destroy(ctx, m, letters(2), 'Damp letters');
      const secrets = ['"of"', '"units"', '"rows"', '0:thing', 'Damp letters', 'find.destroy', 'place_units_gone', m.mill.id];
      for (const who of ['playerA', 'playerB'] as const) {
        const log = await logRead(ctx, who, m.campaign.id);
        expect(log.all, `${who} reads the give (${ctx.side})`).toContain('Reed arrows');
        const table = await ctx.read(who, (db) => loadDestroyed(db, m.campaign.id));
        expect([who, leaksIn(log.all, secrets), table]).toEqual([who, [], []]);
      }
      const gm = await logRead(ctx, 'gm', m.campaign.id);
      expect(leaksIn(readText(gm.all) + gm.all, secrets)).toEqual(secrets);
      expect(await left(ctx, 'gm', m)).toEqual([7, 1, 34]);
    },
  },
  {
    // Purpose: what is not given stays where it was. Five of twelve arrows go to Wren and three to her mule; four are left,
    // each has only what was given, and the GM's record of each send says how many of each row went.
    says: 'gives part of a stack to one, part to an animal companion, and keeps the rest',
    mirrors: mirrors('public.give_find'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      await send(ctx, m, m.wren, [ARROWS], () => 5);
      await send(ctx, m, m.mule, [ARROWS], () => 3);
      expect(await holds(ctx, { actor_id: m.wren.id })).toEqual([['Reed arrows', 5]]);
      expect(await holds(ctx, { actor_id: m.mule.id })).toEqual([['Reed arrows', 3]]);
      expect(await left(ctx, 'gm', m)).toEqual([4, 3, 34]);
      const { events } = await logRead(ctx, 'gm', m.campaign.id);
      const sends = events.filter((e) => e.targetTable === 'places').map(findOf).filter((f) => f !== null && f.units.length > 0);
      expect(sends.map((f) => f!.units).sort((a, b) => a[0]!.qty - b[0]!.qty)).toEqual([[arrows(3)], [arrows(5)]]);
    },
  },
  {
    // Purpose: a give of more than is left is refused with how many are left, and nothing is written; so is a give of a
    // stack all gone, and one more of a coin than is left. A row sent before counts were kept went whole.
    says: 'refuses more than is left, and says how many',
    mirrors: mirrors('private.check_units_left'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      await send(ctx, m, m.wren, [ARROWS, COIN], (units) => units.of - 4);
      await expect(send(ctx, m, m.ash, [ARROWS], () => 5)).rejects.toThrow('Only 4 left.');
      await expect(send(ctx, m, m.ash, [COIN])).rejects.toThrow('Only 4 left.');
      expect(await holds(ctx, { actor_id: m.ash.id })).toEqual([]);
      await send(ctx, m, m.ash, [ARROWS], () => 4);
      await expect(send(ctx, m, m.ash, [ARROWS], () => 1)).rejects.toThrow('None left. It was given or destroyed already.');
      const old = { campaignId: m.campaign.id, to: m.ash.id, placeId: m.mill.id, things: [{ name: 'Damp letters', qty: 3 }], coins: {} };
      await ctx.as('gm', giveFind, { ...old, rows: ['1:thing'] });
      await expect(send(ctx, m, m.ash, [LETTERS], () => 1)).rejects.toThrow('None left. It was given or destroyed already.');
      expect(await left(ctx, 'gm', m)).toEqual([0, 0, 4]);
    },
  },
  {
    // Purpose: an animal companion carries things, not coin (it has no purse): a give of coin to one is refused with the
    // reason, and nothing of that give is written.
    says: 'gives an animal companion no coin',
    mirrors: mirrors('public.give_find'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      await expect(send(ctx, m, m.mule, [ARROWS, COIN])).rejects.toThrow("An animal can't carry coin. Give it to someone else.");
      expect(await holds(ctx, { actor_id: m.mule.id })).toEqual([]);
      expect(await left(ctx, 'gm', m)).toEqual([12, 3, 34]);
    },
  },
  {
    // Purpose: Send all to party stash is one logged change: what is left of every row, in one request with one line in the
    // GM's record. One Undo puts all of it back, and what was given to Wren before stays hers.
    says: 'sends all that is left to the party stash as one change with one Undo',
    mirrors: mirrors('public.give_find; public.undo_find in supabase/migrations/20261115090000_dec_6_k16b_send_find.sql, unchanged'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      await send(ctx, m, m.wren, [ARROWS], () => 5);
      const gone = await ctx.read('gm', async (db) => goneUnits((await loadLog(db, m.campaign.id, { verbose: true }))!.events, [], m.mill.id));
      const { eventId } = await send(ctx, m, null, HOARD, leftOf(gone));
      const [stash] = await ctx.stored('locations', { campaign_id: m.campaign.id, kind: 'stash' });
      expect(await holds(ctx, { location_id: stash!.id })).toEqual([['Damp letters', 3], ['Reed arrows', 7]]);
      expect((await ctx.stored('purses', { location_id: stash!.id }))[0]!.coins).toEqual({ heron: 34 });
      expect(await left(ctx, 'gm', m)).toEqual([0, 0, 0]);
      const lines = await ctx.stored('events', { campaign_id: m.campaign.id, type: 'find.give' });
      const request = lines.find((e) => e.id === eventId)!.request_id;
      expect(lines.filter((e) => e.request_id === request && e.target_table === 'places')).toHaveLength(1);
      await undoSend(ctx, m, eventId);
      expect(await holds(ctx, { location_id: stash!.id })).toEqual([]);
      expect(await left(ctx, 'gm', m)).toEqual([7, 3, 34]);
      expect(await holds(ctx, { actor_id: m.wren.id })).toEqual([['Reed arrows', 5]]);
      await send(ctx, m, m.ash, [ARROWS], () => 7);
    },
  },
  {
    // Purpose: Destroy marks units as gone: they can't be given or destroyed again, and the GM's log says what and where.
    // Undo puts them back to give. Only the GM may do either.
    says: 'destroys units at a place, and Undo puts them back',
    mirrors: mirrors('public.destroy_treasure; private.place_units_gone_rules'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      await ctx.refused('playerA', destroyTreasure, { campaignId: m.campaign.id, placeId: m.mill.id, units: letters(1), name: 'Damp letters' });
      const made = await destroy(ctx, m, letters(2), 'Damp letters');
      expect(await left(ctx, 'gm', m)).toEqual([12, 1, 34]);
      await expect(send(ctx, m, m.ash, [LETTERS])).rejects.toThrow('Only 1 left.');
      await expect(destroy(ctx, m, letters(2), 'Damp letters')).rejects.toThrow('Only 1 left.');
      const change = { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'place_units_gone', id: made.id }, 'find.destroy') };
      await expect(ctx.undo('playerA', change)).rejects.toThrow();
      expect(await left(ctx, 'gm', m)).toEqual([12, 1, 34]);
      await ctx.undo('gm', change);
      expect(await left(ctx, 'gm', m)).toEqual([12, 3, 34]);
      await send(ctx, m, m.ash, [LETTERS]);
      // Undone, it stays undone: an Undo of the Undo would destroy letters Ash now has.
      const undone = (await ctx.stored('events', { campaign_id: m.campaign.id, target_table: 'place_units_gone', target_id: made.id })).find((e) => e.reverts_event_id === change.eventId)!;
      await expect(ctx.undo('gm', { campaignId: m.campaign.id, eventId: String(undone.id) })).rejects.toThrow();
      expect(await left(ctx, 'gm', m)).toEqual([12, 0, 34]);
      expect(unitKey(letters(1))).toBe('1:thing');
    },
  },
];
