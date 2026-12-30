-- Where each character is in a town, and Move on (#2245, TWN 5; docs/specs/town.md, TWN2; L3, L15).
--   1. public.character_settlements: the settlement a character is in and the place there (`spot`). One live row a
--      character. A move closes it ('moved') and opens the next, so Undo marks one undone and opens the other again;
--      nothing is removed. No row is written until somebody moves (private.characters_in_towns).
--      WHO MAY READ IT: the GM all of it, a player the rows of their own characters. Everybody else's place comes from
--      public.town_whereabouts alone.
--   2. private.went_without: the party left on an expedition and this character stayed in the town.
--   3. private.characters_in_towns: who is in which town. A character with no row reads as on the page of the town where
--      their group's last expedition ended.
--   4. private.town_names_to: what one player can name in a town: private.town_names, the places that the GM's moves named
--      to them, and the place where their own character stands.
--   5. public.town_whereabouts: the read. A player reads the characters in the towns of their own, each one's place only
--      where it is named to them, and nothing says that one was left out (L3).
--   6. public.move_in_town: a player moves their own characters, the GM any. No time passes. A place that the player cannot
--      name gets the answer of one that does not exist (L15).
--   7. A character who stays in a town reads nothing by the party's group (private.in_my_group, private.group_read_as),
--      gets none of its log lines (private.group_readers), and is in none of its votes and suggestions
--      (private.scene_voters, private.scene_player_group).
--   8. The kind of a write (private.tick_campaign_row): a character's move in a town is the place's, a change to what a
--      shop holds or asks (public.town_shop_marks, #2257) the clock's.
-- Adds one table with its rules, and functions; replaces six functions (same signatures, settings and rights). Drops,
-- renames and deletes nothing; changes no stored row.

-- 1. --------------------------------------------------------------------------------------------------------------------

create table public.character_settlements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The settlement: a place of the campaign.
  place_id uuid not null references public.places (id) on delete cascade,
  -- The place there: a key of private.town_names, by the id it had then. Null: the town's own page.
  spot text check (length(spot) between 1 and 440),
  -- The GM's move named the place to the character's player, who could not name it before.
  named_by_move boolean not null default false,
  -- The clock at the arrival, and the expedition that brought the character to the town.
  arrived_seconds bigint not null,
  expedition_id uuid references public.expeditions (id) on delete set null,
  -- Live (null), or closed: went to another place, or on an expedition.
  left_by text check (left_by in ('moved', 'expedition')),
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index character_settlements_one_live on public.character_settlements (actor_id) where left_by is null and not undone;
create index character_settlements_actor on public.character_settlements (actor_id, place_id);
create index character_settlements_campaign on public.character_settlements (campaign_id);
create index character_settlements_place on public.character_settlements (place_id);
create index character_settlements_expedition on public.character_settlements (expedition_id);
create index character_settlements_author on public.character_settlements (created_by);

alter table public.character_settlements enable row level security;
revoke all on public.character_settlements from anon, authenticated;
grant select, update on public.character_settlements to authenticated;
grant select, insert, update, delete on public.character_settlements to service_role;

-- Whether the character is the reader's own.
create function private.is_my_character(actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.actors a
    where a.id = actor and a.owner_type = 'user' and a.owner_user_id = (select auth.uid()) and private.is_member(a.campaign_id)
  );
$$;
revoke execute on function private.is_my_character(uuid) from public, anon;
grant execute on function private.is_my_character(uuid) to authenticated, service_role;

create policy "character settlements: the GM, and each player their own" on public.character_settlements
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
-- Only an Undo writes through this one (private.character_settlements_by_functions).
create policy "character settlements: an undo" on public.character_settlements
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));

