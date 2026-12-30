-- A town's names say which place has lodgings (#2256; docs/specs/town.md, TWN3, TWN11, L2, L5): the player's page of an inn
-- has the tile Lodgings and food.
--   * private.town_names_in (a new body, the same rights): a row of a place that offers lodging has the key `lodging`, true.
--     Every other row has no such key, so nothing tells an inn that is hidden from a place that is none.
-- WHO MAY READ IT: whoever read the row before, and no more than `service` told: the key comes only with `listed`, the
-- place's own open eye (or the GM's move of the reader's own character there), and only from the part of the pack's entry
-- that players may read. Adds no table, no column and no public function; drops, renames and deletes no data; changes no row.
-- no-canary: no new name in public, and the key is a mark with no words of its own.

-- What a reader can name in these towns, as private.town_names_to gives it, with the town's id. Worked out once in a read.
-- builds on: private.town_names_in from 20270102000270_town_2247_players_read.sql
create or replace function private.town_names_in(towns uuid[], reader uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select coalesce(jsonb_agg(
    jsonb_build_object('town_id', t.id) || to_jsonb(n) || case when n.listed and not n.common and left(n.entry_key, 6) = 'place:' and t.pack_id is not null and exists (
      -- The key has the id that the place has now (private.town_names), so this is one look-up in the pack.
      select 1 from (select l.data from public.library_entries l where l.pack_id = t.pack_id and l.kind = 'location' and l.pack_entry_id = substr(n.entry_key, 7)) e
      cross join lateral jsonb_array_elements(case jsonb_typeof(e.data -> 'offers') when 'array' then e.data -> 'offers' when 'string' then jsonb_build_array(e.data -> 'offers') else '[]'::jsonb end) o(value)
      where jsonb_typeof(o.value) = 'string' and private.stock_trim(o.value #>> '{}') = 'lodging'
    ) then '{"lodging": true}'::jsonb else '{}'::jsonb end
    order by t.id, n.common, lower(n.name), n.entry_key), '[]'::jsonb)
  from public.places t
  cross join lateral private.town_names_to(t, town_names_in.reader) n
  where t.id = any (town_names_in.towns)
  );
end;
$$;
revoke execute on function private.town_names_in(uuid[], uuid) from public, anon, authenticated;
