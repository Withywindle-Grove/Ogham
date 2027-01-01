-- The known road, and a player's suggestion of a place (#2255, TWN14; docs/specs/town.md, "TWN14: Start expedition, and
-- those who stay"; L12, L15). Data and logic only.
--   1. public.fast_travel (expedition.fastTravel): the GM's Start with Fast travel on. In one request, so one line and one
--      Undo: those who go leave (public.start_expedition), the clock moves by the travel time (public.advance_clock, so each
--      dawn on the road does its work), and each group that goes stands at the place (private.move_group_to). The party is
--      at no place while the clock moves: a dawn on the road is no dawn in the town it left, nor in the one it comes to.
--   2. public.scene_suggestions.place_id: a suggestion to go to a place. public.places_to_suggest is the list of a player's
--      sheet, and the one that public.send_scene_suggestion looks in: the places that the player's group has been at, by the
--      names for players. A place that is not in it gets one answer, there or not. It holds no way of exploring.
--   3. private.scene_caller: in a town there is no caller, so a suggestion there is its writer's and the GM's alone. With an
--      expedition under way it is as before.
-- Adds two functions, one column and its index. Replaces public.send_scene_suggestion and private.scene_caller, with the
-- same signature, settings and rights. public.scene_suggestions_now gives two columns more, so it is dropped and made
-- again. The one check of public.scene_suggestions that says what a suggestion of each kind holds is made again with the
-- place in it. Deletes nothing and changes no stored row.

-- 1. The known road -------------------------------------------------------------------------------------------------------

-- `travel_seconds`: the GM's own number; 0 is allowed. `who`: as public.start_expedition has it.
create function public.fast_travel(campaign uuid, mode_id text, place uuid, travel_seconds bigint, who uuid[] default null) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_variable
declare
  made uuid;
  trip public.expeditions;
  there uuid;
  group_no integer;
  broken text;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- The same request again: the clock moves once.
  made := private.made_by_request('expeditions');
  if made is not null then
    select * into trip from public.expeditions x where x.id = made and x.campaign_id = campaign;
    if trip.id is null then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return trip;
  end if;
  if travel_seconds is null or travel_seconds < 0 then
    raise exception 'The travel time can''t be below 0.';
  end if;
  there := private.place_in_campaign(campaign, place);
  -- Two starts at one moment pass its check together; the index lets one through, and the other is told why.
  begin
    trip := public.start_expedition(campaign, mode_id, null, who);
  exception when unique_violation then
    get stacked diagnostics broken = constraint_name;
    if broken = 'expeditions_one_under_way' then
      raise exception 'An expedition is already under way. End it first.';
    end if;
    raise;
  end;
  -- Where it goes, as private.begin_expedition keeps it: the GM's alone.
  insert into public.expedition_places (campaign_id, expedition_id, name, mode)
  select campaign, trip.id, p.name, trip.mode from public.places p where p.id = there;
  if travel_seconds > 0 then
    perform public.advance_clock(campaign, travel_seconds);
  end if;
  for group_no in select private.travelling_groups(campaign)
  loop
    perform private.move_group_to(campaign, group_no, there);
  end loop;
  return trip;
end;
$$;
revoke execute on function public.fast_travel(uuid, text, uuid, bigint, uuid[]) from public, anon;
grant execute on function public.fast_travel(uuid, text, uuid, bigint, uuid[]) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values ('expedition.fastTravel', 'simple', true);
-- Undo marks the expedition and its visits undone, as for expedition.start.
insert into public.undoable_makings (name) values ('expedition.fastTravel');

-- 2. A place to go to -----------------------------------------------------------------------------------------------------

