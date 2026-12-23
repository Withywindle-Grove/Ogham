-- Issues #1092 and #1607: a request that arrives twice at the same moment applies once. A function that adds rows first
-- looks for what an earlier copy of its request made, but that look sees only what is already committed: two copies at
-- work at once both looked, both saw nothing and both applied. Now the look first takes a lock on the request, held to
-- the end of the transaction: the second copy waits there until the first is done, then finds what it made and gives
-- that back. No caller changes. public.create_campaign did not look at all; it now does (#1607).
--
-- What the lock can and cannot hold up:
--   - Its key is the person, the request id and the part of the request. So only copies of one call share it: another
--     request, another part of the same request and another person never wait on it.
--   - It adds no deadlock. Only copies of one call can wait on each other here, and they run the same steps on the same
--     rows in the same order: what one of them locked before the look, the other waits for before it reaches the look.
--   - A copy waits no longer than the first copy runs. A request with no id or no part takes no lock (the app always
--     sends both).
-- The looks become volatile (they were stable): a stable function reads with its caller's older view and would miss
-- what the first copy committed while this one waited.
--
-- private.repeated_request, the look for a change to one known row, takes no lock on purpose. Its callers read the row
-- before they look and give that row back on a repeat, so a copy that waited at the look would answer with the row as
-- it was before the change. They need none: the second copy waits on the row itself, and the row's trigger
-- (private.check_copy_version) or the purse's own lock then finds the repeat, or it writes the same values again.
-- Two callers did need one, because they use up fuel before they reach the light's row: public.refill_light and
-- public.refill_and_light now look with private.request_targets, at the pack line whose fuel they used.
--
-- builds on: private.made_by_request from 20261211160000_fix_1047_repeat_overlap_everywhere.sql
-- builds on: private.request_targets from 20261211160000_fix_1047_repeat_overlap_everywhere.sql
-- builds on: private.request_join_done from 20261211160000_fix_1047_repeat_overlap_everywhere.sql
-- builds on: public.create_campaign from 20261019140000_m1_create_campaign.sql
-- builds on: public.refill_light from 20261030230000_m5_party_groups.sql
-- builds on: public.refill_and_light from 20261030230000_m5_party_groups.sql
-- Adds the function private.hold_request. Replaces the three looks, each word for word but for the lock and `volatile`,
-- and public.create_campaign, public.refill_light and public.refill_and_light, word for word but for the look; the same
-- signatures and grants. Drops, renames and deletes nothing; changes no row and no access rule.
-- Tests: supabase/tests/db-1092-hold-request.test.ts and db-1607-new-campaign-once.test.ts.

-- Waits until no other copy of this call is at work, and keeps later ones waiting until this transaction ends.
create function private.hold_request() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
begin
  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    return;
  end;
  if request is null or part is null then
    return;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'request:' || coalesce((select auth.uid())::text, '') || ':' || request::text || ':' || part::text, 0));
end;
$$;
-- Called by the three looks alone, as their owner.
revoke execute on function private.hold_request() from public, anon, authenticated;

