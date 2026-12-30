// Where an expedition ends up, away from a town (#2496; the approved drawing `near-and-tree`): Near here and its first
// pick, the levels of the tree, and what they read. The older picker's `nearHere` (placeTree.ts) stays Start
// expedition's. The GM's device alone: it reads the pack's hidden ways. Every example is invented.
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { readRoute, type Route } from '../library/routes.ts';
import { toSeconds, type TimeUnits } from './clock.ts';
import { hexesBeside } from './hexGrid.ts';
import { loadPackPlaces, loadRecentPlaceRows, type Place } from './placePlay.ts';
import { ancestorsOf, childrenOf, isArea, listedPlaces, placeOf, type PackPlace } from './placeTree.ts';

/** Near here has three rows at most. */
const NEAR_MOST = 3;
/** How many of the campaign's own places are read, newest first: Recently visited, and World's places typed by name. */
export const KNOWN_MOST = 200;

export interface NearToEnd {
  places: readonly PackPlace[];
  /** The one picked as the pop-up opens; null where the app cannot tell which is near. */
  pick: PackPlace | null;
}
const NOTHING: NearToEnd = { places: [], pick: null };

type Way = Pick<Route, 'from' | 'to' | 'oneWay' | 'ways'>;

/** The nearest Region the place is in, not itself; null when it is in none. */
export const regionOf = (places: readonly PackPlace[], place: PackPlace): PackPlace | null => ancestorsOf(places, place).find((p) => p.type === 'region') ?? null;

/** A place is explored as a dungeon: the nearest mark says so, or, with none, its nearest Area is played as one (as `wayOfExploring`). */
function isDungeon(chain: readonly PackPlace[]): boolean {
  const mark = chain.find((p) => p.exploration)?.exploration;
  return mark ? mark === 'dungeon' : chain.find(isArea)?.areaMode === 'dungeon';
}

/** The settlements in a place, itself included, in the tree's order (by number, then by name); none inside another. */
function settlementsIn(places: readonly PackPlace[], holder: PackPlace, seen = new Set<PackPlace>()): PackPlace[] {
  if (seen.has(holder)) return [];
  seen.add(holder);
  return holder.settlement ? [holder] : childrenOf(places, holder).flatMap((p) => settlementsIn(places, p, seen));
}

/** Up from the party's place: the first Area that is no dungeon, and the hex round it. A hex reached first has no such Area. */
function outsideOf(chain: readonly PackPlace[]): { area: PackPlace | null; hex: PackPlace | null } {
  const at = chain.findIndex((p) => p.hex);
  const upTo = at < 0 ? chain : chain.slice(0, at);
  return { area: upTo.find((p, i) => isArea(p) && !isDungeon(chain.slice(i))) ?? null, hex: chain[at] ?? null };
}

/** The settlements in the party's own Area, else in its hex. */
function settlementsNear(places: readonly PackPlace[], chain: readonly PackPlace[]): PackPlace[] {
  const { area, hex } = outsideOf(chain);
  const inArea = area ? settlementsIn(places, area) : [];
  return inArea.length === 0 && hex ? settlementsIn(places, hex) : inArea;
}

/** How long a way is: the parts with no time in the pack, then the time, then the parts. The smaller is the shorter. */
type Length = readonly [untimed: number, seconds: number, parts: number];
const shorter = (a: Length, b: Length) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The shortest way by the pack's routes to each place that has one, from the party's place or any it is in. */
function waysFrom(places: readonly PackPlace[], chain: readonly PackPlace[], ways: readonly Way[], units: TimeUnits): ReadonlyMap<PackPlace, Length> {
  const packId = chain[0]!.packId;
  const parts = ways.flatMap(({ from, to, oneWay, ways: by }) => {
    const [a, b] = [placeOf(places, packId, from), placeOf(places, packId, to)];
    if (!a || !b) return [];
    const times = by.flatMap((way) => toSeconds(way, units) ?? []);
    const part: Length = times.length > 0 ? [0, Math.min(...times), 1] : [1, 0, 1];
    return [{ a, b, part }, ...(oneWay ? [] : [{ a: b, b: a, part }])];
  });
  const open = new Map<PackPlace, Length>(chain.map((p) => [p, [0, 0, 0]]));
  const found = new Map<PackPlace, Length>();
  while (open.size > 0) {
    const [at, length] = [...open].reduce((best, next) => (shorter(next[1], best[1]) < 0 ? next : best));
    open.delete(at);
    found.set(at, length);
    for (const { a, b, part } of parts) {
      if (a !== at || found.has(b)) continue;
      const on: Length = [length[0] + part[0], length[1] + part[1], length[2] + part[2]];
      const had = open.get(b);
      if (!had || shorter(on, had) < 0) open.set(b, on);
    }
  }
  return found;
}

