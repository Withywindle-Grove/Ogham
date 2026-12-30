-- The encounter checks of a town (#2277; docs/specs/town.md, TWN13, L13): what the GM's page reads of them, and nothing for a player.
-- A roll of a town's check is a row of public.check_results with the key `town:<the town's place>:<the check's id>`, so
-- it has its log line and its Undo already.
--
-- What it changes, plainly.
--   1. A town's check stays the GM's: Start downtime does not open it. Only the GM's own hand shows one.
--   2. The roll, its Undo and the switch of a place's encounters tell no player's device that something changed: the
--      campaign's signal moves as for any act of the GM's, and says nothing more.
--   3. The GM's `town` part has `encounters`: the rolls that stand.
--   4. public.encounter_check_for_players: no row for a group in a town.
--   5. The pack's `betweenAdventures.checks` (a chance and a table) stay the GM's, as an exploration mode's checks do. The
--      rest of the section stays the players' to read. Rules sets stored before are filed again.
-- It replaces five functions and one trigger. It drops, renames and deletes no data: step 5 moves a part of a stored
-- rules set from its readable half to its GM half, which holds the whole of it.

-- 1 and 2. --------------------------------------------------------------------------------------------------------------

-- Its name sorts after check_result_rules, whose answer it changes, and before the triggers that word a result.
create function private.town_check_stays_gm() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.revealed := new.revealed_by_hand;
  if not new.revealed and (tg_op = 'INSERT' or not old.revealed) then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  return new;
end;
$$;
revoke execute on function private.town_check_stays_gm() from public, anon, authenticated;
create trigger town_check_stays_gm before insert or update on public.check_results
  for each row when (new.check_key like 'town:%') execute function private.town_check_stays_gm();

-- No player's read holds the switch of a place's encounters.
create function private.encounters_switch_quiet() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.own_trade', 'on', true);
  return new;
end;
$$;
revoke execute on function private.encounters_switch_quiet() from public, anon, authenticated;
create trigger encounters_switch_quiet before insert or update on public.place_rule_switches
  for each row when (new.which = 'encounters') execute function private.encounters_switch_quiet();
-- The same trigger as in 20261113120000_dec_7_3_place_check_and_rules.sql, but for that switch.
drop trigger tick_place_rule_switch on public.place_rule_switches;
create trigger tick_place_rule_switch after insert or update on public.place_rule_switches
  for each row when (new.which <> 'encounters') execute function private.tick_place_rule_switch();

-- 3. --------------------------------------------------------------------------------------------------------------------

-- The newest rolls of the campaign's town checks, the newest first; the page says which count now. The GM's alone.
create function private.gm_scene_town_encounters(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.is_gm(gm_scene_town_encounters.campaign) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'town_id', split_part(r.check_key, ':', 2),
      'check_id', substr(r.check_key, length(split_part(r.check_key, ':', 2)) + 7),
      'at_seconds', r.at_seconds) order by r.created_at desc, r.id)
    from (
      select c.* from public.check_results c
      where c.campaign_id = gm_scene_town_encounters.campaign and c.check_key like 'town:%' and not c.undone
      order by c.created_at desc, c.id
      limit 40
    ) r
  ), '[]'::jsonb);
end;
$$;
revoke execute on function private.gm_scene_town_encounters(uuid) from public, anon;
grant execute on function private.gm_scene_town_encounters(uuid) to authenticated, service_role;

-- builds on: private.gm_scene_part_town from 20270102001140_town_2246_gm_page.sql
create or replace function private.gm_scene_part_town(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'where', private.gm_scene_town_where(campaign),
    'here', private.gm_scene_town_here(campaign),
    'shops', private.gm_scene_town_shops(campaign),
    'orders', private.gm_scene_town_orders(campaign),
    'rooms', private.gm_scene_town_rooms(campaign),
    'arrival', private.gm_scene_town_arrival(campaign),
    'encounters', private.gm_scene_town_encounters(campaign)
  );
