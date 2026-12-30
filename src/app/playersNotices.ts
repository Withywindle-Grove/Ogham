// The players' notices on the new Scene (scene-build SB14, "Notifications"; #1689; page 97, 97-P1, 97-P23, 97-Q4,
// approved 2026-12-21): what can wait for the player, a hook, a rumour, a level, a vote's result. Each is a tile
// above the place's card, and a row of the Notifications menu on the Player and Pack tabs, until its
// details there are closed or it is put away, for this player on all their devices (`notice.putAway`, M7, #1658); then it is gone (#2372). The hook is
// usePlayersNotices.tsx; PlayersNotices.tsx draws them.
//
// A hook or a rumour given "Got it" before the marks came (`calls_seen`) counts as put away too. A hook or a rumour put
// away stays in the Quest sheet; one the player archived, or the GM ended, is in its fold (#1691; playersQuest.ts).
import { createContext, type ReactNode } from 'react';
import { readClock, type TimeUnits } from '../modules/expedition/clock.ts';
import { noticeKey, type NoticeRef, type PlayerMarks, type SendPlace } from '../modules/expedition/playerMarks.ts';
import { callHeading, type CallSend } from '../modules/library/callCards.ts';
import type { TrapAlert } from '../modules/expedition/trapState.ts';
import type { SendGiver, SentHooks } from '../modules/library/sentHooks.ts';
import type { QuestView } from './playersQuest.ts';
import { ALERT_TITLE, alertWords } from './trapWords.ts';

/**
 * What was told to the player: the words, what it pays (empty for none), and its origin, a line each: who gave it, then
 * where and when.
 */
export interface ToldWords {
  words: string;
  pays: string;
  origin: readonly string[];
}

/** One notice: a hook or a rumour with its words, a level with the pop-up its tap opens, a vote's result (#1686), or what a trap did (#1697). */
export type PlayersNotice = { ref: NoticeRef; title: string } & ({ kind: 'hook' | 'rumour'; told: ToldWords } | { kind: 'level'; open: () => void } | { kind: 'vote' } | { kind: 'trap'; did: string });

/** The level's notice as the Scene's tile (`useLevelNotice`): its own key, its words, and what its tap opens. */
export interface LevelTile {
  about: string;
  title: string;
  open: () => void;
}

/** A vote whose result is in, as its notice's tile (97-P8). */
export interface VoteTold {
  about: string;
  title: string;
}

export interface PlayersNoticesView {
  /** What still waits, in the order drawn: what a trap did, the newest first, a vote's result, then the newest hook or rumour first, the level last. */
  open: readonly PlayersNotice[];
  /** The player's marks were read at least once; until then `open` is empty, and says nothing of what was put away. */
  marksRead: boolean;
  /** Puts it away, with a toast and its Undo; in the GM's view of a player it says whose it is to put away. */
  putAway: (notice: PlayersNotice) => void;
  /** Its details, opened from the menu, were closed: puts it away as above; in the GM's view of a player it does nothing. */
  read: (notice: PlayersNotice) => void;
  /** The Quest tile's sheet (#1691). */
  quest: QuestView;
  /** The pop-up of a blocked tap (the GM's view of a player's Scene); drawn once by the screen. */
  sheet: ReactNode;
}

/** The player's notices round the Scene; null where the Scene shows none (the GM's own, the GM's own character's). */
export const PlayersNoticesContext = createContext<PlayersNoticesView | null>(null);

/**
 * "Mother Tallow, harbour clerk" (#1906; none for a rumour, an older send, or a giver the pack keeps for the GM), then
 * "The harbour office, Day 1": the place where the reader may know it, and the day. Two lines, where the frame has one
 * with middle dots: with commas alone the name, the role and the place run together (docs/06, words rule 11).
 */
