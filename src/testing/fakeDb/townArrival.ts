// The stand-in's copy of the arrival in a town (#2252; …_town_2252_arrival.sql). The database writes a row at each move; the
// stand-in looks at each group's visit now and keeps a row from the first look, so a test that puts a visit straight into
// the tables has its arrival too. Held to the database by src/testing/scenarios/townArrival.scenario.ts and
// townArrivalHidden.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.stands_in_town from 20270102001960_town_2252_arrival.sql
// mirrors: private.arrival_picture from 20270102001960_town_2252_arrival.sql
// mirrors: private.note_town_arrival from 20270102002360_town_2844_first_start_arrival.sql
// mirrors: private.arrivals_waiting from 20270102001960_town_2252_arrival.sql
// mirrors: private.came_with_group from 20270102001960_town_2252_arrival.sql
// mirrors: private.town_name_told from 20270102001960_town_2252_arrival.sql
// mirrors: private.gm_scene_town_arrival from 20270102001960_town_2252_arrival.sql
// mirrors: private.town_part_arrival from 20270102001960_town_2252_arrival.sql
// mirrors: private.can_read_arrival_picture from 20270102001960_town_2252_arrival.sql
// mirrors: private.log_town_arrival from 20270102001960_town_2252_arrival.sql
// mirrors: public.add_arrival_picture from 20270102001960_town_2252_arrival.sql
// mirrors: public.arrival_not_now from 20270102001960_town_2252_arrival.sql
type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface ArrivalParts<Tag> {
  newId(): string;
  isGm(campaign: unknown): boolean;
  townOfGroup(campaign: unknown, group: number): Row | undefined;
  /** private.location_now; the entries around a place, itself first: as players read them, and whole. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  chain(pack: unknown, entryId: unknown, whole: boolean): Row[];
  /** An entry's data with what the pack keeps for the GM, and that part alone. */
  whole(entry: Row): Row;
  kept(entry: Row): Row;
  isRegion(pack: unknown, type: unknown): boolean;
  /** private.town_place_name of the town itself, and private.known_entry_name. */
  nameOf(town: Row): string | null;
  knownName(campaign: unknown, group: number, pack: unknown, entry: Row): string | null;
  plainText(words: string): string;
  groupOf(actor: unknown): number;
  staysBehind(actor: unknown): boolean;
  /** Whether a file of pack-files is there and is kept as art; its last save. */
  artIn(path: string): boolean;
  savedAs(path: string): unknown;
  /** The check of public.show_picture on a copy. */
  copyReady(campaign: unknown, copy: unknown): boolean;
  /** private.log_town_arrival: a line with no `before`, so the log offers no Undo on it. */
  logLine(row: Row, answered: boolean, tag: Tag): void;
}