$$;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- As there, and: nothing for a group whose last shown place is a town or stands in one.
-- builds on: public.encounter_check_for_players(uuid, uuid) from 20270102000005_speed_2310_players_scene_plans.sql
create or replace function public.encounter_check_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, checked jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.pack_id, p.pack_entry_id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as shown_name,
      -- A town, by its row or the GM's mark, or a place that the pack puts in one, whether its row is made or not (L13).
      p.settlement is not null or p.safety is not null or exists (
        select 1 from private.place_chain_whole(p.pack_id, p.pack_entry_id) c
        left join public.library_entry_secrets h on h.id = (c.entry).id
        where jsonb_typeof(((c.entry).data || coalesce(h.data, '{}'::jsonb)) -> 'settlement') = 'object'
      ) as in_town
    from mine
    cross join lateral private.group_visits(campaign, mine.number) gp
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null
    join public.places p on p.id = gp.place_id and not p.undone
    where private.place_shown(campaign, gp.group_number, p.id)
    order by gp.group_number, gp.created_at desc, gp.id desc
  ),
  -- The nearest place in its chain with an encounter check decides (07: a child's own check wins), the GM's part counted.
  -- `ec` is the check as players may read it: null when the pack keeps it for the GM.
  deciding as (
    select distinct on (l.group_number) l.group_number, l.pack_id, l.shown_name, c.depth, c.entry,
      (c.entry).data -> 'encounterCheck' as ec
    from last_shown l
    cross join lateral private.place_chain(l.pack_id, l.pack_entry_id) c
    left join public.library_entry_secrets h on h.id = (c.entry).id
    where l.pack_id is not null and not l.in_town and jsonb_typeof(((c.entry).data || coalesce(h.data, '{}'::jsonb)) -> 'encounterCheck') = 'object'
    order by l.group_number, c.depth
  )
  select d.group_number,
    case when d.depth = 0 then d.shown_name else private.shown_place_name(campaign, d.group_number, d.pack_id, (d.entry).pack_entry_id, d.shown_name) end,
    case when (d.ec -> 'none') = 'true'::jsonb then jsonb_build_object('none', true)
    else jsonb_strip_nulls(jsonb_build_object(
      'when', d.ec -> 'when',
      'every', d.ec -> 'every',
      'chance', d.ec -> 'chance')) end
  from deciding d
  where exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = d.pack_id)
    and jsonb_typeof(d.ec) = 'object'
    -- G-27 (dg-3): a "none" stands in for the setting's check; any other check only when it says it replaces it. A
    -- `none` that isn't `true` is no check at all.
    and ((d.ec -> 'none') = 'true'::jsonb or (not (d.ec ? 'none') and (d.ec -> 'replacesScheduled') = 'true'::jsonb))
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = d.pack_id
         and private.switch_names_place(s.entry_id, d.entry)
         and s.rule_id = 'encounterCheck' and s.which = 'inForce' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true)
  order by d.group_number;
end;
$$;

-- 5. --------------------------------------------------------------------------------------------------------------------

