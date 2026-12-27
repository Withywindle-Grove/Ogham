// The log's access check as it was before #2311, taken word for word from its own migration, and a comparison of it with
// the one the database has now. For speed-2311-log-access-check.test.ts. All of it runs in one statement that ends in an
// error on purpose, so the database keeps none of it: the error carries the counts back.
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

const [MIGRATION = ''] = Object.values(
  import.meta.glob<string>('../migrations/20261223040000_fix_1726_log_read_cost.sql', { query: '?raw', import: 'default', eager: true }),
);

/** One function as the old migration makes it: in the new one's place, or beside it, under a name the comparison calls. */
function before(name: string, inPlace = false): string {
  const made = new RegExp(`create or replace function private\\.${name}\\([\\s\\S]*?\\n\\$\\$;`).exec(MIGRATION)?.[0];
  if (!made) throw new Error(`The old migration makes no private.${name}.`);
  return inPlace ? made : made.replace(`create or replace function private.${name}`, `create function private.before_2311_${name}`);
}

export interface Compared {
  /** The campaign's log lines. */
  lines: number;
  /** Answers compared, over every reader, both functions and the made-up lines. */
  answers: number;
  /** Up to five answers that differ, in words. */
  differences: string[];
  /** For each reader, how many of the lines the read rule gives; it is the same set before and after when `sameLines`. */
  read: Record<string, number>;
  sameLines: boolean;
}

/**
 * Asks both checks about every log line of a campaign, as each reader (null: signed out). With `madeUp`, also about one
 * line of each table with every mix of when it is told, who it is for and whom it names, about each line as every type
 * the check knows, and about one line as the Undo of every line. Then reads the log itself, as each reader, twice: with
 * the check as it is, and with the old one put back in its place, so every other read rule is the same in both.
 */
