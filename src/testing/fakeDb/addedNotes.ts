// The stand-in's copy of the GM's note on what a player added, its ✕ and its Undo (PLT10; #1825, migration PM2). Held to
// the database by src/testing/scenarios/addedNotes.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.player_adds from 20270102001360_note_2690_take_back.sql
// mirrors: public.added_notes from 20261229000060_plt10_1825_players_add_coin_and_items.sql
// mirrors: public.put_added_away from 20261229000060_plt10_1825_players_add_coin_and_items.sql
// mirrors: public.take_back_added from 20261230000050_ptb_1826_move_points.sql
// mirrors: private.line_and_its_parts from 20261229000060_plt10_1825_players_add_coin_and_items.sql

type Row = Record<string, unknown>;

export interface AddedNoteTables {
  events: Row[];
  actors: Row[];
  purses: Row[];
  inventory_lines: Row[];
  added_note_marks: Row[];
}

/** One thing a line of the log added (private.player_adds). */
export interface Add {
  seq: number;
  kind: 'coin' | 'item' | 'points';
  what: string;
  qty: number;
  rowId: unknown;
  actorId: unknown;
  locationId: unknown;
}

const orNull = (value: unknown) => value ?? null;
const pointsOf = (row: unknown) => ((row as Row | null)?.expertise ?? {}) as Record<string, number>;
/** How many points each skill gained (below 0: lost) in one line of the log. */
const pointsMoved = (e: Row): [string, number][] =>
  [...new Set([...Object.keys(pointsOf(e.before)), ...Object.keys(pointsOf(e.after))])].map((code): [string, number] => [code, (pointsOf(e.after)[code] ?? 0) - (pointsOf(e.before)[code] ?? 0)]).filter(([, n]) => n !== 0);
const coinsOf = (row: unknown) => ((row as Row | null)?.coins ?? {}) as Record<string, number>;
/** private.event_undone: an Undo of it stands. */
const undone = (tables: AddedNoteTables, event: Row) =>
  tables.events.some((e) => e.reverts_event_id === event.id && !tables.events.some((r) => r.reverts_event_id === e.id));

