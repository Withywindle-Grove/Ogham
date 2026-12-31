// The stand-in's copy of what decides the players' reads of a place (#1924; …_reads_1924_new_eyes.sql): whether something
// of it is shown to a group, the number players may read, which encounter rules a narrower place replaces, and the list
// of the places visited. The reads themselves (the card, the Knowledge, the rules, the check, the map) are in fakeDb.ts.
// Which rules carry the mark is the app's own reader's (`encounterRuleIds`), so only the database holds a second copy of
// it, under the case table src/testing/encounterRuleCases.ts. Held to the database by
// src/testing/scenarios/placeReads.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.place_shown from 20270102000170_town_2244_eyes.sql
// mirrors: private.place_number from 20261226021558_reads_1924_new_eyes.sql
// mirrors: private.encounter_marks from 20261226021558_reads_1924_new_eyes.sql
// mirrors: public.visited_place_names from 20270102000270_town_2247_players_read.sql
// mirrors: public.places_to_suggest from 20270102001473_town_2683_dawn_and_stayed.sql
// mirrors: private.told_piece_kind from 20261226021616_scene_2042_town_list.sql
import { encounterRuleIds } from '../../modules/expedition/placeLevels.ts';
import { placeTypeOf } from '../../modules/expedition/placeTree.ts';
import { recordVisits } from './bookRowShows.ts';
import { madeAt, namedSince, placeCalled, shownIn } from './townReturn.ts';
import type { KnownInTown } from './townWhere.ts';

type Row = Record<string, unknown>;

/** private.told_piece_kind (#2042): a shown piece's kind as players are told it: the description, the picture, or other. */
export const toldPieceKind = (kind: unknown): string => (kind === 'description' || kind === 'picture' ? kind : 'other');

export interface PlaceReadTables {
  places: Row[];
  packs: Row[];
  campaign_packs: Row[];
  library_entry_secrets: Row[];
  group_places: Row[];
  expeditions: Row[];
  place_row_shows: Row[];
  events: Row[];
}

/** What the stand-in gives the functions below: the pack's places, and what a player may know of them. */
export interface PlaceReadParts {
  /** private.visit_shown: an old piece is shown on that visit. */
  visitShown(visit: unknown): boolean;
  /** private.group_visits: the visits of the group's number that stand, all or those to one place. */
  visits(campaign: unknown, group: number, place?: unknown): Row[];
  /** private.place_chain: the entry and the places it sits in, nearest first. */
  chain(pack: unknown, entryId: unknown): Row[];
  /** private.location_now: a stored id's entry now. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  /** private.known_entry_name. */
  knownName(campaign: unknown, group: number, pack: unknown, entry: Row): string | null;
  /** private.group_read_as. */
  readsGroup(campaign: unknown, group: number, asPlayer: unknown): boolean;
  /** private.trail_until: up to which line of the log one who stays knows the group's places (#2683). */
  trailUntil(campaign: unknown, group: number, asPlayer: unknown): number | null;
  /** private.town_places_known: the places in towns that the reader's own characters are or were at (#2247). */
  inTowns(campaign: unknown, asPlayer: unknown): KnownInTown[];
  plain(words: string): string;
}

