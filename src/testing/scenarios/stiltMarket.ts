// The world of the town's names (#2243; townNames.scenario.ts, townNamesRules.scenario.ts): a market town of the heron pack
// (heron.ts) with a shop, a healer, a place the pack hides, a place whose name the pack keeps for the GM, a place with no
// number, a map with its key, and a setting's common shops and services. Every name is invented.
import { toPlace, type Place } from '../../modules/expedition/placePlay.ts';
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { loadTownNames, showTownKey, type TownName } from '../../modules/expedition/townNames.ts';
import { showTownPlace } from '../../modules/expedition/townPlaces.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { arrive, atTheHeron, type Heron, heron } from './heron.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import { readText, tableRows, type ScenarioContext, type Who } from './scenario.ts';

export const TOWN = 'Stilt Market';
const ref = (id: string, name: string, group: TownPlaceRef['group']): TownPlaceRef => ({ key: `place:${id}`, name, group });
export const SMITHY = ref('reed-smithy', 'The Reed Smithy', 'shop');
export const HEALER = ref('leech-house', 'The Leech House', 'other');
export const CHAPEL = ref('lamp-chapel', 'The Lamp Chapel', 'other');
export const CELLAR = ref('tar-cellar', 'The Tar Cellar', 'shop');
export const DEN = ref('owl-den', 'The Owl Den', 'other');
export const LOFT = ref('net-loft', 'The Net Loft', 'shop');
export const TRADER: TownPlaceRef = { key: 'service:eel-trader', name: 'Eel trader', group: 'shop' };
export const LENDER: TownPlaceRef = { key: 'service:coin-lender', name: 'Coin lender', group: 'other' };

/** The numbers of the places on the town's map: three figures each, so that no count or time reads as one of them. */
export const NUMBERS = { smithy: '711', healer: '722', chapel: '733', cellar: '744', den: '755', weir: '766' };

/** What a player may read of a place in town: its name, its entry's id in the pack, its number. */
export const wordsOf = (place: TownPlaceRef, number?: string): string[] => [place.name, place.key.replace(/^[a-z]+:/, ''), ...(number ? [number] : [])];

const child = (place: TownPlaceRef, extra: Row): Row => ({ id: place.key.slice('place:'.length), name: place.name, type: 'location', parentId: 'market', ...extra });
/** The town's places as the pack writes them. */
export const inMarket = (): Row[] => [
  child(SMITHY, { key: NUMBERS.smithy, offers: 'shop' }),
  child(HEALER, { key: NUMBERS.healer, offers: ['service', 'lodging'] }),
  child(CHAPEL, { key: NUMBERS.chapel }),
  child(CELLAR, { key: NUMBERS.cellar, offers: 'shop', hidden: true }),
  child(DEN, { key: NUMBERS.den, gmOnly: ['name'] }),
  child(LOFT, { offers: 'shop' }),
];
/** The town's map: its key prints a place the pack has no entry for, and the hidden one. */
export const MAP: Row = {
  id: 'market-map', type: 'map', file: 'maps/stilts.webp', title: 'Stilt Market, drawn', alt: 'Stalls on stilts', locationIds: ['market'],
  key: [{ mark: NUMBERS.weir, name: 'The Old Weir' }, { mark: NUMBERS.cellar, name: CELLAR.name }, { mark: NUMBERS.smithy, name: SMITHY.name }],
};
/** The setting's common shops and services: one for cities alone, and one that is a thing to do. */
export const SERVICES: Row[] = [
  { id: 'eel-trader', name: TRADER.name, kind: 'buy' },
  { id: 'coin-lender', name: LENDER.name, kind: 'loan' },
  { id: 'vault-keeper', name: 'Vault keeper', kind: 'store', sizes: ['City'] },
  { id: 'stilt-race', name: 'Stilt race', kind: 'other' },
];

