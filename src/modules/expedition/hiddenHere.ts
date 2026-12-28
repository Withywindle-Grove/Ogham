// What is hidden here (DT3 of docs/specs/dungeon-turn.md; #949; frame 82-3 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10; stories 30 to 37). The GM's
// alone: the pack's hidden routes leaving the party's place (`packHidesWay`, of any type) and the place's hazards, each
// with its chance and die where the pack gives one, whether the players see it now, and who searched here on which
// turn (DT2's lines). A route is shown or hidden again by DT-A's `way.reveal` (`way_reveals`); a hazard by the eye
// of the row of the place's book text that describes it (its `row`, place.showRow / place.hideRow; #2346). No screen here: src/app/HiddenHere.tsx.
import type { Db } from '../../core/supabase.ts';
import { readablePart, readEntries, rowsOf, type WholeEntryRow } from '../library/entryRead.ts';
import { readRoute, wayType } from '../library/routes.ts';
import { ofKindByRef } from '../library/stack.ts';
import { bookRowsOf, showsWhole } from './bookRows.ts';
import { chanceText } from './checks.ts';
import { readHazards } from './hazards.ts';
import { waysFrom, type WayFromHere } from './moveOnWays.ts';
import { packHidesWay } from './packWays.ts';
import type { PlayerAction } from './playerActions.ts';
import type { Piece } from './placePlay.ts';
import { loadPlaceChain } from './placeRules.ts';
import { waysInPlay } from './placesInPlay.ts';
import { keyedName } from './placeTree.ts';
import { loadRenames, type PackLocationReads } from './renamedPlaces.ts';
import { loadRouteIds } from './renamedWays.ts';
import { loadWayReveals } from './wayStates.ts';

/**
 * The common player action whose lines count as a search here ("Pell searched here on turn 12."), and whose chance a
 * hidden route shows: the setting's action of this id (07 names the Doors ids the same way).
 */
export const SEARCH_ACTION = 'search';

export const HIDDEN_HERE_WORDS = {
  title: 'Hidden here',
  /** The button that opens it, on the GM's place page. */
  open: 'Hidden here',
  show: (what: string) => `Show players: ${what}`,
  shown: (what: string) => `Shown to the players: ${what}`,
  hidden: (what: string) => `Hidden from the players: ${what}`,
  searched: (name: string, step: string | null) => (step ? `${name} searched here on ${step}.` : `${name} searched here.`),
  springs: 'Springs on',
  nothing: 'The pack hides nothing here.',
  noOneSearched: 'No one has searched here yet.',
  noRow: 'Nothing to show: the pack gives this hazard no row for the players. Tell it in the story.',
  tableRow: 'This hazard is a table. Show or hide its rows one by one in the book’s text.',
  reading: 'Reading what the pack hides here…',
  notRead: "Couldn't read what the pack hides here. Check your connection.",
  handMade: 'A place typed by hand hides nothing the app knows of.',
} as const;

/** A hidden route leaving the party's place, as Hidden here lists it. */
export interface HiddenRoute {
  routeId: string;
  /** "A secret door", "A hidden door", "A hidden way". */
  title: string;
  /** The pack's notes on it, then where it leads: "north wall of 1, to 5. Hidden store". */
  detail: string;
  /**
   * Where it leads, for `way.reveal` to keep and its log line to say: "5. Hidden store". Its readable words alone: a number
   * the pack keeps for the GM stands in `detail` only, and is never stored (#1962).
   */
  label: string;
  /** Shown to the players in this campaign (way_reveals). */
  shown: boolean;
}

/** One of the place's hazards, as Hidden here lists it. */
export interface HiddenHazard {
  key: string;
  name: string;
  /** Its trigger, the GM's words; null when the pack gives none. */
  trigger: string | null;
  /** "1–3 on d8", the chance it springs; null when the pack gives none. */
  chance: string | null;
  /** The row of the place's book text that describes it, which its eye shows; null when the pack names none the GM can show. */
  row: string | null;
  /** That row is a table, whose rows each have an eye of their own on the card: this eye only tells whether one is shown. */
  table: boolean;
  /** Whether this group's players read it now: its row, or a look shown before #2346. */
  shown: boolean;
  /** The old piece of its look (`appearance`) while this group is shown it, so that its eye can close it; else null. */
  lookShown: string | null;
}

/** A hazard as its book has it, without what the players are shown (`withShown`). */
export type ReadHazard = Omit<HiddenHazard, 'shown' | 'lookShown'>;

/** A search at this place: who, and the clock when they chose it. */
export interface Searched {
  actorId: string;
  clockSeconds: number;
}

