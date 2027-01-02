// The stand-in's copy of the rows of a place read ahead that wait for a group (#2388;
// 20270102001572_scene_2388_eyes_ahead.sql): the GM's eye, the GM's read, the arrival and its Undo. Held to the database
// by src/testing/scenarios/rowsAhead.scenario.ts. Its triggers on group_places are called by hand (fakeDb.ts). The copies,
// checked by the function-lineage check:
// mirrors: private.entry_id_now from 20270102001572_scene_2388_eyes_ahead.sql
// mirrors: private.rows_shown_at from 20270102001730_town_2244_eyes.sql
// mirrors: public.place_rows_ready from 20270102001572_scene_2388_eyes_ahead.sql
// mirrors: public.ready_place_row from 20270102002230_town_2751_stayers_map_and_eyes.sql
// mirrors: private.show_ways_of_row from 20270102001572_scene_2388_eyes_ahead.sql
// mirrors: private.places_opened_at from 20270102002230_town_2751_stayers_map_and_eyes.sql
// mirrors: private.show_rows_ahead from 20270102002230_town_2751_stayers_map_and_eyes.sql
// mirrors: private.take_rows_ahead_back from 20270102001572_scene_2388_eyes_ahead.sql
import { keyedName } from '../../modules/expedition/placeTree.ts';
import { liveShows, locationNow, placeInTown, rowMoment, rowWords, type BookRowTables } from './bookRowShows.ts';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface RowsAheadTables extends BookRowTables {
  place_rows_ahead: Row[];
  way_reveals: Row[];
}

/** What the stand-in gives the functions below: who asks, a repeat of a request, and how a row is written. */
export interface RowsAheadParts<Tag> {
  isGm(campaign: unknown): boolean;
  newId(kind: string): string;
  /** The log's newest line number: the moment of a carried row. */
  now(): number;
  /** The record this request made already (private.made_by_request). */
  madeBefore(tag: Tag): unknown;
  change(table: 'place_rows_ahead' | 'place_row_shows' | 'way_reveals', row: Row, patch: Row, tag: Tag): void;
  log(table: 'place_rows_ahead' | 'way_reveals', row: Row, tag: Tag): void;
  currentVisit(campaign: unknown, group: number): Row | undefined;
  plain(words: string): string;
  /** private.keep_names_in_place_row: the magic items that the words name. */
  withNames(place: Row, words: Row): Row;
  /** private.route_whole. */
  routeWhole(pack: string, route: string): Row | null;
  wayHidden(pack: unknown, route: unknown): boolean;
  wayShown(campaign: unknown, pack: unknown, route: unknown): boolean;
  /** private.entry_in_play; `anyPart`: leave the entry's part out of it. */
  inPlay(campaign: unknown, entry: Row, anyPart?: boolean): boolean;
}

const said = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const live = (a: Row) => !a.undone && !a.replaced;

