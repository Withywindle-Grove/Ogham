// The stand-in's copy of a trap's state, its spring and the caught players' alerts (M12 of the Scene build, #1796;
// …_m12_1796_trap_state.sql). Held to the database by trapState.scenario.ts and trapAlert.scenario.ts
// (src/testing/scenarios/). Who reads a spring's line is ./eventsRead.ts's (private.trap_line_told).
// The copies, checked by the function-lineage check:
// mirrors: private.trap_state_now from 20261226021607_m12_1796_trap_state.sql
// mirrors: private.trap_step_ok from 20261226021607_m12_1796_trap_state.sql
// mirrors: private.trap_change_rules from 20261226021607_m12_1796_trap_state.sql
// mirrors: private.trap_in_place from 20261226021607_m12_1796_trap_state.sql
// mirrors: private.keep_trap_change from 20261226021607_m12_1796_trap_state.sql
// mirrors: private.tell_caught from 20261226021607_m12_1796_trap_state.sql
// mirrors: public.spring_trap from 20261226021607_m12_1796_trap_state.sql
// mirrors: public.change_trap from 20261226021607_m12_1796_trap_state.sql
// mirrors: public.trap_alerts_for_me from 20261226021607_m12_1796_trap_state.sql
// mirrors: private.gm_scene_part_trap_states from 20261226021607_m12_1796_trap_state.sql
import { statusRowName } from '../../core/events.ts';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

/** The three tables: the GM's to read, nobody's to write but through the functions. */
export const TRAP_TABLES: readonly string[] = ['trap_changes', 'trap_spring_lines', 'trap_alerts'];

export interface TrapStateTables {
  actors: Row[];
  members: Row[];
  campaign_packs: Row[];
  places: Row[];
  character_statuses: Row[];
  trap_changes: Row[];
  trap_spring_lines: Row[];
  trap_alerts: Row[];
}

/** What the stand-in gives the functions below: who asks, the built steps a spring calls, and the log. */
export interface TrapParts<Tag> {
  me(): string | null;
  newId(): string;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  /** private.made_by_request, for a trap's change. */
  madeBefore(tag: Tag): unknown;
  logMade(table: 'trap_changes' | 'trap_spring_lines', row: Row, tag: Tag): void;
  /** private.harm_people and private.condition_to_put_on (./ruleHits.ts). */
  harmPeople(campaign: unknown, people: unknown, tag: Tag): Result;
  toPutOn(campaign: unknown, condition: unknown): Row | Result;
  /** private.location_now; an entry with its GM-only part laid over; private.plain_link_text. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  whole(entry: Row): Row;
  plain(text: string): string;
  allOrNothing(run: () => Result): Result;
}

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
/** A `gmOnly` that keeps nothing. */
const unmarked = (mark: unknown) => mark === undefined || mark === false;
const trim = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const plainly = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
const denied: Result = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
const unread = plainly("That harm can't be read.");
const changed = "That's changed since. Undo the later change first.";

type Changes = Pick<TrapStateTables, 'trap_changes'>;
/** A trap's changes that stand, oldest first: the stand-in adds them in order. */
const standing = (tables: Changes, place: unknown, row: unknown) => tables.trap_changes.filter((c) => c.place_id === place && c.row_id === row && !c.undone);
const stateNow = (tables: Changes, place: unknown, row: unknown) => String(standing(tables, place, row).at(-1)?.state ?? 'armed');
const stepOk = (from: string, to: unknown) => (to === 'sprung' ? from === 'armed' : to === 'disarmed' ? from !== 'disarmed' : to === 'armed' ? from !== 'armed' : false);

/** Like private.trap_change_rules, for an Undo of these log lines: why it is refused, or null. */
export function trapUndoRefusal(tables: Changes, lines: readonly Row[]): string | null {
  for (const line of lines) {
    const row = line.target_table === 'trap_changes' ? tables.trap_changes.find((c) => c.id === line.target_id) : undefined;
    if (!row) continue;
    const later = tables.trap_changes.slice(tables.trap_changes.indexOf(row) + 1).some((c) => c.place_id === row.place_id && c.row_id === row.row_id && !c.undone);
    if (later || (row.undone === true && !stepOk(stateNow(tables, row.place_id, row.row_id), row.state))) return changed;
  }
  return null;
}

/** scene_for_gm's part `trap_states`: the campaign's traps that are not armed. */
export function trapStatesPart(tables: Changes, campaign: unknown): Row[] {
  const now = new Map(tables.trap_changes.filter((c) => c.campaign_id === campaign && !c.undone).map((c) => [`${String(c.place_id)}|${String(c.row_id)}`, { place_id: c.place_id, row_id: c.row_id, state: c.state }]));
  return [...now.values()].filter((t) => t.state !== 'armed');
}

export function trapRpcs<Tag>(tables: TrapStateTables, parts: TrapParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  /** private.trap_in_place: the trap's name as the GM reads it, and as players may once its row is shown. */
  const trapAt = (campaign: unknown, place: unknown, row: string): { gm: string; players: string | null } | null => {
    const here = tables.places.find((p) => p.id === place && p.campaign_id === campaign && !p.undone);
    const entry = here && tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === here.pack_id) ? parts.entryNow(here.pack_id, here.pack_entry_id) : undefined;
    if (!entry) return null;
    const data = (entry.data ?? {}) as Row;
    const hazards = parts.whole(entry).hazards;
    const hazard = (Array.isArray(hazards) ? (hazards as unknown[]) : []).find((h): h is Row => isRow(h) && trim(h.row) !== '' && trim(h.row) === row);
    if (!hazard) return null;
    const words = (value: unknown) => (typeof value === 'string' ? parts.plain(value).trim() : '');
    const named = words(hazard.name);
    const open = Array.isArray(data.hazards) && unmarked(hazard.gmOnly) && (unmarked(data.gmOnly) || Array.isArray(data.gmOnly));
    return { gm: (named || words(hazard.trigger) || words(hazard.effect) || 'A trap').slice(0, 200), players: open && named ? named.slice(0, 200) : null };
  };

