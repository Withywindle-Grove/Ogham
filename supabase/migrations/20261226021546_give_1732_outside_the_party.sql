-- Treasure given from a place to someone outside the party (#1732; docs/specs/scene-build.md, SB9, "Someone else"; ruled
-- by Francis, 2026-12-22). Data and logic only: no screen. The GM names the person, the treasure leaves the place, the
-- GM's log keeps who has it, and the app tracks it no further. No player reads the name, the thing, how many, or that
-- anything was given.
--   * The record is a row of public.place_units_gone, beside what was destroyed: units that left the place and went to
--     nobody the app tracks. The GM alone reads the table and its log lines, and Undo works by the toast and by the log.
--   * Coin too, one row for each coin. Units given away count as gone wherever those sent or destroyed do.
--
-- What it adds:
--   1. Two columns on public.place_units_gone: `coin` (which coin, for a coin row) and `given_to` (who has it; none for
--      units destroyed).
--   2. public.give_treasure_outside (find.giveOutside), the GM's.
--   3. Rows in logged_commands and undoable_makings.
-- Swaps one check on public.place_units_gone for a wider one (a coin row may be named, by a gift only), and replaces
-- private.check_units_left, copied whole from its newest definition: a row of place_units_gone counts with its coin.
-- Drops no data, renames and deletes nothing, changes no row and no read rule.
-- builds on: private.check_units_left from 20261226021544_m5_1659_part_of_a_stack.sql

-- 1. Who has it, and which coin -------------------------------------------------------------------------------------------

alter table public.place_units_gone
  add column coin text check (length(coin) > 0),
  -- As long as the name of whoever a carried thing is given to (public.inventory_lines.given_to).
  add column given_to text check (length(given_to) between 1 and 100),
  drop constraint place_units_gone_row_key_check,
  add constraint place_units_gone_row_key_check
    check (row_key ~ '^(\d{1,4}:(thing|coin)|held:[a-z0-9][a-z0-9_.-]{0,79}:[a-z0-9][a-z0-9_.-]{0,79})$'),
  -- Coin is given, never destroyed.
  add constraint place_units_gone_coin_given check (given_to is not null or (coin is null and row_key !~ '^\d+:coin$'));

-- 2. Counting -------------------------------------------------------------------------------------------------------------

