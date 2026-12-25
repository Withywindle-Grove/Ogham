-- A character deleted for good leaves a full copy in the log (audit row 96; ticket #2007; deletion exception 2). The log
-- kept the character's row and its items; its coins, level records, trainings and XP shares went with no line of their
-- own. Each is logged now, in the deletion's own request and under its name:
--   * purses: one line, when it held any coin; level_ups, given_levels, trainings: one line a row, by
--     private.log_change, which is not changed;
--   * xp_shares: a long campaign gives a character hundreds, so one line holds them all, by a new function
--     (private.log_deleted_xp_shares): `before` is { "actor_id": …, "shares": [each row, oldest first] }, and the
--     line's target is the character.
--
-- Who reads these lines. Each table's own rule (private.log_audience_<table>) looks up the character's owner. The
-- character is gone when the line is written, so each rule answers "the GM alone", the narrowest answer. The shares'
-- line is the GM's alone too. No player reads any of them, the owner included.
--
-- What else deletes these rows. A campaign's deletion reaches all five: private.log_change writes nothing once the
-- campaign is gone, and the new function does the same. A purse also goes with its place (public.locations): nothing in
-- the app deletes a place, and a line there is right too (the stash's coins, read by those who read the stash). No
-- function deletes a row of these tables itself.
--
-- Left out, and why:
--   * finds_seen, turn_actions, character_lights: nothing a person would want back;
--   * character_rests: each change is in the log already, with the value before it;
--   * character_statuses, requests, messages, message_recipients, mentors, camp_entries, sheet_changes, hook_sends: the
--     log holds each row whole from the moment it was made, with its later changes (of a camp entry, its Undo alone). A
--     second copy could be hundreds of
--     lines for one character, and some of these tables lead a log entry's sentence (MAIN_TABLES,
--     src/core/events.ts), so the entry would no longer say who was deleted.
--
-- Adds triggers and one function; replaces none; drops, renames and deletes no data; no rows written by the migration.

create trigger log_change_on_delete after delete on public.purses
  for each row when (old.coins <> '{}'::jsonb) execute function private.log_change();
create trigger log_change_on_delete after delete on public.level_ups
  for each row execute function private.log_change();
create trigger log_change_on_delete after delete on public.given_levels
  for each row execute function private.log_change();
create trigger log_change_on_delete after delete on public.trainings
  for each row execute function private.log_change();

-- One line for each character whose XP shares one statement deleted. Named as private.log_change names a line: by the
-- command that asked, when public.logged_commands knows it (a GM-only one from the GM only), else xp_shares.delete.
create function private.log_deleted_xp_shares() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
begin
  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    request := null;
    part := null;
  end;
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, audience, reveal_at, request_id, request_part)
  select s.campaign_id, coalesce(c.name, 'xp_shares.delete'), coalesce(c.level, 'verbose'), (select auth.uid()), 'xp_shares', s.actor_id,
    jsonb_build_object('actor_id', s.actor_id, 'shares', s.shares), 'gm', 'now', request, part
  from (
    select g.campaign_id, g.actor_id, jsonb_agg(to_jsonb(g) - 'version' order by g.created_at, g.id) as shares
    from gone g group by g.campaign_id, g.actor_id
  ) s
  join public.campaigns camp on camp.id = s.campaign_id
  left join public.logged_commands c on c.name = tag ->> 'type' and (not c.gm_only or private.is_gm(s.campaign_id));
  return null;
end;
$$;
revoke execute on function private.log_deleted_xp_shares() from public, anon, authenticated;
create trigger log_deleted_xp_shares after delete on public.xp_shares
  referencing old table as gone for each statement execute function private.log_deleted_xp_shares();
