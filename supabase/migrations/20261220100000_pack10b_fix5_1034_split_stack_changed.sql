-- Pack 10b fix round 5 (fourth delta review of PR 1060, finding 1 and nit 1; spec docs/specs/pack-tab-make-give-reveal.md;
-- hard rule 5).
--   Finding 1: a part split off a told stack, the GM hides the stack while the part is out, then the Undo of the give
--     (the giver's or the GM's) ran: its checks read the part (private.given_left) and the stack's count
--     (private.undo_check_move), never the stack's face, and no line of the give was the GM's yet, so fix 4's refusal did
--     not fire. The Undo removed the part and wrote its whole row (the true name, the told copy, the true category) in a
--     line dated after the hide, which private.gm_only_event leaves the players' (it wants the hide after the line).
--   Nit 1: public.undo_request's fix 4 refusal stood before the author check, so a player who is not the action's author
--     was told "It's changed since" (that a line of it is now the GM's) instead of the refusal any non-author gets.
--
-- What it changes, plainly.
--   1. private.split_stack_changed (new, security definer, reads the log as the database owner: a hide's line is the
--      GM's): whether the stack a part was split from has had its face changed since the split: a line on it, after the
--      split's last line, that changed its name, whether it is identified, its category, its copy, its told facts, its
--      hidden charges or its look, and that stands (not undone, and not the Undo of a change made after the split).
--      Answers only the GM and the split's author.
--   2. private.undo_check_split_part: also refuses, with "It's changed since, so it can't go back.", for anyone (the GM
--      too), when private.split_stack_changed says so. The part stays out; the GM can hide it.
--   3. public.undo_request: a player who is not the action's author, where the fix 4 refusal would fire, is refused with
--      "You don't have permission to do that." (as private.undo_body refuses any non-author), saying nothing of the line.
-- Read rules that change: none.
-- Drops, renames or deletes no table, column, row or log line.
--
-- builds on: private.undo_check_split_part from 20261028091000_m4b_undo_split_up.sql
-- builds on: public.undo_request from 20261220090000_pack10b_fix4_1034_undone_split_and_partial_undo.sql

-- 1. Has the stack's face changed since the split? ------------------------------------------------------------------------

-- The split: a part's making line (its request, by its author). The stack: a line of the same request whose count it took
-- down. The keys are those private.untell_item, public.tell_item and public.edit_item_look write (the face), not the
-- count, where it is, or the charges used.
create function private.split_stack_changed(made_by uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  made public.events;
  split_end bigint;
begin
  select * into made from public.events e where e.id = made_by;
  if made.id is null or made.target_table <> 'inventory_lines' or made.before is not null or made.request_id is null
    or not private.is_member(made.campaign_id)
    or not (private.is_gm(made.campaign_id) or made.actor_user_id = (select auth.uid())) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select max(e.seq) into split_end from public.events e
  where e.campaign_id = made.campaign_id and e.request_id = made.request_id
    and e.actor_user_id is not distinct from made.actor_user_id;
  return exists (
    select 1
    from public.events s
    join public.events c on c.campaign_id = s.campaign_id and c.target_table = 'inventory_lines' and c.target_id = s.target_id
    where s.campaign_id = made.campaign_id and s.request_id = made.request_id
      and s.actor_user_id is not distinct from made.actor_user_id
      and s.target_table = 'inventory_lines' and s.target_id <> made.target_id
      and s.before ? 'qty' and s.after ? 'qty' and (s.after ->> 'qty')::integer < (s.before ->> 'qty')::integer
      and c.seq > split_end
      and (coalesce(c.before, '{}'::jsonb) ?| array['name', 'identified', 'category', 'item_data', 'revealed_fields',
             'charges_hidden', 'appears_as', 'noticed']
        or coalesce(c.after, '{}'::jsonb) ?| array['name', 'identified', 'category', 'item_data', 'revealed_fields',
             'charges_hidden', 'appears_as', 'noticed'])
      and not private.event_undone(c.id)
      and not (c.reverts_event_id is not null and exists (
        select 1 from public.events o where o.id = c.reverts_event_id and o.seq > split_end))
  );
end;
$$;
revoke execute on function private.split_stack_changed(uuid) from public, anon;
grant execute on function private.split_stack_changed(uuid) to authenticated, service_role;

-- 2. A split's Undo is refused once the stack's face changed since -------------------------------------------------------

-- As in 20261028091000_m4b_undo_split_up.sql, plus the stack's face (fix 5), after the part's own checks.
create or replace function private.undo_check_split_part(picked public.events, change public.events) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  current_row jsonb;
  expected jsonb;
  came_back jsonb;
  key text;
begin
  if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
    raise exception 'That was already undone.';
  end if;
  -- Read, not locked: a player may read a line on another character but not lock it (locking needs the right to
  -- change it); the removal runs in the same step.
  select to_jsonb(t) into current_row from public.inventory_lines t where t.id = change.target_id;
  select coalesce(jsonb_object_agg(k.key, k.value), '{}') into expected from (
    select distinct on (kv.key) kv.key, kv.value
    from public.events e, jsonb_each(e.after) kv
    where e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.target_id = change.target_id
      and e.after is not null
      and (e.id = picked.id
        or (picked.request_id is not null and e.request_id = picked.request_id
            and e.actor_user_id is not distinct from picked.actor_user_id))
    order by kv.key, e.seq desc
  ) k;
  -- What's left, or the reason it can't come back (used some, or moved in their own pack, is fine).
  came_back := private.given_left(change.target_id, change.id);
  for key in select jsonb_object_keys(expected) loop
    if key not in ('updated_at', 'qty', 'container_line_id', 'equipped') and (current_row -> key) is distinct from (expected -> key) then
      raise exception 'It''s changed since, so it can''t go back.';
    end if;
  end loop;
  -- Fix 5: the stack it came from shows another face since (a hide, a tell, a look edit, or one undone): the part's
  -- removal would write its whole row after that change, where the players read it. Refused for the GM too.
  if private.split_stack_changed(change.id) then
    raise exception 'It''s changed since, so it can''t go back.';
  end if;
  perform set_config('grimoire.came_back', came_back::text, true);
  perform set_config('grimoire.used', ((came_back ->> 'of')::integer - (came_back ->> 'left')::integer)::text, true);
end;
$$;

-- 3. Not the author is refused first ---------------------------------------------------------------------------------------

-- As in 20261220090000_pack10b_fix4_1034_undone_split_and_partial_undo.sql, with the author check inside the fix 4 refusal.
create or replace function public.undo_request(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
begin
  -- Only an entry this person can see (the events reading rule applies here).
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Fix 4: a line of the action is now the GM's (a hide, or a tell undone, since): the player's Undo would act on part
  -- of it, losing or doubling things. The GM reads every line, so the GM's Undo runs as before. Fix 5: a player who is
  -- not the action's author is refused as every branch below refuses one, saying nothing of that line.
  if not private.is_gm(picked.campaign_id) and private.request_has_gm_only_line(event_id) then
    if picked.actor_user_id is distinct from (select auth.uid()) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    raise exception 'It''s changed since, so it can''t go back.';
  end if;
  if picked.type = 'stash.divide' and picked.reverts_event_id is null then
    perform private.undo_divide(event_id);
  elsif private.is_gm(picked.campaign_id) then
    perform private.undo_as_gm(event_id);
  elsif picked.type = 'travel.forceMarch' and picked.target_table = 'travel_groups' and picked.audience = 'group' then
    perform private.undo_own_march(event_id);
  elsif picked.target_table = 'purses' and picked.type in ('purse.spend', 'purse.give', 'purse.take') then
    perform private.undo_coin_as_author(event_id);
  else
    perform private.undo_body(event_id);
  end if;
end;
$$;