export interface Market {
  h: Heron;
  market: PlaceHandle;
  hut: PlaceHandle;
}
/** The party in the market, with nothing shown. `locations`: the places in it; `text`: the blocks of the town's own book text; `entry`: more of the town's own entry; `more`: the pack's other parts. */
export async function inTheMarket(ctx: ScenarioContext, { locations = inMarket(), services = [] as Row[], maps = [MAP], row = {} as Row, text = [] as Row[], entry = {} as Row, more = {} as Row } = {}): Promise<Market> {
  const h = await atTheHeron(ctx, [...heron(), { id: 'market', name: TOWN, type: 'location', settlement: { size: 'Village' }, ...(text.length > 0 ? { gm: { text: { blocks: text } } } : {}), ...entry }, ...locations], {
    ...more,
    ...(maps.length > 0 ? { images: maps } : {}),
    ...(services.length > 0 ? { rulesSets: [{ id: 'fen-rules', name: 'Fen rules', settlement: { services } }] } : {}),
  });
  const market = await h.place('market', { settlement: { size: 'Village' }, ...row });
  const hut = await h.place('hut');
  await arrive(ctx, market);
  return { h, market, hut };
}

/** The town as the GM's device has it now. */
export const townNow = async (ctx: ScenarioContext, m: Market): Promise<Place> => toPlace((await ctx.stored('places', { id: m.market.id }))[0]!, null);
/** The GM taps the eye of a place in town: for the whole campaign, on no group's visit. */
export const eye = async (ctx: ScenarioContext, m: Market, entry: TownPlaceRef, shown: boolean) =>
  ctx.as('gm', showTownPlace, { campaignId: m.h.campaign.id, place: await townNow(ctx, m), entry, shown });
/** The GM taps the eye of the map's key. */
export const keyEye = async (ctx: ScenarioContext, m: Market, shown: boolean) => ctx.as('gm', showTownKey, { campaignId: m.h.campaign.id, place: await townNow(ctx, m), shown });

/** What this person reads of the town's names, by group. */
export const namesFor = (ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who) =>
  ctx.read(who, async (db) => {
    const names = await loadTownNames(db, m.h.campaign.id, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!names) throw new Error(`The town's names could not be read (${ctx.side})`);
    return names;
  });
const namesIn = (names: readonly TownName[], pick: (n: TownName) => boolean) => names.filter(pick).map((n) => n.name).sort();
/** The lists a player's page draws from them, for one group: the shops, the services, the places, and the map's key. */
export async function lists(ctx: ScenarioContext, who: Who, m: Market, group = 1, asPlayer?: Who) {
  const names = (await namesFor(ctx, who, m, asPlayer)).get(group) ?? [];
  return {
    shops: namesIn(names, (n) => n.shop),
    services: namesIn(names, (n) => n.service),
    places: namesIn(names, (n) => n.listed && !n.common),
    key: names.filter((n) => n.inKey).map((n) => `${n.mapNumber} ${n.name}`).sort(),
  };
}
export const NOTHING = { shops: [], services: [], places: [], key: [] };

const READS = [
  'town_names_for_players', 'town_spots_for_players', 'scene_town', 'scene_town_here', 'scene_town_pieces', 'scene_town_pictures', 'scene_pieces', 'scene_pictures', 'known_places_campaign', 'visited_place_names',
  'campaign_ways_on', 'party_moves', 'place_rules_for_players', 'place_card_for_players', 'knowledge_for_players', 'map_for_players', 'shown_images', 'encounter_check_for_players', 'scene_for_players',
] as const;
const TABLES = ['places', 'place_pieces', 'group_places', 'events', 'assets', 'campaign_packs'] as const;
/** Everything a player's device can ask for that may name a place, as one text: each read, the tables, the pack's entries. */
export const everyRead = (ctx: ScenarioContext, who: Who, m: Market): Promise<string> =>
  ctx.read(who, async (db) => {
    const found: Record<string, unknown> = {};
    for (const name of READS) {
      const { data, error } = await db.rpc(name as 'scene_town', { campaign: m.h.campaign.id });
      if (error) throw new Error(`${name} (${ctx.side}): ${error.message}`);
      found[name] = data;
    }
    for (const table of TABLES) found[table] = tableRows((await db.from(table as 'places').select('*').eq('campaign_id', m.h.campaign.id)).data);
    // The setting's rules reach every player's device whole, as they did before: only the pack's places and maps count here.
    found.entries = await readEntries(db, { packIds: [m.h.packId], kinds: ['location', 'map', 'shop'], hidden: true });
    return readText(found);
  });
