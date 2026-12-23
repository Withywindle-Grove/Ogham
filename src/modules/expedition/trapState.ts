// A trap's state, its spring and the caught player's alert (M12 of the Scene build, #1796; docs/specs/scene-build.md,
// SB24; …_m12_1796_trap_state.sql). Data and logic only: the trap's pop-up, "Who is caught?" and the notice are #1697's.
//   * A trap is a hazard of a place that names its row of the book's text (`hazards[].row`). It is known by the campaign's
//     place and that row, for every group. With no record it is armed.
//   * trap.spring, trap.disarm and trap.rearm: the GM's. A spring takes the hit points, puts the conditions on, marks the
//     trap sprung and writes the alerts, all of it or none, with one Undo.
//   * Who reads what (hard rule 5) is the database's: the state is the GM's alone; the spring's line and a note on it
//     reach the players of a group that was shown the trap's row; an alert reaches its own player and names no trap.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { harmUndone, harmWords } from './harmLog.ts';
import { readsAs } from './placePlay.ts';
import { conditionSent, type RuleHitCondition } from './ruleHits.ts';

export type TrapState = 'armed' | 'disarmed' | 'sprung';

export interface TrapRef {
  campaignId: string;
  /** The campaign's place the trap is in. */
  placeId: string;
  /** The row of the book's text that the trap's hazard names (`hazards[].row`). */
  rowId: string;
}

/** Someone the trap caught. */
export interface CaughtPerson {
  characterId: string;
  /** A whole number, 0 to 9999. */
  damage: number;
  /** Conditions of the campaign's setting rules, its homebrew's too, each with its own time. */
  conditions?: readonly RuleHitCondition[];
  /** Typed words for this player's alert alone: nothing stays on the character. Up to 10, each up to 200 characters. */
  words?: readonly string[];
}

export interface SpringTrap extends TrapRef {
  /** Each named once; empty: no one is caught, and the trap is sprung all the same. */
  people: readonly CaughtPerson[];
}

/** One change of a trap, as the GM reads it. */
export interface TrapChange {
  id: string;
  placeId: string;
  rowId: string;
  state: TrapState;
  trapName: string;
  /** A spring's; empty for the others. */
  people: { characterId: string; name: string; damage: number; words: string[] }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);
const wordsOf = (value: unknown) => (Array.isArray(value) ? value.filter((w): w is string => typeof w === 'string') : []);

/** A row of trap_changes. Pure. */
export const toTrapChange = (row: Record<string, unknown>): TrapChange => ({
  id: String(row.id),
  placeId: String(row.place_id),
  rowId: String(row.row_id),
  state: row.state as TrapState,
  trapName: String(row.trap_name ?? ''),
  people: recordsOf(row.caught).map((c) => ({ characterId: String(c.actor), name: String(c.name ?? ''), damage: Number(c.damage ?? 0), words: wordsOf(c.words) })),
});

// The states now ---------------------------------------------------------------------------------------------------------

/** Where a trap stands in `TrapStates`. */
const stateKey = (placeId: string, rowId: string) => `${placeId}|${rowId}`;
/** The campaign's traps that are not armed (the GM's Scene, part `trap_states`). Read it with `trapStateOf`. */
export type TrapStates = ReadonlyMap<string, TrapState>;

/** The part `trap_states` of public.scene_for_gm. Pure. */
export const trapStatesOf = (rows: readonly Record<string, unknown>[]): TrapStates =>
  new Map(rows.map((r) => [stateKey(String(r.place_id), String(r.row_id)), r.state as TrapState]));

/** A trap's state now: armed where nothing says otherwise. */
export const trapStateOf = (states: TrapStates, placeId: string, rowId: string): TrapState => states.get(stateKey(placeId, rowId)) ?? 'armed';

// The log's words --------------------------------------------------------------------------------------------------------

/**
 * "The mud pit caught Ash and Wren. Ash lost 4 HP. Wren has On fire." A player reads it once their group was shown the
 * trap's row; the GM's says the typed words too.
 */
const springSentence: LogSentence = (entry, words) => {
  const rowOf = (table: string) => entry.events.find((e) => e.targetTable === table && e.after)?.after;
  const change = rowOf('trap_changes');
  const told = rowOf('trap_spring_lines');
  if (!change && !told) return null;
  const people = change ? toTrapChange(change).people : [];
  const name = words.capital(String((change ?? told)!.trap_name ?? '') || 'a trap');
  const caught = (change ? people.map((p) => p.name) : wordsOf(told!.caught)).sort((a, b) => a.localeCompare(b));
  if (caught.length === 0) return `${name} was sprung. It caught no one.`;
  const typed = people.filter((p) => p.words.length > 0).sort((a, b) => a.name.localeCompare(b.name)).map((p) => `${p.name}'s alert said: ${p.words.map((w) => `“${w}”`).join(', ')}.`);
  return [`${name} caught ${words.listWords(caught)}.`, harmWords(entry, words), ...typed].filter((part) => part !== '').join(' ');
};

/**
 * An Undo of a trap's change, for the three commands: a spring's is known by its line for players. A player who was not
 * shown the trap's row reads whose harm it took back (ruleHits.ts), and no trap.
 */
