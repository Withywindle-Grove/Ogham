// The stand-in's copy of where a hook or a rumour was given, a player's own marks, and a player's Notes (M7 of the Scene
// build, #1658; …_m7_1658_put_away_archive_notes.sql). Held to the database by
// src/testing/scenarios/playerMarks.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.keep_send_place from 20261226021543_m7_1658_put_away_archive_notes.sql
// mirrors: public.send_places from 20261226021630_fix_2077_place_in_doubt.sql
// mirrors: private.mark_for_me from 20270102000900_db_2487_repeated_request_check.sql
// mirrors: public.write_player_notes from 20270102000900_db_2487_repeated_request_check.sql
import { locationNow, type BookRowTables } from './bookRowShows.ts';

type Row = Record<string, unknown>;

export interface PlayerMarkTables {
  hook_sends: Row[];
  hook_send_places: Row[];
  places: Row[];
  group_places: Row[];
  expeditions: Row[];
  campaign_packs: Row[];
  player_marks: Row[];
  player_notes: Row[];
}

/** The tables only the database's own functions write. */
export const OWN_ROW_TABLES: readonly string[] = ['hook_send_places', 'player_marks', 'player_notes'];

/** The access rules on them: the GM reads every row; a player their own marks and Notes, never where a send was given. */
export const ownRowReadable = (table: string, row: Row, me: unknown, gm: boolean, member: boolean): boolean =>
  gm || (table !== 'hook_send_places' && member && row.player_user_id === me);

/** private.current_group_place: the place a group is at on the expedition under way; null for none. */
function placeNow(tables: PlayerMarkTables, campaign: unknown, group: number): unknown {
  const here = tables.group_places
    .filter((v) => v.campaign_id === campaign && Number(v.group_number) === group && !v.undone && !v.moved_on)
    .filter((v) => tables.expeditions.some((x) => x.id === v.expedition_id && !x.undone && (x.ended_at ?? null) === null))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  return here?.place_id ?? null;
}

/** private.keep_send_place: the one place every group hearing the send is at; `groups`: the hearer's group, or each in play. */
export function keepSendPlace(tables: PlayerMarkTables, send: Row, groups: readonly number[]): void {
  const stoodAt = new Set(groups.map((group) => placeNow(tables, send.campaign_id, group)));
  const [place] = stoodAt;
  if (stoodAt.size !== 1 || !tables.places.some((p) => p.id === place && !p.undone)) return;
  tables.hook_send_places.push({ send_id: send.id, campaign_id: send.campaign_id, place_id: place, created_at: send.created_at });
}

/** Whose read it is: the GM's own (`player` null), or a player's with the groups they are in. */
export interface SendReader {
  player: string | null;
  groups: readonly number[];
}

/** What the stand-in gives `sendPlaces`: what a group may know of a place, and the pack's places. */
export interface SendPlaceParts {
  /** private.place_shown: something of the place is shown to that group. */
  placeShown(campaign: unknown, group: number, place: unknown): boolean;
  /** private.group_visits: the group's visits to the place that stand. */
  visits(campaign: unknown, group: number, place: unknown): Row[];
  /** private.place_chain; `whole`, for the GM: private.place_chain_whole. */
  chain(pack: unknown, entryId: unknown, whole: boolean): Row[];
  /** private.known_entry_name. */
  knownName(campaign: unknown, group: number, pack: unknown, entry: Row): string | null;
  plain(words: string): string;
}

/** public.send_places. */
export function sendPlaces(tables: PlayerMarkTables & Pick<BookRowTables, 'library_entries' | 'library_entry_secrets'>, campaign: unknown, reader: SendReader, parts: SendPlaceParts): Row[] {
  const gm = reader.player === null;
  const placeName = (place: Row): unknown => (gm ? place.name : reader.groups.some((g) => parts.placeShown(campaign, g, place.id)) ? parts.plain(String(place.players_name || place.name)) : null);
  // The place directly above: the GM's own name of it, or the players' where a group that has been there may know it.
  const areaName = (place: Row): unknown => {
    if (!place.pack_id || !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === place.pack_id)) return null;
    const area = parts.chain(place.pack_id, place.pack_entry_id, gm)[1];
    if (!area) return null;
    if (!gm) return [...reader.groups].sort((a, b) => a - b).filter((g) => parts.visits(campaign, g, place.id).length > 0).map((g) => parts.knownName(campaign, g, place.pack_id, area)).find(Boolean) ?? null;
    const made = tables.places
      .filter((q) => q.campaign_id === campaign && q.pack_id === place.pack_id && !q.undone && locationNow(tables, place.pack_id, q.pack_entry_id) === area)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || String(a.id).localeCompare(String(b.id)))[0];
    return made?.name ?? area.name;
  };
  return tables.hook_sends
    .filter((s) => s.campaign_id === campaign && !s.undone && (gm || (s.actor_id ?? null) === null || s.player_user_id === reader.player))
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .map((s) => {
      const kept = tables.hook_send_places.find((k) => k.send_id === s.id);
      const place = kept && tables.places.find((p) => p.id === kept.place_id && !p.undone);
      return { send_id: s.id, place_name: place ? placeName(place) : null, area_name: place ? areaName(place) : null, clock_seconds: Number(s.clock_seconds ?? 0) };
    });
}

/** Whether a player reads a live send (hook_sends' own rule, ca-1). */
export const readsSend = (tables: PlayerMarkTables, campaign: unknown, kind: unknown, id: unknown, me: unknown): boolean =>
  tables.hook_sends.some((s) => s.id === id && s.campaign_id === campaign && (s.kind ?? 'hook') === kind && !s.undone && ((s.actor_id ?? null) === null || s.player_user_id === me));

export const liveMark = (tables: PlayerMarkTables, wanted: Row): Row | undefined =>
  tables.player_marks.find((m) => !m.undone && (['campaign_id', 'player_user_id', 'mark', 'kind', 'about'] as const).every((key) => m[key] === wanted[key]));

export const liveNotes = (tables: PlayerMarkTables, campaign: unknown, me: unknown): Row | undefined =>
  tables.player_notes.find((n) => n.campaign_id === campaign && n.player_user_id === me && !n.undone);