create function private.character_settlement_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.left_by := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['left_by', 'undone', 'updated_at', 'created_by', 'expedition_id'])
      is distinct from (to_jsonb(old) - array['left_by', 'undone', 'updated_at', 'created_by', 'expedition_id'])
    -- An account or an expedition that is deleted leaves the row without it.
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (new.expedition_id is distinct from old.expedition_id and new.expedition_id is not null)
    or (not reverting and (new.undone <> old.undone or (old.left_by is not null and new.left_by is distinct from old.left_by))) then
    raise exception 'That can''t be changed.';
  end if;
  -- What came after goes first: a move that closed this one, or an expedition that left. Without the second, one who stayed
  -- could undo their way into its group.
  if reverting and new.undone and not old.undone and (old.left_by is not null or exists (
    select 1 from public.expeditions x where x.campaign_id = new.campaign_id and not x.undone and x.created_at > new.created_at
  )) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  if reverting and new.left_by is null and not new.undone and exists (
    select 1 from public.character_settlements s where s.actor_id = new.actor_id and s.id <> new.id and s.left_by is null and not s.undone
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.character_settlement_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.shop_stock_by_functions): a write straight through the API is refused, unless it
-- is an Undo that puts things back.
create function private.character_settlements_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger character_settlement_rules before insert or update on public.character_settlements
  for each row execute function private.character_settlement_rules();
create trigger character_settlements_by_functions before insert or update on public.character_settlements
  for each row execute function private.character_settlements_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.character_settlements
  for each row execute function private.refuse_when_retired();
create constraint trigger tick_campaign after insert or update or delete on public.character_settlements
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create trigger log_change after insert or update on public.character_settlements
  for each row execute function private.log_change();

-- A line of a move is for the GM and the character's own player: to anybody else it would tell the place (L3).
create function private.log_audience_character_settlements(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_character_settlements(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('character_settlements');
insert into public.logged_commands (name, level, gm_only) values ('town.moveTo', 'simple', false);
insert into public.undoable_makings (name) values ('town.moveTo');

-- 2. --------------------------------------------------------------------------------------------------------------------

-- Whether the party left on an expedition after the one that brought this character to the town, and without them. Only an
-- expedition changes the answer for a character, never a move in the town: a move takes `expedition_id` along.
create function private.went_without(here public.character_settlements) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select x.id is distinct from (here).expedition_id and not ((here).actor_id = any (x.who_went))
    from public.expeditions x
    where x.campaign_id = (here).campaign_id and not x.undone
    order by x.created_at desc, x.id desc
    limit 1
  ), false);
$$;
revoke execute on function private.went_without(public.character_settlements) from public, anon, authenticated;

-- 3. --------------------------------------------------------------------------------------------------------------------

-- Every character of the campaign that is in a town, and where. A live row counts until an expedition takes the character
-- along. With none that counts: the town where the newest expedition ended for the character's group, on its own page. An
-- expedition under way: those who are on it are in no town of this kind, for the party moves as one there.
create function private.characters_in_towns(campaign uuid)
returns table (actor_id uuid, owner_user_id uuid, town_id uuid, spot text, expedition_id uuid)
language sql stable security definer set search_path = '' as $$
  with cast_now as materialized (
    select a.id, case when a.owner_type = 'user' then a.owner_user_id end as owner, coalesce(m.group_number, 1) as group_number,
      a.created_at, s.id as row_id, s.place_id, s.spot, s.expedition_id
    from public.actors a
    left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
    left join public.character_settlements s on s.actor_id = a.id and s.left_by is null and not s.undone
      and exists (select 1 from public.places p where p.id = s.place_id and not p.undone)
      and not exists (
        select 1 from public.expeditions x
        where x.campaign_id = a.campaign_id and not x.undone and a.id = any (x.who_went) and (x.ended_at is null or x.created_at > s.created_at)
      )
    where a.campaign_id = characters_in_towns.campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ), newest as materialized (
    select x.id, x.ended_at from public.expeditions x
    where x.campaign_id = characters_in_towns.campaign and not x.undone
    order by x.created_at desc, x.id desc
    limit 1
  ), ended_in as materialized (
    select g.group_number, n.id as expedition_id, (private.town_of_group(characters_in_towns.campaign, g.group_number)).id as town_id
    from newest n
    cross join (select distinct c.group_number from cast_now c where c.row_id is null) g
    where n.ended_at is not null
  )
  select c.id, c.owner, coalesce(c.place_id, e.town_id), c.spot, case when c.row_id is not null then c.expedition_id else e.expedition_id end
  from cast_now c
  left join ended_in e on c.row_id is null and e.group_number = c.group_number
  where coalesce(c.place_id, e.town_id) is not null
  order by c.created_at, c.id;
