// The stand-in's copy of the way of exploring (M4 of the Scene build, #1663; …_m4_1663_region_switches_and_way.sql): the
// GM's choice for a place, each group's way and the names of the places it visited. The order of the answers is the app's
// own reader's (`wayOfExploring`), so only the database holds a second copy of it, under the case table
// src/testing/wayOfExploringCases.ts. Held to the database by src/testing/scenarios/exploration.scenario.ts. The copies,
// checked by the function-lineage check:
// mirrors: private.exploration_chain from 20261225120000_fix_1957_suggestions_and_hidden_parent.sql
// mirrors: private.exploration_choice_of from 20261223113000_m4_1663_region_switches_and_way.sql
// mirrors: private.way_of_place from 20261223113000_m4_1663_region_switches_and_way.sql
// mirrors: public.choose_exploration from 20261223113000_m4_1663_region_switches_and_way.sql
// mirrors: public.group_exploration from 20261223113000_m4_1663_region_switches_and_way.sql
// mirrors: public.visited_place_names from 20261223113000_m4_1663_region_switches_and_way.sql
import type { ChainPlace } from '../../modules/expedition/areas.ts';
import { withPlaceType } from '../../modules/expedition/placePlay.ts';
import { explorationMark, WAYS_OF_EXPLORING, wayOfExploring, type WayChoice, type WayOfExploring } from '../../modules/expedition/wayOfExploring.ts';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface ExplorationTables {
  places: Row[];
  packs: Row[];
  campaign_packs: Row[];
  library_entry_secrets: Row[];
  expeditions: Row[];
  group_places: Row[];
  exploration_choices: Row[];
}

/** What the stand-in gives the functions below: who asks, the pack's places, and how a line is written. */
export interface ExplorationParts<Tag> {
  me(): string | null;
  newId(): string;
  isGm(campaign: unknown): boolean;
  /** private.group_read_as. */
  readsGroup(campaign: unknown, group: number, asPlayer: unknown): boolean;
  /** private.place_chain_whole: the entry and the places it sits in, nearest first. */
  chain(pack: unknown, entryId: unknown, whole: true): Row[];
  /** private.location_now: a stored id's entry now. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  plain(words: string): string;
  logMade(row: Row, tag: Tag): void;
  change(row: Row, patch: Row, tag: Tag): void;
}

export function explorationRpcs<Tag>(tables: ExplorationTables, parts: ExplorationParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  const refused = (message: string, code?: string): Result => ({ data: null, error: { message, ...(code ? { code } : {}) } });

  const chainOf = (place: Row): (ChainPlace & { row: Row })[] => {
    const pack = tables.packs.find((k) => k.id === place.pack_id);
    if (!pack || !tables.campaign_packs.some((cp) => cp.campaign_id === place.campaign_id && cp.pack_id === place.pack_id)) return [];
    return parts.chain(place.pack_id, place.pack_entry_id, true).map((row) => {
      const whole = { ...((row.data ?? {}) as Row), ...((tables.library_entry_secrets.find((s) => s.id === row.id)?.data ?? {}) as Row) };
      return { entryId: String(row.pack_entry_id), name: String(row.name), data: withPlaceType(whole, Number(pack.format_version ?? 1)), row };
    });
  };
  /** The standing choice for a pack's entry, or (no entry) for the place itself: the newest. */
  const choiceOf = (place: Row, entry: Row | undefined): Row | undefined =>
    tables.exploration_choices
      .map((x, at) => ({ x, at }))
      .filter(({ x }) => {
        const its = tables.places.find((p) => p.id === x.place_id && !p.undone);
        if (!its || x.undone || x.campaign_id !== place.campaign_id) return false;
        return entry ? parts.entryNow(its.pack_id, its.pack_entry_id) === entry : x.place_id === place.id;
      })
      .sort((a, b) => String(b.x.updated_at).localeCompare(String(a.x.updated_at)) || b.at - a.at)[0]?.x;
  const wayOfPlace = (place: Row, without?: unknown): WayOfExploring | null => {
    const chain = chainOf(place);
    const standing = (choice: Row | undefined) => (choice && choice.id !== without ? choice : undefined);
    if (chain.length === 0) return (standing(choiceOf(place, undefined))?.way as WayOfExploring | null | undefined) ?? null;
    const choices = chain.flatMap(({ entryId, row }): WayChoice[] => {
      const choice = standing(choiceOf(place, row));
      return choice ? [{ entryId, way: choice.way as WayOfExploring | null, overMark: choice.over_mark === true }] : [];
    });
    // The place is known, so the method is never asked.
    return wayOfExploring({ chain, choices, method: { id: '', pace: 'day' } });
  };
  const onNow = (visit: Row) => tables.expeditions.some((x) => x.id === visit.expedition_id && !x.undone);

