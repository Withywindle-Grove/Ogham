// The stand-in's copy of one who stayed in a town and comes back to the group, and of the results that a town's dawn opens
// (#2683, …_town_2683_dawn_and_stayed.sql). Held to the database by src/testing/scenarios/townReturn.scenario.ts,
// townReturnHidden.scenario.ts and townDawnResults.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.trip_ends_in from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.parted_since from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.trail_until from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.trip_group from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.place_called from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.entry_named_since from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.trip_told from 20270102002110_town_last_repairs.sql
// mirrors: private.trip_untold_to from 20270102002110_town_last_repairs.sql
// mirrors: private.xp_of_trip from 20270102002110_town_last_repairs.sql
// mirrors: private.dawn_results from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.came_to_town_at from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.level_phase from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: public.level_phase from 20270102002050_town_2683_dawn_and_stayed.sql
import { locationNow } from './bookRowShows.ts';

type Row = Record<string, unknown>;

export interface ReturnTables {
  actors: Row[];
  waiting_encounters: Row[];
  party_xp_lines: Row[];
  members: Row[];
  character_settlements: Row[];
  expeditions: Row[];
  events: Row[];
  places: Row[];
  group_places: Row[];
  party_group_members: Row[];
  library_entries: Row[];
  library_entry_secrets: Row[];
}