const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function townArrival<Tag>(tables: Record<string, Row[]>, parts: ArrivalParts<Tag>) {
  const refused = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
  const placeAt = (id: unknown) => tables.places!.find((p) => p.id === id && !p.undone);

  const standsIn = (place: Row, town: Row): boolean =>
    place === town || (!!town.pack_id && place.pack_id === town.pack_id && parts.chain(place.pack_id, place.pack_entry_id, true).includes(parts.entryNow(town.pack_id, town.pack_entry_id) ?? town));

  const artOf = (campaign: unknown, town: Row): string | null => {
    const entry = town.pack_id ? parts.entryNow(town.pack_id, town.pack_entry_id) : undefined;
    const id = words(((entry?.data as Row | undefined)?.settlement as Row | undefined)?.arrival);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || !tables.campaign_packs!.some((cp) => cp.campaign_id === campaign && cp.pack_id === town.pack_id)) return null;
    const entries = tables.library_entries!.filter((e) => e.pack_id === town.pack_id && !e.removed);
    const isMap = entries.some((e) => e.kind === 'map' && words(e.pack_entry_id) === id);
    const crops = (e: Row) => ((e.data as Row).bookPictures ?? []) as Row[];
    const isCrop = entries.some((e) => e.kind === 'location' && crops(e).some((p) => p.id === id && p.type === 'crop'));
    const path = `${String(town.pack_id)}/${id}`;
    return !isMap && !isCrop && parts.artIn(path) ? path : null;
  };

  const madeBy = (id: unknown) => tables.events!.find((e) => e.target_id === id && e.before === null);
  /** The row of a group's visit now, if that visit was an arrival. */
  const noted = (visit: Row): Row | undefined => {
    const before = tables.town_arrivals!.find((t) => t.visit_id === visit.id);
    if (before) return before;
    const [made, started] = [madeBy(visit.id), madeBy(visit.expedition_id)];
    // The start itself: only Fast travel (#2255) brings the party somewhere, and the campaign's first start (#2844).
    const first = !tables.expeditions!.some((x) => x.campaign_id === visit.campaign_id && x.id !== visit.expedition_id && !x.undone);
    if (made && started && made.request_id === started.request_id && made.type !== 'expedition.fastTravel' && !first) return undefined;
    const group = Number(visit.group_number);
    const town = parts.townOfGroup(visit.campaign_id, group);
    if (!town || (visit.came_at ?? null) !== null) return undefined;
    const earlier = tables.group_places!
      .filter((v) => v !== visit && v.expedition_id === visit.expedition_id && Number(v.group_number) === group && !v.undone)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    const was = tables.places!.find((p) => p.id === earlier?.place_id);
    if (was && standsIn(was, town)) return undefined;
    const beside = tables.town_arrivals!.find((t) => t.town_id === town.id && made && madeBy(t.visit_id)?.request_id === made.request_id);
    const art = artOf(visit.campaign_id, town);
    const copied = art && [...tables.town_arrivals!].reverse().find((t) => t.town_id === town.id && t.players_copy && t.picture_path === art && t.picture_saved === parts.savedAs(art));
    const id = parts.newId();
    const row: Row = { id, arrival_id: beside?.arrival_id ?? id, campaign_id: visit.campaign_id, visit_id: visit.id, town_id: town.id, players_copy: copied ? copied.players_copy : null, picture_path: copied ? art : null, picture_saved: copied ? copied.picture_saved : null, answered_at: null };
    tables.town_arrivals!.push(row);
    return row;
  };
  /** What waits for the GM's answer, the oldest first, a row for each group. */
  const waiting = (campaign: unknown): { row: Row; group: number; town: Row }[] =>
    tables.group_places!
      .filter((v) => v.campaign_id === campaign && !v.undone && !v.moved_on && v.place_id && tables.expeditions!.some((x) => x.id === v.expedition_id && !x.undone && (x.ended_at ?? null) === null))
      .flatMap((visit) => {
        const row = noted(visit);
        const town = placeAt(row?.town_id);
        return row && town && row.answered_at === null ? [{ row, group: Number(visit.group_number), town }] : [];
      })
      .sort((a, b) => tables.town_arrivals!.indexOf(a.row) - tables.town_arrivals!.indexOf(b.row));

  const cameWith = (campaign: unknown, group: number, reader: unknown): boolean =>
    tables.actors!.some(
      (a) => a.campaign_id === campaign && reader !== null && (a.owner_type ?? 'user') === 'user' && a.owner_user_id === reader && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' && parts.groupOf(a.id) === group && !parts.staysBehind(a.id),
    );

  const nameTold = (town: Row): string | null => {
    let own = words(town.players_name);
    let told: string | null = null;
    if (!own && town.pack_id) {
      told = parts.nameOf(town);
      if (told === null) return null;
      const entry = parts.entryNow(town.pack_id, town.pack_entry_id);
      own = words(((entry?.data as Row | undefined)?.playerView as Row | undefined)?.name);
      if (!own && entry && 'name' in parts.kept(entry)) return null;
    }
    return parts.plainText(own || told || String(town.name)) || null;
  };

  const regionOf = (town: Row, whole: boolean): Row | undefined =>
    town.pack_id ? parts.chain(town.pack_id, town.pack_entry_id, whole).slice(1).find((e) => parts.isRegion(town.pack_id, ((whole ? parts.whole(e) : e.data) as Row).type)) : undefined;
  const sizeOf = (town: Row): string | null => ((town.settlement as Row | null)?.size as string | undefined) ?? null;

  const gmPart = (campaign: unknown): Row | null => {
    const all = waiting(campaign);
    const first = all[0];
    if (!first) return null;
    const { row, town } = first;
    const region = regionOf(town, true);
    return {
      id: row.arrival_id, groups: all.filter((w) => w.row.arrival_id === row.arrival_id).map((w) => w.group).sort((a, b) => a - b), town_id: town.id, name: town.name,
      region: region ? (parts.whole(region).name ?? null) : null, size: sizeOf(town), picture: artOf(campaign, town), copied: row.players_copy !== null,
    };
  };
  const playersPart = (campaign: unknown, reader: unknown): Row[] => {
    const mine = waiting(campaign).filter((w) => cameWith(campaign, w.group, reader));
    return mine
      .filter((w, at) => mine.findIndex((other) => other.row.arrival_id === w.row.arrival_id) === at)
      .flatMap(({ row, group, town }) => {
        const name = nameTold(town);
        const region = regionOf(town, false);
        const size = /(?:^|\s)(hamlet|village|town|city)$/.exec((sizeOf(town) ?? '').trim().toLowerCase())?.[1] ?? null;
        return name ? [{ id: row.arrival_id, name, region: (region && parts.knownName(campaign, group, town.pack_id, region)) || null, size, picture: row.players_copy }] : [];
      });
  };
  /** private.can_read_arrival_picture, for a copy by its id. */
  const showsCopy = (copy: unknown, reader: unknown, isMember: (campaign: unknown) => boolean): boolean =>
    tables.town_arrivals!.some((t) => t.players_copy === copy && isMember(t.campaign_id) && waiting(t.campaign_id).some((w) => w.row.arrival_id === t.arrival_id && w.row.players_copy === copy && cameWith(t.campaign_id, w.group, reader) && nameTold(w.town) !== null));

  const write = (rows: readonly Row[], patch: Row, tag: Tag) => {
    for (const row of rows) Object.assign(row, patch);
    const first = rows.find((row) => row.id === row.arrival_id);
    if (first) parts.logLine(first, 'answered_at' in patch, tag);
  };
  const ofArrival = (campaign: unknown, arrival: unknown) => tables.town_arrivals!.filter((t) => t.campaign_id === campaign && t.arrival_id === arrival);
  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    add_arrival_picture: ({ campaign, arrival, players_copy }, tag) => {
      if (!parts.isGm(campaign)) return refused("You don't have permission to do that.", '42501');
      const rows = ofArrival(campaign, arrival);
      if (!rows[0]) return refused("That arrival isn't there any more.");
      if (rows[0].players_copy) return { data: rows[0].players_copy, error: null };
      const town = tables.places!.find((p) => p.id === rows[0]!.town_id)!;
      const art = artOf(campaign, town);
      if (!art) return refused("There's no picture of that to show.");
      if (!parts.copyReady(campaign, players_copy) || tables.town_arrivals!.some((t) => t.players_copy === players_copy)) return refused("The picture didn't arrive. Try again.");
      write(rows, { players_copy, picture_path: art, picture_saved: parts.savedAs(art) }, tag);
      return { data: players_copy, error: null };
    },
    arrival_not_now: ({ campaign, arrival }, tag) => {
      if (!parts.isGm(campaign)) return refused("You don't have permission to do that.", '42501');
      const rows = ofArrival(campaign, arrival);
      if (!rows[0]) return refused("That arrival isn't there any more.");
      if (rows[0].answered_at === null) write(rows, { answered_at: new Date().toISOString() }, tag);
      return { data: null, error: null };
    },
  };
  return { rpcs, gmPart, playersPart, showsCopy };
}
