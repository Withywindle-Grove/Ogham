// Move on (December step 4, piece c; docs/plans/dec-4-point-travel.md; ruled 2026-11-11, pt-f2 and pt-f3;
// supabase/migrations/20261111150000_dec_4c_move_between_places.sql): the party goes to a linked place and the clock
// moves on by the way's turns, in ONE request: one log line (place.moveOn, Simple) and one Undo, which puts back the
// place, the clock, the lights and whatever the clock's move ended or used up. The clock's side of it is Advance
// by…'s own (lights burn down, status timers end, the open rest flows' answers apply when sent). The GM only; the
// party's own group (no split party in this cut). The app sends what the GM picked (the place, the way's `by` and
// `name`, its turns); the database reads no route, but a lock's (EB8: the route a Yes leaves open must have one). No
// screen here: the Move on sheet (piece b) calls this; Open the way (EB8) is here too.
import { defineCommand, failed, fromError, isGm, ok, type CommandResult, type CurrentUser, type RunMeta } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { closeWaitingAsks } from './moveOnAsks.ts';
import { toClock, type Clock } from './play.ts';
import { resetInStep } from './townPlay.ts';
import { moveOnSentence, openWaySentence } from './placeLog.ts';

/** The way of moving the GM picked on a link (07 `routes`, `travel`): its short id and its words. */
export interface WayTaken {
  by: string;
  name: string;
}

/** What the GM picked on the Move on sheet. */
export interface MoveOnInput {
  campaignId: string;
  /** The campaign's place the link leads to (made first with place.fromPack when the campaign doesn't have it yet). */
  placeId: string;
  /** How many turns the way takes, and the same in this campaign's seconds (as Advance time sends them). */
  turns: number;
  seconds: number;
  /** The copy of the clock this device has: a move from an older one is refused, and nothing moves. */
  clock: Clock;
  /** Null: a link with one amount and no named way. */
  way?: WayTaken | null;
  /** As Advance time: the open rest flows' answers to apply with the move. */
  rest?: Json | null;
  /** As the clock's commands (CS2, #1070): the move reaches the morning with a town switch on; both turn off with it. */
  resetTown?: boolean;
  /**
   * A crossing into an Area played another way (EB7, elb-2 C): the method's id, changed in the same request after the
   * clock has moved, so the move's one Undo puts the method back too. The app decides the crossing; only the id is sent.
   */
  method?: string | null;
  /**
   * A locked way the GM let them through (EB8, elb-6 A): the route's pack id, recorded open for the campaign in the same
   * request, so the move's one Undo locks it again; `label` is the lock's name for the line ("the strongroom door").
   */
  opens?: { route: string; label: string | null } | null;
  /**
   * The caller's ask the GM moved by (sl-1, SC1): answered Yes in the same request; every other waiting ask of the
   * party is answered No by the move either way (closeWaitingAsks).
   */
  ask?: string | null;
}

