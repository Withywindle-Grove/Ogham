// Party groups as the campaign keeps them (M5 step 8; ruled 2026-10-30, DG14; docs/05 "Splitting the party";
// supabase/migrations/…_m5_party_groups.sql). Each character and hireling is in one group: group 1 is the party, a
// split adds more. Split the party: each player picks their own character's group in a pop-up, the GM can move
// anyone (a character's hirelings follow it). Join up: the GM, or any player while the groups are in the same place
// (M5 step 11: placePlay.ts; the database checks it). One clock for everyone. Every change is logged (Simple) and undoable;
// with one group left the database makes it the party again. src/core/partyGroups.ts is the pure part.
import { defineCommand, fromError, isGm, isMember, ok, type ChangeTarget, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { groupsOf, PARTY, type GroupOf } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import { groupSentence } from './clockLog.ts';
import { loadMarchers } from './marchingPlay.ts';

/** Which group each character and hireling of the campaign is in, or null if it couldn't be loaded. */
export async function loadGroupMembers(db: Db, campaignId: string): Promise<GroupOf | null> {
  const { data, error } = await db.from('party_group_members').select('actor_id, group_number').eq('campaign_id', campaignId);
  if (error) return null;
  return new Map((data ?? []).map((m) => [String(m.actor_id), Number(m.group_number)]));
}

/**
 * The group a player watches since their only character died (ssc-1; #2685), or null: nobody's, and when it couldn't be
 * read. `asPlayer`: that player's, for the campaign's GM.
 */
export async function loadWatchedGroup(db: Db, campaignId: string, asPlayer?: string): Promise<number | null> {
  const { data, error } = await db.rpc('watched_group', { campaign: campaignId, ...(asPlayer === undefined ? {} : { as_player: asPlayer }) });
  return !error && typeof data === 'number' ? data : null;
}

/**
 * The groups Move on counts, as public.move_between_places counts them: the party's own, group 1, and each group an
 * approved, active character or hireling is in. A group that joined up keeps its last visit open, so an open visit
 * (`visited`: their group numbers) alone says nothing of who is there. Null if it couldn't be loaded. With group 1's
 * visits only it answers group 1 and reads nothing, so an unsplit party's Move on sends no more requests: a group split
 * off while the party stood at no place has no visit, and there the database's refusal is the one that speaks.
 */
export async function loadGroupsInPlay(db: Db, campaignId: string, visited: readonly number[]): Promise<Set<number> | null> {
  if (visited.every((n) => n === PARTY)) return new Set([PARTY]);
  const [members, marchers] = await Promise.all([loadGroupMembers(db, campaignId), loadMarchers(db, campaignId)]);
  if (!members || !marchers) return null;
  return new Set([PARTY, ...groupsOf(members, marchers.map((m) => m.id)).map((g) => g.number)]);
}

/** Who a group change is for: the character (its owner) and its campaign. */
export interface GroupTarget {
  id: string;
  campaignId: string;
  ownerUserId: string | null;
}

/** Split the party: the character's own player, or the GM (anyone). */
export const mayChooseGroup = (user: CurrentUser, character: GroupTarget): boolean =>
  isGm(user, character.campaignId) || (isMember(user, character.campaignId) && character.ownerUserId === user.id);

/** Join up: the GM; a player while the two groups are in the same place (`together`, from loadMeeting in placePlay.ts). */
export const mayJoinUp = (user: CurrentUser, target: { campaignId: string; together: boolean }): boolean =>
  isGm(user, target.campaignId) || (isMember(user, target.campaignId) && target.together);

/** The group the change left the character in (or the group joined), by number. */
async function done(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>, key: 'group_number' | 'number'): Promise<CommandResult<number>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  return ok(typeof row?.[key] === 'number' ? row[key] : 1);
}

/** A character's group row: its id is the character's (…_m5_party_group_ids.sql). */
const memberRow = (actorId: string): ChangeTarget => ({ table: 'party_group_members', id: actorId });

/** A character goes to a group (by number), or with null to a new one. */
export const chooseGroup = defineCommand({
  name: 'party.chooseGroup',
  describe: groupSentence,
  // Undo marks the split (and a place it gave the group) undone (M5 step 11); the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'simple',
  target: (input: { character: GroupTarget; group: number | null }) => input.character,
  allowed: mayChooseGroup,
  run: (db, _user, input) => done(db.rpc('choose_party_group', { actor: input.character.id, to_group: input.group ?? undefined }), 'group_number'),
  // The character's group row (#711; FX3-15, #939): its id is the character's (…_m5_party_group_ids.sql), so Undo on
  // one character's move leaves another's.
  wrote: (input) => memberRow(input.character.id),
});

/** What Join up answers: the group joined, and one character who moved into it (null: nobody, or unread). */
export interface JoinedUp {
  into: number;
  joiner: string | null;
}

/**
 * Join up: everyone in one group joins another. It answers one of the joining group (read just before, #711; FX3-15,
 * #939): every member row that moves holds an event of the join, so Undo there takes back this join, not another's.
 */
export const joinUp = defineCommand({
  name: 'party.joinUp',
  describe: groupSentence,
  // Undo marks the Join up (and a place it gave the group) undone (M5 step 11); the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'simple',
  target: (input: { campaignId: string; together: boolean; from: number; into: number }) => ({ campaignId: input.campaignId, together: input.together }),
  allowed: mayJoinUp,
  run: async (db, _user, input): Promise<CommandResult<JoinedUp>> => {
    const first = await db.from('party_group_members').select('id').eq('campaign_id', input.campaignId).eq('group_number', input.from).order('id').limit(1).maybeSingle();
    // Unread, nobody joins: a join that landed with no row would have no Undo (cs-22; FX3 review, nit 2).
    if (first.error) return fromError(first.error);
    const joined = await done(db.rpc('join_party_groups', { campaign: input.campaignId, from_group: input.from, into_group: input.into }), 'number');
    return joined.ok ? ok({ into: joined.value, joiner: first.data?.id ?? null }) : joined;
  },
  wrote: (_input, joined) => (joined.joiner === null ? null : memberRow(joined.joiner)),
});

export const GROUP_COMMANDS = [chooseGroup, joinUp] as const;
