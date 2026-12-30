-- A character with one class has one level (audit row 90; ticket #2003). A character's level is kept twice: on the row
-- (actors.level, the level every screen shows and the app asks from) and on the class (`level` in actors.classes). The
-- GM's edits change the row's alone, so the two can differ. private.class_level_of read the class's copy, and refused the
-- next level from then on. For exactly one class it now answers the row's level. For more classes, as before: the
-- class's own level, or the row's where the class has none.
-- Its callers, each checked for a one-class character whose two levels differ, either way:
--   * public.confirm_level (20261222130000_fix_1356_confirm_level_checks.sql): asks for the level after this one, which is
--     the level the app sends (the row's, plus one); private.level_needs_met then checks the XP and the needs of that same
--     level. It writes both copies (the row's plus one; the class's, the level taken), so they agree after it. Row 3,
--     class 1: the next is 4. Row 2, class 5 (the GM lowered it): the next is 3.
--   * public.give_level (20261211200000_lu7_830_training_data.sql): the GM gives the level after this one, the level the
--     GM's screen offers. It writes no level; the character then takes it through public.confirm_level.
-- Nothing else calls it. No stored row is rewritten: a character's class copy follows at its next level.
-- Replaces one function; drops, renames and deletes no data; no rows written.

-- As in 20261211200000_lu7_830_training_data.sql, plus: one class, the row's level.
-- builds on: private.class_level_of from 20261211200000_lu7_830_training_data.sql
create or replace function private.class_level_of(found public.actors, class_at integer) returns integer
language sql stable set search_path = '' as $$
  select case
    when jsonb_typeof(found.classes) <> 'array' or class_at is null or class_at < 0 or class_at >= jsonb_array_length(found.classes) then null
    when jsonb_array_length(found.classes) = 1 then found.level
    when jsonb_typeof(found.classes -> class_at -> 'level') = 'number' then floor((found.classes -> class_at ->> 'level')::numeric)::integer
    else found.level
  end;
$$;
revoke execute on function private.class_level_of(public.actors, integer) from public, anon, authenticated;
