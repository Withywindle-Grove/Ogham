-- Pack 10b fix round 4 (third delta review of PR 1060, findings 1 and 2; spec docs/specs/pack-tab-make-give-reveal.md;
-- hard rule 5).
--   Finding 1: a part split off a told stack and put back by the Undo of its split kept its making and removal lines
--     (each a whole row: the true name, the told copy, the true category) readable by the players after the GM hid the
--     stack: the Undo's two lines (the part removed, the stack's count put back) are not a join, so
--     private.lines_absorbing never reached the stack from the part.
--   Finding 2: a player's Undo ran on a request whose lines it could no longer all read (a line that became the GM's
--     drops out of public.undo_request's and private.undo_body's reads, which run with the player's rights): a line
--     handed back onto a told stack, then the tell undone, then the hand-back undone by the player took the two off the
--     stack and did not make the line again.
--
-- What it changes, plainly.
--   1. private.lines_absorbing: also follows a removal that reverts the part's own making (an Undo of the split that made
--      it) to the line whose count the same request put back, where that count was taken down by the split's own request.
--      Through private.gm_only_event (unchanged), a hide that stands on the stack, or a tell on it undone, after a part's
--      line keeps that line the GM's.
--   2. private.request_has_gm_only_line (new, security definer, reads the log as the database owner): whether an action
--      (the log line's request, by its author, as private.undo_body groups them) holds a line on an inventory line that
--      private.gm_only_event keeps from the caller. Only a member of the line's campaign is answered.
--   3. public.undo_request: when the caller is not the GM, an Undo whose action holds such a line is refused with the
--      words "It's changed since, so it can't go back." Nothing else changes; the GM's Undo reads every line, as before.
-- Read rules that change: through private.gm_only_event, a player no longer reads the making and removal lines of a part
-- put back by the Undo of its split once the stack's truth is hidden or its tell undone.
-- Drops, renames or deletes no table, column, row or log line.
--
-- builds on: private.lines_absorbing from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
-- builds on: public.undo_request from 20261211000000_mg1_1031_divide_and_hide_again.sql

-- 1. A part put back by the Undo of its split is followed to its stack --------------------------------------------------

-- As in 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql, plus the second way in: the part's removal
-- reverts its own making, and the same request puts back the count of a line the making's request took it from.
create or replace function private.lines_absorbing(line uuid) returns table (line_id uuid)
language sql stable security definer set search_path = '' as $$
  with recursive into_stack(line_id) as (
    select line
    union
    select j.target_id
    from into_stack s
    join public.events d on d.target_id = s.line_id
    join public.events j on j.request_id = d.request_id and j.campaign_id = d.campaign_id
    where d.target_table = 'inventory_lines' and d.after is null and d.request_id is not null
      and j.target_id <> d.target_id and j.actor_user_id is not distinct from d.actor_user_id
      and (
        private.is_join_event(j)
        -- Fix 4 (finding 1): the Undo of the split that made the part.
        or (j.target_table = 'inventory_lines' and j.reverts_event_id is not null
          and j.before ? 'qty' and j.after ? 'qty' and (j.after ->> 'qty')::integer > (j.before ->> 'qty')::integer
          and exists (
            select 1
            from public.events m
            join public.events k on k.request_id = m.request_id and k.campaign_id = m.campaign_id
            where m.id = d.reverts_event_id and m.target_id = d.target_id and m.before is null and m.request_id is not null
              and k.id = j.reverts_event_id and k.target_id = j.target_id))
      )
  )
  select s.line_id from into_stack s;
$$;
revoke execute on function private.lines_absorbing(uuid) from public, anon;
grant execute on function private.lines_absorbing(uuid) to authenticated, service_role;

-- 2. Does an action hold a line kept from the caller? ------------------------------------------------------------------

-- The action is the log line and every line of its request by the same author (as private.undo_body reads it). True when
-- one of its lines on an inventory line is the GM's for this caller (private.gm_only_event, false for the GM). Answers
-- only a member of the campaign, so it tells no one else anything about a log line.
create function private.request_has_gm_only_line(event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.events p
    join public.events e on e.campaign_id = p.campaign_id
      and (e.id = p.id
        or (p.request_id is not null and e.request_id = p.request_id and e.actor_user_id is not distinct from p.actor_user_id))
    where p.id = event_id and private.is_member(p.campaign_id)
      and e.target_table = 'inventory_lines'
      and private.gm_only_event(e.campaign_id, e.type, e.id, e.reverts_event_id)
  );
$$;
revoke execute on function private.request_has_gm_only_line(uuid) from public, anon;
grant execute on function private.request_has_gm_only_line(uuid) to authenticated, service_role;

-- 3. A player's Undo of an action it can no longer wholly read is refused -----------------------------------------------

-- As in 20261211000000_mg1_1031_divide_and_hide_again.sql, plus the refusal (fix 4, finding 2) before any branch.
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
  -- of it, losing or doubling things. The GM reads every line, so the GM's Undo runs as before.
  if not private.is_gm(picked.campaign_id) and private.request_has_gm_only_line(event_id) then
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
