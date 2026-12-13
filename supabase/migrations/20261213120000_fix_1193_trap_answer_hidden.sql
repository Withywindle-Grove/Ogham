-- fix-1193: a trap's answer stays the GM's until the GM reveals that trap (Francis, 2026-12-12, on #951's ⚑ 1: "If the
-- players detect the trap or find out about it and gm reveals it, it stays revealed otherwise it stays hidden."; hard
-- rule 5; 07, a hazard never reaches players).
--
-- A trap's Sprung / Not sprung (DT5, #951) is a check result keyed `trap:<visit>:hazard-<n>`, named as the trap card
-- names it: the hazard's name, then " in <the place's map key>" where the place has one ("The pit in 3"). The built
-- rule (sf-22) shows every check result to players at the next Downtime (or at once when it is open, recorded in
-- Downtime or revealed by hand), so a trap they never saw was named to them.
--
-- What it changes, plainly. A player now reads a trap's answer, and the log lines about it, only once its trap is
-- revealed: the GM has shown the trap's hazard to the players (its look piece's eye, place.showPiece, as Hidden here
-- shows it, DT3 #949), on any visit to that place in the campaign. Once shown it stays revealed, even when the GM closes
-- the eye again (the show's row stays, marked not shown); an Undo of the show (the row marked undone) takes the reveal
-- back. A revealed trap's answer then follows the built rule as before (at Downtime, or at once as built). The database
-- finds the hazard's piece as the app does (src/modules/expedition/hiddenHere.ts, withPieces; placeFromPack.ts makes a
-- hazard's piece with the hazard's name as its gm_value): a hazard piece of the visit's place whose name, with the
-- place's map key, is the answer's name. A hazard the pack gives no look has no piece, so its answer stays the GM's.
-- Nothing else changes: the GM reads every answer and every line as before; recording, the log and Undo are unchanged;
-- other check results are untouched (a key not starting `trap:` short-circuits).
--   1. private.trap_revealed(campaign, key, trap_name), new: whether that trap's hazard has been shown.
--   2. private.check_result_hidden_trap(result), new: whether a check result is a trap's answer not yet revealed.
--   3. The rule "check results: the GM reads, members once revealed" on public.check_results (newest in
--      20261029180000_m5_reminders.sql): dropped and made again under its own name, plus "and its trap is revealed".
--   4. private.event_readable (newest in 20261111100000_fm1_group_log_audience.sql): a member's branch also leaves out
--      a line about a trap's answer not yet revealed. Same arguments, so "events: read what you may see"
--      (20261122110000_k22_tell.sql) and private.prepare_note keep calling it unchanged.
--   5. private.event_revealed (newest in 20261029200000_m5_check_reveal.sql): the same, so a note on such a line, which
--      takes its line's reveal, stays the GM's too.
-- Drops, renames or deletes no data; no table or column changes.

-- 1. Whether a trap is revealed ---------------------------------------------------------------------------------------

-- The key's visit gives the place; a hazard piece of that place named as the answer is named (its gm_value, then
-- " in <pack_key>" when the place has one) is revealed once it has a show's row that was not undone, on any visit.
-- A key that names no visit of this campaign, or a piece with no name, finds nothing: the answer stays the GM's.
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
      and btrim(p.gm_value) <> ''
      and trap_name = btrim(p.gm_value) || coalesce(' in ' || nullif(btrim(pl.pack_key), ''), '')
  );
$$;
revoke execute on function private.trap_revealed(uuid, text, text) from public, anon;
grant execute on function private.trap_revealed(uuid, text, text) to authenticated, service_role;

-- 2. Whether a check result is a trap's answer still hidden -------------------------------------------------------------

create function private.check_result_hidden_trap(result uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select r.check_key like 'trap:%' and not private.trap_revealed(r.campaign_id, r.check_key, r.name)
    from public.check_results r where r.id = result
  ), false);
$$;
revoke execute on function private.check_result_hidden_trap(uuid) from public, anon;
grant execute on function private.check_result_hidden_trap(uuid) to authenticated, service_role;

-- 3. The results a member reads ---------------------------------------------------------------------------------------

-- As in 20261029180000_m5_reminders.sql, plus: a trap's answer only once its trap is revealed.
drop policy "check results: the GM reads, members once revealed" on public.check_results;
create policy "check results: the GM reads, members once revealed" on public.check_results
  for select to authenticated
  using (
    private.is_gm(campaign_id)
    or (
      private.is_member(campaign_id) and revealed and not undone
      and (check_key not like 'trap:%' or private.trap_revealed(campaign_id, check_key, name))
    )
  );

-- 4. The log lines a member reads -------------------------------------------------------------------------------------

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
      and not (target_table = 'check_results' and private.check_result_hidden_trap(target_id))
    );
$$;

-- 5. The notes on those lines ------------------------------------------------------------------------------------------

-- As in 20261029200000_m5_check_reveal.sql, plus: a line about a trap's answer not yet revealed isn't revealed.
create or replace function private.event_revealed(event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (e.reveal_at = 'now' or private.revealed_by_downtime(e.campaign_id, e.seq)
        or (e.target_table = 'check_results' and private.check_result_revealed(e.target_id)))
      and not (e.target_table = 'check_results' and private.check_result_hidden_trap(e.target_id))
    from public.events e where e.id = event
  ), true);
$$;
