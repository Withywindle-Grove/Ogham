// The stand-in's copy of where each character is in a town (#2245; …_town_2245_who_is_where.sql): the moves, who is where
// for a reader, and who stayed when the party left. Held to the database by src/testing/scenarios/townWhere.scenario.ts and
// townStayers.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.went_without from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.stays_behind from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.characters_in_towns from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.town_key_now from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.town_with_open from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.town_names_to from 20270102000180_town_2245_who_is_where.sql
// mirrors: private.character_settlement_rules from 20270102000180_town_2245_who_is_where.sql
// mirrors: public.town_whereabouts from 20270102000180_town_2245_who_is_where.sql
// mirrors: public.move_in_town from 20270102000180_town_2245_who_is_where.sql
type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface WhereTables {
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

/** Whether a character stays in a town while the party is away: the last expedition left without them. */
export const staysBehind = (tables: WhereTables, actor: unknown): boolean => {
  const here = tables.character_settlements.find((s) => s.actor_id === actor && isLive(s));
  const newest = here && newestTrip(tables, here.campaign_id);
  return !!newest && newest.id !== here.expedition_id && !wentOn(newest, actor);
};

/** Why an Undo of a move is refused, if it is: an expedition left since. A later move is refused as any later change. */
export const moveUndoRefusal = (tables: WhereTables, change: Row): string | null =>
  change.target_table === 'character_settlements' && !change.before &&
  tables.expeditions.some((x) => x.campaign_id === change.campaign_id && x.undone !== true && madeAt(tables, x.id) > Number(change.seq))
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
  namesOf(town: Row): Row[];
  /** private.location_now, and private.place_chain_whole. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  chain(pack: unknown, entryId: unknown): Row[];
  visitShown(visit: unknown): boolean;
  plainText(words: string): string;
  /** The rows this request made already (private.request_targets). */
  madeBefore(tag: Tag): Set<unknown>;
  logMade(row: Row, tag: Tag): void;
  change(row: Row, patch: Row, tag: Tag): void;
}

export function townWhereRpcs<Tag>(all: Record<string, Row[]>, parts: WhereParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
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

  return {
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
      const reader = parts.readerAs(campaign, as_player);
      const towns = new Set(everyone.filter((c) => ownerOf(c.actor) === reader).map((c) => c.town));
      const shown = (town: Row) => tables.group_places!.some((g) => g.place_id === town.id && !g.undone && tables.expeditions.some((x) => x.id === g.expedition_id && x.undone !== true) && parts.visitShown(g.id));
      const rows = everyone
        .filter((c) => towns.has(c.town))
        .map(({ actor, town, spot }) => {
          const named = spot ? namesTo(town, reader).find((n) => !n.common && n.entry_key === keyNow(town, spot)) : undefined;
          return { actor_id: actor.id, town_id: town.id, town_name: shown(town) ? parts.plainText(String(town.players_name || town.name)) : null, entry_key: named?.entry_key ?? null, place_name: named?.name ?? null, map_number: named?.map_number ?? null };
        });
      return { data: rows, error: null };
    },
    move_in_town: ({ campaign, who, spot }, tag) => {
      const gm = parts.isGm(campaign);
      const ids = [...new Set((who as unknown[] | null) ?? [])];
      const going = inPlay(campaign).filter((a) => ids.includes(a.id) && (gm || ownerOf(a) === parts.me()));
      if (!parts.isMember(campaign) || ids.length === 0 || going.length < ids.length) return refused("You don't have permission to do that.", '42501');
      const before = parts.madeBefore(tag);
      if (before.size > 0) return { data: tables.character_settlements.filter((s) => before.has(s.id) && isLive(s)).map((s) => ({ ...s })), error: null };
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
}
