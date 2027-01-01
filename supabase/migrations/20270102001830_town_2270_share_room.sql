-- A room at an inn is shared (#2270; docs/specs/town.md, TWN11, "Share"; L8, L9, L10, L15). Data and logic only: the
-- pop-ups come in a thread of their own.
--   1. public.town_room_shares: who shares a room that another character took (#2269). One open row a character, in all
--      towns. Every row stays: a share that ends is closed, an Undo marks it.
--      A SHARE COUNTS ONLY WHILE ITS ROOM IS LIVE (private.room_sharers asks both). A room that ends, for whatever reason,
--      takes its shares with it and writes nothing here; an Undo that opens the room again opens them too.
--      WHO MAY READ A ROW: the GM, the player of the one who shares, and the player of the one who pays.
--   2. public.share_town_room: the whole set of those who share, in one request with one Undo. public.leave_town_room: one
--      leaves.
--   3. WHAT NOBODY IS TOLD (L9, L10). A character who shares may have a room of their own, or share another. The one who
--      shares their room with them never learns it, by an answer, a row, a line, a refusal or a refused Undo:
--      * a room of their own stays, and the share stands beside it;
--      * the newer share ends the older one (private.end_share_of), and so does a room of their own taken later. A share
--        that ends so has the row of one who left, and its line is for the GM and the one who shared;
--      * that line is filed under an id of its own, the id of the row that ended the share, and not under the request. So
--        the Undo of the request neither counts it nor needs to read it, and private.end_undone_reopens puts the share
--        back; with no bed left it stays ended, and nothing says so;
--      * a line of one who leaves is for the GM and that one alone. The one who pays reads the circle gone, the same in
--        each of these cases.
--   4. The beds: `sleeps` of the room's row as it is now (private.town_inn), with the one who pays counted. All writes of
--      shares in a campaign wait for each other (private.lock_shares), so two at once never go past the beds.
--   5. The reads: `mine.sharers` and `shared` for a player, `id` and `sharers` of each sleeper for the GM.
-- Order of the locks: the room, then the shares, then private.lock_shares.
-- builds on (calls, replaces nothing): private.town_inn, private.inn_guest, private.town_where, private.town_names_to,
-- private.begin_coin_action (which only names the lines and asks for the request's id), private.tick_person.
-- Adds one table with its rules, and functions. Replaces three functions (same signature, settings and rights). Drops,
-- renames and deletes nothing; changes no row.

-- 1. Who shares ------------------------------------------------------------------------------------------------------------

create table public.town_room_shares (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  room_id uuid not null references public.town_rooms (id) on delete cascade,
  -- Who shares it; who pays is the room's own actor.
  actor_id uuid not null references public.actors (id) on delete cascade,
  began_seconds bigint not null,
  ended_seconds bigint,
  -- Open (null), or how it ended: the character left, or was taken out of the set. One who took another room, or shares
  -- another, `left` as well: the one who pays reads this row (3).
  ended_by text check (ended_by in ('left', 'out')),
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint town_room_shares_ended check ((ended_by is null) = (ended_seconds is null))
);
create unique index town_room_shares_one_open on public.town_room_shares (actor_id) where ended_by is null and not undone;
create index town_room_shares_actor on public.town_room_shares (actor_id);
create index town_room_shares_room on public.town_room_shares (room_id);
create index town_room_shares_campaign on public.town_room_shares (campaign_id);
create index town_room_shares_author on public.town_room_shares (created_by);

-- Whether the person asking plays the character who pays for this room.
create function private.is_my_room(the_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.town_rooms r where r.id = the_room and private.is_my_character(r.actor_id));
$$;
revoke execute on function private.is_my_room(uuid) from public, anon;
grant execute on function private.is_my_room(uuid) to authenticated, service_role;

alter table public.town_room_shares enable row level security;
revoke all on public.town_room_shares from anon, authenticated;
grant select, update on public.town_room_shares to authenticated;
grant select, insert, update, delete on public.town_room_shares to service_role;
create policy "town room shares: the GM, who shares and who pays" on public.town_room_shares
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id) or private.is_my_room(room_id));
-- Only an Undo writes through this one (private.town_room_shares_by_functions).
create policy "town room shares: an undo" on public.town_room_shares
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id) or private.is_my_room(room_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id) or private.is_my_room(room_id));

-- All writes of shares in one campaign, one after the other.
create function private.lock_shares(campaign uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('town_room_shares:' || campaign::text, 0));
$$;
revoke execute on function private.lock_shares(uuid) from public, anon, authenticated;

