-- M4 of the Scene build (ticket #1663; docs/specs/scene-build.md, SB1 "Where it comes from" and SB8 "Migration M4"; ruled
-- scn-2, scn-9 and scn-12, 2026-12-21 and 22): the Region's two switches, and the GM's way of exploring for a place.
--   1. public.place_rule_switches takes two more kinds of switch, `encounters` and `resting`, on any place of an attached
--      pack: off, no check falls due there, or no rest does. The narrowest set switch up the place's chain counts; the app
--      reads that (regionAllows, src/modules/expedition/placeRules.ts), as the GM's device alone holds the switches. Set by
--      public.set_place_rule_switch, as the two built kinds (region.switch), so its rules, policies, log, Undo, tick, sandbox
--      copy and account deletion are the table's own.
--   2. public.exploration_choices: the way of exploring the GM chose for a place of the campaign, which covers the places
--      inside it: dungeon, wilderness or waterborne; `over_mark` keeps whether a pack's mark covered the place then (an
--      override, which stays until the GM ends it) or none did (a later mark wins over it); a null `way` is a choice the
--      GM ended. One standing row a place. The GM's alone; written only by public.choose_exploration, and by an Undo.
--   3. private.way_of_place: the one answer. A place's nearest answer up its chain: the GM's override, else the pack's
--      mark on the same place; a choice made with no mark counts only while no mark covers the place. With no answer, a
--      place whose nearest Area is played as a dungeon is Dungeon, any other is Wilderness. A place that is in no pack has
--      the GM's choice or null (its expedition's method then says). src/modules/expedition/wayOfExploring.ts is the app's
--      copy; src/testing/wayOfExploringCases.ts holds both to one table.
--   4. public.choose_exploration (exploration.choose; the GM's): sets it. To pick the way the pack gives ends the place's
--      own choice, so the mark decides again; where an override further up would still decide otherwise, the pack's way is
--      kept as this place's own override. Start expedition calls it in its own request, so one Undo takes both back.
--   5. What players read, for their own groups only (hard rule 5): public.group_exploration, each group's way and nothing
--      else of its place; public.visited_place_names, the names of the places the group has visited and nothing more. A
--      place's name reaches its players once they have been there, whether or not anything of it was shown (SB14: "A place
--      with nothing shown reads its name"). Both are parts of public.scene_for_players; the first of public.scene_for_gm
--      too, where it gives the GM every group's.
-- builds on: public.set_place_rule_switch from 20261113120000_dec_7_3_place_check_and_rules.sql
-- builds on: public.scene_for_players from 20261207140000_perf_738_host_parts.sql
-- builds on: public.scene_for_gm from 20261212120000_st3a_1200_scene_for_gm.sql
-- Adds one table with its rules, policies and triggers, six functions, and rows in logged_commands, undoable_makings and
-- undoable_tables; replaces three functions. One check is made again so that it takes two more words, and allows every row
-- it allowed before. Drops, renames and deletes no data; no existing row is changed.

-- 1. The Region's two switches -----------------------------------------------------------------------------------------

alter table public.place_rule_switches drop constraint place_rule_switches_which_check;
alter table public.place_rule_switches add constraint place_rule_switches_which_check check (which in ('eye', 'inForce', 'encounters', 'resting'));
alter table public.place_rule_switches add constraint place_rule_switches_region_check check (which not in ('encounters', 'resting') or rule_id = which);

create or replace function public.set_place_rule_switch(campaign uuid, pack uuid, entry_id text, rule_id text, which text, value boolean)
returns public.place_rule_switches
language plpgsql security invoker set search_path = '' as $$
declare
  entry public.library_entries;
  row_now public.place_rule_switches;
  name_of_rule text;
  the_rule jsonb;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if which is null or which not in ('eye', 'inForce', 'encounters', 'resting') or value is null or rule_id is null then
    raise exception 'That isn''t a switch on a rule.';
  end if;
  select * into entry from public.library_entries e where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = entry_id;
  if entry.id is null or not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = pack) then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  if which in ('encounters', 'resting') then
    -- The Region's two switches: any place of the pack may have them, and they name themselves.
    if rule_id <> which then
      raise exception 'That isn''t a switch on a rule.';
    end if;
    name_of_rule := which;
  elsif which = 'inForce' then
    if jsonb_typeof(entry.data -> 'encounterCheck') is distinct from 'object' then
      raise exception 'That place has no encounter check of its own.';
    end if;
    name_of_rule := coalesce(nullif(trim(entry.data #>> '{encounterCheck,name}'), ''), 'Encounter check');
  else
    select r into the_rule
    from jsonb_array_elements(case when jsonb_typeof(entry.data -> 'rules') = 'array' then entry.data -> 'rules' else '[]'::jsonb end) r
    where jsonb_typeof(r) = 'object' and r ->> 'id' = set_place_rule_switch.rule_id
    limit 1;
    if the_rule is null then
      raise exception 'That rule isn''t in that place.';
    end if;
    -- A rule the pack keeps for the GM is never opened to players (Francis: "never a rule the pack marks GM-only").
    if value and (the_rule -> 'gmOnly') = 'true'::jsonb then
      raise exception 'The book keeps this for the GM: players never see it.';
    end if;
    name_of_rule := coalesce(the_rule ->> 'name', '');
  end if;
  select * into row_now from public.place_rule_switches s
  where s.campaign_id = campaign and s.pack_id = pack and s.entry_id = set_place_rule_switch.entry_id
    and s.rule_id = set_place_rule_switch.rule_id and s.which = set_place_rule_switch.which and not s.undone;
  if row_now.id is null then
    insert into public.place_rule_switches (campaign_id, pack_id, entry_id, rule_id, which, value, rule_name, place_name)
    values (campaign, pack, entry_id, rule_id, which, value, left(coalesce(name_of_rule, ''), 200), left(coalesce(entry.name, ''), 200))
    returning * into row_now;
  elsif row_now.value is distinct from value then
    update public.place_rule_switches s set value = set_place_rule_switch.value where s.id = row_now.id
    returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.set_place_rule_switch(uuid, uuid, text, text, text, boolean) from public, anon;
grant execute on function public.set_place_rule_switch(uuid, uuid, text, text, text, boolean) to authenticated, service_role;

-- 2. The GM's way of exploring for a place -------------------------------------------------------------------------------

create table public.exploration_choices (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The campaign's place, a pack's or a typed one. A pack place's choice holds for its entry, and so for the places inside.
  place_id uuid not null references public.places (id) on delete cascade,
  -- Null: the GM ended the choice, and the pack's mark (or the default) decides again.
  way text check (way in ('dungeon', 'wilderness', 'waterborne')),
  -- A mark of the pack covered the place when the GM chose: an override, kept through a pack update (scn-12).
  over_mark boolean not null default false,
  undone boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index exploration_choices_one_a_place on public.exploration_choices (place_id) where not undone;
create index exploration_choices_campaign on public.exploration_choices (campaign_id) where not undone;

alter table public.exploration_choices enable row level security;
revoke all on public.exploration_choices from anon, authenticated;
grant select, update on public.exploration_choices to authenticated;
grant select, insert, update, delete on public.exploration_choices to service_role;

create policy "exploration choices: the GM reads" on public.exploration_choices
  for select to authenticated using (private.is_gm(campaign_id));
-- An undo by the GM (the log's undo runs as the person undoing).
create policy "exploration choices: an undo by the GM" on public.exploration_choices
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- A choice is made on a place of its own campaign, by whoever makes it. After it, only the choice itself changes, and
-- undo's mark, by an Undo alone.
create function private.exploration_choice_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.places p where p.id = new.place_id and p.campaign_id = new.campaign_id and not p.undone) then
      raise exception 'That place isn''t in this campaign.';
    end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.campaign_id is distinct from old.campaign_id or new.place_id is distinct from old.place_id
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at
    or (new.undone <> old.undone and nullif(current_setting('grimoire.reverting', true), '') is null) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke execute on function private.exploration_choice_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.way_states_by_functions): a direct write through the API is refused unless it is
-- an undo putting things back; choose_exploration runs as the database, so its writes pass.
create function private.exploration_choices_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger exploration_choice_rules_on_insert before insert on public.exploration_choices
  for each row execute function private.exploration_choice_rules();
-- The guard skips a deleted account's link being emptied (20261124160000_account_deletion_keeps_rows.sql).
create trigger exploration_choice_rules before update on public.exploration_choices for each row
  when (not private.gone_account_cleared('public.exploration_choices', to_jsonb(old), to_jsonb(new))) execute function private.exploration_choice_rules();
create trigger exploration_choices_by_functions before insert or update on public.exploration_choices
  for each row execute function private.exploration_choices_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.exploration_choices
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.exploration_choices
  for each row execute function private.log_change();
-- The campaign's tick (perf_723): the players' way changes with it, so their Scene reads again.
create constraint trigger tick_campaign after insert or update or delete on public.exploration_choices
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('exploration_choices');
insert into public.undoable_makings (name) values ('exploration.choose'), ('region.switch') on conflict do nothing;
insert into public.logged_commands (name, level, gm_only) values
  ('exploration.choose', 'simple', true),
  ('region.switch', 'simple', true);

-- 3. The way of a place ----------------------------------------------------------------------------------------------------

-- A pack place and the places it sits in, nearest first, while its pack is attached to the campaign: each one's own mark,
-- whether it is an Area (by the pack's format version) and that Area's mode. The whole entry is read, its GM-only part
-- too, as the app's readEntry reads it. No row for a typed place, or one its pack no longer has.
create function private.exploration_chain(campaign uuid, place uuid)
returns table (depth integer, entry_row uuid, mark text, is_area boolean, area_mode text)
language sql stable security definer set search_path = '' as $$
  select c.depth, (c.entry).id,
    case when whole.data ->> 'exploration' in ('dungeon', 'wilderness', 'waterborne') then whole.data ->> 'exploration' end,
    private.place_type(whole.data ->> 'type', k.format_version) = 'area',
    whole.data ->> 'mode'
  from public.places p
  join public.packs k on k.id = p.pack_id
  join public.campaign_packs cp on cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id
  cross join lateral private.place_chain(p.pack_id, p.pack_entry_id) c
  cross join lateral (
    select (c.entry).data || coalesce((select s.data from public.library_entry_secrets s where s.id = (c.entry).id), '{}'::jsonb) as data
  ) whole
  where p.id = exploration_chain.place and p.campaign_id = exploration_chain.campaign;
$$;
revoke execute on function private.exploration_chain(uuid, uuid) from public, anon, authenticated;

-- The GM's standing choice for a pack's entry, by any of the campaign's places made from it (its id, or one it had before a
-- rename: private.location_now), the newest; or for the place itself, when it is in no pack.
create function private.exploration_choice_of(campaign uuid, place uuid, entry_row uuid) returns setof public.exploration_choices
language sql stable security definer set search_path = '' as $$
  select x.* from public.exploration_choices x
  join public.places p on p.id = x.place_id and not p.undone
  where x.campaign_id = campaign and not x.undone
    and case when entry_row is null then x.place_id = exploration_choice_of.place
      else exists (select 1 from private.location_now(p.pack_id, p.pack_entry_id) e where e.id = entry_row) end
  order by x.updated_at desc, x.id
  limit 1;
$$;
revoke execute on function private.exploration_choice_of(uuid, uuid, uuid) from public, anon, authenticated;

-- The way of exploring a place (the header, 3); null where it is a typed place with no choice. `without`: as if that
-- choice were ended (choose_exploration asks it).
create function private.way_of_place(campaign uuid, place uuid, without uuid default null) returns text
language sql stable security definer set search_path = '' as $$
  with chain as (
    select * from private.exploration_chain(way_of_place.campaign, way_of_place.place)
  ),
  marked as (
    select exists (select 1 from chain where mark is not null) as yes
  ),
  said as (
    select c.depth, case when x.way is not null and x.id is distinct from without and (x.over_mark or not marked.yes) then x.way else c.mark end as way
    from chain c
    cross join marked
    left join lateral private.exploration_choice_of(way_of_place.campaign, way_of_place.place, c.entry_row) x on true
  )
  select case
    when not exists (select 1 from chain) then (
      select x.way from private.exploration_choice_of(way_of_place.campaign, way_of_place.place, null) x where x.id is distinct from without
    )
    else coalesce(
      (select s.way from said s where s.way is not null order by s.depth limit 1),
      (select case when c.area_mode = 'dungeon' then 'dungeon' else 'wilderness' end from chain c where c.is_area order by c.depth limit 1),
      'wilderness'
    )
  end;
$$;
revoke execute on function private.way_of_place(uuid, uuid, uuid) from public, anon, authenticated;

-- 4. The GM's choice (exploration.choose) -----------------------------------------------------------------------------------

-- Gives back the place's standing row, or null when there is none and the pack's own way was picked. A repeat changes
-- nothing. Refused (42501) for anyone but the campaign's GM.
create function public.choose_exploration(place uuid, way text) returns public.exploration_choices
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  own_entry uuid;
  pack_way text;
  row_now public.exploration_choices;
  new_way text := choose_exploration.way;
begin
  -- Locked, so that two taps at once make one row.
  select * into here from public.places p where p.id = choose_exploration.place and not p.undone for update;
  if (select auth.uid()) is null or here.id is null or not private.is_gm(here.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if new_way is null or new_way not in ('dungeon', 'wilderness', 'waterborne') then
    raise exception 'That isn''t a way of exploring.';
  end if;
  select c.entry_row into own_entry from private.exploration_chain(here.campaign_id, here.id) c where c.depth = 0;
  select c.mark into pack_way from private.exploration_chain(here.campaign_id, here.id) c where c.mark is not null order by c.depth limit 1;
  select * into row_now from private.exploration_choice_of(here.campaign_id, here.id, own_entry);
  -- The pack's own way: this place's choice ends, unless an override further up would then decide otherwise.
  if new_way = pack_way and private.way_of_place(here.campaign_id, here.id, row_now.id) = pack_way then
    new_way := null;
  end if;
  if row_now.id is null then
    if new_way is null then
      return null;
    end if;
    insert into public.exploration_choices (campaign_id, place_id, way, over_mark)
    values (here.campaign_id, here.id, new_way, pack_way is not null)
    returning * into row_now;
  elsif row_now.way is distinct from new_way or (new_way is not null and row_now.over_mark <> (pack_way is not null)) then
    update public.exploration_choices x set way = new_way, over_mark = (new_way is not null and pack_way is not null)
    where x.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.choose_exploration(uuid, text) from public, anon;
grant execute on function public.choose_exploration(uuid, text) to authenticated, service_role;

-- 5. What players read -----------------------------------------------------------------------------------------------------

-- Each of the reader's groups that stands at a place, with its way of exploring and nothing else of the place; the way is
-- null where the expedition's method says it (a typed place). The campaign's GM, naming nobody, reads every group's.
create function public.group_exploration(campaign uuid, as_player uuid default null)
returns table (group_number integer, way text)
language sql stable security definer set search_path = '' as $$
  select g.number, private.way_of_place(group_exploration.campaign, gp.place_id)
  from public.party_groups g
  cross join lateral private.current_group_place(group_exploration.campaign, g.number) gp
  where g.campaign_id = group_exploration.campaign and gp.id is not null
    and ((as_player is null and private.is_gm(group_exploration.campaign)) or private.group_read_as(group_exploration.campaign, g.number, as_player))
  order by g.number;
$$;
revoke execute on function public.group_exploration(uuid, uuid) from public, anon;
grant execute on function public.group_exploration(uuid, uuid) to authenticated, service_role;

-- The places each of the reader's groups has visited, on any expedition that wasn't undone, in the order they first came:
-- the place's id and its name for players, and nothing more (no word of it, no pack id, no sign of what isn't shown).
create function public.visited_place_names(campaign uuid, as_player uuid default null)
returns table (group_number integer, place_id uuid, place_name text)
language sql stable security definer set search_path = '' as $$
  select v.group_number, p.id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name))
  from (
    select gp.group_number, gp.place_id, min(gp.created_at) as came
    from public.group_places gp
    join public.expeditions x on x.id = gp.expedition_id and not x.undone
    where gp.campaign_id = visited_place_names.campaign and not gp.undone
      and private.group_read_as(visited_place_names.campaign, gp.group_number, as_player)
    group by gp.group_number, gp.place_id
  ) v
  join public.places p on p.id = v.place_id and not p.undone
  order by v.group_number, v.came, p.id;
$$;
revoke execute on function public.visited_place_names(uuid, uuid) from public, anon;
grant execute on function public.visited_place_names(uuid, uuid) to authenticated, service_role;

-- The players' Scene in one read, with the two parts above; otherwise as it was.
create or replace function public.scene_for_players(campaign uuid, as_player uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  -- A player naming themselves reads as themselves: nobody named.
  reader uuid := case when as_player = me then null else as_player end;
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = me;
  -- Refused (⚑ 6): someone outside the campaign; anyone but its GM naming a player; the GM naming someone not in it.
  if my_role is null
    or (reader is not null and (
      my_role <> 'gm'
      or not exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = reader)
    )) then
    return jsonb_build_object('refused', true);
  end if;
  -- One statement: the tick and every part are read from the same snapshot.
  return jsonb_build_object(
    'role', my_role,
    'as_player', reader,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object(
        'mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day,
        'season_not_now_at', c.season_not_now_at, 'name', c.name, 'sigil_asset_id', c.sigil_asset_id
      )
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      'groups_meeting', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.groups_meeting(campaign) with ordinality r), '[]'::jsonb),
      'scene_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'known_places_campaign', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.known_places_campaign(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_here', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_here(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_rules_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_rules_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_card_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_card_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'knowledge_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.knowledge_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'map_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.map_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'campaign_ways_on', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.campaign_ways_on(campaign, reader) with ordinality r), '[]'::jsonb),
      'encounter_check_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.encounter_check_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.group_exploration(campaign, reader) with ordinality r), '[]'::jsonb),
      'visited_place_names', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.visited_place_names(campaign, reader) with ordinality r), '[]'::jsonb),
      'revealed_words', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.revealed_words(campaign) with ordinality r), '[]'::jsonb)
    ) || case when reader is not null then '{}'::jsonb else jsonb_build_object(
      'scene_time', private.scene_part_time(campaign),
      'reminders', private.scene_part_reminders(campaign),
      'character_lights', private.scene_part_lights(campaign),
      'actor_names', private.scene_part_actor_names(campaign),
      'party_group_members', private.scene_part_group_members(campaign),
      'marchers', private.scene_part_marchers(campaign),
      'character_rests', private.scene_part_rests(campaign),
      'camps', private.scene_part_camps(campaign),
      'camp_entries', private.scene_part_camp_entries(campaign),
      'travel_groups', private.scene_part_travel_groups(campaign),
      'group_lost', private.scene_part_group_lost(campaign),
      'weather_rolls', private.scene_part_weather_rolls(campaign),
      'carrier_loads', private.scene_part_carrier_loads(campaign),
      'character_statuses', private.scene_part_statuses(campaign),
      'hook_sends', private.scene_part_hook_sends(campaign),
      'calls_seen', private.scene_part_calls_seen(campaign)
    ) || jsonb_build_object(
      'messages', private.scene_part_messages(campaign),
      'actors', private.scene_part_actors(campaign),
      'character_play', private.scene_part_character_play(campaign),
      'inventory_lines', private.scene_part_inventory_lines(campaign),
      'stashes', private.scene_part_stashes(campaign),
      'item_truths', private.scene_part_item_truths(campaign),
      'finds_seen', private.scene_part_finds_seen(campaign),
      'members', private.scene_part_members(campaign),
      'purses', private.scene_part_purses(campaign)
    ) || jsonb_build_object(
      'requests', private.scene_part_requests(campaign),
      'marching_orders', private.scene_part_marching_orders(campaign)
    ) || jsonb_build_object(
      'my_characters', private.scene_part_my_characters(campaign),
      'my_member', private.scene_part_my_member(campaign),
      'my_alignments', private.player_tab_part_alignments(campaign),
      'field_definitions', private.player_tab_part_field_definitions(campaign),
      'companies', private.player_tab_part_companies(campaign),
      'party', private.scene_part_party(campaign)
    ) end
  );