  const keep = (campaign: unknown, place: unknown, bookRow: unknown, to: string, people: Row[] | null, tag: Tag): Row | Result => {
    const row = trim(bookRow);
    const trap = /^[a-z0-9-]+$/.test(row) ? trapAt(campaign, place, row) : null;
    if (!trap) return plainly("That trap isn't in that place any more.");
    const was = stateNow(tables, place, row);
    if (!stepOk(was, to)) return plainly(was === to ? `That trap is ${was} already.` : `That trap is ${was}. Arm it first.`);
    const at = new Date().toISOString();
    // Somebody who isn't there is refused by the harm, after this.
    const caught = people && people.flatMap((p) => {
      const who = tables.actors.find((a) => a.id === p.actor && a.campaign_id === campaign);
      return who ? [{ actor: who.id, name: who.name, damage: p.damage, words: p.words }] : [];
    });
    const change: Row = { id: parts.newId(), campaign_id: campaign, place_id: place, row_id: row, state: to, trap_name: trap.gm, caught, undone: false, created_by: parts.me(), created_at: at, updated_at: at };
    tables.trap_changes.push(change);
    parts.logMade('trap_changes', change, tag);
    if (caught) {
      const line: Row = { id: parts.newId(), campaign_id: campaign, change_id: change.id, trap_name: trap.players, caught: caught.map((c) => c.name), undone: false, created_at: at, updated_at: at };
      tables.trap_spring_lines.push(line);
      parts.logMade('trap_spring_lines', line, tag);
    }
    return change;
  };

  /** private.tell_caught: one alert for each caught character that has a player. */
  const tell = (change: Row, putOn: Map<unknown, unknown[]>) => {
    for (const one of change.caught as Row[]) {
      const who = tables.actors.find((a) => a.id === one.actor && (a.kind ?? 'pc') === 'pc' && a.owner_type === 'user');
      if (!who || !tables.members.some((m) => m.campaign_id === change.campaign_id && m.user_id === who.owner_user_id && m.base_role !== 'gm')) continue;
      const got = (putOn.get(who.id) ?? []).map((id) => {
        const s = tables.character_statuses.find((x) => x.id === id)!;
        const timed = Number(s.version) === 1 && s.total_seconds != null;
        return { status: s.id, ...(Array.isArray(s.levels) ? { level: Math.max(0, Math.min(s.levels.length - 1, Number(s.level ?? 0))) } : {}), ...(Number(s.stacks) > 1 ? { stacks: s.stacks } : {}), ...(timed ? { seconds: s.total_seconds } : {}), ...(timed && s.unit != null ? { unit: s.unit } : {}) };
      });
      tables.trap_alerts.push({
        id: parts.newId(), campaign_id: change.campaign_id, change_id: change.id, actor_id: who.id, player_user_id: who.owner_user_id, damage: one.damage,
        effects: [...got, ...(one.words as string[]).map((words) => ({ words }))], created_at: change.created_at,
      });
    }
  };

