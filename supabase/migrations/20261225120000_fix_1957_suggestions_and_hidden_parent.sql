-- Three faults of the new Scene's data (#1957), found by the early review of scene-build. No table, column or row changes,
-- and nothing is dropped or deleted.
--   1. HIDDEN MEANS HIDDEN (hard rule 5): a suggestion put away left a sign on the suggestion's own row. The link from
--      scene_suggestions_put_away locks that row for a moment, and the lock stays readable in the row's system column
--      `xmax`: its writer and the caller could tell that somebody had put it away. Signed-in people now read the
--      suggestion's own columns and no system column.
--   2. A taking back, or a passing on, that crossed the GM's move wrote over how the move had ended the suggestion, and
--      the GM's Undo of that move was then refused for good. Each now changes only a suggestion that still stands, else it
--      answers "That suggestion is over."
--   3. The way of exploring, and the check that a rule belongs to the group's place, walked up from a place by its readable
--      `parentId` alone. Where a pack keeps that link for the GM, the database said Wilderness and the GM's device
--      Dungeon. Both now walk by the whole entry, as the GM's device does.

-- 1. A suggestion's row, without its system columns ------------------------------------------------------------------------

-- A grant on the table lets a reader ask for xmin, xmax and the rest; a grant by column does not. A column added later
-- needs its own grant, or every read of `*` is refused.
revoke select on public.scene_suggestions from authenticated;
grant select (id, campaign_id, player_user_id, actor_id, kind, rest_length, wait_for, route_id, way_by, grid_id, path, doors, feet,
  to_gm, passed_by, passed_at, ended_at, ended_by, undone, created_at, updated_at) on public.scene_suggestions to authenticated;

-- 2. Passing on and taking back --------------------------------------------------------------------------------------------

-- The times below are the clock's once the campaign's lock is held, not the request's start: a request that waited its turn
-- would else write a time from before what it waited for, and public.scene_suggestions_now orders by them.

