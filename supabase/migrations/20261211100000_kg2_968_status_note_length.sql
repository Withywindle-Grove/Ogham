-- KG-2 (#968), a second fix forward of 20261211080000_kg2_968_secret_statuses.sql (applied to the TEST project; never
-- edited): a status from a secret condition carries the pack's effect on its row (put on readable, or shown later),
-- and a pack's effect may run to 2,000 characters (status_hidden_parts.note), but the row's note was held to 500, so
-- a longer effect refused the add or the show. The row's note now takes up to 2,000 characters, as the GM's copy does.
-- The rule is widened only: every note stored today (500 or fewer) still meets it. No row is written; drops, renames and
-- deletes no data.

alter table public.character_statuses drop constraint character_statuses_note_check;
alter table public.character_statuses
  add constraint character_statuses_note_check check (note is null or length(note) <= 2000);
