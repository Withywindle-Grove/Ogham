-- Ticket #533, with nit 3 of the review of #532: what public.scene_town's comment says of a place in town whose list has
-- both its old id and its new one.
--
-- What it changes, plainly: that comment, and nothing a player reads. It said nothing is read for the old id; a place made
-- under it is still found, and must be (hard rule 5: else the GM's own name for the place would be sent). #533 itself is
-- in the app: the GM's list reads and hides a place under every id it had.
-- Replaces one body, its query word for word as before. Same signature, return columns, security settings and grants. No
-- table, column, policy or grant changes; drops, renames and deletes nothing, and writes no stored row.

-- builds on: public.scene_town from 20261203235000_renamed_place_reads_465.sql
create or replace function public.scene_town(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, entry_key text, name text, kind text, open boolean, map_number text)
language sql stable security definer set search_path = '' as $$
  select v.group_number, coalesce(nullif(p.players_name, ''), p.name), e.key, coalesce(n.name, e.value ->> 'name'),
    coalesce(e.value ->> 'kind', ''), (e.value ->> 'open')::boolean, n.map_number
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places p on p.id = v.place_id and not p.undone and (p.safety is not null or p.settlement is not null)
  -- The town's own entry, by the id it has now.
  left join lateral private.location_now(p.pack_id, p.pack_entry_id) t on true
  cross join lateral jsonb_each(p.town) e
  -- A `place:` entry of a pack town: its row, else its pack location (one row at most; none for any other entry). The
  -- location (`l`) is read through a rename, but for an old id whose new one the town's list also has. Its row (`q`) is the
  -- one made from that location, under its own id or one it had; a row made under the old id is found by that id all the
  -- same. So with both ids shown, both lines may tell one place's players' name and number. That read stays: without it the
  -- old line would tell the name the list keeps for the GM (pn-1). The GM's one row hides both (town.ts, `withEntry`).
  left join lateral (
    select
      case when q.id is not null then coalesce(nullif(q.players_name, ''), q.name)
        else nullif(private.stock_trim(case when jsonb_typeof(l.data -> 'playerView' -> 'name') = 'string' then l.data -> 'playerView' ->> 'name' end), '') end as name,
      case when q.id is not null then nullif(private.stock_trim(q.pack_key), '')
        else nullif(private.stock_trim(case when jsonb_typeof(l.data -> 'key') = 'string' then l.data ->> 'key' end), '') end as map_number
    from (select substr(e.key, 7) as entry_id) k
    left join lateral private.location_now(p.pack_id, k.entry_id) o
      on o.pack_entry_id = k.entry_id or not p.town ? ('place:' || o.pack_entry_id)
    left join lateral (
      select m.* from public.places m
      where m.campaign_id = p.campaign_id and not m.undone and m.pack_id = p.pack_id
        and (m.pack_entry_id in (k.entry_id, o.pack_entry_id)
          or ((o.data -> 'replaces') ? m.pack_entry_id
            and o.pack_entry_id = (select x.pack_entry_id from private.location_now(m.pack_id, m.pack_entry_id) x)))
        and (m.pack_parent_id in (p.pack_entry_id, t.pack_entry_id)
          or ((t.data -> 'replaces') ? m.pack_parent_id
            and t.pack_entry_id = (select x.pack_entry_id from private.location_now(m.pack_id, m.pack_parent_id) x)))
      order by (m.pack_entry_id = k.entry_id) desc, m.created_at, m.id
      limit 1
    ) q on true
    left join public.library_entries l on q.id is null and l.id = o.id
      and (l.data ->> 'parentId') in (p.pack_entry_id, t.pack_entry_id)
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
