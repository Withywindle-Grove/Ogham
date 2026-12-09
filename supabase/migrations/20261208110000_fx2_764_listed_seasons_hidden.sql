-- #764 review finding 1 (fixes loop 2, V1; hard rule 5): a rules set that names `specialSeasons` in its own `gmOnly`
-- list keeps every special season from players, at the top level as in an optional rule's override (#742).
--
-- The leak, plainly. private.visible_of took a listed `specialSeasons` out of the readable part, then added the
-- players' copy back (the seasons less their start chances and encounter swaps) whenever `specialSeasons` was among
-- the hidden keys, without reading the list. Its `weather` and `exploration` branches already read it.
--
-- What it changes.
--   private.visible_of  replaces the newest (20261130200000_g70_one_hidden_field.sql): the
--                       `specialSeasons` branch adds the players' copy back only when the rules set's own `gmOnly`
--                       list does not name it, as the `weather` and `exploration` branches do. Nothing else changes.
--                       private.split_hidden_fields and import_pack's "what changed" line call it, so they follow.
--   Existing rules sets whose `gmOnly` list names `specialSeasons` and whose readable part still holds it are re-filed
--                       in place, as 20261207190000_fx2_742_gm_only_list_in_overrides.sql did: the whole
--                       `specialSeasons` goes to the hidden part first (added to what is there), then leaves the
--                       readable part. Nothing is lost: the GM's read lays the hidden part over the readable one.
--   Pack stamps         the `bump_content_rev_*` triggers (20261107120000_perf_pack_stamps.sql) stay on, so an
--                       affected pack's content stamp moves and devices read it again, on purpose: they must drop the
--                       seasons they hold.
-- No table, column, grant or read rule changes. Drops, renames or deletes no data; no row is removed.

-- builds on: private.visible_of from 20261130200000_g70_one_hidden_field.sql

-- As in 20261130200000_g70_one_hidden_field.sql, plus: a `specialSeasons` the rules set's gmOnly list names is not
-- added back for players.
create or replace function private.visible_of(kind text, data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (data - private.hidden_keys(kind, data) - 'gmOnly')
    || case
         when kind = 'rulesSet' and jsonb_typeof(data -> 'magicItems' -> 'charges') = 'object'
           then jsonb_build_object('magicItems', jsonb_build_object('charges', data -> 'magicItems' -> 'charges'))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'byOption' = any (private.hidden_keys(kind, data))
           then jsonb_build_object('byOption', private.overrides_for_players(data))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'specialSeasons' = any (private.hidden_keys(kind, data))
           and not ('specialSeasons' = any (array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end))))
           then jsonb_build_object('specialSeasons', private.special_seasons_for_players(data -> 'specialSeasons'))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'weather' = any (private.hidden_keys(kind, data))
           and (data -> 'weather' -> 'gmOnly') is distinct from 'true'::jsonb
           and not ('weather' = any (array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end))))
           then jsonb_build_object('weather', private.weather_for_players(data -> 'weather'))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'exploration' = any (private.hidden_keys(kind, data))
           and (data -> 'exploration' -> 'gmOnly') is distinct from 'true'::jsonb
           and not ('exploration' = any (array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end))))
           then jsonb_build_object('exploration', private.exploration_for_players(data -> 'exploration'))
         else '{}'::jsonb
       end
    || case
         when cardinality(private.one_hidden_labels(data)) > 0 and not ('fields' = any (private.hidden_keys(kind, data)))
           then jsonb_build_object('fields', (data -> 'fields') - private.one_hidden_labels(data))
         else '{}'::jsonb
       end;
$$;

-- Rules sets whose gmOnly list names specialSeasons and whose readable part still holds it: worked out on the whole
-- entry (its hidden part added back).
create temporary table listed_seasons_refile as
select w.id, w.pack_id, w.data
from (
  select e.id, e.pack_id, e.data as readable, e.data || coalesce(s.data, '{}'::jsonb) as data
  from public.library_entries e left join public.library_entry_secrets s on s.id = e.id
  where e.kind = 'rulesSet'
) w
where jsonb_typeof(w.data -> 'gmOnly') = 'array'
  and (w.data -> 'gmOnly') ? 'specialSeasons'
  and w.readable ? 'specialSeasons';

-- The split is paused, as this isn't a change anyone made.
alter table public.library_entries disable trigger split_hidden_fields;
alter table public.library_entries disable trigger log_change;
alter table public.library_entries disable trigger refuse_when_retired;
alter table public.library_entry_secrets disable trigger log_change;
alter table public.library_entry_secrets disable trigger refuse_when_retired;

-- The hidden part gets the whole special seasons (added to what's there), before the readable part loses them.
insert into public.library_entry_secrets as s (id, pack_id, data)
select r.id, r.pack_id, jsonb_build_object('specialSeasons', r.data -> 'specialSeasons')
from listed_seasons_refile r
on conflict (id) do update set data = s.data || excluded.data;

-- The readable part keeps no special season.
update public.library_entries e
  set data = e.data - 'specialSeasons'
  from listed_seasons_refile r
  where e.id = r.id;

-- The hidden part's link to its entry is checked at commit (deferred); run those checks now, or turning the triggers
-- back on is refused ("pending trigger events"; as in 20261207190000_fx2_742_gm_only_list_in_overrides.sql).
set constraints all immediate;

alter table public.library_entry_secrets enable trigger refuse_when_retired;
alter table public.library_entry_secrets enable trigger log_change;
alter table public.library_entries enable trigger refuse_when_retired;
alter table public.library_entries enable trigger log_change;
alter table public.library_entries enable trigger split_hidden_fields;

drop table listed_seasons_refile;