  /** An alert's effects as its player reads them: a status by the name its row has now, at the level it had then. */
  const told = (alert: Row) =>
    (alert.effects as Row[]).flatMap(({ status, level, ...rest }) => {
      if ('words' in rest) return [rest];
      const s = tables.character_statuses.find((x) => x.id === status);
      return s ? [{ name: statusRowName({ name: s.name, levels: s.levels, level }), ...rest }] : [];
    });

  const madeBefore = (campaign: unknown, tag: Tag) => {
    const id = parts.madeBefore(tag);
    return id ? tables.trap_changes.find((c) => c.id === id && c.campaign_id === campaign) : undefined;
  };
  const listOf = (part: Row, key: string) => !(key in part) || Array.isArray(part[key]);

  return {
    spring_trap: ({ campaign, place, book_row, people }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      const made = madeBefore(campaign, tag);
      if (made) return { data: structuredClone(made), error: null };
      // As it is sent: a key with no value stays behind.
      const sent = JSON.parse(JSON.stringify(people ?? [])) as unknown;
      if (!Array.isArray(sent)) return unread;
      const read: Row[] = [];
      for (const part of sent as unknown[]) {
        if (!isRow(part) || 'statuses' in part || !listOf(part, 'conditions') || !listOf(part, 'words') || Object.keys(part).some((k) => !['actor', 'damage', 'conditions', 'words'].includes(k))) return unread;
        if (typeof part.actor !== 'string' || !Number.isInteger(part.damage) || Number(part.damage) < 0 || Number(part.damage) > 9999) return unread;
        const typed = (part.words ?? []) as unknown[];
        if (typed.some((w) => typeof w !== 'string')) return unread;
        const words = typed.map(trim).filter((w) => w !== '');
        if (words.length > 10 || words.some((w) => [...w].length > 200)) return plainly('An alert holds up to 10 lines of your own, each up to 200 characters.');
        const statuses: Row[] = [];
        for (const condition of (part.conditions ?? []) as unknown[]) {
          const put = parts.toPutOn(campaign, condition);
          if ('error' in put) return put as Result;
          statuses.push(put);
        }
        read.push({ actor: part.actor, damage: part.damage, words, statuses });
      }
      return parts.allOrNothing(() => {
        const kept = keep(campaign, place, book_row, 'sprung', read, tag);
        if ('error' in kept) return kept as Result;
        const change = kept as Row;
        if (read.length > 0) {
          const harm = parts.harmPeople(campaign, read.map(({ actor, damage, statuses }) => ({ actor, damage, statuses })), tag);
          if (harm.error) return harm;
          tell(change, new Map((harm.data as { actor: unknown; put_on: unknown[] }[]).map((h) => [h.actor, h.put_on])));
        }
        return { data: structuredClone(change), error: null };
      });
    },
    change_trap: ({ campaign, place, book_row, to_state }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      if (to_state !== 'armed' && to_state !== 'disarmed') return plainly("That isn't a state to put a trap in.");
      const made = madeBefore(campaign, tag);
      if (made) return { data: structuredClone(made), error: null };
      const kept = keep(campaign, place, book_row, to_state, null, tag);
      return 'error' in kept ? (kept as Result) : { data: structuredClone(kept), error: null };
    },
    trap_alerts_for_me: ({ campaign, as_player }) => {
      const named = as_player == null || as_player === parts.me() ? null : as_player;
      const gm = parts.isGm(campaign);
      const reads = (a: Row) =>
        named === null
          ? gm || a.player_user_id === parts.me()
          : gm && a.player_user_id === named && tables.members.some((m) => m.campaign_id === campaign && m.user_id === named);
      const rows = !parts.isMember(campaign) ? [] : tables.trap_alerts.filter((a) => a.campaign_id === campaign && reads(a) && tables.trap_changes.some((c) => c.id === a.change_id && !c.undone));
      return { data: structuredClone(rows.reverse().map((a) => ({ alert_id: a.id, character_id: a.actor_id, damage: a.damage, effects: told(a) }))), error: null };
    },
  };
}