/** private.player_adds: what a player added after `since`, up to `through` (null: up to now). */
export function playerAdds(tables: AddedNoteTables, campaign: unknown, player: unknown, since: number, through: number | null): Add[] {
  const later = (event: Row, of: (e: Row) => boolean) => tables.events.filter((e) => e.campaign_id === campaign && Number(e.seq) > Number(event.seq) && of(e)).sort((a, b) => Number(a.seq) - Number(b.seq));
  const ofLine = (line: unknown) => (x: Row) => x.target_table === 'inventory_lines' && x.target_id === line;
  /** The line as it is, or as its last removal kept it. */
  const wholeOf = (e: Row) => tables.inventory_lines.find((l) => l.id === e.target_id) ?? (later(e, (x) => ofLine(e.target_id)(x) && !x.after).at(-1)?.before as Row | undefined) ?? (e.after ? undefined : (e.before as Row));
  const earlier = (event: Row, of: (e: Row) => boolean) => tables.events.filter((e) => e.campaign_id === campaign && Number(e.seq) < Number(event.seq) && of(e)).sort((a, b) => Number(b.seq) - Number(a.seq));
  /** Was this character not approved yet at that line of the log? Read from the log: it may be approved, or deleted, since. */
  const unapprovedAt = (actor: unknown, event: Row): boolean => {
    const says = (side: 'before' | 'after') => (x: Row) => x.target_table === 'actors' && x.target_id === actor && 'approval' in ((x[side] as Row | null) ?? {});
    const then = (earlier(event, says('after'))[0]?.after ?? later(event, says('before'))[0]?.before ?? tables.actors.find((a) => a.id === actor)) as Row | undefined;
    return (then?.approval ?? 'approved') !== 'approved';
  };
  /** A one-off this player made before that line of the log, whole or a part split off it. */
  const theirOneOff = (line: unknown, event: Row) =>
    earlier(event, (e) => e.type === 'inventory.add' && e.target_table === 'inventory_lines' && e.actor_user_id === player && !e.before).some((e) => {
      const made = e.after as Row;
      return made.how_got === 'found' && !made.library_entry_id && !made.source_pack_id && (e.target_id === line || lineAndItsParts(tables, e.target_id).has(line));
    });
  /** A one-off made on a character not approved yet, at the move that brings it into play. */
  const broughtIn = (m: Row): Add[] => {
    const [was, now] = [m.before as Row | null, m.after as Row | null];
    if (m.target_table !== 'inventory_lines' || !was?.actor_id || !now || !('actor_id' in now) || now.approval === 'pending') return [];
    if (!unapprovedAt(was.actor_id, m) || !theirOneOff(m.target_id, m)) return [];
    const whole = wholeOf(m);
    const counted = earlier(m, (x) => ofLine(m.target_id)(x) && 'qty' in ((x.after as Row | null) ?? {}))[0]?.after as Row | undefined;
    if (!whole || !counted) return [];
    const actorId = orNull(now.actor_id);
    return [{ seq: Number(m.seq), kind: 'item', what: String(whole.name), qty: Number(counted.qty), rowId: m.target_id, actorId, locationId: actorId === null ? orNull(now.location_id ?? whole.location_id) : null }];
  };
  /** Where a line was before it first changed hands after that line of the log. */
  const heldAt = (e: Row) => {
    const whole = wholeOf(e);
    const held = (later(e, (x) => ofLine(e.target_id)(x) && !!x.before && 'actor_id' in (x.before as Row))[0]?.before as Row | undefined) ?? whole;
    const actorId = orNull(held?.actor_id);
    return { whole, actorId, locationId: actorId === null ? orNull(held?.location_id ?? whole?.location_id) : null };
  };
  const change = (e: Row) => Number((e.after as Row | null)?.qty ?? 0) - Number((e.before as Row | null)?.qty ?? 0);
  const theirs = (e: Row) => e.campaign_id === campaign && e.actor_user_id === player && Number(e.seq) > since && !e.reverts_event_id;
  /** Their adds to lines, up to now: also one after `through`, and one that was undone, as a take-back may be of those. */
  const lineAdds = tables.events.filter((e) => {
    const [was, now] = [e.before as Row | null, e.after as Row | null];
    if (!theirs(e) || e.type !== 'inventory.add' || e.target_table !== 'inventory_lines' || !now) return false;
    return was ? 'qty' in was && change(e) > 0 && !String(e.reason ?? '').includes('"howGot":"bought"') : now.how_got === 'found' && now.approval === 'approved';
  });
  /** The Undo that stands, on the same line of the pack. */
  const undoOf = (e: Row) => tables.events.find((r) => r.reverts_event_id === e.id && r.target_id === e.target_id &&!tables.events.some((rr) => rr.reverts_event_id === r.id));
  /** When the GM put the last note away: the mark's own line of the log. */
  const isLastMark = (id: unknown) => tables.added_note_marks.some((k) => k.id === id && k.campaign_id === campaign && k.player_user_id === player && Number(k.through_seq) === since && !k.undone);
  const putAwayAt = Math.max(-1, ...tables.events.filter((e) => e.target_table === 'added_note_marks' && !e.before && isLastMark(e.target_id)).map((e) => Number(e.seq)));
  /** Each change of a line's count; `seen`: the same, with a take-back counted also when it was undone since. */
  const steps = tables.events
    .filter((e) => e.campaign_id === campaign && e.target_table === 'inventory_lines')
    .flatMap((e) => {
      const at = { line: e.target_id, ...heldAt(e) };
      const undo = undoOf(e);
      if (lineAdds.includes(e)) {
        // An add that was undone counts what its own Undo left of it: someone may have taken from it before.
        const left = change(e) + (undo ? change(undo) : 0);
        return [{ ...at, seq: Number(e.seq), isAdd: !undo, change: left, seen: left, undoSeq: 0 }];
      }
      if (e.type !== 'inventory.takeBack' || e.actor_user_id !== player || e.reverts_event_id || !('qty' in ((e.before as Row | null) ?? {}))) return [];
      const n = -change(e);
      // Taken back before the GM put the last note away, and undone after what that note held: the GM saw the lower count.
      const reopens = !!undo && Number(undo.seq) > since && Number(e.seq) < putAwayAt;
      return [
        ...(Number(e.seq) > since ? [{ ...at, seq: Number(e.seq), isAdd: false, change: undo && !reopens ? 0 : -n, seen: -n, undoSeq: undo && !reopens ? Number(undo.seq) : 0 }] : []),
        ...(undo && reopens ? [{ line: e.target_id, ...heldAt(undo), seq: Number(undo.seq), isAdd: true, change: n, seen: n, undoSeq: 0 }] : []),
      ];
    })
    .sort((a, b) => a.seq - b.seq);
  /** What is left of each add: a take-back takes from the newest add before it, as the minus of Add item does. */
  const itemsAdded = steps.flatMap((own): Add[] => {
    const { whole, actorId, locationId } = own;
    if (!own.isAdd || !whole) return [];
    const approvedSince = tables.events.some((x) => x.campaign_id === campaign && Number(x.seq) > own.seq && x.target_table === 'actors' && x.target_id === actorId && (x.after as Row | null)?.approval === 'approved');
    if (actorId !== null && (approvedSince || !tables.actors.some((a) => a.id === actorId && (a.approval ?? 'approved') === 'approved'))) return [];
    let [level, left, seenLevel, seen, undoSeq] = [own.change, own.change, own.seen, own.seen, 0];
    for (const s of steps.filter((x) => x.seq > own.seq && x.line === own.line && x.actorId === actorId && x.locationId === locationId)) {
      left = Math.min(left, (level += s.change));
      seen = Math.min(seen, (seenLevel += s.seen));
      undoSeq = Math.max(undoSeq, s.undoSeq);
    }
    [left, seen] = [Math.max(0, left), Math.max(0, seen)];
    // What an Undo of a take-back brought back stands at the Undo's line: a GM who read before it closes only what they saw.
    const parts = [{ seq: own.seq, qty: seen }, { seq: undoSeq, qty: left - seen }];
    return parts
      .filter((part) => part.qty > 0 && (through === null || part.seq <= through))
      .map((part) => ({ ...part, kind: 'item', what: String(whole.name), rowId: own.line, actorId, locationId }));
  });
  return tables.events
    .filter((e) => theirs(e) && (through === null || Number(e.seq) <= through) && !undone(tables, e))
    .flatMap((e): Add[] => {
      const seq = Number(e.seq);
      if (e.type === 'purse.add' && e.target_table === 'purses') {
        const purse = tables.purses.find((p) => p.id === e.target_id);
        const had = coinsOf(e.before);
        return Object.entries(purse ? coinsOf(e.after) : {})
          .filter(([key, n]) => n > (had[key] ?? 0))
          .map(([key, n]) => ({ seq, kind: 'coin', what: key, qty: n - (had[key] ?? 0), rowId: purse!.id, actorId: orNull(purse!.actor_id), locationId: orNull(purse!.location_id) }));
      }
      if (e.type === 'character.movePoints' && e.target_table === 'actors') return pointsMoved(e).map(([what, qty]) => ({ seq, kind: 'points', what, qty, rowId: e.target_id, actorId: e.target_id, locationId: null }));
      return broughtIn(e);
    })
    .concat(itemsAdded)
    .sort((a, b) => a.seq - b.seq);
}