alter table public.scene_suggestions add column place_id uuid references public.places (id) on delete cascade;
create index scene_suggestions_place on public.scene_suggestions (place_id);
-- The table is read by a grant on each column (20261226021603), so a new one needs its own.
grant select (place_id) on public.scene_suggestions to authenticated;
-- To travel: a way, a path or both, as before; or a place alone.
alter table public.scene_suggestions drop constraint scene_suggestions_check3;
alter table public.scene_suggestions add constraint scene_suggestions_kind_holds check (case kind
  when 'rest' then rest_length is not null and num_nonnulls(wait_for, route_id, grid_id, place_id) = 0
  when 'wait' then wait_for is not null and num_nonnulls(rest_length, route_id, grid_id, place_id) = 0
  else num_nonnulls(rest_length, wait_for) = 0 and (num_nonnulls(route_id, grid_id) > 0) <> (place_id is not null)
end);

-- What a player's Start expedition sheet lists: the places each of the reader's groups has been at, with the Region and the
-- Area they sit in, as public.visited_place_names has them. A place that only one character found on their own in a town is
-- not in it: the others of the group, the caller among them, may not know that one. `as_player`: the GM's view as a player.
create function public.places_to_suggest(campaign uuid, as_player uuid default null)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language sql stable security definer set search_path = '' as $$
  select v.* from private.visited_places(places_to_suggest.campaign, as_player, null) v order by v.group_number, v.at;
$$;
revoke execute on function public.places_to_suggest(uuid, uuid) from public, anon;
grant execute on function public.places_to_suggest(uuid, uuid) to authenticated, service_role;

-- As there, and a place to go to.
-- builds on: public.send_scene_suggestion from 20270102000900_db_2487_repeated_request_check.sql
create or replace function public.send_scene_suggestion(actor uuid, what jsonb) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  campaign uuid;
  group_no integer := private.scene_player_group(actor);
  calls uuid;
  kind text := what ->> 'kind';
  travel jsonb := '{}'::jsonb;
  made uuid;
  sent public.scene_suggestions;
  said_at timestamptz;
  goal uuid;
begin
  select a.campaign_id into campaign from public.actors a where a.id = send_scene_suggestion.actor and a.owner_user_id = who;
  if who is null or campaign is null or group_no is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_scene_suggestions(campaign);
  made := private.made_by_request('scene_suggestions');
  if made is not null then
    select * into sent from public.scene_suggestions s where s.id = made;
    if sent.campaign_id is distinct from campaign then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return sent;
  end if;
  if kind is null or kind not in ('rest', 'wait', 'travel')
    or (kind = 'rest' and coalesce(what ->> 'rest', '') not in ('due', 'morning'))
    or (kind = 'wait' and coalesce(what ->> 'wait', '') not in ('turn', 'hour', 'dusk', 'dawn')) then
    raise exception 'Suggest a rest, a wait or a way on.';
  end if;
  if kind = 'rest' and not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'You can suggest a rest only on an expedition.';
  end if;
  if kind = 'travel' and what ? 'place' then
    if what ?| array['way', 'by', 'grid', 'path', 'doors'] then
      raise exception 'Suggest a rest, a wait or a way on.';
    end if;
    -- L12, L15: the whole list is read first, then looked through, so a hidden place, one that does not exist and a name
    -- in place of an id get this one answer, after the same work. The words are those of public.move_in_town.
    select k.place_id into goal from public.places_to_suggest(campaign) k where k.group_number = group_no and k.place_id::text = what ->> 'place';
    if goal is null then
      raise exception 'You don''t know that place.';
    end if;
  elsif kind = 'travel' then
    travel := private.suggested_travel(campaign, group_no, what);
  end if;
  said_at := clock_timestamp();
  update public.scene_suggestions s set ended_at = said_at, ended_by = 'replaced'
  where s.campaign_id = campaign and s.player_user_id = who and s.ended_at is null and not s.undone;
  calls := private.scene_caller(campaign, group_no);
  insert into public.scene_suggestions (campaign_id, player_user_id, actor_id, kind, rest_length, wait_for, route_id, way_by, grid_id, path, doors, feet, place_id, to_gm,
    created_at, updated_at)
  values (campaign, who, send_scene_suggestion.actor, kind, case when kind = 'rest' then what ->> 'rest' end, case when kind = 'wait' then what ->> 'wait' end,
    (travel ->> 'route')::uuid, travel ->> 'by', (travel ->> 'grid')::uuid, travel -> 'path', travel -> 'doors', (travel ->> 'feet')::integer, goal,
    calls is null or calls = who, said_at, said_at)
  returning * into sent;
  return sent;
