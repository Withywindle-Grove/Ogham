-- A multiplied dice count ("1d4 × 10") is kept as the book writes it (#2074). encounter.meet refused one, so the app left
-- it off, and the fight's card said no count at all. A fix forward on 20261206150000_en_sitc_meet_dice_count.sql.
-- builds on: public.meet_encounter from 20261206150000_en_sitc_meet_dice_count.sql
-- Replaces public.meet_encounter with the same signature, rules and grants, and one change: a piece's dice count may also
-- be multiplied ("1d4 × 10", with "×", "x" or "*") when its highest roll is from 1 to 999, the limit a whole count has;
-- and it may have one space on each side of a sign, and "−" for "-". Every count kept before is kept still. Adds, drops,
-- renames and deletes nothing; changes no row and no access rule.

create or replace function public.meet_encounter(place uuid, pieces jsonb, party_group integer default null) returns public.waiting_encounters
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('waiting_encounters');
  found public.waiting_encounters;
  met public.places;
  picked jsonb;
  dice text[];
  meeting integer := party_group;
begin
  if made is not null then
    select * into found from public.waiting_encounters w where w.id = made;
    return found;
  end if;
  select * into met from public.places p where p.id = meet_encounter.place;
  if met.id is null or not private.is_gm(met.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if met.undone then
    raise exception 'That place was undone.';
  end if;
  if jsonb_typeof(meet_encounter.pieces) is distinct from 'array' or jsonb_array_length(meet_encounter.pieces) = 0 then
    raise exception 'Pick who they meet first.';
  end if;
  if jsonb_array_length(meet_encounter.pieces) > 50 then
    raise exception 'That''s more than 50 to meet at once.';
  end if;
  for picked in select value from jsonb_array_elements(meet_encounter.pieces) loop
    -- A dice count, as the book writes it (C2 "A"): "1d4", "d6", "2d6+1", "1d4 × 10". Its parts: the dice, their sides, the
    -- sign and what is added, what the sum is multiplied by. Null for any other words.
    dice := case when jsonb_typeof(picked -> 'count') = 'string'
      then regexp_match(picked ->> 'count', '^([0-9]{0,2})d([0-9]{1,3})(?: ?([+−-]) ?([0-9]{1,3}))?(?: ?[×x*] ?([0-9]{1,3}))?$', 'i') end;
    if jsonb_typeof(picked) <> 'object'
      or (picked ->> 'piece') is null and nullif(trim(coalesce(picked ->> 'statBlockId', '')), '') is null
        and nullif(trim(coalesce(picked ->> 'npcId', '')), '') is null
      or length(coalesce(picked ->> 'statBlockId', '')) > 200 or length(coalesce(picked ->> 'npcId', '')) > 200
      or (picked ? 'count' and case
        when jsonb_typeof(picked -> 'count') = 'number'
          then (picked ->> 'count')::numeric <> trunc((picked ->> 'count')::numeric) or (picked ->> 'count')::numeric not between 1 and 999
        when dice is null then true
        -- A multiplied count's highest roll is a count too: from 1 to 999.
        when dice[5] is not null
          then (coalesce(nullif(dice[1], ''), '1')::integer * dice[2]::integer
            + (case when dice[3] = '+' then 1 else -1 end) * coalesce(dice[4], '0')::integer) * dice[5]::integer not between 1 and 999
        else false end) then
      raise exception 'That isn''t someone at this place.';
    end if;
    if (picked ->> 'piece') is not null and not exists (
      select 1 from public.place_pieces pp
      where pp.id::text = picked ->> 'piece' and pp.place_id = met.id and not pp.undone
    ) then
      raise exception 'That isn''t someone at this place.';
    end if;
  end loop;
  if meeting is not null and not exists (select 1 from public.party_groups g where g.campaign_id = met.campaign_id and g.number = meeting) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  if meeting is null and private.party_split(met.campaign_id) then
    select min(g.number) into meeting from public.party_groups g
    where g.campaign_id = met.campaign_id and (private.current_group_place(met.campaign_id, g.number)).place_id = met.id
    having count(*) = 1;
  end if;
  insert into public.waiting_encounters (campaign_id, place_id, pieces, group_number)
  values (met.campaign_id, met.id, meet_encounter.pieces, meeting)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.meet_encounter(uuid, jsonb, integer) from public, anon;
grant execute on function public.meet_encounter(uuid, jsonb, integer) to authenticated, service_role;