$$;
revoke execute on function private.characters_in_towns(uuid) from public, anon, authenticated;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- A key of a town's list with the id that its place has now.
create function private.town_key_now(the_town public.places, entry_key text) returns text
language sql stable security definer set search_path = '' as $$
  select case when left(town_key_now.entry_key, 6) = 'place:' and (the_town).pack_id is not null
    then 'place:' || coalesce(private.place_id_now((the_town).pack_id, substr(town_key_now.entry_key, 7)), substr(town_key_now.entry_key, 7))
    else town_key_now.entry_key end;
$$;
revoke execute on function private.town_key_now(public.places, text) from public, anon, authenticated;

-- The town as if the eyes of these rows were open too: private.town_names of it then names them by its own rules.
create function private.town_with_open(the_town public.places, entry_keys text[]) returns public.places
language plpgsql stable security definer set search_path = '' as $$
declare
  one text;
  said text;
  with_key public.places := the_town;
begin
  with_key.key_shown := true;
  foreach one in array coalesce(entry_keys, '{}') loop
    said := null;
    if left(one, 4) = 'key:' then
      -- A printed line of the key has no eye of its own: its words are in the key.
      continue when the_town.key_shown;
      select n.name into said from private.town_names(with_key) n where n.entry_key = one;
      continue when said is null;
    end if;
    the_town.town := coalesce(the_town.town, '{}'::jsonb) || jsonb_build_object(one,
      coalesce(the_town.town -> one, '{}'::jsonb) || '{"shown": true}'::jsonb || case when said is null then '{}'::jsonb else jsonb_build_object('name', said) end);
  end loop;
  return the_town;
end;
$$;
revoke execute on function private.town_with_open(public.places, text[]) from public, anon, authenticated;

-- What this player can name in a town, in the shape of private.town_names. `reader` null: what every player can.
create function private.town_names_to(the_town public.places, reader uuid)
returns table (entry_key text, name text, map_number text, in_key boolean, listed boolean, shop boolean, service boolean, common boolean)
language sql stable security definer set search_path = '' as $$
  select n.* from private.town_names(private.town_with_open(the_town, array(
    select distinct private.town_key_now(the_town, s.spot)
    from public.character_settlements s
    join public.actors a on a.id = s.actor_id and a.owner_type = 'user' and a.owner_user_id = town_names_to.reader
    where s.place_id = (the_town).id and s.spot is not null and not s.undone and (s.named_by_move or s.left_by is null)
  ))) n;
$$;
revoke execute on function private.town_names_to(public.places, uuid) from public, anon, authenticated;

-- 5. --------------------------------------------------------------------------------------------------------------------

