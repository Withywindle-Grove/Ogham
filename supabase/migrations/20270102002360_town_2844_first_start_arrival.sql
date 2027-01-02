-- The campaign's first start in a town is an arrival too (#2844; Francis, 2 January 2027; docs/specs/town.md, TWN6).
-- Until now a start in a town was none but by Fast travel, for the party was there already. At the campaign's first start
-- nobody has seen the town yet. "First": the campaign has no other expedition that is not undone, so after the Undo of
-- that start the next one is the first again. A later start in a town stays none.
-- builds on: private.note_town_arrival from 20270102001960_town_2252_arrival.sql
-- Replaces that one function (same signature, settings and rights; its trigger stays). Drops, renames and deletes nothing;
-- changes no stored row, so a party that stands in a town when this is applied has no arrival.
--
-- The way back: run private.note_town_arrival again as it is in 20270102001960, as "create or replace".

create or replace function private.note_town_arrival() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  trip public.expeditions;
  town public.places;
  was public.places;
  made uuid := gen_random_uuid();
  art text;
  kept uuid;
begin
  if new.place_id is null or new.came_at is not null then
    return null;
  end if;
  select * into trip from public.expeditions x where x.id = new.expedition_id;
  if trip.ended_at is not null
    -- The start itself: only Fast travel (#2255) brings the party somewhere, and the campaign's first start (#2844).
    or (trip.created_at = now() and (private.request_tag() ->> 'type') is distinct from 'expedition.fastTravel'
      and exists (select 1 from public.expeditions x where x.campaign_id = trip.campaign_id and x.id <> trip.id and not x.undone)) then
    return null;
  end if;
  town := private.town_of_group(new.campaign_id, new.group_number);
  if town.id is null then
    return null;
  end if;
  select p.* into was
  from public.group_places v
  left join public.places p on p.id = v.place_id
  where v.expedition_id = new.expedition_id and v.group_number = new.group_number and v.id <> new.id and not v.undone
  order by v.created_at desc, v.id desc
  limit 1;
  if was.id is not null and private.stands_in_town(was, town) then
    return null;
  end if;
  art := private.arrival_picture(new.campaign_id, town);
  if art is not null then
    -- The copy that players had at the last arrival here, while the pack's file is the one it was made from.
    select t.players_copy into kept
    from private.town_arrivals t
    join public.assets a on a.id = t.players_copy
    join storage.objects f on f.bucket_id = 'pack-files' and f.name = t.picture_path
    where t.town_id = town.id and t.picture_path = art and f.updated_at <= a.created_at
    order by t.created_at desc, t.id desc
    limit 1;
  end if;
  insert into private.town_arrivals (id, arrival_id, campaign_id, visit_id, town_id, players_copy, picture_path)
  values (made, coalesce((
    select t.arrival_id from private.town_arrivals t
    where t.campaign_id = new.campaign_id and t.town_id = town.id and t.created_at = now()
    limit 1
  ), made), new.campaign_id, new.id, town.id, kept, case when kept is not null then art end);
  return null;
end;
$$;
revoke execute on function private.note_town_arrival() from public, anon, authenticated;
