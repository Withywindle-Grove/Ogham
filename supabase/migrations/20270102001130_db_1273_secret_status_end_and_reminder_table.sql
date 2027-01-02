-- Two small repairs, #1273 and #2209. Data and logic only.
--
--   1. #1273 (kpgc-2; hard rule 5): a status whose secret condition still hides a part from players is the GM's alone to
--      end. public.remove_status refuses its player, and so does public.step_status for the step down that would end it;
--      its other steps stay the player's. One new function says which: private.gm_alone_ends reads the GM's table of
--      truths, so a status that a rest puts on (Push on) is held too, whose row says "rest" (#968). With every part shown
--      the condition's id is back on the row, and its player ends it as any other status. The clock and a rest end it as
--      before. The words "at its last level already" name the status where its level's name is hidden.
--   2. #2209: public.edit_reminder keeps the table an older reminder holds by its pack's own id when no pack in play has
--      it and the edit names no table. On a reminder that players read after the edit it is cleared, as before: the
--      pack's own id is often its printed title (hard rule 5). An edit that names a table is as before.
--
-- Replaces three functions, with the same arguments, answers and grants. No table, column or read rule changes; nothing
-- is dropped, renamed or deleted; no stored row changes. Undone by running the three functions' texts named below and
-- dropping the new one.

-- Whether a status is the GM's alone to end, and the one who asks is not that GM: the GM's table holds its truth, and a
-- part is still hidden (its row has no condition id, private.set_status_part). A yes or no, which the refusal says anyway.
create function private.gm_alone_ends(status uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.character_statuses s
    join public.status_hidden_parts h on h.id = s.id
    where s.id = gm_alone_ends.status and s.condition_id is null and not private.is_gm(s.campaign_id)
  );
$$;
revoke execute on function private.gm_alone_ends(uuid) from public, anon;
grant execute on function private.gm_alone_ends(uuid) to authenticated, service_role;

-- builds on: public.remove_status from 20261101120000_m5_review_fixes.sql
-- As there, and: a secret condition's status is the GM's alone to end.
create or replace function public.remove_status(status uuid, seen_version integer default null) returns public.character_statuses
language plpgsql security invoker set search_path = '' as $$
declare
  found public.character_statuses;
begin
  select * into found from public.character_statuses s where s.id = status;
  if found.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.repeated_request('character_statuses', found.id) then
    return found;
  end if;
  if found.undone or found.ended_at is not null then
    raise exception 'That status has already ended.';
  end if;
  if private.gm_alone_ends(found.id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform set_config('grimoire.status_command', 'on', true);
  update public.character_statuses s
  set ended_at = private.clock_now(s.campaign_id), end_reason = 'removed', version = coalesce(seen_version, s.version)
  where s.id = found.id
  returning * into found;
  perform set_config('grimoire.status_command', '', true);
  if found.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return found;
end;
$$;

-- builds on: public.step_status from 20261101120000_m5_review_fixes.sql
-- As there, and: the step down that ends a secret condition's status is the GM's alone.
create or replace function public.step_status(status uuid, step integer, seen_version integer default null) returns public.character_statuses
language plpgsql security invoker set search_path = '' as $$
declare
  found public.character_statuses;
  at_level integer;
  top integer;
begin
  if step is null or step not in (-1, 1) then
    raise exception 'Step up or down one level.';
  end if;
  select * into found from public.character_statuses s where s.id = status;
  if found.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.repeated_request('character_statuses', found.id) then
    return found;
  end if;
  if found.undone or found.ended_at is not null then
    raise exception 'That status has already ended.';
  end if;
  if found.levels is null then
    raise exception 'That status has no levels.';
  end if;
  at_level := coalesce(found.level, 0);
  top := jsonb_array_length(found.levels) - 1;
  if step = -1 and at_level <= 0 and private.gm_alone_ends(found.id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if step = 1 and at_level >= top then
    raise exception 'It''s at its last level already: %.', coalesce(found.levels -> top ->> 'name', found.name);
  end if;
  perform set_config('grimoire.status_command', 'on', true);
  if step = -1 and at_level <= 0 then
    update public.character_statuses s
    set ended_at = private.clock_now(s.campaign_id), end_reason = 'stepped', version = coalesce(seen_version, s.version)
    where s.id = found.id
    returning * into found;
  else
    update public.character_statuses s
    set level = least(top, greatest(0, at_level + step)), version = coalesce(seen_version, s.version)
    where s.id = found.id
    returning * into found;
  end if;
  perform set_config('grimoire.status_command', '', true);
  if found.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return found;
end;
$$;

-- builds on: public.edit_reminder from 20261227000037_scene_review_table_and_rest_kept.sql
-- As there, and: a table no pack in play has is kept as the GM's own reminder holds it, unless the edit names one.
create or replace function public.edit_reminder(reminder uuid, changes jsonb, seen_version integer default null) returns public.reminders
language plpgsql security invoker set search_path = '' as $$
declare
  found public.reminders;
begin
  select * into found from public.reminders r where r.id = reminder;
  if found.id is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if found.undone then
    raise exception 'That reminder was undone.';
  end if;
  if jsonb_typeof(changes) is distinct from 'object' then
    raise exception 'Nothing to change.';
  end if;
  update public.reminders r set
    label = coalesce(changes ->> 'label', r.label),
    kind = coalesce(changes ->> 'kind', r.kind),
    encounter_check = coalesce((changes ->> 'encounter_check')::boolean, r.encounter_check),
    every_value = coalesce((changes ->> 'every_value')::integer, r.every_value),
    every_unit = coalesce(changes ->> 'every_unit', r.every_unit),
    is_public = coalesce((changes ->> 'is_public')::boolean, r.is_public),
    chance = case when changes ? 'chance' then (case when jsonb_typeof(changes -> 'chance') = 'object' then changes -> 'chance' end) else r.chance end,
    table_id = case when changes ? 'table_id' then private.table_row_id(r.campaign_id, changes ->> 'table_id')
      else coalesce(private.table_row_id(r.campaign_id, r.table_id),
        case when not coalesce((changes ->> 'is_public')::boolean, r.is_public) then r.table_id end) end,
    note = case when changes ? 'note' then changes ->> 'note' else r.note end,
    active = coalesce((changes ->> 'active')::boolean, r.active),
    version = coalesce(seen_version, r.version)
  where r.id = reminder
  returning * into found;
  return found;
end;
$$;