-- The characters who share this room now, the first to come first; none once the room is over.
create function private.room_sharers(the_room uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.actor_id order by s.created_at, s.actor_id), '{}')
  from public.town_room_shares s join public.town_rooms r on r.id = s.room_id
  where s.room_id = the_room and s.ended_by is null and not s.undone and r.ended_by is null and not r.undone;
$$;
revoke execute on function private.room_sharers(uuid) from public, anon, authenticated;

-- The beds of a room as its row says now; null when it says none, or is no longer there.
create function private.room_beds(the_room uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  taken public.town_rooms;
  tw public.places;
begin
  select * into taken from public.town_rooms r where r.id = the_room;
  select * into tw from public.places p where p.id = taken.town_id;
  return (
    select (r.value ->> 'sleeps')::integer from jsonb_array_elements(private.town_inn(tw, private.town_key_now(tw, taken.inn)) -> 'rooms') r(value)
    where r.value ->> 'ref' = taken.room limit 1
  );
end;
$$;
revoke execute on function private.room_beds(uuid) from public, anon, authenticated;

-- Whether one more character has a bed there: the one who pays has one, and each open share but `but` has one.
create function private.room_has_bed(the_room uuid, but uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.room_beds(the_room) >= 2 + (
    select count(*) from public.town_room_shares s where s.room_id = the_room and s.id <> but and s.ended_by is null and not s.undone
  ), false);
$$;
revoke execute on function private.room_has_bed(uuid, uuid) from public, anon, authenticated;

-- 3. What ends a share, unasked ----------------------------------------------------------------------------------------------

-- Closes the share that this character has open, as if they had left: `link`, the row that ended it (a newer share, or a
-- room of their own), is the id its line is filed under.
create function private.end_share_of(actor uuid, link uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  settings text[] := array['grimoire.request_id', 'grimoire.event_type', 'grimoire.event_reason', 'grimoire.reverting'];
  kept text[];
  open public.town_room_shares;
begin
  select * into open from public.town_room_shares s where s.actor_id = actor and s.ended_by is null and not s.undone for update;
  if open.id is null then
    return;
  end if;
  select array_agg(coalesce(current_setting(n.name, true), '') order by n.at) into kept from unnest(settings) with ordinality n(name, at);
  perform set_config('grimoire.request_id', link::text, true), set_config('grimoire.event_type', 'lodging.leaveRoom', true),
    set_config('grimoire.event_reason', jsonb_build_object('shared', jsonb_build_object('payer', (select r.actor_id from public.town_rooms r where r.id = open.room_id), 'who', actor))::text, true),
    set_config('grimoire.reverting', '', true);
  update public.town_room_shares s set ended_by = 'left',
    ended_seconds = coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = open.campaign_id), 0) where s.id = open.id;
  perform set_config(n.name, kept[n.at], true) from unnest(settings) with ordinality n(name, at);
end;
$$;
revoke execute on function private.end_share_of(uuid, uuid) from public, anon, authenticated;