end;
$$;

-- As there, and the place, with its name.
drop function public.scene_suggestions_now(uuid);
-- builds on: public.scene_suggestions_now from 20261226021550_m8s_1661_suggestions.sql
create function public.scene_suggestions_now(campaign uuid)
returns table (suggestion_id uuid, group_number integer, actor_id uuid, mine boolean, to_gm boolean, passed boolean, kind text, rest_length text,
  wait_for text, route_id uuid, way_by text, grid_id uuid, path jsonb, doors jsonb, feet integer, said_at timestamptz,
  place_id uuid, place_name text)
language sql stable security invoker set search_path = '' as $$
  select s.id, g.number, s.actor_id, coalesce(s.player_user_id = me.id, false), w.to_gm, s.to_gm and s.passed_at is not null, s.kind, s.rest_length,
    s.wait_for, s.route_id, s.way_by, s.grid_id, s.path, s.doors, s.feet, w.said_at,
    case when k.name is not null then s.place_id end, k.name
  from public.scene_suggestions s
  cross join lateral (select (select auth.uid()) as id, private.is_gm(s.campaign_id) as is_gm) me
  cross join lateral (select private.scene_player_group(s.actor_id) as number) g
  cross join lateral (
    select s.to_gm or private.scene_caller(s.campaign_id, g.number) is null as to_gm, coalesce(s.passed_at, s.created_at) as said_at,
      coalesce(s.passed_by, s.player_user_id) as said_by
  ) w
  -- The place's name as the reader has it: the GM's own, or a player's by what their group knows. One that they can't name
  -- is no place to them.
  cross join lateral (
    select case
      when s.place_id is null then null
      when me.is_gm then (select p.name from public.places p where p.id = s.place_id and not p.undone)
      else (select t.place_name from public.places_to_suggest(s.campaign_id) t where t.group_number = g.number and t.place_id = s.place_id)
    end as name
  ) k
  where s.campaign_id = scene_suggestions_now.campaign and s.ended_at is null and not s.undone and g.number is not null
    and (s.player_user_id = me.id or not exists (
      select 1 from public.scene_suggestions_put_away p
      where p.suggestion_id = s.id and not p.undone
        and (p.by_user_id = me.id or (me.is_gm and (p.by_gm or p.by_user_id = s.passed_by)))
        and (not me.is_gm or p.created_at >= w.said_at)
    ))
    and not (me.is_gm and s.to_gm and exists (
      select 1 from public.scene_suggestions o
      where o.campaign_id = s.campaign_id and o.id <> s.id and o.to_gm and not o.undone
        and coalesce(o.passed_by, o.player_user_id) = w.said_by and coalesce(o.passed_at, o.created_at) > w.said_at
    ))
  order by w.said_at desc, s.id;
$$;
revoke execute on function public.scene_suggestions_now(uuid) from public, anon;
grant execute on function public.scene_suggestions_now(uuid) to authenticated, service_role;

-- 3. No caller in a town --------------------------------------------------------------------------------------------------

-- As there, and none while the caller's character is in a town between expeditions.
-- builds on: private.scene_caller from 20261226021550_m8s_1661_suggestions.sql
create or replace function private.scene_caller(campaign uuid, group_no integer) returns uuid
language sql stable security definer set search_path = '' as $$
  select a.owner_user_id
  from public.campaigns c
  join public.actors a on a.campaign_id = c.id and a.id::text = c.settings ->> 'caller'
  where c.id = scene_caller.campaign and private.scene_player_group(a.id) = scene_caller.group_no
    and (exists (select 1 from public.expeditions x where x.campaign_id = c.id and x.ended_at is null and not x.undone)
      or not exists (select 1 from private.characters_in_towns(c.id) t where t.actor_id = a.id));
$$;
