// A player's own marks on what reaches them, and where a hook or a rumour was given (M7 of the Scene build, #1658;
// docs/specs/scene-build.md, SB14 "Notifications", SB17 "Quest"). Data and logic only: the notices' tiles and the Quest
// sheet come with their own tickets. A mark is the player's account's, so it holds on all their devices; the GM reads
// it, no other player does.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import type { CallSendRef } from '../library/callCards.ts';
import { readsAs } from './placePlay.ts';

/** Someone in the campaign who isn't its GM: a mark or a page of Notes is a player's. */
export const isPlayerOf = (user: CurrentUser, target: { campaignId: string }) => isMember(user, target.campaignId) && !isGm(user, target.campaignId);

/**
 * A line on the player's own row: "Sam put away a notice.". Its author is empty only once that player's account is
 * deleted (as `callSeenSentence`).
 */
export const playersOwnLine = (did: (whose: 'your' | 'their') => string): LogSentence => ({ main }, { by, who }) =>
  main.actorUserId === null ? `A former player ${did('their')}.` : by(did(who === 'You' ? 'your' : 'their'));

/** What a notice is of. A vote, the GM's ask and a rest due wait for the player now; the others can wait. */
export type NoticeKind = 'level' | 'hook' | 'rumour' | 'vote' | 'ask' | 'rest' | 'trap';

/** One notice: what it is of, and which one. */
export interface NoticeRef {
  kind: NoticeKind;
  /** The send's id for a hook or a rumour; the alert's for a trap (the same kind for every trap, #1796); for the others the notice's own key (letters, digits, `:`, `_`, `-`). */
  about: string;
}

/** ✕ on a notice's tile: put away for this player, on all their devices. Undo brings it back. */
export const putNoticeAway = defineCommand({
  name: 'notice.putAway',
  describe: playersOwnLine(() => 'put away a notice'),
  undo: ['making'],
  log: 'verbose',
  target: (input: NoticeRef & { campaignId: string }) => ({ campaignId: input.campaignId }),
  allowed: isPlayerOf,
  wrote: (_input, markId: string) => ({ table: 'player_marks', id: markId }),
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('put_notice_away', { campaign: input.campaignId, notice_kind: input.kind, notice_about: input.about });
    return error ? fromError(error) : ok(data.id);
  },
});

/** Archive a hook sent to this player, for them alone. Undo takes it out of the archive. */
export const archiveHook = defineCommand({
  name: 'hook.archive',
  describe: playersOwnLine(() => 'archived a call to adventure'),
  undo: ['making'],
  log: 'verbose',
  target: (input: { send: CallSendRef }) => input.send,
  allowed: (user, send) => isPlayerOf(user, send) && (send.actorId === null || send.playerUserId === user.id),
  wrote: (_input, markId: string) => ({ table: 'player_marks', id: markId }),
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('archive_hook', { send: input.send.id });
    return error ? fromError(error) : ok(data.id);
  },
});

export const PLAYER_MARK_COMMANDS = [putNoticeAway, archiveHook] as const;

/** A player's marks. */
export interface PlayerMarks {
  /** The notices put away, each by `noticeKey`. */
  putAway: ReadonlySet<string>;
  /** The archived hooks, each by its send's id. */
  archived: ReadonlySet<string>;
}

export const noticeKey = (notice: NoticeRef): string => `${notice.kind}|${notice.about}`;

/** One player's marks: their own, or for the GM's view that player's. Null if they couldn't be read. */
export async function loadPlayerMarks(db: Db, campaignId: string, playerId: string): Promise<PlayerMarks | null> {
  const { data, error } = await db.from('player_marks').select('mark, kind, about').eq('campaign_id', campaignId).eq('player_user_id', playerId).eq('undone', false);
  if (error) return null;
  return {
    putAway: new Set(data.filter((m) => m.mark === 'putAway').map((m) => `${m.kind}|${m.about}`)),
    archived: new Set(data.filter((m) => m.mark === 'archived').map((m) => m.about)),
  };
}

/** Where and when a hook or a rumour was given, as the reader may have it. */
export interface SendPlace {
  /** The place's name; null for an older send, one given at no one place, or a place not shown to the reader. */
  placeName: string | null;
  /** The name of the place directly above that place (its area); null when it has none, or the reader may not know it. */
  areaName: string | null;
  /** The campaign clock at the send (its day is shown). */
  clockSeconds: number;
}

/**
 * Where and when each live send the reader may read was given, by the send's id. Null if it couldn't be read.
 * `asPlayer`: the GM's view as that player (see `readsAs`).
 */
export async function loadSendPlaces(db: Db, campaignId: string, asPlayer?: string): Promise<Map<string, SendPlace> | null> {
  const { data, error } = await db.rpc('send_places', readsAs(campaignId, asPlayer));
  if (error) return null;
  return new Map(data.map((row) => [row.send_id, { placeName: row.place_name || null, areaName: row.area_name || null, clockSeconds: Number(row.clock_seconds) }]));
}
