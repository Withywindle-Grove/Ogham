-- #1591 (hard rule 5; whole-app audit, third pass, row 50): the GM's note on a sent-back character is for its player and
-- the GM. No other player reads it, before or after approval, in the character's row or in the log.
--   Approval left the note (actors.review_note) on the row, and every member reads an approved character's row. When the
--   approval allowed an exception, the old note also went out in "before" of a log line for everyone; so did a note on
--   an approved character sent back, in "after".
--   1. A character that becomes approved loses the note in the same write, whoever approves it: the GM, or a send that
--      joins at once because approval is switched off. The words "Allowed: ..." that the approval itself writes stay.
--   2. A character's log line for everyone holds no send-back note, before or after. Its player's own lines keep it.
--   3. The parts the GM ticked at the send-back (actors.review_sections) follow the note, in the row and in the log.
--   Undo of an approval works as before, but the note and the ticks do not come back: the line no longer holds them.
-- What it changes, plainly. Adds one trigger on public.actors with its function; replaces one function (same signature).
-- Changes no read rule. Drops, renames and deletes no data; changes no stored row (notes already on approved characters
-- and in old lines are #1594's).

-- 1. The row ------------------------------------------------------------------------------------------------------------

create function private.clear_send_back_note() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- The words this approval writes begin with "Allowed: " (ALLOWED_PREFIX, src/modules/characters/characterLog.ts) and
  -- are new in this write; a text that was already there is the note, whatever it begins with.
  if new.approval = 'approved' and old.approval <> 'approved' then
    if new.review_note = old.review_note or new.review_note not like 'Allowed: %' then
      new.review_note := '';
    end if;
    new.review_sections := '{}';
  end if;
  return new;
end;
$$;
revoke execute on function private.clear_send_back_note() from public, anon, authenticated;

-- Triggers run in name order: this one after "guard" (which refuses a player's own change to the note) and after
-- "send_draft" (which can turn a send into an approval).
create trigger send_note_cleared before update on public.actors
  for each row execute function private.clear_send_back_note();

-- 2. The log ------------------------------------------------------------------------------------------------------------

-- One block added, after the audience is known; the rest as it was.
-- builds on: private.log_change from 20261114093000_dec_6b_keep_fm1_in_core.sql
create or replace function private.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_row jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'version' end;
  new_row jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'version' end;
  this_row jsonb := coalesce(new_row, old_row);
  campaign uuid;
  before_values jsonb := old_row;
  after_values jsonb := new_row;
  key text;
  tag jsonb;
  event_type text;
  event_level text;
  command_gm_only boolean;
  is_fiat boolean := false;
  why text;
  request uuid;
  part integer;
  who_sees text;
  owner uuid;
  group_no integer;
  readers uuid[];
  reveal text;
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
begin
  -- Which campaign it belongs to.
  if tg_table_name = 'campaigns' then
    campaign := (this_row ->> 'id')::uuid;
  elsif tg_table_name = 'actor_secrets' then
    select a.campaign_id into campaign from public.actors a where a.id = (this_row ->> 'actor_id')::uuid;
  elsif tg_table_name in ('library_entries', 'library_entry_secrets') then
    -- Only a campaign's own homebrew is logged (in that campaign); library packs belong to no campaign.
    select p.campaign_id into campaign from public.packs p where p.id = (this_row ->> 'pack_id')::uuid;
  else
    campaign := (this_row ->> 'campaign_id')::uuid;
  end if;
  -- A campaign being deleted takes its events with it; don't log the rows that go with it.
  if campaign is null or not exists (select 1 from public.campaigns c where c.id = campaign) then
    return null;
  end if;

  -- For a change, keep only the values that changed; a change that changes nothing isn't logged.
  if tg_op = 'UPDATE' then
    before_values := '{}'::jsonb;
    after_values := '{}'::jsonb;
    for key in select jsonb_object_keys(new_row) loop
      if key <> 'updated_at' and (old_row -> key) is distinct from (new_row -> key) then
        before_values := before_values || jsonb_build_object(key, old_row -> key);
        after_values := after_values || jsonb_build_object(key, new_row -> key);
      end if;
    end loop;
    if after_values = '{}'::jsonb then
      return null;
    end if;
  end if;

  -- Who may see it: like the rows themselves (the table's own function); and when (now, or at Downtime).
  select a.who_sees, a.owner into who_sees, owner from private.log_audience(tg_table_name, old_row, new_row) a;
  -- A group's line: which group, and the players in it now, who alone read it with the GM.
  if who_sees = 'group' then
    select g.group_no, g.readers into group_no, readers from private.log_group(tg_table_name, old_row, new_row) g;
    if readers is null then
      who_sees := 'gm';
      group_no := null;
    end if;
  end if;
  reveal := private.log_reveal(tg_table_name, old_row, new_row);

  -- #1591 (hard rule 5): a character's line that is everyone's never holds the GM's send-back: its note, or the parts
  -- ticked with it. On either side, only the "Allowed: ..." words of an approved character are everyone's; any other text
  -- there is the note.
  if tg_table_name = 'actors' and who_sees = 'all' then
    if before_values ->> 'review_note' <> ''
      and not (old_row ->> 'approval' = 'approved' and old_row ->> 'review_note' like 'Allowed: %') then
      before_values := before_values || '{"review_note": ""}'::jsonb;
    end if;
    if after_values ->> 'review_note' <> ''
      and not (new_row ->> 'approval' = 'approved' and new_row ->> 'review_note' like 'Allowed: %') then
      -- A change leaves the key out: Undo compares what the line says it wrote with the row, which does hold the note.
      after_values := case when tg_op = 'UPDATE' then after_values - 'review_note' else after_values || '{"review_note": ""}'::jsonb end;
    end if;
    if tg_op = 'UPDATE' then
      if before_values ->> 'review_note' = '' and coalesce(after_values ->> 'review_note', '') = '' then
        before_values := before_values - 'review_note';
        after_values := after_values - 'review_note';
      end if;
      -- The ticks are out on both sides; an Undo that approves again empties them (private.clear_send_back_note).
      before_values := before_values - 'review_sections';
      after_values := after_values - 'review_sections';
      -- Only the send-back changed (no command does that on an approved character): nothing is left to say to everyone.
      if before_values = '{}'::jsonb then
        return null;
      end if;
    else
      before_values := before_values || '{"review_sections": []}'::jsonb;
      after_values := after_values || '{"review_sections": []}'::jsonb;
    end if;
  end if;

  -- The command's tag, if the request has one. A broken tag just means a plain name.
  tag := private.request_tag();
  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    request := null;
    part := null;
  end;
  -- December step 6b: a coin Undo files its reversal lines under an id of its own (grimoire.request_id, set only by
  -- the database's undo), never under one the device sends.
  if nullif(current_setting('grimoire.request_id', true), '') is not null then
    request := current_setting('grimoire.request_id', true)::uuid;
  end if;
  -- The database names the entry: only the commands in public.logged_commands count (GM-only ones only for
  -- the GM), at the log level listed there. Anything else gets a plain name like "actors.update".
  event_type := coalesce(nullif(current_setting('grimoire.event_type', true), ''), tag ->> 'type');
  select c.level, c.gm_only into event_level, command_gm_only from public.logged_commands c where c.name = event_type;
  if event_level is null
    or (command_gm_only and not private.is_gm(campaign))
    -- Setting rules leaving the campaign because their owner deleted them: nothing else carries that name.
    or (event_type = 'library.delete' and not (tg_table_name = 'campaign_packs' and tg_op = 'DELETE')) then
    event_type := tg_table_name || '.' || lower(tg_op);
    event_level := 'verbose';
  end if;
  -- Only the GM's changes can be fiat; a player's claim is ignored.
  if coalesce(tag ->> 'fiat', 'false') = 'true' and private.is_gm(campaign) then
    is_fiat := true;
    why := nullif(left(trim(tag ->> 'reason'), 500), '');
  end if;
  -- December step 6b: a purse function's own words (what a spend was for; a move's other side, "with:…") win over a
  -- ruling's reason, so a ruling can't overwrite the side a move's line names. Set only by those functions.
  why := coalesce(nullif(left(trim(coalesce(current_setting('grimoire.event_reason', true), '')), 500), ''), why);

  -- An undo (undo_request) links to the event it reverses, at that event's log level.
  if reverting is not null then
    select e.level into event_level from public.events e where e.id = reverting;
  end if;

  insert into public.events (
    campaign_id, type, level, actor_user_id, target_table, target_id, before, after,
    fiat, reason, audience, owner_user_id, group_number, group_user_ids, reveal_at, request_id, request_part, reverts_event_id
  ) values (
    campaign, event_type, event_level, (select auth.uid()), tg_table_name,
    coalesce(this_row ->> 'id', this_row ->> 'actor_id')::uuid,
    before_values, after_values, is_fiat, why, who_sees, owner, group_no, readers, reveal, request, part, reverting
  );
  return null;
end;
$$;
