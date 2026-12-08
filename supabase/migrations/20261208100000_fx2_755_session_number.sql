-- Fixes loop 2, FX2-14 (#755): the GM sets the session number by hand (docs/specs/fixes-loop-2.md, Implementation
-- Decisions, "FX2-14. The session number (item 12)"; fx2-2, fx2-25; sitting B, B6 and B10, Francis's "yes" of
-- 2026-12-07).
--   1. The unique index sessions_number (20261029170000_m5_clock.sql) goes, so two sessions of a campaign may hold one
--      number (fx2-25: the log keeps both, each with its date). An index only: no row and no column is removed.
--   2. private.session_rules (newest in 20261029170000_m5_clock.sql; its triggers were made again in
--      20261124160000_account_deletion_keeps_rows.sql and are left as they are) is replaced:
--      * a new session takes the latest session's number plus 1 (the newest by its start, not undone), not the highest
--        (B10);
--      * a session's number may change only through set_session_number below (grimoire.session_number 'on') or an Undo
--        putting it back (grimoire.reverting); everything else is as before.
--   3. public.set_session_number(campaign, new_number): the GM's; sets the running session's number, else the latest
--      session's (B28), to a whole number of 1 or more. The change is logged under the command (session.setNumber), and
--      its Undo is the log's own (sessions is already in public.undoable_tables, 20261029170000).
--   4. One logged_commands row, session.setNumber (simple, GM only).
-- Drops one index (no data) and replaces one function; removes, renames and deletes no data.

-- 1. Two sessions may hold one number ---------------------------------------------------------------------------------

drop index public.sessions_number;

-- 2. The session's rules ----------------------------------------------------------------------------------------------

-- As in 20261029170000_m5_clock.sql, with the new session numbered from the latest one and the number open to the new
-- function and to Undo.
create or replace function private.session_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select coalesce((
      select s.number from public.sessions s where s.campaign_id = new.campaign_id and not s.undone
      order by s.started_at desc, s.created_at desc limit 1
    ), 0) + 1 into new.number;
    new.started_at := now();
    new.started_by := (select auth.uid());
    new.ended_at := null;
    new.ended_by := null;
    new.undone := false;
    return new;
  end if;
  if old.undone then
    raise exception 'That session was undone.';
  end if;
  if new.number is distinct from old.number
    and current_setting('grimoire.session_number', true) is distinct from 'on'
    and coalesce(current_setting('grimoire.reverting', true), '') = '' then
    raise exception 'That can''t be changed.';
  end if;
  if new.campaign_id is distinct from old.campaign_id
    or new.started_at is distinct from old.started_at or new.started_by is distinct from old.started_by then
    raise exception 'That can''t be changed.';
  end if;
  if new.ended_at is not null and old.ended_at is null then
    new.ended_at := now();
    new.ended_by := (select auth.uid());
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 3. Set the session number -------------------------------------------------------------------------------------------

-- The running session, else the latest (newest by its start, not undone). The same number again changes nothing and
-- logs nothing.
create function public.set_session_number(campaign uuid, new_number integer) returns public.sessions
language plpgsql security invoker set search_path = '' as $$
declare
  found public.sessions;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if new_number is null or new_number < 1 then
    raise exception 'A session number is a whole number, 1 or more.';
  end if;
  select * into found from public.sessions s
  where s.campaign_id = campaign and not s.undone
  order by (s.ended_at is null) desc, s.started_at desc, s.created_at desc
  limit 1
  for update;
  if found.id is null then
    raise exception 'No session has started yet.';
  end if;
  if found.number = new_number then
    return found;
  end if;
  perform set_config('grimoire.session_number', 'on', true);
  update public.sessions s set number = new_number where s.id = found.id returning * into found;
  perform set_config('grimoire.session_number', '', true);
  return found;
end;
$$;
revoke execute on function public.set_session_number(uuid, integer) from public, anon;
grant execute on function public.set_session_number(uuid, integer) to authenticated, service_role;

-- 4. Logged -----------------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values ('session.setNumber', 'simple', true);
