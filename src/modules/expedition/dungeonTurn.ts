// The dungeon turn's commands (DT-A, #944; docs/specs/dungeon-turn.md, DT1 to DT4;
// supabase/migrations/20261211130000_dt_a_944_dungeon_turn.sql). No screen here: the players' sheet (DT-D), the GM's
// tile and sheet (DT-E), the Familiar ground switch (DT-C), Hidden here (DT-F) and the door's pop-up on the map (#1793) call them.
//   * turnAction.set / turnAction.clear: a character's Player Action for the turn. Its player, or the GM for any
//     character ("Set for <name>"). One live line a character; a new choice closes the old one. The clock moving on
//     (Next turn) closes every live line in the same request, in the database.
//   * turn.setFamiliar: the GM's Familiar ground switch for a group's turn.
//   * way.reveal: the GM shows a `hidden` route to the players for the campaign, or hides it again.
//   * door.setState: the GM sets a door's state (open, stuck, locked, blocked, broken; `spiked` is an old spiked open).
// Each is logged (Simple) with Undo; nothing is erased (hard rule 4).
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { isOwner, type CharacterRef } from '../characters/commands.ts';
import { asJson, type GroupDoors } from './dungeonMaps.ts';
import { clearTurnActionSentence, familiarSentence, turnActionSentence } from './clockLog.ts';
import { doorSentence, revealWaySentence } from './placeLog.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/** The row a command made or changed, from the function's answer; a refusal when it gave none. */
function rowId(data: unknown): CommandResult<{ id: string }> {
  return isRecord(data) && typeof data.id === 'string' ? ok({ id: data.id }) : fromError({ code: '42501', message: '' });
}

/** The action ids the app itself gives (the sheet's last two rows, DT2): Talk and plan, and Something else… */
export const TALK_ACTION = 'talk';
export const OTHER_ACTION = 'other';

/** A character's choice for the turn (the players' sheet, or the GM's Set for). */
export interface TurnActionInput {
  character: CharacterRef;
  /** A common player action's id, a place's activity's, `talk`, or `other`. */
  actionId: string;
  /** The name the line shows ("Search", "Ring the drowned bell"). */
  actionName: string;
  /** The player's words: needed for `other` (Something else…), optional otherwise. */
  words?: string | null;
}

/** The character's player, or the campaign's GM (for any character). */
const playsOrGm = (user: CurrentUser, character: CharacterRef) => isGm(user, character.campaignId) || isOwner(user, character);

/**
 * turnAction.set: the character's action for this turn. The database finds the group it acts for, the group's place
 * and the clock; a new choice closes the live line and makes a new one (one Undo puts the old one back).
 */