  return {
    choose_exploration: ({ place: placeId, way }, tag) => {
      const place = tables.places.find((p) => p.id === placeId && !p.undone);
      if (!place || !parts.isGm(place.campaign_id)) return refused("You don't have permission to do that.", '42501');
      if (!WAYS_OF_EXPLORING.some((w) => w === way)) return refused("That isn't a way of exploring.");
      const chain = chainOf(place);
      const packWay = chain.map((c) => explorationMark(c.data)).find((mark) => mark !== null) ?? null;
      const row = choiceOf(place, chain[0]?.row);
      const next = way === packWay && wayOfPlace(place, row?.id ?? null) === packWay ? null : way;
      if (!row) {
        if (next === null) return { data: null, error: null };
        const at = new Date().toISOString();
        const made: Row = { id: parts.newId(), campaign_id: place.campaign_id, place_id: place.id, way: next, over_mark: packWay !== null, undone: false, created_by: parts.me(), created_at: at, updated_at: at };
        tables.exploration_choices.push(made);
        parts.logMade(made, tag);
        return { data: { ...made }, error: null };
      }
      const overMark = next !== null && packWay !== null;
      if (row.way !== next || (next !== null && row.over_mark !== overMark)) parts.change(row, { way: next, over_mark: overMark, updated_at: new Date().toISOString() }, tag);
      return { data: { ...row }, error: null };
    },
    group_exploration: ({ campaign, as_player }) => {
      const groups = new Set(tables.group_places.filter((v) => v.campaign_id === campaign).map((v) => Number(v.group_number)));
      const rows = [...groups].sort((a, b) => a - b).flatMap((group) => {
        if (!((as_player == null && parts.isGm(campaign)) || parts.readsGroup(campaign, group, as_player))) return [];
        const visit = tables.group_places
          .filter((v) => v.campaign_id === campaign && Number(v.group_number) === group && !v.undone && !v.moved_on)
          .filter((v) => tables.expeditions.some((x) => x.id === v.expedition_id && !x.undone && (x.ended_at ?? null) === null))
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
        const place = visit && tables.places.find((p) => p.id === visit.place_id && !p.undone);
        return visit ? [{ group_number: group, way: place ? wayOfPlace(place) : null }] : [];
      });
      return { data: rows, error: null };
    },
    visited_place_names: ({ campaign, as_player }) => {
      const came = tables.group_places
        .filter((v) => v.campaign_id === campaign && !v.undone && onNow(v) && parts.readsGroup(campaign, Number(v.group_number), as_player))
        .sort((a, b) => Number(a.group_number) - Number(b.group_number) || String(a.created_at).localeCompare(String(b.created_at)));
      const seen = new Set<string>();
      const rows = came.flatMap((v) => {
        const key = `${String(v.group_number)}|${String(v.place_id)}`;
        const place = tables.places.find((p) => p.id === v.place_id && !p.undone);
        if (!place || seen.has(key)) return [];
        seen.add(key);
        return [{ group_number: Number(v.group_number), place_id: place.id, place_name: parts.plain(String(place.players_name || place.name)) }];
      });
      return { data: rows, error: null };
    },
  };
}
