-- What a player can name in a town, once more (#2245, TWN 5; docs/specs/town.md, TWN2, L3): the place where their own
-- character stands. The row of a place where a character stood stays live when an expedition takes the character along (the
-- next move closes it: private.characters_in_towns reads it as left), so the place kept its name for its player after the
-- return, also with its eye shut. Now a live row names its place only while the character stands there. A place that the
-- GM's move named stays named, as before.
-- Replaces one function (same signature, settings and rights). Drops nothing; changes no stored row.

-- builds on: private.town_names_to from 20270102001740_town_2245_who_is_where.sql
create or replace function private.town_names_to(the_town public.places, reader uuid)
returns table (entry_key text, name text, map_number text, in_key boolean, listed boolean, shop boolean, service boolean, common boolean)
language sql stable security definer set search_path = '' as $$
  select n.* from private.town_names(private.town_with_open(the_town, array(
    select distinct private.town_key_now(the_town, s.spot)
    from public.character_settlements s
    join public.actors a on a.id = s.actor_id and a.owner_type = 'user' and a.owner_user_id = town_names_to.reader
    where s.place_id = (the_town).id and s.spot is not null and not s.undone and (s.named_by_move or (
      s.left_by is null
      -- As in private.characters_in_towns: no expedition took the character along since.
      and not exists (
        select 1 from public.expeditions x
        where x.campaign_id = a.campaign_id and not x.undone and a.id = any (x.who_went) and (x.ended_at is null or x.created_at > s.created_at)
      )
    ))
  ))) n;
$$;
revoke execute on function private.town_names_to(public.places, uuid) from public, anon, authenticated;
