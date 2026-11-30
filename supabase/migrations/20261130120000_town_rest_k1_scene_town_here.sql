-- The town, the rest: piece K1's signal (ticket #278; docs/specs/town-rest.md, "Piece K", "Three migrations, named";
-- trk-1, docs/design/rulings/town-rest-k1-2026-11-30.md). Data and logic only: what the players' town reads.
-- public.scene_town_here tells a player that their group is in a town shown to them, even when no place in that town is
-- shown yet, so frame 54-5 A ("Your GM hasn't shown any places here yet.") and a failed first read can be drawn.
--   * It sends one row per such group: the group's number, and nothing more. Never a place, an entry, a name or a count
--     (hard rule 5).
--   * "In a town shown to them" is exactly public.scene_town's own rule, less the entries: the group's current visit in
--     the newest expedition (private.town_visit), at a live place marked Safe or Hostile or a settlement, read as the
--     reader may (private.group_read_as), the town itself shown on that visit (a piece of it shown). So an outsider,
--     another campaign's member, a group whose town is not shown yet, and a group that has moved on get nothing.
--   * A separate read, not a new row or column in public.scene_town: every reader of scene_town (the town line, the
--     town's buttons, the "which page" rule, and any app already installed) keeps its rows exactly as before.
-- Both forms, as public.scene_town: the reader's own, and the GM's view as a player (C15f). Grants as scene_town's
-- (authenticated and the service role; not public, not anon). A new function only: nothing is dropped, renamed or
-- deleted, and no stored data is touched.

create function public.scene_town_here(campaign uuid, as_player uuid)
returns table (group_number integer)
language sql stable security definer set search_path = '' as $$
  select v.group_number
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places p on p.id = v.place_id and not p.undone and (p.safety is not null or p.settlement is not null)
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    -- The town itself is shown to this group: a piece of it shown on the visit (public.scene_town's rule).
    and exists (
      select 1 from public.piece_shows s
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where s.group_place_id = v.id and s.shown and not s.undone
    )
  order by v.group_number;
$$;
revoke execute on function public.scene_town_here(uuid, uuid) from public, anon;
grant execute on function public.scene_town_here(uuid, uuid) to authenticated, service_role;

-- The reader's own form, through the form above with nobody named.
create function public.scene_town_here(campaign uuid)
returns table (group_number integer)
language sql stable security definer set search_path = '' as $$
  select * from public.scene_town_here(campaign, null::uuid);
$$;
revoke execute on function public.scene_town_here(uuid) from public, anon;
grant execute on function public.scene_town_here(uuid) to authenticated, service_role;
