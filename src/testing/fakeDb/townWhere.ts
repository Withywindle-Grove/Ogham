// The stand-in's copy of where each character is in a town (#2245; …_town_2245_who_is_where.sql): the moves, who is where
// for a reader, and who stayed when the party left. Held to the database by src/testing/scenarios/townWhere.scenario.ts and
// townStayers.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.went_without from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.stays_behind from 20270102001090_town_2254_start_with_who_goes.sql
// mirrors: private.hireling_stays from 20270102001090_town_2254_start_with_who_goes.sql
// mirrors: private.characters_in_towns from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.town_where from 20270102000480_town_2259_buy.sql
// mirrors: private.town_key_now from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.town_with_open from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.town_names_to from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.character_settlement_rules from 20270102000180_town_2245_who_is_where.sql
// mirrors: public.town_whereabouts from 20270102000270_town_2247_players_read.sql
// mirrors: public.move_in_town from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.stay_in_towns from 20270102001090_town_2254_start_with_who_goes.sql
// What a player reads there (#2247), held to it by townRead.scenario.ts:
// mirrors: private.town_places_known from 20270102000270_town_2247_players_read.sql
// mirrors: private.scene_part_town from 20270102001250_town_2248_name_and_map.sql
// mirrors: private.scene_parts_town_known from 20270102000270_town_2247_players_read.sql
// mirrors: private.town_mark from 20270102000270_town_2247_players_read.sql
// mirrors: private.town_names_in from 20270102001510_town_2254_suggest_way_out.sql
import { offersOf } from '../../modules/expedition/townFields.ts';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface WhereTables {
  actors: Row[];
  character_settlements: Row[];
  expeditions: Row[];
  events: Row[];
}

const isLive = (row: Row) => (row.left_by ?? null) === null && row.undone !== true;
/** When a row was made, by its line in the log: two rows of one moment keep their order. One a test placed there comes first. */
const madeAt = (tables: WhereTables, id: unknown) => Number(tables.events.find((e) => e.target_id === id && e.before === null)?.seq ?? -1);
const newestTrip = (tables: WhereTables, campaign: unknown) =>
  tables.expeditions
    .filter((x) => x.campaign_id === campaign && x.undone !== true)
    .map((trip, at) => ({ trip, at, made: madeAt(tables, trip.id) }))
    .sort((a, b) => b.made - a.made || b.at - a.at)[0]?.trip;
const wentOn = (trip: Row, actor: unknown) => ((trip.who_went as unknown[] | null) ?? []).includes(actor);

