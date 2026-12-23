-- #1589 (hard rule 5; the whole-app audit, rows 46 and 47): an Undo never opens a secret check result by accident, and
-- closes again what a mistaken Start downtime opened.
--
-- What was wrong. The log's Undo of "ended the expedition" after Start downtime left an expedition under way in Downtime,
-- where each new secret check is stored open; the Undo of "ended downtime" during an expedition opened every secret result
-- at once. The Undo of Start downtime closed nothing. A Downtime that was undone still counted as one that had opened the
-- log lines before it, and so did a check undone before it.
--
-- What it changes, plainly.
--   1. private.expedition_rules: an Undo can't put an expedition under way again while the campaign is in Downtime.
--   2. A new trigger on public.campaigns: an Undo can't go back into Downtime while an expedition is under way. Undo of a
--      Start expedition that ended Downtime still works: it marks the expedition undone before it puts the mode back.
--      Both refuse with the words "That's changed since. Undo the later change first."
--   3. private.revealed_by_downtime, which the read rules of the log and the notes ask: only a Start downtime that stands
--      counts (private.downtime_since, new), and a check result's lines wait while the result itself is closed.
--      private.event_readable and private.event_revealed follow with no change of their own. Both in plpgsql, so that each
--      is planned once (#1726).
--   4. A new trigger on public.campaigns: an Undo that leaves Downtime closes each secret result which only a Downtime
--      that no longer stands had opened. What the GM showed by hand, what an earlier Downtime opened, an open check and
--      a result recorded in Downtime stay as they are.
--   5. private.reveal_check_results: an Undo that goes back into Downtime (of a Start expedition, or of End downtime) opens
--      only what a Start downtime that stands had opened. A check recorded since, or put back since, waits for the next
--      Start downtime (Francis, 23 Dec 2026: "Keep them closed"). Both 4 and 5 ask private.opened_by_downtime (new): a
--      Downtime opened a result only if the result stood when it started.
--   6. private.check_result_rules: that Undo may close a result which is itself undone, so that it doesn't come back open.
-- It drops, renames and deletes no data, and writes no stored row when it is applied: a result left open by a Downtime
-- undone before this migration stays open.
--
-- builds on: private.expedition_rules from 20261106130000_m8b_0_safe_place_answer.sql
-- builds on: private.revealed_by_downtime from 20261029180000_m5_reminders.sql
-- builds on: private.reveal_check_results from 20261126140000_fix_downtime_undone_check.sql
-- builds on: private.check_result_rules from 20261029200000_m5_check_reveal.sql

-- 1. Undo of End expedition ---------------------------------------------------------------------------------------------

-- As in 20261106130000_m8b_0_safe_place_answer.sql, plus: not under way again while the campaign is in Downtime.
create or replace function private.expedition_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select c.seconds into new.started_at from public.campaign_clocks c where c.campaign_id = new.campaign_id;
    new.started_at := coalesce(new.started_at, 0);
    new.ended_at := null;
    new.summary := null;
    new.ended_safe := null;
    new.undone := false;
    new.started_by := (select auth.uid());
    select s.id into new.session_id from public.sessions s
    where s.campaign_id = new.campaign_id and s.ended_at is null and not s.undone;
    select coalesce(array_agg(a.id order by a.created_at, a.id), '{}') into new.who_went from public.actors a
    where a.campaign_id = new.campaign_id and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
    return new;
  end if;
  if old.undone then
    raise exception 'That expedition was undone.';
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.started_at is distinct from old.started_at
    or new.who_went is distinct from old.who_went or new.session_id is distinct from old.session_id
    or new.started_by is distinct from old.started_by then
    raise exception 'That can''t be changed.';
  end if;
  -- #1589: Downtime has started since the End, so its Undo comes after the Undo of that.
  if nullif(current_setting('grimoire.reverting', true), '') is not null
    and old.ended_at is not null and new.ended_at is null and not new.undone
    and exists (select 1 from public.campaigns c where c.id = new.campaign_id and c.mode = 'downtime') then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  -- An expedition under way has no answer: Undo of End forgets it with the same change.
  if new.ended_at is null then
    new.ended_safe := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 2. No Undo into Downtime with an expedition under way ----------------------------------------------------------------------

create function private.refuse_downtime_under_way() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null
    and exists (select 1 from public.expeditions x where x.campaign_id = new.id and x.ended_at is null and not x.undone) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  return new;
end;
$$;
revoke execute on function private.refuse_downtime_under_way() from public, anon, authenticated;
create trigger refuse_downtime_under_way before update of mode on public.campaigns
  for each row when (new.mode = 'downtime' and old.mode is distinct from new.mode)
  execute function private.refuse_downtime_under_way();

-- 3. Whether a Downtime has opened a log line ------------------------------------------------------------------------------

-- Whether the GM has started Downtime since a log line (its seq), by a change that stands. An Undo that goes back into
-- Downtime is no new Downtime: the one it goes back to counts, or none does. An Undo can itself be undone, and so on, so a
-- change stands when the chain of Undos on it has an even length (private.event_undone reads two links of it, no more).
-- With before_seq: a Downtime started before that line too.
create function private.downtime_since(campaign uuid, at_seq bigint, before_seq bigint default null) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from public.events d
    where d.campaign_id = campaign and d.seq > at_seq and d.target_table = 'campaigns' and d.after ->> 'mode' = 'downtime'
      and d.reverts_event_id is null and (before_seq is null or d.seq < before_seq)
      and (
        with recursive undos as (
          select u.id from public.events u where u.reverts_event_id = d.id
          union all
          select u.id from public.events u join undos on u.reverts_event_id = undos.id
        )
        select count(*) % 2 = 0 from undos
      )
  );
