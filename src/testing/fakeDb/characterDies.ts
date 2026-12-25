// The stand-in's copy of a death (KM2, #1870; …_km2_1870_dead_to_stash.sql): the light goes out, the things and the coin go to
// the Party Stash, the Undo brings back what the stash still has, and nothing goes to a dead character. Held to the database
// by src/testing/scenarios/deadToStash.scenario.ts and characterDies.scenario.ts.
// mirrors: public.character_dies from 20261230000070_km2_1870_dead_to_stash.sql
// mirrors: private.refuse_dead_receiver from 20261230000070_km2_1870_dead_to_stash.sql
// mirrors: private.no_things_for_the_dead from 20261230000070_km2_1870_dead_to_stash.sql
// mirrors: private.no_coin_for_the_dead from 20261230000070_km2_1870_dead_to_stash.sql
// mirrors: private.undo_death from 20261230000070_km2_1870_dead_to_stash.sql
// mirrors: private.line_as_of from 20261230000070_km2_1870_dead_to_stash.sql
// mirrors: private.line_takers from 20261230000070_km2_1870_dead_to_stash.sql
// mirrors: private.coin_takers from 20261230000070_km2_1870_dead_to_stash.sql

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };
type Changed = 'actors' | 'inventory_lines' | 'character_lights' | 'purses';

export interface DeathTables {
  actors: Row[];
  campaigns: Row[];
  locations: Row[];
  events: Row[];
  inventory_lines: Row[];
  character_lights: Row[];
  purses: Row[];
}

export interface DeathParts<Tag> {
  isGm(campaign: unknown): boolean;
  repeated(tag: Tag, id: unknown): boolean;
  purseOf(campaign: unknown, actor: unknown, location: unknown): Row | undefined;
  /** private.begin_coin_action. */
  begin(tag: Tag): { tag: Tag } | { refusal: Result };
  /** public.douse_light. */
  douse(actor: unknown, tag: Tag): void;
  /** private.change_purse, checked before anything is written. */
  changed(purse: Row, coins: Record<string, number>, sign: 1 | -1): { coins: Row } | { refusal: Result };
  /** The tag of a line with a purse function's words (`grimoire.event_reason`). */
  said(tag: Tag, words: string): Tag;
  log(table: Changed, before: Row | null, after: Row | null, tag: Tag, reverting?: Row): void;
  newLineId(): string;
  retired: Result;
}

const refused = (message: string, code?: string): Result => ({ data: null, error: { message, ...(code ? { code } : {}) } });
const NOT_YOURS = refused("You don't have permission to do that.", '42501');
const coinsOf = (row: unknown) => ((row as Row | null)?.coins ?? {}) as Record<string, number>;
const byName = (names: Iterable<string>) => [...new Set(names)].sort();

/**
 * Why nothing goes to this character: a player character that is dead (private.refuse_dead_receiver); null when it may. An
 * Undo (`undoing`: the line it reverts) of what was done after the death may still put it back.
 */
export function deadReceiver(actors: readonly Row[], actor: unknown, undoing?: { line: Row; events: readonly Row[] }): Result | null {
  const who = actor ? actors.find((a) => a.id === actor && (a.kind ?? 'pc') === 'pc' && a.status === 'dead') : undefined;
  if (!who) return null;
  const diedSince = (events: readonly Row[], line: Row) =>
    events.some((d) => d.type === 'character.die' && d.target_id === actor && !d.reverts_event_id && Number(d.seq) > Number(line.seq) && !events.some((u) => u.reverts_event_id === d.id));
  if (undoing && !diedSince(undoing.events, undoing.line)) return null;
  return refused(`${String(who.name)} is dead and can't carry anything.`);
}