-- As M5 wrote it, but for the coin of a row in place_units_gone.
create or replace function private.check_units_left(campaign uuid, place uuid, asked jsonb, whole_rows text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  any_held boolean := exists (select 1 from jsonb_array_elements(asked) a where a.value ->> 'key' like 'held:%')
    or exists (select 1 from unnest(whole_rows) w(key) where w.key like 'held:%');
  short bigint;
begin
  if asked = '[]'::jsonb and cardinality(whole_rows) = 0 then
    return;
  end if;
  with live as materialized (
    select e.target_id as at,
      case when jsonb_typeof(e.after -> 'units') = 'array' then e.after -> 'units' else '[]'::jsonb end as units,
      coalesce(e.after -> 'rows', case when e.reason like '{%' then e.reason::jsonb -> 'find' -> 'rows' end, '[]'::jsonb) as keys
    from public.events e
    where e.campaign_id = campaign and e.type = 'find.give' and e.audience = 'gm' and e.target_table = 'places'
      and e.reverts_event_id is null and (any_held or e.target_id = place)
      and not exists (
        select 1 from public.events s join public.events r on r.reverts_event_id = s.id
        where s.campaign_id = e.campaign_id and s.request_id = e.request_id
      )
  ), gone (key, coin, qty) as (
    select u.value ->> 'key', u.value ->> 'coin', (u.value ->> 'qty')::bigint
    from live l cross join jsonb_array_elements(l.units) u
    where l.at = place or u.value ->> 'key' like 'held:%'
    union all
    select g.row_key, g.coin, g.qty from public.place_units_gone g
    where g.campaign_id = campaign and not g.undone and (g.place_id = place or g.row_key like 'held:%')
  ), whole (key) as (
    select k.key from live l cross join jsonb_array_elements_text(l.keys) k(key)
    where (l.at = place or k.key like 'held:%')
      and not exists (select 1 from jsonb_array_elements(l.units) u where u.value ->> 'key' = k.key)
  )
  select left_now into short from (
    select a.at,
      case when exists (select 1 from whole w where w.key = a.value ->> 'key') then 0
        else greatest(0, (a.value ->> 'of')::bigint - coalesce((
          select sum(g.qty) from gone g where g.key = a.value ->> 'key' and g.coin is not distinct from a.value ->> 'coin'
        ), 0)) end as left_now,
      (a.value ->> 'qty')::bigint as wanted
    from jsonb_array_elements(asked) with ordinality a(value, at)
    union all
    select 1000 + w.at, 0, 1 from unnest(whole_rows) with ordinality w(key, at)
    where exists (select 1 from gone g where g.key = w.key)
  ) counted
  where wanted > left_now order by at limit 1;
  if short = 0 then
    raise exception 'None left. It was given or destroyed already.' using errcode = '22023';
  elsif short > 0 then
    raise exception 'Only % left.', short using errcode = '22023';
  end if;
end;
$$;
revoke execute on function private.check_units_left(uuid, uuid, jsonb, text[]) from public, anon, authenticated;

-- 3. The gift ---------------------------------------------------------------------------------------------------------------

-- find.giveOutside: the GM gives units of one treasure at a place to someone outside the party. `units` is a list of 1 to
-- 100 counted rows (private.is_row_units): a stack may span rows of the hoard, a coin row may hold several coins.
-- `thing_name` is the treasure's words, for the GM's log. One row each, in one request: one logged change with one Undo.
-- Returns the first row; a repeat of the request answers the same one.
create function public.give_treasure_outside(campaign uuid, the_place uuid, to_whom text, units jsonb, thing_name text)
returns public.place_units_gone
language plpgsql security definer set search_path = '' as $$
declare
  who text := private.stock_trim(coalesce(to_whom, ''));
  made uuid;
  one jsonb;
  made_now public.place_units_gone;
  kept public.place_units_gone;
begin
  if campaign is null or not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if the_place is null or not exists (select 1 from public.places p where p.id = the_place and p.campaign_id = campaign and not p.undone) then
    raise exception 'That place isn''t in this campaign.' using errcode = '22023';
  end if;
  if who = '' then
    raise exception 'Say who or what it goes to.' using errcode = '22023';
  elsif length(who) > 100 then
    raise exception 'A name is at most 100 characters.' using errcode = '22023';
  end if;
  if length(private.stock_trim(coalesce(thing_name, ''))) not between 1 and 200 then
    raise exception 'A thing needs its words or its item.' using errcode = '22023';
  end if;
  if units is null or jsonb_typeof(units) <> 'array' or units = '[]'::jsonb then
    raise exception 'Choose something to send.' using errcode = '22023';
  elsif jsonb_array_length(units) > 100 then
    raise exception 'Send at most 100 things, as a list.' using errcode = '22023';
  end if;
  -- A row counted twice in one gift would hide what is left.
  if exists (select 1 from jsonb_array_elements(units) u where not private.is_row_units(u.value, private.campaign_coin_keys(campaign)))
    or exists (select 1 from jsonb_array_elements(units) u group by u.value ->> 'key', u.value ->> 'coin' having count(*) > 1) then
    raise exception 'How many must be a whole number, 1 or more.' using errcode = '22023';
  end if;
  perform private.lock_treasure(campaign);
  made := private.made_by_request('place_units_gone');
  if made is not null then
    select * into kept from public.place_units_gone g where g.id = made;
    return kept;
  end if;
  perform private.check_units_left(campaign, the_place, units, '{}');
  for one in select u.value from jsonb_array_elements(units) with ordinality u(value, at) order by u.at loop
    insert into public.place_units_gone (campaign_id, place_id, row_key, coin, qty, name, given_to)
    values (campaign, the_place, one ->> 'key', one ->> 'coin', (one ->> 'qty')::integer, private.stock_trim(thing_name), who)
    returning * into made_now;
    if kept.id is null then
      kept := made_now;
    end if;
  end loop;
  return kept;
end;
$$;
revoke execute on function public.give_treasure_outside(uuid, uuid, text, jsonb, text) from public, anon;
grant execute on function public.give_treasure_outside(uuid, uuid, text, jsonb, text) to authenticated, service_role;

-- 4. The log and Undo -------------------------------------------------------------------------------------------------------

insert into public.undoable_makings (name) values ('find.giveOutside');
insert into public.logged_commands (name, level, gm_only) values ('find.giveOutside', 'simple', true);
