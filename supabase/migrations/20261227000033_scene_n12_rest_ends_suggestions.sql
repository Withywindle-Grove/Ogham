-- A rest day on the first step after a night ends what was suggested that morning (final review of the Scene, N12;
-- docs/specs/scene-build.md, SB16: a suggestion ends when the party rests).
--
-- The night writes `rested_at` as the morning, and the rest day's step writes that same hour again: the clock has not
-- moved between the two. The trigger asked for a changed hour, so it stayed silent and the suggestion stood.
-- Now it runs at each write of `rested_at`. Only private.apply_rest_flow writes it, and only for one who rested: one who
-- pushes on has no write of it. An Undo still ends nothing (private.end_scene_suggestions_at).
--
-- Changes no row, no function and no right. Drops one trigger and makes it again in the same step; no data goes.
drop trigger scene_suggestions_end on public.character_rests;
create trigger scene_suggestions_end after update of rested_at on public.character_rests
  for each row execute function private.end_scene_suggestions_at();