-- builds on: public.pass_on_scene_suggestion from 20261223140000_m8s_1661_suggestions.sql
-- As there, and: only one that still stands when the row is written (a move takes no lock of the suggestions').
create or replace function public.pass_on_scene_suggestion(suggestion uuid) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  found public.scene_suggestions := private.scene_suggestion_for_me(suggestion);
begin
  if private.scene_caller(found.campaign_id, private.scene_player_group(found.actor_id)) is distinct from (select auth.uid()) then
    raise exception 'Only the caller can pass a suggestion on.' using errcode = '42501';
  end if;
  if found.ended_at is not null or found.undone or exists (
    select 1 from public.scene_suggestions_put_away p where p.suggestion_id = found.id and p.by_user_id = (select auth.uid()) and not p.undone
  ) then
    raise exception 'That suggestion is over.';
  end if;
  if not found.to_gm then
    update public.scene_suggestions s set to_gm = true, passed_by = (select auth.uid()), passed_at = clock_timestamp()
    where s.id = found.id and s.ended_at is null and not s.undone
    returning * into found;
    -- No row: the party moved, rested or waited while this waited for the row.
    if found.id is null then
      raise exception 'That suggestion is over.';
    end if;
  end if;
  return found;
end;
$$;
revoke execute on function public.pass_on_scene_suggestion(uuid) from public, anon;
grant execute on function public.pass_on_scene_suggestion(uuid) to authenticated, service_role;

-- builds on: public.put_away_scene_suggestion from 20261223140000_m8s_1661_suggestions.sql
-- As there, and: its writer takes back only one that still stands when the row is written.
create or replace function public.put_away_scene_suggestion(suggestion uuid) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  found public.scene_suggestions := private.scene_suggestion_for_me(suggestion);
  who uuid := (select auth.uid());
begin
  if found.player_user_id is not distinct from who and found.ended_by = 'takenBack' then
    return found;
  end if;
  if found.ended_at is not null or found.undone then
    raise exception 'That suggestion is over.';
  end if;
  if found.player_user_id is not distinct from who then
    update public.scene_suggestions s set ended_at = clock_timestamp(), ended_by = 'takenBack'
    where s.id = found.id and s.ended_at is null and not s.undone
    returning * into found;
    -- No row: the party moved, rested or waited while this waited for the row. That move's own Undo gives it back.
    if found.id is null then
      raise exception 'That suggestion is over.';
    end if;
  elsif private.made_by_request('scene_suggestions_put_away') is null and not exists (
    select 1 from public.scene_suggestions_put_away p
    where p.suggestion_id = found.id and p.by_user_id = who and not p.undone and p.created_at >= coalesce(found.passed_at, found.created_at)
  ) then
    insert into public.scene_suggestions_put_away (campaign_id, suggestion_id, by_user_id, by_gm, created_at)
    values (found.campaign_id, found.id, who, private.is_gm(found.campaign_id), clock_timestamp());
  end if;
  return found;
end;
$$;
revoke execute on function public.put_away_scene_suggestion(uuid) from public, anon;
grant execute on function public.put_away_scene_suggestion(uuid) to authenticated, service_role;

-- 3. The places a place sits in, by the whole entry ------------------------------------------------------------------------

-- private.place_chain (20261202180000_supplement_315c_renamed_places.sql), with each `parentId` read from the whole entry,
-- the part a pack keeps for the GM too, and trimmed; an empty one is no parent, even where a place lists an empty old id.
-- NEVER for what a player is sent of the places themselves: those reads keep private.place_chain, which follows only the
-- links a player may know of.
create function private.place_chain_whole(pack uuid, entry_id text)
returns table (depth integer, entry public.library_entries)
language sql stable security definer set search_path = '' as $$
  with recursive up as (
    select 0 as depth, e from private.location_now(pack, entry_id) e
    union all
    select up.depth + 1, p from up
    cross join lateral (
      select (up.e).data || coalesce((select s.data from public.library_entry_secrets s where s.id = (up.e).id), '{}'::jsonb) as data
    ) whole
    cross join lateral private.location_now(pack, nullif(private.stock_trim(whole.data ->> 'parentId'), '')) p
    where up.depth < 11
  )
  select up.depth, up.e from up;
$$;
revoke execute on function private.place_chain_whole(uuid, text) from public, anon, authenticated;

-- builds on: private.exploration_chain from 20261223113000_m4_1663_region_switches_and_way.sql
-- As there, by private.place_chain_whole. What reaches a player from it is still the way of exploring alone.
create or replace function private.exploration_chain(campaign uuid, place uuid)
returns table (depth integer, entry_row uuid, mark text, is_area boolean, area_mode text)
language sql stable security definer set search_path = '' as $$
  select c.depth, (c.entry).id,
    case when whole.data ->> 'exploration' in ('dungeon', 'wilderness', 'waterborne') then whole.data ->> 'exploration' end,
    private.place_type(whole.data ->> 'type', k.format_version) = 'area',
    whole.data ->> 'mode'
  from public.places p
  join public.packs k on k.id = p.pack_id
  join public.campaign_packs cp on cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id
  cross join lateral private.place_chain_whole(p.pack_id, p.pack_entry_id) c
  cross join lateral (
    select (c.entry).data || coalesce((select s.data from public.library_entry_secrets s where s.id = (c.entry).id), '{}'::jsonb) as data
  ) whole
  where p.id = exploration_chain.place and p.campaign_id = exploration_chain.campaign;
$$;
revoke execute on function private.exploration_chain(uuid, uuid) from public, anon, authenticated;

-- builds on: private.keep_rule_hit from 20261223233000_m14_1911_rule_hits.sql
-- As there, by private.place_chain_whole. The record is the GM's alone.
create or replace function private.keep_rule_hit(campaign uuid, party_group integer, place uuid, entry_id text, rule_id text, people jsonb, condition jsonb)
returns public.rule_hits
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  the_rule record;
  kept public.rule_hits;
begin
  if (select auth.uid()) is null or not private.is_gm(keep_rule_hit.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.party_groups g where g.campaign_id = keep_rule_hit.campaign and g.number = keep_rule_hit.party_group) then
    raise exception 'That group isn''t there any more.';
  end if;
  select * into here from public.places p where p.id = keep_rule_hit.place and p.campaign_id = keep_rule_hit.campaign and not p.undone;
  if here.id is null then
    raise exception 'That place isn''t there any more.';
  end if;
  -- The rule in the whole entry: a pack may keep all of a place's rules for the GM, whose device reads them all the same.
  select (c.entry).pack_entry_id as entry_id, (c.entry).name as place_name, private.stock_trim(r ->> 'id') as rule_id, r ->> 'name' as rule_name
    into the_rule
  from private.place_chain_whole(here.pack_id, here.pack_entry_id) c
  left join public.library_entry_secrets x on x.id = (c.entry).id
  cross join lateral (select (c.entry).data || coalesce(x.data, '{}'::jsonb) as data) whole
  cross join lateral jsonb_array_elements(case when jsonb_typeof(whole.data -> 'rules') = 'array' then whole.data -> 'rules' else '[]'::jsonb end) with ordinality as t(r, o)
  where exists (select 1 from public.campaign_packs cp where cp.campaign_id = keep_rule_hit.campaign and cp.pack_id = here.pack_id)
    and (c.entry).pack_entry_id = keep_rule_hit.entry_id
    and jsonb_typeof(r) = 'object' and jsonb_typeof(r -> 'id') = 'string'
    and private.stock_trim(r ->> 'id') = private.stock_trim(keep_rule_hit.rule_id) and private.stock_trim(keep_rule_hit.rule_id) <> ''
    and private.stock_trim(private.plain_link_text(r ->> 'name')) <> ''
  order by c.depth, o
  limit 1;
  if the_rule.rule_id is null then
    raise exception 'That rule isn''t in that place.';
  end if;
  insert into public.rule_hits (campaign_id, group_number, place_id, pack_id, entry_id, rule_id, rule_name, place_name, hits, condition)
  select keep_rule_hit.campaign, keep_rule_hit.party_group, here.id, here.pack_id, the_rule.entry_id, the_rule.rule_id,
    left(private.stock_trim(private.plain_link_text(the_rule.rule_name)), 200),
    left(coalesce(private.stock_trim(private.plain_link_text(the_rule.place_name)), ''), 200),
    (select jsonb_agg(jsonb_build_object('actor', a.id, 'name', a.name, 'damage', part -> 'damage') order by o)
      from jsonb_array_elements(keep_rule_hit.people) with ordinality as t(part, o)
      join public.actors a on a.id = (part ->> 'actor')::uuid and a.campaign_id = keep_rule_hit.campaign),
    keep_rule_hit.condition
  returning * into kept;
  return kept;
end;
$$;
revoke execute on function private.keep_rule_hit(uuid, integer, uuid, text, text, jsonb, jsonb) from public, anon;
grant execute on function private.keep_rule_hit(uuid, integer, uuid, text, text, jsonb, jsonb) to authenticated, service_role;