-- An Undo took the row `link` back: the share that it had ended is open again while there is a bed. Else nothing, and
-- nobody is told.
create function private.end_undone_reopens(campaign uuid, link uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  was public.events;
  share public.town_room_shares;
  reverting text := coalesce(current_setting('grimoire.reverting', true), '');
  request text := coalesce(current_setting('grimoire.request_id', true), '');
begin
  perform private.lock_shares(campaign);
  select * into was from public.events e
  where e.request_id = link and e.campaign_id = campaign and e.target_table = 'town_room_shares' and e.reverts_event_id is null
    and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
  order by e.seq desc limit 1;
  select * into share from public.town_room_shares s where s.id = was.target_id and s.ended_by is not null and not s.undone for update;
  if share.id is null or not private.room_has_bed(share.room_id, share.id) or exists (
    select 1 from public.town_room_shares s where s.actor_id = share.actor_id and s.ended_by is null and not s.undone
  ) then
    return;
  end if;
  -- An id of its own again: private.undo_payment counts the lines of its Undo.
  perform set_config('grimoire.reverting', was.id::text, true), set_config('grimoire.request_id', gen_random_uuid()::text, true);
  update public.town_room_shares s set ended_by = null, ended_seconds = null where s.id = share.id;
  perform set_config('grimoire.reverting', reverting, true), set_config('grimoire.request_id', request, true);
end;
$$;
revoke execute on function private.end_undone_reopens(uuid, uuid) from public, anon, authenticated;

-- The rules of a row -------------------------------------------------------------------------------------------------------

create function private.town_room_share_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  -- Every write of a share is the character's own (L8): the campaign hears of the clock alone. Here, so an Undo has it too.
  perform set_config('grimoire.own_trade', 'on', true);
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.town_rooms r where r.id = new.room_id and r.campaign_id = new.campaign_id and r.actor_id <> new.actor_id)
      or not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id) then
      raise exception 'That room isn''t in this campaign.';
    end if;
    new.ended_by := null;
    new.ended_seconds := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['ended_by', 'ended_seconds', 'undone', 'updated_at', 'created_by'])
      is distinct from (to_jsonb(old) - array['ended_by', 'ended_seconds', 'undone', 'updated_at', 'created_by'])
    -- An account that is deleted leaves its rows with no author.
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (not reverting and (new.undone <> old.undone or (old.ended_by is not null and new.ended_by is distinct from old.ended_by))) then
    raise exception 'That can''t be changed.';
  end if;
  -- The later line of one who left is not always there for the person who undoes, so the row itself says it.
  if new.undone and not old.undone and old.ended_by is not null then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  if new.ended_by is null and not new.undone and (old.ended_by is not null or old.undone) then
    perform private.lock_shares(new.campaign_id);
    if not private.room_has_bed(new.room_id, new.id) then
      raise exception 'There is no free bed in that room now.';
    end if;
    -- As a new share would: the other one that they have since ends, and nobody is told.
    perform private.end_share_of(new.actor_id, new.id);
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.town_room_share_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.town_rooms_by_functions): only a function writes, or an Undo that puts back.
create function private.town_room_shares_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- A share taken back by an Undo opens the one that it ended; the Undo of that Undo ends it again (above).
create function private.town_room_share_undone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.end_undone_reopens(new.campaign_id, new.id);
  return null;
end;
$$;
revoke execute on function private.town_room_share_undone() from public, anon, authenticated;

-- The same for a room of their own that ended a share.
create function private.town_room_undone_shares() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.undone then
    perform private.end_undone_reopens(new.campaign_id, new.id);
  else
    perform private.lock_shares(new.campaign_id);
    perform private.end_share_of(new.actor_id, new.id);
  end if;
  return null;
end;
$$;
revoke execute on function private.town_room_undone_shares() from public, anon, authenticated;

-- Who reads a room's circles reads again: the one who pays, each one who shares, and the one whose row this is. No other
-- device hears of it. At the end, after every lock of the work.
create function private.room_share_told() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  the_room uuid := case when tg_table_name = 'town_rooms' then to_jsonb(new) ->> 'id' else to_jsonb(new) ->> 'room_id' end;
begin
  perform private.end_own_trade(new.campaign_id, t.owner_user_id)
  from (
    select distinct a.owner_user_id from public.actors a
    where a.owner_type = 'user' and a.owner_user_id is not null and (
      a.id = new.actor_id or a.id = (select r.actor_id from public.town_rooms r where r.id = the_room)
      or a.id in (select s.actor_id from public.town_room_shares s where s.room_id = the_room and s.ended_by is null and not s.undone)
    )
    order by a.owner_user_id
  ) t;
  return null;
end;
$$;
revoke execute on function private.room_share_told() from public, anon, authenticated;

create trigger town_room_share_rules before insert or update on public.town_room_shares
  for each row execute function private.town_room_share_rules();
create trigger town_room_shares_by_functions before insert or update on public.town_room_shares
  for each row execute function private.town_room_shares_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.town_room_shares
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.town_room_shares
  for each row execute function private.log_change();
create trigger town_room_share_undone after update on public.town_room_shares
  for each row when (new.undone and not old.undone) execute function private.town_room_share_undone();
create constraint trigger tick_campaign after insert or update or delete on public.town_room_shares
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create constraint trigger room_share_told after insert or update on public.town_room_shares
  deferrable initially deferred for each row execute function private.room_share_told();
create trigger town_room_undone_shares after update on public.town_rooms
  for each row when (new.undone <> old.undone) execute function private.town_room_undone_shares();
-- A room that ends or comes back is its sharers' news too.
create constraint trigger room_share_told after update on public.town_rooms
  deferrable initially deferred for each row execute function private.room_share_told();

