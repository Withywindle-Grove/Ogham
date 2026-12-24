// The loft of a magic item's scenarios (#1665, #1960; magicRows, magicRowsWhere and magicRowsNamed.scenario.ts): the
// pack, the campaign and the party there, a treasure row handed out, and what each person reads. Every name is invented.
import { loadShownBookRows } from '../../modules/expedition/bookRowShows.ts';
import { giveFind } from '../../modules/expedition/findSend.ts';
import { loadMagicItemEyes, loadShownMagicRows, type MagicItemRef } from '../../modules/expedition/magicItemRows.ts';
import { placeFromPack } from '../../modules/expedition/placeFromPack.ts';
import { loadInventory, type CarrierRef, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, Row } from './sceneBuilder.ts';
import { logRead, newestLine, readText, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261223120000_m2_1665_magic_rows_shown.sql';
export const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m2-1665-magic-rows-shown.test.ts' });

export const KEEN = { id: 'sl-keen', lead: 'Keen', text: 'Its edge never dulls.' };
export const GLOW = { id: 'sl-glow', lead: 'Glow', text: 'It shines near still water.' };
export const COLD = { id: 'sl-cold', text: 'It drinks the warmth of a hand.' };
export const SLIVER = 'Sliver of the Slate Mere';
export const FACE = 'A green glass dagger';
const DAGGER: Row = { text: FACE, magicItem: { name: SLIVER, noticed: 'Cold, though the hut is dry.', properties: [KEEN, GLOW, COLD] } };
export const LETTERS: Row = { text: 'Damp letters', qty: 3 };
/** An older pack's shape: one text, no `properties`. */
export const RING: Row = { text: 'A bone ring', magicItem: { name: 'Ring of the Heron Keeper', text: 'It sees in the dark.' } };
export const ARROWS: Row = { text: 'Reed arrows', qty: 12, magicItem: { name: 'Shafts of the Low Tide', properties: [{ id: 'sl-keen', text: 'They fly under water.' }] } };
const LOFT = [DAGGER, LETTERS, RING, ARROWS];
/** A property that says its item's own name, in its lead and its words, in another case and spacing: a no-break space too (#1960). */
export const OWN_NAME = { id: 'sl-own', lead: 'sliver of the slate mere by water', text: 'The Sliver  of the SLATE\u00a0Mere glows near still water. No slivers of ice do.' };
const named = (text: string): Row => ({ text, magicItem: { name: SLIVER, properties: [OWN_NAME] } });
export const NAMED_DAGGER = named(FACE);
/** A line that names its item by `itemRef` alone, with no words of its own (#1960). */
export const HORN: Row = { itemRef: 'heronmere-loft:sl-tin-horn', magicItem: { name: 'Horn of the Ebb', properties: [{ id: 'sl-ebb', text: 'It calls the ebb.' }] } };
/** A magic item of a table's row that is one of the setting's items (#2090). */
export const FOG_HORN: Row = { text: 'A dented horn', itemId: 'sl-tin-horn', magicItem: { name: 'Horn of the Long Fog', properties: [{ id: 'sl-fog', text: 'It calls the fog.' }] } };

const BOX: Row = { id: 'dagger-box', title: SLIVER, box: [{ p: 'The SLIVER of the  Slate Mere lies in the straw. No slivers of glass near it.' }] };
const RING_BOX: Row = { id: 'ring-box', p: 'The Ring of the Heron Keeper hangs on a nail.' };

/** The loft's id in the pack and the ids it had before, and where the pack says Marda and Odo are (Odo: left out, nowhere). */
interface LoftIds {
  id: string;
  replaces?: string[];
  marda: string;
  odo?: string;
}

export function loftPack(treasure: Row[] = LOFT, blocks: Row[] = [BOX, RING_BOX], { id, replaces, marda, odo }: LoftIds = { id: 'loft', marda: 'loft' }): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'heronmere-loft', name: 'The Heronmere Loft', version: '1.0.0', kind: 'adventure' },
      items: [
        { id: 'sl-rusty-key', name: 'Rusty key', category: 'gear', weightCoin: 1 },
        { id: 'sl-tin-horn', name: 'Tin horn', category: 'gear', weightCoin: 5 },
        // A curse: it starts unidentified, so it goes by what it appears to be.
        { id: 'sl-stick', name: 'Weeping stick', category: 'gear', cursed: true, appearsAs: 'A wet stick' },
        // Sold in bundles, with words of its own for one and for more; many to a slot, so its lines join.
        { id: 'sl-dart', name: 'Darts (6)', category: 'gear', weightCoin: 6, bundle: 6, stack: 20, unitName: 'dart', pluralName: 'darts' },
      ],
      npcs: [
        { id: 'sl-odo', name: 'Odo the eel-catcher', locationId: odo, holds: [named('A grey splinter'), HORN] },
        {
          id: 'sl-marda',
          name: 'Marda the weir-keeper',
          locationId: marda,
          holds: [
            { text: 'A tin whistle', value: { gp: 1 } },
            { itemId: 'sl-rusty-key', magicItem: { name: 'Key of Nine Tides', properties: [{ id: 'sl-turn', text: 'It turns in any lock at high water.' }] } },
          ],
        },
      ],
      tables: [
        { id: 'sl-shelf', name: "The smith's shelf", die: '1d4', rows: [{ min: 1, max: 4, result: 'A blade', treasure: [named('A chipped blade')] }] },
        {
          id: 'sl-finds',
          name: 'Finds in the mud',
          die: '1d4',
          rows: [
            { min: 1, max: 2, result: 'A purse', treasure: [{ text: 'A wet purse' }] },
            { min: 3, max: 4, result: 'A flute', treasure: [{ text: 'A reed cap' }, { text: 'A reed flute', magicItem: { name: 'Flute of the Fen', properties: [{ id: 'sl-calm', text: 'It calms a beast.' }] } }, FOG_HORN] },
          ],
        },
      ],
      locations: [{ id, replaces, name: 'The Loft', type: 'location', gm: { text: { blocks } }, treasure }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A second pack of the campaign, with these parts (#2090). */
function secondPack(parts: Row): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'heronmere-finds', name: 'More Heronmere Finds', version: '1.0.0', kind: 'adventure' }, ...parts }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A second pack with a table of the first one's kind, whose second row gives a magic horn (#2090). */
export function findsPack(horn: Row, table: Row = { id: 'sl-finds' }): ReadPack {
  const rows = [
    { min: 1, max: 2, result: 'A purse' },
    { min: 3, max: 4, result: 'A horn', treasure: [{ text: 'A reed cap' }, { text: 'A reed flute' }, horn] },
  ];
  return secondPack({ tables: [{ name: 'Finds by the weir', die: '1d4', rows, ...table }] });
}

