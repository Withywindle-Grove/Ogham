-- Undo of an expedition's start at a place that the start made from its pack (#2841; parent #2238). The GM's device ties the
-- pack's map to the new place by itself, a few seconds later. private.undo_check_made counted that as a later change, so the
-- start could not be undone, and the line to undo first shows only with Verbose on. The same held for a place made alone.
-- Now a tie of the pack's own map no longer counts while the map is the GM's alone. A map shared with the players, a map of
-- the GM's own, and a map taken off, still come first. The tie stays on the undone place, and the copy
-- stays in the campaign: nothing is erased (hard rule 4).
-- Replaces one function. It makes no table, no column and no new right.
-- builds on: private.undo_check_made from 20261226021641_scene_2098_town_opens.sql

create or replace function private.undo_check_made(change public.events) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  current_row jsonb;
begin
  if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
    raise exception 'That was already undone.';
  end if;
  execute format('select to_jsonb(t) from public.%I t where t.id = $1 for update', change.target_table)
    into current_row using change.target_id;
  if current_row is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (current_row ->> 'undone')::boolean then
    raise exception 'That was already undone.';
  end if;
  if current_row ->> 'ended_at' is not null then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  if exists (
    select 1 from public.events l
    where l.campaign_id = change.campaign_id and l.target_table = change.target_table and l.target_id = change.target_id
      and l.seq > change.seq and l.reverts_event_id is null
      and (change.request_id is null or l.request_id is distinct from change.request_id)
      and not exists (select 1 from public.events r where r.reverts_event_id = l.id)
      and not private.is_gone_account_line(l)
      and not (l.target_table = 'group_places' and l.before is not null and l.after ? 'town_shown_at')
      -- The pack's map, tied to the place by the GM's device: its copy holds the pack's map (`map_entry_id`), and is the GM's
      -- alone. One that players see still comes first: an undone place would leave it open to them (public.shown_images).
      and not (l.target_table = 'places' and l.type = 'place.setMap' and l.before is not null and exists (
        select 1 from public.assets a
        where a.id = (l.after ->> 'map_asset_id')::uuid and a.campaign_id = l.campaign_id and a.map_entry_id is not null and a.visibility = 'gm'
      ))
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
end;
$$;
