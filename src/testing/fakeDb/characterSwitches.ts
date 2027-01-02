// The stand-in's copy of a player's request to switch characters on an expedition (PM4 of the Player tab, #1827;
// …_player_1827_switch_request.sql). Held to the database by src/testing/scenarios/characterSwitches.scenario.ts. The
// copies, checked by the function-lineage check:
// mirrors: private.switch_may_wait from 20261229000050_player_1827_switch_request.sql
// mirrors: private.character_switch_rules from 20261229000050_player_1827_switch_request.sql
// mirrors: private.guard_member_update from 20261229000050_player_1827_switch_request.sql
// mirrors: public.switch_character from 20270102000900_db_2487_repeated_request_check.sql
// mirrors: public.take_back_character_switch from 20261229000050_player_1827_switch_request.sql
// mirrors: public.answer_character_switch from 20261229000050_player_1827_switch_request.sql
// mirrors: private.switch_at_trip_end from 20261229000050_player_1827_switch_request.sql
// mirrors: private.end_switch_of_character from 20261229000050_player_1827_switch_request.sql
type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface CharacterSwitchTables {
  character_switches: Row[];
  actors: Row[];
  members: Row[];
  expeditions: Row[];
  events: Row[];
}

const denied = { message: "You don't have permission to do that.", code: '42501' };
const later = { message: "That's changed since. Undo the later change first." };

const memberOf = (tables: CharacterSwitchTables, campaign: unknown, person: unknown) => tables.members.find((m) => m.campaign_id === campaign && m.user_id === person);
const tripOf = (tables: CharacterSwitchTables, campaign: unknown) => tables.expeditions.find((x) => x.campaign_id === campaign && (x.ended_at ?? null) === null && x.undone !== true);
const waits = (s: Row) => s.status === 'waiting' && s.undone !== true;
/** Whether this player plays that character: their own, approved. */
const isTheirs = (a: Row | undefined, player: unknown): a is Row => !!a && (a.owner_type ?? 'user') === 'user' && a.owner_user_id === player && (a.approval ?? 'approved') === 'approved';

/** The access rule: the player who asked, and the GM. */
export const characterSwitchReadable = (tables: CharacterSwitchTables, row: Row, me: unknown): boolean => {
  const member = memberOf(tables, row.campaign_id, me);
  return !!member && (member.base_role === 'gm' || row.player_user_id === me);
};

/** private.guard_member_update: a player's own write of who they play, an Undo's too, is refused on an expedition. */
export const switchRefusedOnTrip = (tables: CharacterSwitchTables, member: Row, me: unknown): { message: string; code: string } | null =>
  member.user_id === me && member.base_role === 'player' && tripOf(tables, member.campaign_id) ? { message: 'On an expedition your GM must agree to a switch.', code: '42501' } : null;

/** private.switch_may_wait: whether a request an Undo opens again may wait; `status` is where it stands before that. */
const mayWait = (tables: CharacterSwitchTables, row: Row, status: unknown) => {
  const actor = tables.actors.find((a) => a.id === row.actor_id);
  return (
    (status === 'ended' || (isTheirs(actor, row.player_user_id) && !['archived', 'dead'].includes(String(actor.status)))) &&
    !tables.character_switches.some((s) => s.id !== row.id && s.campaign_id === row.campaign_id && s.player_user_id === row.player_user_id && waits(s)) &&
    (status === 'switched' ||tripOf(tables, row.campaign_id)?.id === row.expedition_id)
  );
};

const BY_ITSELF: readonly unknown[] = ['switched', 'ended'];

/** private.undoes_own_switch and the first half of private.character_switch_rules: why an Undo of this change is refused, if it is. */
export function characterSwitchUndoRefusal(tables: CharacterSwitchTables, change: Row, row: Row | undefined, me: unknown): { message: string; code?: string } | null {
  const became = (change.after as Row | null)?.status;
  if (change.actor_user_id !== me && !(change.before && BY_ITSELF.includes(became))) return denied;
  if (!change.before || !row || became === 'replaced' || BY_ITSELF.includes(became)) return null;
  return row.status === became && !mayWait(tables, row, row.status) ? later : null;
}

/** The other half: a request that ended with another change stays ended when it may not wait again. What the row then holds. */
export const switchGivenBack = (tables: CharacterSwitchTables, was: Row, row: Row): Row => {
  if (row.status !== 'waiting' || was.status === 'waiting' || mayWait(tables, row, was.status)) return {};
  return was.status === 'switched' ? { status: 'ended', end_reason: 'gone' } : { status: was.status, end_reason: was.end_reason };
};

/** How a row is changed here: by a logged change, or in place where the write's own snapshot logs it. */
export type ChangeSwitchRow = (table: 'members' | 'character_switches', row: Row, patch: Row) => void;

/** private.switch_at_trip_end: each switch that waits happens as the expedition ends. */
export function switchAtTripEnd(tables: CharacterSwitchTables, expedition: Row, change: ChangeSwitchRow): void {
  for (const s of tables.character_switches.filter((x) => x.expedition_id === expedition.id && waits(x))) {
    const member = memberOf(tables, s.campaign_id, s.player_user_id);
    if (member) change('members', member, { active_actor_id: s.actor_id });
    change('character_switches', s, { status: 'switched' });
  }
}

