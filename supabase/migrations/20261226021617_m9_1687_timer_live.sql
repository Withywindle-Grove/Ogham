-- The GM's timer reaches a player's open Scene (scene-build SB19; #1687).
-- The timer's lines are the GM's alone (…_m9_1666_timers.sql), and a tick of the campaign must not make every device
-- read it: Next turn and a move already send as many requests as the players' Scene may (docs/testing.md, Requests per
-- tap). So a player's device listens to the row itself and reads the timer again only when it changed.
-- Who hears it: whoever may read it ("campaign timers: members read"). The row holds numbers and times only, no words,
-- and nothing of a vote. A deleted row's message goes past that rule to every listener: with the replica identity left
-- as it is, it carries the row's id and nothing else.
-- It is safe for a device with the old app: nothing there listens to this table.
alter publication supabase_realtime add table public.campaign_timers;