const marksOf = (tables: AddedNoteTables, campaign: unknown, player: unknown) =>
  tables.added_note_marks.filter((m) => m.campaign_id === campaign && m.player_user_id === player && !m.undone).sort((a, b) => Number(b.through_seq) - Number(a.through_seq));

/** private.added_note_put_away: the line up to which a player's note is put away; 0 when it never was. */
export const putAwayUpTo = (tables: AddedNoteTables, campaign: unknown, player: unknown): number => Number(marksOf(tables, campaign, player)[0]?.through_seq ?? 0);

/** The mark that stands last, for a ✕ on a note already put away; `made`: the mark the same request made before. */
export const markThatStands = (tables: AddedNoteTables, campaign: unknown, player: unknown, made: unknown): Row | undefined =>
  made ? tables.added_note_marks.find((m) => m.id === made) : marksOf(tables, campaign, player)[0];

/** public.added_notes, for the players it is given: a row for each thing on each carrier, its adds summed. */
export function addedNotes(tables: AddedNoteTables, campaign: unknown, players: readonly unknown[]): Row[] {
  return players
    .flatMap((player) => {
      const things = new Map<string, Row & { qty: number; first_seq: number; through: number }>();
      for (const add of playerAdds(tables, campaign, player, putAwayUpTo(tables, campaign, player), null)) {
        const key = JSON.stringify([add.kind, add.what, add.actorId, add.locationId]);
        const kept = things.get(key);
        if (kept) Object.assign(kept, { qty: kept.qty + add.qty, through: add.seq });
        else things.set(key, { player_user_id: player, kind: add.kind, what: add.what, qty: add.qty, actor_id: add.actorId, location_id: add.locationId, first_seq: add.seq, through: add.seq });
      }
      return [...things.values()];
    })
    .sort((a, b) => a.first_seq - b.first_seq || String(a.what).localeCompare(String(b.what)));
}

/** private.line_and_its_parts: a line and every part split off it since, however many times. */
function lineAndItsParts(tables: AddedNoteTables, line: unknown): Set<unknown> {
  const pieces = new Set<unknown>([line]);
  for (const id of pieces) {
    for (const cut of tables.events) {
      const [was, now] = [cut.before as Row | null, cut.after as Row | null];
      if (cut.target_table !== 'inventory_lines' || cut.target_id !== id || !cut.request_id || !was || !now || !('qty' in was) || !('qty' in now)) continue;
      const part = tables.events
        .filter((e) => e.request_id === cut.request_id && e.target_table === 'inventory_lines' && Number(e.seq) > Number(cut.seq))
        .sort((a, b) => Number(a.seq) - Number(b.seq))[0];
      if (part && !part.before && Number((part.after as Row).qty) === Number(was.qty) - Number(now.qty)) pieces.add(part.target_id);
    }
  }
  return pieces;
}

