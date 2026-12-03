-- Spec supplement-import, ticket #317 (B-2 ruled A at sitting B): Undo an Update. The library's Update command
-- (library.update, owner only) becomes a logged command, so its Undo is the toast's Undo as every logged command has
-- it. Its Undo is the same command, saving back the version read just before the Update (src/modules/library/
-- library.ts, loadStoredPack); the entries the Update kept, marked removed (#316, library_entries.removed and
-- meta.keep), come back as they were.
--
-- What it changes, plainly. Add-only: one row in public.logged_commands, at the level the campaigns' "library.update"
-- lines are already written at (private.log_pack_update, 20261022200000_m3_cleanup.sql), and not GM-only (the pack's
-- owner runs it, as library.delete). No function, table, row or access rule changes; nothing is dropped, renamed or
-- deleted.

insert into public.logged_commands (name, level, gm_only) values
  ('library.update', 'simple', false);
