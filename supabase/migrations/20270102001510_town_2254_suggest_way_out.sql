-- A town's names say which place is a way out (#2254, #2255; docs/specs/town.md, TWN14, L2, L5, L12): the player's page of a
-- road has the tile Suggest a place.
--   * private.town_names_in (a new body, the same rights): a row of a place that the pack marks `wayOut: true` has the key
--     `way_out`, true. Every other row has no such key, so nothing tells a road that is hidden from a place that is none.
-- WHO MAY READ IT: whoever read the row before, and by the rule of `lodging`: the key comes only with `listed`, the place's
-- own open eye (or the GM's move of the reader's own character there), and only from the part of the pack's entry that
-- players may read, so a pack that keeps `wayOut` for the GM sends none. A road named by the map's key alone has none. Adds
-- no table, no column and no public function; drops, renames and deletes no data; changes no row.
-- no-canary: no new name in public, and the key is a mark with no words of its own.

-- What a reader can name in these towns, as private.town_names_to gives it, with the town's id. Worked out once in a read.
-- builds on: private.town_names_in from 20270102001420_town_2256_inn_named.sql
create or replace function private.town_names_in(towns uuid[], reader uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select coalesce(jsonb_agg(
    jsonb_build_object('town_id', t.id) || to_jsonb(n) || coalesce(marks.of_place, '{}'::jsonb)
    order by t.id, n.common, lower(n.name), n.entry_key), '[]'::jsonb)
  from public.places t
  cross join lateral private.town_names_to(t, town_names_in.reader) n
  left join lateral (
    -- The key has the id that the place has now (private.town_names), so this is one look-up in the pack.
    select case when exists (
        select 1 from jsonb_array_elements(case jsonb_typeof(l.data -> 'offers') when 'array' then l.data -> 'offers' when 'string' then jsonb_build_array(l.data -> 'offers') else '[]'::jsonb end) o(value)
        where jsonb_typeof(o.value) = 'string' and private.stock_trim(o.value #>> '{}') = 'lodging'
      ) then '{"lodging": true}'::jsonb else '{}'::jsonb end
      || case when l.data -> 'wayOut' = 'true'::jsonb then '{"way_out": true}'::jsonb else '{}'::jsonb end as of_place
    from public.library_entries l
    where n.listed and not n.common and left(n.entry_key, 6) = 'place:' and t.pack_id is not null
      and l.pack_id = t.pack_id and l.kind = 'location' and l.pack_entry_id = substr(n.entry_key, 7)
    limit 1
  ) marks on true
  where t.id = any (town_names_in.towns)
  );
end;
$$;
revoke execute on function private.town_names_in(uuid[], uuid) from public, anon, authenticated;