/** The nearest first: by the shortest way to the settlement or a place in it; those with no way after, in the order given. */
function byWay(places: readonly PackPlace[], settlements: readonly PackPlace[], found: ReadonlyMap<PackPlace, Length>): PackPlace[] {
  const lengthTo = new Map<PackPlace, Length>();
  for (const [at, length] of found) {
    for (const p of [at, ...ancestorsOf(places, at)]) if (settlements.includes(p) && (!lengthTo.has(p) || shorter(length, lengthTo.get(p)!) < 0)) lengthTo.set(p, length);
  }
  return [...settlements].sort((a, b) => {
    const [x, y] = [lengthTo.get(a), lengthTo.get(b)];
    return x && y ? shorter(x, y) : x ? -1 : y ? 1 : 0;
  });
}

/** The hexes beside a hex that its pack has, by number: on the grid of the nearest place round it that has one. */
export function packHexesBeside(places: readonly PackPlace[], hex: PackPlace): PackPlace[] {
  const gridOf = (p: PackPlace) => ancestorsOf(places, p).find((up) => up.grid);
  const holder = gridOf(hex);
  if (!holder?.grid || !hex.hex) return [];
  const numbers = hexesBeside(holder.grid, hex.hex);
  return listedPlaces(places)
    .filter((p) => p.packId === hex.packId && p.hex && numbers.includes(p.hex) && gridOf(p) === holder)
    .sort((a, b) => a.hex!.localeCompare(b.hex!));
}

/**
 * Near here for End expedition: up from the party's place until it is outside the dungeon, then the settlements of that
 * Area or hex, the one with the shortest way first and picked; with none, that hex, picked, and the hexes beside it;
 * with no hex either, the Region's settlements, and none is picked, for the app cannot tell which is near.
 */
export function nearToEnd(places: readonly PackPlace[], current: PackPlace | null, ways: readonly Way[], units: TimeUnits): NearToEnd {
  if (!current) return NOTHING;
  const chain = [current, ...ancestorsOf(places, current)];
  const settlements = settlementsNear(places, chain);
  if (settlements.length > 0) {
    const near = byWay(places, settlements, waysFrom(places, chain, ways, units)).slice(0, NEAR_MOST);
    return { places: near, pick: near[0]! };
  }
  const { hex } = outsideOf(chain);
  if (hex) return { places: [hex, ...packHexesBeside(places, hex)].slice(0, NEAR_MOST), pick: hex };
  const region = chain.find((p) => p.type === 'region');
  return { places: region ? settlementsIn(places, region).slice(0, NEAR_MOST) : [], pick: null };
}

/**
 * The line under a place's name: "Small town, Saltmere Fen", "Hex 0412, Saltmere Fen"; '' when the pack says neither. A
 * comma for the drawn middle dot (06, words rule 11).
 */
export function endPlaceLine(places: readonly PackPlace[], place: PackPlace): string {
  const kind = place.hex ? `Hex ${place.key ?? place.hex}` : place.size;
  return [kind, regionOf(places, place)?.name].filter(Boolean).join(', ');
}

export interface EndPlaces {
  /** The packs' places. */
  places: readonly PackPlace[];
  /** The campaign's own places, newest first; empty when they could not be read. */
  known: readonly Place[];
  near: NearToEnd;
}

/** The pack's ways as far as `nearToEnd` needs them; one that opens only after something is no way yet. None when they cannot be read. */
async function loadWays(db: Db, packId: string): Promise<Route[]> {
  const rows = rowsOf(await readEntries(db, { packIds: [packId], kinds: ['route'], fields: ['from', 'to', 'oneWay', 'travel', 'opensAfter', 'onlyAfter'], hidden: true }));
  return (rows ?? []).flatMap((row) => readRoute(row.packEntryId, row.data) ?? []).filter((route) => !route.opensAfter && !route.onlyAfter);
}

/** What the pop-up reads as it opens, for a party at `at` (a pack's place); null when the packs' places cannot be read. */
export async function loadEndPlaces(db: Db, campaignId: string, at: { packId: string; entryId: string } | null, units: TimeUnits): Promise<EndPlaces | null> {
  const [places, known] = await Promise.all([loadPackPlaces(db, campaignId), loadRecentPlaceRows(db, campaignId, KNOWN_MOST)]);
  if (!places) return null;
  const current = at ? (placeOf(places, at.packId, at.entryId) ?? null) : null;
  // The ways are read only where they decide: with two settlements or more.
  const asks = current && settlementsNear(places, [current, ...ancestorsOf(places, current)]).length > 1;
  return { places, known, near: nearToEnd(places, current, asks ? await loadWays(db, current.packId) : [], units) };
}
