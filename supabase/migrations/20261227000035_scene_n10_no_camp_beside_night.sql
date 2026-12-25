-- The GM makes no camp for a group whose night is open (final review of the Scene, N10; docs/specs/scene-build.md, SB26:
-- a group's own night gives its morning, so a camp beside it would give a second). The app passes over such a group; this
-- holds it too where another device opened the night a moment ago. Changes no row, table or right; drops nothing.

-- builds on: public.open_camp from 20261103160000_m5b_4_camp.sql
-- As there, but for the night: public.start_night refuses beside an open camp, and now this refuses beside an open night.
-- The two wait for each other (private.lock_nights), so of two sent at once the second is refused.
-- A player's own call is answered as before: an open night is the GM's alone (hard rule 5), and a refusal would tell of
-- it. No screen of a player's makes a camp.
create or replace function public.open_camp(campaign uuid, group_no integer, day integer, quick boolean default false,
  fire_type_id text default null, fire_name text default null, fuel_item text default null)
returns public.camps
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('camps');
  trip uuid;
  cmp public.camps;
begin
  if made is not null then
    select * into cmp from public.camps c where c.id = made;
    return cmp;
  end if;
  if not (private.is_gm(campaign) or private.in_my_group(campaign, group_no)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  trip := private.expedition_under_way(campaign);
  if trip is null then
    raise exception 'Start an expedition first.';
  end if;
  if day is null or day < 0 then
    raise exception 'Which day is it?';
  end if;
  perform private.lock_nights(campaign);
  select * into cmp from public.camps c
  where c.expedition_id = trip and c.group_number = group_no and c.day = open_camp.day and not c.undone;
  if cmp.id is not null then
    return cmp;
  end if;
  if private.is_gm(campaign) and (private.standing_night(campaign, group_no)).id is not null then
    raise exception 'The party rests until morning. End the night, or put it away.';
  end if;
  perform set_config('grimoire.camp_write', 'on', true);
  insert into public.camps (campaign_id, expedition_id, group_number, day, quick, fire_type_id, fire_name, fuel_item)
  values (campaign, trip, group_no, day, coalesce(quick, false), nullif(left(trim(fire_type_id), 200), ''),
    nullif(left(trim(fire_name), 200), ''), nullif(left(trim(fuel_item), 200), ''))
  returning * into cmp;
  perform set_config('grimoire.camp_write', '', true);
  return cmp;
end;
$$;
revoke execute on function public.open_camp(uuid, integer, integer, boolean, text, text, text) from public, anon;
grant execute on function public.open_camp(uuid, integer, integer, boolean, text, text, text) to authenticated, service_role;
