-- Issue #1047 (follow-up of #732): a retry under the same request id reads its first copy's lines as its own in the
-- four other places that look for them, even when the retry's own transaction began before that copy wrote.
-- Each place counted a line only when it was written before this transaction began (`created_at < now()`), to leave
-- out the lines this transaction writes itself. A retry whose transaction began first, and looked only after its first
-- copy was done, read that copy's lines as new and applied again. Now a line also counts when any other transaction
-- wrote it, as private.repeated_request does since 20261207030000_fix_732_repeat_overlap.sql; the lines this
-- transaction wrote itself (in a subtransaction too) still never count.
-- builds on: private.written_here from 20261207030000_fix_732_repeat_overlap.sql
-- builds on: private.made_by_request from 20261029170000_m5_clock.sql
-- builds on: private.request_targets from 20261031120000_m5_statuses.sql
-- builds on: private.request_join_done from 20261121120000_q2_stacks_join.sql
-- builds on: public.split_inventory_line from 20261122100000_k22_unidentified_face.sql
-- Replaces private.made_by_request, private.request_targets and private.request_join_done with the same signatures and
-- grants and one change each (the test above, twice in request_join_done). Replaces public.split_inventory_line with the
-- same signature: its own look for the part it made, the same query as private.made_by_request('inventory_lines'),
-- now calls that function (it runs as its caller, and private.written_here is not granted to callers); the rest word
-- for word. Adds, drops, renames and deletes nothing; changes no row and no access rule.

-- The row this request (its id and part) made in another transaction, or null: a repeated start gives back what the
-- first one made. (The case tests the time first: private.written_here reads only lines written since this transaction
-- began.)
create or replace function private.made_by_request(target_table text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  made uuid;
begin
  begin
    select e.target_id into made from public.events e
    where e.request_id = (tag ->> 'requestId')::uuid and e.request_part = (tag ->> 'part')::integer
      and e.target_table = made_by_request.target_table and e.before is null
      and e.actor_user_id is not distinct from (select auth.uid())
      and case when e.created_at < now() then true else not private.written_here(e.xmin) end
    order by e.seq limit 1;
  exception when others then
    made := null;
  end;
  return made;
end;
$$;
revoke execute on function private.made_by_request(text) from public, anon;
grant execute on function private.made_by_request(text) to authenticated, service_role;

-- The rows of a table this request (its id and part, from this person) made or changed in another transaction: a
-- repeat gives them back and changes nothing.
create or replace function private.request_targets(target_table text) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
begin
  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    return '{}';
  end;
  if request is null or part is null then
    return '{}';
  end if;
  return coalesce((
    select array_agg(distinct e.target_id) from public.events e
    where e.request_id = request and e.request_part = part and e.target_table = request_targets.target_table
      and e.actor_user_id is not distinct from (select auth.uid())
      and case when e.created_at < now() then true else not private.written_here(e.xmin) end
  ), '{}');
end;
$$;
revoke execute on function private.request_targets(text) from public, anon;
grant execute on function private.request_targets(text) to authenticated, service_role;

-- Whether this request (its id, from this person) already changed anything in another transaction, and if it joined a
-- stack then, which line. The join functions run first in their command, so any earlier change of the same request is
-- an earlier try of the same command.
create or replace function private.request_join_done(out done boolean, out line uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  request uuid;
begin
  done := false;
  line := null;
  begin
    request := (tag ->> 'requestId')::uuid;
  exception when others then
    return;
  end;
  if request is null then
    return;
  end if;
  done := exists (
    select 1 from public.events e
    where e.request_id = request and e.actor_user_id is not distinct from (select auth.uid())
      and case when e.created_at < now() then true else not private.written_here(e.xmin) end
  );
  if done then
    select e.target_id into line from public.events e
    where e.request_id = request and e.actor_user_id is not distinct from (select auth.uid())
      and case when e.created_at < now() then true else not private.written_here(e.xmin) end
      and e.target_table = 'inventory_lines' and e.before ? 'qty' and e.after ? 'qty'
      and (e.after ->> 'qty')::integer > (e.before ->> 'qty')::integer
    order by e.seq
    limit 1;
  end if;
end;
$$;
revoke execute on function private.request_join_done() from public, anon;
grant execute on function private.request_join_done() to authenticated, service_role;

-- As in 20261122100000_k22_unidentified_face.sql, but for the look for the part a repeat made, which is now
-- private.made_by_request's.
create or replace function public.split_inventory_line(line uuid, how_many integer, seen_version integer default null)
returns uuid
language plpgsql set search_path = '' as $$
declare
  source public.inventory_lines;
  made uuid := private.made_by_request('inventory_lines');
begin
  if made is not null then
    return made;
  end if;
  select * into source from public.inventory_lines l where l.id = line for update;
  if source.id is null then
    raise exception 'That item isn''t there any more.';
  end if;
  if seen_version is not null and seen_version <> source.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if how_many is null or how_many < 1 or how_many >= source.qty then
    raise exception 'How many must be a whole number from 1 to %.', source.qty - 1;
  end if;
  perform set_config('grimoire.splitting', source.id::text, true);
  update public.inventory_lines set qty = source.qty - how_many where id = source.id;
  insert into public.inventory_lines (
    campaign_id, actor_id, location_id, library_entry_id, name, category, weight_coin, slots, stack, per_units,
    qty, how_got, cost, notes, item_data, source_pack_id, source_entry_id, charges_hidden, approval,
    identified, appears_as, noticed, revealed_fields)
  values (
    source.campaign_id, source.actor_id, source.location_id, null, source.name, source.category, source.weight_coin,
    source.slots, source.stack, source.per_units, how_many,
    case when source.how_got = 'given' and not private.is_gm(source.campaign_id) then 'found' else source.how_got end,
    source.cost, source.notes, source.item_data, source.source_pack_id, source.source_entry_id, source.charges_hidden,
    source.approval, source.identified, source.appears_as, source.noticed, source.revealed_fields)
  returning id into made;
  perform set_config('grimoire.splitting', '', true);
  return made;
end;
$$;
