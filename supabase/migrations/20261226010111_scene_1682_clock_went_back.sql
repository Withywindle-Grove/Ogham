-- Roll back (#1682; docs/specs/scene-build.md, SB10), and two rows of the app audit of December 2026 (25a and 86).
--
-- In plain words:
--   1. When the clock goes back, nothing keeps time from the future. A light lit after that time, and a timed status given
--      after it, start again at the clock with their whole length. "Set the time" did this already; the Undo of a move of
--      the clock did not, so a torch lit after the move burned that much longer (row 25a). Both use one function now.
--   2. The Undo of Next part of day puts back a light that went out with it, and takes back a status it made, as Next
--      turn's Undo does (row 86). It was in neither list, so that Undo was refused.
--
-- What it changes: one new function, public.set_clock and private.undo_put_back again with it, and one row in each of the
-- two Undo lists. No table, policy or stored row changes. Nothing is dropped.

-- 1. The clock went back ------------------------------------------------------------------------------------------------

-- Lights lit and timed statuses given later than the clock's time start at it, whole. What ended stays ended. Security
-- invoker, as the two that call it: the GM's alone, by the tables' own policies.
create function private.clock_went_back(campaign uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  now_at bigint;
begin
  select c.seconds into now_at from public.campaign_clocks c where c.campaign_id = campaign;
  update public.character_lights l set lit_at = now_at
  where l.campaign_id = campaign and l.lit_at is not null and l.lit_at > now_at;
  update public.character_statuses s set ends_at = now_at + s.total_seconds
  where s.campaign_id = campaign and s.ended_at is null and not s.undone and s.ends_at is not null and s.total_seconds is not null
    and s.ends_at - s.total_seconds > now_at;
  update public.status_secrets x set ends_at = now_at + x.total_seconds
  from public.character_statuses s
  where s.id = x.id and x.campaign_id = campaign and s.ended_at is null and not s.undone and x.ends_at - x.total_seconds > now_at;
end;
$$;
revoke execute on function private.clock_went_back(uuid) from public, anon;
grant execute on function private.clock_went_back(uuid) to authenticated, service_role;

-- As before; its three corrections are the function above.
-- builds on: public.set_clock from 20261031120000_m5_statuses.sql
create or replace function public.set_clock(campaign uuid, to_seconds bigint, seen_version integer default null)
returns public.campaign_clocks
language plpgsql security invoker set search_path = '' as $$
declare
  clock public.campaign_clocks;
  from_at bigint;
begin
  if to_seconds is null or to_seconds < 0 then
    raise exception 'The time can''t be before the clock started.';
  end if;
  select c.seconds into from_at from public.campaign_clocks c where c.campaign_id = campaign;
  update public.campaign_clocks c
  set seconds = to_seconds, version = coalesce(seen_version, c.version)
  where c.campaign_id = campaign
  returning * into clock;
  if clock.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if clock.seconds > from_at then
    perform private.burn_lights(campaign, from_at, clock.seconds);
    perform private.end_statuses(campaign, clock.seconds);
  elsif clock.seconds < from_at then
    perform private.clock_went_back(campaign);
  end if;
  return clock;
end;
$$;

-- As before, and: when the clock's own line goes back to an earlier time, what is lit or given since follows it. Last, so
-- it sees every row as the Undo leaves it; and no part of what the Undo reverses, so its lines name no reversed line.
-- builds on: private.undo_put_back from 20261029170000_m5_clock.sql
create or replace function private.undo_put_back(picked public.events, passing uuid[], splits uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  change public.events;
  assignments text;
  id_column text;
  changed_rows integer;
  went_back boolean := false;
begin
  for change in
    select * from public.events e
    where e.campaign_id = picked.campaign_id
      and e.after is not null
      and e.before is not null
      and not (e.target_table in ('inventory_lines', 'inventory_line_secrets') and e.target_id = any (passing))
      and not (e.target_table in ('inventory_lines', 'inventory_line_secrets') and e.target_id = any (splits))
      and (
        e.id = picked.id
        or (picked.request_id is not null and e.request_id = picked.request_id
            and e.actor_user_id is not distinct from picked.actor_user_id)
      )
    order by e.seq desc
  loop
    id_column := private.undo_id_column(change.target_table);
    select string_agg(format('%I = r.%I', k, k), ', ') into assignments from jsonb_object_keys(change.before) k;
    perform set_config('grimoire.reverting', change.id::text, true);
    if picked.type = 'inventory.move' and change.target_table = 'inventory_lines' then
      perform private.unmove_line(change.target_id, change.id);
      continue;
    end if;
    execute format(
      'update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) r where t.%I = $2',
      change.target_table, assignments, change.target_table, id_column
    ) using change.before, change.target_id;
    get diagnostics changed_rows = row_count;
    if changed_rows <> 1 then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    if change.target_table = 'campaign_clocks' and (change.before ->> 'seconds')::bigint < (change.after ->> 'seconds')::bigint then
      went_back := true;
    end if;
  end loop;
  if went_back then
    perform set_config('grimoire.reverting', '', true);
    perform private.clock_went_back(picked.campaign_id);
  end if;
end;
$$;

-- 2. The Undo of Next part of day -----------------------------------------------------------------------------------------

insert into public.undoable_makings (name) values ('time.partOfDay') on conflict do nothing;
insert into public.undoable_deletions (name) values ('time.partOfDay') on conflict do nothing;