const isLive = (row: Row) => (row.left_by ?? null) === null && row.undone !== true;
const playedBy = (a: Row, user: unknown) => (a.owner_type ?? 'user') === 'user' && a.owner_user_id === user;
const inPlay = (a: Row) => (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active';
const isPc = (a: Row) => (a.kind ?? 'pc') === 'pc';
/** When a row was made, by its line in the log: two rows of one moment keep their order. One a test placed there comes first. */
export const madeAt = (tables: Pick<ReturnTables, 'events'>, id: unknown) => Number(tables.events.find((e) => e.target_id === id && e.before === null)?.seq ?? -1);
/** When a row was last shown, by its line in the log: what `shown_at` says in the database. */
export const shownIn = (tables: Pick<ReturnTables, 'events'>, id: unknown) =>
  Math.max(-1, ...tables.events.filter((e) => e.target_id === id && 'shown_at' in ((e.after as Row | null) ?? {})).map((e) => Number(e.seq)));
export const wentOn = (trip: Row, actor: unknown) => ((trip.who_went as unknown[] | null) ?? []).includes(actor);
/** The campaign's expeditions that stand, the newest first. */
export const tripsOf = (tables: ReturnTables, campaign: unknown): Row[] =>
  tables.expeditions
    .filter((x) => x.campaign_id === campaign && x.undone !== true)
    .map((trip, at) => ({ trip, at, made: madeAt(tables, trip.id) }))
    .sort((a, b) => b.made - a.made || b.at - a.at)
    .map(({ trip }) => trip);
const groupOf = (tables: ReturnTables, actor: unknown) => Number(tables.party_group_members.find((m) => m.actor_id === actor)?.group_number ?? 1);

/** private.stands_in_town, by the whole pack. */
function standsIn(tables: ReturnTables, place: Row, town: Row): boolean {
  if (place === town) return true;
  if (!town.pack_id || place.pack_id !== town.pack_id) return false;
  const goal = locationNow(tables, town.pack_id, town.pack_entry_id);
  const seen: Row[] = [];
  for (let at = locationNow(tables, place.pack_id, place.pack_entry_id); at && !seen.includes(at); ) {
    if (at === goal) return true;
    seen.push(at);
    const kept = tables.library_entry_secrets.find((s) => s.id === at!.id)?.data as Row | undefined;
    const parent = kept?.parentId ?? (at.data as Row | undefined)?.parentId;
    at = typeof parent === 'string' ? locationNow(tables, place.pack_id, parent.trim()) : undefined;
  }
  return false;
}

/** The visits of a trip that say where a character's group was, the newest first: the group's own, or those of another that went. */
function visitsOn(tables: ReturnTables, trip: Row, actor: unknown, current = false): Row[] {
  const all = tables.group_places
    .map((visit, at) => ({ visit, at, made: madeAt(tables, visit.id) }))
    .filter(({ visit }) => visit.expedition_id === trip.id && !visit.undone && !(current && visit.moved_on))
    .sort((a, b) => b.made - a.made || b.at - a.at)
    .map(({ visit }) => visit);
  const group = groupOf(tables, actor);
  // A group that some who went are in now; a number used again by others says nothing of the trip.
  const theirs = current ? all.filter((v) => tables.actors.some((a) => wentOn(trip, a.id) && groupOf(tables, a.id) === Number(v.group_number))) : [];
  const from = theirs.length > 0 ? theirs : all;
  const number = from.some((v) => Number(v.group_number) === group) ? group : Number(from[0]?.group_number);
  return all.filter((v) => Number(v.group_number) === number);
}
const placeOf = (tables: ReturnTables, id: unknown) => tables.places.find((p) => p.id === id && !p.undone);

/** private.trip_ends_in. */
export function endsIn(tables: ReturnTables, trip: Row, actor: unknown, town: unknown): boolean {
  const last = visitsOn(tables, trip, actor, true)[0];
  const [place, there] = [placeOf(tables, last?.place_id), placeOf(tables, town)];
  return !!place && !!there && standsIn(tables, place, there);
}

const settledAt = (tables: ReturnTables, actor: unknown) => tables.character_settlements.find((s) => s.actor_id === actor && isLive(s));

/** private.went_without, for the row a character has now. */
export function leftWithout(tables: ReturnTables, actor: unknown): boolean {
  const here = settledAt(tables, actor);
  const newest = here && tripsOf(tables, here.campaign_id)[0];
  return !!newest && newest.id !== here.expedition_id && !wentOn(newest, actor) && !((newest.ended_at ?? null) !== null && endsIn(tables, newest, actor, here.place_id));
}

/** private.parted_since: the log's line number of the start that left the character behind; null for one with the group. */
function partedSince(tables: ReturnTables, actor: unknown): number | null {
  const here = settledAt(tables, actor);
  if (!here) {
    const hireling = tables.actors.find((a) => a.id === actor && a.kind === 'hireling' && a.owner_user_id);
    const own = hireling ? tables.actors.filter((a) => a.campaign_id === hireling.campaign_id && playedBy(a, hireling.owner_user_id) && isPc(a) && inPlay(a)) : [];
    return own.length > 0 && own.every((a) => leftWithout(tables, a.id)) ? Math.max(...own.map((a) => partedSince(tables, a.id)!)) : null;
  }
  if (!leftWithout(tables, actor)) return null;
  let since: number | null = null;
  for (const trip of tripsOf(tables, here.campaign_id)) {
    const made = madeAt(tables, trip.id);
    if (trip.id === here.expedition_id || wentOn(trip, actor)) break;
    if ((trip.ended_at ?? null) !== null && endsIn(tables, trip, actor, here.place_id)) break;
    since = made;
  }
  return since;
}

/** private.trail_until: the line number up to which a reader knows a group's places; null for nobody of theirs who stays there. */
export function trailUntil(tables: ReturnTables, campaign: unknown, group: number, reader: unknown): number | null {
  const parted = tables.actors
    .filter((a) => a.campaign_id === campaign && playedBy(a, reader) && inPlay(a) && groupOf(tables, a.id) === group)
    .flatMap((a) => partedSince(tables, a.id) ?? []);
  return parted.length > 0 ? Math.max(...parted) : null;
}

/** private.place_called: a place's name for players, as it was at that line of the log. */
export function placeCalled(tables: Pick<ReturnTables, 'events'>, place: Row, until: number): string {
  const was = (key: string) => {
    const change = tables.events.find((e) => until !== Infinity && e.target_table === 'places' && e.target_id === place.id && Number(e.seq) >= until && key in ((e.before as Row | null) ?? {}));
    return change ? (change.before as Row)[key] : place[key];
  };
  return String(was('players_name') || was('name'));
}
/** private.entry_named_since: a place of the campaign got a name for players, or another one, for that entry since then. */
export const namedSince = (tables: Pick<ReturnTables, 'events' | 'places'>, entryNow: (pack: unknown, entryId: unknown) => Row | undefined, campaign: unknown, pack: unknown, entry: Row, since: number): boolean =>
  since !== Infinity &&
  tables.places.some(
    (p) =>
      p.campaign_id === campaign && p.pack_id === pack && entryNow(p.pack_id, p.pack_entry_id) === entry &&
      ((madeAt(tables, p.id) >= since && String(p.players_name ?? '').trim() !== '') || placeCalled(tables, p, since) !== placeCalled(tables, p, Infinity)),
  );

/** private.trip_group: the group whose lines one who stayed in that town hears, the one that came back there. */
function tripGroup(tables: ReturnTables, trip: Row, town: unknown): number | null {
  const there = placeOf(tables, town);
  const visits = tables.group_places.filter((v) => v.expedition_id === trip.id && !v.undone && !v.moved_on);
  const groups = [...new Set(visits.map((v) => Number(v.group_number)))].sort((a, b) => a - b);
  const back = groups.find((group) => {
    const last = visits.filter((v) => Number(v.group_number) === group).sort((a, b) => madeAt(tables, b.id) - madeAt(tables, a.id))[0]!;
    const place = placeOf(tables, last.place_id);
    return !!place && !!there && standsIn(tables, place, there);
  });
  return back ?? groups[0] ?? null;
}

/** private.trip_told: a group's line of a trip that this reader, who stayed, has heard of since; `at`: when what stands on it was written. */
export function tripTold(tables: ReturnTables, line: Row, reader: unknown, at = -1): boolean {
  if (line.audience !== 'group') return false;
  // The XP of a trip's encounter names its readers and no group.
  const xpOf = line.target_table === 'party_xp_lines' ? tripOfXp(tables, tables.party_xp_lines.find((l) => l.id === line.target_id)) : undefined;
  // Any other line with no group's number names its own few readers (a fight in a town, #2278): it is of no trip.
  if (!xpOf && (line.group_number == null || !['travel_groups', 'encounter_answers', 'scene_votes'].includes(String(line.target_table)))) return false;
  const seq = Number(line.seq);
  // A start that was undone counts here: its lines stay with those who went.
  const trip = xpOf ?? tables.expeditions
    .filter((x) => x.campaign_id === line.campaign_id && madeAt(tables, x.id) <= seq)
    .sort((a, b) => madeAt(tables, b.id) - madeAt(tables, a.id))[0];
  if (!trip || trip.undone) return false;
  return tables.actors.some((a) => {
    if (a.campaign_id !== line.campaign_id || !playedBy(a, reader) || !isPc(a) || !inPlay(a) || wentOn(trip, a.id)) return false;
    // The row of one who stays is written in the start's own request.
    const start = tables.events.find((e) => e.target_id === trip.id && e.before === null);
    const stays = tables.character_settlements.filter((s) => {
      const made = tables.events.find((e) => e.target_id === s.id && e.before === null);
      return s.actor_id === a.id && s.undone !== true && (Number(made?.seq ?? -1) <= Number(start?.seq ?? -1) || (!!made?.request_id && made.request_id === start?.request_id));
    });
    const since = partedSince(tables, a.id);
    const stay = stays.at(-1);
    return !!stay && (!!xpOf || tripGroup(tables, trip, stay.place_id) === Number(line.group_number)) && (since === null || Math.max(seq, at) < since);
  });
}

/**
 * private.trip_untold_to: what came of that trip is not for this reader yet, whose characters all stay. A thing of no trip
 * (`trip` undefined) goes by its own line of the log, `made`.
 */
export function tripUntold(tables: ReturnTables, campaign: unknown, trip: Row | undefined, made: number, reader: unknown): boolean {
  const own = tables.actors.filter((a) => a.campaign_id === campaign && playedBy(a, reader) && isPc(a) && inPlay(a));
  // What came of a trip whose start was undone stays with those who went.
  if (trip?.undone && ((trip.who_went as unknown[] | null) ?? []).length > 0) return own.length > 0 && !own.some((a) => wentOn(trip, a.id));
  return own.length > 0 && own.every((a) => {
    const since = partedSince(tables, a.id);
    return since !== null && (trip ? madeAt(tables, trip.id) : made) >= since;
  });
}

/** private.xp_of_trip: the expedition of the encounter that a line of XP came from, with nobody picked for it. */
export function tripOfXp(tables: Pick<ReturnTables, 'waiting_encounters' | 'expeditions'>, xp: Row | undefined): Row | undefined {
  const card = xp?.from_kind === 'encounter' ? tables.waiting_encounters.find((w) => w.id === xp.from_ref && !Array.isArray(w.who)) : undefined;
  return card && tables.expeditions.find((x) => x.id === card.expedition_id);
}

export interface DawnResultParts {
  isTownCheck(key: unknown): boolean;
  whereOf(campaign: unknown, actor: unknown): { town: Row } | null;
}
/** The results that wait, by the time of a dawn. */
const waiting = (results: readonly Row[], campaign: unknown, at: number, parts: DawnResultParts) =>
  results.filter((r) => r.campaign_id === campaign && !r.revealed && !r.undone && r.secret !== false && Number(r.at_seconds) < at && !parts.isTownCheck(r.check_key));

/** private.dawn_results at one dawn; `opened` keeps the ids, as private.dawn_openings does. An Undo opens nothing. */
export function dawnResults(tables: ReturnTables & { check_results: Row[] }, campaign: unknown, at: number, undo: boolean, opened: Set<unknown>, parts: DawnResultParts): void {
  if (undo) return;
  const cast = tables.actors.filter((a) => a.campaign_id === campaign && isPc(a) && inPlay(a));
  for (const result of waiting(tables.check_results, campaign, at, parts)) {
    const trip = tables.expeditions.find((x) => x.id === result.expedition_id);
    const went = trip ? cast.filter((a) => wentOn(trip, a.id)) : [];
    const people = went.length > 0 ? went : cast;
    if (people.length === 0 || people.some((a) => !parts.whereOf(campaign, a.id))) continue;
    result.revealed = true;
    opened.add(result.id);
  }
}

export interface LevelPhaseParts {
  whereOf(campaign: unknown, actor: unknown): { town: Row } | null;
  dawnAfter(campaign: unknown, at: number): number;
  clock(campaign: unknown): number;
  mode(campaign: unknown): unknown;
  /** The expedition that a character's town is by (private.characters_in_towns). */
  broughtBy(campaign: unknown, actor: unknown): unknown;
}

/** private.came_to_town_at. */
function cameAt(tables: ReturnTables & { campaign_clocks: Row[] }, campaign: unknown, actor: unknown, town: Row, parts: LevelPhaseParts): number {
  const by = parts.broughtBy(campaign, actor) ?? null;
  const trip = tripsOf(tables, campaign).find((x) => by === null || x.id === by);
  if (!trip) return 0;
  let first: Row | undefined;
  for (const visit of visitsOn(tables, trip, actor)) {
    const place = tables.places.find((p) => p.id === visit.place_id);
    if (!place || !standsIn(tables, place, town)) break;
    first = visit;
  }
  const clock = tables.campaign_clocks.find((c) => c.campaign_id === campaign);
  const said = tables.events
    .filter((e) => first && e.target_table === 'campaign_clocks' && e.target_id === clock?.id && Number(e.seq) <= madeAt(tables, first.id) && 'seconds' in ((e.after as Row | null) ?? {}))
    .sort((a, b) => Number(b.seq) - Number(a.seq))[0];
  return Number(said ? (said.after as Row).seconds : (trip.started_at ?? 0));
}

/** private.level_phase, and public.level_phase for one who may not ask of this character (`own` false). */
export function levelPhase(tables: ReturnTables & { campaign_clocks: Row[] }, campaign: unknown, actor: unknown, own: boolean, parts: LevelPhaseParts): 'adventure' | 'downtime' {
  const underWay = tables.expeditions.some((x) => x.campaign_id === campaign && (x.ended_at ?? null) === null && !x.undone);
  if (own && !underWay && parts.mode(campaign) === 'downtime') return 'downtime';
  const town = own ? parts.whereOf(campaign, actor)?.town : undefined;
  if (!town) return underWay ? 'adventure' : 'downtime';
  return parts.dawnAfter(campaign, cameAt(tables, campaign, actor, town, parts)) <= parts.clock(campaign) ? 'downtime' : 'adventure';
}
