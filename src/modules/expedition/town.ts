// The town screen's pure part (M5b step 6c; docs/plans/m5b-6-settlements.md "Step 6c"; ruled 2026-10-30, ST3, ST12;
// bq3-1: a place marked Safe or Hostile is a settlement place). What the setting says about towns (07 Settlements,
// st-2: `settlement.services[]`; the Downtime section's `lodgings[]` and `lifestyles[]`, dt-46), read from the rules
// sets (the pack on top wins, as the other readers), and what the GM has set for each place in town (places.town:
// shown to players or not, open or closed; supabase/migrations/20261104170000_m5b_6c_town_screen.sql).
//   Places in town: the services that are places to go (buy, sell, identify, store, loan), grouped as shops and
//   others, and the lodgings with their rates. Things to do: the services of kind `other` (07: offered as a town
//   activity). M8b adds named shops, temples, people and rumours from adventures. The stack's lists, amounts in words
//   and the fields of a fee, a stored place and a map's key are read in townFields.ts.

import { plainTrimmed as text } from '../library/linkMarks.ts';
import { percent } from '../library/percent.ts';
import { optionGate, type Choices } from '../library/optionGate.ts';
import { readTownPrice, serviceTermsOf, shopServices, type ShopService, type StockItem, type TownPrice } from '../library/packShops.ts';
import { denominationsOf } from '../inventory/coinWords.ts';
import { keyedName } from './placeTree.ts';
import { offersOf, qualityOf, rateWords, shareFee, stackedList, type PlaceQuality, type ShareFee } from './townFields.ts';

export { amountWords, rateWords } from './townFields.ts';

/** A service's kinds (07, st-2); `change` is the money changer's exchange of coins (ts-19). */
export type ServiceKind = 'buy' | 'sell' | 'identify' | 'store' | 'loan' | 'change' | 'other';
const SERVICE_KINDS: readonly ServiceKind[] = ['buy', 'sell', 'identify', 'store', 'loan', 'change', 'other'];

/**
 * A settlement service (07, st-2): `{ id, name, kind, rate?, note }`; a seller's `rate` is the share of the price it pays.
 * `sizes`, the settlement sizes that have it (a place's `settlement.size` words; ts-39), and `fee`, its share (ts-60):
 * each is there only when the pack gives it. So are its `price`, the price's unit `per`, `onItem` (it works on a thing
 * handed over) and `item`, the item of the setting that holds its price (#2242).
 */
export interface TownService {
  id: string;
  name: string;
  kind: ServiceKind;
  rate: number | null;
  note: string;
  sizes?: string[];
  fee?: ShareFee;
  price?: TownPrice;
  per?: string;
  onItem?: true;
  item?: StockItem;
}

/** A lodging (07 Downtime, dt-46): its name and its rate in words ("2 sp a night"). */
export interface TownLodging {
  name: string;
  rate: string;
  /** The rate as coins (#2269), or what to ask; left out when the pack gives no rate. */
  price?: TownPrice;
  sleeps: number | null;
  /** Its quality word as the pack writes it (pf-5, "Comfortable"); '' if none. */
  grade?: string;
  /** The pack's place (a location id) that offers it, the inn (pf-5); '' if none. */
  placeId?: string;
}

/** A lifestyle (07 Downtime): one daily cost by tier, as text until purses (M7b). */
export interface TownLifestyle {
  name: string;
  rate: string;
}

export interface TownRules {
  services: TownService[];
  lodgings: TownLodging[];
  lifestyles: TownLifestyle[];
}

/** How the screen groups the places in town (ST3: shops, lodgings, temples, others; temples come with M8b). */
export type TownGroup = 'shop' | 'lodging' | 'other';
export const TOWN_GROUPS: readonly TownGroup[] = ['shop', 'lodging', 'other'];
const GROUP_ONE: Record<TownGroup, string> = { shop: 'Shop', lodging: 'Lodging', other: 'Other' };

/** One place in town: its key in places.town, its name, its group, and what it does in a few words. */
export interface TownPlace {
  key: string;
  name: string;
  group: TownGroup;
  /** "Shop · pays 50% of the price", "Lodging · 2 sp a night". */
  words: string;
  note: string;
  /** A lodging's inn, as the pack's location id (pf-5); '' or left out when the pack names none. */
  placeId?: string;
  /** A pack's place in town: its map number (the location's `key`, tsn-1); null or left out when it has none. */
  mapNumber?: string | null;
  /** The keys a pack's place had before an Update renamed it; the town's list may still hold it under one (#533). */
  oldKeys?: readonly string[];
}