-- Who is where. The GM reads every character in a town, by the pack's own names. A player reads the characters in the
-- towns where one of their own is; `entry_key`, `place_name` and `map_number` are null on the town's own page and at a place
-- that is not named to them, and nothing tells the two apart (L3). `town_name`: the players' name, once the town was shown.
-- `as_player`: the GM reads as one (C15f).
create function public.town_whereabouts(campaign uuid, as_player uuid default null)
returns table (actor_id uuid, town_id uuid, town_name text, entry_key text, place_name text, map_number text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  gm boolean := private.is_gm(town_whereabouts.campaign);
  reader uuid := coalesce(town_whereabouts.as_player, (select auth.uid()));
begin
  if not private.is_member(town_whereabouts.campaign) or (town_whereabouts.as_player is not null and not (gm and exists (
    select 1 from public.members m where m.campaign_id = town_whereabouts.campaign and m.user_id = town_whereabouts.as_player
  ))) then
    return;
  end if;
  if gm and town_whereabouts.as_player is null then
    return query
    select c.actor_id, t.id, t.name, k.now_key, coalesce(e.data ->> 'name', h.data ->> 'name', t.town -> k.now_key ->> 'name'),
      coalesce(e.data ->> 'key', h.data ->> 'key')
    from private.characters_in_towns(town_whereabouts.campaign) c
    join public.places t on t.id = c.town_id
    cross join lateral (select private.town_key_now(t, c.spot) as now_key) k
    left join lateral private.location_now(t.pack_id, substr(k.now_key, 7)) e on left(k.now_key, 6) = 'place:'
    left join public.library_entry_secrets h on h.id = e.id;
    return;
  end if;
  return query
  with everyone as materialized (
    select * from private.characters_in_towns(town_whereabouts.campaign)
  ), towns as materialized (
    select t as town, exists (select 1 from everyone c where c.town_id = t.id and c.spot is not null) as has_places
    from public.places t
    where t.id in (select c.town_id from everyone c where c.owner_user_id = reader)
  ), named as materialized (
    select (w.town).id as town_id, n.entry_key, n.name, n.map_number
    from towns w
    cross join lateral private.town_names_to(w.town, reader) n
    where w.has_places and not n.common
  )
  select c.actor_id, c.town_id,
    case when exists (
      select 1 from public.group_places gp
      join public.expeditions x on x.id = gp.expedition_id and not x.undone
      where gp.place_id = c.town_id and not gp.undone and private.visit_shown(gp.id)
    ) then private.plain_link_text(coalesce(nullif((w.town).players_name, ''), (w.town).name)) end,
    n.entry_key, n.name, n.map_number
  from everyone c
  join towns w on (w.town).id = c.town_id
  left join named n on n.town_id = c.town_id and n.entry_key = private.town_key_now(w.town, c.spot);
end;
$$;
revoke execute on function public.town_whereabouts(uuid, uuid) from public, anon;
grant execute on function public.town_whereabouts(uuid, uuid) to authenticated, service_role;

-- 6. --------------------------------------------------------------------------------------------------------------------

-- The characters `who` go to `spot` (null: the town's own page). Answers the rows it made: none for one who is there
-- already. The clock stays. One request moves once.
create function public.move_in_town(campaign uuid, who uuid[], spot text default null) returns setof public.character_settlements
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  gm boolean := private.is_gm(move_in_town.campaign);
  before_now uuid[];
  town public.places;
  towns uuid[];
  goal text;
  now_seconds bigint;
  one record;
  made public.character_settlements;
begin
  if not private.is_member(move_in_town.campaign) or cardinality(coalesce(who, '{}')) = 0 or exists (
    select 1 from unnest(who) w(id)
    where not exists (
      select 1 from public.actors a
      where a.id = w.id and a.campaign_id = move_in_town.campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
        and (gm or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid())))
    )
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Two moves of one character wait for each other, in one order.
  perform 1 from public.actors a where a.id = any (who) order by a.id for no key update;
  before_now := private.request_targets('character_settlements');
  if cardinality(before_now) > 0 then
    return query select s.* from public.character_settlements s where s.id = any (before_now) and s.campaign_id = move_in_town.campaign and s.actor_id = any (who) and s.left_by is null and not s.undone;
    return;
  end if;

  select array_agg(distinct c.town_id), count(*) into towns, now_seconds
  from private.characters_in_towns(move_in_town.campaign) c where c.actor_id = any (who);
  if now_seconds <> (select count(distinct w.id) from unnest(who) w(id)) then
    raise exception 'Only a character in a town can go there.';
  end if;
  if cardinality(towns) > 1 then
    raise exception 'Those characters aren''t in the same town.';
  end if;
  select * into town from public.places p where p.id = towns[1];

  if move_in_town.spot is not null then
    goal := private.town_key_now(town, move_in_town.spot);
    if not gm then
      -- L15: a place that is hidden and one that does not exist get this one answer.
      if not exists (select 1 from private.town_names_to(town, (select auth.uid())) n where n.entry_key = goal and not n.common) then
        raise exception 'You don''t know that place.';
      end if;
    elsif goal ~ '^(service|lodging):' or not (
      coalesce(town.town ? goal, false)
      or (left(goal, 6) = 'place:' and exists (
        select 1 from private.place_chain_whole(town.pack_id, substr(goal, 7)) c
        join private.location_now(town.pack_id, town.pack_entry_id) t on t.pack_entry_id = (c.entry).pack_entry_id
        where c.depth > 0
      ))
      or exists (select 1 from private.town_names(private.town_with_open(town, array[goal])) n where left(goal, 4) = 'key:' and n.entry_key = goal)
    ) then
      raise exception 'That place isn''t in this town.';
    elsif not exists (select 1 from private.town_names(private.town_with_open(town, array[goal])) n where n.entry_key = goal) then
      raise exception 'Players have no name for that place yet. Give it a name for players first.';
    end if;
  end if;

  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = move_in_town.campaign;
  for one in
    select c.actor_id, c.owner_user_id, c.expedition_id, c.spot from private.characters_in_towns(move_in_town.campaign) c
    where c.actor_id = any (who) and private.town_key_now(town, c.spot) is distinct from goal
  loop
    made := null;
    made.named_by_move := gm and goal is not null and not exists (select 1 from private.town_names_to(town, one.owner_user_id) n where n.entry_key = goal);
    -- A row from before an expedition that took the character along closes here too.
    update public.character_settlements s
    set left_by = case when s.place_id = town.id and s.expedition_id is not distinct from one.expedition_id then 'moved' else 'expedition' end
    where s.actor_id = one.actor_id and s.left_by is null and not s.undone;
    insert into public.character_settlements (campaign_id, actor_id, place_id, spot, named_by_move, arrived_seconds, expedition_id)
    values (move_in_town.campaign, one.actor_id, town.id, goal, made.named_by_move, coalesce(now_seconds, 0), one.expedition_id)
    returning * into made;
    return next made;
  end loop;
end;
$$;
revoke execute on function public.move_in_town(uuid, uuid[], text) from public, anon;
grant execute on function public.move_in_town(uuid, uuid[], text) to authenticated, service_role;

-- 7. --------------------------------------------------------------------------------------------------------------------

-- As there, less a character who stays in a town while the party is away: they are in the group by number only.
-- builds on: private.in_my_group from 20270102000005_speed_2310_players_scene_plans.sql
create or replace function private.in_my_group(campaign uuid, group_no integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select private.is_member(campaign) and exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = campaign and m.group_number = group_no
      and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
      and a.approval = 'approved' and a.status = 'active'
      and not exists (
        select 1 from public.character_settlements s
        where s.actor_id = a.id and s.left_by is null and not s.undone and private.went_without(s)
      )
  )
  );
