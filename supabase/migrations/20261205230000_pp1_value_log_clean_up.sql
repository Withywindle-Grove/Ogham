-- Spec player-pack-loop, ticket #619 (PP1; ruling pp-21; hard rule 5): the rest of the log's clean-up, so no log line
-- shows a player the value of an item while it was unidentified.
--
-- What it changes, plainly.
--   Follows 20261205210000_pp1_value_off_face.sql, whose clean-up took `value` off a log line's snapshot of a line only
--     where the snapshot itself said `identified` false. A change's log line keeps only the columns that changed, so the
--     snapshot of a change to an unidentified line that leaves `identified` alone (its notes, its copy, a move) has no
--     `identified` to read, and it kept its value. This finishes the approved clean-up (pp-21): such a snapshot loses
--     `value` too when the line was unidentified at that change; a snapshot of an identified line keeps it.
--   The line's state at a change is read from its own history: the newest earlier log line that set `identified`;
--     failing that, the next later log line that changed it (its "before"); failing that, the line as it is now. A
--     snapshot whose line has no such history and is gone (lines logged before `identified` existed) is left as it is.
--   Done quietly: no new log line, no version moved, no seen stamp moved (the log is not in a device's pack cache).
-- Drops, renames or deletes no table, column or row; it removes the key `value` from those stored snapshots only
-- (Francis's OK on the plain-words list in the ticket, 2026-12-05, "Ok"; the same clean-up as the migration it follows).
-- Replaces no function.

-- supabase/tests/pp1-value-off-face.test.ts replays the block from the next line to "The log clean-up ends", after the
-- block of 20261205210000_pp1_value_off_face.sql.
-- The log clean-up (pp-21)
with state_at as (
  select e.id,
    coalesce(
      (select p.after ->> 'identified' from public.events p
        where p.target_table = 'inventory_lines' and p.target_id = e.target_id and p.seq < e.seq and p.after ? 'identified'
        order by p.seq desc limit 1),
      (select n.before ->> 'identified' from public.events n
        where n.target_table = 'inventory_lines' and n.target_id = e.target_id and n.seq > e.seq and n.before ? 'identified'
        order by n.seq limit 1),
      (select l.identified::text from public.inventory_lines l where l.id = e.target_id)) as identified
  from public.events e
  where e.target_table = 'inventory_lines'
    and ((jsonb_typeof(e.before -> 'item_data') = 'object' and (e.before -> 'item_data') ? 'value' and not (e.before ? 'identified'))
      or (jsonb_typeof(e.after -> 'item_data') = 'object' and (e.after -> 'item_data') ? 'value' and not (e.after ? 'identified')))
)
update public.events e set
  before = case when jsonb_typeof(e.before -> 'item_data') = 'object' and (e.before -> 'item_data') ? 'value'
                 and coalesce(e.before ->> 'identified', s.identified) = 'false'
             then jsonb_set(e.before, '{item_data}', (e.before -> 'item_data') - 'value') else e.before end,
  after = case when jsonb_typeof(e.after -> 'item_data') = 'object' and (e.after -> 'item_data') ? 'value'
                and coalesce(e.after ->> 'identified', s.identified) = 'false'
            then jsonb_set(e.after, '{item_data}', (e.after -> 'item_data') - 'value') else e.after end
from state_at s
where e.id = s.id and s.identified = 'false';
-- The log clean-up ends.
