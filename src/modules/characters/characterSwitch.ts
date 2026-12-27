// A player's request to play another of their characters while the party is on an expedition (#1827, #1737;
// docs/specs/player-tab.md, PLT12; ptb-26). core's member.setActiveCharacter sends it; here it is read, taken back by its
// player and answered by the GM. Rows: public.character_switches (the player who asked and the GM read them; their log
// lines are the player's own). The end of the expedition makes a waiting switch by itself, in the database.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';

const STATUSES = ['waiting', 'approved', 'refused', 'takenBack', 'replaced', 'switched', 'ended'] as const;
/** `switched`: the expedition ended while it waited. `ended`: the character can't be played now (`endReason` says why). */
export type CharacterSwitchStatus = (typeof STATUSES)[number];

export interface CharacterSwitch {
  id: string;
  campaignId: string;
  /** Who asks; null once their account is deleted. */
  playerUserId: string | null;
  /** The character they ask to play. */
  actorId: string;
  status: CharacterSwitchStatus;
  /** Why it ended by itself: dead, archived, or `gone` (given on, or no longer approved). Null for any other status. */
  endReason: 'died' | 'archived' | 'gone' | null;
  createdAt: string;
  version: number;
}

const COLUMNS = 'id, campaign_id, player_user_id, actor_id, status, end_reason, created_at, version';

type Row = Record<string, unknown>;

const toCharacterSwitch = (row: Row): CharacterSwitch => ({
  id: String(row.id),
  campaignId: String(row.campaign_id),
  playerUserId: typeof row.player_user_id === 'string' ? row.player_user_id : null,
  actorId: String(row.actor_id),
  status: STATUSES.find((s) => s === row.status) ?? 'ended',
  endReason: row.end_reason === 'died' || row.end_reason === 'archived' || row.end_reason === 'gone' ? row.end_reason : null,
  createdAt: String(row.created_at),
  version: Number(row.version),
});

/** The requests the reader may read, newest first, not undone; only those that wait with `waiting`. Null if they couldn't be loaded. */
export async function loadCharacterSwitches(db: Db, campaignId: string, { waiting = false }: { waiting?: boolean } = {}): Promise<CharacterSwitch[] | null> {
  let query = db.from('character_switches').select(COLUMNS).eq('campaign_id', campaignId).eq('undone', false);
  if (waiting) query = query.eq('status', 'waiting');
  const { data, error } = await query.order('created_at', { ascending: false }).limit(100);
  return error ? null : (data as Row[]).map(toCharacterSwitch);
}

async function answered(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>): Promise<CommandResult<CharacterSwitch>> {
  const { data, error } = await call;
  return error ? fromError(error) : ok(toCharacterSwitch(data as Row));
}

// A Yes writes who the player plays too, a line everyone reads: it names the character. The request's own line holds
// only what changed, so the others name none.
const answerSentence: LogSentence = ({ main, events }, { by, named, names }) => {
  if (main.type === 'characterSwitch.takeBack') return by('took back a request to switch characters');
  if (main.type === 'characterSwitch.refuse') return by('refused a request to switch characters');
  const played = events.find((e) => e.targetTable === 'members')?.after?.active_actor_id;
  return by(played ? `approved a switch to ${named(names.characters, played, 'another character')}` : 'approved a request to switch characters');
};

const undoneSentence: LogSentence = ({ events }, { by }) => {
  const request = events.find((e) => e.targetTable === 'character_switches');
  // One given back with another change (an expedition's end, a character's archiving) is that change's line.
  if (!request || events.some((e) => e.targetTable === 'expeditions' || e.targetTable === 'actors')) return null;
  if (events.some((e) => e.targetTable === 'character_switches' && e.after?.undone === true)) return by('undid a request to switch characters');
  return by('put back a request to switch characters');
};

/** characterSwitch.takeBack: its player takes a waiting request back. */
export const takeBackCharacterSwitch = defineCommand({
  name: 'characterSwitch.takeBack',
  describe: answerSentence,
  describeUndo: undoneSentence,
  target: (input: { request: CharacterSwitch }) => input.request,
  allowed: (user: CurrentUser, request: CharacterSwitch) => isMember(user, request.campaignId) && request.playerUserId === user.id,
  wrote: (input) => ({ table: 'character_switches', id: input.request.id }),
  run: (db, _user, { request }) => answered(db.rpc('take_back_character_switch', { switch: request.id, seen_version: request.version })),
});

const answerWith = (name: string, approve: boolean) =>
  defineCommand({
    name,
    describe: answerSentence,
    target: (input: { request: CharacterSwitch }) => input.request,
    allowed: (user: CurrentUser, request: CharacterSwitch) => isGm(user, request.campaignId),
    wrote: (input) => ({ table: 'character_switches', id: input.request.id }),
    run: (db, _user, { request }) => answered(db.rpc('answer_character_switch', { switch: request.id, approve, seen_version: request.version })),
  });

/** characterSwitch.approve: the GM's Yes; the player plays that character from then on. */
export const approveCharacterSwitch = answerWith('characterSwitch.approve', true);

/** characterSwitch.refuse: the GM's No; the player keeps the character they play. */
export const refuseCharacterSwitch = answerWith('characterSwitch.refuse', false);

export const CHARACTER_SWITCH_COMMANDS = [takeBackCharacterSwitch, approveCharacterSwitch, refuseCharacterSwitch] as const;