/** A pack's place one level under the town, as `packTownPlaces` reads it (a few fields of `PackPlace`). */
export interface PackTownPlace {
  entryId: string;
  name: string;
  key: string | null;
  /** The ids it had before a rename (`placesInTown`). */
  oldIds?: readonly string[];
}

/**
 * The one order of places in a town (cs-6; town-rest l.450): those with a map number first, by number as numbers
 * ("4a" after "4", "10" after "9"), then those with none, by name; two alike keep the order given. The town's list,
 * "Places you know", a place sheet's own places and Ask for…'s shops all use it.
 */
export function inTownOrder<T>(list: readonly T[], numberOf: (item: T) => string | null | undefined, nameOf: (item: T) => string): T[] {
  const number = (item: T) => (numberOf(item) ?? '').trim();
  return [...list].sort((a, b) => {
    const [x, y] = [number(a), number(b)];
    if (!x !== !y) return x ? -1 : 1;
    return (x ? x.localeCompare(y, undefined, { numeric: true }) : 0) || nameOf(a).localeCompare(nameOf(b));
  });
}

/**
 * A town's own places from its pack (piece F, TC2; tn-3, p2p-3): each place one level under the town, keyed
 * `place:<entry id>` (the key `public.town_part_of` and `public.scene_town` read), in the map key's order (numbers as
 * numbers, "4a" after "4"), then those with no number by name. Each is a shop when one of the pack's shops names it
 * (`shopIds`, a shop's `locationId`; sh-1), so the GM's list stores its kind as `'shop'` and Ask for… offers it
 * (town-rest piece C); every other place is `'other'`. Its few words are the pack's one line for it (`lines`).
 */
export function packTownPlaces(inside: readonly PackTownPlace[], shopIds: ReadonlySet<string>, lines: ReadonlyMap<string, string>): TownPlace[] {
  const number = (p: PackTownPlace) => (p.key ?? '').trim();
  return inTownOrder(inside, (p) => p.key, (p) => p.name).map((p) => ({
    key: `place:${p.entryId}`,
    name: p.name,
    group: shopIds.has(p.entryId) ? 'shop' : 'other',
    words: lines.get(p.entryId) ?? '',
    note: '',
    mapNumber: number(p) || null,
    ...(p.oldIds?.length ? { oldKeys: p.oldIds.map((id) => `place:${id}`) } : {}),
  }));
}

/**
 * A place in town as an ask names it (TC13 piece B, "At 3. The Reed Market."): its map number first, by the place
 * page's rule (`keyedName`, p2p-3), where it has one; its plain name where not (tsn-3). A pack's place in town has the
 * number its pack location gives it (public.scene_town's `map_number`, tsn-1); a setting's service (`{ id, name, kind,
 * rate?, note }`, 07 st-2) and a place made by hand have none.
 */
export function townPlaceName(place: { name: string; mapNumber?: string | null }): string {
  return keyedName(place.mapNumber, place.name);
}

/** What the GM has set for a place in town (places.town); a place nobody touched is hidden and open. */
export interface TownEntry {
  name: string;
  kind: string;
  shown: boolean;
  open: boolean;
}
export type TownState = Readonly<Record<string, TownEntry>>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * What the setting says about towns (services from `settlement`, lodgings and lifestyles from `downtime`), across the
 * stack (stackedList), each entry as the campaign's choices make it: one carrying `option` (a spec or a list, of-3,
 * of-12) only while its choice is on, its `byOption` applied (optionGate); with no choices given, every option is
 * off. Null when no rules set says anything.
 */
