// An Area's own fields, and the Area a place sits in (lb-19; spec adventure-format, B1, ticket #372). Pure: a place entry
// in, its Area fields out; a place and its pack's places in, the nearest Area up its `parentId` chain out; a route in,
// whether its own time is free (ar-1, ar-1d to ar-1g). Nothing in the app reads them yet (07 Adventure packs §2): the
// checker does (scripts/pack-areas.mjs), and the loops that play an Area's mode and its arrival place will.
// An Area's knowledge is its own `gm.sections` (⚑ B-1 ruled B, 2026-12-01), read as any place's (placeFacts.ts).

import { isArea, isLocation, placeTypeOf, type PackPlace } from './placeTree.ts';

/** The ways an Area is played (lb-19), as a pack writes them. */
export const AREA_MODES = ['pointToPoint', 'dungeon', 'settlement'] as const;
export type AreaMode = (typeof AREA_MODES)[number];

/** An Area's own fields as written (lb-19): each null when the pack gives none, or none the app can read. */
export interface AreaFields {
  /** How the Area is played; null when absent or not one of `AREA_MODES` (pack:check names it). */
  mode: AreaMode | null;
  /** The id of the Location the party arrives at, trimmed; null when absent or not words. */
  arrivalId: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * A place entry's Area fields (lb-19), or null when the place is not an Area. Whether it is one is read only through
 * `placeTypeOf` with the pack's format version (E-D2): a version 4 `area`, a version 1 to 3 `site`.
 */
export function readArea(data: unknown, formatVersion: number): AreaFields | null {
  if (!isRecord(data) || !isArea({ type: placeTypeOf(data.type, formatVersion) })) return null;
  const mode = (AREA_MODES as readonly unknown[]).includes(data.mode) ? (data.mode as AreaMode) : null;
  return { mode, arrivalId: words(data.arrivalId) || null };
}

/** A place as the Area rules read it: a pack place's few fields, its type in the new words, its arrival place if an Area. */
export type AreaPlace = Pick<PackPlace, 'packId' | 'entryId' | 'parentId' | 'type' | 'hex'> & { arrivalId?: string | null };

/**
 * One pack's place entries as the Area rules read them: each type read by the pack's format version (`placeTypeOf`),
 * each Area with its `arrivalId` (`readArea`). An entry without an id is left out.
 */
export function areaPlacesOf(locations: readonly unknown[], formatVersion: number, packId = ''): AreaPlace[] {
  return locations.flatMap((raw): AreaPlace[] => {
    if (!isRecord(raw) || !words(raw.id)) return [];
    const hex = words(raw.hex);
    return [{ packId, entryId: words(raw.id), parentId: words(raw.parentId) || null, type: placeTypeOf(raw.type, formatVersion), hex: hex || null, arrivalId: readArea(raw, formatVersion)?.arrivalId ?? null }];
  });
}

/**
 * The Area a place sits in (lb-19; the spec's one shared rule): the place itself when it is an Area, else the nearest
 * Area up its `parentId` chain, in its own pack; null when none is. A loop in a pack ends the climb.
 */
export function areaOf<P extends Pick<AreaPlace, 'packId' | 'entryId' | 'parentId' | 'type'>>(place: P, places: readonly P[]): P | null {
  const seen = new Set<P>();
  let at: P | undefined = place;
  while (at && !seen.has(at)) {
    if (isArea(at)) return at;
    seen.add(at);
    const packId: string = at.packId;
    const parentId: string | null = at.parentId;
    at = parentId ? places.find((p) => p.packId === packId && p.entryId === parentId) : undefined;
  }
  return null;
}

/** Whether a route's own time is free, and the obstacle's extra turns that still count (ar-1, ar-1e). */
export interface ArrivalTrip {
  free: boolean;
  extraTurns: number;
}

/**
 * The free trip into an arrival place (ar-1, ar-1d to ar-1g, ruled 2026-12-02): a route's own time is free when its `to`
 * is the `arrivalId` of the Area that place sits in (`areaOf`), from any Location, of that Area or another; leaving the
 * arrival place costs its way's time. An obstacle's `extraTurns` still count; no route is added. `places` are the
 * route's own pack's (`areaPlacesOf`). Read by nothing yet (G-251).
 */
export function arrivalTrip(route: { to: string }, obstacle: { extraTurns: number } | null, places: readonly AreaPlace[]): ArrivalTrip {
  const extraTurns = obstacle?.extraTurns ?? 0;
  const to = places.find((p) => p.entryId === route.to);
  if (!to || !isLocation(to)) return { free: false, extraTurns };
  const area = areaOf(to, places);
  return { free: !!area?.arrivalId && area.arrivalId === to.entryId, extraTurns };
}
