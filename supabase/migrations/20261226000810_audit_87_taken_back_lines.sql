-- The log lines of what was sent and taken back (audit row 87; ticket #2032; hard rule 5). A message or a call to
-- adventure whose Undo stands is read by no player it was sent to, and so are its lines (the GM reads every line):
--   * a message's lines are read by the GM and by the message's sender (as private.message_visible has it for the row);
--   * a call's (a rumour's too) are read by the GM alone;
--   * a line on a row that is gone counts as taken back.
-- Every line on the row follows it: the send, its reading, the Undo itself. A note on such a line goes with it already
-- (private.note_line_readable reads this rule).
--
-- Adds one function and changes one read rule, in one more branch of its `case`, so no other table's line pays for it.
-- Drops, renames and deletes no data; writes no rows.
-- realtime-ok: no row changes. A line a person may not read is not sent live, so an open Log keeps what it showed until
-- it reads again; the message's thread reads again on the campaign's signal, as before.

-- In plpgsql, so that it is planned once for all the lines of a read (#1726).
create function private.taken_back_line_hidden(campaign uuid, line_table text, line_target uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  taken_back boolean;
  sender uuid;
begin
  if line_table = 'messages' then
    select m.undone, m.sender_user_id into taken_back, sender from public.messages m where m.id = line_target;
  else
    select s.undone into taken_back from public.hook_sends s where s.id = line_target;
  end if;
  if not coalesce(taken_back, true) or sender = (select auth.uid()) then
    return false;
  end if;
  return not private.is_gm(campaign);
end;
$$;
revoke execute on function private.taken_back_line_hidden(uuid, text, uuid) from public, anon;
grant execute on function private.taken_back_line_hidden(uuid, text, uuid) to authenticated, service_role;

-- builds on: the policy "events: read what you may see" from 20261222122000_fix_1585_note_follows_line.sql
-- As there, plus private.taken_back_line_hidden for a line on a message or on a call to adventure.
alter policy "events: read what you may see" on public.events
  using (
    private.event_readable(campaign_id, target_table, target_id, after, before, reveal_at, seq, audience, owner_user_id, group_user_ids)
    and not private.gm_only_event(campaign_id, type, id, reverts_event_id)
    and case
      when target_table = 'character_statuses' then not private.status_line_hidden(campaign_id, target_id, before, after)
      when target_table = 'notes' then private.note_line_readable(id)
      when target_table in ('messages', 'hook_sends') then not private.taken_back_line_hidden(campaign_id, target_table, target_id)
      else true
    end
  );
