-- A status changes only through its commands, in every column (audit row 10; ticket #2002). private.status_rules held a
-- list of the columns nobody but the GM changes straight on the row. The list is turned round: outside a command and
-- outside an Undo, anyone but the GM changes nothing but `updated_at` and `version`. A column added to the table later
-- is held by the same line.
-- Every function that updates public.character_statuses today, each checked against the rule:
--   * run by a player too, and set the command flag (grimoire.status_command) round their write: public.remove_status
--     and public.step_status (20261101120000_m5_review_fixes.sql);
--   * the GM's alone, with the flag: public.add_status (20261212235500_kpg_rest_claim_whole_entry.sql),
--     public.set_status_time (20261108120000_m5b_status_time.sql), private.set_status_part
--     (20261211080000_kg2_968_secret_statuses.sql);
--   * the GM's alone, run by the clock, without the flag (they change ended_at, end_reason or ends_at, which the old
--     list held already): private.end_statuses (20261211080000_kg2_968_secret_statuses.sql), private.apply_rests and
--     public.set_clock (20261031120000_m5_statuses.sql), private.apply_rest_flow
--     (20261206030000_pp_bonus_hit_points.sql). A player's own rest choice writes public.character_rests, not a status;
--   * private.undo_body writes with grimoire.reverting set.
-- No foreign key of the table sets a column to null, so no delete elsewhere updates a status row.
-- Replaces one function; drops, renames and deletes no data; no rows written.

-- As in 20261206010000_pp26_status_caster_length.sql, with the list of columns replaced by every column but the two.
-- builds on: private.status_rules from 20261206010000_pp26_status_caster_length.sql
create or replace function private.status_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  as_gm boolean := private.is_gm(new.campaign_id);
  by_command boolean := nullif(current_setting('grimoire.status_command', true), '') is not null
    or nullif(current_setting('grimoire.reverting', true), '') is not null;
  -- What a direct write may change: the row's own bookkeeping.
  free constant text[] := array['updated_at', 'version'];
begin
  if tg_op = 'UPDATE' and (new.actor_id is distinct from old.actor_id or new.campaign_id is distinct from old.campaign_id) then
    raise exception 'That can''t be changed.';
  end if;
  if tg_op = 'INSERT' and not as_gm and (select auth.uid()) is not null and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'Only the GM gives a status.' using errcode = '42501';
  end if;
  if not as_gm and (
    (new.secret and (tg_op = 'INSERT' or not old.secret))
    or (new.source = 'rest' and (tg_op = 'INSERT' or old.source <> 'rest'))
  ) then
    raise exception 'Only the GM can do that.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and not as_gm and not by_command and (to_jsonb(new) - free) is distinct from (to_jsonb(old) - free) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.status_rules() from public, anon, authenticated;
