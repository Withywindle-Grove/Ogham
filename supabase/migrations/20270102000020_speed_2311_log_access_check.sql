-- The log's access check gives its cheap answers first (#2311, parent #2309). The rules are the same.
--
-- The read rule of public.events asks private.event_readable and private.gm_only_event for each line. Each was one large
-- query, started for every line, also when the answer is plain: the reader is the GM, the line is everyone's, or the
-- line is on no item. It cost 0.4 to 0.7 ms a line, and public.log_names reads every item line that was ever removed.
--
-- What it changes, plainly. The two functions ask the same questions, one at a time, and stop at the first that settles
-- the answer. Who may read which line does not change, no policy changes, and both keep their rights (create or replace
-- keeps them) and stay in plpgsql (supabase/tests/fix-1726-log-read-cost.test.ts checks it).
-- supabase/tests/speed-2311-log-access-check.test.ts holds the old bodies and compares the two on every line it makes.
-- Drops, renames or deletes no table, column, row or log line.
--
-- builds on: private.event_readable from 20261223040000_fix_1726_log_read_cost.sql
-- builds on: private.gm_only_event from 20261223040000_fix_1726_log_read_cost.sql

-- The old rule was `(GM and not another's draft) or (member's part)`. The member's part is asked first, for the GM too
-- (a GM is a member), since it is the cheap one: a line that is everyone's needs no look for a draft. `or` gives the same
-- answer in either order, an unknown (null) one included.
create or replace function private.event_readable(campaign uuid, target_table text, target_id uuid, after jsonb, before jsonb, reveal_at text, seq bigint, audience text, owner_user_id uuid, group_user_ids uuid[])
returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  readable boolean;
begin
  if not private.is_member(campaign) then
    return false; -- The GM is a member, so this is neither.
  end if;

  -- Is it for this reader? Then: is it told by now? Then: is it a trap's answer whose trap is still hidden?
  readable := audience = 'all'
    or (audience = 'owner' and owner_user_id = auth.uid())
    or (audience = 'group' and coalesce(auth.uid() = any (group_user_ids), false));
  if readable is distinct from false and reveal_at is distinct from 'now' then
    readable := readable and (
      reveal_at = 'now'
      or private.revealed_by_downtime(campaign, seq)
      or (target_table = 'check_results' and private.check_result_revealed(target_id)));
  end if;
  if readable is distinct from false and target_table = 'check_results' then
    readable := readable and not private.check_result_hidden_trap(target_id);
  end if;
  if readable then
    return true;
  end if;

  -- What the member's part does not give, the GM reads, except a line about another person's draft.
  if private.is_gm(campaign) then
    return readable or not private.is_others_draft_event(target_table, target_id, coalesce(after, before));
  end if;
  return readable;
end;
$$;

create or replace function private.gm_only_event(campaign uuid, event_type text, event_id uuid, reverts uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  line_campaign uuid;
  line_target uuid;
  line_seq bigint;
begin
  if private.is_gm(campaign) then
    return false;
  end if;
  if event_type in ('inventory.editLook', 'inventory.untell') then
    return true;
  end if;

  -- A tell that was undone, or that a hide which stands came after.
  if event_type in ('inventory.tell', 'inventory.reveal') and (
    exists (
      select 1 from public.events r
      where r.reverts_event_id = event_id
        and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))
    or exists (
      select 1
      from public.events t
      join public.events u on u.target_id = t.target_id and u.campaign_id = t.campaign_id
      where t.id = event_id and u.target_table = 'inventory_lines' and u.type = 'inventory.untell' and u.seq > t.seq
        and not exists (
          select 1 from public.events r
          where r.reverts_event_id = u.id
            and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))))
  then
    return true;
  end if;

  -- The Undo of one of the four, or the Undo of that Undo.
  if reverts is not null and exists (
    select 1 from public.events o
    where o.id = reverts and (
      o.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell')
      or (o.reverts_event_id is not null and exists (
        select 1 from public.events oo
        where oo.id = o.reverts_event_id and oo.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell')))))
  then
    return true;
  end if;

  -- Fix 3 (finding 2) of PR 1060: on the line, or on any stack it was merged into, a hide that stands after this log
  -- line, or a tell or reveal made before it and undone after it (an Undo of it that stands). Only a log line on an item
  -- that holds its name, its copy or its told charges can be such a line; every other one stops here.
  select t.campaign_id, t.target_id, t.seq into line_campaign, line_target, line_seq
  from public.events t
  where t.id = event_id and t.target_table = 'inventory_lines'
    and (coalesce(t.before, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left']
      or coalesce(t.after, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left']);
  if not found then
    return false;
  end if;
  return exists (
    select 1
    from private.lines_absorbing(line_target) s
    join public.events u on u.target_id = s.line_id
    where u.campaign_id = line_campaign and u.target_table = 'inventory_lines'
      and (
        (u.type = 'inventory.untell' and u.seq > line_seq and not private.event_undone(u.id))
        or (u.type in ('inventory.tell', 'inventory.reveal') and u.seq < line_seq and exists (
          select 1 from public.events r
          where r.reverts_event_id = u.id and r.seq > line_seq
            and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)))));
end;
$$;