export function readTown(rulesSets: readonly Record<string, unknown>[], choices: Choices = {}): TownRules | null {
  const inPlay = (entries: Record<string, unknown>[]) =>
    entries.flatMap((data) => {
      const gated = optionGate({ kind: 'townEntry', data }, choices);
      return gated.inPlay ? [gated.data] : [];
    });
  const coins = coinKeysOf(rulesSets);
  const services = inPlay(stackedList(rulesSets, 'settlement', 'services')).flatMap((s): TownService[] => {
    const id = text(s.id);
    const name = text(s.name);
    const kind = SERVICE_KINDS.find((k) => k === s.kind) ?? 'other';
    if (!id || !name) return [];
    const service: TownService = { id, name, kind, rate: typeof s.rate === 'number' && Number.isFinite(s.rate) ? s.rate : null, note: text(s.note) };
    const sizes = Array.isArray(s.sizes) ? s.sizes.map(text).filter(Boolean) : [];
    if (sizes.length > 0) service.sizes = sizes;
    const fee = shareFee(s.fee);
    if (fee) service.fee = fee;
    const { per, onItem, item } = serviceTermsOf(s, coins);
    if (s.price !== undefined) service.price = readTownPrice(s.price, coins);
    if (per) service.per = per;
    if (onItem) service.onItem = true;
    if (item) service.item = item;
    return [service];
  });
  const lodgings = inPlay(stackedList(rulesSets, 'downtime', 'lodgings')).flatMap((l): TownLodging[] => {
    const name = text(l.name);
    if (!name) return [];
    const lodging: TownLodging = { name, rate: rateWords(l.rate, l.per), sleeps: typeof l.sleeps === 'number' && Number.isInteger(l.sleeps) ? l.sleeps : null };
    if (l.rate !== undefined) lodging.price = readTownPrice(l.rate, coins);
    // pf-5: the quality word and the pack's inn that offers it, when the pack gives them.
    if (text(l.grade)) lodging.grade = text(l.grade);
    if (text(l.placeId)) lodging.placeId = text(l.placeId);
    return [lodging];
  });
  const lifestyles = inPlay(stackedList(rulesSets, 'downtime', 'lifestyles')).flatMap((l): TownLifestyle[] => {
    const name = text(l.name) || text(l.tier);
    const rate = rateWords(l.rate ?? l.cost, l.per ?? 'day');
    return name ? [{ name, rate }] : [];
  });
  if (services.length === 0 && lodgings.length === 0 && lifestyles.length === 0) return null;
  return { services, lodgings, lifestyles };
}

/** The keys of the setting's coins, as the readers of a price need them. */
export const coinKeysOf = (rulesSets: readonly Record<string, unknown>[]): ReadonlySet<string> => new Set(denominationsOf(rulesSets).map((coin) => coin.key));

/**
 * What an inn has: the quality whose list it serves, and what is written on it. `rooms`: the setting's lodgings that name
 * it (old packs); `ownRooms`: the lines of its merchants that are rooms (#2269); `lines`: their other lines.
 */
export interface Inn {
  quality: PlaceQuality | null;
  rooms: TownLodging[];
  ownRooms: ShopService[];
  lines: ShopService[];
}

/**
 * The inn at a place (TWN1): a place that offers lodging, or that a lodging of the setting names, with its quality, the
 * setting's rooms that name it, and the lines of the merchants there (`shops`, their entries' data). Null when none of
 * the three is there: the place then has no Lodgings and food. For the GM's page alone: a player reads an inn from the
 * database (townInn.ts, #2269), which leaves the setting's lodgings that name an inn out.
 */
export function innAt(place: { entryId: string; data: Record<string, unknown> }, rules: TownRules | null, shops: readonly Record<string, unknown>[], coins: ReadonlySet<string>): Inn | null {
  const rooms = (rules?.lodgings ?? []).filter((l) => l.placeId === place.entryId);
  if (!offersOf(place.data).includes('lodging') && rooms.length === 0) return null;
  const quality = qualityOf(place.data);
  const all = shops.filter((shop) => text(shop.locationId) === place.entryId).flatMap((shop) => shopServices(shop, coins));
  const [ownRooms, lines] = [all.filter((line) => line.innList === 'lodging'), all.filter((line) => line.innList !== 'lodging')];
  return quality || rooms.length > 0 || all.length > 0 ? { quality, rooms, ownRooms, lines } : null;
}

/** What a service does, in a few words ("pays 50% of the price"). */
function serviceWords(s: TownService): string {
  switch (s.kind) {
    case 'buy':
      return 'sells';
    case 'sell':
      return s.rate !== null ? `buys at ${percent(s.rate)} of the price` : 'buys';
    case 'identify':
      return 'identifies and values';
    case 'store':
      return 'keeps things safe';
    case 'loan':
      return 'lends money';
    case 'change':
      return 'changes coins';
    default:
      return '';
  }
}

