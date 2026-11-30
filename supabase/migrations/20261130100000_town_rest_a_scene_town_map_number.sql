-- The town, the rest: piece A (ticket #267; docs/specs/town-rest.md, "Piece A"; tsn-1, tsn-6,
-- docs/design/rulings/town-shop-numbers-2026-11-29.md; pn-1). Data and logic only: no screen.
-- The players' town list (public.scene_town, both forms) also sends each shown `place:<entry id>` entry's map number,
-- `map_number`: the pack location's `key`, which has one home, the place's own `packKey` (04, Place).
--   * Where it is read from: the place in town's own row (places.pack_key) when the place has one: a live place of the
--     same campaign and pack, its pack entry id the entry's, its parent the town's own pack entry (the rule of
--     private.town_part_of). With no row yet (piece I makes it when a piece is first shown), the same pack location
--     itself (library_entries, kind `location`, its `key`), only while the town's pack is attached to the campaign and
--     only when that location's parent is the town. Nothing else: a `service:` or `lodging:` entry, a place with no
--     key, a town made by hand and a place made by hand send none (null).
--   * pn-1: for a `place:` entry the name sent is the players' name, never the place's own where it has one: the row's
--     players' name, else the row's name (04: "blank: the place's name"); with no row yet, the location's
--     `playerView.name`; only when neither exists, the name in the town's list, as before. Other entries: as before.
--     The order is by the name sent, as before.
--   * The number rides only on rows the read already sends (a left lateral read of one row at most): a hidden entry, a
--     town not shown, an outsider and another campaign's member read nothing, as before (hard rule 5).
-- Postgres cannot add a returned column in place, so the read is dropped, in both forms, and made again with the column
-- added; each form's grants are given again as they were. A function only: no table, column or row is dropped, renamed
-- or deleted, and no stored data is touched.

drop function public.scene_town(uuid);
drop function public.scene_town(uuid, uuid);

-- builds on: public.scene_town from 20261122150000_c15f_reads_as_player.sql
create function public.scene_town(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, entry_key text, name text, kind text, open boolean, map_number text)
language sql stable security definer set search_path = '' as $$
  select v.group_number, coalesce(nullif(p.players_name, ''), p.name), e.key, coalesce(n.name, e.value ->> 'name'),
    coalesce(e.value ->> 'kind', ''), (e.value ->> 'open')::boolean, n.map_number
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places p on p.id = v.place_id and not p.undone and (p.safety is not null or p.settlement is not null)
  cross join lateral jsonb_each(p.town) e
  -- A `place:` entry of a pack town: its row, else its pack location (one row at most; none for any other entry).
  left join lateral (
    select
      case when q.id is not null then coalesce(nullif(q.players_name, ''), q.name)
        else nullif(private.stock_trim(case when jsonb_typeof(l.data -> 'playerView' -> 'name') = 'string' then l.data -> 'playerView' ->> 'name' end), '') end as name,
      case when q.id is not null then nullif(private.stock_trim(q.pack_key), '')
        else nullif(private.stock_trim(case when jsonb_typeof(l.data -> 'key') = 'string' then l.data ->> 'key' end), '') end as map_number
    from (select substr(e.key, 7) as entry_id) k
    left join public.places q on q.campaign_id = p.campaign_id and not q.undone
      and q.pack_id = p.pack_id and q.pack_entry_id = k.entry_id and q.pack_parent_id = p.pack_entry_id
    left join public.library_entries l on q.id is null
      and l.pack_id = p.pack_id and l.kind = 'location' and l.pack_entry_id = k.entry_id
      and (l.data ->> 'parentId') = p.pack_entry_id
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id)
    where left(e.key, 6) = 'place:' and p.pack_id is not null
    limit 1
  ) n on true
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and (e.value ->> 'shown') = 'true'
    -- The place itself is shown to this group: a piece of it shown on the visit.
    and exists (
      select 1 from public.piece_shows s
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where s.group_place_id = v.id and s.shown and not s.undone
    )
  order by v.group_number, lower(coalesce(n.name, e.value ->> 'name')), e.key;
$$;
revoke execute on function public.scene_town(uuid, uuid) from public, anon;
grant execute on function public.scene_town(uuid, uuid) to authenticated, service_role;

-- The reader's own form, through the form above with nobody named, as before.
-- builds on: public.scene_town from 20261122150000_c15f_reads_as_player.sql
create function public.scene_town(campaign uuid)
returns table (group_number integer, place_name text, entry_key text, name text, kind text, open boolean, map_number text)
language sql stable security definer set search_path = '' as $$
  select * from public.scene_town(campaign, null::uuid);
$$;
revoke execute on function public.scene_town(uuid) from public, anon;
grant execute on function public.scene_town(uuid) to authenticated, service_role;
