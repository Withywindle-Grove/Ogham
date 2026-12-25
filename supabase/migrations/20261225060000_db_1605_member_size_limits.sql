-- #1605: a size limit on each value a member can store that had none. Without one, a member could store a value so
-- large that every member's screens slow down; private.log_change copies old and new values into the log as well.
--
-- Limits ruled by Francis (card, 22 Dec 2026, "Recommended limits"):
--   | Constraint                       | Value                                         | Limit             |
--   |----------------------------------|-----------------------------------------------|-------------------|
--   | actors_name_size                 | actors.name                                   | 200 characters    |
--   | profiles_display_name_size       | profiles.display_name                         | 200 characters    |
--   | actors_notes_size                | actors.notes                                  | 20,000 characters |
--   | actors_backstory_size            | actors.backstory                              | 20,000 characters |
--   | requests_prompt_size             | requests.prompt, as text                      | 20,000 characters |
--   | requests_entry_size              | requests.entry, as text                       | 20,000 characters |
--   | actors_fields_size               | actors.fields                                 | 64 KB             |
--   | character_layouts_sections_size  | character_layouts.sections                    | 64 KB             |
--   | inventory_lines_one_off_size     | inventory_lines.item_data, one-offs only      | 64 KB             |
--   | marching_orders_preset_ids_size  | each text in marching_orders.presets (its ids)| 200 characters    |
--
-- Each is `not valid`: rows stored today are not checked, read or changed. Every later write of a row is checked, so a
-- row already over a limit is refused until that value is made shorter. A refused write has the code 23514.
-- A pack's own item is left out: its details are a copy of its entry, whose size is the pack import's to limit (#1609).
--
-- Adds ten constraints. Replaces no function, and drops, renames or deletes no table, column or row.

alter table public.actors
  add constraint actors_name_size check (char_length(name) <= 200) not valid,
  add constraint actors_notes_size check (char_length(notes) <= 20000) not valid,
  add constraint actors_backstory_size check (char_length(backstory) <= 20000) not valid,
  add constraint actors_fields_size check (pg_column_size(fields) <= 65536) not valid;

alter table public.profiles
  add constraint profiles_display_name_size check (char_length(display_name) <= 200) not valid;

alter table public.requests
  add constraint requests_prompt_size check (char_length(prompt::text) <= 20000) not valid,
  add constraint requests_entry_size check (char_length(entry::text) <= 20000) not valid;

alter table public.character_layouts
  add constraint character_layouts_sections_size check (pg_column_size(sections) <= 65536) not valid;

alter table public.inventory_lines
  add constraint inventory_lines_one_off_size check (
    library_entry_id is not null or source_pack_id is not null or pg_column_size(item_data) <= 65536
  ) not valid;

alter table public.marching_orders
  add constraint marching_orders_preset_ids_size check (
    not jsonb_path_exists(presets, '$.** ? (@ like_regex "^.{201}" flag "s")')
  ) not valid;