/** What Hidden here reads; the routes' chance is the setting's Search's, given by the caller. */
export interface HiddenHereRead {
  routes: HiddenRoute[];
  hazards: ReadHazard[];
  searches: Searched[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** A hidden route's title, by the pack's `type`: a secret door, a door, or any other way. */
export function hiddenRouteTitle(type: string): string {
  if (type === 'secret') return 'A secret door';
  if (type === 'door') return 'A hidden door';
  return 'A hidden way';
}

/** The setting's Search chance ("1–2 on d8"), for a hidden route; null when the setting gives none. */
export function searchChance(setting: readonly PlayerAction[]): string | null {
  const chance = setting.find((a) => a.id === SEARCH_ACTION)?.chance ?? null;
  return chance && chance.on.length > 0 ? chanceText(chance) : null;
}

/**
 * The hazards with what this group is shown of each: its row, or a row of its table (`rowShown`), or its old look. A hazard's piece is the place's `hazard` piece made from its `appearance`
 * (placeFromPack.ts: its text the look, its GM value the hazard's name). Nothing shows a look any more; one shown
 * before stays in What we know until its eye here closes it.
 */
export function withShown(hazards: readonly ReadHazard[], appearances: ReadonlyMap<string, string | null>, pieces: readonly Piece[], rowShown: (rowId: string) => boolean): HiddenHazard[] {
  const used = new Set<string>();
  return hazards.map((h) => {
    const look = appearances.get(h.key) ?? null;
    const piece = look
      ? (pieces.find((p) => p.kind === 'hazard' && !used.has(p.id) && p.text === look && (p.gm.value === h.name || p.gm.value === '')) ?? pieces.find((p) => p.kind === 'hazard' && !used.has(p.id) && p.text === look))
      : undefined;
    if (piece) used.add(piece.id);
    const lookShown = piece?.shown ? piece.id : null;
    return { ...h, shown: lookShown !== null || (h.row !== null && rowShown(h.row)), lookShown };
  });
}

/**
 * Who searched here (story 32): each character's searches at this place, a line per turn, oldest first, named as the
 * caller names them ("Pell searched here on turn 12."); `stepAt` gives the mode's count at a clock ("turn 12"), null
 * where the mode counts none. A character the caller doesn't name is left out (never an id).
 */
export function searchedLines(searches: readonly Searched[], nameOf: (actorId: string) => string | null, stepAt: (clockSeconds: number) => string | null): string[] {
  const seen = new Set<string>();
  return [...searches]
    .sort((a, b) => a.clockSeconds - b.clockSeconds)
    .flatMap((s) => {
      const name = nameOf(s.actorId);
      if (!name) return [];
      const step = stepAt(s.clockSeconds);
      const key = `${s.actorId}|${step ?? s.clockSeconds}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [HIDDEN_HERE_WORDS.searched(name, step)];
    });
}

/**
 * The place as the pack has it now, the pack's routes, and the hidden ones leaving it (through renames), one with no
 * travel time too (#1961). Null when a read fails. The routes are read whole: a way whose `hidden` the pack keeps for the
 * GM is no open way (#1962).
 */
async function readHiddenWays(db: Db, place: { packId: string; entryId: string }, reads: PackLocationReads) {
  const [chain, routeRead, renames] = await Promise.all([
    loadPlaceChain(db, place.packId, place.entryId, reads),
    readEntries(db, { packIds: [place.packId], kinds: ['route'], hidden: true }),
    loadRenames(db, place.packId, reads),
  ]);
  const whole = rowsOf(routeRead);
  if (!chain || !whole || !renames) return null;
  const here = chain[0];
  const hidden = whole.flatMap((r) => {
    const route = readRoute(r.packEntryId, r.data);
    return route && packHidesWay(r.data) ? [{ route, barrier: null }] : [];
  });
  return { here, whole, renames, ways: waysFrom(hidden, here?.entryId ?? place.entryId, place.entryId, renames, true) };
}

/**
 * Whether the pack hides a way or gives a hazard at a place (#1669); null when it can't be read. It asks the pack only:
 * where the one hidden way is switched off in the campaign (`inPlayFrom`), it still says yes and the pop-up lists none.
 */
export async function hidesSomething(db: Db, place: { packId: string; entryId: string }): Promise<boolean | null> {
  const read = await readHiddenWays(db, place, new Map());
  return read && (read.ways.length > 0 || readHazards(read.here?.data ?? {}).length > 0);
}

/**
 * The hidden ways in play (#2086, as Move on offers them: `waysInPlay`), with those the GM has shown whatever is off (the
 * players still have them, and the eye here takes them back), and the entries they lead to; null when a read fails.
 */
async function inPlayFrom(db: Db, campaignId: string, here: { packId: string; entryId: string }, ways: readonly WayFromHere[], routes: readonly WholeEntryRow[], renames: ReadonlyMap<string, string>, shown: ReadonlySet<string>) {
  if (ways.length === 0) return { ways: [], fars: [] };
  const farIds = [...new Set(ways.map((w) => w.farEnd))];
  // A place made before its entry was renamed is stored under the old id.
  const madeAs = [...farIds, ...[...renames].flatMap(([old, now]) => (farIds.includes(now) ? [old] : []))];
  const [fars, made] = await Promise.all([
    readEntries(db, { packIds: [here.packId], kinds: ['location'], entryIds: [here.entryId, ...farIds], hidden: true }).then(rowsOf),
    db.from('places').select('pack_entry_id').eq('campaign_id', campaignId).eq('pack_id', here.packId).eq('undone', false).in('pack_entry_id', madeAs),
  ]);
  if (!fars || made.error) return null;
  const has = new Set((made.data ?? []).map((p) => renames.get(String(p.pack_entry_id)) ?? String(p.pack_entry_id)));
  const inPlay = await waysInPlay(db, campaignId, ways, here, [...fars, ...routes], (id) => has.has(id), (id) => shown.has(id));
  return inPlay && { ways: inPlay, fars };
}

/**
 * The GM's read of what is hidden at a campaign place made from a pack's location: the hidden routes leaving it (as
 * Move on reads links, through renames), the place's hazards (with their looks, for the old pieces), and the searches made
 * there (DT2's lines of the setting's Search, live or ended by the clock; never a replaced or cleared one). Null when
 * something can't be read.
 */
export async function loadHiddenHere(db: Db, campaignId: string, place: { id: string; packId: string; entryId: string }): Promise<(HiddenHereRead & { appearances: Map<string, string | null> }) | null> {
  const reads: PackLocationReads = new Map();
  const [read, reveals, lines, trip] = await Promise.all([
    readHiddenWays(db, place, reads),
    loadWayReveals(db, campaignId, place.packId, loadRouteIds(db, place.packId)),
    db.from('turn_actions').select('actor_id, clock_seconds, action_id, closed').eq('campaign_id', campaignId).eq('place_id', place.id).eq('undone', false),
    // The expedition under way: its turns count from its start, so only its own searches are said (review of #973, nit 3).
    db.from('expeditions').select('started_at').eq('campaign_id', campaignId).is('ended_at', null).eq('undone', false).maybeSingle(),
  ]);
  if (!read || !reveals || lines.error || trip.error) return null;
  const { here, whole, renames, ways } = read;
  const startedAt = trip.data ? Number(trip.data.started_at) : 0;
  const dataOf = new Map(whole.map((r) => [r.packEntryId, r.data]));
  const offered = await inPlayFrom(db, campaignId, { packId: place.packId, entryId: here?.entryId ?? place.entryId }, ways, whole, renames, reveals);
  if (!offered) return null;
  const seenRoutes = new Set<string>();
  const routes = offered.ways.flatMap((w): HiddenRoute[] => {
    if (seenRoutes.has(w.route.id)) return [];
    seenRoutes.add(w.route.id);
    const data = dataOf.get(w.route.id) ?? {};
    const far = ofKindByRef(offered.fars, 'location', w.farEnd);
    const named = (key: unknown) => (far ? keyedName(words(key) || null, words(far.name) || w.farEnd) : w.farEnd);
    const wholeName = named(far?.data.key);
    const notes = words(data.notes);
    return [
      {
        routeId: w.route.id,
        title: hiddenRouteTitle(wayType(data)),
        detail: notes ? `${notes}, to ${wholeName}` : `to ${wholeName}`,
        label: named(far && readablePart(far.data).key),
        shown: reveals.has(w.route.id),
      },
    ];
  });
  const appearances = new Map<string, string | null>();
  // The same reader as the card's: a hazard's eye here shows only what that row's own eye can.
  const tableByRow = new Map(bookRowsOf(here?.data ?? {}, []).flatMap((r) => (r.id !== null ? [[r.id, !showsWhole(r.block)] as const] : [])));
  const hazards = readHazards(here?.data ?? {}).map((h, i): ReadHazard => {
    const key = `hazard-${i}`;
    appearances.set(key, h.appearance);
    return {
      key,
      name: h.name,
      trigger: h.trigger,
      chance: h.chance && h.chance.on.length > 0 ? chanceText(h.chance) : null,
      row: h.row !== null && tableByRow.has(h.row) ? h.row : null,
      table: h.row !== null && tableByRow.get(h.row) === true,
    };
  });
  const searches = (lines.data ?? []).flatMap((r): Searched[] => {
    if (!isRecord(r) || r.action_id !== SEARCH_ACTION || (r.closed != null && r.closed !== 'turn')) return [];
    const seconds = Number(r.clock_seconds);
    if (seconds < startedAt) return [];
    return [
      {
        actorId: String(r.actor_id),
        clockSeconds: Number.isFinite(seconds) ? seconds : 0,
      },
    ];
  });
  return { routes, hazards, searches, appearances };
}