export function compareWithBefore(campaignId: string, readers: readonly (string | null)[], { madeUp = true } = {}): Compared {
  const people = readers.map((id) => (id ? `'${id}'` : 'null')).join(', ');
  const statement = `do $compare$
declare
  this_campaign constant uuid := '${campaignId}';
  reader uuid;
  row_count bigint;
  answers bigint := 0;
  found_now text[];
  differences text[] := '{}';
  read_now uuid[];
  read_before uuid[];
  reads_now jsonb := '{}';
  counts jsonb := '{}';
  same boolean := true;
begin
  ${before('event_readable')}
  ${before('gm_only_event')}
  foreach reader in array array[${people}]::uuid[] loop
    perform set_config('request.jwt.claims', case when reader is null then '' else jsonb_build_object('sub', reader, 'role', 'authenticated')::text end, true);
    perform set_config('request.jwt.claim.sub', coalesce(reader::text, ''), true);

    -- Each line as it is.
    with asked as materialized (
      select e.type, e.id,
        private.event_readable(e.campaign_id, e.target_table, e.target_id, e.after, e.before, e.reveal_at, e.seq, e.audience, e.owner_user_id, e.group_user_ids) as now_1,
        private.before_2311_event_readable(e.campaign_id, e.target_table, e.target_id, e.after, e.before, e.reveal_at, e.seq, e.audience, e.owner_user_id, e.group_user_ids) as before_1,
        private.gm_only_event(e.campaign_id, e.type, e.id, e.reverts_event_id) as now_2,
        private.before_2311_gm_only_event(e.campaign_id, e.type, e.id, e.reverts_event_id) as before_2
      from public.events e where e.campaign_id = this_campaign)
    select 2 * count(*), array_agg(format('%s %s as %s: readable %s, was %s; GM only %s, was %s', type, id, reader, now_1, before_1, now_2, before_2))
      filter (where now_1 is distinct from before_1 or now_2 is distinct from before_2)
    into row_count, found_now from asked;
    answers := answers + row_count;
    differences := differences || coalesce(found_now, '{}');

    if ${madeUp} then
      -- One line of each table, with every mix of when it is told, who it is for and whom it names.
      with lines as (
        select distinct on (e.target_table, e.after is null) e.* from public.events e where e.campaign_id = this_campaign
        order by e.target_table, e.after is null, e.seq),
      asked as materialized (
        select l.target_table, l.id, told, for_whom, named,
          private.event_readable(l.campaign_id, l.target_table, l.target_id, l.after, l.before, told, l.seq, for_whom, named, array[named]) as now_1,
          private.before_2311_event_readable(l.campaign_id, l.target_table, l.target_id, l.after, l.before, told, l.seq, for_whom, named, array[named]) as before_1
        from lines l, unnest(array['now', 'downtime', null]) told, unnest(array['all', 'gm', 'owner', 'group', null]) for_whom,
          unnest(array[reader, this_campaign, null]) named)
      select count(*), array_agg(format('%s %s as %s, told %s, for %s, naming %s: readable %s, was %s', target_table, id, reader, told, for_whom, named, now_1, before_1))
        filter (where now_1 is distinct from before_1)
      into row_count, found_now from asked;
      answers := answers + row_count;
      differences := differences || coalesce(found_now, '{}');

      -- Each line as every type the check knows, and one it does not; and one line as the Undo of every line.
      with asked as materialized (
        select e.id, made_type, e.reverts_event_id as undoes from public.events e,
          unnest(array['inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell', 'inventory.move']) made_type
        where e.campaign_id = this_campaign
        union all
        select one.id, one.type, e.id from public.events e,
          (select o.id, o.type from public.events o where o.campaign_id = this_campaign order by o.seq limit 1) one
        where e.campaign_id = this_campaign),
      answered as materialized (
        select a.*, private.gm_only_event(this_campaign, made_type, id, undoes) as now_2,
          private.before_2311_gm_only_event(this_campaign, made_type, id, undoes) as before_2
        from asked a)
      select count(*), array_agg(format('%s as a %s undoing %s, as %s: GM only %s, was %s', id, made_type, undoes, reader, now_2, before_2))
        filter (where now_2 is distinct from before_2)
      into row_count, found_now from answered;
      answers := answers + row_count;
      differences := differences || coalesce(found_now, '{}');
    end if;

    -- The log itself, as this reader reads it.
    if reader is not null then
      set local role authenticated;
      select coalesce(array_agg(e.id order by e.seq), '{}') into read_now from public.events e where e.campaign_id = this_campaign;
      reset role;
      reads_now := reads_now || jsonb_build_object(reader::text, to_jsonb(read_now));
      counts := counts || jsonb_build_object(reader::text, cardinality(read_now));
    end if;
  end loop;

  -- The old functions put back in their place (the error below takes them out again), and the log read once more.
  ${before('event_readable', true)}
  ${before('gm_only_event', true)}
  foreach reader in array array[${people}]::uuid[] loop
    if reader is not null then
      perform set_config('request.jwt.claims', jsonb_build_object('sub', reader, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', reader::text, true);
      set local role authenticated;
      select coalesce(array_agg(e.id order by e.seq), '{}') into read_before from public.events e where e.campaign_id = this_campaign;
      reset role;
      same := same and reads_now -> reader::text = to_jsonb(read_before);
    end if;
  end loop;
  raise exception 'COMPARED%COMPARED', jsonb_build_object(
    'lines', (select count(*) from public.events e where e.campaign_id = this_campaign), 'answers', answers,
    'differences', to_jsonb(differences[1:5]), 'read', counts, 'sameLines', same);
end $compare$`;
  let said = '';
  try {
    runSql(sqlTarget(), statement);
  } catch (error) {
    said = String(error);
  }
  const answer = /COMPARED(\{.*\})COMPARED/s.exec(said)?.[1];
  if (!answer) throw new Error(`The comparison did not run: ${said}`);
  return JSON.parse(answer) as Compared;
}
