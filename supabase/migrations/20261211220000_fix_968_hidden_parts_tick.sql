-- #968 (KG-2) fix: the campaign's tick (perf_723) on status_hidden_parts, so a GM's device hears when a secret
-- condition's hidden part changes. Every stored table of a campaign carries it (supabase/tests/perf-723-campaign-ticks.test.ts).
create constraint trigger tick_campaign after insert or update or delete on public.status_hidden_parts
  deferrable initially deferred for each row execute function private.tick_campaign_row();
