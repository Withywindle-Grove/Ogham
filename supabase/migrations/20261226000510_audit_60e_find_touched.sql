-- Undo of an activity removes its find only while nobody has touched it (audit row 60e; ticket #2006; ruling yu-1). The
-- check asked for the finder, the count and the container alone. It also refuses now, in the same words:
--   * when anything else on the line differs from the line as the activity made it (worn, pinned, renamed, charges used);
--   * when a thing lies inside it;
--   * when a later logged change to it, to its hidden charges or to a light on it still stands, also one that brought it
--     back as it was (given and given back), as private.garb_touched asks of a level's garb.
-- The line is compared with the log's own copy of it as made, not by its version: the words say "Undo the later change
-- first", and a change that was undone leaves the version raised. With no such copy, the version decides.
-- Replaces one function (same signature, result, security settings and grants); drops, renames and deletes no data; no
-- rows written by the migration.

-- realtime-ok: as before, the Undo changes the group's own day row and the run; nothing new is written.
-- builds on: public.undo_activity from 20261103131000_m5b_3_undo_named.sql
create or replace function public.undo_activity(run_id uuid) returns public.activity_runs
language plpgsql security definer set search_path = '' as $$
declare
  run public.activity_runs;
  made_event uuid;
  request uuid;
  author uuid;
  change_id uuid;
  as_made jsonb;
  touched boolean;
  line public.inventory_lines;
  row_now public.travel_groups;
begin
  select * into run from public.activity_runs r where r.id = run_id for update;
  if run.id is null or not (private.is_gm(run.campaign_id) or (private.is_member(run.campaign_id) and run.created_by = (select auth.uid()))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if run.undone then
    raise exception 'That was already undone.';
  end if;
  select e.id, e.request_id, e.actor_user_id into made_event, request, author from public.events e
  where e.campaign_id = run.campaign_id and e.target_table = 'activity_runs' and e.target_id = run.id and e.before is null
  order by e.seq limit 1;

  -- The yield: the line as the activity made it (in the finder's pack, the same in every column, holding nothing).
  if run.yield_line_id is not null then
    select * into line from public.inventory_lines l where l.id = run.yield_line_id for update;
    select e.id, e.after into change_id, as_made from public.events e
    where e.campaign_id = run.campaign_id and e.target_table = 'inventory_lines' and e.target_id = run.yield_line_id and e.before is null
      and e.request_id is not distinct from request
    order by e.seq limit 1;
    if as_made is null then
      touched := line.version > 1;
    else
      -- A column added since the find was made is not in the log's copy, so it is not compared. Nor is whether its count
      -- is hidden: #1995's clean-up sets that with no log line, and a person's change of it has one (asked below).
      touched := exists (
        select 1 from jsonb_each(to_jsonb(line)) now_is
        where now_is.key not in ('updated_at', 'version', 'charges_hidden') and as_made ? now_is.key
          and now_is.value is distinct from (as_made -> now_is.key)
      );
    end if;
    if line.id is null or line.actor_id is distinct from run.finder_id or line.qty <> run.yield_qty or line.container_line_id is not null
      or touched or exists (select 1 from public.inventory_lines inside where inside.container_line_id = line.id)
      or exists (select 1 from public.character_lights c where c.line_id = line.id)
      or exists (
        select 1 from public.events e
        where e.campaign_id = run.campaign_id and e.request_id is distinct from request and e.reverts_event_id is null
          and (
            (e.target_table in ('inventory_lines', 'inventory_line_secrets') and e.target_id = line.id)
            or (e.target_table = 'character_lights' and (e.before ->> 'line_id' = line.id::text or e.after ->> 'line_id' = line.id::text))
          )
          and not private.event_undone(e.id)
      ) then
      raise exception 'That''s changed since: the % was used or moved. Undo the later change first.', run.yield_name;
    end if;
    perform set_config('grimoire.reverting', coalesce(change_id, made_event)::text, true);
    delete from public.inventory_lines l where l.id = line.id;
  end if;
  -- The points: back on the same day's row.
  if run.spent > 0 and run.travel_group_id is not null then
    select * into row_now from public.travel_groups t where t.id = run.travel_group_id for update;
    if row_now.id is null or row_now.undone or row_now.day is distinct from run.day then
      raise exception 'A new day has started: that can''t be undone now.';
    end if;
    select e.id into change_id from public.events e
    where e.campaign_id = run.campaign_id and e.target_table = 'travel_groups' and e.target_id = row_now.id
      and e.request_id is not distinct from request and e.actor_user_id is not distinct from author
    order by e.seq desc limit 1;
    perform set_config('grimoire.reverting', coalesce(change_id, made_event)::text, true);
    update public.travel_groups t set spent = greatest(0, t.spent - run.spent) where t.id = row_now.id;
  end if;
  perform set_config('grimoire.reverting', made_event::text, true);
  update public.activity_runs r set undone = true where r.id = run.id returning * into run;
  perform set_config('grimoire.reverting', '', true);
  return run;
end;
$$;
revoke execute on function public.undo_activity(uuid) from public, anon;
grant execute on function public.undo_activity(uuid) to authenticated, service_role;
