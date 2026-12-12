// The players' Player Actions, data and logic (DT-D, #947; docs/specs/dungeon-turn.md, DT2; sb-1, sb-2; frames 82-3,
// 82-13 C). Pure, but for the one read of turn_actions at the end. No screen here: the players' sheet "What do you do?",
// its button in the turn tile and its toast are the ticket's screen half, which calls these.
//   * turnChoices: the sheet's actions, in order: the setting's common player actions, the place's own activities and
//     its Area's (as given, SC4's reader), then Talk and plan, then Something else… (the player's words).
//   * liveTurnLines: the turn's live lines (closed is null and not undone), from the rows as the table holds them.
//   * lineFor / turnButton: a character's line for its own group's turn; the button glows until it has one (sb-1).
//   * partyThisTurn: "The party this turn", the other characters of the player's group, each line or "Choosing…", with
//     no chance (sb-2; 82-3).
//   * readTurnActions: the campaign's live lines, a read the campaign store can hold (tick 0: every tick reads it again;
//     each turn_actions change ticks the campaign, perf_723).
// The commands that write the lines are DT-A's (dungeonTurn.ts: turnAction.set, turnAction.clear).
import type { Db } from '../../core/supabase.ts';
import { chanceText } from './checks.ts';
import { OTHER_ACTION, TALK_ACTION } from './dungeonTurn.ts';
import type { Chance } from './modes.ts';
import type { PlayerAction } from './playerActions.ts';

/** Where a choice comes from: the setting's actions, the place's (or its Area's) own, or the app's last two. */
export type TurnChoiceKind = 'setting' | 'place' | 'talk' | 'other';

/** One button of the sheet. */
export interface TurnChoice {
  /** The id the line stores (`turnAction.set`'s actionId). */
  id: string;
  /** The button's words ("Something else…"). */
  label: string;
  /** The name the line stores and the GM's line shows ("Something else", without the dots). */
  name: string;
  kind: TurnChoiceKind;
  /** The pack's chance, for the GM's line; null: "no roll". The players' screens draw none (sb-2). */
  chance: Chance | null;
  /** Something else… alone: Ready needs the player's words. */
  needsWords: boolean;
}

export const TALK_NAME = 'Talk and plan';
export const OTHER_NAME = 'Something else';
export const OTHER_LABEL = 'Something else…';
/** A character with no line this turn. */
export const CHOOSING = 'Choosing…';
/** The turn tile's button before the player is ready (82-13 C). */
export const WHAT_DO_YOU_DO = 'What do you do?';

/**
 * The sheet's actions (82-3): `setting` in the pack's order (readPlayerActions), then `placeActivities` as given (the
 * place's own, then its Area's: SC4's reader), then Talk and plan and Something else…. One id is one button: a place
 * activity whose id is already taken (a setting action's, `talk`, `other`, or an earlier one) is left out.
 */
export function turnChoices(setting: readonly PlayerAction[], placeActivities: readonly PlayerAction[]): TurnChoice[] {
  const taken = new Set<string>([TALK_ACTION, OTHER_ACTION]);
  const choices: TurnChoice[] = [];
  const add = (action: PlayerAction, kind: 'setting' | 'place') => {
    if (taken.has(action.id)) return;
    taken.add(action.id);
    choices.push({ id: action.id, label: action.name, name: action.name, kind, chance: action.chance ?? null, needsWords: false });
  };
  for (const action of setting) add(action, 'setting');
  for (const action of placeActivities) add(action, 'place');
  return [
    ...choices,
    { id: TALK_ACTION, label: TALK_NAME, name: TALK_NAME, kind: 'talk', chance: null, needsWords: false },
    { id: OTHER_ACTION, label: OTHER_LABEL, name: OTHER_NAME, kind: 'other', chance: null, needsWords: true },
  ];
}