const leftWithout = (tables: WhereTables, actor: unknown): boolean => {
  const here = tables.character_settlements.find((s) => s.actor_id === actor && isLive(s));
  const newest = here && newestTrip(tables, here.campaign_id);
  return !!newest && newest.id !== here.expedition_id && !wentOn(newest, actor);
};
/** A player's hireling stays where the player's characters in play all stay (#2254). */
const hirelingStays = (tables: WhereTables, hireling: Row | undefined): boolean => {
  if (hireling?.kind !== 'hireling' || (hireling.owner_type ?? 'user') !== 'user' || !hireling.owner_user_id) return false;
  const own = tables.actors.filter(
    (a) =>
      a.campaign_id === hireling.campaign_id && a.owner_user_id === hireling.owner_user_id && (a.owner_type ?? 'user') === 'user' &&
      (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active',
  );
  return own.length > 0 && own.every((a) => leftWithout(tables, a.id));
};
/** Whether a character stays in a town while the party is away: the last expedition left without them, or without their player's characters. */
export const staysBehind = (tables: WhereTables, actor: unknown): boolean =>
  leftWithout(tables, actor) || hirelingStays(tables, tables.actors.find((a) => a.id === actor));

/** Why an Undo of a move is refused, if it is: an expedition left since (not the one that the same request started). A later move is refused as any later change. */
export const moveUndoRefusal = (tables: WhereTables, change: Row): string | null =>
  change.target_table === 'character_settlements' && !change.before &&
  tables.events.some(
    (e) =>
      e.target_table === 'expeditions' && e.before === null && e.campaign_id === change.campaign_id && Number(e.seq) > Number(change.seq) && e.request_id !== change.request_id &&
      tables.expeditions.some((x) => x.id === e.target_id && x.undone !== true),
  )
    ? "That's changed since. Undo the later change first."
    : null;

/** The access rule: the GM, and each player their own characters. */
export const settlementReadable = (actors: readonly Row[], row: Row, me: unknown, gm: boolean, member: boolean): boolean =>
  gm || (member && actors.some((a) => a.id === row.actor_id && (a.owner_type ?? 'user') === 'user' && a.owner_user_id === me));

export interface WhereParts<Tag> {
  me(): string | null;
  newId(): string;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  /** Whose read it is: private.group_read_as, for a GM who reads as a player. */
  readerAs(campaign: unknown, asPlayer: unknown): string;
  groupOf(actor: unknown): number;
  townOfGroup(campaign: unknown, group: number): Row | undefined;
  /** The place of private.town_visit. */
  placeOfGroup(campaign: unknown, group: number): Row | undefined;
  namesOf(town: Row): Row[];
  /** private.location_now, and private.place_chain_whole. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  /** private.place_shown, and private.rules_of_place. */
  placeShown(campaign: unknown, group: number, place: unknown): boolean;
  rulesOf(campaign: unknown, group: number, place: Row, byGroup: boolean, knownAs: string | null): Row[];
  /** private.town_rows. */
  rowsOf(campaign: unknown, reader: string, places: readonly { group: number; place: Row; name: string }[]): Row[];
  chain(pack: unknown, entryId: unknown): Row[];
  visitShown(visit: unknown): boolean;
  plainText(words: string): string;
  /** private.town_part_orders (./townOrders.ts). */
  ordersOf(campaign: unknown, reader: string): Row[];
  /** private.town_part_arrival. */
  arrivalsTo(campaign: unknown, reader: string): Row[];
  /** A town's own name as players read it; null where it is in doubt (private.named_in_doubt) or the pack keeps it for the GM. */
  ownName(town: Row): string | null;
  /** The rows this request made already (private.request_targets). */
  madeBefore(tag: Tag): Set<unknown>;
  logMade(row: Row, tag: Tag): void;
  change(row: Row, patch: Row, tag: Tag): void;
}

/** A place in a town that a character of the reader is or was at, where a row is open to everyone (private.town_places_known). */
export interface KnownInTown {
  actor: Row;
  group: number;
  place: Row;
  name: string;
  /** When it first moved there; null: it came with the party. */
  came: string | null;
  here: boolean;
}

export function townWhere<Tag>(all: Record<string, Row[]>, parts: WhereParts<Tag>) {
  const tables = all as Record<string, Row[]> & WhereTables;
  const refused = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
  const inPlay = (campaign: unknown) =>
    tables.actors!.filter((a) => a.campaign_id === campaign && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active');
  const ownerOf = (a: Row | undefined) => (a && (a.owner_type ?? 'user') === 'user' ? a.owner_user_id : null);
  const townOf = (id: unknown) => tables.places!.find((p) => p.id === id && !p.undone);

  const inTowns = (campaign: unknown): { actor: Row; town: Row; spot: string | null; trip: unknown }[] => {
    const newest = newestTrip(tables, campaign);
    return inPlay(campaign).flatMap((actor) => {
      const row = tables.character_settlements.find((s) => s.actor_id === actor.id && isLive(s));
      const taken = row && tables.expeditions.some((x) => x.campaign_id === campaign && x.undone !== true && wentOn(x, actor.id) && ((x.ended_at ?? null) === null || madeAt(tables, x.id) > madeAt(tables, row.id)));
      const town = row && !taken ? townOf(row.place_id) : undefined;
      if (row && town) return [{ actor, town, spot: (row.spot as string | null) ?? null, trip: row.expedition_id }];
      const ended = newest && (newest.ended_at ?? null) !== null ? parts.townOfGroup(campaign, parts.groupOf(actor.id)) : undefined;
      return ended ? [{ actor, town: ended, spot: null, trip: newest!.id }] : [];
    });
  };

  const keyNow = (town: Row, key: string): string =>
    key.startsWith('place:') && town.pack_id ? `place:${String(parts.entryNow(town.pack_id, key.slice('place:'.length))?.pack_entry_id ?? key.slice('place:'.length))}` : key;
  const withOpen = (town: Row, keys: readonly string[]): Row => {
    const state = { ...((town.town ?? {}) as Record<string, Row>) };
    for (const key of keys) {
      const printed = key.startsWith('key:') ? parts.namesOf({ ...town, key_shown: true }).find((n) => n.entry_key === key) : undefined;
      if (key.startsWith('key:') && (town.key_shown === true || !printed)) continue;
      state[key] = { ...state[key], shown: true, ...(printed ? { name: printed.name } : {}) };
    }
    return { ...town, town: state };
  };
  const namesTo = (town: Row, reader: unknown): Row[] => {
    const theirs = tables.character_settlements.filter(
      (s) => s.place_id === town.id && s.spot && s.undone !== true && (s.named_by_move === true || isLive(s)) && reader !== null && ownerOf(tables.actors!.find((a) => a.id === s.actor_id)) === reader,
    );
    return parts.namesOf(withOpen(town, [...new Set(theirs.map((s) => keyNow(town, String(s.spot))))]));
  };
  /** The keys `lodging` and `way_out` of private.town_names_in: a place named by its own eye, by the part of its entry that players read. */
  const marksOf = (town: Row, name: Row): Row => {
    const key = String(name.entry_key);
    const entry = name.listed === true && name.common !== true && key.startsWith('place:') && town.pack_id ? parts.entryNow(town.pack_id, key.slice('place:'.length)) : undefined;
    const data = entry?.data as Row | undefined;
    return { ...(data && offersOf(data).includes('lodging') ? { lodging: true } : {}), ...(data?.wayOut === true ? { way_out: true } : {}) };
  };
  const gmName = (town: Row, key: string | null) => {
    const entry = key?.startsWith('place:') ? parts.entryNow(town.pack_id, key.slice('place:'.length)) : undefined;
    const data = (entry?.data ?? {}) as Row;
    const kept = (tables.library_entry_secrets!.find((s) => s.id === entry?.id)?.data ?? {}) as Row;
    return { name: data.name ?? kept.name ?? (key ? ((town.town ?? {}) as Record<string, Row>)[key]?.name : null) ?? null, number: data.key ?? kept.key ?? null };
  };
  const inThisTown = (town: Row, key: string): boolean => {
    if (/^(service|lodging):/.test(key)) return false;
    if (((town.town ?? {}) as Row)[key]) return true;
    if (key.startsWith('place:')) return !!town.pack_id && parts.chain(town.pack_id, key.slice('place:'.length)).slice(1).some((up) => up === parts.entryNow(town.pack_id, town.pack_entry_id));
    return key.startsWith('key:') && parts.namesOf(withOpen(town, [key])).some((n) => n.entry_key === key);
  };

  /** private.town_where: the town a character is in, and the key of the place there; null for none. */
  const whereOf = (campaign: unknown, id: unknown): { town: Row; spot: string | null } | null => {
    const settled = inTowns(campaign).find((c) => c.actor.id === id);
    if (settled) return { town: settled.town, spot: settled.spot === null ? null : keyNow(settled.town, settled.spot) };
    if (!inPlay(campaign).some((a) => a.id === id) || staysBehind(tables, id)) return null;
    const town = parts.townOfGroup(campaign, parts.groupOf(id));
    const at = town && parts.placeOfGroup(campaign, parts.groupOf(id));
    return town ? { town, spot: at && at !== town && at.pack_id === town.pack_id ? keyNow(town, `place:${String(at.pack_entry_id)}`) : null } : null;
  };

  /** private.together: both travel, or both are in one town; a hireling is where its player's characters are. */
  // mirrors: private.together from 20270102001260_town_middle_repairs.sql
  const together = (campaign: unknown, one: unknown, other: unknown): boolean => {
    if (!staysBehind(tables, one) && !staysBehind(tables, other)) return true;
    const townAt = (id: unknown): unknown => {
      const who = tables.actors.find((a) => a.id === id);
      const people = who?.kind === 'hireling' && who.owner_user_id ? inPlay(campaign).filter((a) => ownerOf(a) === ownerOf(who)) : [];
      return [id, ...people.map((a) => a.id)].map((x) => whereOf(campaign, x)?.town.id).find((t) => t !== undefined);
    };
    return townAt(one) !== undefined && townAt(one) === townAt(other);
  };

  /** public.town_whereabouts as a player reads it. */
  const whereaboutsTo = (campaign: unknown, reader: string): Row[] => {
    const everyone = inTowns(campaign);
    const towns = new Set(everyone.filter((c) => ownerOf(c.actor) === reader).map((c) => c.town));
    const shown = (town: Row) => tables.group_places!.some((g) => g.place_id === town.id && !g.undone && tables.expeditions.some((x) => x.id === g.expedition_id && x.undone !== true) && parts.visitShown(g.id));
    return everyone
      .filter((c) => towns.has(c.town))
      .map(({ actor, town, spot }) => {
        const named = spot ? namesTo(town, reader).find((n) => !n.common && n.entry_key === keyNow(town, spot)) : undefined;
        return { actor_id: actor.id, town_id: town.id, town_name: shown(town) ? parts.plainText(String(town.players_name || town.name)) : null, entry_key: named?.entry_key ?? null, place_name: named?.name ?? null, map_number: named?.map_number ?? null };
      });
  };

  const placesKnown = (campaign: unknown, reader: unknown): KnownInTown[] => {
    const isOpen = (place: Row) =>
      tables.place_row_shows!.some((s) => s.place_id === place.id && Number(s.group_number) === 0 && s.shown === true && !s.undone && !s.replaced && !String(s.row_id).startsWith('service:'));
    const open = tables.places!.filter((p) => p.campaign_id === campaign && !p.undone && isOpen(p));
    const mine = inPlay(campaign).filter((a) => reader !== null && ownerOf(a) === reader);
    const stood = [
      ...inTowns(campaign).filter((c) => mine.includes(c.actor)).map((c) => ({ actor: c.actor, town: c.town, spot: c.spot, came: null, here: true })),
      ...tables.character_settlements
        .filter((s) => s.undone !== true && !tables.expeditions.some((x) => x.id === s.expedition_id && x.undone === true))
        .flatMap((s) => {
          const [actor, town] = [mine.find((a) => a.id === s.actor_id), townOf(s.place_id)];
          return actor && town ? [{ actor, town, spot: (s.spot as string | null) ?? null, came: String(s.created_at), here: false }] : [];
        }),
    ];
    const found = stood.flatMap(({ actor, town, spot, came, here }) => [
      ...open.filter((p) => p === town).map((place) => ({ actor, place, name: parts.plainText(String(place.players_name || place.name)), came, here: here && spot === null })),
      ...open.flatMap((place) => {
        const key = spot?.startsWith('place:') && place !== town && place.pack_id === town.pack_id ? keyNow(town, spot) : null;
        const named = key !== null && key === keyNow(town, `place:${String(place.pack_entry_id)}`) ? namesTo(town, reader).find((n) => !n.common && n.entry_key === key) : undefined;
        return named ? [{ actor, place, name: String(named.name), came, here }] : [];
      }),
    ]);
    const known = new Map<string, KnownInTown>();
    for (const f of found) {
      const key = `${String(f.actor.id)} ${String(f.place.id)}`;
      const before = known.get(key);
      const came = [before?.came, f.came].filter((at) => typeof at === 'string').sort()[0] ?? null;
      known.set(key, { ...f, group: parts.groupOf(f.actor.id), came, here: f.here || before?.here === true });
    }
    return [...known.values()];
  };

  /**
   * private.scene_part_town and private.scene_parts_town_known: the `town` and `town_known` parts, for this reader. The
   * parts of later tickets are empty lists.
   */
  const townParts = (campaign: unknown, reader: string): Row => {
    const where = whereaboutsTo(campaign, reader);
    const towns = [...new Set(where.map((w) => String(w.town_id)))].sort().map((id) => townOf(id)!);
    const order = (n: Row) => `${n.common === true ? 1 : 0} ${String(n.name).toLowerCase()} ${String(n.entry_key)}`;
    const known = placesKnown(campaign, reader);
    const [here, left] = [known.filter((k) => k.here), known.filter((k) => !known.some((h) => h.here && h.group === k.group && h.place === k.place))];
    const mark = markOf(campaign, reader, known);
    return {
      town: {
        mark,
        here: inTowns(campaign)
          .filter((c) => ownerOf(c.actor) === reader)
          .map(({ actor, town, spot }) => {
            const [group, byGroup] = [parts.groupOf(actor.id), !staysBehind(tables, actor.id)];
            const open = here.filter((k) => k.actor === actor).sort((a, b) => String(a.place.id).localeCompare(String(b.place.id)))[0];
            const place = open?.place ?? (spot === null && byGroup && parts.placeShown(campaign, group, town.id) ? town : null);
            const named = spot ? namesTo(town, reader).find((n) => !n.common && n.entry_key === keyNow(town, spot)) : undefined;
            return { actor_id: actor.id, place_id: place?.id ?? null, place_name: named ? String(named.name) : parts.ownName(town), rules: place ? parts.rulesOf(campaign, group, place, byGroup, open?.name ?? null) : [] };
          }),
        rows: parts.rowsOf(campaign, reader, here),
        shops: [],
        orders: parts.ordersOf(campaign, reader),
        rooms: [],
        arrival: parts.arrivalsTo(campaign, reader),
      },
      town_known: {
        mark,
        where,
        names: towns.flatMap((town) => namesTo(town, reader).map((n) => ({ town_id: town.id, ...n, ...marksOf(town, n) })).sort((a, b) => order(a).localeCompare(order(b)))),
        rows: parts.rowsOf(campaign, reader, left),
      },
    };
  };
  /** private.town_mark: another one when what the reader may read of the town is another; never a word of it. */
  const markOf = (campaign: unknown, reader: string, known: readonly KnownInTown[]): string => {
    const mine = tables.character_settlements.filter(
      (s) => s.undone !== true && ownerOf(tables.actors!.find((a) => a.id === s.actor_id)) === reader && !tables.expeditions.some((x) => x.id === s.expedition_id && x.undone === true),
    );
    const everyone = inTowns(campaign);
    const own = everyone.filter((c) => ownerOf(c.actor) === reader);
    const towns = tables.places!.filter((p) => !p.undone && [...own.map((c) => c.town.id), ...mine.map((s) => s.place_id)].includes(p.id));
    const rows = tables.place_row_shows!.filter((s) => s.campaign_id === campaign && Number(s.group_number) === 0 && s.shown === true && !s.undone && !s.replaced && known.some((k) => k.place.id === s.place_id));
    const said = [
      ...everyone.filter((c) => own.some((o) => o.town === c.town)).map((c) => ['in', c.actor.id, c.town.id]),
      ...own.map((c) => ['at', c.actor.id, c.town.id, c.spot]),
      ...mine.map((s) => ['at', s.actor_id, s.place_id, s.spot]),
      ...towns.flatMap((t) => [...(t.key_shown === true ? [['key', t.id]] : []), ...Object.entries((t.town ?? {}) as Record<string, Row>).flatMap(([key, e]) => (e.shown === true ? [['open', t.id, key, e.name]] : []))]),
      ...rows.map((s) => ['row', s.id]),
    ];
    const text = [...new Set(said.map((line) => JSON.stringify(line)))].sort().join('|');
    let hash = 5381;
    for (const letter of text) hash = (hash * 33 + letter.codePointAt(0)!) % 4_294_967_291;
    return hash.toString(16);
  };

  /** private.stay_in_towns: those in play who don't go keep their town. The refusal, or null when it is done. */
  const stayInTowns = (campaign: unknown, going: readonly unknown[], tag: Tag): Result | null => {
    const party = inPlay(campaign);
    if (going.some((id) => !party.some((a) => a.id === id))) return refused('Only a character in play can go.');
    const settled = inTowns(campaign);
    const staying = party.filter((a) => !going.includes(a.id)).map((actor) => ({ actor, at: settled.find((c) => c.actor === actor) }));
    if (staying.some(({ at }) => !at)) return refused('Only a character in a town can stay behind.');
    for (const { actor, at } of staying) {
      const old = tables.character_settlements.find((s) => s.actor_id === actor.id && isLive(s));
      if (old && old.place_id === at!.town.id && old.expedition_id === at!.trip) continue;
      if (old) parts.change(old, { left_by: 'expedition' }, tag);
      const now = new Date().toISOString();
      const arrived = Number(tables.expeditions.find((x) => x.id === at!.trip)?.ended_at ?? 0);
      const row: Row = { id: parts.newId(), campaign_id: campaign, actor_id: actor.id, place_id: at!.town.id, spot: null, named_by_move: false, arrived_seconds: arrived, expedition_id: at!.trip, left_by: null, undone: false, created_by: parts.me(), created_at: now, updated_at: now };
      tables.character_settlements.push(row);
      parts.logMade(row, tag);
    }
    return null;
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    town_whereabouts: ({ campaign, as_player }) => {
      if (!parts.isMember(campaign)) return { data: [], error: null };
      const everyone = inTowns(campaign);
      if (parts.isGm(campaign) && as_player == null) {
        const rows = everyone.map(({ actor, town, spot }) => {
          const key = spot && keyNow(town, spot);
          const { name, number } = gmName(town, key);
          return { actor_id: actor.id, town_id: town.id, town_name: town.name, entry_key: key, place_name: name, map_number: number };
        });
        return { data: rows, error: null };
      }
      return { data: whereaboutsTo(campaign, parts.readerAs(campaign, as_player)), error: null };
    },
    move_in_town: ({ campaign, who, spot }, tag) => {
      const gm = parts.isGm(campaign);
      const ids = [...new Set((who as unknown[] | null) ?? [])];
      const going = inPlay(campaign).filter((a) => ids.includes(a.id) && (gm || ownerOf(a) === parts.me()));
      if (!parts.isMember(campaign) || ids.length === 0 || going.length < ids.length) return refused("You don't have permission to do that.", '42501');
      const before = parts.madeBefore(tag);
      if (before.size > 0) return { data: tables.character_settlements.filter((s) => before.has(s.id) && s.campaign_id === campaign && ids.includes(s.actor_id) && isLive(s)).map((s) => ({ ...s })), error: null };
      const here = inTowns(campaign).filter((c) => ids.includes(c.actor.id));
      if (here.length < ids.length) return refused('Only a character in a town can go there.');
      const town = here[0]!.town;
      if (here.some((c) => c.town !== town)) return refused("Those characters aren't in the same town.");
      const goal = typeof spot === 'string' ? keyNow(town, spot) : null;
      if (goal !== null && !gm && !namesTo(town, parts.me()).some((n) => !n.common && n.entry_key === goal)) return refused("You don't know that place.");
      if (goal !== null && gm && !inThisTown(town, goal)) return refused("That place isn't in this town.");
      if (goal !== null && gm && !parts.namesOf(withOpen(town, [goal])).some((n) => n.entry_key === goal)) return refused('Players have no name for that place yet. Give it a name for players first.');
      const seconds = Number(tables.campaign_clocks!.find((c) => c.campaign_id === campaign)?.seconds ?? 0);
      const made = here
        .filter((c) => (c.spot && keyNow(town, c.spot)) !== goal)
        .map(({ actor, trip }) => {
          const named = gm && goal !== null && !namesTo(town, ownerOf(actor)).some((n) => n.entry_key === goal);
          const old = tables.character_settlements.find((s) => s.actor_id === actor.id && isLive(s));
          if (old) parts.change(old, { left_by: old.place_id === town.id && old.expedition_id === trip ? 'moved' : 'expedition' }, tag);
          const at = new Date().toISOString();
          const row: Row = { id: parts.newId(), campaign_id: campaign, actor_id: actor.id, place_id: town.id, spot: goal, named_by_move: named, arrived_seconds: seconds, expedition_id: trip, left_by: null, undone: false, created_by: parts.me(), created_at: at, updated_at: at };
          tables.character_settlements.push(row);
          parts.logMade(row, tag);
          return { ...row };
        });
      return { data: made, error: null };
    },
  };
  /** Whether private.characters_in_towns has this character: in a town, with no expedition under way for them. */
  const isInTown = (campaign: unknown, actor: unknown): boolean => inTowns(campaign).some((c) => c.actor.id === actor);

  return { rpcs, placesKnown, townParts, isInTown, whereOf, together, namesTo, keyNow, stayInTowns };
}