-- The row of a table this call (its request and part, from this person) made in another transaction.
create or replace function private.made_by_request(target_table text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  made uuid;
begin
  perform private.hold_request();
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

-- The rows of a table this call made or changed in another transaction: a repeat gives them back and changes nothing.
create or replace function private.request_targets(target_table text) returns uuid[]
language plpgsql volatile security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
begin
  perform private.hold_request();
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

-- Whether this request (its id, from this person) already changed anything in another transaction, and if it joined a
-- stack then, which line. The join functions run first in their command, so any earlier change of the same request is
-- an earlier try of the same command.
create or replace function private.request_join_done(out done boolean, out line uuid)
language plpgsql volatile security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  request uuid;
begin
  perform private.hold_request();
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

create or replace function public.create_campaign(campaign_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  new_campaign uuid;
begin
  if me is null then
    raise exception 'Sign in before creating a campaign.' using errcode = '42501';
  end if;

  -- The same request sent again gives back the campaign it made (#1607). A request with no id (an older device's) makes
  -- a campaign each time, as before.
  new_campaign := private.made_by_request('campaigns');
  if new_campaign is not null then
    return new_campaign;
  end if;

  -- Later, if the app is sold with GM and player licences: check for a GM licence here.

  if campaign_name is null or length(trim(campaign_name)) = 0 then
    raise exception 'Give the campaign a name.' using errcode = '22023';
  end if;

  insert into public.campaigns (name) values (trim(campaign_name)) returning id into new_campaign;
  insert into public.members (campaign_id, user_id, base_role) values (new_campaign, me, 'gm');
  return new_campaign;
end;
$$;

-- As in 20261030230000_m5_party_groups.sql, but for the look.
create or replace function public.refill_light(actor uuid, seen_version integer default null) returns public.character_lights
language plpgsql security invoker set search_path = '' as $$
declare
  found public.character_lights := private.light_of(actor);
  fuel uuid;
begin
  -- Every refill uses fuel from the pack, so the pack line an earlier copy of this call changed marks a repeat. It gives
  -- back the light as that copy left it.
  if cardinality(private.request_targets('inventory_lines')) > 0 then
    select * into found from public.character_lights l where l.id = found.id;
    return found;
  end if;
  if found.fuel_item is null or found.line_id is null or found.full_seconds is null then
    raise exception 'That light doesn''t take fuel.';
  end if;
  if not exists (
    select 1 from public.inventory_lines l
    where l.id = found.line_id and l.actor_id = actor and l.approval = 'approved' and l.qty >= 1
  ) then
    raise exception 'That light isn''t in their pack any more.';
  end if;
  fuel := private.fuel_line(actor, found.fuel_item);
  if fuel is null then
    raise exception 'There''s no fuel left in their pack.';
  end if;
  if seen_version is not null and seen_version <> found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  perform private.use_one(fuel);
  update public.inventory_lines l set needs_fuel = false, fuel_left_seconds = null
  where l.id = found.line_id and (l.needs_fuel or l.fuel_left_seconds is not null);
  update public.character_lights l
  set lit_at = private.clock_now(l.campaign_id), burn_seconds = l.full_seconds, left_seconds = null, out_at = null,
    version = coalesce(seen_version, l.version)
  where l.id = found.id
  returning * into found;
  if found.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return found;
end;
$$;

-- As in 20261030230000_m5_party_groups.sql, but for the look.
create or replace function public.refill_and_light(
  actor uuid,
  line uuid,
  light_type text,
  light_name text,
  burn_seconds bigint,
  warn_seconds bigint,
  fuel_item text,
  seen_version integer default null
) returns public.character_lights
language plpgsql security invoker set search_path = '' as $$
declare
  found public.character_lights := private.light_of(actor);
  carried public.inventory_lines;
  fuel uuid;
  kept bigint;
begin
  -- Every refill uses fuel from the pack, so the pack line an earlier copy of this call changed marks a repeat. It gives
  -- back the light as that copy left it.
  if cardinality(private.request_targets('inventory_lines')) > 0 then
    select * into found from public.character_lights l where l.id = found.id;
    return found;
  end if;
  if light_type is null or length(trim(light_type)) not between 1 and 200 or light_name is null or length(trim(light_name)) not between 1 and 200 then
    raise exception 'Which light?';
  end if;
  if burn_seconds is null or burn_seconds < 1 or (warn_seconds is not null and warn_seconds < 0)
    or fuel_item is null or length(trim(fuel_item)) not between 1 and 200 then
    raise exception 'That light doesn''t take fuel.';
  end if;
  select * into carried from public.inventory_lines l where l.id = line;
  if carried.id is null or carried.actor_id is distinct from actor or carried.approval <> 'approved' or carried.qty < 1 then
    raise exception 'That light isn''t in their pack any more.';
  end if;
  if found.lit_at is not null and found.line_id = line then
    raise exception 'That light is already lit.';
  end if;
  fuel := private.fuel_line(actor, trim(fuel_item));
  if fuel is null then
    raise exception 'There''s no fuel left in their pack.';
  end if;
  if seen_version is not null and seen_version <> found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  perform private.use_one(fuel);
  if found.line_id is not null and found.line_id <> line and found.fuel_item is not null and not found.consumed then
    kept := case
      when found.lit_at is not null and found.burn_seconds is not null
        then greatest(1, found.lit_at + found.burn_seconds - private.clock_now(found.campaign_id))
      else found.left_seconds end;
    if kept is not null then
      update public.inventory_lines l set fuel_left_seconds = kept
      where l.id = found.line_id and l.fuel_left_seconds is distinct from kept;
    end if;
  end if;
  update public.inventory_lines l set needs_fuel = false, fuel_left_seconds = null
  where l.id = line and (l.needs_fuel or l.fuel_left_seconds is not null);
  update public.character_lights l
  set line_id = line, type_id = trim(light_type), name = trim(light_name), lit_at = private.clock_now(l.campaign_id),
    burn_seconds = refill_and_light.burn_seconds, full_seconds = refill_and_light.burn_seconds,
    warn_seconds = refill_and_light.warn_seconds, left_seconds = null, consumed = false,
    fuel_item = trim(refill_and_light.fuel_item), out_at = null,
    keep_lit = case when l.type_id is distinct from trim(light_type) then false else l.keep_lit end,
    version = coalesce(seen_version, l.version)
  where l.id = found.id
  returning * into found;
  if found.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return found;
end;
$$;
