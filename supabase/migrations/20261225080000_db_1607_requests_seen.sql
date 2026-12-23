-- Issue #1607: a request sent twice at the same moment under one request id applies once, for public.add_party_xp and
-- public.create_campaign. A repeat is found by a look in the log (private.made_by_request), and that look sees only what
-- is already committed: two copies at work at once both looked, both saw nothing and both wrote a line of party XP.
-- public.create_campaign did not look at all. Each now first writes its request in private.requests_seen, whose key
-- makes the second copy wait for the first; it then looks, and gives back what the first one made.
-- builds on: public.add_party_xp from 20261212020000_lu7b_834_spell_book_guard.sql
-- builds on: public.create_campaign from 20261019140000_m1_create_campaign.sql
-- Adds the table private.requests_seen and the function private.first_time. Replaces the two functions with the same
-- signatures and grants, each word for word but for the look above and, in add_party_xp, private.stock_trim in place of
-- the one-argument btrim new migrations may not use: words that are only blanks the app trims (a no-break space, a tab)
-- are refused as empty, as the app refuses them. Drops, renames and deletes nothing; changes no row and no access rule.
-- Tests: supabase/tests/db-1607-requests-seen.test.ts.

-- The requests these functions have begun: who sent it, its id, and which part of it for which table. Bookkeeping, not
-- game data: a row matters only while a copy of its request may still be on its way, and the log finds a later repeat
-- without it. So rows older than 7 days may be deleted; nothing deletes them yet. No read rule and no grant: only the
-- database's own functions reach it.
create table private.requests_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  request_id uuid not null,
  part text not null, -- the table it writes and the request's part: "party_xp_lines:0"
  created_at timestamptz not null default now(),
  primary key (user_id, request_id, part)
);
alter table private.requests_seen enable row level security;
revoke all on private.requests_seen from public, anon, authenticated;

-- Marks this request (its id and part, from this person) as begun, for one table it writes; answers whether it was the
-- first. A second copy waits here until the first one's transaction ends: if that one was refused, its mark went with
-- it and this copy is the first. Call it before private.made_by_request, in a statement of its own, so that look sees
-- what the first copy wrote. A request with no id, no part or no person is always the first: nothing tells its copies
-- apart.
create function private.first_time(part text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  me uuid := (select auth.uid());
  request uuid;
  request_part integer;
begin
  begin
    request := (tag ->> 'requestId')::uuid;
    request_part := (tag ->> 'part')::integer;
  exception when others then
    return true;
  end;
  if me is null or request is null or request_part is null then
    return true;
  end if;
  insert into private.requests_seen (user_id, request_id, part)
  values (me, request, first_time.part || ':' || request_part)
  on conflict do nothing;
  return found;
end;
$$;
revoke execute on function private.first_time(text) from public, anon, authenticated;

create or replace function public.add_party_xp(campaign uuid, source text, amount integer, what text,
  from_kind text default null, from_ref text default null)
returns public.party_xp_lines
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
  found public.party_xp_lines;
  kind text := nullif(private.stock_trim(coalesce(add_party_xp.from_kind, '')), '');
  ref text := nullif(private.stock_trim(coalesce(add_party_xp.from_ref, '')), '');
  treasure public.inventory_lines;
  units integer;
  earlier integer;
begin
  -- First of all: a second copy of this request waits here until the first is done, then finds its line (#1607).
  perform private.first_time('party_xp_lines');
  made := private.made_by_request('party_xp_lines');
  if made is not null then
    select * into found from public.party_xp_lines l where l.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(add_party_xp.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if add_party_xp.amount is null or add_party_xp.amount < 0 or add_party_xp.amount > 10000000 then
    raise exception 'Party XP is a whole number from 0 to 10,000,000.';
  end if;
  if length(private.stock_trim(coalesce(add_party_xp.what, ''))) = 0 then
    raise exception 'Say what the XP is for.';
  end if;
  if length(private.stock_trim(add_party_xp.what)) > 200 then
    raise exception 'Say what the XP is for in 200 characters or fewer.';
  end if;
  if coalesce(add_party_xp.source, '') !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$' then
    raise exception 'That isn''t a source of XP.';
  end if;
  if (nullif(private.stock_trim(coalesce(add_party_xp.from_kind, '')), '') is null) <> (nullif(private.stock_trim(coalesce(add_party_xp.from_ref, '')), '') is null)
    or coalesce(nullif(private.stock_trim(add_party_xp.from_kind), ''), 'none') !~ '^[a-z][a-z_]{0,39}$'
    or length(private.stock_trim(coalesce(add_party_xp.from_ref, ''))) > 200 then
    raise exception 'Say what the XP came from, or leave it out.';
  end if;
  -- A treasure the party has as an inventory line is counted by its units: those not counted yet. The line is locked,
  -- so two devices can't count the same units.
  if add_party_xp.source = 'treasure' and kind = 'inventory_line' and ref ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then
    select * into treasure from public.inventory_lines l
    where l.id = ref::uuid and l.campaign_id = add_party_xp.campaign for update;
  end if;
  if treasure.id is not null then
    units := treasure.qty - private.units_counted(treasure.id);
    if units < 1 then
      raise exception 'That treasure has been counted already.';
    end if;
    -- The line's second count and later ones are named after it ("<line>#2"): the unique index keeps one line a count.
    select count(*) into earlier from public.party_xp_lines l
    where l.campaign_id = add_party_xp.campaign and l.source = 'treasure' and l.from_kind = kind
      and split_part(l.from_ref, '#', 1) = ref;
    if earlier > 0 then
      ref := ref || '#' || (earlier + 1);
    end if;
  elsif add_party_xp.source = 'treasure' and kind is not null and exists (
    select 1 from public.party_xp_lines l
    where l.campaign_id = add_party_xp.campaign and l.source = 'treasure' and l.from_kind = kind
      and l.from_ref = ref and not l.undone
  ) then
    raise exception 'That treasure has been counted already.';
  end if;
  insert into public.party_xp_lines (campaign_id, source, amount, what, from_kind, from_ref)
  values (add_party_xp.campaign, add_party_xp.source, add_party_xp.amount, add_party_xp.what,
    kind, ref)
  returning * into found;
  if treasure.id is not null then
    insert into public.party_xp_counts (xp_line_id, line_id, campaign_id, units)
    values (found.id, treasure.id, found.campaign_id, units);
  end if;
  return found;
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

  -- A second copy of this request waits here until the first is done, then gives back the campaign it made (#1607).
  -- A request with no id (an older device's) makes a campaign each time, as before.
  perform private.first_time('campaigns');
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
