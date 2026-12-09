-- FX2-1 (G3, #742; spec docs/specs/fixes-loop-2.md, "FX2-1. G3: what a player's device receives"; hard rule 5): a
-- section a rules set's own `gmOnly` list names (`"gmOnly": ["lore"]`) is the GM's in an optional rule's override too.
--
-- The leak, plainly. private.hidden_keys already keeps a listed section of the rules set itself from players, but
-- private.overrides_for_players did not read the list, so `byOption.<choice>.lore` reached players' devices (the
-- readable part of library_entries, and so public.campaign_library); a listed `weather` or `exploration` in an override
-- went through the players' filter instead of being left out.
--
-- What it changes.
--   private.overrides_for_players  replaces the newest (20261102130000_m5b_g5_gm_reference_hidden.sql): the sections an
--                                  override loses for players include the names in the rules set's top-level `gmOnly`
--                                  list. A listed `weather`, `exploration` or `specialSeasons` is then left out of the
--                                  override whole (each is added back only when not among the hidden names). Its
--                                  signature is unchanged, so private.hidden_keys, private.visible_of and
--                                  private.split_hidden_fields follow without being replaced.
--   Existing rules sets            whose override carries a listed section are re-filed in place, as
--                                  20261102130000 did: the whole `byOption` goes to the hidden part (added to what is
--                                  there), and the readable part keeps the override as players may now read it. Nothing
--                                  is lost: the GM's read lays the hidden part over the readable one.
-- No table, column, grant or read rule changes. Drops, renames or deletes no data; no row is removed.

-- builds on: private.overrides_for_players from 20261102130000_m5b_g5_gm_reference_hidden.sql

-- As in 20261102130000_m5b_g5_gm_reference_hidden.sql, plus the rules set's own gmOnly list among the hidden names.
create or replace function private.overrides_for_players(data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with secret_sections as (
    select array['monsters', 'magicItems', 'procedures', 'gmReference'] || coalesce(array(
      select e.key from jsonb_each(data) e where jsonb_typeof(e.value) = 'object' and (e.value -> 'gmOnly') = 'true'::jsonb
    ), '{}') || coalesce(array(
      select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end)
    ), '{}') as names
  )
  select coalesce(jsonb_object_agg(o.key,
      case when jsonb_typeof(o.value) = 'object' then
        (o.value - (select names from secret_sections) - coalesce(array(
          select p.key from jsonb_each(o.value) p where jsonb_typeof(p.value) = 'object' and (p.value -> 'gmOnly') = 'true'::jsonb
        ), '{}'))
        || case when jsonb_typeof(o.value -> 'magicItems' -> 'charges') = 'object'
             then jsonb_build_object('magicItems', jsonb_build_object('charges', o.value -> 'magicItems' -> 'charges'))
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
      else o.value end), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(data -> 'byOption') = 'object' then data -> 'byOption' else '{}'::jsonb end) o;
$$;

-- Rules sets whose readable override is not what players may now read: worked out on the whole entry (its hidden part
-- added back).
create temporary table gm_only_list_refile as
select w.id, w.pack_id, w.data
from (
  select e.id, e.pack_id, e.data as readable, e.data || coalesce(s.data, '{}'::jsonb) as data
  from public.library_entries e left join public.library_entry_secrets s on s.id = e.id
  where e.kind = 'rulesSet'
) w
where jsonb_typeof(w.data -> 'byOption') = 'object'
  and jsonb_typeof(w.data -> 'gmOnly') = 'array'
  and 'byOption' = any (private.hidden_keys('rulesSet', w.data))
  and (w.readable -> 'byOption') is distinct from private.overrides_for_players(w.data);

-- The split is paused, as this isn't a change anyone made.
alter table public.library_entries disable trigger split_hidden_fields;
alter table public.library_entries disable trigger log_change;
alter table public.library_entries disable trigger refuse_when_retired;
alter table public.library_entry_secrets disable trigger log_change;
alter table public.library_entry_secrets disable trigger refuse_when_retired;

-- The hidden part gets the whole overrides (added to what's there).
insert into public.library_entry_secrets as s (id, pack_id, data)
select r.id, r.pack_id, jsonb_build_object('byOption', r.data -> 'byOption')
from gm_only_list_refile r
on conflict (id) do update set data = s.data || excluded.data;

-- The readable part keeps the overrides as players may read them.
update public.library_entries e
  set data = (e.data - 'byOption') || jsonb_build_object('byOption', private.overrides_for_players(r.data))
  from gm_only_list_refile r
  where e.id = r.id;

-- The hidden part's link to its entry is checked at commit (deferred); run those checks now, or turning the triggers
-- back on is refused ("pending trigger events"; as in 20261102130000_m5b_g5_gm_reference_hidden.sql).
set constraints all immediate;

alter table public.library_entry_secrets enable trigger refuse_when_retired;
alter table public.library_entry_secrets enable trigger log_change;
alter table public.library_entries enable trigger refuse_when_retired;
alter table public.library_entries enable trigger log_change;
alter table public.library_entries enable trigger split_hidden_fields;

drop table gm_only_list_refile;
