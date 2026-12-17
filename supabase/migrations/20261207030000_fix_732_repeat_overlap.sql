-- Issue #732: a request sent twice under one request id applies once, even when the two copies overlap.
-- private.repeated_request counted a line as a repeat only when it was written before this transaction began
-- (`created_at < now()`), to leave out the lines this transaction writes itself. A copy whose own transaction began
-- before its original wrote its line, then waited for the original's lock, read that line as its own and applied again.
-- Now a line also counts when any other transaction wrote it; the lines this transaction wrote itself (in a
-- subtransaction too) still never count, so one request may still change one row more than once.
-- builds on: private.repeated_request from 20261029160000_m5_intents.sql
-- builds on: public.purse_add from 20261114090000_dec_6b_purse_commands.sql
-- builds on: public.purse_remove from 20261114090000_dec_6b_purse_commands.sql
-- builds on: public.purse_spend from 20261114090000_dec_6b_purse_commands.sql
-- Adds private.written_here. Replaces private.repeated_request with the same signature and grants, and one change (the
-- line above). Replaces public.purse_add, public.purse_remove and public.purse_spend word for word but for the comment
-- on their lock, which named the gap closed here. Adds, drops, renames and deletes nothing; changes no row and no
-- access rule.

-- Whether this transaction wrote a row, itself or in one of its subtransactions (a plpgsql block with an exception
-- clause writes under a subtransaction's id), from the row's writer (its xmin). A row this transaction can see whose
-- writer is still at work can only be its own. The writer's full id is read as the one nearest this transaction's, so
-- this is for rows written since this transaction began. False while this transaction has written nothing.
create function private.written_here(writer xid) returns boolean
language sql set search_path = '' as $$
  select coalesce(
    pg_catalog.pg_xact_status(
      (t.top + ((writer::text::bigint - t.top % 4294967296) + 6442450944) % 4294967296 - 2147483648)::text::xid8
    ) = 'in progress',
    false)
  from (select pg_catalog.pg_current_xact_id_if_assigned()::text::bigint as top) t;
$$;
revoke execute on function private.written_here(xid) from public, anon, authenticated;

-- Whether this request (its id and part, from this person) already changed this row in another transaction: a
-- repeat. Only tags that say which part they are count (older devices' tags don't). A line written before this
-- transaction began counts; so does one written since by any other transaction (#732), so a copy that began before its
-- original wrote its line, then waited for its lock, still reads it as a repeat. (The case tests the time first:
-- private.written_here reads only lines written since this transaction began.)
create or replace function private.repeated_request(target_table text, target uuid) returns boolean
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
    return false;
  end;
  if request is null or part is null or target is null then
    return false;
  end if;
  return exists (
    select 1 from public.events e
    where e.request_id = request and e.request_part = part and e.target_table = repeated_request.target_table
      and e.target_id = target and e.actor_user_id is not distinct from (select auth.uid())
      and case when e.created_at < now() then true else not private.written_here(e.xmin) end
  );
end;
$$;
revoke execute on function private.repeated_request(text, uuid) from public, anon;
grant execute on function private.repeated_request(text, uuid) to authenticated, service_role;

-- The purse commands, as 20261114090000_dec_6b_purse_commands.sql made them, with their lock's comment brought up to
-- what the check now guarantees.


-- The GM gives coin (from outside play) to a character's purse or the Party stash. Never to another person's draft.
create or replace function public.purse_add(campaign uuid, actor uuid, location uuid, coins jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.purses := private.purse_of(campaign, actor, location);
begin
  if p.id is null or not private.is_gm(p.campaign_id) or (p.actor_id is not null and private.is_others_draft(p.actor_id)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.begin_coin_action('purse.add');
  -- Locked before the repeat check, so a retry arriving while its original is still at work waits and then reads as a
  -- repeat, even one whose own transaction began first (private.repeated_request counts the lines any other
  -- transaction wrote, #732): the same request changes the purse once.
  perform private.lock_purses(array[p.id]);
  if not private.repeated_request('purses', p.id) then
    perform private.change_purse(private.purse_now(p.id), coins, 1);
  end if;
  perform private.end_coin_action();
end;
$$;
revoke execute on function public.purse_add(uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.purse_add(uuid, uuid, uuid, jsonb) to authenticated, service_role;

-- The GM takes coin out of play, from a character's purse or the Party stash.
create or replace function public.purse_remove(campaign uuid, actor uuid, location uuid, coins jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.purses := private.purse_of(campaign, actor, location);
begin
  if p.id is null or not private.is_gm(p.campaign_id) or (p.actor_id is not null and private.is_others_draft(p.actor_id)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.begin_coin_action('purse.remove');
  -- Locked before the repeat check, so a retry arriving while its original is still at work waits and then reads as a
  -- repeat, even one whose own transaction began first (private.repeated_request counts the lines any other
  -- transaction wrote, #732): the same request changes the purse once.
  perform private.lock_purses(array[p.id]);
  if not private.repeated_request('purses', p.id) then
    perform private.change_purse(private.purse_now(p.id), coins, -1);
  end if;
  perform private.end_coin_action();
end;
$$;
revoke execute on function public.purse_remove(uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.purse_remove(uuid, uuid, uuid, jsonb) to authenticated, service_role;

-- A player spends from their own character's purse: the coin leaves play. `what_for` is optional, kept in the line.
create or replace function public.purse_spend(campaign uuid, actor uuid, coins jsonb, what_for text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.purses := private.purse_of(campaign, actor, null);
begin
  if p.id is null or not private.owns_purse(p) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.begin_coin_action('purse.spend');
  -- Locked before the repeat check, so a retry arriving while its original is still at work waits and then reads as a
  -- repeat, even one whose own transaction began first (private.repeated_request counts the lines any other
  -- transaction wrote, #732): the same request changes the purse once.
  perform private.lock_purses(array[p.id]);
  if not private.repeated_request('purses', p.id) then
    perform set_config('grimoire.event_reason', coalesce(left(trim(what_for), 500), ''), true);
    perform private.change_purse(private.purse_now(p.id), coins, -1);
  end if;
  perform private.end_coin_action();
end;
$$;
revoke execute on function public.purse_spend(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.purse_spend(uuid, uuid, jsonb, text) to authenticated, service_role;
