-- End expedition at a town (#2251, TWN6; docs/specs/town.md, "TWN6: arrival and End expedition"; ts-5).
--   public.end_expedition_at (command expedition.endAt): the GM ends the expedition away from a town, at a place picked
--   or named. In one request, so one line and one Undo: the clock moves by the transit time (public.advance_clock), each
--   group goes to the place (private.move_group_to), the expedition ends (public.end_expedition). A character who stayed
--   behind in a town went on no journey, and stays there. No row of public.character_settlements is written: with none,
--   private.characters_in_towns reads each one who went on the page of the town where the expedition ended.
-- private.travelling_groups says which groups that is, to the GM alone.
-- Adds two functions and a row each in logged_commands and undoable_makings. Replaces no function: #1589's repair in
-- private.expedition_rules, and public.end_expedition, stand as they are. Drops, renames and deletes nothing; changes no
-- stored row.
-- no-canary: only the GM may run public.end_expedition_at; the GM's name of the place where it puts the party is canary 92 (hiddenCanaryLater.ts).

-- The groups with a character who is not staying behind in a town; group 1 when the campaign has no character in play.
-- Security definer, for private.stays_behind.
create function private.travelling_groups(campaign uuid) returns setof integer
language sql stable security definer set search_path = '' as $$
  with party as materialized (
    select coalesce(m.group_number, 1) as n, private.stays_behind(a.id) as stays
    from public.actors a
    left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
    where a.campaign_id = travelling_groups.campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  )
  select g.number from public.party_groups g
  where g.campaign_id = travelling_groups.campaign and private.is_gm(travelling_groups.campaign)
    and (g.number in (select p.n from party p where not p.stays) or (g.number = 1 and not exists (select 1 from party)))
  order by g.number;
$$;
revoke execute on function private.travelling_groups(uuid) from public, anon;
grant execute on function private.travelling_groups(uuid) to authenticated, service_role;

-- `place`: a place of the campaign, as it is, a settlement or not. `place_name`: a name the GM typed. It finds a place as
-- private.place_named does; with none, it makes a settlement, of no size, for a town page opens for that alone.
create function public.end_expedition_at(
  expedition uuid,
  place uuid default null,
  place_name text default null,
  transit_seconds bigint default 0,
  seen_version integer default null
) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
declare
  found public.expeditions;
  there uuid;
  typed text := coalesce(private.stock_trim(end_expedition_at.place_name), '');
  transit bigint := coalesce(end_expedition_at.transit_seconds, 0);
  group_no integer;
begin
  -- Held until the end: the same request sent twice moves the clock once.
  select * into found from public.expeditions x where x.id = end_expedition_at.expedition for update;
  if found.id is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if found.undone then
    raise exception 'That expedition was undone.';
  end if;
  if found.ended_at is not null then
    if private.repeated_request('expeditions', found.id) then
      return found;
    end if;
    raise exception 'That expedition has already ended.';
  end if;
  if transit < 0 then
    raise exception 'The transit time can''t be below 0.';
  end if;

  if end_expedition_at.place is not null then
    there := private.place_in_campaign(found.campaign_id, end_expedition_at.place);
  elsif typed = '' then
    raise exception 'Pick where the party is.';
  elsif length(typed) > 200 then
    raise exception 'A place''s name is at most 200 characters.';
  -- private.place_named finds the one made by hand, else the one of a pack when it is alone; else it makes a new place.
  elsif exists (
    select 1 from public.places p
    where p.campaign_id = found.campaign_id and lower(p.name) = lower(typed) and not p.undone
    having count(*) = 1 or count(*) filter (where p.pack_entry_id is null) > 0
  ) then
    there := private.place_named(found.campaign_id, typed);
  else
    insert into public.places (campaign_id, name, settlement) values (found.campaign_id, typed, '{}') returning id into there;
    insert into public.place_notes (id, campaign_id) values (there, found.campaign_id);
  end if;

  if transit > 0 then
    perform public.advance_clock(found.campaign_id, transit);
  end if;
  for group_no in select private.travelling_groups(found.campaign_id)
  loop
    -- A group that is there keeps its visit, and what it was shown.
    if (private.current_group_place(found.campaign_id, group_no)).place_id is distinct from there then
      perform private.move_group_to(found.campaign_id, group_no, there);
    end if;
  end loop;
  return public.end_expedition(found.id, end_expedition_at.seen_version);
end;
$$;
revoke execute on function public.end_expedition_at(uuid, uuid, text, bigint, integer) from public, anon;
grant execute on function public.end_expedition_at(uuid, uuid, text, bigint, integer) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values ('expedition.endAt', 'simple', true);
-- Undo marks what it made undone: the visits, and the place of a typed name.
insert into public.undoable_makings (name) values ('expedition.endAt');
