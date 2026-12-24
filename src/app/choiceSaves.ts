// The one place that knows what a character chose for the next rest while the app is open (#1991): Prepare, the pop-ups to
// memorise and to pray, Same as today and their toasts' Undo read the choice here (`usePlayNow`) and save it here (`saveChoice`).
//   It holds what the last save answered, the save on its way, and at most one waiting behind it. Each save is the whole
// list with no version, so two on their way at once could land in the wrong order and keep the older choice; a
// newer one holds the waiting one's picks, so it takes its place.
//   A row of the character's play is trusted over a save made here only when it was asked for after that save was
// answered (`READ_SENT`): one asked for before may not show it, however late it comes.
import { useEffect, useSyncExternalStore } from 'react';
import { campaignStore, type CampaignStore } from '../core/campaignStore.ts';
import { NO_ANSWER, TAP_LIMIT } from '../core/commandQueue.ts';
import { failed, type CommandResult } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { firstSpellsOpen, type SavedChoice } from '../modules/characters/magicState.ts';
import { nextPlayEvent, READ_SENT } from '../modules/characters/playRead.ts';
import { loadCharacterPlay, type CharacterPlay, type PreparedSpell } from '../modules/characters/playState.ts';

export type Choice = PreparedSpell[] | null;
/** Whose choice it is, and who saves it. */
export interface ChoiceOf {
  db: Db;
  userId: string;
  campaignId: string;
  characterId: string;
}

type Send = (signal: AbortSignal) => Promise<CommandResult<SavedChoice>>;
export interface SaveEnd {
  result: CommandResult<SavedChoice>;
  /** The choice to put back at Undo: what was saved when this one was sent. */
  before: Choice;
  /**
   * Nothing to say of it: its own screen's newer save took its place, it was refused with a newer one behind it that holds
   * its picks, or the person signed out. One the server never answered is always told of, or steady taps on a dead line
   * would hear nothing.
   */
  quiet: boolean;
}
interface Save {
  chosen: Choice;
  send: Send;
  /** Whoever waits for its end; `replaced`: their own save gave way to this one. */
  told: { tell: (end: SaveEnd) => void; replaced: boolean }[];
}

/** A part of the row as a save left it, answered at `at`; a row asked for after that is newer. */
interface Left<T> {
  value: T;
  at: number;
}
interface Ledger {
  /** The newest row a screen has shown or saved from, for what a save sent later goes back to. */
  row: CharacterPlay | null;
  chosen: Left<Choice> | null;
  /** Today's spells, which only a save made while the first spells are open changes (fsr-1). */
  prepared: Left<PreparedSpell[]> | null;
  sending: Save | null;
  waiting: Save | null;
  /** Counts the changes, for the screens that show it. */
  version: number;
  listeners: Set<() => void>;
  subscribe: (listener: () => void) => () => void;
}

/** By the person's store of the campaign, which sign-out throws away (clearCampaignStores), and these with it. */
const kept = new WeakMap<CampaignStore, Map<string, Ledger>>();
const storeOf = ({ db, userId, campaignId }: ChoiceOf) => campaignStore(db, userId, campaignId);
function ledgerOf(of: ChoiceOf): Ledger {
  const byCharacter = kept.get(storeOf(of)) ?? new Map<string, Ledger>();
  kept.set(storeOf(of), byCharacter);
  const found = byCharacter.get(of.characterId);
  if (found) return found;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const ledger: Ledger = { row: null, chosen: null, prepared: null, sending: null, waiting: null, version: 0, listeners, subscribe };
  byCharacter.set(of.characterId, ledger);
  return ledger;
}
function changed(ledger: Ledger) {
  ledger.version += 1;
  for (const listener of [...ledger.listeners]) listener();
}

const sentAt = (row: CharacterPlay) => row[READ_SENT] ?? 0;
function noteRow(ledger: Ledger, row: CharacterPlay) {
  if (!ledger.row || sentAt(row) >= sentAt(ledger.row)) ledger.row = row;
}
/** The row with what a save answered since it was asked for; the row itself when there is nothing newer. */
function asSaved({ prepared, chosen }: Ledger, row: CharacterPlay): CharacterPlay {
  const newer = <T>(left: Left<T> | null): left is Left<T> => left !== null && sentAt(row) < left.at;
  if (!newer(prepared) && !newer(chosen)) return row;
  return { ...row, prepared: newer(prepared) ? prepared.value : row.prepared, chosen: newer(chosen) ? chosen.value : row.chosen };
}