export function placeReads(tables: PlaceReadTables, parts: PlaceReadParts) {
  const secretsOf = (entry: Row | undefined): Row => (entry && (tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined)) ?? {};
  /** private.place_shown: an old piece shown on a visit of its own, or a row of the book's text shown to it now, there by a visit that counts for it. */
  const placeShown = (campaign: unknown, group: number, placeId: unknown, until = Infinity): boolean => {
    // private.place_shown_before, when `until` is given: as it was at that line of the log.
    const before = (v: Row) => until === Infinity || madeAt(tables, v.id) < until;
    const place = tables.places.find((p) => p.id === placeId && p.campaign_id === campaign);
    return (
      parts.visits(campaign, group, placeId).some((v) => before(v) && parts.visitShown(v.id)) ||
      (!!place &&
        recordVisits(tables, place, group).some((v) => v.place_id === placeId && before(v)) &&
        tables.place_row_shows.some((s) => s.campaign_id === campaign && s.place_id === placeId && [0, group].includes(Number(s.group_number)) && s.shown === true && !s.undone && !s.replaced && !String(s.row_id).startsWith('service:') && (until === Infinity || shownIn(tables, s.id) < until)))
    );
  };

  /** private.place_number: for a pack's place, none unless its entry is found and does not keep `key` for the GM. */
  const placeNumber = (place: Row): string | null => {
    const entry = parts.entryNow(place.pack_id, place.pack_entry_id);
    return place.pack_id && (!entry || 'key' in secretsOf(entry)) ? null : String(place.pack_key ?? '').trim() || null;
  };

  /** Whether a rule at this depth of the chain is an encounter rule a narrower place replaces (public.place_rules_for_players). */
  const replacedRule = (chain: readonly Row[]): ((depth: number, rule: Row) => boolean) => {
    const levels = chain.map((entry) => {
      const whole = { ...((entry.data ?? {}) as Row), ...secretsOf(entry) };
      const check = whole.encounterCheck;
      return { marks: encounterRuleIds(whole), check: !!check && typeof check === 'object' && !Array.isArray(check) };
    });
    const winner = levels.findIndex((l) => l.marks.size > 0 || l.check);
    return (depth, rule) => winner >= 0 && depth > winner && (rule.encounter === true || levels[depth]!.marks.has(String(rule.id).trim()));
  };

  /** public.visited_place_names; without `alone`, public.places_to_suggest: not the places one character found alone in a town.
   *  One who stays reads the group's places as they were known when it left (#2683), and has none to suggest. */
  // mirrors: private.visited_places from 20270102001620_town_last_repairs.sql
  // mirrors: private.place_shown_before from 20270102001473_town_2683_dawn_and_stayed.sql
  const visitedPlaceNames = (campaign: unknown, asPlayer: unknown, alone = true): Row[] => {
    const known = alone ? parts.inTowns(campaign, asPlayer) : [];
    const until = (group: number) => (parts.readsGroup(campaign, group, asPlayer) ? Infinity : alone ? parts.trailUntil(campaign, group, asPlayer) : null);
    return [...new Set([...tables.group_places.filter((v) => v.campaign_id === campaign).map((v) => Number(v.group_number)).filter((g) => until(g) !== null), ...known.map((k) => k.group)])]
      .sort((a, b) => a - b)
      .flatMap((group) => {
        const alone = known.filter((k) => k.group === group);
        const last = until(group);
        // One who came to a town with the party has no moment of its own: last, as in the database.
        const came = [
          ...(last !== null ? parts.visits(campaign, group).filter((v) => last === Infinity || madeAt(tables, v.id) < last).map((v) => ({ id: v.place_id, at: String(v.created_at) })) : []),
          ...alone.map((k) => ({ id: k.place.id, at: k.came ?? '9999' })),
        ].sort((a, b) => a.at.localeCompare(b.at));
        const ids = [...new Set(came.map((v) => v.id))];
        const places = ids.flatMap((id) => tables.places.filter((p) => p.id === id && !p.undone));
        const attached = (p: Row) => tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === p.pack_id);
        const chains = places.map((p) => (attached(p) ? parts.chain(p.pack_id, p.pack_entry_id) : []));
        // Named above a place: only what holds a place shown to the group.
        const open = new Set(places.flatMap((p, i) => (last !== null && placeShown(campaign, group, p.id, last) ? chains[i]! : [])));
        // The answer's own numbers: the places visited, then those that only hold others, as they are met.
        const numbers = new Map<Row, number>();
        chains.forEach(([own], i) => own && !numbers.has(own) && numbers.set(own, i + 1));
        let taken = places.length;
        const numberOf = (entry: Row) => {
          if (!numbers.has(entry)) numbers.set(entry, ++taken);
          return numbers.get(entry)!;
        };
        return places.map((place, i) => {
          const [own, ...above] = chains[i]!;
          const version = Number(tables.packs.find((k) => k.id === place.pack_id)?.format_version ?? 1);
          const kindOf = (entry: Row | undefined) => {
            const type = (entry?.data as Row | undefined)?.type;
            return typeof type === 'string' ? placeTypeOf(type.trim(), version) || null : null;
          };
          return {
            group_number: group,
            at: i + 1,
            place_id: place.id,
            place_name: alone.find((k) => k.place === place)?.name ?? (last === null ? null : parts.plain(placeCalled(tables, place, last))),
            place_number: null,
            kind: kindOf(own),
            above: [...above].reverse().flatMap((entry) => {
              const name = open.has(entry) && !namedSince(tables, parts.entryNow, campaign, place.pack_id, entry, last ?? Infinity) && parts.knownName(campaign, group, place.pack_id, entry);
              return name ? [{ at: numberOf(entry), name, kind: kindOf(entry) }] : [];
            }),
          };
        });
      });
  };

  return { placeShown, placeNumber, replacedRule, visitedPlaceNames };
}
