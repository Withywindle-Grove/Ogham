-- The eyes on a town's own words, people, groups and rules, and on a special drink or dish (#2244, TWN 4;
-- docs/specs/town.md, TWN4; L1). One store of what is shown: public.place_row_shows, the Scene's. In a town, or at a place
-- one level under it, a row's eye has one state for the whole campaign, kept as a row of the group number 0:
--   1. The store: the group number 0; `stands_only`, a record that shows nothing and only keeps the visits a split group
--      reads such a row by; a row id for a line of a merchant's services (`service:<shop>:<line>`).
--   2. private.place_in_town, private.special_line.
--   3. public.show_place_row: a tap in a town is for everyone and needs nobody there; a hide there shuts the row for all.
--   4. private.place_row_show_rules: an old Undo does not shut a row for one group while its town's eye is open.
--   5. An eye of a town tells the groups that can read the row, and no other.
--   6. The readers count a row of the number 0 for each group that is or was at that very place, and not for one in the
--      town around it (twn-55; TWN4): private.place_shown, public.scene_place_rows, private.trap_row_shown; private.carry_place_rows keeps it for a group that splits off.
--   7. What was shown before stays shown: a town's row that every group that has been there was shown opens for all; one
--      that a group there was not shown stays as it was, group by group. A shown piece of a place in a town
--      (public.town_piece_shows) becomes a row of its group. The old rows stay as they are, and are read as before.
--   8. An eye opened while the GM read a place of a town ahead (#2388) opens for everyone at the arrival there.
-- The name of a place in a town keeps its eye in places.town (#2243): it is no row of a book's text.
-- Adds one column, three functions and one trigger; replaces eight functions, one trigger and two checks; adds rows in step 7.
-- Drops, renames and deletes no stored data.
-- no-canary: the only new thing in public is the column stands_only, the GM's like its row; the canary has the town's rows as secrets 81 and 82.

-- 1. The store ----------------------------------------------------------------------------------------------------------

alter table public.place_row_shows
  add column stands_only boolean not null default false,
  drop constraint place_row_shows_group_number_check,
  add constraint place_row_shows_group_number_check check (group_number between 0 and 50),
  drop constraint place_row_shows_row_id_check,
  add constraint place_row_shows_row_id_check check (row_id ~ '^[a-z0-9-]+$' or (group_number = 0 and row_id ~ '^service:[^:]+:.')),
  add constraint place_row_shows_stands_only_check check (not stands_only or (not shown and group_number > 0));
comment on column public.place_row_shows.group_number is 'The group it is shown to; 0: the whole campaign, a row of a town or of a place in one (#2244).';
comment on column public.place_row_shows.stands_only is 'Shows nothing: it keeps the visits by which a split group reads the rows of the number 0 at this place (#2244).';

-- 2. What is in a town, and a special line ------------------------------------------------------------------------------

-- A town (marked by its pack, or Safe or Hostile by the GM), or a place one level under one, as private.town_part_of.
create function private.place_in_town(place uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from public.places p where p.id = place_in_town.place and (p.safety is not null or p.settlement is not null)
  ) or exists (
    select 1 from public.places p
    join public.places t on t.campaign_id = p.campaign_id and t.pack_id = p.pack_id and t.id <> p.id and not t.undone
      and (t.safety is not null or t.settlement is not null)
    where p.id = place_in_town.place and p.pack_parent_id is not null
      and (t.pack_entry_id = p.pack_parent_id
        or private.place_id_now(t.pack_id, t.pack_entry_id) = private.place_id_now(p.pack_id, p.pack_parent_id))
  );
end;
$$;
revoke execute on function private.place_in_town(uuid) from public, anon, authenticated;

-- The words of a line of a merchant's `services` that the book marks as special, at this place: its name, then its note.
-- `asked`: service:<the shop's id>:<the line's id, else its name in small letters>, as serviceRowId (bookRowShows.ts)
-- writes it. Null: no such line, or one with no mark, which players read without an eye.
create function private.special_line(pack uuid, place_entry text, asked text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('blocks', jsonb_build_array(jsonb_build_object('p',
    private.book_words(l.value -> 'name') || coalesce('. ' || private.book_words(l.value -> 'note'), ''))))
  from public.library_entries e
  left join public.library_entry_secrets s on s.id = e.id
  cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
  cross join lateral jsonb_array_elements(case when jsonb_typeof(w.whole -> 'services') = 'array' then w.whole -> 'services' else '[]'::jsonb end) with ordinality l(value, ord)
  where e.pack_id = special_line.pack and e.kind = 'shop' and e.pack_entry_id = split_part(asked, ':', 2)
    and private.place_id_now(special_line.pack, private.stock_trim(w.whole ->> 'locationId')) = private.place_id_now(special_line.pack, special_line.place_entry)
    and jsonb_typeof(l.value) = 'object' and l.value -> 'special' = 'true'::jsonb and private.book_words(l.value -> 'name') is not null
    and coalesce(nullif(private.stock_trim(case when jsonb_typeof(l.value -> 'id') = 'string' then l.value ->> 'id' end), ''), lower(private.stock_trim(l.value ->> 'name')))
      = substr(asked, length('service:' || split_part(asked, ':', 2) || ':') + 1)
  order by l.ord limit 1;
$$;
revoke execute on function private.special_line(uuid, text, text) from public, anon, authenticated;

-- 3. The GM's eye ---------------------------------------------------------------------------------------------------------

-- builds on: public.show_place_row from 20261226021613_fix_1956_split_shows.sql
-- As there for a place that is no town. In a town the tap is for the whole campaign, whichever group the page is on: a
-- show makes or opens the row of the number 0 and asks for no visit, since what is open there is read by who comes; a hide
-- shuts the row of every group. A row of the number 0 counts as open everywhere, so a place that is no town any more can
-- be shut too. Two taps at once wait for each other at the place's own row, as they do at the visit elsewhere.
create or replace function public.show_place_row(the_place uuid, party_group integer, book_row text, show_it boolean, tapped_row integer default null)
returns public.place_row_shows
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  made uuid;
  row_now public.place_row_shows;
  one public.place_row_shows;
  copied record;
  visit uuid;
  in_town boolean;
  target integer;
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
  in_town := private.place_in_town(here.id);
  target := case when in_town then 0 else party_group end;

  if not coalesce(show_it, false) then
    if in_town then
      -- An eye opened from the road, for whichever group, waits no more: else a later arrival would open the row again (#2388).
      update public.place_rows_ahead a set waiting = false
      where a.campaign_id = here.campaign_id and a.pack_id = here.pack_id and a.row_id = book_row and a.table_row is not distinct from tapped_row
        and a.waiting and not a.undone and not a.replaced
        and private.entry_id_now(a.pack_id, a.pack_entry_id) = private.entry_id_now(here.pack_id, here.pack_entry_id);
    end if;
    for one in
      select * from public.place_row_shows s
      where s.place_id = here.id and s.row_id = book_row and s.table_row is not distinct from tapped_row
        and not s.undone and not s.replaced and not s.stands_only and (in_town or s.group_number in (0, party_group))
      order by s.shown desc, s.group_number
      for update
    loop
      if one.shown then
        update public.place_row_shows s set shown = false where s.id = one.id returning * into one;
      end if;
      -- The answer, which the toast's Undo is on: the first one shut, else the row as it is.
      if row_now.id is null then
        row_now := one;
      end if;
    end loop;
    return row_now;
  end if;

  if in_town then
    perform 1 from public.places p where p.id = here.id and not p.undone for no key update;
    if not found then
      raise exception 'That group hasn''t been there.';
    end if;
  else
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
  where s.place_id = here.id and s.group_number in (0, target) and s.row_id = book_row and s.table_row is not distinct from tapped_row
    and not s.undone and not s.replaced
  order by s.shown desc, (s.group_number = target) desc
  limit 1
  for update;
  if row_now.shown then
    return row_now;
  end if;
  if row_now.group_number is distinct from target then
    row_now := null;
  end if;
  if book_row like 'service:%' then
    select private.special_line(here.pack_id, here.pack_entry_id, book_row) as words, 0 as at into copied;
    if copied.words is null or not in_town or tapped_row is not null then
      raise exception 'That row isn''t in the book''s text any more.';
    end if;
  else
    select w.words, w.at into copied
    from private.place_row_words(here.campaign_id, here.pack_id, here.pack_entry_id, book_row, tapped_row) w;
  end if;
  if row_now.id is null then
    insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, created_by)
    values (here.campaign_id, here.id, target, book_row, tapped_row, copied.words, copied.at, (select auth.uid()))
    returning * into row_now;
  else
    update public.place_row_shows s set shown = true, stands_only = false, shown_at = clock_timestamp(), words = copied.words, book_order = copied.at
    where s.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;

-- 4. The store's rules ----------------------------------------------------------------------------------------------------

-- builds on: private.place_row_show_rules from 20261226021542_m1_1657_place_rows_shown.sql
-- As there, and an Undo that would shut a row for one group says why it can't while the row is open to everyone. A record
-- that only keeps visits may become a shown row, never the other way.
create or replace function private.place_row_show_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if current_user = 'authenticated' and not reverting then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if reverting and old.replaced then
    raise exception 'That group has changed since.';
  end if;
  if reverting and old.group_number > 0 and old.shown and not old.undone and (new.undone or not new.shown)
    and exists (
      select 1 from public.place_row_shows s
      where s.place_id = old.place_id and s.group_number = 0 and s.row_id = old.row_id and s.table_row is not distinct from old.table_row
        and s.shown and not s.undone and not s.replaced
    ) then
    raise exception 'Everyone can read that now. Hide it with its eye.';
  end if;
  if (to_jsonb(new) - array['words', 'book_order', 'shown', 'shown_at', 'undone', 'replaced', 'replaced_at', 'updated_at', 'stands_only'])
    is distinct from (to_jsonb(old) - array['words', 'book_order', 'shown', 'shown_at', 'undone', 'replaced', 'replaced_at', 'updated_at', 'stands_only'])
    or (new.stands_only and not old.stands_only) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 5. Who is told ------------------------------------------------------------------------------------------------------------

-- A row of the number 0: each group with a visit that counts at the place itself reads again. A number only, as for one group.
create function private.tick_town_row_show() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  g record;
begin
  for g in select pg.number from public.party_groups pg where pg.campaign_id = new.campaign_id loop
    if exists (select 1 from private.record_visits(new.campaign_id, g.number, new.place_id) v where v.place_id = new.place_id) then
      perform private.tick_group(new.campaign_id, g.number);
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function private.tick_town_row_show() from public, anon, authenticated;
drop trigger tick_place_row_show on public.place_row_shows;
create trigger tick_place_row_show after insert or update of shown, words, undone, replaced on public.place_row_shows
  for each row when (new.group_number > 0) execute function private.tick_place_row_show();
create trigger tick_town_row_show after insert or update of shown, words, undone, replaced on public.place_row_shows
  for each row when (new.group_number = 0) execute function private.tick_town_row_show();

-- 6. The readers --------------------------------------------------------------------------------------------------------------

-- builds on: private.place_shown from 20270102000005_speed_2310_players_scene_plans.sql
-- As there, and a row open to everyone counts for the group.
create or replace function private.place_shown(campaign uuid, group_no integer, place uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select (
    exists (
      select 1 from public.place_row_shows s
      where s.place_id = place_shown.place and s.campaign_id = place_shown.campaign and s.group_number in (0, place_shown.group_no)
        and s.shown and not s.undone and not s.replaced and s.row_id not like 'service:%'
    ) and exists (
      select 1 from private.record_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
      where v.place_id = place_shown.place
    )
  ) or exists (
    select 1 from private.group_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
    where private.visit_shown(v.id)
  )
  );
end;
$$;

-- builds on: public.scene_place_rows from 20261226021613_fix_1956_split_shows.sql
-- As there, and a row open to everyone is read by each of the reader's groups with a visit that counts at the place itself;
-- once, where the group was shown it before too. A group's own row of before is still read from the town, by its old rule. Whether a visit counts is asked once for a place, not once for a row. A service's line is
-- not a paragraph of the place, so it is not sent here. In plpgsql, so its plan is kept (#2310).
create or replace function public.scene_place_rows(campaign uuid, as_player uuid default null)
returns table (group_number integer, place_id uuid, place_name text, show_id uuid, words jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with mine as materialized (
    select g.number from public.party_groups g
    where g.campaign_id = scene_place_rows.campaign and private.group_read_as(scene_place_rows.campaign, g.number, scene_place_rows.as_player)
  ),
  live as materialized (
    select s.id, s.place_id, s.group_number, s.row_id, s.table_row, s.words, s.book_order, s.shown_at
    from public.place_row_shows s
    where s.campaign_id = scene_place_rows.campaign and s.shown and not s.undone and not s.replaced
      and (s.group_number = 0 or s.group_number in (select m.number from mine m)) and s.row_id not like 'service:%'
  ),
  open_at as materialized (
    select a.number, p.id as place_id, p.pack_id, p.pack_entry_id, coalesce(nullif(p.players_name, ''), p.name) as said, seen.here
    from (select distinct m.number, l.place_id from live l join mine m on l.group_number in (0, m.number)) a
    join public.places p on p.id = a.place_id and not p.undone
    cross join lateral (
      select bool_or(v.place_id = p.id) as here, bool_or(v.place_id = p.id or t.town -> ('place:' || p.pack_entry_id) ->> 'shown' = 'true') as told
      from private.record_visits(scene_place_rows.campaign, a.number, p.id) v
      join public.places t on t.id = v.place_id
    ) seen
    where seen.told
  ),
  book as (
    select o.place_id, private.stock_trim(b.value ->> 'id') as row_id, min(b.ord) as ord
    from (select distinct r.place_id, r.pack_id, r.pack_entry_id from open_at r) o
    cross join lateral private.location_now(o.pack_id, o.pack_entry_id) e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data #> '{gm,text,blocks}') = 'array' then e.data #> '{gm,text,blocks}' else '[]'::jsonb end) with ordinality b(value, ord)
    where jsonb_typeof(b.value -> 'id') = 'string'
    group by 1, 2
  )
  select o.number, o.place_id, private.plain_link_text(o.said), r.id, private.place_words_read(r.words)
  from open_at o
  join live r on r.place_id = o.place_id and (r.group_number = o.number or (r.group_number = 0 and o.here))
  left join book on book.place_id = r.place_id and book.row_id = r.row_id
  -- A row of the group's own that is open to everyone too, at a place where it reads that one. Joined, not asked row by row.
  left join live z on z.group_number = 0 and r.group_number > 0 and z.place_id = r.place_id and z.row_id = r.row_id
    and coalesce(z.table_row, -1) = coalesce(r.table_row, -1)
  where z.id is null or not o.here
  order by o.number, o.place_id, coalesce(book.ord, r.book_order), r.table_row, r.shown_at, r.id;
end;
$$;

-- builds on: private.trap_row_shown from 20261226021559_m1b_1668_trap_told.sql
-- As there, and a row shown to everyone counts for a member of a group with a visit that counts at the place
-- itself. A record that only keeps visits is no show.
create or replace function private.trap_row_shown(campaign uuid, place uuid, book_row text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.place_row_shows s
    where s.campaign_id = campaign and s.place_id = place and s.row_id = book_row and not s.undone and not s.replaced and not s.stands_only
      and ((select auth.uid()) is null or private.is_gm(campaign) or private.in_my_group(campaign, s.group_number)
        or (s.group_number = 0 and exists (
          select 1 from public.party_groups g
          where g.campaign_id = s.campaign_id and private.in_my_group(g.campaign_id, g.number)
            and exists (select 1 from private.record_visits(g.campaign_id, g.number, s.place_id) v where v.place_id = s.place_id)
        )))
  );
$$;

-- builds on: private.carry_place_rows from 20261226021613_fix_1956_split_shows.sql
-- As there, and at a place where the old group reads rows open to everyone and has no record of its own, the new group gets
-- one that shows nothing and keeps the visits it reads them by.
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
    insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, shown, shown_at, carried, created_by, stands_on, stands_only)
    select s.campaign_id, s.place_id, moved.into_group, s.row_id, s.table_row, s.words, s.book_order, s.shown, s.shown_at, true, s.created_by,
      -- On an Undo the group gets its own record back, so each row keeps what it said.
      case when back_to is null then array(select v.id from private.record_visits(s.campaign_id, moved.from_group, s.place_id) v) else s.stands_on end,
      s.stands_only
    from public.place_row_shows s
    where s.campaign_id = moved.campaign_id and not s.undone
      and case when back_to is null then s.group_number = moved.from_group and not s.replaced
        else s.group_number = moved.into_group and s.created_at < back_to and s.replaced_at >= back_to end;
    if back_to is null then
      insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, words, book_order, shown, carried, stands_on, stands_only)
      select o.campaign_id, o.place_id, moved.into_group, 'visits', '{"blocks": []}'::jsonb, 0, false, true, kept.visits, true
      from (
        select distinct s.campaign_id, s.place_id from public.place_row_shows s
        where s.campaign_id = moved.campaign_id and s.group_number = 0 and not s.undone
      ) o
      cross join lateral (select array(select v.id from private.record_visits(o.campaign_id, moved.from_group, o.place_id) v where v.place_id = o.place_id) as visits) kept
      where cardinality(kept.visits) > 0
        and not exists (select 1 from public.place_row_shows n where n.place_id = o.place_id and n.group_number = moved.into_group and not n.undone and not n.replaced);
    end if;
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

-- 7. What was shown before ----------------------------------------------------------------------------------------------------

-- No tick and no log line: no player's page reads anything else than before, and nobody tapped.
alter table public.place_row_shows disable trigger user;
-- The rows from before (#2244).
-- A row of a town that every group in play with a visit that counts there is shown: open to everyone, in its newest words.
insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, shown_at, carried, created_by)
select distinct on (s.place_id, s.row_id, s.table_row) s.campaign_id, s.place_id, 0, s.row_id, s.table_row, s.words, s.book_order, s.shown_at, true, s.created_by
from public.place_row_shows s
where s.group_number > 0 and s.shown and not s.undone and not s.replaced and private.place_in_town(s.place_id)
  and not exists (
    select 1 from public.party_groups g
    where g.campaign_id = s.campaign_id and private.group_in_play(g.campaign_id, g.number)
      and exists (select 1 from private.record_visits(g.campaign_id, g.number, s.place_id))
      and not exists (
        select 1 from public.place_row_shows o
        where o.place_id = s.place_id and o.group_number = g.number and o.row_id = s.row_id and o.table_row is not distinct from s.table_row
          and o.shown and not o.undone and not o.replaced
      )
  )
order by s.place_id, s.row_id, s.table_row, s.shown_at desc, s.id;
-- A shown piece of a place in a town, as private.town_parts_for reads it now, for its group alone. A picture stays where it is.
insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, words, book_order, shown_at, carried, created_by)
select pc.campaign_id, pc.place_id, v.group_number, 'piece-' || pc.id,
  jsonb_build_object('blocks', jsonb_build_array(case when private.book_words(to_jsonb(pc.lead)) is null then jsonb_build_object('p', private.book_words(to_jsonb(pc.body)))
    else jsonb_build_object('lead', private.book_words(to_jsonb(pc.lead)), 'text', private.book_words(to_jsonb(pc.body))) end)),
  greatest(pc.position, 0), s.shown_at, true, s.created_by
from public.party_groups g
cross join lateral private.town_visit(g.campaign_id, g.number) v
join public.places t on t.id = v.place_id
join public.town_piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
join public.place_pieces pc on pc.id = s.piece_id and not pc.undone and pc.kind not in ('person', 'picture')
join public.places p on p.id = pc.place_id
where private.town_part_of(p.id, v.id) and private.town_shown_now(s)
  and (t.town -> ('place:' || p.pack_entry_id) ->> 'shown') = 'true' and private.town_open(v)
  and private.book_words(to_jsonb(pc.body)) is not null;
-- The rows from before end.
set constraints all immediate;
alter table public.place_row_shows enable trigger user;

-- 8. Eyes opened while the GM read the place ahead (#2388) ------------------------------------------------------------------

-- builds on: private.rows_shown_at from 20270102001572_scene_2388_eyes_ahead.sql
-- As there, and a row that is open to everyone counts for each group.
create or replace function private.rows_shown_at(campaign uuid, pack uuid, place_entry text, party_group integer) returns setof public.place_row_shows
language sql stable security definer set search_path = '' as $$
  select s.* from public.place_row_shows s
  join public.places p on p.id = s.place_id and not p.undone and p.pack_id = rows_shown_at.pack
  where s.campaign_id = rows_shown_at.campaign and s.group_number in (0, rows_shown_at.party_group) and s.shown and not s.undone and not s.replaced
    and private.entry_id_now(p.pack_id, p.pack_entry_id) = private.entry_id_now(rows_shown_at.pack, rows_shown_at.place_entry);
$$;

-- builds on: private.show_rows_ahead from 20270102001572_scene_2388_eyes_ahead.sql
-- As there. In a town, or at a place in one, the row is shown as its eye there shows it: to the whole campaign, under the
-- number 0. The Undo of the arrival takes that row back (private.take_rows_ahead_back, unchanged).
create or replace function private.show_rows_ahead() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  entry_now text;
  ahead public.place_rows_ahead;
  standing public.place_row_shows;
  copied record;
  made uuid;
  moment timestamptz;
  target integer;
begin
  if new.undone or new.place_id is null then
    return null;
  end if;
  select * into here from public.places p where p.id = new.place_id;
  if here.pack_id is null or here.pack_entry_id is null then
    return null;
  end if;
  perform private.hold_rows_ahead(new.campaign_id, new.group_number);
  if not exists (
    select 1 from public.place_rows_ahead a
    where a.campaign_id = new.campaign_id and a.group_number = new.group_number and a.pack_id = here.pack_id and a.waiting and not a.undone and not a.replaced
  ) then
    return null;
  end if;
  entry_now := private.entry_id_now(here.pack_id, here.pack_entry_id);
  target := case when private.place_in_town(here.id) then 0 else new.group_number end;
  if target = 0 then
    -- One row for everyone: a tap of the GM and another group's arrival wait here (public.show_place_row).
    perform 1 from public.places p where p.id = here.id for no key update;
  end if;
  for ahead in
    select * from public.place_rows_ahead a
    where a.campaign_id = new.campaign_id and a.group_number = new.group_number and a.pack_id = here.pack_id and a.waiting and not a.undone and not a.replaced
      and private.entry_id_now(a.pack_id, a.pack_entry_id) = entry_now
    order by a.created_at, a.id
    for update
  loop
    begin
      made := null;
      select * into standing from public.place_row_shows s
      where s.place_id = here.id and s.group_number in (0, target) and s.row_id = ahead.row_id and s.table_row is not distinct from ahead.table_row
        and not s.undone and not s.replaced and not s.stands_only
      order by s.shown desc, (s.group_number = target) desc
      limit 1
      for update;
      if standing.shown is distinct from true then
        select w.words, w.at into copied from private.place_row_words(new.campaign_id, here.pack_id, here.pack_entry_id, ahead.row_id, ahead.table_row) w;
        -- One hidden before is put aside and kept; both rows hold the one moment, by which an Undo finds it.
        moment := clock_timestamp();
        if standing.group_number = target then
          update public.place_row_shows s set replaced = true, replaced_at = moment where s.id = standing.id;
        end if;
        -- The words are new from the pack: private.keep_names_in_place_row searches them for the names players don't know.
        perform set_config('grimoire.rows_ahead', 'on', true);
        insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, carried, created_at, shown_at)
        values (new.campaign_id, here.id, target, ahead.row_id, ahead.table_row, copied.words, copied.at, true, moment, moment)
        returning id into made;
        perform set_config('grimoire.rows_ahead', '', true);
      end if;
      update public.place_rows_ahead a set waiting = false, arrival_id = new.id, show_id = made where a.id = ahead.id;
    -- A deadlock is no fault of the row: it stops the whole call, which is then asked again.
    exception when deadlock_detected then
      raise;
    when others then
      -- The pack no longer has the row, or it can't be shown now: it goes on waiting, and the arrival stands.
      raise warning 'A row read ahead was not shown at the arrival: %', sqlerrm;
      continue;
    end;
    if ahead.table_row is null then
      begin
        perform private.show_ways_of_row(new.campaign_id, here.pack_id, entry_now, ahead.row_id);
      exception when deadlock_detected then
        raise;
      when others then
        -- The words stand; the GM shows the way by the eye.
        raise warning 'The way of a row read ahead was not shown at the arrival: %', sqlerrm;
      end;
    end if;
  end loop;
  return null;
end;
$$;
