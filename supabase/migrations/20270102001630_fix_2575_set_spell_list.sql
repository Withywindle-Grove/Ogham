-- The GM sets the spell list of an approved character that has none (#2575; drawing approved 2026-12-30).
-- character.setSpellList writes the pick on the character's creation record, as creation does. This file holds only its
-- row in the app's command list (public.logged_commands), which the app's own list must match.
-- No new table, column, policy, function or trigger: private.guard_creation_record already lets the GM change the record
-- of an approved character, and nobody else. Drops, renames and deletes no data.

insert into public.logged_commands (name, level, gm_only) values ('character.setSpellList', 'simple', true);