-- Who reads a line: of the set (`lodging.shareRoom`), the one who pays, the one who shares, and the GM; of one who left,
-- that one and the GM (3). The line of an Undo follows the line it reverses.
create function private.log_audience_town_room_shares(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
language plpgsql stable security definer set search_path = '' as $$
declare
  this_row jsonb := coalesce(new_row, old_row);
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
begin
  if (case when reverting is null then current_setting('grimoire.event_type', true) = 'lodging.shareRoom'
    else exists (select 1 from public.events e where e.id = reverting and e.audience = 'group') end) then
    select array_agg(distinct a.owner_user_id) into readers from public.actors a
    where a.owner_type = 'user' and a.owner_user_id is not null
      and a.id in ((this_row ->> 'actor_id')::uuid, (select r.actor_id from public.town_rooms r where r.id = (this_row ->> 'room_id')::uuid));
    who_sees := case when readers is null then 'gm' else 'group' end;
    return;
  end if;
  select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a where a.id = (this_row ->> 'actor_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_town_room_shares(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('town_room_shares');
insert into public.logged_commands (name, level, gm_only) values ('lodging.shareRoom', 'simple', false), ('lodging.leaveRoom', 'simple', false);
insert into public.undoable_makings (name) values ('lodging.shareRoom');

-- 2. The two commands --------------------------------------------------------------------------------------------------------

-- The room `room` is shared by exactly these characters from now on: the new ones join, those who are gone leave. For the
-- one who took it, or the GM. Answers a row that it wrote, or null when nothing changed; the same request twice changes it
-- once. Who may join: a character in play who is in the same town, at the inn or not. One in another town, one who is not
-- in play and one who does not exist get one answer (L15).
-- no-canary: its only answer is the id of a row of the payer's own room.
create function public.share_town_room(campaign uuid, room uuid, sharers uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  taken public.town_rooms;
  before_now uuid[];
  wanted uuid[] := array(select distinct w.id from unnest(sharers) w(id) where w.id is not null);
  had uuid[];
  joining uuid[];
  beds integer;
  now_seconds bigint;
  one uuid;
  made uuid;
  wrote uuid[] := '{}';
begin
  select * into taken from public.town_rooms r where r.id = room and r.campaign_id = campaign;
  perform private.inn_guest(campaign, taken.actor_id);
  before_now := private.request_targets('town_room_shares');
  if cardinality(before_now) > 0 then
    return (select min(b.id::text)::uuid from unnest(before_now) b(id));
  end if;
  perform private.begin_coin_action('lodging.shareRoom');
  select * into taken from public.town_rooms r where r.id = room for update;
  perform 1 from public.town_room_shares s where (s.room_id = room or s.actor_id = any (wanted)) and s.ended_by is null and not s.undone order by s.id for update;
  perform private.lock_shares(campaign);
  if taken.ended_by is not null or taken.undone then
    raise exception 'That room isn''t taken now. Nothing changed.';
  end if;
  had := private.room_sharers(room);
  joining := array(select w.id from unnest(wanted) w(id) where w.id <> all (had) order by w.id);
  if exists (
    select 1 from unnest(joining) j(id)
    where j.id = taken.actor_id or not exists (
      select 1 from public.actors a cross join lateral private.town_where(campaign, a.id) w
      where a.id = j.id and a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active' and w.town = taken.town_id
    )
  ) then
    raise exception 'You can only share with a character who is in this town now.';
  end if;
  if cardinality(joining) > 0 then
    beds := private.room_beds(room);
    if beds is null then
      raise exception 'Nobody can share this room: it doesn''t say how many beds it has.';
    elsif 1 + cardinality(wanted) > beds then
      raise exception 'There aren''t enough beds in that room: it has %.', beds;
    end if;
  end if;
  select coalesce(c.seconds, 0) into now_seconds from public.campaign_clocks c where c.campaign_id = share_town_room.campaign;
  -- Each line names its own character alone: one who is taken out does not read who joined (L10).
  foreach one in array array(select h.id from unnest(had) h(id) where h.id <> all (wanted)) loop
    perform set_config('grimoire.event_reason', jsonb_build_object('shared', jsonb_build_object('payer', taken.actor_id, 'who', one))::text, true);
    update public.town_room_shares s set ended_by = 'out', ended_seconds = coalesce(now_seconds, 0)
    where s.room_id = room and s.actor_id = one and s.ended_by is null and not s.undone returning s.id into made;
    wrote := wrote || made;
  end loop;
  foreach one in array joining loop
    made := gen_random_uuid();
    perform private.end_share_of(one, made);
    perform set_config('grimoire.event_reason', jsonb_build_object('shared', jsonb_build_object('payer', taken.actor_id, 'who', one))::text, true);
    insert into public.town_room_shares (id, campaign_id, room_id, actor_id, began_seconds)
    values (made, campaign, room, one, coalesce(now_seconds, 0));
    wrote := wrote || made;
  end loop;
  perform private.end_coin_action();
  return (select min(w.id::text)::uuid from unnest(wrote) w(id));
end;
$$;
revoke execute on function public.share_town_room(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.share_town_room(uuid, uuid, uuid[]) to authenticated, service_role;

-- `actor` leaves the room `room` that another took. For their player, or the GM. Answers the share's row. A room that they
-- do not share, one that is over and one that does not exist get one answer.
-- no-canary: its only answer is the id of the character's own row.
create function public.leave_town_room(campaign uuid, actor uuid, room uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  payer uuid;
  wrote uuid;
begin
  before_now := private.request_targets('town_room_shares');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  perform private.begin_coin_action('lodging.leaveRoom');
  select r.actor_id into payer from public.town_rooms r where r.id = room and r.campaign_id = campaign and r.ended_by is null and not r.undone for share;
  perform set_config('grimoire.event_reason', jsonb_build_object('shared', jsonb_build_object('payer', payer, 'who', actor))::text, true);
  if payer is not null then
    update public.town_room_shares s
    set ended_by = 'left', ended_seconds = coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = leave_town_room.campaign), 0)
    where s.room_id = room and s.actor_id = actor and s.ended_by is null and not s.undone returning s.id into wrote;
  end if;
  if wrote is null then
    raise exception '% doesn''t share that room now.', guest.name;
  end if;
  perform private.end_coin_action();
  return wrote;
end;
$$;
revoke execute on function public.leave_town_room(uuid, uuid, uuid) from public, anon;
grant execute on function public.leave_town_room(uuid, uuid, uuid) to authenticated, service_role;

-- 5. The reads, and a room of their own ------------------------------------------------------------------------------------------

-- As there, and: `mine.sharers`, the characters who share the room that this one pays for; `shared`, the room that another
-- pays for and this one shares: { id, here, ref, name, payer, sharers }, `sharers` the others in it.
-- builds on: public.town_inn_for_players from 20270102001800_town_2269_rooms.sql
create or replace function public.town_inn_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  spot text;
  called text;
  inn jsonb;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select w.spot into spot from private.town_where(campaign, who) w;
  if spot is null or spot is distinct from entry_key then
    return null;
  end if;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  select n.name into called from private.town_names_to(tw, reader) n where n.entry_key = town_inn_for_players.entry_key and n.listed limit 1;
  if called is null then
    return null;
  end if;
  inn := private.town_inn(tw, entry_key);
  if inn is null then
    return null;
  end if;
  return (
    select jsonb_object_agg(k.part, coalesce((
      select jsonb_agg(jsonb_build_object('ref', r.value -> 'ref', 'item', case when r.value -> 'face' = 'null'::jsonb then r.value -> 'item' end,
        'name', r.value -> 'name', 'note', r.value -> 'note', 'per', r.value -> 'per', 'price', r.value -> 'price', 'sleeps', r.value -> 'sleeps') order by r.at)
      from jsonb_array_elements(inn -> k.part) with ordinality r(value, at) where private.inn_row_open(r.value)
    ), '[]'::jsonb))
    from (values ('rooms'), ('food')) k(part)
  ) || jsonb_build_object('name', called, 'pay', to_jsonb(private.lodging_pay(campaign)), 'mine', (
    select jsonb_build_object('id', t.id, 'here', t.town_id = tw.id and private.town_key_now(tw, t.inn) = entry_key, 'ref', t.room, 'name', t.name,
      'pay', t.pay, 'price', t.price, 'nights_ahead', t.nights_ahead, 'nights_slept', t.nights_slept, 'sharers', to_jsonb(private.room_sharers(t.id)))
    from public.town_rooms t where t.actor_id = who and t.ended_by is null and not t.undone
  ), 'shared', (
    -- How it is paid, the sum and the nights are not here (L9). The words of a room at an inn that is not named to them
    -- are not here either.
    select jsonb_build_object('id', t.id, 'here', n.here, 'ref', case when n.told then t.room end, 'name', case when n.told then t.name end,
      'payer', t.actor_id, 'sharers', to_jsonb(array_remove(private.room_sharers(t.id), who)))
    from public.town_room_shares s
    join public.town_rooms t on t.id = s.room_id and t.ended_by is null and not t.undone
    join public.places p on p.id = t.town_id
    cross join lateral (select private.town_key_now(p, t.inn) as at) k
    cross join lateral (select t.town_id = tw.id and k.at = entry_key as here,
      exists (select 1 from private.town_names_to(p, reader) l where l.entry_key = k.at and l.listed) as told) n
    where s.actor_id = who and s.ended_by is null and not s.undone
  ));
end;
$$;

-- As there, and for each sleeper the room's `id` and `sharers`, who shares it.
-- builds on: public.town_inn_for_gm from 20270102001800_town_2269_rooms.sql
create or replace function public.town_inn_for_gm(campaign uuid, town uuid, entry_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  tw public.places;
  inn jsonb;
begin
  if not private.is_gm(campaign) then
    return null;
  end if;
  select p.* into tw from public.places p
  where p.id = town and p.campaign_id = campaign and not p.undone and (p.settlement is not null or p.safety is not null);
  inn := private.town_inn(tw, entry_key);
  if inn is null then
    return null;
  end if;
  return inn || jsonb_build_object('pay', to_jsonb(private.lodging_pay(campaign)), 'sleepers', coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'actor_id', t.actor_id, 'sharers', to_jsonb(private.room_sharers(t.id)), 'ref', t.room, 'name', t.name, 'pay', t.pay, 'price', t.price,
      'nights_ahead', t.nights_ahead, 'nights_slept', t.nights_slept) order by t.created_at, t.id)
    from public.town_rooms t
    where t.town_id = tw.id and t.ended_by is null and not t.undone and private.town_key_now(tw, t.inn) = private.town_key_now(tw, entry_key)
  ), '[]'::jsonb));