/** private.end_switch_of_character: a request for a character that can't be played any more ends. */
export function endSwitchOfCharacter(tables: CharacterSwitchTables, actor: Row, change: ChangeSwitchRow): void {
  for (const s of tables.character_switches.filter((x) => x.actor_id === actor.id && waits(x))) {
    if (isTheirs(actor, s.player_user_id) && !['archived', 'dead'].includes(String(actor.status))) continue;
    change('character_switches', s, { status: 'ended', end_reason: actor.status === 'dead' ? 'died' : actor.status === 'archived' ? 'archived' : 'gone' });
  }
}

export interface CharacterSwitchParts<Tag> {
  me(): string | null;
  newId(): string;
  /** private.made_by_request: the request the same send made already. */
  madeBefore(tag: Tag): unknown;
  repeated(tag: Tag, id: unknown): boolean;
  stale(row: Row, seen: unknown): Result | null;
  logMade(row: Row, tag: Tag): void;
  change(tag: Tag): ChangeSwitchRow;
}

export function characterSwitchRpcs<Tag>(tables: CharacterSwitchTables, parts: CharacterSwitchParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  const refused = (error: { message: string; code?: string }): Result => ({ data: null, error });
  const raised = (message: string): Result => refused({ message, code: 'P0001' });
  const answer = (row: Row): Result => ({ data: { ...row }, error: null });
  const rows = (...found: Row[]): Result => ({ data: found.map((row) => ({ ...row })), error: null });
  /** The GM's own approval of this character since the expedition began, not undone. */
  const approvedOn = (trip: Row, actor: unknown) =>
    tables.events.some(
      (e) =>
        e.campaign_id === trip.campaign_id && e.target_table === 'actors' && e.target_id === actor && String(e.created_at) >= String(trip.created_at) && !!e.before &&
        (e.after as Row | null)?.approval === 'approved' && !e.reverts_event_id && memberOf(tables, trip.campaign_id, e.actor_user_id)?.base_role === 'gm' &&
        !tables.events.some((r) => r.reverts_event_id === e.id),
    );

  return {
    switch_character: ({ campaign, actor }, tag) => {
      const mine = memberOf(tables, campaign, parts.me());
      if (!mine) return refused(denied);
      const made = tables.character_switches.find((s) => s.id === parts.madeBefore(tag));
      if (made) return made.campaign_id === campaign ? rows(made) : refused(denied);
      const who = tables.actors.find((a) => a.id === actor && a.campaign_id === campaign);
      if (actor && (!isTheirs(who, parts.me()) || who.status === 'archived')) return refused({ message: 'You can only switch to one of your own approved characters.', code: '42501' });
      if ((mine.active_actor_id ?? null) === (actor ?? null)) return rows();
      const trip = mine.base_role === 'player' ? tripOf(tables, campaign) : undefined;
      if (!trip || (!mine.active_actor_id && approvedOn(trip, actor))) {
        parts.change(tag)('members', mine, { active_actor_id: actor ?? null });
        return rows();
      }
      if (!actor) return raised('You keep your character until the expedition ends.');
      if (who?.status === 'dead') return raised('That character is dead.');
      const old = tables.character_switches.find((s) => s.campaign_id === campaign && s.player_user_id === parts.me() && waits(s));
      if (old?.actor_id === actor) return rows(old!);
      if (old) parts.change(tag)('character_switches', old, { status: 'replaced' });
      const at = new Date().toISOString();
      const row: Row = {
        id: parts.newId(), campaign_id: campaign, player_user_id: parts.me(), actor_id: actor, expedition_id: trip.id, status: 'waiting', end_reason: null, answered_by: null,
        answered_at: null, undone: false, version: 1, created_at: at, updated_at: at,
      };
      tables.character_switches.push(row);
      parts.logMade(row, tag);
      return rows(row);
    },
    take_back_character_switch: ({ switch: id, seen_version }, tag) => {
      const row = tables.character_switches.find((s) => s.id === id);
      if (!row || row.player_user_id !== parts.me() || !memberOf(tables, row.campaign_id, parts.me())) return refused(denied);
      if (row.status === 'takenBack' || row.undone) return answer(row);
      if (row.status === 'switched') return raised('The expedition ended, so you switched already.');
      if (row.status === 'approved' || row.status === 'refused') return raised('Your GM has answered it already.');
      if (row.status !== 'waiting') return raised('That request is over.');
      const stale = parts.stale(row, seen_version);
      if (stale) return stale;
      parts.change(tag)('character_switches', row, { status: 'takenBack' });
      return answer(row);
    },
    answer_character_switch: ({ switch: id, approve, seen_version }, tag) => {
      const row = tables.character_switches.find((s) => s.id === id);
      if (!row || memberOf(tables, row.campaign_id, parts.me())?.base_role !== 'gm') return refused(denied);
      if (typeof approve !== 'boolean') return raised('Say yes or no.');
      if (((row.status === 'approved' || row.status === 'refused') && parts.repeated(tag, row.id)) || (approve && row.status === 'switched')) return answer(row);
      if (row.undone || row.status === 'takenBack') return raised('Its player took it back.');
      if (row.status === 'replaced') return raised('Its player has asked for another character since.');
      if (row.status === 'switched') return raised('The expedition ended, so its player switched already.');
      if (row.status === 'ended') return raised("That character can't be played now.");
      if (row.status !== 'waiting') return raised('You have answered that already.');
      const stale = parts.stale(row, seen_version);
      if (stale) return stale;
      const change = parts.change(tag);
      const member = memberOf(tables, row.campaign_id, row.player_user_id);
      if (approve && member) change('members', member, { active_actor_id: row.actor_id });
      change('character_switches', row, { status: approve ? 'approved' : 'refused', answered_by: parts.me(), answered_at: new Date().toISOString() });
      return answer(row);
    },
  };
}
