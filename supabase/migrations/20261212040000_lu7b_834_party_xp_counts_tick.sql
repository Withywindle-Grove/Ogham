-- The level-up loop, LU7b part 5 (ticket #834; fix forward of 20261212020000_lu7b_834_spell_book_guard.sql, applied to
-- TEST): the campaign's tick on public.party_xp_counts.
--   The table keeps how many units of which inventory line each line of party XP counted, and has a campaign_id; every
--   such table carries the tick's deferred trigger (perf_723, 20261206234000_perf_723_ticks_and_scene_read.sql), so the
--   players' Party XP read is told when a count, a split, a merge or an Undo moves counted units. It was left out of
--   the first file; supabase/tests/perf-723-campaign-ticks.test.ts names it.
-- What it changes, plainly. Adds one trigger, as party_xp_lines and xp_shares have it
-- (20261211050000_lu2_824_party_xp.sql). Adds no table or column; drops, renames and deletes nothing; changes no row,
-- no function and no read rule.

-- builds on: public.party_xp_counts from 20261212020000_lu7b_834_spell_book_guard.sql
-- builds on: private.tick_campaign_row from 20261206234000_perf_723_ticks_and_scene_read.sql
create constraint trigger tick_campaign after insert or update or delete on public.party_xp_counts
  deferrable initially deferred for each row execute function private.tick_campaign_row();
