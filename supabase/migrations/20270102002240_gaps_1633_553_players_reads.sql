-- What players read of a rules set's overrides and of a pack's tables (#1633, #553; hard rule 5). Data and logic only.
--
-- What it changes, plainly.
--   #1633  A rules set's own `gmOnly` list may name `byOption` (what its optional rules change). Players then get none of
--          it, as for every other section the list can name. Rules sets stored before are filed again.
--   #553   Francis, 4 December 2026: "Any table in a rules part is readable by players, unless it is marked GM-only.
--          Toolkit and adventure tables stay the GM's." The database has one rule for who reads a table, the mark
--          `"gmOnly": false` on it (and never a table of rumours), and that rule stands. From now on the app's reader writes that
--          mark on such a table as a pack comes in (src/modules/library/openTables.ts); this file writes it on the tables
--          stored before. NEW TO PLAYERS: those tables, whole, in each campaign that uses the pack.
--          Left the GM's: a table with any word of its own in `gmOnly`, at its top or in a row, a hidden part, a title of its
--          own for players (`playerView`) or treasure in a row; a thing's own table; one that a GM-only panel names (Francis,
--          2 January 2027: "Keep these three closed"); a table of rumours; one the pack no longer has; one in a toolkit or adventure part, in a part the pack does not list, or in none.
-- It replaces one function (same arguments and grants). It drops, renames and deletes no data. Nobody made these changes, so
-- they have no log line. The way back for #553: take the mark off again, which closes the table at once. A table
-- opened here looks like one that its pack opened, so the list of them is saved before the push.

-- 1. A rules set's overrides (#1633) ------------------------------------------------------------------------------------

-- As there, and: `byOption` stays the GM's when the rules set's own gmOnly list names it.
-- builds on: private.visible_of from 20270102002010_town_2277_encounter_checks.sql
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
    -- The parts the rules set's own gmOnly list names stay the GM's whole.
    listed := array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end));
    if 'byOption' = any (keys) and not ('byOption' = any (listed)) then
      visible := visible || jsonb_build_object('byOption', private.overrides_for_players(data));
    end if;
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

-- 2. What is stored already ---------------------------------------------------------------------------------------------
-- supabase/tests/gaps-1633-553-players-reads.test.ts replays the block from the next line to "The filing ends".
-- The filing (#1633, #553)
do $filing$
begin
  alter table public.library_entries disable trigger split_hidden_fields;
  alter table public.library_entries disable trigger log_change;
  alter table public.library_entries disable trigger refuse_when_retired;

  -- The hidden half has held the whole of `byOption` since the list named it; the readable half loses its copy.
  update public.library_entries e set data = e.data - 'byOption'
  from public.library_entry_secrets s
  where e.kind = 'rulesSet' and s.id = e.id and e.data ? 'byOption' and s.data ? 'byOption'
    and jsonb_typeof(s.data -> 'gmOnly') = 'array' and (s.data -> 'gmOnly') ? 'byOption';

  -- The same conditions as src/modules/library/openTables.ts.
  update public.library_entries e set data = e.data || '{"gmOnly": false}'::jsonb
  from public.packs p
  where e.kind = 'table' and p.id = e.pack_id and not e.removed
    and not (e.data ? 'gmOnly') and not (e.data ? 'playerView') and not (e.data ? 'provenance')
    and jsonb_typeof(e.data -> 'part') = 'string' and private.stock_trim(e.data ->> 'part') <> ''
    and exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(p.extra_meta -> '$parts') = 'array' then p.extra_meta -> '$parts' else '[]'::jsonb end) part
      where part ->> 'kind' = 'rules' and part ->> 'id' = private.stock_trim(e.data ->> 'part')
    )
    and not exists (select 1 from public.library_entry_secrets s where s.id = e.id)
    and not private.is_rumours_table(e.data)
    and not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(e.data -> 'rows') = 'array' then e.data -> 'rows' else '[]'::jsonb end) r
      where jsonb_typeof(r) = 'object' and r ? 'treasure'
    )
    -- A thing's own table (public.item_table decides who reads it), and one with a mark for the GM inside it.
    and not exists (
      select 1 from (select jsonb_path_query(e.data, 'lax $.uses[*]') as use union all select jsonb_path_query(e.data, 'lax $.use[*]')) used
      where used.use #>> '{}' in ('treasure.itemUse', 'treasure.itemFound', 'treasure.itemReference')
    )
    and not jsonb_path_exists(e.data, 'lax $.**.gmOnly')
    -- One that a GM-only panel of the pack names (Francis, 2 January 2027): a panel at the top level, in a rules set, or in
    -- what an optional rule changes. A rules set that lists `gmReference` keeps all its panels, and one that lists
    -- `byOption` keeps those of its optional rules. A list on a top-level panel keeps its words only when it names `entries`.
    and not exists (
      select 1
      from public.library_entries x
      left join public.library_entry_secrets xs on xs.id = x.id
      cross join lateral (select x.data || coalesce(xs.data, '{}'::jsonb) as whole) w
      cross join lateral (
        select w.whole as panel,
          case when jsonb_typeof(w.whole -> 'gmOnly') = 'array' then (w.whole -> 'gmOnly') ? 'entries' else not private.panel_open_to_players(w.whole) end as closed
        where x.kind = 'gmReferencePanel'
        union all
        select held.value, jsonb_typeof(w.whole -> 'gmOnly') = 'array' and (w.whole -> 'gmOnly') ? 'gmReference' or not private.panel_open_to_players(held.value)
        from jsonb_array_elements(case when jsonb_typeof(w.whole -> 'gmReference') = 'array' then w.whole -> 'gmReference' else '[]'::jsonb end) held
        where x.kind = 'rulesSet'
        union all
        select held.value, jsonb_typeof(w.whole -> 'gmOnly') = 'array' and (w.whole -> 'gmOnly') ?| array['gmReference', 'byOption'] or not private.panel_open_to_players(held.value)
        from jsonb_each(case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end) option
        cross join lateral jsonb_array_elements(case when jsonb_typeof(option.value -> 'gmReference') = 'array' then option.value -> 'gmReference' else '[]'::jsonb end) held
        where x.kind = 'rulesSet'
      ) p
      cross join lateral (
        select jsonb_path_query(p.panel, 'lax $.**.tableId') as named
        union all
        select jsonb_path_query(p.panel, 'lax $.**.tableRef')
      ) n
      where x.pack_id = e.pack_id and x.kind in ('gmReferencePanel', 'rulesSet') and not x.removed
        and p.closed
        and private.stock_trim(regexp_replace(n.named #>> '{}', '^.*:', '')) = e.pack_entry_id
    );

  -- Checks put off to the end run now, before the triggers come back.
  set constraints all immediate;
  alter table public.library_entries enable trigger refuse_when_retired;
  alter table public.library_entries enable trigger log_change;
  alter table public.library_entries enable trigger split_hidden_fields;
end
$filing$;
-- The filing ends.
