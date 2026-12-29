// The stand-in's copy of a player's removal and its Undo (#2453; …_player_2453_remove_player.sql). Held to the database by
// src/testing/scenarios/removePlayer.scenario.ts.
// mirrors: public.remove_player from 20270102000490_player_2453_remove_player.sql
// mirrors: private.bring_player_back from 20270102000490_player_2453_remove_player.sql
// mirrors: private.joined_since from 20270102000490_player_2453_remove_player.sql
// mirrors: private.keep_link_closed from 20270102000490_player_2453_remove_player.sql

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };
type Changed = 'members' | 'actors' | 'character_alignments' | 'invites' | 'removed_players' | 'character_switches';

export interface RemovalTables {
  campaigns: Row[];
  members: Row[];
  profiles: Row[];
  actors: Row[];
  character_alignments: Row[];
  invites: Row[];
  events: Row[];
  removed_players: Row[];
}

export interface RemovalParts<Tag> {
  me(): unknown;
  isGm(campaign: unknown): boolean;
  /** private.made_by_request, for a removal. */
  madeBefore(tag: Tag): unknown;
  newId(): string;
  log(table: Changed, before: Row | null, after: Row | null, tag: Tag, reverting?: Row): void;
  /** private.end_switch_of_character, for a character just given to the GM. */
  endSwitch(actor: Row, tag: Tag): void;
  /** private.switch_given_back: a waiting request that an Undo opens again. */
  switchBack(was: Row, row: Row): Row;
  /** The row a log line is on. */
  rowOf(line: Row): Row | undefined;
  retired: Result;
}

const refused = (message: string, code?: string): Result => ({ data: null, error: { message, ...(code ? { code } : {}) } });
const NOT_YOURS = refused("You don't have permission to do that.", '42501');
const CHANGED = refused("That's changed since. Undo the later change first.");

export function playerRemoval<Tag>(tables: RemovalTables, parts: RemovalParts<Tag>) {
  const change = (table: Changed, row: Row, patch: Row, tag: Tag, reverting?: Row) => {
    if (Object.entries(patch).every(([key, value]) => (row[key] ?? null) === (value ?? null))) return;
    const was = structuredClone(row);
    Object.assign(row, patch);
    if (table === 'character_switches') Object.assign(row, reverting ? parts.switchBack(was, row) : {}, { version: Number(row.version) + 1 });
    parts.log(table, was, structuredClone(row), tag, reverting);
  };
  const retired = (campaign: unknown) => tables.campaigns.some((c) => c.id === campaign && c.retired_at);

  function remove(args: Row, sent: Tag): Result {
    const { campaign, player } = args;
    if (!player || !parts.isGm(campaign) || player === parts.me()) return NOT_YOURS;
    const made = parts.madeBefore(sent);
    if (made !== undefined) return { data: made, error: null };
    const member = tables.members.find((m) => m.campaign_id === campaign && m.user_id === player);
    if (!member) return tables.removed_players.some((r) => r.campaign_id === campaign && r.user_id === player && !r.undone) ? refused('That player was already removed.') : NOT_YOURS;
    if (member.base_role !== 'player') return NOT_YOURS;
    if (retired(campaign)) return parts.retired;
    // Like `grimoire.event_type` and `grimoire.request_id`: one action, whatever the request says of itself.
    const tag = { level: 'simple', ...(sent as object | null), type: 'member.remove', requestId: (sent as { requestId?: string } | null)?.requestId ?? crypto.randomUUID() } as Tag;
    const record: Row = {
      id: parts.newId(), campaign_id: campaign, user_id: player, name: tables.profiles.find((p) => p.id === player)?.display_name ?? '',
      member_id: member.id, base_role: member.base_role, joined_at: member.joined_at ?? null, active_actor_id: member.active_actor_id ?? null,
      closes_links: args.close_links !== false, removed_by: parts.me(), removed_at: new Date().toISOString(), undone: false,
    };
    tables.removed_players.push(record);
    parts.log('removed_players', null, structuredClone(record), tag);
    tables.members.splice(tables.members.indexOf(member), 1);
    parts.log('members', structuredClone(member), null, tag);
    for (const actor of tables.actors.filter((a) => a.campaign_id === campaign && a.owner_type === 'user' && a.owner_user_id === player && a.approval === 'approved')) {
      change('actors', actor, { owner_type: 'gm', owner_user_id: null }, tag);
      parts.endSwitch(actor, tag);
      for (const row of tables.character_alignments.filter((a) => a.actor_id === actor.id)) change('character_alignments', row, { owner_user_id: null }, tag);
    }
    if (args.close_links !== false) {
      for (const link of tables.invites.filter((i) => i.campaign_id === campaign && i.status === 'pending' && Date.parse(String(i.expires_at)) > Date.now())) change('invites', link, { status: 'revoked' }, tag);
    }
    return { data: record.id, error: null };
  }

  /** The removals of the same campaign made after this one (the table holds them in order). */
  const later = (record: Row) => tables.removed_players.slice(tables.removed_players.indexOf(record) + 1).filter((r) => r.campaign_id === record.campaign_id);

  /** The Undo of a removal, whole or not at all; null when these changes are no removal's. */
  function undo(changes: readonly Row[], tag: Tag): Result | null {
    const line = changes.find((e) => e.type === 'member.remove' && e.target_table === 'removed_players' && !e.before);
    const record = line && tables.removed_players.find((r) => r.id === line.target_id);
    if (!line || !record) return null;
    if (!parts.isGm(record.campaign_id)) return NOT_YOURS;
    if (record.undone) return refused('That was already undone.');
    const joinedSince = tables.members.some((m) => m.campaign_id === record.campaign_id && m.user_id === record.user_id) || later(record).some((r) => r.user_id === record.user_id);
    if (joinedSince) return refused(`${String(record.name)} has joined again since, so this can't be undone.`);
    const back = changes.filter((e) => e.before && e.after && e.target_table !== 'members');
    if (back.some((e) => Object.entries(e.after as Row).some(([key, value]) => JSON.stringify(parts.rowOf(e)?.[key]) !== JSON.stringify(value)))) return CHANGED;
    if (retired(record.campaign_id)) return parts.retired;
    const member: Row = {
      id: record.member_id, campaign_id: record.campaign_id, user_id: record.user_id, base_role: record.base_role,
      active_actor_id: tables.actors.some((a) => a.id === record.active_actor_id && a.approval === 'approved' && a.status !== 'archived') ? record.active_actor_id : null, joined_at: record.joined_at,
    };
    tables.members.push(member);
    parts.log('members', null, structuredClone(member), tag, line);
    change('removed_players', record, { undone: true }, tag, line);
    const linksStay = later(record).some((r) => r.closes_links && !r.undone);
    for (const e of back.filter((b) => !(linksStay && b.target_table === 'invites')).sort((a, b) => Number(b.seq) - Number(a.seq))) change(e.target_table as Changed, parts.rowOf(e)!, e.before as Row, tag, e);
    return { data: null, error: null };
  }
  return { remove, undo };
}
