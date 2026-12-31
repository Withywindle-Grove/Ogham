-- Weather rolls, a small repair (hard rule 5). A roll's row, its log line and weather_die give a table's id and die only
-- where the readable part of the campaign's setting rules names that table (private.campaign_readable_weather_tables, as
-- a player's own entry asks since wl-1). For any other table the row holds '-', which is no table's id. The result, the
-- tags, the icon and the roll stay. The GM's sheet finds the table again from them (`withItsTable`, weatherSheet.ts).
--
-- It adds one trigger with its function and replaces one function. It changes no stored row, no read rule and no grant.

-- After the row is read: triggers of one kind run in the order of their names, and this one's comes after
-- weather_roll_rules and weather_roll_rules_on_insert. An Undo that puts an older row back passes here too.
-- It runs for a write of the table or the roll alone, which is always logged: never a change that no log line tells.
create function private.weather_table_told() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.table_id <> '-' and not (new.table_id = any (private.campaign_readable_weather_tables(new.campaign_id))) then
    new.table_id := '-';
  end if;
  return new;
end;
$$;
revoke execute on function private.weather_table_told() from public, anon, authenticated;

create trigger weather_table_told before insert or update of table_id, roll on public.weather_rolls
  for each row execute function private.weather_table_told();

-- As before, but a player is answered for a table of the readable setting rules alone; any other id gets no answer, as an
-- id that is no weather table does. The GM's answer is unchanged.
-- builds on: public.weather_die from 20261031090000_m5b_weather_roll.sql
create or replace function public.weather_die(campaign uuid, table_id text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  tbl jsonb;
begin
  if not private.is_member(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not (table_id = any (case when private.is_gm(campaign) then private.campaign_weather_tables(campaign) else private.campaign_readable_weather_tables(campaign) end)) then
    return null;
  end if;
  tbl := private.campaign_table(campaign, table_id);
  return left(nullif(trim(coalesce(
    case when jsonb_typeof(tbl -> 'die') = 'string' then tbl ->> 'die' end,
    case when jsonb_typeof(tbl -> 'roll') = 'string' then tbl ->> 'roll' end, '')), ''), 20);
end;
$$;