/** What a take-back takes: of each character, the points moved; of each purse, its coin; of each line, how many. `added` goes into the change's reason. */
export interface TakeBack {
  points: { hero: Row; moved: Record<string, number> }[];
  purses: { purse: Row; back: Record<string, number>; added: Record<string, number> }[];
  lines: { line: Row; n: number; added: number; of: unknown }[];
}

const summed = (adds: readonly Add[], by: (add: Add) => unknown) => {
  const groups = new Map<unknown, Add>();
  for (const add of adds) {
    const kept = groups.get(by(add));
    if (kept) kept.qty += add.qty;
    else groups.set(by(add), { ...add });
  }
  return [...groups.values()];
};

/** Of each thing in the note, what is left where the player put it, up to what they added. */
export function takenBack(tables: AddedNoteTables, adds: readonly Add[]): TakeBack {
  const coin = summed(adds.filter((a) => a.kind === 'coin'), (a) => JSON.stringify([a.rowId, a.what]));
  const purses = [...new Set(coin.map((a) => a.rowId))].flatMap((id) => {
    const purse = tables.purses.find((p) => p.id === id)!;
    const added = Object.fromEntries(coin.filter((a) => a.rowId === id).map((a) => [a.what, a.qty]));
    const back = Object.fromEntries(Object.entries(added).flatMap(([key, n]) => (coinsOf(purse)[key] ? [[key, Math.min(n, coinsOf(purse)[key]!)]] : [])));
    return Object.keys(back).length > 0 ? [{ purse, back, added }] : [];
  });
  const moves = summed(adds.filter((a) => a.kind === 'points'), (a) => JSON.stringify([a.rowId, a.what])).filter((a) => a.qty !== 0);
  const points = tables.actors.flatMap((hero) => {
    const mine = moves.filter((a) => a.rowId === hero.id);
    return mine.length > 0 ? [{ hero, moved: Object.fromEntries(mine.map((a) => [a.what, a.qty])) }] : [];
  });
  const taken = new Map<unknown, number>();
  const lines = summed(adds.filter((a) => a.kind === 'item'), (a) => JSON.stringify([a.rowId, a.actorId, a.locationId])).flatMap((add) => {
    let still = add.qty;
    const pieces = lineAndItsParts(tables, add.rowId);
    return tables.inventory_lines
      .filter((l) => pieces.has(l.id) && orNull(l.actor_id) === add.actorId && orNull(l.location_id) === add.locationId)
      .sort((a, b) => Number(b.id === add.rowId) - Number(a.id === add.rowId) || String(b.created_at).localeCompare(String(a.created_at)))
      .flatMap((line) => {
        const n = Math.min(still, Number(line.qty) - (taken.get(line.id) ?? 0));
        still -= n;
        taken.set(line.id, (taken.get(line.id) ?? 0) + n);
        return n > 0 ? [{ line, n, added: add.qty, of: add.rowId }] : [];
      });
  });
  return { points, purses, lines };
}

/** What public.take_back_added answers, read from the log's lines of the request that made `mark`. */
export function takeBackAnswer(tables: AddedNoteTables, mark: Row): Row[] {
  const before = tables.added_note_marks
    .filter((m) => m.campaign_id === mark.campaign_id && m.player_user_id === mark.player_user_id && !m.undone && Number(m.through_seq) < Number(mark.through_seq))
    .map((m) => Number(m.through_seq));
  const adds = playerAdds(tables, mark.campaign_id, mark.player_user_id, Math.max(0, ...before), Number(mark.through_seq));
  const request = tables.events.find((e) => e.target_table === 'added_note_marks' && e.target_id === mark.id && !e.before)?.request_id;
  const went: { kind: string; what: string; n: number }[] = [];
  for (const e of tables.events.filter((x) => x.request_id === request && x.type === 'added.takeBack')) {
    if (e.target_table === 'purses') for (const [key, n] of Object.entries(coinsOf(e.before))) went.push({ kind: 'coin', what: key, n: n - (coinsOf(e.after)[key] ?? 0) });
    if (e.target_table === 'actors') for (const [what, n] of pointsMoved(e)) went.push({ kind: 'points', what, n: -n });
    const was = e.before as Row | null;
    if (e.target_table !== 'inventory_lines' || !was || !('qty' in was)) continue;
    const of = (JSON.parse(String(e.reason)) as { of: unknown }).of;
    went.push({ kind: 'item', what: adds.find((a) => a.rowId === of)?.what ?? '', n: Number(was.qty) - Number((e.after as Row | null)?.qty ?? 0) });
  }
  return summed(adds, (a) => JSON.stringify([a.kind, a.what])).map((a) => ({
    kind: a.kind,
    what: a.what,
    added: a.qty,
    back: went.filter((w) => w.kind === a.kind && w.what === a.what).reduce((sum, w) => sum + w.n, 0),
  }));
}