end;
$$;

-- builds on: private.group_read_as from 20261122150000_c15f_reads_as_player.sql
create or replace function private.group_read_as(campaign uuid, group_no integer, as_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when as_player is null then private.in_my_group(campaign, group_no)
    else private.is_gm(campaign)
      and exists (select 1 from public.members mb where mb.campaign_id = campaign and mb.user_id = as_player)
      and exists (
        select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
        where m.campaign_id = campaign and m.group_number = group_no
          and a.owner_type = 'user' and a.owner_user_id = as_player
          and a.approval = 'approved' and a.status = 'active'
          and not exists (
            select 1 from public.character_settlements s
            where s.actor_id = a.id and s.left_by is null and not s.undone and private.went_without(s)
          )
      )
  end;
$$;

-- The same rule for the three that count a group's players elsewhere.
create function private.stays_behind(actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.character_settlements s
    where s.actor_id = stays_behind.actor and s.left_by is null and not s.undone and private.went_without(s)
  );
$$;
revoke execute on function private.stays_behind(uuid) from public, anon, authenticated;

-- builds on: private.group_readers from 20261111100000_fm1_group_log_audience.sql
create or replace function private.group_readers(campaign uuid, group_no integer) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.owner_user_id), '{}'::uuid[])
  from public.party_group_members m join public.actors a on a.id = m.actor_id
  where m.campaign_id = campaign and m.group_number = group_no
    and a.owner_type = 'user' and a.owner_user_id is not null
    and a.approval = 'approved' and a.status = 'active' and not private.stays_behind(a.id);
