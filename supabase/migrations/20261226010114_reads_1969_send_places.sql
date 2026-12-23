-- Where a hook or a rumour was given, told as every other read of a place tells it (#1969; docs/specs/scene-build.md, SB3;
-- hard rule 5; the review of #1924, finding 4).
--
-- Before: public.send_places named a place for a player when a row of its book text was shown to their group, by that
-- row's record alone. After Undo of the arrival the record still says shown, so the player's list of sends still named
-- the place. Now private.place_shown decides, which asks for a visit that stands.
--
-- It also answers one more column, `area_name`: the place directly above, for the players' Quest, which lists rumours by
-- area (frame 97-P11). A player reads it by the rule the list of the places visited uses (public.visited_place_names):
-- their group has been to the place, and may know the name above it (private.known_entry_name); else null.
--
-- Drops public.send_places and makes it again, with the same grants, because it answers one more column. No table, column,
-- trigger or policy changes; writes no row and deletes no data.

-- builds on: public.send_places from 20261223020000_m7_1658_put_away_archive_notes.sql
-- The live sends the reader may read (hook_sends' own rule, ca-1), each with the campaign clock it was sent at, its place's
-- name and the name of the place directly above. The GM: every send, and the GM's own names. A player: the players' names,
-- each only when their group may know it, else null, as for an older send; the two are apart. A typed place, and one of a
-- pack no longer attached, has nothing above it. `as_player`: the GM's view as that player; anyone else naming one reads
-- nothing.
drop function public.send_places(uuid, uuid);
create function public.send_places(campaign uuid, as_player uuid default null)
returns table (send_id uuid, place_name text, area_name text, clock_seconds bigint)
language sql stable security definer set search_path = '' as $$
  with reader as (
    select nullif(as_player, (select auth.uid())) as named, private.is_gm(campaign) as gm
  ),
  sends as materialized (
    select s.id, s.created_at, s.clock_seconds, p.id as place_id
    from reader r
    join public.hook_sends s on s.campaign_id = campaign and not s.undone
    left join public.hook_send_places k on k.send_id = s.id
    left join public.places p on p.id = k.place_id and not p.undone
    where private.is_member(campaign)
      and case
        when r.named is null then r.gm or s.actor_id is null or s.player_user_id = (select auth.uid())
        else r.gm and exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = r.named)
          and (s.actor_id is null or s.player_user_id = r.named)
      end
  ),
  -- The reader's groups; none for the GM's own read, which asks nothing of them.
  mine as materialized (
    select g.number from reader r
    join public.party_groups g on g.campaign_id = campaign
    where not (r.gm and r.named is null) and private.group_read_as(campaign, g.number, r.named)
  ),
  -- The places the sends were given at, each once, however many sends; `attached`: its pack is the campaign's now.
  spots as materialized (
    select p.id, p.name, p.players_name, p.pack_id, p.pack_entry_id,
      exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = p.pack_id) as attached
    from public.places p where p.id in (select s.place_id from sends s)
  ),
  -- The place directly above each, for each of the reader's groups that has been to the send's own place.
  above as materialized (
    select k.id as place_id, m.number, k.pack_id, (c.entry).pack_entry_id as entry_id
    from spots k
    cross join mine m
    cross join lateral private.place_chain(k.pack_id, k.pack_entry_id) c
    where k.attached and c.depth = 1 and exists (select 1 from private.group_visits(campaign, m.number, k.id))
  ),
  -- Its name as that group may know it, asked once however many places sit in it.
  known as materialized (
    select a.number, a.pack_id, a.entry_id, private.known_entry_name(campaign, a.number, a.pack_id, a.entry_id) as name
    from (select distinct b.number, b.pack_id, b.entry_id from above b) a
  ),
  told as materialized (
    select k.id as place_id,
      case
        when r.gm and r.named is null then k.name
        when exists (select 1 from mine m where private.place_shown(campaign, m.number, k.id))
          then private.plain_link_text(coalesce(nullif(k.players_name, ''), k.name))
      end as place_name,
      case
        when r.gm and r.named is null then (
          select coalesce((
            select q.name from public.places q
            where q.campaign_id = campaign and q.pack_id = k.pack_id and not q.undone
              and (q.pack_entry_id = (c.entry).pack_entry_id or ((c.entry).data -> 'replaces') ? q.pack_entry_id)
            order by q.created_at desc, q.id limit 1), (c.entry).name)
          from private.place_chain_whole(k.pack_id, k.pack_entry_id) c
          where c.depth = 1 and k.attached
        )
        else (
          select n.name from above a
          join known n on n.number = a.number and n.pack_id = a.pack_id and n.entry_id = a.entry_id
          where a.place_id = k.id and n.name <> ''
          order by a.number limit 1
        )
      end as area_name
    from reader r cross join spots k
  )
  select s.id, t.place_name, t.area_name, s.clock_seconds
  from sends s
  left join told t on t.place_id = s.place_id
  order by s.created_at, s.id;
$$;
revoke execute on function public.send_places(uuid, uuid) from public, anon;
grant execute on function public.send_places(uuid, uuid) to authenticated, service_role;