export const setTurnAction = defineCommand({
  name: 'turnAction.set',
  describe: turnActionSentence,
  // Undo marks the Player Action it made undone (DT-A, #944); the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'simple',
  target: (input: TurnActionInput) => input.character,
  allowed: playsOrGm,
  wrote: (_input, made: { id: string }) => ({ table: 'turn_actions', id: made.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const words = input.words?.trim();
    const { data, error } = await db.rpc('set_turn_action', {
      actor: input.character.id,
      action_id: input.actionId.trim(),
      action_name: input.actionName.trim(),
      ...(words ? { words } : {}),
    });
    return error ? fromError(error) : rowId(data);
  },
});

/** turnAction.clear: the character's live line closes (the Ready toast's Undo, or the GM's). */
export const clearTurnAction = defineCommand({
  name: 'turnAction.clear',
  describe: clearTurnActionSentence,
  log: 'simple',
  target: (input: { character: CharacterRef }) => input.character,
  allowed: playsOrGm,
  wrote: (_input, cleared: { id: string }) => ({ table: 'turn_actions', id: cleared.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('clear_turn_action', { actor: input.character.id });
    return error ? fromError(error) : rowId(data);
  },
});

/** turn.setFamiliar: the GM's Familiar ground switch for a group's turn (DT1); the clock moving on clears it. */
export const setTurnFamiliar = defineCommand({
  name: 'turn.setFamiliar',
  describe: familiarSentence,
  // Undo marks the turn's familiar mark undone; a later change to the row is put back (DT-A, #944); the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'simple',
  target: (input: { campaignId: string; group: number; familiar: boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, row: { id: string }) => ({ table: 'turn_states', id: row.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('set_turn_familiar', { campaign: input.campaignId, party_group: input.group, familiar: input.familiar });
    return error ? fromError(error) : rowId(data);
  },
});

/** A `hidden` route of an adventure pack the GM shows to the players (Hidden here's eye, DT3), or hides again. */
export interface RevealWayInput {
  campaignId: string;
  packId: string;
  /** The route's own id in the pack. */
  route: string;
  /** Where the way leads, as the GM's row names it ("11. The Bolt Hole"), for the line. */
  label: string;
  /** True shows it; false hides it again. */
  shown: boolean;
  /** What each group has in sight now that the way is shown (`doorsInSight`; M11, #1791): its door may be there. */
  sights?: readonly GroupDoors[];
}

/** way.reveal: the GM's alone. The players' ways on gain the route while it is shown, never before (hard rule 5). */
export const revealWay = defineCommand({
  name: 'way.reveal',
  describe: revealWaySentence,
  // A hidden way's reveal makes a row (DT-A, #944); Undo marks it undone; a later change to the same row is put back; the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'simple',
  target: (input: RevealWayInput) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, row: { id: string }) => ({ table: 'way_reveals', id: row.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const label = input.label.trim();
    const { data, error } = await db.rpc('reveal_way', { campaign: input.campaignId, pack: input.packId, route: input.route, shown: input.shown, ...(label ? { label } : {}), ...sightsOf(input) });
    return error ? fromError(error) : rowId(data);
  },
});

/** A door's state for the campaign (DT4; `blocked` and `broken` from M11, #1791; `spiked` is an old spiked open). With none
 *  recorded it is as the pack has it (`doorIs`). */
export const DOOR_STATES = ['stuck', 'locked', 'open', 'spiked', 'blocked', 'broken'] as const;
export type DoorState = (typeof DOOR_STATES)[number];

export interface DoorStateInput {
  campaignId: string;
  packId: string;
  /** The route's own id in the pack: a route of `type` "door" or "secret". Empty for a door of the map file that no way
   *  of the pack names (`wayOfDoor`), which `at` names. */
  route: string;
  /** Such a door, by its number in its grid's doors. */
  at?: { gridId: string; door: number };
  state: DoorState;
  /** The state the pop-up showed (`doorIs`): the database refuses the change when the door has another by now, or when
   *  its state does not offer it (`doorChanges`). */
  seen?: DoorState;
  /** What each group has in sight once the door has changed (`doorsInSight`): each sees the change only where it looks. */
  sights?: readonly GroupDoors[];
  /** The door's name for the line ("The strongroom door"). */
  label: string;
}

const sightsOf = ({ sights }: { sights?: readonly GroupDoors[] }) => (sights ? { sights: asJson(sights) } : {});

/** The database's refusal of a door that is no longer as the GM saw it. */
export const DOOR_CHANGED_WORDS = 'That door has changed since. Tap it again.';

/** door.setState: the GM's alone (the door's pop-up on the GM's map). */
export const setDoorState = defineCommand({
  name: 'door.setState',
  describe: doorSentence,
  // A door's first change makes a row (DT-A, #944); Undo marks it undone; a later change to the same row is put back; the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'simple',
  target: (input: DoorStateInput) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, row: { id: string }) => ({ table: 'door_states', id: row.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const label = input.label.trim();
    const { data, error } = await db.rpc('set_door_state', {
      campaign: input.campaignId,
      pack: input.packId,
      route: input.route,
      state: input.state,
      ...(label ? { label } : {}),
      ...(input.seen ? { seen: input.seen } : {}),
      ...(input.at ? { grid: input.at.gridId, door: input.at.door } : {}),
      ...sightsOf(input),
    });
    return error ? fromError(error) : rowId(data);
  },
});

/** Registered by the expedition module (index.ts). */
export const DUNGEON_TURN_COMMANDS = [setTurnAction, clearTurnAction, setTurnFamiliar, revealWay, setDoorState] as const;