end;
$$;
revoke execute on function private.downtime_since(uuid, bigint, bigint) from public, anon, authenticated;

-- Whether a Start downtime that stands opened this check result: the result stood when that Downtime started. A result
-- stands from its recording, or from the line that put it back, to the next line that undid it.
create function private.opened_by_downtime(campaign uuid, result uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from public.events l
    where l.campaign_id = campaign and l.target_table = 'check_results' and l.target_id = result
      and l.after ->> 'undone' = 'false'
      and private.downtime_since(campaign, l.seq, (
        select min(u.seq) from public.events u
        where u.campaign_id = campaign and u.target_table = 'check_results' and u.target_id = result
          and u.seq > l.seq and u.after ->> 'undone' = 'true'
      ))
  );
end;
$$;
revoke execute on function private.opened_by_downtime(uuid, uuid) from public, anon, authenticated;

-- As in 20261029180000_m5_reminders.sql, plus: a check result's own line waits while the result is closed (undone before
-- any Downtime, or closed again), and only a Downtime that stands counts (private.downtime_since).
create or replace function private.revealed_by_downtime(campaign uuid, at_seq bigint) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.downtime_since(campaign, at_seq) and not exists (
    select 1
    from public.events l
    join public.check_results r on r.id = l.target_id
    where l.campaign_id = campaign and l.seq = at_seq and l.target_table = 'check_results' and not r.revealed
  );
end;
$$;

-- 4. An Undo that leaves Downtime --------------------------------------------------------------------------------------------

-- Which results: secret, open, not shown by hand, recorded closed (the log line of the recording says so), and opened by
-- no Downtime that stands. The trigger's name sorts after log_change, so the Undo's own log line is already there.
-- Like the opening (private.reveal_check_results), the closing is no change anyone made, and writes no log line.
create function private.unreveal_check_results() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is null then
    return null;
  end if;
  perform set_config('grimoire.revealing', 'on', true);
  update public.check_results r set revealed = false
  from public.events made
  where r.campaign_id = new.id and r.revealed and r.secret and not r.revealed_by_hand
    and made.campaign_id = r.campaign_id and made.target_table = 'check_results' and made.target_id = r.id
    and made.before is null and made.after ->> 'revealed' = 'false'
    and not private.opened_by_downtime(r.campaign_id, r.id);
  perform set_config('grimoire.revealing', '', true);
  return null;
end;
$$;
revoke execute on function private.unreveal_check_results() from public, anon, authenticated;
create trigger unreveal_check_results after update of mode on public.campaigns
  for each row when (old.mode = 'downtime' and new.mode is distinct from old.mode)
  execute function private.unreveal_check_results();

-- 5. An Undo that goes back into Downtime --------------------------------------------------------------------------------------

-- As in 20261126140000_fix_downtime_undone_check.sql, plus: an Undo opens only what a Start downtime that stands had opened.
-- A result that is undone at that moment is left out, as before: put back later, it waits for the next Start downtime or
-- the next Undo that goes back into Downtime.
create or replace function private.reveal_check_results() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  perform set_config('grimoire.revealing', 'on', true);
  if reverting then
    update public.check_results r set revealed = true
    where r.campaign_id = new.id and not r.revealed and not r.undone and private.opened_by_downtime(r.campaign_id, r.id);
  else
    update public.check_results r set revealed = true where r.campaign_id = new.id and not r.revealed and not r.undone;
  end if;
  perform set_config('grimoire.revealing', '', true);
  return null;
end;
$$;

-- 6. Closing a result that is itself undone ------------------------------------------------------------------------------------

-- As in 20261029200000_m5_check_reveal.sql, plus: the Undo of Downtime may close an undone result (and nothing else on it).
create or replace function private.check_result_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  revealing boolean := coalesce(current_setting('grimoire.revealing', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    select c.seconds into new.at_seconds from public.campaign_clocks c where c.campaign_id = new.campaign_id;
    new.at_seconds := coalesce(new.at_seconds, 0);
    select x.id into new.expedition_id from public.expeditions x
    where x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone;
    new.created_by := (select auth.uid());
    new.name := trim(new.name);
    new.note := nullif(trim(coalesce(new.note, '')), '');
    new.table_id := null;
    new.roll := null;
    new.row_text := null;
    new.undone := false;
    new.revealed_by_hand := false;
    new.revealed := not new.secret or exists (select 1 from public.campaigns c where c.id = new.campaign_id and c.mode = 'downtime');
    return new;
  end if;
  if old.undone and new.undone and not (reverting and revealing and old.revealed and not new.revealed) then
    raise exception 'That result was undone.';
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.expedition_id is distinct from old.expedition_id
    or new.check_key is distinct from old.check_key or new.name is distinct from old.name
    or new.source is distinct from old.source or new.outcome is distinct from old.outcome
    or new.at_seconds is distinct from old.at_seconds or new.modifiers is distinct from old.modifiers
    or new.created_by is distinct from old.created_by or new.secret is distinct from old.secret then
    raise exception 'That can''t be changed.';
  end if;
  if (new.revealed is distinct from old.revealed or new.revealed_by_hand is distinct from old.revealed_by_hand)
    and not revealing and not reverting then
    raise exception 'Check results are revealed when the campaign goes into Downtime.';
  end if;
  if (new.table_id is not null or new.roll is not null) and new.outcome <> 'hit' then
    raise exception 'Only a hit rolls a table.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
