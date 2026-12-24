// A door's state in the campaign, and what the GM may do to it (SB21 of docs/specs/scene-build.md; pts-16 to pts-19; #1791,
// #1793). The state is kept by `door.setState` (dungeonTurn.ts, public.door_states, the GM's alone); with nothing recorded
// the door is as the pack has it. A lock keeps encounter B's rules (elb-6: "a lock is never only a key"): nothing opens it
// by itself. The GM opens it on the map (useGmDoor.tsx) or answers Move on's "Do they get through?" (way_states `open`),
// and either way it stays open for the campaign: Move on asks no more (`doorLetsThrough`, moveOnWays.ts).
import type { Db } from '../../core/supabase.ts';
import type { RouteLock } from '../library/routes.ts';
import { DOOR_STATES, type DoorState } from './dungeonTurn.ts';
import { marksNow, type PackRoutes } from './renamedWays.ts';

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