/** Move on's answer: the new visit's row id, how many pieces came back shown (0: a first visit), and the clock. */
export interface MovedOn {
  id: string;
  backShown: number;
  clock: Clock;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/**
 * A move that reaches the morning with a town switch on (CS2, ap5-2; #1070): the reset joins the move's request once
 * the clock has moved, so the move's one Undo puts the switches back too. A refused move resets nothing.
 */
async function withTownReset(db: Db, input: MoveOnInput, meta: RunMeta | undefined, move: () => Promise<CommandResult<MovedOn>>): Promise<CommandResult<MovedOn>> {
  const moved = await move();
  if (!moved.ok || !input.resetTown) return moved;
  // The clock has moved: a failure of the reset is "may have changed", as `advance`'s camps (review of #1101).
  meta?.landed?.();
  const error = await resetInStep(db, input.campaignId, meta);
  return error ? fromError(error) : moved;
}

/**
 * Move on (place.moveOn): the party goes to the place and the clock moves on by the way's turns, as one logged step
 * with one Undo. A place visited before starts with what was shown at the end of its last visit, in the same step.
 */
export const moveOn = defineCommand({
  name: 'place.moveOn',
  describe: moveOnSentence,
  // Undo marks the visit, the move's record and the shows a return visit brings back undone, and puts back the lights the move's clock burnt out (December step 4); the database lists it in public.undoable_makings and public.undoable_deletions.
  undo: ['making', 'deletion'],
  log: 'simple',
  target: (input: MoveOnInput) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  // The group's new visit (FX3-15, #938), as Where now?'s.
  wrote: (_input, moved: MovedOn) => (moved.id ? { table: 'group_places', id: moved.id } : null),
  run: (db, _user, input, meta) => withTownReset(db, input, meta, async (): Promise<CommandResult<MovedOn>> => {
    if (!Number.isInteger(input.turns) || input.turns < 1 || !Number.isInteger(input.seconds) || input.seconds < 1) {
      return failed('A move takes a whole number of turns, 1 or more.');
    }
    const by = input.way?.by.trim() ?? '';
    const name = input.way?.name.trim() ?? '';
    const { data, error } = await db.rpc('move_between_places', {
      campaign: input.campaignId,
      place: input.placeId,
      turns: input.turns,
      by_seconds: input.seconds,
      seen_version: input.clock.version,
      ...(by ? { way_by: by } : {}),
      ...(name ? { way_name: name } : {}),
      ...(input.rest ? { rest: input.rest } : {}),
      ...(input.method?.trim() ? { mode_id: input.method.trim() } : {}),
      ...(input.opens?.route.trim() ? { open_route: input.opens.route.trim(), ...(input.opens.label?.trim() ? { open_label: input.opens.label.trim() } : {}) } : {}),
    });
    if (error) return fromError(error);
    const made = isRecord(data) ? data : null;
    const visit = made && isRecord(made.visit) ? made.visit : null;
    const clock = made && isRecord(made.clock) ? made.clock : null;
    if (!visit || !clock) return fromError({ code: '42501', message: '' });
    // The party's waiting asks close with the move (sl-1, SC1): in this request, so the move's Undo reopens them. The
    // party's own group: Move on moves no other (no split party in this cut). The move has landed: a failure here is
    // "may have changed", as the town reset's (RunMeta.landed).
    meta?.landed?.();
    const closing = await closeWaitingAsks(db, input.campaignId, 1, input.ask ?? null);
    if (closing) return failed(`The party moved, but the caller's ask to move on couldn't be closed: ${closing.message}`);
    return ok({ id: String(visit.id ?? ''), backShown: typeof made!.back_shown === 'number' ? made!.back_shown : 0, clock: toClock(clock) });
  }),
});

/** What the GM opens with "Open the way" (EB8, elb-7 A): a way of an adventure pack that waits for an event. */
export interface OpenWayInput {
  campaignId: string;
  /** The adventure pack the route is in, and the route's own id in it. */
  packId: string;
  route: string;
  /** Where the way leads, as the GM's row names it ("5. The Reed Gate"), for the line. */
  label: string;
}

/**
 * Open the way (way.open; elb-7 A): a way with `onlyAfter` opens for the campaign, the players' ways on gain it, and
 * Undo closes it again. The GM's alone; the database checks the route waits to be opened.
 */
export const openWay = defineCommand({
  name: 'way.open',
  describe: openWaySentence,
  // Undo marks the way's state row undone, and the way closes again (EB8, elb-7 A); the database lists it in public.undoable_makings. A lock's Yes makes its row inside place.moveOn.
  undo: ['making'],
  log: 'simple',
  target: (input: OpenWayInput) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, opened: { id: string }) => ({ table: 'way_states', id: opened.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const label = input.label.trim();
    const { data, error } = await db.rpc('open_way', { campaign: input.campaignId, pack: input.packId, route: input.route, ...(label ? { label } : {}) });
    if (error) return fromError(error);
    const made = isRecord(data) ? data : null;
    if (!made || typeof made.id !== 'string') return fromError({ code: '42501', message: '' });
    return ok({ id: made.id });
  },
});

/** Registered by the expedition module (index.ts), beside PLACE_COMMANDS. */
export const PLACE_MOVE_COMMANDS = [moveOn, openWay] as const;