const trapUndone: LogSentence = (entry, words) => {
  if (!['trap_changes', 'trap_spring_lines'].includes(entry.main.targetTable)) return null;
  const back = entry.main.after?.undone === false;
  if (!entry.events.some((e) => e.targetTable === 'trap_spring_lines')) return words.by(back ? "put a trap's state back" : "undid a change of a trap's state");
  if (back) return words.by('put back what a trap did');
  const whose = harmUndone(entry, words);
  return words.by(whose.length > 0 ? `undid what a trap did to ${words.listWords(whose)}` : 'undid the springing of a trap');
};

/** The lines of Disarm and Re-arm: the GM's alone. */
const changeSentence = (did: string): LogSentence => (entry, words) => {
  const row = entry.events.find((e) => e.targetTable === 'trap_changes')?.after;
  return row?.trap_name ? words.by(`${did}: ${String(row.trap_name)}`) : null;
};

// The commands -----------------------------------------------------------------------------------------------------------

const target = (input: TrapRef) => ({ campaignId: input.campaignId });
const allowed = (user: CurrentUser, at: { campaignId: string }) => isGm(user, at.campaignId);
const wrote = (_input: unknown, change: TrapChange) => ({ table: 'trap_changes' as const, id: change.id });
const answered = ({ data, error }: { data: unknown; error: Parameters<typeof fromError>[0] | null }): CommandResult<TrapChange> =>
  error ? fromError(error) : isRecord(data) ? ok(toTrapChange(data)) : fromError({ code: '42501', message: '' });
const sent = (input: TrapRef) => ({ campaign: input.campaignId, place: input.placeId, book_row: input.rowId });

/** trap.spring: an armed trap springs on these people. A repeat of the request changes nothing and answers the same change. */
export const springTrap = defineCommand({
  name: 'trap.spring',
  describe: springSentence,
  describeUndo: trapUndone,
  // The change, its line for players and the statuses put on are marked undone; the alerts stand while the spring does.
  undo: ['making'],
  target,
  allowed,
  wrote,
  run: async (db, _user, input: SpringTrap): Promise<CommandResult<TrapChange>> => {
    const people = input.people.map(({ characterId, damage, conditions = [], words = [] }) => ({ actor: characterId, damage, conditions: conditions.map(conditionSent), words }));
    return answered(await db.rpc('spring_trap', { ...sent(input), people: people as unknown as Json }));
  },
});

/** trap.disarm: an armed or a sprung trap is made safe. */
export const disarmTrap = defineCommand({
  name: 'trap.disarm',
  describe: changeSentence('disarmed a trap'),
  undo: ['making'],
  target,
  allowed,
  wrote,
  run: async (db, _user, input: TrapRef) => answered(await db.rpc('change_trap', { ...sent(input), to_state: 'disarmed' })),
});

/** trap.rearm: a disarmed or a sprung trap is armed again. */
export const rearmTrap = defineCommand({
  name: 'trap.rearm',
  describe: changeSentence('armed a trap again'),
  undo: ['making'],
  target,
  allowed,
  wrote,
  run: async (db, _user, input: TrapRef) => answered(await db.rpc('change_trap', { ...sent(input), to_state: 'armed' })),
});

export const TRAP_COMMANDS = [springTrap, disarmTrap, rearmTrap] as const;

// The alert --------------------------------------------------------------------------------------------------------------

/** One thing on an alert: a status as its player sees it, or the GM's typed words. */
export type TrapAlertEffect = { name: string; stacks: number; time: { seconds: number; unit: string | null } | null } | { words: string };

/** "You fell for a trap!": what happened to one character, and nothing of the trap. Put away as the notice `trap`, by `id`. */
export interface TrapAlert {
  id: string;
  characterId: string;
  damage: number;
  effects: TrapAlertEffect[];
}

const toEffect = (e: Record<string, unknown>): TrapAlertEffect =>
  typeof e.words === 'string'
    ? { words: e.words }
    : { name: String(e.name ?? ''), stacks: Number(e.stacks ?? 1), time: typeof e.seconds === 'number' ? { seconds: e.seconds, unit: typeof e.unit === 'string' ? e.unit : null } : null };

/** The rows of public.trap_alerts_for_me, the part `trap_alerts` of the players' Scene too. Pure. */
export const trapAlertsOf = (rows: readonly Record<string, unknown>[]): TrapAlert[] =>
  rows.map((row) => ({ id: String(row.alert_id), characterId: String(row.character_id), damage: Number(row.damage ?? 0), effects: recordsOf(row.effects).map(toEffect) }));

/**
 * A player's own alerts, newest first; one of a spring undone is gone. One put away is still here (`loadPlayerMarks` says
 * which are). `asPlayer`: the GM's view as that player (see `readsAs`). Null if they couldn't be read.
 */
export async function loadTrapAlerts(db: Db, campaignId: string, asPlayer?: string): Promise<TrapAlert[] | null> {
  const { data, error } = await db.rpc('trap_alerts_for_me', readsAs(campaignId, asPlayer));
  return error ? null : trapAlertsOf(data);
}
