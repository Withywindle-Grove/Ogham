-- F4 of the review of PR 1629 (#1726): the log and the notes are read faster. The rules are the same.
--
-- The read rule of public.events asks private.gm_only_event for each line, and #1585 asks the whole rule again for the
-- line each note is on. Two things made one answer cost about 1.5 ms (measured on a local database, 2,776 log lines):
--   - A function in SQL that another function calls is planned again at every call. One in plpgsql is planned once.
--   - The planner guessed that private.lines_absorbing gives 1,000 lines (its default), so it read the campaign's whole
--     log for each inventory line instead of the few lines about it. It gives one, or a few: `rows 2` says so.
--
-- What it changes, plainly. Five functions of the read rule are written in plpgsql, each with the body it had, word for
-- word, and private.lines_absorbing gets the row guess. Who may read which line does not change, no policy changes, and
-- every function keeps its rights (create or replace keeps them). A later migration that replaces one of them keeps
-- plpgsql and `rows 2` (supabase/tests/fix-1726-log-read-cost.test.ts checks it).
-- Drops, renames or deletes no table, column, row or log line.
--
-- builds on: private.is_member from 20261019120000_m1_core_tables.sql
-- builds on: private.is_gm from 20261019120000_m1_core_tables.sql
-- builds on: private.event_readable from 20261222131000_fix_1193_trap_answer_hidden.sql
-- builds on: private.lines_absorbing from 20261220090000_pack10b_fix4_1034_undone_split_and_partial_undo.sql
-- builds on: private.gm_only_event from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql

create or replace function private.is_member(target_campaign uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
  select exists (
    select 1 from public.members m
    where m.campaign_id = target_campaign and m.user_id = (select auth.uid())
  )
  );
end;
$$;

create or replace function private.is_gm(target_campaign uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
  select exists (
    select 1 from public.members m
    where m.campaign_id = target_campaign and m.user_id = (select auth.uid()) and m.base_role = 'gm'
  )
  );
end;
$$;

create or replace function private.event_readable(campaign uuid, target_table text, target_id uuid, after jsonb, before jsonb, reveal_at text, seq bigint, audience text, owner_user_id uuid, group_user_ids uuid[])
returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
  select (private.is_gm(campaign) and not private.is_others_draft_event(target_table, target_id, coalesce(after, before)))
    or (
      private.is_member(campaign)
      and (
        reveal_at = 'now'
        or private.revealed_by_downtime(campaign, seq)
        or (target_table = 'check_results' and private.check_result_revealed(target_id))
      )
      and (
        audience = 'all'
        or (audience = 'owner' and owner_user_id = (select auth.uid()))
        or (audience = 'group' and coalesce((select auth.uid()) = any (group_user_ids), false))
      )
      and case when target_table = 'check_results' then not private.check_result_hidden_trap(target_id) else true end
    )
  );
end;
$$;

create or replace function private.lines_absorbing(line uuid) returns table (line_id uuid)
language plpgsql stable security definer rows 2 set search_path = '' as $$
begin
  return query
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
end;
$$;

create or replace function private.gm_only_event(campaign uuid, event_type text, event_id uuid, reverts uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
  select not private.is_gm(campaign) and (
    event_type in ('inventory.editLook', 'inventory.untell')
    or (event_type in ('inventory.tell', 'inventory.reveal') and exists (
      select 1 from public.events r
      where r.reverts_event_id = event_id
        and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)))
    or (event_type in ('inventory.tell', 'inventory.reveal') and exists (
      select 1
      from public.events t
      join public.events u on u.target_id = t.target_id and u.campaign_id = t.campaign_id
      where t.id = event_id and u.target_table = 'inventory_lines' and u.type = 'inventory.untell' and u.seq > t.seq
        and not exists (
          select 1 from public.events r
          where r.reverts_event_id = u.id
            and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))))
    or (reverts is not null and exists (
      select 1 from public.events o
      where o.id = reverts and (
        o.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell')
        or (o.reverts_event_id is not null and exists (
          select 1 from public.events oo
          where oo.id = o.reverts_event_id and oo.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell'))))))
    -- Fix 3 (finding 2): on the line, or on any stack it was merged into, a hide that stands after this log line, or a
    -- tell or reveal made before it and undone after it (an Undo of it that stands).
    or exists (
      select 1
      from public.events t
      where t.id = event_id and t.target_table = 'inventory_lines'
        and (coalesce(t.before, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left']
          or coalesce(t.after, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left'])
        and exists (
          select 1
          from private.lines_absorbing(t.target_id) s
          join public.events u on u.target_id = s.line_id
          where u.campaign_id = t.campaign_id and u.target_table = 'inventory_lines'
            and (
              (u.type = 'inventory.untell' and u.seq > t.seq and not private.event_undone(u.id))
              or (u.type in ('inventory.tell', 'inventory.reveal') and u.seq < t.seq and exists (
                select 1 from public.events r
                where r.reverts_event_id = u.id and r.seq > t.seq
                  and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))))))
  )
  );
end;
$$;