export function rowsAhead<Tag>(tables: RowsAheadTables, parts: RowsAheadParts<Tag>) {
  const refused = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
  const copy = (row: Row | undefined): Result => ({ data: row ? structuredClone(row) : null, error: null });
  const idNow = (pack: unknown, entry: unknown) => String(locationNow(tables, pack, entry)?.pack_entry_id ?? entry);
  const ofGroup = (campaign: unknown, pack: unknown, entry: string, group: number) =>
    tables.place_rows_ahead.filter((a) => a.campaign_id === campaign && a.group_number === group && a.pack_id === pack && live(a) && idNow(pack, a.pack_entry_id) === entry);
  const shownAt = (campaign: unknown, pack: unknown, entry: string, group: number) =>
    tables.place_row_shows.filter((s) => {
      const place = tables.places.find((p) => p.id === s.place_id && !p.undone && p.pack_id === pack);
      return !!place && s.campaign_id === campaign && [0, group].includes(Number(s.group_number)) && s.shown === true && live(s) && idNow(pack, place.pack_entry_id) === entry;
    });

  /** private.places_opened_at: the place, and in a town every place inside that town, each by the id its entry has now. */
  const openedAt = (here: Row): { place: Row; entry: string }[] => {
    const own = { place: here, entry: idNow(here.pack_id, here.pack_entry_id) };
    const isTown = here.safety != null || here.settlement != null;
    const town = isTown ? own.entry : placeInTown(tables, here) ? idNow(here.pack_id, here.pack_parent_id) : null;
    const inside = tables.places
      .filter((p) => town !== null && p.campaign_id === here.campaign_id && p.pack_id === here.pack_id && !p.undone && p.id !== here.id && p.pack_entry_id && p.pack_parent_id != null && idNow(p.pack_id, p.pack_parent_id) === town)
      .map((place) => ({ place, entry: idNow(place.pack_id, place.pack_entry_id) }));
    return [own, ...inside.filter((p) => p.entry !== own.entry)];
  };

  /** The group is where this row opens now: at its place, or in the town that the place is in. */
  const isThere = (a: Row) => {
    const visit = parts.currentVisit(a.campaign_id, Number(a.group_number));
    const here = visit && tables.places.find((p) => p.id === visit.place_id && p.pack_id === a.pack_id);
    return !!here && openedAt(here).some((o) => o.entry === idNow(a.pack_id, a.pack_entry_id));
  };

  const rpcs = {
    place_rows_ready: ({ campaign, pack, place_entry, party_group }: Row): Result => {
      if (!parts.isGm(campaign)) return { data: [], error: null };
      const at = [campaign, pack, idNow(pack, said(place_entry)), Number(party_group)] as const;
      const eye = (waits: boolean) => (r: Row) => ({ row_id: r.row_id, table_row: r.table_row ?? null, waits });
      return { data: [...shownAt(...at).map(eye(false)), ...ofGroup(...at).filter((a) => a.waiting).map(eye(true))], error: null };
    },
    ready_place_row: ({ campaign, pack, place_entry, party_group, book_row, ready_it, tapped_row }: Row, tag: Tag): Result => {
      if (!parts.isGm(campaign)) return refused("You don't have permission to do that.", '42501');
      const made = parts.madeBefore(tag);
      if (made) return copy(tables.place_rows_ahead.find((a) => a.id === made));
      const group = Number(party_group);
      const tapped = typeof tapped_row === 'number' ? tapped_row : null;
      const entry = idNow(pack, said(place_entry));
      const same = (r: Row) => r.row_id === book_row && (r.table_row ?? null) === tapped;
      const row = ofGroup(campaign, pack, entry, group).find(same);
      const standing = shownAt(campaign, pack, entry, group).filter(same);
      if (ready_it !== true) {
        if (row?.waiting) parts.change('place_rows_ahead', row, { waiting: false }, tag);
        for (const s of standing) parts.change('place_row_shows', s, { shown: false }, tag);
        return copy(row);
      }
      if (row?.waiting || standing.length > 0) return copy(row);
      if (!tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack)) return refused("That adventure isn't in this campaign.");
      if (isThere({ campaign_id: campaign, group_number: group, pack_id: pack, pack_entry_id: entry })) return refused('That group is there now. Go back to the Scene and tap the eye there.');
      const words = rowWords(tables, { campaign_id: campaign, pack_id: pack, pack_entry_id: entry }, String(book_row), tapped, parts.plain);
      if (typeof words === 'string') return refused(words);
      if (row) {
        parts.change('place_rows_ahead', row, { waiting: true }, tag);
        return copy(row);
      }
      const fresh: Row = { id: parts.newId('place-row-ahead'), campaign_id: campaign, pack_id: pack, pack_entry_id: entry, group_number: group, row_id: book_row, table_row: tapped, waiting: true, arrival_id: null, show_id: null, undone: false, replaced: false };
      tables.place_rows_ahead.push(fresh);
      parts.log('place_rows_ahead', fresh, tag);
      return copy(fresh);
    },
  };

  /** private.show_ways_of_row: the hidden ways that the row describes, in play and not shown yet. */
  function showWays(campaign: unknown, pack: unknown, entry: string, rowId: unknown, tag: Tag) {
    const here = locationNow(tables, pack, entry);
    // As public.campaign_ways_on: at a place that is itself off, every way counts.
    const hereOff = !!here && !parts.inPlay(campaign, here);
    for (const route of tables.library_entries.filter((e) => e.pack_id === pack && e.kind === 'route' && !e.removed)) {
      const id = String(route.pack_entry_id);
      const whole = parts.routeWhole(String(pack), id) ?? {};
      const rows = (typeof whole.rows === 'object' && whole.rows ? whole.rows : {}) as Row;
      const [from, to] = [idNow(pack, said(whole.from)), idNow(pack, said(whole.to))];
      if (!(from === entry && said(rows.from) === rowId) && !(to === entry && said(rows.to) === rowId)) continue;
      if (!parts.wayHidden(pack, id) || parts.wayShown(campaign, pack, id)) continue;
      const farEntry = from === entry ? to : from;
      const far = locationNow(tables, pack, farEntry);
      const had = tables.places.some((p) => p.campaign_id === campaign && p.pack_id === pack && !p.undone && idNow(pack, p.pack_entry_id) === farEntry);
      if (!hereOff && (!parts.inPlay(campaign, route, had) || (!had && far && !parts.inPlay(campaign, far)))) continue;
      const label = far ? keyedName(said((far.data as Row | undefined)?.key), String(far.name)).trim().slice(0, 200) || null : null;
      const mark = tables.way_reveals.find((w) => w.campaign_id === campaign && w.pack_id === pack && w.route_entry_id === id && !w.undone);
      if (mark) {
        parts.change('way_reveals', mark, { shown: true, ...(label ? { label } : {}) }, tag);
        continue;
      }
      const made: Row = { id: parts.newId('way-reveal'), campaign_id: campaign, pack_id: pack, route_entry_id: id, label, shown: true, undone: false, version: 1 };
      tables.way_reveals.push(made);
      parts.log('way_reveals', made, tag);
    }
  }

  /** The trigger show_rows_ahead: a group's new visit shows it what waits there. */
  function arrived(visit: Row, tag: Tag) {
    const here = tables.places.find((p) => p.id === visit.place_id);
    if (!here?.pack_id || !here.pack_entry_id) return;
    const group = Number(visit.group_number);
    const opened = openedAt(here).flatMap(({ place, entry }) => ofGroup(visit.campaign_id, here.pack_id, entry, group).filter((a) => a.waiting).map((ahead) => ({ ahead, place, entry })));
    for (const { ahead, place, entry } of opened) {
      const tapped = (ahead.table_row as number | null) ?? null;
      // In a town the row is open to everyone, under the number 0 (#2244).
      const target = placeInTown(tables, place) ? 0 : group;
      const rows = liveShows(tables, place, [0, target], String(ahead.row_id), tapped);
      const standing = rows.find((s) => Number(s.group_number) === target);
      let made: string | null = null;
      if (rows[0]?.shown !== true) {
        const words = rowWords(tables, place, String(ahead.row_id), tapped, parts.plain);
        // The pack no longer has the row, or it can't be shown: it goes on waiting.
        if (typeof words === 'string') continue;
        const moment = rowMoment(parts.now());
        if (standing) Object.assign(standing, { replaced: true, replaced_at: moment });
        made = parts.newId('place-row-show');
        tables.place_row_shows.push({ id: made, campaign_id: visit.campaign_id, place_id: place.id, group_number: target, row_id: ahead.row_id, table_row: tapped, words: parts.withNames(place, words.words), book_order: words.at, shown: true, shown_at: moment, undone: false, replaced: false, replaced_at: null, carried: true, stands_on: [], created_at: moment });
      }
      Object.assign(ahead, { waiting: false, arrival_id: visit.id, show_id: made });
      if (tapped === null) showWays(visit.campaign_id, place.pack_id, entry, ahead.row_id, tag);
    }
  }

  /** The trigger take_rows_ahead_back: the visit was undone. */
  function takenBack(visit: Row) {
    for (const ahead of tables.place_rows_ahead.filter((a) => a.arrival_id === visit.id && live(a))) {
      const show = tables.place_row_shows.find((s) => s.id === ahead.show_id && s.shown === true && live(s));
      if (!show) continue;
      const moment = rowMoment(parts.now());
      Object.assign(show, { replaced: true, replaced_at: moment });
      const before = tables.place_row_shows.find((s) => s !== show && s.place_id === show.place_id && s.group_number === show.group_number && s.row_id === show.row_id && (s.table_row ?? null) === (show.table_row ?? null) && s.replaced_at === show.created_at && s.shown !== true && !s.undone);
      if (before) tables.place_row_shows.push({ ...structuredClone(before), id: parts.newId('place-row-show'), carried: true, created_at: moment, replaced: false, replaced_at: null });
      Object.assign(ahead, { waiting: true, arrival_id: null, show_id: null });
    }
  }

  return { rpcs, arrived, takenBack, isThere };
}
