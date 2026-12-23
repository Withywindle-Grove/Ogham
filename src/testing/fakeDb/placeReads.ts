// The stand-in's copy of what decides the players' reads of a place (#1924; …_reads_1924_new_eyes.sql): whether something
// of it is shown to a group, the number players may read, which encounter rules a narrower place replaces, and the list
// of the places visited. The reads themselves (the card, the Knowledge, the rules, the check, the map) are in fakeDb.ts.
// Which rules carry the mark is the app's own reader's (`encounterRuleIds`), so only the database holds a second copy of
// it, under the case table src/testing/encounterRuleCases.ts. Held to the database by
// src/testing/scenarios/placeReads.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.place_shown from 20261223235000_reads_1924_new_eyes.sql
// mirrors: private.place_number from 20261223235000_reads_1924_new_eyes.sql
// mirrors: private.encounter_marks from 20261223235000_reads_1924_new_eyes.sql
// mirrors: public.visited_place_names from 20261223235000_reads_1924_new_eyes.sql
import { encounterRuleIds } from '../../modules/expedition/placeLevels.ts';
import { placeTypeOf } from '../../modules/expedition/placeTree.ts';

type Row = Record<string, unknown>;

export interface PlaceReadTables {
  places: Row[];
  packs: Row[];
  campaign_packs: Row[];
  library_entry_secrets: Row[];
  expeditions: Row[];
  group_places: Row[];
  place_row_shows: Row[];
}

/** What the stand-in gives the functions below: the pack's places, and what a player may know of them. */
export interface PlaceReadParts {
  /** private.visit_shown: an old piece is shown on that visit. */
  visitShown(visit: unknown): boolean;
  /** private.current_group_place. */
  currentVisit(campaign: unknown, group: number): Row | undefined;
  /** private.place_chain: the entry and the places it sits in, nearest first. */
  chain(pack: unknown, entryId: unknown): Row[];
  /** private.location_now: a stored id's entry now. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  /** private.known_entry_name. */
  knownName(campaign: unknown, group: number, pack: unknown, entry: Row): string | null;
  /** private.group_read_as. */
  readsGroup(campaign: unknown, group: number, asPlayer: unknown): boolean;
  plain(words: string): string;
}

export function placeReads(tables: PlaceReadTables, parts: PlaceReadParts) {
  const secretsOf = (entry: Row | undefined): Row => (entry && (tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined)) ?? {};
  /** The visits that stand, of expeditions that stand. */
  const visits = (campaign: unknown) => tables.group_places.filter((v) => v.campaign_id === campaign && !v.undone && tables.expeditions.some((x) => x.id === v.expedition_id && !x.undone));

  /** private.place_shown, asked of one visit: an old piece counts on that visit alone. With no visit named, of any. */
  const placeShown = (campaign: unknown, group: number, placeId: unknown, visit?: unknown): boolean => {
    const mine = visits(campaign).filter((v) => v.place_id === placeId && Number(v.group_number) === group);
    return (
      mine.some((v) => (visit === undefined || v.id === visit) && parts.visitShown(v.id)) ||
      (mine.length > 0 && tables.place_row_shows.some((s) => s.campaign_id === campaign && s.place_id === placeId && Number(s.group_number) === group && s.shown === true && !s.undone && !s.replaced))
    );
  };

  /** private.place_number: none when the pack keeps its entry's `key` for the GM. */
  const placeNumber = (place: Row): string | null => ('key' in secretsOf(parts.entryNow(place.pack_id, place.pack_entry_id)) ? null : String(place.pack_key ?? '').trim() || null);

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

  /** public.visited_place_names. */
  const visitedPlaceNames = (campaign: unknown, asPlayer: unknown): Row[] => {
    const came = visits(campaign)
      .filter((v) => parts.readsGroup(campaign, Number(v.group_number), asPlayer))
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    return [...new Set(came.map((v) => Number(v.group_number)))]
      .sort((a, b) => a - b)
      .flatMap((group) => {
        const ids = [...new Set(came.filter((v) => Number(v.group_number) === group).map((v) => v.place_id))];
        const places = ids.flatMap((id) => tables.places.filter((p) => p.id === id && !p.undone));
        const attached = (p: Row) => tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === p.pack_id);
        const chains = places.map((p) => (attached(p) ? parts.chain(p.pack_id, p.pack_entry_id) : []));
        // Named above a place: only what holds a place shown to the group (an old piece: on the visit it is on now).
        const now = parts.currentVisit(campaign, group)?.id ?? null;
        const open = new Set(places.flatMap((p, i) => (placeShown(campaign, group, p.id, now) ? chains[i]! : [])));
        // The answer's own numbers: the places visited, then those that only hold others, as they are met.
        const numbers = new Map<Row, number>();
        chains.forEach(([own], i) => own && !numbers.has(own) && numbers.set(own, i + 1));
        let last = places.length;
        const numberOf = (entry: Row) => {
          if (!numbers.has(entry)) numbers.set(entry, ++last);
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
            place_name: parts.plain(String(place.players_name || place.name)),
            place_number: attached(place) ? placeNumber(place) : null,
            kind: kindOf(own),
            above: [...above].reverse().flatMap((entry) => {
              const name = open.has(entry) && parts.knownName(campaign, group, place.pack_id, entry);
              return name ? [{ at: numberOf(entry), name, kind: kindOf(entry) }] : [];
            }),
          };
        });
      });
  };

  return { placeShown, placeNumber, replacedRule, visitedPlaceNames };
}
