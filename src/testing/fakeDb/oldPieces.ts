// Which old pieces of a place still count at the place where a group is (#2019), as the stand-in keeps them. The rules'
// home is the migration of #2019 (…_scene_2019_return_visits.sql); the shared scenarios (returnVisits.scenario.ts)
// check that the two agree.
type Row = Record<string, unknown>;

export interface OldPieceTables {
  places: Row[];
  place_pieces: Row[];
  piece_shows: Row[];
  group_places: Row[];
  expeditions: Row[];
  library_entry_secrets: Row[];
}

export interface OldPieceParts {
  /** private.current_group_place: where a group is now, on the expedition under way. */
  currentVisit(campaign: unknown, group: number): Row | undefined;
  /** private.location_now: a stored id's entry now. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
}

const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function oldPieces(tables: OldPieceTables, parts: OldPieceParts) {
  // mirrors: private.piece_has_eye from 20261226021639_scene_2019_return_visits.sql
  const pieceHasEye = (piece: Row): boolean => {
    if (piece.kind === 'picture') return true;
    if (piece.kind !== 'hazard') return false;
    const place = tables.places.find((p) => p.id === piece.place_id);
    const entry = place?.pack_id ? parts.entryNow(place.pack_id, place.pack_entry_id) : undefined;
    if (!entry) return false;
    const secrets = tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined;
    const hazards = { ...(entry.data as Row), ...secrets }.hazards;
    return (
      Array.isArray(hazards) &&
      (hazards as unknown[]).some((h) => {
        if (!h || typeof h !== 'object' || Array.isArray(h)) return false;
        const hazard = h as Row;
        return words(hazard.appearance) !== '' && words(hazard.appearance) === piece.body && [hazard.name, hazard.trigger, hazard.effect].some((w) => words(w) !== '');
      })
    );
  };

  /** private.town_visit: where a group is, or last was: its place on the newest expedition, under way or ended. */
  const townVisit = (campaign: unknown, group: number): Row | undefined => {
    const newest = tables.expeditions
      .filter((x) => x.campaign_id === campaign && !x.undone)
      // Of two made in one moment, the later one.
      .reverse()
      .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))[0];
    return tables.group_places
      .filter((g) => g.campaign_id === campaign && g.expedition_id === newest?.id && Number(g.group_number) === group && !g.undone && !g.moved_on)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  };

  // mirrors: private.group_here from 20261226021639_scene_2019_return_visits.sql
  const groupHere = (campaign: unknown, group: number): unknown => (parts.currentVisit(campaign, group) ?? townVisit(campaign, group))?.id;

  /** Whether players read this shown piece: at the place where the group is, only a piece the GM has an eye for. */
  const readable = (visit: Row, piece: Row): boolean => pieceHasEye(piece) || groupHere(visit.campaign_id, Number(visit.group_number)) !== visit.id;

  return { pieceHasEye, townVisit, readable };
}

/** Whether a group's visit counts as shown, and whether a town is open on it (#2098). */
export function visitReads(tables: Record<string, Row[]>) {
  const isTown = (place: unknown): boolean => tables.places!.some((p) => p.id === place && (!!p.safety || !!p.settlement));
  const pieceShownOn = (visit: unknown, until?: unknown): boolean =>
    tables.piece_shows!.some(
      (s) => s.group_place_id === visit && s.shown === true && !s.undone && (until === undefined || String(s.shown_at) <= String(until)) && tables.place_pieces!.some((pc) => pc.id === s.piece_id && !pc.undone),
    );

  // mirrors: private.town_open from 20261226021641_scene_2098_town_opens.sql
  // `came_at` is the database's alone: the stand-in puts no split group anywhere (private.follow_into_group).
  const townOpen = (visit: Row): boolean =>
    !!visit.town_shown_at ||
    pieceShownOn(visit.id) ||
    tables.group_places!.some(
      (before) =>
        before.campaign_id === visit.campaign_id && before.place_id === visit.place_id && before.id !== visit.id && !before.undone && String(before.created_at) < String(visit.created_at) &&
        tables.expeditions!.some((x) => x.id === before.expedition_id && !x.undone) &&
        ((!!before.town_shown_at && String(before.town_shown_at) <= String(visit.created_at)) || pieceShownOn(before.id, visit.created_at)),
    );

  // A place is shown to a visit when a piece of it is shown on that visit (December dec-7 piece 3; scene_town's rule), or
  // it is a town and open.
  // mirrors: private.visit_shown from 20270102000005_speed_2310_players_scene_plans.sql
  const visitShown = (visit: unknown): boolean => pieceShownOn(visit) || tables.group_places!.some((gp) => gp.id === visit && isTown(gp.place_id) && townOpen(gp));

  return { isTown, townOpen, visitShown };
}
