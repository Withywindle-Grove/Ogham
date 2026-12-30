-- The players' read stays fast as a campaign grows (final review of the Scene, N14). The two functions give the same
-- answers as before; only the way they find them changes. No table, row, right or read rule changes; nothing is dropped.
--
-- Before, private.record_visits asked private.town_part_of once for each visit of the group, for each row shown: with
-- 300 visits and 500 shown rows public.scene_for_players passed the 8 seconds a signed-in person's read may take, so
-- the players' Scene got no answer.

-- builds on: private.record_visits from 20261226021613_fix_1956_split_shows.sql
-- As there: the group's own visits, and those its rows of the place stand on, there or to the town the place is in. The
-- town is looked up once (the rule of private.town_part_of, which asks it of one visit), and then only the visits to
-- those two places are read.
create or replace function private.record_visits(campaign uuid, group_no integer, place uuid) returns setof public.group_places
language sql stable security definer set search_path = '' as $$
  select v.* from public.group_places v
  join public.expeditions x on x.id = v.expedition_id and not x.undone
  where v.place_id in (
      select record_visits.place
      union all
      select t.id from public.places p
      join public.places t on t.campaign_id = p.campaign_id and t.pack_id = p.pack_id and t.pack_entry_id = p.pack_parent_id
        and not t.undone and (t.safety is not null or t.settlement is not null) and t.town ? ('place:' || p.pack_entry_id)
      where p.id = record_visits.place and p.campaign_id = record_visits.campaign and not p.undone
    )
    and v.campaign_id = record_visits.campaign and not v.undone
    and (v.group_number = record_visits.group_no
      or v.id in (
        select unnest(s.stands_on) from public.place_row_shows s
        where s.campaign_id = record_visits.campaign and s.place_id = record_visits.place and s.group_number = record_visits.group_no
          and not s.undone and not s.replaced
      ));
$$;
revoke execute on function private.record_visits(uuid, integer, uuid) from public, anon, authenticated;

-- builds on: private.place_shown from 20261226021613_fix_1956_split_shows.sql
-- As there. The rows of the book's text are asked first: where one is shown and a visit counts, the old pieces need not be.
create or replace function private.place_shown(campaign uuid, group_no integer, place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (
    exists (
      select 1 from public.place_row_shows s
      where s.place_id = place_shown.place and s.campaign_id = place_shown.campaign and s.group_number = place_shown.group_no
        and s.shown and not s.undone and not s.replaced
    ) and exists (
      select 1 from private.record_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
      where v.place_id = place_shown.place
    )
  ) or exists (
    select 1 from private.group_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
    where private.visit_shown(v.id)
  );
$$;
revoke execute on function private.place_shown(uuid, integer, uuid) from public, anon, authenticated;