$$;

-- builds on: private.scene_voters from 20261226021545_m8v_1660_votes.sql
create or replace function private.scene_voters(campaign uuid, group_no integer) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.owner_user_id), '{}'::uuid[])
  from public.actors a
  join public.members b on b.campaign_id = a.campaign_id and b.user_id = a.owner_user_id and b.base_role = 'player'
  left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
  where a.campaign_id = campaign and coalesce(m.group_number, 1) = group_no
    and a.kind = 'pc' and a.owner_type = 'user' and a.approval = 'approved' and a.status = 'active' and not private.stays_behind(a.id);
$$;

-- builds on: private.scene_player_group from 20261226021550_m8s_1661_suggestions.sql
create or replace function private.scene_player_group(actor uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(m.group_number, 1)
  from public.actors a
  join public.members b on b.campaign_id = a.campaign_id and b.user_id = a.owner_user_id and b.base_role = 'player'
  left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
  where a.id = scene_player_group.actor and a.kind = 'pc' and a.owner_type = 'user' and a.approval = 'approved' and a.status = 'active'
    and not private.stays_behind(a.id);
$$;

-- 8. --------------------------------------------------------------------------------------------------------------------

-- As there, and:
--   * public.character_settlements is the place's. No part that a player's page skips then reads it but through
--     private.in_my_group, whose answer no write of it changes (private.went_without).
--   * public.town_shop_marks (#2257; the table comes with that ticket) is the clock's: no part of the Scene reads it, only
--     the open shop's own read. Each player's device gets the small read, at any place and for any change, so the signal
--     tells nobody that a shop changed.
--   * A log line of those two tables is the clock's, also the one of an Undo: public.item_truths, for which the Undo of a
--     line brings the whole read, reads the lines of items alone. So the Undo is as light as the change.
-- builds on: private.tick_campaign_row from 20270102000060_speed_2336_move_along_a_way.sql
create or replace function private.tick_campaign_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kind text := 'rest';
begin
  if tg_table_name in ('campaign_clocks', 'character_play', 'turn_states', 'turn_actions', 'scene_votes', 'scene_ballots', 'rolls', 'requests', 'scene_suggestions', 'scene_suggestions_put_away', 'town_shop_marks') then
    kind := 'clock';
  elsif tg_table_name in ('group_places', 'group_place_signals', 'place_moves', 'place_notes', 'way_reveals', 'way_states', 'character_settlements') then
    kind := 'place';
  elsif tg_table_name in ('places', 'place_pieces') and tg_op = 'INSERT' then
    -- A new place or piece only: a change to one that is there may change an item's name.
    kind := 'place';
  elsif tg_table_name = 'events' and tg_op = 'INSERT' then
    if new.target_table is distinct from 'inventory_lines' and (new.reverts_event_id is null or new.target_table in ('character_settlements', 'town_shop_marks')) then
      kind := 'clock';
    end if;
  end if;
  if tg_op = 'DELETE' then
    perform private.tick_campaign_as(old.campaign_id, kind);
  elsif tg_op = 'UPDATE' and old.campaign_id is distinct from new.campaign_id then
    perform private.tick_campaign_as(new.campaign_id, 'rest');
    perform private.tick_campaign_as(old.campaign_id, 'rest');
  else
    perform private.tick_campaign_as(new.campaign_id, kind);
  end if;
  return null;
end;
$$;
