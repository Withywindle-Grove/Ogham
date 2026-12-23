-- #1193 (hard rule 5): a trap's answer stays the GM's until the GM reveals that trap (Francis, 2026-12-12: "once
-- revealed it stays revealed otherwise it stays hidden"; 2026-12-22, on the four details below: "Keep all four").
--
-- A trap's Sprung / Not sprung (DT5, #951) is a check result keyed `trap:<visit>:hazard-<n>`, named as the trap card
-- names it: the hazard's name, then " in <the place's map key>" where the place has one ("The pit in 3"). The built rule
-- (sf-22) shows every check result to players at the next Downtime, so a trap they never saw was named to them.
--
-- What it changes, plainly. A player reads a trap's answer, and the log lines about it, only once the GM has shown that
-- trap's hazard to the players (its look piece's eye, place.showPiece). The four details:
--   (a) a show on any visit to that place in the campaign counts, not only the visit the trap was answered on;
--   (b) closing the eye again changes nothing (the show's row stays, marked not shown);
--   (c) an Undo of the show (its row marked undone) hides the answer again;
--   (d) a trap the pack gives no description for players has no piece to show, so its answer stays the GM's.
-- A revealed trap's answer then follows the built rule as before (at Downtime, or at once where it was open). The GM's
-- reads, recording, the log and Undo are unchanged, and so is every other check result.
--   1. private.trap_revealed(campaign, key, trap_name), new: whether that trap has been shown. The one place that says
--      what counts as a show.
--   2. private.check_result_hidden_trap(result), new: whether a check result is a trap's answer not yet revealed.
--   3. The read rule of public.check_results: as it was, plus "and its trap is revealed" for a member.
--   4. private.event_readable: as it was, plus the same for a member's log lines. #1585's rules read public.events as the
--      reader, so a note on such a line, and the note's own lines, follow with no change of their own.
--   5. private.event_revealed: the same, for the two that ask it about a note's line (the reveal a note's log line is
--      given, private.log_reveal_notes, and the sandbox copy of a campaign, scripts/sandbox-copy-tables.mjs).
-- It drops, renames and deletes no data, and writes no stored row: answers already recorded are covered when read.
--
-- builds on: the policy "check results: the GM reads, members once revealed" from 20261029180000_m5_reminders.sql
-- builds on: private.event_readable from 20261111100000_fm1_group_log_audience.sql
-- builds on: private.event_revealed from 20261029200000_m5_check_reveal.sql

-- 1. Whether a trap is revealed -----------------------------------------------------------------------------------------

-- The key's visit gives the place. A hazard piece of that place is this trap's when its name (gm_value, as
-- src/modules/expedition/placeFromPack.ts writes it), with the place's map key as the trap card adds it, is the answer's
-- name. A key that names no visit of this campaign, or a piece with no name, finds nothing: the answer stays the GM's.
create function private.trap_revealed(campaign uuid, key text, trap_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.group_places v
    join public.places pl on pl.id = v.place_id and pl.campaign_id = campaign
    join public.place_pieces p on p.place_id = pl.id and p.campaign_id = campaign and p.kind = 'hazard'
    join public.piece_shows s on s.piece_id = p.id and s.campaign_id = campaign and not s.undone
    where v.campaign_id = campaign
      and v.id::text = split_part(key, ':', 2)
      and private.stock_trim(p.gm_value) <> ''
      and private.stock_trim(trap_name) = private.stock_trim(p.gm_value) || coalesce(' in ' || nullif(private.stock_trim(pl.pack_key), ''), '')
  );
$$;
revoke execute on function private.trap_revealed(uuid, text, text) from public, anon;
grant execute on function private.trap_revealed(uuid, text, text) to authenticated, service_role;

-- 2. Whether a check result is a trap's answer still hidden ----------------------------------------------------------------

create function private.check_result_hidden_trap(result uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select r.check_key like 'trap:%' and not private.trap_revealed(r.campaign_id, r.check_key, r.name)
    from public.check_results r where r.id = result
  ), false);
$$;
revoke execute on function private.check_result_hidden_trap(uuid) from public, anon;
grant execute on function private.check_result_hidden_trap(uuid) to authenticated, service_role;

-- 3. The results a member reads -------------------------------------------------------------------------------------------

-- As in 20261029180000_m5_reminders.sql, plus: a trap's answer only once its trap is revealed.
alter policy "check results: the GM reads, members once revealed" on public.check_results
  using (
    private.is_gm(campaign_id)
    or (
      private.is_member(campaign_id) and revealed and not undone
      and case when check_key like 'trap:%' then private.trap_revealed(campaign_id, check_key, name) else true end
    )
  );

-- 4. The log lines a member reads -----------------------------------------------------------------------------------------

-- As in 20261111100000_fm1_group_log_audience.sql, plus: never a line about a trap's answer not yet revealed.
create or replace function private.event_readable(campaign uuid, target_table text, target_id uuid, after jsonb, before jsonb, reveal_at text, seq bigint, audience text, owner_user_id uuid, group_user_ids uuid[])
returns boolean
language sql stable security definer set search_path = '' as $$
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
    );
$$;

-- 5. Whether a line has reached players ---------------------------------------------------------------------------------------

-- As in 20261029200000_m5_check_reveal.sql, plus: a line about a trap's answer not yet revealed has not.
create or replace function private.event_revealed(event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (
        e.reveal_at = 'now' or private.revealed_by_downtime(e.campaign_id, e.seq)
        or (e.target_table = 'check_results' and private.check_result_revealed(e.target_id))
      )
      and case when e.target_table = 'check_results' then not private.check_result_hidden_trap(e.target_id) else true end
    from public.events e where e.id = event
  ), true);
$$;
