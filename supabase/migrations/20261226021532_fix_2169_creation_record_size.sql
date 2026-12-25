-- #2169: the record that keeps a character while it is made (public.actors.creation) holds 16,000 bytes, not 4,000.
-- Each separate buy at Gear is a few lines of it, so a long shopping list was refused at about the 22nd buy.
--
-- The check had no name of its own: the database called it actors_creation_check (20261025180000_m4b_creation_record.sql).
-- It goes and comes back in one step as actors_creation_size, with the same rule that the record is an object. Every row
-- stored today passes it, because the old limit was lower; adding it reads the rows and changes none.
-- Replaces no function, and drops, renames or deletes no table, column or row.

alter table public.actors
  drop constraint actors_creation_check,
  add constraint actors_creation_size
    check (jsonb_typeof(creation) = 'object' and pg_column_size(creation) <= 16000);
