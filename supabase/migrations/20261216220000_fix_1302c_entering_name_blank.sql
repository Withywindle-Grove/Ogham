-- Ticket #1302, part C (hard rule 5; review of PR 1305's part B, Important 1): private.plain_link_text gives '' for a
-- name that is only a link mark no label can be read from (`[[npc:old-tom`). Since part B
-- (20261216210000_fix_1302b_more_place_names_plain.sql) private.entering_name_for_players passed that '' on, and
-- public.travel_move wrote it to travel_groups.pending_place_name, whose check wants 1 to 200 characters: a Move… with
-- points owed toward such a shown place failed with a raw check error.
--
-- What it changes, plainly: the name given to the players' part of a travel row is null (no name) when the players'
-- name has no words left once its marks are turned into labels, as for a place not yet shown.
-- Replaces one body, from its newest definition; same signature, security settings and grants. No table, column,
-- policy or grant changes; drops, renames and deletes nothing; writes no row.

-- builds on: private.entering_name_for_players from 20261216210000_fix_1302b_more_place_names_plain.sql
-- As there, with an empty plain name given as null (nullif).
create or replace function private.entering_name_for_players(campaign uuid, group_no integer, place uuid, place_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  which uuid := place;
  said text;
begin
  if which is null then
    if place_name is null or length(trim(place_name)) = 0 then
      return null;
    end if;
    select p.id into which from public.places p
    where p.campaign_id = campaign and lower(p.name) = lower(trim(place_name)) and not p.undone and p.pack_entry_id is null
    limit 1;
    if which is null then
      select min(p.id::text)::uuid into which from public.places p
      where p.campaign_id = campaign and lower(p.name) = lower(trim(place_name)) and not p.undone and p.pack_entry_id is not null
      having count(*) = 1;
    end if;
  end if;
  if which is null then
    return null;
  end if;
  select nullif(private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), '') into said
  from public.places p
  where p.id = which and p.campaign_id = campaign and not p.undone
    and exists (
      select 1 from public.group_places gp
      join public.expeditions x on x.id = gp.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where gp.place_id = p.id and gp.campaign_id = campaign and gp.group_number = group_no and not gp.undone
    );
  return said;
end;
$$;
revoke execute on function private.entering_name_for_players(uuid, integer, uuid, text) from public, anon;
grant execute on function private.entering_name_for_players(uuid, integer, uuid, text) to authenticated, service_role;
