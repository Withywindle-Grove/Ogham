-- A group split from another keeps what its old group was shown (#1956, found by the early review of scene-build; Francis:
-- "a split group keeps old shows"). One column added; no row changes, and nothing is dropped or deleted.
-- The new group got a copy of its old group's shown rows (private.carry_place_rows), but the reads and the GM's eye want
-- a visit by the group's own number, and a new group has one visit alone: where it split. So the rows of every other
-- place were not read, and the GM could not show another there ("That group hasn't been there.").
-- Now a copied row keeps the visits it stands on: those that counted for the old group at that place when the new one was
-- made. They count for the new group there, and no later visit of the old group does. Nothing is told of a visit itself,
-- and a visit undone counts for nobody, as before.

-- Ids of public.group_places (no visit is ever deleted alone); empty for a row shown to a group of its own visits. Set by
-- private.carry_place_rows alone (private.place_row_show_rules refuses any other change of it).
alter table public.place_row_shows add column stands_on uuid[] not null default '{}';

-- The visits that count for this group at this place: its own, there or to the town the place is in, and those its rows of
-- the place stand on. None that is undone.
create function private.record_visits(campaign uuid, group_no integer, place uuid) returns setof public.group_places
language sql stable security definer set search_path = '' as $$
  select v.* from public.group_places v
  join public.expeditions x on x.id = v.expedition_id and not x.undone
  where v.campaign_id = record_visits.campaign and not v.undone
    and (v.group_number = record_visits.group_no
      or v.id in (
        select unnest(s.stands_on) from public.place_row_shows s
        where s.campaign_id = record_visits.campaign and s.place_id = record_visits.place and s.group_number = record_visits.group_no
          and not s.undone and not s.replaced
      ))
    and (v.place_id = record_visits.place or private.town_part_of(record_visits.place, v.id));
$$;
revoke execute on function private.record_visits(uuid, integer, uuid) from public, anon, authenticated;

-- builds on: private.carry_place_rows from 20261223010000_m1_1657_place_rows_shown.sql
-- As there, and each row keeps the visits that count for the old group at its place now (private.record_visits).
create or replace function private.carry_place_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  moved record;
  back_to timestamptz;
begin
  select e.created_at into back_to from public.events e
  where e.id = nullif(current_setting('grimoire.reverting', true), '')::uuid;
  for moved in
    -- One old group for each new one: that of a character in play first.
    select distinct on (n.campaign_id, n.group_number) n.campaign_id, n.group_number as into_group, o.group_number as from_group
    from came n
    join gone o on o.id = n.id and o.group_number <> n.group_number
    left join public.actors a on a.id = n.actor_id
    where not exists (
      select 1 from public.party_group_members m
      join public.actors x on x.id = m.actor_id and x.approval = 'approved' and x.status = 'active'
      where m.campaign_id = n.campaign_id and m.group_number = n.group_number
        and not exists (select 1 from came c join gone g on g.id = c.id and g.group_number <> c.group_number where c.id = m.id)
    )
    order by n.campaign_id, n.group_number, coalesce(a.approval = 'approved' and a.status = 'active', false) desc, o.group_number
  loop
    perform private.put_place_rows_aside(moved.campaign_id, moved.into_group);
    insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, shown, shown_at, carried, created_by, stands_on)
    select s.campaign_id, s.place_id, moved.into_group, s.row_id, s.table_row, s.words, s.book_order, s.shown, s.shown_at, true, s.created_by,
      -- On an Undo the group gets its own record back, so each row keeps what it said.
      case when back_to is null then array(select v.id from private.record_visits(s.campaign_id, moved.from_group, s.place_id) v) else s.stands_on end
    from public.place_row_shows s
    where s.campaign_id = moved.campaign_id and not s.undone
      and case when back_to is null then s.group_number = moved.from_group and not s.replaced
        else s.group_number = moved.into_group and s.created_at < back_to and s.replaced_at >= back_to end;
  end loop;
  for moved in
    select distinct o.campaign_id, o.group_number as left_group
    from came n join gone o on o.id = n.id and o.group_number <> n.group_number
  loop
    if not private.group_in_play(moved.campaign_id, moved.left_group) then
      perform private.put_place_rows_aside(moved.campaign_id, moved.left_group);
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function private.carry_place_rows() from public, anon, authenticated;

-- builds on: public.show_place_row from 20261223010000_m1_1657_place_rows_shown.sql
-- As there, but a visit that its rows of this place stand on counts too (private.record_visits).
create or replace function public.show_place_row(the_place uuid, party_group integer, book_row text, show_it boolean, tapped_row integer default null)
returns public.place_row_shows
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  made uuid;
  row_now public.place_row_shows;
  copied record;
  visit uuid;
