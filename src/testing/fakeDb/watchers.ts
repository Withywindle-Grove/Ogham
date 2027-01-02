// The stand-in's copy of who watches a group (#2685, …_scene_2685_watchers.sql): a player whose only character died reads on
// with the group it was in, and acts for nobody. Held to the database by src/testing/scenarios/watchers.scenario.ts and
// watchersLimits.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.plays_as from 20270102002220_scene_2685_watchers.sql
// mirrors: private.plays_in_group from 20270102002220_scene_2685_watchers.sql
// mirrors: private.watch_of from 20270102002220_scene_2685_watchers.sql
// mirrors: private.group_watchers from 20270102002220_scene_2685_watchers.sql
// mirrors: private.watches_vote from 20270102002220_scene_2685_watchers.sql
// mirrors: public.watched_group from 20270102002220_scene_2685_watchers.sql
import { endsIn, madeAt, type ReturnTables, tripsOf, wentOn } from './townReturn.ts';
import { staysBehind } from './townWhere.ts';

type Row = Record<string, unknown>;

const isPc = (a: Row) => (a.kind ?? 'pc') === 'pc';
const isIn = (a: Row, status: string) => (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === status;
const ownedBy = (tables: ReturnTables, campaign: unknown, reader: unknown) =>
  reader === null || reader === undefined ? [] : tables.actors.filter((a) => a.campaign_id === campaign && (a.owner_type ?? 'user') === 'user' && a.owner_user_id === reader);
const groupOf = (tables: ReturnTables, actor: unknown) => Number(tables.party_group_members.find((m) => m.actor_id === actor)?.group_number ?? 1);

/** Whether a person has a character or a hireling of their own in play in the group, and with it: who may act for it. */
export const playsIn = (tables: ReturnTables, campaign: unknown, group: number, reader: unknown): boolean =>
  ownedBy(tables, campaign, reader).some((a) => isIn(a, 'active') && groupOf(tables, a.id) === group && !staysBehind(tables, a.id));

/** The group a person watches, and since which line of the log (the database goes by its time); null for everybody else. */
export function watchOf(tables: ReturnTables, campaign: unknown, reader: unknown): { group: number; since: number } | null {
  const own = ownedBy(tables, campaign, reader);
  if (own.some((a) => isIn(a, 'active')) || tables.members.find((m) => m.campaign_id === campaign && m.user_id === reader)?.base_role !== 'player') return null;
  const dead = own
    .filter((a) => isPc(a) && isIn(a, 'dead'))
    .map((actor, at) => ({ actor, at, line: tables.events.filter((e) => e.target_table === 'actors' && e.target_id === actor.id && (e.after as Row | null)?.status === 'dead').at(-1) }))
    .sort((a, b) => Number(b.line?.seq ?? -1) - Number(a.line?.seq ?? -1) || b.at - a.at)[0];
  if (!dead) return null;
  const { actor, line } = dead;
  const here = tables.character_settlements.find((s) => s.actor_id === actor.id && (s.left_by ?? null) === null && s.undone !== true);
  const trip = here && tripsOf(tables, campaign).find((x) => madeAt(tables, x.id) < Number(line?.seq ?? Infinity));
  // One who had stayed in a town was not with the group.
  if (here && trip && trip.id !== here.expedition_id && !wentOn(trip, actor.id) && !((trip.ended_at ?? null) !== null && endsIn(tables, trip, actor.id, here.place_id))) return null;
  return { group: groupOf(tables, actor.id), since: Number(line?.seq ?? Infinity) };
}

/** The players who watch a group now. */
export const watchersOf = (tables: ReturnTables, campaign: unknown, group: number): string[] =>
  tables.members.filter((m) => m.campaign_id === campaign && watchOf(tables, campaign, m.user_id)?.group === group).map((m) => String(m.user_id));

/** A group's vote, to one who watches the group: open now, or called since the death. */
export const watchesVote = (tables: ReturnTables, vote: Row, reader: unknown): boolean => {
  const watch = watchOf(tables, vote.campaign_id, reader);
  return watch !== null && watch.group === Number(vote.group_number) && (vote.state === 'open' || madeAt(tables, vote.id) > watch.since);
};
