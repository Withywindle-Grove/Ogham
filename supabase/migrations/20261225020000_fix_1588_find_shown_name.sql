-- #1588 (hard rule 5; the whole-app audit's row 45, chosen by Francis on 2026-12-22): an activity's find is named, on its
-- run and in the log, as the finder's pack names it. An item that starts unidentified is named by its face, whoever does
-- the activity.
--
-- The fault: public.apply_activity wrote the find's name on the run as the device sent it. The GM's device holds true
-- names; the pack line is masked by its own rule (private.copy_item_details), the run was not. The group's players read
-- the run and its log line, so they read the true name while the pack showed the face.
--
-- What it changes, plainly.
--   1. The pack line is made first, and the run takes its name from that line. A bundle's find is then named by its unit
--      ("Torch"), as its line is. The log's two rows of one activity change places; both keep its request, by which the
--      log and Undo (public.undo_activity) find them.
--   2. A find whose setting entry is gone is refused for the GM too, as it was for a player: no face is left to name it
--      by, so its true name would come from the device alone.
-- No read rule and no grant changes. It drops, renames and deletes no data, and writes no stored row: runs already made
-- keep the name they have (#1594 cleans those).
--
-- builds on: public.apply_activity from 20261111120000_ac1_activity_own_characters.sql

create or replace function public.apply_activity(
  campaign uuid, group_no integer, activity_id text, activity_name text, actors uuid[], finder uuid,
  rolls jsonb, outcome text, spend integer,
  yield_entry uuid default null, yield_name text default null, yield_category text default '', yield_weight integer default null,
  yield_slots integer default null, yield_stack integer default 1, yield_qty integer default 0
)
returns public.activity_runs
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('activity_runs');
  run public.activity_runs;
  trip uuid;
  row_now public.travel_groups;
  line_id uuid;
  shown_name text;
  who uuid;
begin
  if made is not null then
    select * into run from public.activity_runs r where r.id = made;
    return run;
  end if;
  if not (private.is_gm(campaign) or private.in_my_group(campaign, group_no)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  trip := private.expedition_under_way(campaign);
  if trip is null then
    raise exception 'Start an expedition first.';
  end if;
  if actors is null or cardinality(actors) = 0 then
    raise exception 'Pick who''s acting.';
  end if;
  foreach who in array actors loop
    if not private.actor_in_group(campaign, group_no, who) then
      raise exception 'Everyone acting must be in the group.';
    end if;
  end loop;
  -- ac-1: in an activity one character does, a player acts and finds only with their own characters and hirelings.
  if not private.is_gm(campaign) and private.activity_who(campaign, activity_id) = 'one' then
    foreach who in array actors loop
      if not private.actor_is_mine(who) then
        raise exception 'You don''t have permission to do that.' using errcode = '42501';
      end if;
    end loop;
    if finder is not null and not private.actor_is_mine(finder) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
  end if;
  if outcome is null or outcome not in ('worked', 'failed', 'done') then
    raise exception 'Say how it went.';
  end if;
  if spend is null or spend < 0 or spend > 100000 then
    raise exception 'A whole number of points, 0 or more, is needed.';
  end if;
  if coalesce(yield_qty, 0) < 0 or coalesce(yield_qty, 0) > 100000 then
    raise exception 'How many must be a whole number, 0 or more.';
  end if;
  if coalesce(yield_qty, 0) > 0 then
    if finder is null or not (finder = any (actors)) then
      raise exception 'The finder must be one of those acting.';
    end if;
    if yield_entry is null or yield_name is null or length(trim(yield_name)) = 0 then
      raise exception 'That item isn''t in the setting rules.';
    end if;
    -- #1588: an entry that is gone has no face to name the find by, only the device's word for it.
    if not exists (select 1 from public.library_entries e where e.id = yield_entry) then
      raise exception 'That item isn''t in the setting rules.';
    end if;
    line_id := gen_random_uuid();
  end if;
  if spend > 0 then
    row_now := private.travel_row(campaign, group_no);
  end if;

  -- #1588: the find first. The line's own rule (private.copy_item_details) names it as the pack shows it, and the run
  -- takes that name, never the one the device sent.
  if line_id is not null then
    insert into public.inventory_lines (id, campaign_id, actor_id, library_entry_id, name, category, weight_coin, slots, stack, item_data, qty, how_got)
    values (line_id, campaign, finder, yield_entry, left(trim(yield_name), 200), coalesce(yield_category, ''), yield_weight, yield_slots,
      greatest(1, coalesce(yield_stack, 1)), '{}'::jsonb, yield_qty, 'found')
    returning name into shown_name;
  end if;

  insert into public.activity_runs (
    campaign_id, expedition_id, group_number, travel_group_id, day, activity_id, activity_name, actor_ids, rolls, outcome,
    spent, finder_id, yield_line_id, yield_name, yield_qty
  ) values (
    campaign, trip, group_no, row_now.id, row_now.day, left(trim(activity_id), 200), left(trim(activity_name), 200), actors,
    coalesce(rolls, '[]'::jsonb), outcome, spend, case when line_id is null then null else finder end, line_id,
    shown_name, case when line_id is null then 0 else yield_qty end
  ) returning * into run;

  if spend > 0 then
    update public.travel_groups t set spent = least(100000, t.spent + spend) where t.id = row_now.id;
  end if;
  return run;
end;
$$;
