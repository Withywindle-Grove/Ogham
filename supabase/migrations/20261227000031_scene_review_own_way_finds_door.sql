-- A door that the map's file marks secret is found by a hidden way of its own alone (final review of the Scene, N2;
-- scene-build SB21; hard rule 5).
-- builds on: private.hidden_doors from 20261226021554_m11_1791_dungeon_doors.sql
-- As there, but a tie with `guess: true` (a hidden way that gives no point on this level, so it may be any door's) holds a
-- door back until its way is shown, and never finds a door marked secret. The GM's device sends no such tie for a door that
-- another way names by its point (src/modules/expedition/doorTies.ts), so that door waits for its own way alone.
-- Replaces one function; changes no row. Drops, renames and deletes nothing.

create or replace function private.hidden_doors(level public.level_grids) returns integer[]
language sql stable security definer set search_path = '' as $$
  with tied as (
    select (x ->> 'door')::integer as door, private.way_shown(level.campaign_id, t.pack_id, x ->> 'route') as shown,
      x -> 'hidden' = 'true'::jsonb or private.way_hidden(t.pack_id, x ->> 'route') as hides,
      x -> 'guess' is not distinct from 'true'::jsonb as guess
    from public.level_door_ties t, jsonb_array_elements(t.ties) x where t.grid_id = level.id
  )
  select coalesce(array_agg(n - 1 order by n), '{}')
  from (select d.value as door, d.ordinality::integer as n from jsonb_array_elements(level.doors) with ordinality d) d
  where exists (select 1 from tied where tied.door = n - 1 and tied.hides and not tied.shown)
    or (d.door -> 'secret' = 'true'::jsonb and not exists (select 1 from tied where tied.door = n - 1 and tied.hides and tied.shown and not tied.guess));
$$;
revoke execute on function private.hidden_doors(public.level_grids) from public, anon, authenticated;
