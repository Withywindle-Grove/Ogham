-- A place in a town whose pack gave the town a new id (#1138; #569, point 1). A place made before that Update names the town by
-- its old id, and one made after it by the new one. private.town_part_of and private.shop_offered_to compared the two as
-- they were stored, so a place made on the other side of the Update was in no town: none of its pieces could be shown, and its shop
-- answered no ask. Both now ask which id each has now, as private.place_in_town does (private.place_id_now). An old id that
-- is still one of the pack's places, or that two of them claim, stays no rename.
-- It replaces two functions: same signatures, settings and rights. Nothing hidden is shown: the town's list, which the GM
-- sets, still decides. No table, policy or stored row changes.

-- builds on: private.town_part_of from 20261115130000_dec_3_w4b_w4c_place_in_town.sql
create or replace function private.town_part_of(place uuid, visit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.group_places v
    join public.places t on t.id = v.place_id and t.campaign_id = v.campaign_id and not t.undone
      and (t.safety is not null or t.settlement is not null)
    join public.places p on p.id = town_part_of.place and p.campaign_id = v.campaign_id and not p.undone
      and p.pack_id = t.pack_id and t.town ? ('place:' || p.pack_entry_id)
      and (p.pack_parent_id = t.pack_entry_id
        or private.place_id_now(p.pack_id, p.pack_parent_id) = private.place_id_now(t.pack_id, t.pack_entry_id))
    where v.id = town_part_of.visit and not v.undone
  );
$$;

-- As there, and: the town is known by each id it had.
-- builds on: private.shop_offered_to from 20270102001990_town_middle_repairs.sql
create or replace function private.shop_offered_to(campaign uuid, actor uuid, service text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(service) between 1 and 200, false) and not private.stays_behind(actor) and exists (
    select 1
    from private.town_visit(campaign, coalesce(
      (select m.group_number from public.party_group_members m where m.campaign_id = campaign and m.actor_id = actor limit 1), 1)) v
    join public.places t on t.id = v.place_id and t.campaign_id = campaign and not t.undone
      and (t.safety is not null or t.settlement is not null)
    cross join lateral (
      select t.town -> (case when starts_with(service, 'place:') then service else 'service:' || service end) as entry
    ) k
    where (k.entry ->> 'shown') = 'true' and (k.entry ->> 'open') = 'true'
      and (not starts_with(service, 'place:') or exists (
        select 1 from public.places p
        where p.campaign_id = campaign and not p.undone
          and p.pack_id = t.pack_id and p.pack_entry_id = substr(service, 7)
          and (p.pack_parent_id = t.pack_entry_id
            or private.place_id_now(p.pack_id, p.pack_parent_id) = private.place_id_now(t.pack_id, t.pack_entry_id))
      ))
  );
$$;