/** A live line of the turn: a character's action, for the group it acts for. */
export interface TurnLine {
  id: string;
  actorId: string;
  /** The group whose turn it is (a split party: the character's own group). */
  group: number;
  /** The clock when chosen. */
  clockSeconds: number;
  /** The party's place then; null when the group had none. */
  placeId: string | null;
  actionId: string;
  actionName: string;
  /** Something else…'s words, else null. */
  words: string | null;
  /** Who set it: the player, or the GM ("Set for"). */
  setBy: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** The live lines (closed is null and not undone), in the order given; a row the app can't read is left out. */
export function liveTurnLines(rows: readonly unknown[]): TurnLine[] {
  return rows.flatMap((row): TurnLine[] => {
    if (!isRecord(row) || row.closed != null || row.undone === true) return [];
    const id = text(row.id);
    const actorId = text(row.actor_id);
    const actionId = text(row.action_id);
    const actionName = text(row.action_name);
    const group = row.group_number;
    if (!id || !actorId || !actionId || !actionName || typeof group !== 'number' || !Number.isInteger(group)) return [];
    const seconds = Number(row.clock_seconds);
    return [{ id, actorId, group, clockSeconds: Number.isFinite(seconds) ? seconds : 0, placeId: text(row.place_id), actionId, actionName, words: text(row.words), setBy: text(row.created_by) }];
  });
}

/** A character as the turn reads it: its id, name and the group it is in now. */
export interface TurnCharacter {
  id: string;
  name: string;
  group: number;
}

/** The character's live line for its own group's turn; null while it is choosing. */
export function lineFor(lines: readonly TurnLine[], character: TurnCharacter): TurnLine | null {
  return lines.find((l) => l.actorId === character.id && l.group === character.group) ?? null;
}

/** The turn tile's button (sb-1; 82-13 C): it glows until the character is ready; then "<action>, ready" (a comma for the drawn middle dot, words rule 11). */
export function turnButton(lines: readonly TurnLine[], character: TurnCharacter): { ready: boolean; glows: boolean; label: string } {
  const line = lineFor(lines, character);
  return line ? { ready: true, glows: false, label: `${line.actionName}, ready` } : { ready: false, glows: true, label: WHAT_DO_YOU_DO };
}

/** A row of "The party this turn": no chance (sb-2). */
export interface PartyTurnRow {
  actorId: string;
  name: string;
  ready: boolean;
  /** "Search, 1. Gate hall", "Search" where the place has no name here, or "Choosing…". */
  line: string;
}

/**
 * "The party this turn" (82-3): the other characters of `me`'s group, in the order given, each its action and the
 * party's place (a comma for the drawn middle dot, words rule 11), or "Choosing…". `placeName` gives a place's name as the player's device knows it; null leaves the
 * action alone, never an id.
 */
export function partyThisTurn(lines: readonly TurnLine[], characters: readonly TurnCharacter[], me: string, placeName: (placeId: string) => string | null): PartyTurnRow[] {
  const mine = characters.find((c) => c.id === me);
  if (!mine) return [];
  return characters
    .filter((c) => c.id !== me && c.group === mine.group)
    .map((c) => {
      const line = lineFor(lines, c);
      if (!line) return { actorId: c.id, name: c.name, ready: false, line: CHOOSING };
      const place = line.placeId ? placeName(line.placeId) : null;
      return { actorId: c.id, name: c.name, ready: true, line: place ? `${line.actionName}, ${place}` : line.actionName };
    });
}

/** A row of the GM's sheet (82-11): the line and the chance as the GM rolls it; null while the character is choosing. */
export interface GmTurnRow {
  actorId: string;
  name: string;
  ready: boolean;
  /** "Search, 1. Gate hall", "Something else: “…”, 1. Gate hall", or "Choosing…". */
  line: string;
  /** "1–2 on d8" (die glyphs drawn by DiceWords), "no roll", or null while choosing. */
  chance: string | null;
}

/** The words of the GM's tile and sheet that are not a line's own. */
export const NO_ROLL = 'no roll';
export const EVERYONE_READY = 'Everyone is ready';

/**
 * The GM's sheet (82-11): each character of `group`, in the order given, its action (Something else with the player's
 * words), the party's place (left out where the GM's device has no name for it, never an id) and its chance from
 * `choices` ("no roll" where the pack gives none, or the action is no longer among them); "Choosing…" without a line.
 */
export function gmTurnRows(lines: readonly TurnLine[], characters: readonly TurnCharacter[], group: number, choices: readonly TurnChoice[], placeName: (placeId: string) => string | null): GmTurnRow[] {
  return characters
    .filter((c) => c.group === group)
    .map((c) => {
      const line = lineFor(lines, c);
      if (!line) return { actorId: c.id, name: c.name, ready: false, line: CHOOSING, chance: null };
      const what = line.words ? `${line.actionName}: “${line.words}”` : line.actionName;
      const place = line.placeId ? placeName(line.placeId) : null;
      const chance = choices.find((ch) => ch.id === line.actionId)?.chance ?? null;
      return { actorId: c.id, name: c.name, ready: true, line: place ? `${what}, ${place}` : what, chance: chance && chance.on.length > 0 ? chanceText(chance) : NO_ROLL };
    });
}

/** How many of the group's characters are ready, of how many, and who is still choosing (in the order given). */
export interface TurnReadiness {
  ready: number;
  total: number;
  choosing: string[];
}

export function turnReadiness(lines: readonly TurnLine[], characters: readonly TurnCharacter[], group: number): TurnReadiness {
  const mine = characters.filter((c) => c.group === group);
  const choosing = mine.filter((c) => !lineFor(lines, c)).map((c) => c.name);
  return { ready: mine.length - choosing.length, total: mine.length, choosing };
}

/** The sheet's title and the tile's button (82-1, 82-11): "3 of 4 ready", or "Everyone is ready" once all are. */
export function readyTitle(count: TurnReadiness): string {
  return count.total > 0 && count.ready === count.total ? EVERYONE_READY : `${count.ready} of ${count.total} ready`;
}

/** Under the tile's button (82-1): "Orrin is choosing.", two by name, more as "<a>, <b> and 2 more"; null when none. */
export function choosingLine(names: readonly string[]): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} is choosing.`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are choosing.`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more are choosing.`;
}

/**
 * The campaign's live lines, under the reader's own rights (every member reads every line, sb-2). A store read: one
 * request with no tick, so its answer counts as tick 0 and every tick reads it again (as readGmClock). Null: no answer.
 */
export async function readTurnActions(db: Db, campaignId: string): Promise<{ value: TurnLine[]; tick: number } | null> {
  const { data, error } = await db
    .from('turn_actions')
    .select('id, actor_id, group_number, clock_seconds, place_id, action_id, action_name, words, closed, undone, created_by')
    .eq('campaign_id', campaignId)
    .is('closed', null)
    .eq('undone', false)
    .order('created_at', { ascending: true });
  if (error) return null;
  return { value: liveTurnLines(data ?? []), tick: 0 };
}