end;
$$;

-- As there, and: the share that the character has ends. Nobody but them and the GM reads why.
-- no-canary: its only answer is the id of the character's own row.
-- builds on: public.take_town_room from 20270102001800_town_2269_rooms.sql
create or replace function public.take_town_room(campaign uuid, actor uuid, entry_key text, room text, pay_way text, seen_price jsonb, nights integer default 0) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors;
  made uuid;
  picked record;
  ahead integer := case when pay_way = 'inAdvance' then nights else 0 end;
  now_seconds bigint;
  had public.town_rooms;
begin
  guest := private.inn_guest(campaign, actor);
  made := private.made_by_request('town_rooms');
  if made is not null then
    return made;
  end if;
  if pay_way is null or not pay_way = any (private.lodging_pay(campaign)) then
    raise exception 'A room isn''t paid that way here.';
  elsif pay_way = 'inAdvance' and (nights is null or nights not between 1 and 99) then
    raise exception 'You can pay for 1 to 99 nights at a time.';
  end if;
  select * into picked from private.inn_row_for(campaign, actor, entry_key, 'rooms', room);
  perform private.pay_service(actor, 'lodging.takeRoom', picked.line -> 'price', seen_price, ahead,
    jsonb_build_object('name', left(picked.line ->> 'name', 120), 'pay', pay_way));
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = take_town_room.campaign;
  -- Until none is live: an Undo that this waited for may have opened the one before.
  loop
    select * into had from public.town_rooms t where t.actor_id = take_town_room.actor and t.ended_by is null and not t.undone;
    exit when had.id is null;
    if had.town_id = picked.town and had.inn = entry_key and had.room = take_town_room.room and (had.pay = pay_way or had.pay = 'inAdvance') then
      raise exception '% has that room already. You paid nothing.', guest.name;
    end if;
    update public.town_rooms t set ended_by = 'another', ended_seconds = coalesce(now_seconds, 0) where t.id = had.id and t.ended_by is null and not t.undone;
  end loop;
  insert into public.town_rooms (campaign_id, actor_id, town_id, inn, room, name, price, pay, nights_ahead, taken_seconds)
  values (campaign, actor, picked.town, entry_key, room, left(picked.line ->> 'name', 200), picked.line -> 'price', pay_way, ahead, coalesce(now_seconds, 0))
  returning id into made;
  -- They sleep in their own room from now on: a room that they shared is not theirs any more.
  perform private.lock_shares(campaign);
  perform private.end_share_of(actor, made);
  perform private.end_coin_action();
  return made;
end;
$$;