export function characterDeath<Tag extends { requestId: string } | null>(tables: DeathTables, parts: DeathParts<Tag>) {
  const change = (table: Changed, row: Row, patch: Row, tag: Tag, reverting?: Row) => {
    if (Object.entries(patch).every(([key, value]) => (row[key] ?? null) === (value ?? null))) return;
    const was = structuredClone(row);
    Object.assign(row, patch);
    if ('version' in row) row.version = Number(row.version) + 1;
    parts.log(table, was, structuredClone(row), tag, reverting);
  };
  const stashOf = (campaign: unknown) => tables.locations.find((l) => l.campaign_id === campaign && l.kind === 'stash');
  /** The line, then everything in it, moved (private.carry_contents); a pin goes with a change of hands. */
  const carry = (line: Row, to: { actor_id: unknown; location_id: unknown }, patch: Row, tag: Tag, reverting?: Row) => {
    const hands = (line.actor_id ?? null) !== (to.actor_id ?? null) || (line.location_id ?? null) !== (to.location_id ?? null);
    change('inventory_lines', line, { ...to, ...patch, ...(hands ? { pinned: false, at_hand_hidden: false } : {}), ...(to.actor_id ? {} : { mode_id: null }) }, tag, reverting);
    if (hands) for (const inner of tables.inventory_lines.filter((l) => l.container_line_id === line.id)) carry(inner, to, {}, tag, reverting);
  };

  function dies(args: Row, sent: Tag): Result {
    const who = tables.actors.find((a) => a.id === args.actor);
    if (!who || !parts.isGm(who.campaign_id)) return NOT_YOURS;
    const away = who.approval !== 'approved' || who.status === 'archived';
    if (away && !parts.repeated(sent, who.id)) return NOT_YOURS;
    const action = parts.begin(sent);
    if ('refusal' in action) return action.refusal;
    const { tag } = action;
    if (parts.repeated(tag, who.id)) return { data: null, error: null };
    if (who.status === 'dead') return refused(`${String(who.name)} is dead already.`);
    if (tables.campaigns.some((c) => c.id === who.campaign_id && c.retired_at)) return parts.retired;
    const pc = (who.kind ?? 'pc') === 'pc';
    const stash = stashOf(who.campaign_id);
    const lines = pc ? tables.inventory_lines.filter((l) => l.actor_id === who.id) : [];
    const own = pc ? parts.purseOf(who.campaign_id, who.id, null) : undefined;
    const pot = stash ? parts.purseOf(who.campaign_id, null, stash.id) : undefined;
    const moved = Object.fromEntries(Object.entries(coinsOf(own)).filter(([, n]) => n > 0));
    const coin = Object.keys(moved).length > 0;
    if (!stash && (coin || lines.length > 0)) return refused('This campaign has no party stash.');
    const into = coin ? parts.changed(pot!, moved, 1) : null;
    if (into && 'refusal' in into) return into.refusal;

    change('actors', who, { status: 'dead' }, tag);
    if (!pc) return { data: null, error: null };
    if (tables.character_lights.some((l) => l.actor_id === who.id && (l.lit_at ?? null) !== null)) parts.douse(who.id, tag);
    if (into) {
      change('purses', own!, { coins: {} }, parts.said(tag, 'with:stash'));
      change('purses', pot!, { coins: into.coins }, parts.said(tag, `with:${String(who.id)}`));
    }
    for (const line of lines.filter((l) => l.container_line_id && l.equipped)) change('inventory_lines', line, { equipped: false }, tag);
    for (const line of lines.filter((l) => !l.container_line_id)) carry(line, { actor_id: null, location_id: stash!.id }, { equipped: false }, tag);
    return { data: null, error: null };
  }

  const undone = (event: Row) => tables.events.some((e) => e.reverts_event_id === event.id && !tables.events.some((r) => r.reverts_event_id === e.id));
  const sameChange = (a: Row, b: Row) => !!a.request_id && a.request_id === b.request_id && a.actor_user_id === b.actor_user_id && a.campaign_id === b.campaign_id;
  const nameOf = (actor: unknown) => tables.actors.filter((a) => a.id === actor).map((a) => String(a.name));

  /** private.line_as_of: the line as it stood just after `seq`. */
  const asOf = (line: unknown, seq: number): Row =>
    tables.events
      .filter((e) => e.target_table === 'inventory_lines' && e.target_id === line && Number(e.seq) > seq && e.before)
      .sort((a, b) => Number(b.seq) - Number(a.seq))
      .reduce<Row>((row, e) => ({ ...row, ...(e.before as Row) }), { ...tables.inventory_lines.find((l) => l.id === line) });

  /** private.line_takers. */
  const lineTakers = (line: unknown, seq: number): string[] =>
    byName(
      tables.events
        .filter((e) => e.target_table === 'inventory_lines' && e.target_id === line && Number(e.seq) > seq && !e.reverts_event_id && !undone(e))
        .filter((e) => {
          const after = e.after as Row | null;
          return !after || 'actor_id' in after || 'location_id' in after || Number(after.qty) < Number((e.before as Row | null)?.qty);
        })
        .flatMap((e) => {
          const to = (e.after as Row | null)?.actor_id;
          if (to) return nameOf(to);
          return tables.events
            .filter((o) => sameChange(o, e) && o.target_table === 'inventory_lines' && o.target_id !== e.target_id)
            .flatMap((o) => nameOf((o.after as Row | null)?.actor_id ?? tables.inventory_lines.find((l) => l.id === o.target_id)?.actor_id));
        }),
    );

  /** private.coin_takers. */
  const coinTakers = (pot: Row, coin: string, seq: number): string[] =>
    byName(
      tables.events
        .filter((e) => e.target_table === 'purses' && e.target_id === pot.id && Number(e.seq) > seq && !e.reverts_event_id && !undone(e))
        .filter((e) => (coinsOf(e.after)[coin] ?? 0) < (coinsOf(e.before)[coin] ?? 0))
        .flatMap((e) => tables.events.filter((o) => sameChange(o, e) && o.target_table === 'purses' && o.target_id !== e.target_id))
        .flatMap((o) => nameOf(tables.purses.find((p) => p.id === o.target_id)?.actor_id)),
    );

  /** The Undo of a line of a death (public.undo_request, private.undo_death), or of that Undo; null when `picked` is neither. */
  function undo(picked: Row, gm: boolean, tag: Tag): Result | null {
    if (gm && tables.events.some((e) => e.id === picked.reverts_event_id && e.type === 'character.die')) {
      return refused("The Undo of a death can't be undone. Mark the character dead again instead.");
    }
    if (picked.type !== 'character.die' || picked.reverts_event_id) return null;
    if (!gm) return NOT_YOURS;
    const mine = tables.events.filter((e) => e.type === 'character.die' && (e.id === picked.id || sameChange(e, picked))).sort((a, b) => Number(a.seq) - Number(b.seq));
    const death = mine.find((e) => e.target_table === 'actors')!;
    const seq = Number(mine.at(-1)!.seq);
    const who = tables.actors.find((a) => a.id === death.target_id)!;
    if (tables.events.some((e) => e.reverts_event_id === death.id)) return refused('That was already undone.');
    if (who.status !== 'dead') return refused("That's changed since. Undo the later change first.");
    if (tables.campaigns.some((c) => c.id === who.campaign_id && c.retired_at)) return parts.retired;
    change('actors', who, { status: (death.before as Row).status }, tag, death);

    const stash = stashOf(who.campaign_id);
    const events = mine.filter((e) => e.target_table === 'inventory_lines');
    const things = [...new Set(events.map((e) => e.target_id))].map((id) => {
      const own = events.filter((e) => e.target_id === id);
      const stood = asOf(id, seq);
      return { id, event: own.at(-1)!, before: own.reduceRight<Row>((row, e) => ({ ...row, ...(e.before as Row) }), {}), name: String(stood.name), qty: Number(stood.qty), inside: stood.container_line_id ?? null };
    });
    const depth = (thing: (typeof things)[number]): number => {
      const holder = things.find((t) => t.id === thing.inside);
      return holder ? depth(holder) + 1 : 0;
    };
    const rowOf = (id: unknown) => tables.inventory_lines.find((l) => l.id === id);
    const here = new Set(things.filter((t) => stash && rowOf(t.id)?.location_id === stash.id).map((t) => t.id));
    for (const thing of things.filter((t) => here.has(t.id))) {
      const row = rowOf(thing.id)!;
      const more = Number(row.qty) - thing.qty;
      if (more <= 0) continue;
      change('inventory_lines', row, { qty: thing.qty }, tag);
      const rest: Row = { ...structuredClone(row), id: parts.newLineId(), qty: more, container_line_id: null, version: 1 };
      tables.inventory_lines.push(rest);
      parts.log('inventory_lines', null, structuredClone(rest), tag);
    }
    for (const row of tables.inventory_lines.filter((l) => here.has(l.container_line_id) && !here.has(l.id))) change('inventory_lines', row, { container_line_id: null }, tag);
    const notBack: Row[] = [];
    for (const thing of [...things].sort((a, b) => depth(a) - depth(b) || (a.name < b.name ? -1 : 1))) {
      const row = rowOf(thing.id);
      if (here.has(thing.id)) {
        const inside = here.has(thing.inside) ? thing.inside : null;
        carry(row!, { actor_id: who.id, location_id: null }, { container_line_id: inside, equipped: thing.before.equipped === true, ...('mode_id' in thing.before ? { mode_id: thing.before.mode_id } : {}) }, tag, thing.event);
        change('inventory_lines', row!, { pinned: thing.before.pinned === true, at_hand_hidden: thing.before.at_hand_hidden === true }, tag, thing.event);
        if (Number(row!.qty) >= thing.qty) continue;
      } else if (row?.container_line_id && row.container_line_id === thing.inside) continue;
      notBack.push({ name: thing.name, of: thing.qty, qty: thing.qty - (here.has(thing.id) ? Number(row!.qty) : 0), who: lineTakers(thing.id, seq) });
    }

    const lit = mine.find((e) => e.target_table === 'character_lights');
    const light = lit ? tables.character_lights.find((l) => l.id === lit.target_id) : undefined;
    if (lit && light && Object.entries(lit.after as Row).every(([key, value]) => key === 'updated_at' || (light[key] ?? null) === (value ?? null))) {
      if (!light.line_id || rowOf(light.line_id)?.actor_id === who.id) {
        const { lit_at, left_seconds } = { left_seconds: light.left_seconds, ...(lit.before as Row) } as Row;
        change('character_lights', light, { lit_at, left_seconds }, tag, lit);
      }
    }

    const coins: Row[] = [];
    const ownLine = mine.find((e) => e.target_table === 'purses' && e.target_id === tables.purses.find((p) => p.actor_id === who.id)?.id);
    if (ownLine) {
      const own = parts.purseOf(who.campaign_id, who.id, null)!;
      const pot = parts.purseOf(who.campaign_id, null, stash!.id)!;
      const potLine = mine.find((e) => e.target_table === 'purses' && e.target_id === pot.id);
      const back: Record<string, number> = {};
      for (const [coin, n] of Object.entries(coinsOf(ownLine.before)).sort(([a], [b]) => a.localeCompare(b))) {
        const held = coinsOf(pot)[coin] ?? 0;
        if (held > 0) back[coin] = Math.min(n, held);
        if (held < n) coins.push({ coin, qty: n - held, who: coinTakers(pot, coin, seq) });
      }
      if (Object.keys(back).length > 0) {
        change('purses', pot, { coins: (parts.changed(pot, back, -1) as { coins: Row }).coins }, parts.said(tag, `with:${String(who.id)}`), potLine);
        change('purses', own, { coins: (parts.changed(own, back, 1) as { coins: Row }).coins }, parts.said(tag, 'with:stash'), ownLine);
      }
    }
    return { data: notBack.length > 0 || coins.length > 0 ? { notBack, coins } : null, error: null };
  }

  return { dies, undo };
}