/**
 * The character's play with the choice as it stands now in place of the row's. `onItsWay` false: only what is known to be
 * saved (the Magic tab casts from it).
 */
export function playNow(of: ChoiceOf, row: CharacterPlay, onItsWay = true): CharacterPlay {
  const ledger = ledgerOf(of);
  const saved = asSaved(ledger, row);
  const last = onItsWay ? (ledger.waiting ?? ledger.sending) : null;
  if (!last) return saved;
  return last.chosen !== null && firstSpellsOpen(saved) ? { ...saved, prepared: last.chosen, chosen: null } : { ...saved, chosen: last.chosen };
}

/** `playNow`, drawn again as saves are made and answered. */
export function usePlayNow(of: ChoiceOf, row: CharacterPlay, onItsWay = true): CharacterPlay {
  const ledger = ledgerOf(of);
  useSyncExternalStore(ledger.subscribe, () => ledger.version);
  useEffect(() => noteRow(ledger, row), [ledger, row]);
  return playNow(of, row, onItsWay);
}

/**
 * After a refused save: has the screen read its row again (another device may have chosen since), once a read of it is
 * answered. When none is, the screen keeps the row it has.
 */
export async function readAfterRefusal({ db, characterId }: ChoiceOf, onChanged: () => void): Promise<void> {
  if (await loadCharacterPlay(db, characterId).catch(() => null)) onChanged();
}

/** A save waits this long for its answer (pst-9), then its request is cancelled, so it can't land after the next one. */
async function withinLimit(send: Send): Promise<CommandResult<SavedChoice>> {
  const cancel = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const none = new Promise<CommandResult<SavedChoice>>((done) => {
    timer = setTimeout(() => {
      cancel.abort();
      done(failed(NO_ANSWER));
    }, TAP_LIMIT);
  });
  return Promise.race([send(cancel.signal).catch(() => failed<SavedChoice>(NO_ANSWER)), none]).finally(() => clearTimeout(timer));
}

async function go(of: ChoiceOf, store: CampaignStore, ledger: Ledger, save: Save): Promise<void> {
  ledger.sending = save;
  const was = ledger.row && asSaved(ledger, ledger.row);
  const before = was && (was.chosen ?? (firstSpellsOpen(was) ? was.prepared : null));
  const result = await withinLimit(save.send);
  // Kept as the command answers it: only the database knows whether the first spells were still open, and Same as
  // yesterday saves what it holds as today's.
  if (result.ok) {
    const { chosen, atOnce } = result.value;
    const at = nextPlayEvent();
    ledger.chosen = { value: atOnce ? null : chosen, at };
    if (atOnce) ledger.prepared = { value: chosen ?? [], at };
  }
  // Signed out meanwhile: one still waiting is never sent, and nothing is said.
  const gone = storeOf(of) !== store;
  const next = ledger.waiting;
  ledger.sending = null;
  ledger.waiting = null;
  if (next && !gone) void go(of, store, ledger, next);
  changed(ledger);
  const nextHolds = next !== null && !result.ok && result.message !== NO_ANSWER;
  for (const { tell, replaced } of save.told) tell({ result, before, quiet: gone || replaced || nextHolds });
  if (next && gone) for (const { tell } of next.told) tell({ result: failed(NO_ANSWER), before, quiet: true });
}

/**
 * Saves the choice: at once, or once the save on its way has answered, in place of one that waits already. `row` is the
 * character's play as last read. Answers when it is saved or not, or when the newer one in its place is.
 */
export function saveChoice(of: ChoiceOf, row: CharacterPlay, chosen: Choice, send: Send): Promise<SaveEnd> {
  const ledger = ledgerOf(of);
  noteRow(ledger, row);
  return new Promise((tell) => {
    const save: Save = {
      chosen,
      send,
      told: [...(ledger.waiting?.told ?? []).map((one) => ({ ...one, replaced: true })), { tell, replaced: false }],
    };
    if (ledger.sending) ledger.waiting = save;
    else void go(of, storeOf(of), ledger, save);
    changed(ledger);
  });
}
