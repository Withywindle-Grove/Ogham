-- #1585 (hard rule 5; Standing rulings, 2026-10-21): a note on a log line follows that line's visibility when it is read.
--
-- A note copies its line's stored audience once, when it is written (private.prepare_note). Some lines are stored as
-- everyone's and hidden only when they are read (private.gm_only_event: a hidden item's look, a hide, a tell taken
-- back; private.status_line_hidden: a status's hidden part), and a line can become the GM's after the note was written.
-- The note, and the log lines that record it, stayed readable by every member.
--
-- What it changes, plainly.
--   1. Two new functions. private.note_ground follows a chain of notes down to the line it stands on (a note can be on
--      another note's own log line). private.note_line_readable answers "may this reader read that line?": it reads
--      public.events as the reader, so it gives the whole read rule of the log, with no copy of it to fall behind.
--   2. The read rule "notes: read what you may see" on public.notes: as it was, and also, for a note on a line, that
--      the reader may read the line. The GM too (another GM's draft keeps its lines to itself).
--   3. The read rule "events: read what you may see" on public.events: as it was, and also, for a note's own log lines
--      only, that the reader may read the line the note is on. `case` keeps every other line from paying for it.
--   4. A new trigger on public.notes refuses a note on a line its writer may not read, in the words private.prepare_note
--      uses for a line that doesn't exist. The write rule "notes: members write" refused it already, but in other words,
--      which told a player that the line was there.
-- It drops, renames and deletes no data, and writes no stored row: notes already written are covered when they are read,
-- and a line that opens to players later opens its notes with it.
--
-- builds on: the policy "notes: read what you may see" from 20261111100000_fm1_group_log_audience.sql
-- builds on: the policy "events: read what you may see" from 20261212050000_kpg_review_secret_fixes.sql
-- No existing function is replaced (private.prepare_note, private.event_readable, private.gm_only_event and
-- private.status_line_hidden stay as they are).

-- 1. The line a note stands on, and whether the reader may read it ------------------------------------------------------

-- The log line at the bottom of a chain of notes: a line that isn't a note's own is itself the bottom; from a note's own
-- line, down to the line that note is on, and so on. Null when the chain ends in a note that is on no line. A note that
-- is gone while its log line stays (the app never deletes a note) gives an id no line has, so its lines read as hidden.
-- The lines passed on the way need no test of their own: each note's stored audience is as strict as its line's or
-- stricter, and only the bottom line can be hidden when it is read. Walked here, once, as the database owner: a rule
-- that asked itself again for each note runs out of the database's stack on a long chain, for every reader (measured on
-- a local database: it failed between 500 and 700 notes).
create function private.note_ground(line uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  ground uuid := line;
  note uuid;
begin
  -- It ends: a note is always on a line written before it, and never moves to another.
  loop
    select e.target_id into note from public.events e where e.id = ground and e.target_table = 'notes';
    if not found then
      return ground;
    end if;
    select n.annotates_event_id into ground from public.notes n where n.id = note;
    if not found then
      return '00000000-0000-0000-0000-000000000000'::uuid;
    end if;
    if ground is null then
      return null;
    end if;
  end loop;
end;
$$;
revoke execute on function private.note_ground(uuid) from public, anon;
grant execute on function private.note_ground(uuid) to authenticated, service_role;

-- May the reader read the line a note stands on? `line` is the line the note is on, or a note's own log line; no line at
-- all is no bar. It runs as the reader (security invoker), so the read rule of public.events itself decides; called from
-- a security definer function it would answer yes for everyone. The bottom line is never a note's own, so the events
-- rule, which calls this for a note's lines, never comes back here. In plpgsql, so that the read is planned once for all
-- the notes of a query and finds the line by its id.
create function private.note_line_readable(line uuid) returns boolean
language plpgsql stable security invoker set search_path = '' as $$
declare
  ground uuid := private.note_ground(line);
begin
  if ground is null then
    return true;
  end if;
  perform 1 from public.events e where e.id = ground;
  return found;
end;
$$;
revoke execute on function private.note_line_readable(uuid) from public, anon;
grant execute on function private.note_line_readable(uuid) to authenticated, service_role;

-- 2. Reading notes ----------------------------------------------------------------------------------------------------

-- As in 20261111100000_fm1_group_log_audience.sql, plus the line's own read rule for a note on a line.
alter policy "notes: read what you may see" on public.notes
  using (
    (
      private.is_gm(campaign_id)
      or (
        private.is_member(campaign_id)
        and (
          audience = 'all'
          or (audience = 'owner' and owner_user_id = (select auth.uid()))
          or (audience = 'group' and coalesce((select auth.uid()) = any (group_user_ids), false))
        )
        and (reveal_at = 'now' or private.event_revealed(annotates_event_id))
      )
    )
    and case when annotates_event_id is not null then private.note_line_readable(annotates_event_id) else true end
  );

-- 3. Reading a note's own log lines ---------------------------------------------------------------------------------------

-- As in 20261212050000_kpg_review_secret_fixes.sql, plus private.note_line_readable for a note's own lines.
alter policy "events: read what you may see" on public.events
  using (
    private.event_readable(campaign_id, target_table, target_id, after, before, reveal_at, seq, audience, owner_user_id, group_user_ids)
    and not private.gm_only_event(campaign_id, type, id, reverts_event_id)
    and case
      when target_table = 'character_statuses' then not private.status_line_hidden(campaign_id, target_id, before, after)
      when target_table = 'notes' then private.note_line_readable(id)
      else true
    end
  );

-- 4. Writing a note -------------------------------------------------------------------------------------------------------

-- A note on a line its writer may not read is refused as one on a line that doesn't exist is (private.prepare_note's
-- words). A trigger of its own because private.prepare_note runs as the database owner, who reads every line. Its name
-- puts it before prepare_note.
create function private.check_note_line() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.annotates_event_id is not null and not private.note_line_readable(new.annotates_event_id) then
    raise exception 'That log entry isn''t in this campaign.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_note_line() from public, anon, authenticated;
create trigger check_note_line before insert on public.notes
  for each row execute function private.check_note_line();