end;
$$;

-- The GM's Scene in one read, with every group's way; otherwise as it was.
create or replace function public.scene_for_gm(campaign uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  -- Refused: anyone but the campaign's GM (a player, someone outside it).
  if not exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = me and m.base_role = 'gm') then
    return jsonb_build_object('refused', true);
  end if;
  return jsonb_build_object(
    'role', 'gm',
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object('mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day, 'season_not_now_at', c.season_not_now_at)
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      -- The reads the players' Scene shares (its own part functions).
      'scene_time', private.scene_part_time(campaign),
      'reminders', private.scene_part_reminders(campaign),
      'character_lights', private.scene_part_lights(campaign),
      'actor_names', private.scene_part_actor_names(campaign),
      'party_group_members', private.scene_part_group_members(campaign),
      'marchers', private.scene_part_marchers(campaign),
      'character_rests', private.scene_part_rests(campaign),
      'camps', private.scene_part_camps(campaign),
      'camp_entries', private.scene_part_camp_entries(campaign),
      'travel_groups', private.scene_part_travel_groups(campaign),
      'group_lost', private.scene_part_group_lost(campaign),
      'weather_rolls', private.scene_part_weather_rolls(campaign),
      'carrier_loads', private.scene_part_carrier_loads(campaign),
      'character_statuses', private.scene_part_statuses(campaign),
      'requests', private.scene_part_requests(campaign),
      'party', private.scene_part_party(campaign)
    ) || jsonb_build_object(
      -- The GM's own.
      'status_secrets', private.gm_scene_part_status_secrets(campaign),
      'clock_moves', private.gm_scene_part_clock_moves(campaign),
      'group_places', private.gm_scene_part_group_places(campaign),
      'places_here', private.gm_scene_part_places_here(campaign),
      'recent_places', private.gm_scene_part_recent_places(campaign),
      'expedition_places', private.gm_scene_part_expedition_places(campaign),
      'start_place', private.gm_scene_part_start_place(campaign),
      'rule_switches', private.gm_scene_part_rule_switches(campaign),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(g) order by g.group_number) from public.group_exploration(campaign) g), '[]'::jsonb),
      'way_states', private.gm_scene_part_way_states(campaign),
      'recharging', private.gm_scene_part_recharging(campaign),
      'table_pins', coalesce((select jsonb_agg(to_jsonb(p) order by p.pinned_at, p.id) from public.table_pins_now(campaign) p), '[]'::jsonb),
      'waiting_encounters', private.gm_scene_part_waiting_encounters(campaign),
      'encounter_hits', private.gm_scene_part_encounter_hits(campaign),
      'met_places', private.gm_scene_part_met_places(campaign),
      'check_reveals', private.gm_scene_part_check_reveals(campaign),
      'undone_dismissals', private.gm_scene_part_undone_dismissals(campaign),
      'weather_people', private.gm_scene_part_weather_people(campaign),
      'actor_classes', private.gm_scene_part_actor_classes(campaign),
      'who_went', private.gm_scene_part_who_went(campaign)
    )
  );
end;
$$;