-- The section as players read it: no `checks`, on it or in an override of its own.
create function private.between_adventures_for_players(section jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (section - 'checks') || case when jsonb_typeof(section -> 'byOption') = 'object' then jsonb_build_object('byOption', (
    select coalesce(jsonb_object_agg(o.key, case when jsonb_typeof(o.value) = 'object' then o.value - 'checks' else o.value end), '{}'::jsonb)
    from jsonb_each(section -> 'byOption') o
  )) else '{}'::jsonb end;
$$;
revoke execute on function private.between_adventures_for_players(jsonb) from public, anon;
grant execute on function private.between_adventures_for_players(jsonb) to authenticated, service_role;

-- As there, and: `betweenAdventures`, when it holds checks.
-- builds on: private.hidden_keys from 20261211020000_lr10_1054_open_panels.sql
create or replace function private.hidden_keys(kind text, data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array(
    select distinct k from (
      select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end) as k
      union all
      select e.key from jsonb_each(case when kind = 'rulesSet' then data else '{}'::jsonb end) e
      where e.key in ('monsters', 'magicItems', 'procedures')
        or (jsonb_typeof(e.value) = 'object' and (e.value -> 'gmOnly') = 'true'::jsonb)
      union all
      select e.key from jsonb_each(case when kind = 'patron' and jsonb_typeof(data) = 'object' then data else '{}'::jsonb end) e
      where e.key in ('cult', 'statBlockId')
      union all
      select e.key from jsonb_each(case when kind = 'item' and jsonb_typeof(data) = 'object' then data else '{}'::jsonb end) e
      where e.key = 'startsUnidentified'
      union all
      select 'gmReference' where kind = 'rulesSet' and data ? 'gmReference'
        and private.gm_reference_for_players(data -> 'gmReference') is distinct from data -> 'gmReference'
      union all
      select 'byOption' where kind = 'rulesSet' and jsonb_typeof(data -> 'byOption') = 'object'
        and private.overrides_for_players(data) is distinct from data -> 'byOption'
      union all
      select 'specialSeasons' where kind = 'rulesSet' and jsonb_typeof(data -> 'specialSeasons') = 'array'
        and private.special_seasons_for_players(data -> 'specialSeasons') is distinct from data -> 'specialSeasons'
      union all
      select 'weather' where kind = 'rulesSet' and jsonb_typeof(data -> 'weather') = 'object'
        and private.weather_for_players(data -> 'weather') is distinct from data -> 'weather'
      union all
      select 'exploration' where kind = 'rulesSet' and jsonb_typeof(data -> 'exploration') = 'object'
        and private.exploration_for_players(data -> 'exploration') is distinct from data -> 'exploration'
      union all
      select 'betweenAdventures' where kind = 'rulesSet' and jsonb_typeof(data -> 'betweenAdventures') = 'object'
        and private.between_adventures_for_players(data -> 'betweenAdventures') is distinct from data -> 'betweenAdventures'
    ) keys
  );
$$;

-- As there, and: an override's `betweenAdventures` without its checks.
-- builds on: private.overrides_for_players from 20261211020000_lr10_1054_open_panels.sql
create or replace function private.overrides_for_players(data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with secret_sections as (
    select array['monsters', 'magicItems', 'procedures'] || coalesce(array(
      select e.key from jsonb_each(data) e where jsonb_typeof(e.value) = 'object' and (e.value -> 'gmOnly') = 'true'::jsonb
    ), '{}') || coalesce(array(
      select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end)
    ), '{}') as names
  )
  select coalesce(jsonb_object_agg(o.key,
      case when jsonb_typeof(o.value) = 'object' then
        (o.value - (select names from secret_sections) - 'gmReference' - coalesce(array(
          select p.key from jsonb_each(o.value) p where jsonb_typeof(p.value) = 'object' and (p.value -> 'gmOnly') = 'true'::jsonb
        ), '{}'))
        || case when jsonb_typeof(o.value -> 'magicItems' -> 'charges') = 'object'
             then jsonb_build_object('magicItems', jsonb_build_object('charges', o.value -> 'magicItems' -> 'charges'))
             else '{}'::jsonb end
        || case when not exists (select 1 from secret_sections ss where 'gmReference' = any (ss.names))
               and coalesce(jsonb_array_length(private.gm_reference_for_players(o.value -> 'gmReference')), 0) > 0
             then jsonb_build_object('gmReference', private.gm_reference_for_players(o.value -> 'gmReference'))
             else '{}'::jsonb end
        || case when jsonb_typeof(o.value -> 'specialSeasons') = 'array' and not exists (select 1 from secret_sections ss where 'specialSeasons' = any (ss.names))
             then jsonb_build_object('specialSeasons', private.special_seasons_for_players(o.value -> 'specialSeasons'))
             else '{}'::jsonb end
        || case when jsonb_typeof(o.value -> 'weather') = 'object' and not exists (select 1 from secret_sections ss where 'weather' = any (ss.names))
               and (o.value -> 'weather' -> 'gmOnly') is distinct from 'true'::jsonb
             then jsonb_build_object('weather', private.weather_for_players(o.value -> 'weather'))
             else '{}'::jsonb end
        || case when jsonb_typeof(o.value -> 'exploration') = 'object' and not exists (select 1 from secret_sections ss where 'exploration' = any (ss.names))
               and (o.value -> 'exploration' -> 'gmOnly') is distinct from 'true'::jsonb
             then jsonb_build_object('exploration', private.exploration_for_players(o.value -> 'exploration'))
             else '{}'::jsonb end
        || case when jsonb_typeof(o.value -> 'betweenAdventures') = 'object' and not exists (select 1 from secret_sections ss where 'betweenAdventures' = any (ss.names))
               and (o.value -> 'betweenAdventures' -> 'gmOnly') is distinct from 'true'::jsonb
             then jsonb_build_object('betweenAdventures', private.between_adventures_for_players(o.value -> 'betweenAdventures'))
             else '{}'::jsonb end
      else o.value end), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(data -> 'byOption') = 'object' then data -> 'byOption' else '{}'::jsonb end) o;
$$;

-- As there, and: `betweenAdventures` without its checks.
-- builds on: private.visible_of from 20261225150000_db_1966_update_speed.sql
create or replace function private.visible_of(kind text, data jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  keys text[] := private.hidden_keys(kind, data);
  labels text[] := private.one_hidden_labels(data);
  visible jsonb := data - keys - 'gmOnly';
  listed text[];
begin
  if kind = 'rulesSet' then
    if jsonb_typeof(data -> 'magicItems' -> 'charges') = 'object' then
      visible := visible || jsonb_build_object('magicItems', jsonb_build_object('charges', data -> 'magicItems' -> 'charges'));
    end if;
    if 'byOption' = any (keys) then
      visible := visible || jsonb_build_object('byOption', private.overrides_for_players(data));
    end if;
    -- The parts the rules set's own gmOnly list names stay the GM's whole.
    listed := array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end));
    if 'gmReference' = any (keys) and not ('gmReference' = any (listed))
      and coalesce(jsonb_array_length(private.gm_reference_for_players(data -> 'gmReference')), 0) > 0 then
      visible := visible || jsonb_build_object('gmReference', private.gm_reference_for_players(data -> 'gmReference'));
    end if;
    if 'specialSeasons' = any (keys) and not ('specialSeasons' = any (listed)) then
      visible := visible || jsonb_build_object('specialSeasons', private.special_seasons_for_players(data -> 'specialSeasons'));
    end if;
    if 'weather' = any (keys) and (data -> 'weather' -> 'gmOnly') is distinct from 'true'::jsonb and not ('weather' = any (listed)) then
      visible := visible || jsonb_build_object('weather', private.weather_for_players(data -> 'weather'));
    end if;
    if 'exploration' = any (keys) and (data -> 'exploration' -> 'gmOnly') is distinct from 'true'::jsonb and not ('exploration' = any (listed)) then
      visible := visible || jsonb_build_object('exploration', private.exploration_for_players(data -> 'exploration'));
    end if;
    if 'betweenAdventures' = any (keys) and (data -> 'betweenAdventures' -> 'gmOnly') is distinct from 'true'::jsonb and not ('betweenAdventures' = any (listed)) then
      visible := visible || jsonb_build_object('betweenAdventures', private.between_adventures_for_players(data -> 'betweenAdventures'));
    end if;
  end if;
  if cardinality(labels) > 0 and not ('fields' = any (keys)) then
    visible := visible || jsonb_build_object('fields', (data -> 'fields') - labels);
  end if;
  return visible;
