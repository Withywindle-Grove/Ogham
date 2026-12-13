-- Keep pack gaps (spec docs/specs/keep-pack-gaps.md, "Who reads what"; hard rule 5): one fix forward of
-- 20261212234500_kpg_old_id_whole_entry.sql and 20261111110000_fix_hidden_data_cache_and_patches.sql (never edited).
--
-- What it changes, plainly (local review 4 of PR 1062, Important 1).
--   An old id (an entry's `replaces`) and a patch's own ids were trimmed with btrim's default, spaces only. The app trims
--   both with JavaScript's .trim() (src/modules/library/replaces.ts, src/modules/library/patches.ts), which also takes
--   tab, newline, carriage return, the no-break space and every other Unicode blank. So an old id padded that way was a
--   claim in the app but none in the database: a patch naming a secret condition by it stayed the players', a status by
--   it was refused, and a rest naming an old id two conditions claimed that way went on by its name. And a patch whose
--   own id was padded that way, naming a secret entry by its current id, reached nothing and stayed the players'.
--   Now both trim every blank .trim() takes, the list 20261203210000_rules_rename_470_trimmed.sql uses (written here as
--   escapes): space, U+0009 to U+000D, U+00A0, U+1680, U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000, U+FEFF.
--     private.replaces_of  replaces the newest (20261212234500_kpg_old_id_whole_entry.sql): only the trim changes. Its
--                          three callers (private.patch_hides_target_field, private.condition_whole_in,
--                          public.add_status's rest check) read it as before, with no change.
--     private.patch_ids    replaces the newest (20261111110000_fix_hidden_data_cache_and_patches.sql): only the trim
--                          changes.
-- Replaces two functions, with the same arguments, so their grants stand. No table, column, grant or read rule changes;
-- drops, renames and deletes nothing; writes no stored row. (20261212234500's header says it changes no grant: it
-- granted on its one new function, private.replaces_of, and nothing else.)

-- builds on: private.replaces_of from 20261212234500_kpg_old_id_whole_entry.sql
-- As there, plus: each old id is trimmed of every blank JavaScript's .trim() takes, not spaces alone.
create or replace function private.replaces_of(whole jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select t.id
    from jsonb_array_elements(case when jsonb_typeof(whole -> 'replaces') = 'array' then whole -> 'replaces' else '[]'::jsonb end) r(value)
    cross join lateral (
      select btrim(r.value #>> '{}', E' \u0009\u000a\u000b\u000c\u000d\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff') as id
    ) t
    where jsonb_typeof(r.value) = 'string' and t.id <> ''
  ), '{}');
$$;

-- builds on: private.patch_ids from 20261111110000_fix_hidden_data_cache_and_patches.sql
-- As there, plus: each id is trimmed of every blank JavaScript's .trim() takes, not spaces alone.
create or replace function private.patch_ids(data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select t.id
    from jsonb_array_elements_text(case when jsonb_typeof(data -> 'match' -> 'ids') = 'array' then data -> 'match' -> 'ids' else '[]'::jsonb end) i(id)
    cross join lateral (
      select btrim(i.id, E' \u0009\u000a\u000b\u000c\u000d\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff') as id
    ) t
    where t.id <> ''
  ), '{}');
$$;