export function originOf(giver: SendGiver | undefined, place: SendPlace | undefined, units: TimeUnits): string[] {
  const lines: string[] = [];
  if (giver) lines.push(giver.role ? `${giver.name}, ${giver.role}` : giver.name);
  if (place) {
    const day = `Day ${readClock(place.clockSeconds, units).day}`;
    lines.push(place.placeName ? `${place.placeName}, ${day}` : day);
  }
  return lines;
}

/** The sends a player may read, and those they gave "Got it" before the marks came. */
export interface PlayersCalls {
  sends: readonly CallSend[];
  seen: ReadonlyMap<string, string>;
}

/** What a hook pays; a rumour never does (p7-5). */
export const paysOf = (send: CallSend): string => (send.kind === 'hook' ? send.pays.trim() : '');

export const newestFirst = (a: CallSend, b: CallSend): number => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);

/** An archive tapped on this device, in `tapped`, until it is read back. */
export const archiveKey = (sendId: string): string => `archived|${sendId}`;
export const isArchived = (sendId: string, marks: PlayerMarks | null, tapped: ReadonlyMap<string, boolean>): boolean => tapped.get(archiveKey(sendId)) ?? marks?.archived.has(sendId) ?? false;

/**
 * The player's notices that still wait: the traps' alerts, the vote's result, the newest hook or rumour, the level last. `marks`:
 * read, always: without them an old notice can't be told from an open one, so nothing is drawn (usePlayersNotices.tsx).
 * `tapped`: this device's own taps not yet read back, by notice, over the marks.
 */
export function noticesOf({
  calls,
  playerId,
  marks,
  places,
  vote = null,
  alerts = null,
  names,
  sent,
  level,
  units,
  tapped,
}: {
  calls: PlayersCalls | null;
  playerId: string;
  marks: PlayerMarks;
  places: ReadonlyMap<string, SendPlace> | null;
  vote?: VoteTold | null;
  /** This player's own trap alerts, the newest first, and the characters' names by id. */
  alerts?: readonly TrapAlert[] | null;
  names?: ReadonlyMap<string, string> | undefined;
  sent: SentHooks | null;
  level: LevelTile | null;
  units: TimeUnits;
  tapped: ReadonlyMap<string, boolean>;
}): PlayersNotice[] {
  const told = theirs(calls, playerId)
    .filter((s) => !isArchived(s.id, marks, tapped) && !sent?.ended.has(s.id))
    .sort(newestFirst)
    .map(
      (s): PlayersNotice => ({
        ref: { kind: s.kind, about: s.id },
        kind: s.kind,
        title: callHeading(s),
        told: { words: s.body, pays: paysOf(s), origin: originOf(sent?.givers.get(s.id), places?.get(s.id), units) },
      }),
    );
  // Whose alert it is, once the player has had one for more than one character (reading 9 of SB24).
  const several = new Set(alerts?.map((a) => a.characterId)).size > 1;
  const all: PlayersNotice[] = [
    ...(alerts ?? []).map((a): PlayersNotice => ({ ref: { kind: 'trap', about: a.id }, kind: 'trap', title: ALERT_TITLE, did: alertWords(a, units, several ? names?.get(a.characterId) : '') })),
    ...(vote ? [{ ref: { kind: 'vote', about: vote.about }, kind: 'vote', title: vote.title } satisfies PlayersNotice] : []),
    ...told,
    ...(level ? [{ ref: { kind: 'level', about: level.about }, kind: 'level', title: level.title, open: level.open } satisfies PlayersNotice] : []),
  ];
  const isAway = ({ ref }: PlayersNotice): boolean => {
    const key = noticeKey(ref);
    return tapped.get(key) ?? (marks.putAway.has(key) || (ref.kind !== 'level' && calls?.seen.has(ref.about)) || false);
  };
  return all.filter((n) => !isAway(n));
}

/** The sends that are this player's: the GM reads every one, so in his view another player's are left out here. */
export const theirs = (calls: PlayersCalls | null, playerId: string): CallSend[] => (calls?.sends ?? []).filter((s) => s.actorId === null || s.playerUserId === playerId);