begin
  select * into here from public.places p where p.id = the_place;
  if here.id is null or not private.is_gm(here.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('place_row_shows');
  if made is not null then
    select * into row_now from public.place_row_shows s where s.id = made;
    return row_now;
  end if;
  if coalesce(show_it, false) then
    -- The newest visit, locked until this is done: two taps at once wait for each other. Its `undone` is asked here too, on
    -- the locked row: an Undo of the arrival that this waited for is seen.
    select v.id into visit
    from public.group_places v
    where not here.undone and not v.undone and v.id in (select c.id from private.record_visits(here.campaign_id, party_group, here.id) c)
    order by v.created_at desc, v.id desc limit 1
    for update of v;
    if visit is null then
      raise exception 'That group hasn''t been there.';
    end if;
  end if;
  select * into row_now from public.place_row_shows s
  where s.place_id = here.id and s.group_number = party_group and s.row_id = book_row and s.table_row is not distinct from tapped_row
    and not s.undone and not s.replaced
  for update;
  if not coalesce(show_it, false) then
    if row_now.shown then
      update public.place_row_shows s set shown = false where s.id = row_now.id returning * into row_now;
    end if;
    return row_now;
  end if;
  if row_now.shown then
    return row_now;
  end if;
  select w.words, w.at into copied
  from private.place_row_words(here.campaign_id, here.pack_id, here.pack_entry_id, book_row, tapped_row) w;
  if row_now.id is null then
    insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, created_by)
    values (here.campaign_id, here.id, party_group, book_row, tapped_row, copied.words, copied.at, (select auth.uid()))
    returning * into row_now;
  else
    update public.place_row_shows s set shown = true, shown_at = clock_timestamp(), words = copied.words, book_order = copied.at
    where s.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.show_place_row(uuid, integer, text, boolean, integer) from public, anon;
grant execute on function public.show_place_row(uuid, integer, text, boolean, integer) to authenticated, service_role;

-- builds on: public.scene_place_rows from 20261223120000_m2_1665_magic_rows_shown.sql
-- As there, but a visit that its rows of that place stand on counts too (private.record_visits). A place in a town still
-- waits for its own row in the town's list.
create or replace function public.scene_place_rows(campaign uuid, as_player uuid default null)
returns table (group_number integer, place_id uuid, place_name text, show_id uuid, words jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  rows_shown as (
    select s.*, p.pack_id, p.pack_entry_id, coalesce(nullif(p.players_name, ''), p.name) as said
    from public.place_row_shows s
    join mine on mine.number = s.group_number
    join public.places p on p.id = s.place_id and not p.undone
    where s.campaign_id = campaign and s.shown and not s.undone and not s.replaced
      and exists (
        select 1 from private.record_visits(campaign, s.group_number, p.id) v
        join public.places t on t.id = v.place_id
        where v.place_id = p.id or t.town -> ('place:' || p.pack_entry_id) ->> 'shown' = 'true'
      )
  ),
  book as (
    select o.place_id, private.stock_trim(b.value ->> 'id') as row_id, min(b.ord) as ord
    from (select distinct r.place_id, r.pack_id, r.pack_entry_id from rows_shown r) o
    cross join lateral private.location_now(o.pack_id, o.pack_entry_id) e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data #> '{gm,text,blocks}') = 'array' then e.data #> '{gm,text,blocks}' else '[]'::jsonb end) with ordinality b(value, ord)
    where jsonb_typeof(b.value -> 'id') = 'string'
    group by 1, 2
  )
  select r.group_number, r.place_id, private.plain_link_text(r.said), r.id, private.place_words_read(r.words)
  from rows_shown r
  left join book on book.place_id = r.place_id and book.row_id = r.row_id
  order by r.group_number, r.place_id, coalesce(book.ord, r.book_order), r.table_row, r.shown_at, r.id;
$$;
revoke execute on function public.scene_place_rows(uuid, uuid) from public, anon;
grant execute on function public.scene_place_rows(uuid, uuid) to authenticated, service_role;

-- builds on: private.place_shown from 20261223235000_reads_1924_new_eyes.sql
-- As there, but for a row of the book's text a visit that the group's rows of this place stand on counts too
-- (private.record_visits). An old piece still counts by the group's own visits alone (#1924).
create or replace function private.place_shown(campaign uuid, group_no integer, place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.group_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
    where private.visit_shown(v.id)
  ) or (
    exists (
      select 1 from public.place_row_shows s
      where s.place_id = place_shown.place and s.campaign_id = place_shown.campaign and s.group_number = place_shown.group_no
        and s.shown and not s.undone and not s.replaced
    ) and exists (
      select 1 from private.record_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
      where v.place_id = place_shown.place
    )
  );
$$;
revoke execute on function private.place_shown(uuid, integer, uuid) from public, anon, authenticated;
