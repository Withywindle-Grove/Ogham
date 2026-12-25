-- #1604: indexes for the reads by campaign, and for the log's reads by type and by target.
--
-- Technical only: every read gives the same rows as before. Adds four indexes. Replaces no function, and drops,
-- renames or deletes no table, column, row or index.
--
-- Each index, and the read it serves (measured on a local database: 60 campaigns, 51,000 log lines, 480 characters):
--   character_play (campaign_id): the Scene's read, private.scene_part_character_play; it read the whole table.
--   carrier_loads (campaign_id): the Scene's read, private.scene_part_carrier_loads; it read the whole table.
--   events (campaign_id, type, seq desc): a campaign's log lines of one command (src/modules/expedition/play.ts,
--     latestClockMove; findLines.ts; src/core/events.ts, loadCommandLog); it read all the campaign's lines.
--   events (campaign_id, target_table, target_id, seq): the log lines of one row or one table (src/core/events.ts,
--     loadTargetEnds and loadTargetEvents; src/modules/characters/findsSeen.ts; play.ts, dayStartsAfter).
--
-- Left out, because no read filters them by campaign first: character_layouts (read by actor_id, its primary key),
-- message_recipients and encounter_answers (each has an index that serves its read).
--
-- A plain `create index` holds back writes to its table while it builds: well under a second at today's sizes.

create index if not exists character_play_campaign_idx on public.character_play (campaign_id);
create index if not exists carrier_loads_campaign_idx on public.carrier_loads (campaign_id);
create index if not exists events_campaign_type_idx on public.events (campaign_id, type, seq desc);
create index if not exists events_campaign_target_idx on public.events (campaign_id, target_table, target_id, seq);