/** The places in town, in the screen's order: shops, lodgings, others; each in the pack's order. */
export function townPlacesOf(rules: TownRules | null): TownPlace[] {
  if (!rules) return [];
  const services = rules.services.filter((s) => s.kind !== 'other');
  const place = (s: TownService): TownPlace => {
    const group: TownGroup = s.kind === 'store' || s.kind === 'loan' || s.kind === 'change' ? 'other' : 'shop';
    const does = serviceWords(s);
    return { key: `service:${s.id}`, name: s.name, group, words: does ? `${GROUP_ONE[group]}, ${does}` : GROUP_ONE[group], note: s.note };
  };
  const lodging = (l: TownLodging): TownPlace => ({
    key: `lodging:${l.name.toLowerCase()}`,
    name: l.name,
    group: 'lodging',
    words: [GROUP_ONE.lodging, l.grade ?? '', l.rate, l.sleeps !== null ? `sleeps ${l.sleeps}` : ''].filter(Boolean).join(', '),
    note: '',
    ...(l.placeId ? { placeId: l.placeId } : {}),
  });
  const all = [...services.map(place), ...rules.lodgings.map(lodging)];
  return TOWN_GROUPS.flatMap((g) => all.filter((p) => p.group === g));
}

/** Things to do in town (07: a service of kind `other` is offered as a town activity). */
export const thingsToDoOf = (rules: TownRules | null): TownService[] => (rules ? rules.services.filter((s) => s.kind === 'other') : []);

/**
 * The places the GM shows that are still in play: a setting's service or lodging the campaign's choices now take away
 * (its option off) is left out, as on the GM's list; any other place stays, and all stay while there are no rules read.
 */
export function shownInPlay<T extends { key: string }>(shown: readonly T[], rules: TownRules | null): T[] {
  if (!rules) return [...shown];
  const known = new Set([...townPlacesOf(rules).map((p) => p.key), ...rules.services.map((s) => `service:${s.id}`)]);
  return shown.filter((p) => !/^(?:service|lodging):/.test(p.key) || known.has(p.key));
}

/** What names a place in the town's list: its key, the keys it had before a rename, and its name and kind as stored. */
export type TownPlaceRef = Pick<TownPlace, 'key' | 'name' | 'group' | 'oldKeys'>;

/** The keys the town's list holds a place under: its own first, then any it had before a rename. */
const heldKeys = (state: TownState | null | undefined, place: TownPlaceRef): string[] => [place.key, ...(place.oldKeys ?? [])].filter((key) => state?.[key]);

/**
 * A place in town as the GM has set it (hidden and open until touched). Read through a rename (#533): players read a line
 * for each key that is shown, so a place shown under any of its keys is shown.
 */
export function entryOf(state: TownState | null | undefined, place: TownPlaceRef): TownEntry {
  const held = heldKeys(state, place).map((key) => state![key]!);
  return held.find((e) => e.shown) ?? held[0] ?? { name: place.name, kind: place.group, shown: false, open: true };
}

/**
 * The town with one place changed (its name and kind as the screen shows them now), under every key its list holds it by:
 * hidden, no key leaves players a line (hard rule 5); shown, one alone does: `madeKey`, the key of the id its campaign place
 * was made with, as players read its pieces by that id (private.town_parts_for); else the first its list holds.
 */
export function withEntry(state: TownState | null | undefined, place: TownPlaceRef, change: Partial<Pick<TownEntry, 'shown' | 'open'>>, madeKey?: string | null): Record<string, TownEntry> {
  const out: Record<string, TownEntry> = { ...(state ?? {}) };
  const held = heldKeys(state, place);
  const keys = change.shown && madeKey ? [madeKey, ...held.filter((key) => key !== madeKey)] : held;
  const open = change.open ?? entryOf(state, place).open;
  (keys.length > 0 ? keys : [place.key]).forEach((key, i) => {
    out[key] = { name: place.name, kind: place.group, shown: change.shown === undefined ? (out[key]?.shown ?? false) : change.shown && i === 0, open };
  });
  return out;
}

