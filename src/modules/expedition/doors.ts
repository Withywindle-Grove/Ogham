// A door (DT4, #950; docs/specs/dungeon-turn.md, "A door"; frame 82-8 of december/82, approved 2026-12-10): its state
// for the campaign and the setting's four Doors actions. The state is kept by DT-A's `door.setState` (dungeonTurn.ts,
// public.door_states, the GM's alone); with nothing recorded the door is as the pack has it (locked with `locked`,
// else stuck). A lock keeps encounter B's rules (elb-6: "a lock is never only a key"): nothing opens it by itself; the GM
// answers Opens (Force it, Pick the lock), Spike it open, or Move on's "Do they get through?". Either way the door stays
// open for the campaign: Move on asks no more once the door is open or spiked (`doorLetsThrough`, moveOnWays.ts), and
// the pop-up reads Move on's Yes (way_states `open`) as an open door.
import type { Db } from '../../core/supabase.ts';
import type { RouteLock } from '../library/routes.ts';
import { chanceText } from './checks.ts';
import { DOOR_STATES, type DoorState } from './dungeonTurn.ts';
import type { Chance } from './modes.ts';
import type { PlayerAction } from './playerActions.ts';
import { marksNow, type PackRoutes } from './renamedWays.ts';

/** What answers a Doors action: Opens / Stays shut, nothing (the GM's roll told in the story), or the door spiked at once. */
export type DoorAnswers = 'opens' | 'none' | 'spikes';

/** The Doors actions' expected ids (07, "The Doors actions"; DT-B #945), in the pop-up's order, with the app's names. */
export const DOOR_ACTION_IDS = [
  { id: 'listen', name: 'Listen', answers: 'none' },
  { id: 'force', name: 'Force it', answers: 'opens' },
  { id: 'pick-lock', name: 'Pick the lock', answers: 'opens' },
  { id: 'spike', name: 'Spike it open', answers: 'spikes' },
] as const satisfies readonly { id: string; name: string; answers: DoorAnswers }[];

export type DoorActionId = (typeof DOOR_ACTION_IDS)[number]['id'];

/** One of a door's four actions, as the pop-up offers it. */
export interface DoorAction {
  id: DoorActionId;
  /** The pack's name for it; the app's ("Force it") when the setting has no action of that id. */
  name: string;
  /** Its chance as the pack gives it; null: "No roll". */
  chance: Chance | null;
  answers: DoorAnswers;
}

/**
 * The four Doors actions, read from the setting's common player actions by their expected ids (07), in the pop-up's
 * order. One the setting lacks keeps the app's name and no roll, so the pop-up is the same four buttons in any setting.
 */
export function doorActionsOf(actions: readonly PlayerAction[]): DoorAction[] {
  return DOOR_ACTION_IDS.map(({ id, name, answers }) => {
    const found = actions.find((a) => a.id === id);
    return { id, name: found?.name ?? name, chance: found?.chance ?? null, answers };
  });
}

/**
 * The door's state now: what the GM recorded (`door_states`), else open when Move on let a party through its lock
 * (way_states `open`, elb-6), else as the pack has it: locked with a lock, else stuck.
 */
export function doorStateOf(route: { locked?: RouteLock }, recorded: DoorState | null, letThrough: boolean): DoorState {
  if (recorded) return recorded;
  if (letThrough) return 'open';
  return route.locked ? 'locked' : 'stuck';
}

/** Whether the door lets the party through without asking: open, spiked open, or broken. */
export const doorLetsThrough = (state: DoorState) => state === 'open' || state === 'spiked' || state === 'broken';

/** A door's state as the new Scene has it (SB21; #1791). Secret is not one: it is a way the pack hides (`doorTies.ts`). */
export type DoorIs = Exclude<DoorState, 'spiked'>;

/** A door's state now: what is recorded (an old `spiked` was spiked open: it is open), else open when Move on let a party
 *  through its lock, else as the pack has it: locked, stuck, or open where it says nothing (pts-19). `route`: none for a
 *  door that no way of the pack names. The database's `private.door_now` says the same. */
export function doorIs(route: { locked?: RouteLock; stuck?: boolean } | null, recorded: DoorState | null, letThrough: boolean): DoorIs {
  if (recorded) return recorded === 'spiked' ? 'open' : recorded;
  if (letThrough) return 'open';
  return route?.locked ? 'locked' : route?.stuck ? 'stuck' : 'open';
}