/** A second pack with a person of the first one's kind, who holds these things (#2090). */
export const keeperPack = (holds: Row[], person: Row = { id: 'sl-marda' }): ReadPack =>
  secondPack({ items: [{ id: 'sl-rusty-key', name: 'Rusty key', category: 'gear', weightCoin: 1 }], npcs: [{ name: 'Marda the weir-keeper', holds, ...person }] });

export interface Loft {
  campaign: CampaignHandle;
  packId: string;
  placeId: string;
  visitId: string;
  wren: CharacterHandle;
  ash: CharacterHandle;
  dagger: MagicItemRef;
}

/** A campaign with the pack, Wren (Player A's) and Ash (Player B's), and the party at the loft, made from the pack. */
export async function atTheLoft(ctx: ScenarioContext, pack = loftPack()): Promise<Loft> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: 'loft' });
  const place = await ctx.as('gm', placeFromPack, { campaignId: campaign.id, entry: { packId, packEntryId: 'loft', name: 'The Loft', data: entry!.data as Record<string, unknown> } });
  const visit = await ctx.build.visit({ id: place.id, campaignId: campaign.id, name: place.name });
  return { campaign, packId, placeId: place.id, visitId: visit.id, wren, ash, dagger: { campaignId: campaign.id, placeId: place.id, itemKey: '0:thing' } };
}

/** The GM hands out some of a treasure row, as the hoard's sheet sends it: under the thing's plain words. */
export async function hand(ctx: ScenarioContext, m: Loft, to: CharacterHandle | null, entry: number, qty = 1, of = qty): Promise<string> {
  const sent = await ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: to?.id ?? null, placeId: m.placeId, things: [{ name: String(LOFT[entry]!.text), qty }], coins: {}, rows: [{ key: `${entry}:thing`, qty, of }] });
  return sent.eventId;
}

export const linesOf = async (ctx: ScenarioContext, m: Loft, name: string) => (await ctx.stored('inventory_lines', { campaign_id: m.campaign.id, name })).map((l) => String(l.id));
export const reads = (ctx: ScenarioContext, who: Who, m: Loft) => ctx.read(who, (db) => loadShownMagicRows(db, m.campaign.id));
/** What a person reads of one line that is a magic item; undefined when nothing of it is shown. */
export const readsOf = async (ctx: ScenarioContext, who: Who, m: Loft, line: string) => (await reads(ctx, who, m))?.get(line);
export const eyes = (ctx: ScenarioContext, m: Loft, item: MagicItemRef = m.dagger) => ctx.read('gm', (db) => loadMagicItemEyes(db, item));
export const undoLast = async (ctx: ScenarioContext, m: Loft, showId: unknown, type: string) =>
  ctx.undo('gm', { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'magic_row_shows', id: String(showId) }, type) });
export const carrier = (c: CharacterHandle): CarrierRef => ({ campaignId: c.campaignId, actorId: c.id, locationId: null, ownerUserId: c.ownerId, archived: false });
export const lineOf = async (ctx: ScenarioContext, who: Who, m: Loft, id: string): Promise<InventoryLine> => (await ctx.read(who, (db) => loadInventory(db, m.campaign.id)))!.lines.find((l) => l.id === id)!;
export const bookWords = async (ctx: ScenarioContext, who: Who, m: Loft) => readText(await ctx.read(who, (db) => loadShownBookRows(db, m.campaign.id)));

/** Everything a player's device can get: the Pack, the Scene's reads, both stores asked directly, the pieces, the log. */
export async function everything(ctx: ScenarioContext, who: Who, m: Loft): Promise<string> {
  const read = await ctx.read(who, async (db) => ({
    pack: await loadInventory(db, m.campaign.id),
    raw: [
      (await db.rpc('magic_rows_shown', { campaign: m.campaign.id })).data,
      (await db.rpc('scene_place_rows', { campaign: m.campaign.id })).data,
      (await db.rpc('item_truths', { campaign: m.campaign.id })).data,
      (await db.rpc('magic_item_rows', { campaign: m.campaign.id, the_place: m.placeId, item_key: '0:thing' })).data,
    ],
    stores: [
      (await db.from('magic_items').select('*').eq('campaign_id', m.campaign.id)).data,
      (await db.from('magic_row_shows').select('*').eq('campaign_id', m.campaign.id)).data,
      (await db.from('place_row_shows').select('*').eq('campaign_id', m.campaign.id)).data,
      (await db.from('place_pieces').select('*').eq('campaign_id', m.campaign.id)).data,
    ],
  }));
  return readText(read) + (await logRead(ctx, who, m.campaign.id)).all;
}