end;
$$;

-- The rules sets stored before, as 20261211021000_lr10_1054_panel_provenance.sql filed them: the hidden part gets the
-- whole section and the whole overrides first, then the readable part gets the players' copy. Nobody made this change, so
-- it has no log line.
create temporary table town_checks_refile as
select w.id, w.pack_id, w.whole, private.visible_of('rulesSet', w.whole) as players
from (
  select e.id, e.pack_id, e.data as readable, e.data || coalesce(s.data, '{}'::jsonb) as whole
  from public.library_entries e left join public.library_entry_secrets s on s.id = e.id
  where e.kind = 'rulesSet'
) w
where (w.readable -> 'betweenAdventures') is distinct from (private.visible_of('rulesSet', w.whole) -> 'betweenAdventures')
  or (w.readable -> 'byOption') is distinct from (private.visible_of('rulesSet', w.whole) -> 'byOption');

alter table public.library_entries disable trigger split_hidden_fields;
alter table public.library_entries disable trigger log_change;
alter table public.library_entries disable trigger refuse_when_retired;
alter table public.library_entry_secrets disable trigger log_change;
alter table public.library_entry_secrets disable trigger refuse_when_retired;

insert into public.library_entry_secrets as s (id, pack_id, data)
select r.id, r.pack_id,
  case when r.whole ? 'betweenAdventures' then jsonb_build_object('betweenAdventures', r.whole -> 'betweenAdventures') else '{}'::jsonb end
    || case when r.whole ? 'byOption' then jsonb_build_object('byOption', r.whole -> 'byOption') else '{}'::jsonb end
from town_checks_refile r
on conflict (id) do update set data = s.data || excluded.data;

update public.library_entries e
  set data = (e.data - 'betweenAdventures' - 'byOption')
    || case when r.players ? 'betweenAdventures' then jsonb_build_object('betweenAdventures', r.players -> 'betweenAdventures') else '{}'::jsonb end
    || case when r.players ? 'byOption' then jsonb_build_object('byOption', r.players -> 'byOption') else '{}'::jsonb end
  from town_checks_refile r
  where e.id = r.id;

-- Checks put off to the end run now, before the triggers come back.
set constraints all immediate;
alter table public.library_entry_secrets enable trigger refuse_when_retired;
alter table public.library_entry_secrets enable trigger log_change;
alter table public.library_entries enable trigger refuse_when_retired;
alter table public.library_entries enable trigger log_change;
alter table public.library_entries enable trigger split_hidden_fields;

drop table town_checks_refile;
