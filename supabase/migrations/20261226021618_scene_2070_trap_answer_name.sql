-- The name of a trap's answer (#2070; #951, #1193, #1668; hard rule 5). Data and logic only.
--
-- The GM's trap card names an answer "<the trap> in <the place's number>", and players read that name once the trap is
-- told. From here on the number is in it only where players may read the number (private.place_number, #1924). The
-- database does it as the answer is recorded, so an app still open from before follows the rule too.
--
-- What it changes, plainly:
--   1. private.trap_answer_name (new, a trigger on check_results, before an insert): takes the number off the name of a
--      trap's answer when players may not read it. The line in the log is written from the row, so it follows;
--   2. private.keep_trap_row and private.trap_revealed: an answer named without the number is still its trap's.
-- Adds one function and one trigger; replaces two bodies, each from its newest definition. No table, column or policy
-- changes; no stored row changes: an answer recorded before keeps its name, and is told and hidden as it was.

-- 1. The name, as it is recorded -------------------------------------------------------------------------------------------

create function private.trap_answer_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  number_kept text;
begin
  select ' in ' || private.stock_trim(p.pack_key) into number_kept
  from public.group_places v
  join public.places p on p.id = v.place_id and p.campaign_id = new.campaign_id
  where v.campaign_id = new.campaign_id and v.id::text = split_part(new.check_key, ':', 2)
    and private.stock_trim(coalesce(p.pack_key, '')) <> '' and private.place_number(p.pack_id, p.pack_entry_id, p.pack_key) is null;
  if right(private.stock_trim(new.name), length(number_kept)) = number_kept and length(private.stock_trim(new.name)) > length(number_kept) then
    new.name := private.stock_trim(left(private.stock_trim(new.name), -length(number_kept)));
  end if;
  return new;
end;
$$;
revoke execute on function private.trap_answer_name() from public, anon, authenticated;
create trigger trap_answer_name before insert on public.check_results
  for each row when (new.check_key like 'trap:%') execute function private.trap_answer_name();

-- 2. The answer is still its trap's ----------------------------------------------------------------------------------------

-- builds on: private.keep_trap_row from 20261226021559_m1b_1668_trap_told.sql
-- As there, but the answer's name may be the hazard's alone.
create or replace function private.keep_trap_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kept text;
begin
  select case when jsonb_typeof(h.hazard -> 'row') = 'string' then private.stock_trim(h.hazard ->> 'row') end into kept
  from public.group_places v
  join public.places p on p.id = v.place_id and p.campaign_id = new.campaign_id
  cross join lateral private.location_now(p.pack_id, p.pack_entry_id) e
  cross join lateral (
    select l.hazard, l.named, row_number() over (order by l.ord) - 1 as n
    from (
      select x.value as hazard, x.ord, coalesce(
        nullif(case when jsonb_typeof(x.value -> 'name') = 'string' then private.stock_trim(x.value ->> 'name') end, ''),
        nullif(case when jsonb_typeof(x.value -> 'trigger') = 'string' then private.stock_trim(x.value ->> 'trigger') end, ''),
        nullif(case when jsonb_typeof(x.value -> 'effect') = 'string' then private.stock_trim(x.value ->> 'effect') end, '')) as named
      from jsonb_array_elements(case when jsonb_typeof(e.data -> 'hazards') = 'array' then e.data -> 'hazards' else '[]'::jsonb end) with ordinality x(value, ord)
      where jsonb_typeof(x.value) = 'object'
    ) l
    where l.named is not null
  ) h
  where v.campaign_id = new.campaign_id and v.id::text = split_part(new.check_key, ':', 2)
    and 'hazard-' || h.n = split_part(new.check_key, ':', 3)
    and private.stock_trim(new.name) in (h.named, h.named || coalesce(' in ' || nullif(private.stock_trim(p.pack_key), ''), ''));
  if kept ~ '^[a-z0-9-]+$' then
    insert into public.trap_answer_rows (check_result_id, campaign_id, row_id) values (new.id, new.campaign_id, kept);
  end if;
  return null;
end;
$$;
revoke execute on function private.keep_trap_row() from public, anon, authenticated;

-- builds on: private.trap_revealed from 20261226021559_m1b_1668_trap_told.sql
-- As there, but the answer's name may be the hazard piece's alone.
create or replace function private.trap_revealed(campaign uuid, key text, trap_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(bool_and(
    case when k.row_id is not null then private.trap_row_shown(campaign, pl.id, k.row_id)
    else exists (
      select 1
      from public.place_pieces p
      join public.piece_shows s on s.piece_id = p.id and s.campaign_id = campaign and not s.undone
      where p.place_id = pl.id and p.campaign_id = campaign and p.kind = 'hazard' and not p.undone
        and private.stock_trim(p.gm_value) <> ''
        and private.stock_trim(trap_name) in (private.stock_trim(p.gm_value), private.stock_trim(p.gm_value) || coalesce(' in ' || nullif(private.stock_trim(pl.pack_key), ''), ''))
    ) end), false)
  from public.group_places v
  join public.places pl on pl.id = v.place_id and pl.campaign_id = campaign
  join public.check_results r on r.campaign_id = campaign and r.check_key = key and r.name = trap_name
  left join public.trap_answer_rows k on k.check_result_id = r.id
  where v.campaign_id = campaign and v.id::text = split_part(key, ':', 2);
$$;