/** Whether the marker and the light pass a door, and what players see of it: open, or shut (pts-24). */
export const doorStandsOpen = (state: DoorIs) => state === 'open' || state === 'broken';

/** One change the GM may make to a door, and the state it gives. */
export interface DoorChange {
  id: 'lock' | 'stick' | 'block' | 'force' | 'unlock' | 'break' | 'unblock';
  to: DoorIs;
}

/** What each state may change to (SB21's table), in its order; `public.set_door_state` refuses any other. */
const CHANGES: Record<Exclude<DoorIs, 'blocked'>, readonly DoorChange[]> = {
  open: [{ id: 'lock', to: 'locked' }, { id: 'stick', to: 'stuck' }, { id: 'block', to: 'blocked' }],
  stuck: [{ id: 'force', to: 'broken' }, { id: 'block', to: 'blocked' }],
  locked: [{ id: 'unlock', to: 'open' }, { id: 'break', to: 'broken' }, { id: 'block', to: 'blocked' }],
  broken: [{ id: 'block', to: 'blocked' }],
};

/** The changes a door offers now. `under`: the state under its block, which Unblock gives back. A door with no lock in the
 *  pack has no Lock; whether someone carries the key is asked at the tap (pts-17). */
export function doorChanges(state: DoorIs, { hasLock, under }: { hasLock: boolean; under: DoorState | null }): DoorChange[] {
  if (state === 'blocked') return [{ id: 'unblock', to: doorIs(null, under, false) }];
  return CHANGES[state].filter((c) => c.id !== 'lock' || hasLock);
}

const isDoorState = (value: unknown): value is DoorState => typeof value === 'string' && (DOOR_STATES as readonly string[]).includes(value);

/**
 * The doors of `packId` whose state the GM recorded in the campaign, by the route's pack id; rows not undone; `routes`:
 * the pack's, for its renames (`marksNow`). The GM's read (row-level security: a player reads none). Null when it can't be read.
 */
export async function loadDoorStates(db: Db, campaignId: string, packId: string, routes: Promise<PackRoutes | null>): Promise<Map<string, DoorState> | null> {
  const [{ data, error }, known] = await Promise.all([
    db.from('door_states').select('route_entry_id, state, updated_at').eq('campaign_id', campaignId).eq('pack_id', packId).eq('undone', false),
    routes,
  ]);
  if (error || !known) return null;
  return doorStatesOf(data ?? [], known);
}

/** One pack's door states from their rows (`loadDoorStates`' turn), by the routes' ids now. Pure. */
export function doorStatesOf(rows: readonly Record<string, unknown>[], routes: PackRoutes): Map<string, DoorState> {
  const out = new Map<string, DoorState>();
  const marks = marksNow(rows, routes, (a, b) => String(a.route_entry_id).localeCompare(String(b.route_entry_id)));
  for (const [id, row] of marks) if (isDoorState(row.state)) out.set(id, row.state);
  return out;
}

const TITLES: Record<DoorState, string> = { stuck: 'A stuck door', locked: 'A locked door', open: 'An open door', spiked: 'A door spiked open', blocked: 'A blocked door', broken: 'A broken door' };
const VERBS: Record<DoorActionId, string> = { listen: 'Hears', force: 'Opens', 'pick-lock': 'Opens', spike: 'Holds' };

/** The door pop-up's words (frame 82-8). The door's and places' names are the pack's; the rest the app's. */
export const DOOR_WORDS = {
  /** The title by the state (82-8: "A stuck door"). */
  title: (state: DoorState) => TITLES[state],
  /** The counter over it (82-8: "Door between the landing and 3. Chapel"); the far place alone when the near has no name. */
  between: (here: string | null, there: string) => (here ? `Door between ${here} and ${there}` : `Door to ${there}`),
  /** The question over the characters (82-8: "Force it: who?"). */
  who: (action: string) => `${action}: who?`,
  /** The chance line, read with its die glyph (82-8: "Opens on 1–2 on d8"); none: "No roll". */
  chance: (action: DoorActionId, chance: Chance | null) => (chance ? `${VERBS[action]} on ${chanceText(chance)}` : 'No roll'),
  /** The answers (82-8). */
  opens: 'Opens',
  staysShut: 'Stays shut',
  /** The toasts, past tense with Undo: "Orrin opened the door to 3. Chapel." */
  opened: (who: string | null, door: string) => `${who ?? 'The party'} opened ${door}.`,
  spiked: (who: string | null, door: string) => `${who ?? 'The party'} spiked ${door} open.`,
};