/**
 * Whether a logged change of a town's row touched this place (#847, FX3-14): its entry differs, under any key its list
 * holds it by, between the change's `town` before and after. A toast's Undo on the town's row undoes its own place's
 * change by it, never a newer change of another place on the same row.
 */
export function changedPlace(place: Pick<TownPlaceRef, 'key' | 'oldKeys'>): (change: { before: unknown; after: unknown }) => boolean {
  const keys = [place.key, ...(place.oldKeys ?? [])];
  const townOf = (fields: unknown) => (isRecord(fields) && isRecord(fields.town) ? fields.town : {});
  return ({ before, after }) => keys.some((key) => JSON.stringify(townOf(before)[key] ?? null) !== JSON.stringify(townOf(after)[key] ?? null));
}

/** places.town as stored, read safely: entries that aren't written right are left out. */
export function readTownState(value: unknown): Record<string, TownEntry> {
  if (!isRecord(value)) return {};
  const out: Record<string, TownEntry> = {};
  for (const [key, v] of Object.entries(value)) {
    if (!isRecord(v) || !text(v.name) || typeof v.shown !== 'boolean' || typeof v.open !== 'boolean') continue;
    out[key] = { name: text(v.name), kind: text(v.kind), shown: v.shown, open: v.open };
  }
  return out;
}

/**
 * The places still shown from before (piece F, TW1d): entries the players can see (`shownInPlay`) that are not in the
 * town's own list (a setting's shop shown on the older screen, in a town that now lists its pack's places), as rows:
 * the name the list stored, no number, and the setting's words where it knows the entry, else its kind.
 */
export function leftoversOf(state: TownState | null | undefined, list: readonly TownPlace[], rules: TownRules | null): TownPlace[] {
  const own = new Set(list.flatMap((p) => [p.key, ...(p.oldKeys ?? [])]));
  const shown = Object.entries(state ?? {})
    .filter(([key, e]) => e.shown && !own.has(key))
    .map(([key, e]) => ({ key, ...e }));
  const known = townPlacesOf(rules);
  return shownInPlay(shown, rules).map((e) => {
    const group = TOWN_GROUPS.find((g) => g === e.kind) ?? 'other';
    return { key: e.key, name: e.name, group, words: known.find((p) => p.key === e.key)?.words ?? GROUP_ONE[group], note: '' };
  });
}

/** What Hide all hides (piece F; hx-2): exactly the rows shown, the town's own and those from before; empty, no Hide all. */
export const shownOf = (rows: readonly TownPlace[], state: TownState | null | undefined): TownPlace[] => rows.filter((p) => entryOf(state, p).shown);

/** "3 of 7 shown to players": the town's count for the GM. */
export function shownWords(places: readonly TownPlace[], state: TownState | null | undefined): string {
  const shown = places.filter((p) => entryOf(state, p).shown).length;
  return `${shown} of ${places.length} shown to players`;
}

/** A shown place's kind for a player: "Shop, pays half" (their own pack's words when it has the place), else its group. */
export function kindWords(entry: { key: string; kind: string }, places: readonly TownPlace[]): string {
  const known = places.find((p) => p.key === entry.key);
  return known ? known.words : GROUP_ONE[TOWN_GROUPS.find((g) => g === entry.kind) ?? 'other'];
}

/** A player's line for a shown place: "Shop · sells · Open" (their own pack's words when it has the place). */
export function playerWords(entry: { key: string; kind: string; open: boolean }, places: readonly TownPlace[]): string {
  return `${kindWords(entry, places)}, ${entry.open ? 'Open' : 'Closed'}`;
}

/**
 * The town's Overview on the GM's place card (piece E, TC1; TW1; l5b-2): Safe or Hostile, then the cost of living, each
 * lifestyle its own sentence, "Safe. Living: Comfortable, 2 herons a day."; '' with nothing to say. Pure.
 */
export function townOverview(safety: string | null | undefined, rules: TownRules | null): string {
  const safe = safety === 'hostile' ? 'Hostile' : safety === 'safe' ? 'Safe' : '';
  const living = (rules?.lifestyles ?? []).map((l) => `Living: ${l.name}${l.rate ? `, ${l.rate}` : ''}`);
  return [safe, ...living]
    .map((s) => s.replace(/\.+$/, ''))
    .filter(Boolean)
    .map((s) => `${s}.`)
    .join(' ');
}
